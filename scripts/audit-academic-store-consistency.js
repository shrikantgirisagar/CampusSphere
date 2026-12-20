// scripts/audit-academic-store-consistency.js
// Separate Read-Only AcademicStore Historical Data & Configuration Consistency Reconciliation Engine
// CampusSphere — Bharatesh College of Computer Applications, Belagavi
// Phase 8 Section 3.3.3.18 / 3.3.3.20 (Round 3.17 -> Round 3.24)
//
// NOTE: Pure synthetic/injected-model reconciliation engine. Does NOT open any MongoDB/Atlas connection
// and NEVER writes, creates indexes, authorizes migrations, or modifies AcademicStore/primary collections.

const crypto = require("crypto");

const RECONCILIATION_STATUSES = Object.freeze({
  SYNCHRONIZED_MATCH: "SYNCHRONIZED_MATCH",
  EMBEDDED_ONLY: "EMBEDDED_ONLY",
  PRIMARY_ONLY: "PRIMARY_ONLY",
  DUPLICATE_IN_STORE: "DUPLICATE_IN_STORE",
  DUPLICATE_IN_PRIMARY: "DUPLICATE_IN_PRIMARY",
  YEAR_CONFLICT: "YEAR_CONFLICT",
  MISSING_IDENTIFIER: "MISSING_IDENTIFIER",
  AMBIGUOUS_IDENTIFIER: "AMBIGUOUS_IDENTIFIER",
  UNVERSIONED: "UNVERSIONED",
  CONFIGURATION_MISMATCH: "CONFIGURATION_MISMATCH",
  HEURISTIC_MATCH: "HEURISTIC_MATCH",
  UNVERIFIABLE_REFERENCE: "UNVERIFIABLE_REFERENCE",
  SCAN_INCOMPLETE: "SCAN_INCOMPLETE"
});

const VALUE_STATES = Object.freeze({
  ABSENT: "ABSENT",
  NULL: "NULL",
  EMPTY_STRING: "EMPTY_STRING",
  VALUE: "VALUE",
  MALFORMED: "MALFORMED"
});

const YEAR_CODE_REGEX = /^(\d{4})([–-])(\d{2}|\d{4})$/;
const OBJECT_ID_HEX_REGEX = /^[a-fA-F0-9]{24}$/;
const SAFE_KEYSET_STRING_REGEX = /^[\x21-\x7E]{1,128}$/;

const DEFAULT_SCAN_LIMITS = Object.freeze({
  defaultPrimaryBatchSize: 100,
  maxPrimaryBatchSize: 500,
  defaultEmbeddedArrayLimit: 5000,
  maxEmbeddedArrayLimit: 20000,
  defaultStudentMapLimit: 2000,
  maxStudentMapEntries: 5000,
  maxStudentMapLimit: 5000
});

const CANONICAL_SUBJECT_MAP = Object.freeze({
  cprog: ["cprog", "c programming", "c_programming", "c prog"],
  dbms: ["dbms", "database management systems"],
  ic: ["ic", "indian constitution"],
  clab: ["clab", "c lab"],
  dbmslab: ["dbmslab", "dbms lab"],
  oalab: ["oalab", "oa lab", "office automation lab"],
  maths: ["maths", "mathematics"],
  accountancy: ["accountancy", "acc"],
  kannada: ["kannada"],
  english: ["english"],
  hindi: ["hindi"],
  nsm: ["nsm", "numerical & statistical methods", "numerical and statistical methods"],
  ds: ["ds", "data structure", "data structures"],
  java: ["java", "core java"],
  nsmlab: ["nsmlab", "nsm lab"],
  dslab: ["dslab", "ds lab"],
  javalab: ["javalab", "java lab"],
  python: ["python", "python programming"],
  os: ["os", "operating system", "operating systems"],
  advjava: ["advjava", "advance java", "advanced java", "adv java", "adv.java"],
  ost: ["ost", "open source tool", "open source tools"],
  evs: ["evs", "environmental studies"],
  oslab: ["oslab", "os lab"],
  pythonlab: ["pythonlab", "python lab"],
  advjavalab: ["advjavalab", "advance java lab", "adv java lab", "adv.java lab"],
  cn: ["cn", "computer networks", "computer network"],
  se: ["se", "software engineering"],
  webtech: ["webtech", "web technology", "web technologies"],
  cnlab: ["cnlab", "cn lab"],
  weblab: ["weblab", "web lab"],
  ai: ["ai", "artificial intelligence"],
  cloud: ["cloud", "cloud computing"],
  cyber: ["cyber", "cyber security"],
  ailab: ["ailab", "ai lab"],
  cloudlab: ["cloudlab", "cloud lab"],
  ml: ["ml", "machine learning"],
  iot: ["iot", "internet of things"],
  majorproject: ["majorproject", "major project", "project"],
  mllab: ["mllab", "ml lab"],
  iotlab: ["iotlab", "iot lab"]
});

const PRIMARY_PROJECTIONS = Object.freeze(
  Object.assign(Object.create(null), {
    academicYears: Object.freeze({ _id: 1, yearCode: 1, status: 1, startDate: 1, endDate: 1 }),
    users: Object.freeze({ _id: 1, id: 1, role: 1, username: 1, usernameLower: 1, academicYear: 1 }),
    attendance: Object.freeze({
      _id: 1,
      id: 1,
      attendanceId: 1,
      academicYear: 1,
      academicYearId: 1,
      subject: 1,
      division: 1,
      semester: 1,
      date: 1,
      isoDate: 1
    }),
    marks: Object.freeze({
      _id: 1,
      id: 1,
      markId: 1,
      academicYear: 1,
      academicYearId: 1,
      studentUsername: 1,
      subject: 1
    }),
    assignments: Object.freeze({
      _id: 1,
      id: 1,
      assignmentId: 1,
      title: 1,
      academicYear: 1,
      academicYearId: 1,
      student: 1,
      subject: 1,
      semester: 1,
      targetDivision: 1,
      due: 1
    }),
    notes: Object.freeze({
      _id: 1,
      id: 1,
      noteId: 1,
      academicYear: 1,
      academicYearId: 1,
      subject: 1,
      division: 1,
      date: 1
    }),
    notices: Object.freeze({
      _id: 1,
      id: 1,
      noticeId: 1,
      academicYear: 1,
      academicYearId: 1,
      targetDivision: 1,
      targetSemester: 1,
      date: 1
    }),
    timetables: Object.freeze({
      _id: 1,
      academicYear: 1,
      academicYearId: 1,
      semester: 1,
      division: 1,
      days: 1,
      timeSlots: 1,
      "cells.dayIndex": 1,
      "cells.slotIndex": 1,
      "cells.subject": 1,
      day: 1,
      time: 1,
      subject: 1
    }),
    academicStores: Object.freeze({
      _id: 1,
      storeKey: 1,
      activeAcademicYear: 1,
      academicYears: 1,
      "dailyAttendance.id": 1,
      "dailyAttendance.attendanceId": 1,
      "dailyAttendance.academicYear": 1,
      "dailyAttendance.academicYearId": 1,
      "dailyAttendance.subject": 1,
      "dailyAttendance.division": 1,
      "dailyAttendance.semester": 1,
      "dailyAttendance.date": 1,
      "dailyAttendance.isoDate": 1,
      "assignments.id": 1,
      "assignments.assignmentId": 1,
      "assignments.title": 1,
      "assignments.academicYear": 1,
      "assignments.academicYearId": 1,
      "assignments.subject": 1,
      "assignments.semester": 1,
      "assignments.targetDivision": 1,
      "assignments.due": 1,
      "assignments.student": 1,
      "notes.id": 1,
      "notes.noteId": 1,
      "notes.academicYear": 1,
      "notes.academicYearId": 1,
      "notes.subject": 1,
      "notes.division": 1,
      "notes.date": 1,
      "notices.id": 1,
      "notices.noticeId": 1,
      "notices.academicYear": 1,
      "notices.academicYearId": 1,
      "notices.targetDivision": 1,
      "notices.targetSemester": 1,
      "notices.date": 1,
      "timetable.id": 1,
      "timetable.semester": 1,
      "timetable.division": 1,
      "timetable.days": 1,
      "timetable.timeSlots": 1,
      "timetable.cells.dayIndex": 1,
      "timetable.cells.slotIndex": 1,
      "timetable.cells.subject": 1,
      "timetable.day": 1,
      "timetable.time": 1,
      "timetable.subject": 1,
      "timetable.academicYear": 1,
      "timetable.academicYearId": 1,
      deletedAssignments: 1,
      deletedDailyAttendance: 1,
      // NOTE: AcademicStore.students is a Mongoose Schema.Types.Mixed username-keyed object whose keys are dynamic
      // student usernames, so BSON find() projections cannot exclude nested subfields by path without aggregation.
      // Sensitive fields (name, email, attendance metrics, numeric scores) are stripped immediately at ingestion
      // inside sanitizeStudentMapAtIngestion() before any reconciliation or summary processing.
      students: 1
    })
  })
);

function hasOwn(obj, prop) {
  return Boolean(obj) && Object.prototype.hasOwnProperty.call(obj, prop);
}

/**
 * Explicitly distinguishes ABSENT, NULL, EMPTY_STRING, VALUE, and MALFORMED fields.
 */
function inspectValueState(obj, prop) {
  if (!obj || typeof obj !== "object" || !hasOwn(obj, prop) || obj[prop] === undefined) {
    return { state: VALUE_STATES.ABSENT, value: undefined };
  }
  const raw = obj[prop];
  if (raw === null) {
    return { state: VALUE_STATES.NULL, value: null };
  }
  if (typeof raw === "string") {
    if (raw === "") {
      return { state: VALUE_STATES.EMPTY_STRING, value: "" };
    }
    const trimmed = raw.trim();
    if (trimmed === "") {
      return { state: VALUE_STATES.MALFORMED, value: null, reason: "Whitespace-only string" };
    }
    return { state: VALUE_STATES.VALUE, value: trimmed };
  }
  if (typeof raw === "object") {
    if (typeof raw.toHexString === "function") {
      const hex = String(raw.toHexString()).trim();
      return hex ? { state: VALUE_STATES.VALUE, value: hex } : { state: VALUE_STATES.EMPTY_STRING, value: "" };
    }
    if (raw._bsontype === "ObjectId" || raw._bsontype === "ObjectID") {
      const hex = String(raw).trim();
      return hex && hex !== "[object Object]"
        ? { state: VALUE_STATES.VALUE, value: hex }
        : { state: VALUE_STATES.MALFORMED, value: null, reason: "Malformed ObjectId" };
    }
    return { state: VALUE_STATES.MALFORMED, value: null, reason: Array.isArray(raw) ? "array" : "object" };
  }
  return { state: VALUE_STATES.MALFORMED, value: null, reason: typeof raw };
}

function isValidAcademicYearSyntax(rawYear) {
  if (typeof rawYear !== "string") return false;
  const m = rawYear.trim().match(YEAR_CODE_REGEX);
  if (!m) return false;
  const st = parseInt(m[1], 10);
  const en = m[3].length === 4
    ? parseInt(m[3], 10)
    : ((st % 100 === 99 && parseInt(m[3], 10) === 0) ? (Math.floor(st / 100) + 1) * 100 : Math.floor(st / 100) * 100 + parseInt(m[3], 10));
  return st >= 1900 && st <= 2200 && en === st + 1;
}

function normalizeAcademicYearCode(rawYear) {
  if (!isValidAcademicYearSyntax(rawYear)) return null;
  const m = rawYear.trim().match(YEAR_CODE_REGEX);
  const st = parseInt(m[1], 10);
  const en = m[3].length === 4
    ? parseInt(m[3], 10)
    : ((st % 100 === 99 && parseInt(m[3], 10) === 0) ? (Math.floor(st / 100) + 1) * 100 : Math.floor(st / 100) * 100 + parseInt(m[3], 10));
  const enShort = String(en % 100).padStart(2, "0");
  return `${st}\u2013${enShort}`;
}

function areEquivalentYearCodes(yearA, yearB) {
  const nA = normalizeAcademicYearCode(yearA);
  const nB = normalizeAcademicYearCode(yearB);
  return Boolean(nA && nB && nA === nB);
}

/**
 * Inspect an academicYear / yearCode field strictly enforcing syntax validation on non-empty values.
 */
function inspectAcademicYearField(obj, prop = "academicYear") {
  const st = inspectValueState(obj, prop);
  if (st.state !== VALUE_STATES.VALUE) {
    return { ...st, normalized: null, validSyntax: false };
  }
  const normalized = normalizeAcademicYearCode(st.value);
  if (!normalized) {
    return { state: VALUE_STATES.MALFORMED, value: st.value, normalized: null, validSyntax: false, reason: "INVALID_YEAR_SYNTAX" };
  }
  return { state: VALUE_STATES.VALUE, value: st.value, normalized, validSyntax: true };
}

function normalizeSubjectForComposite(rawSubject) {
  if (typeof rawSubject !== "string") return "";
  const clean = rawSubject.trim().toLowerCase();
  if (!clean) return "";
  const compact = clean.replace(/[\s_.-]+/g, "");
  for (const [canonKey, aliases] of Object.entries(CANONICAL_SUBJECT_MAP)) {
    if (compact === canonKey) return canonKey;
    for (const a of aliases) {
      const ca = a.replace(/[\s_.-]+/g, "");
      if (compact === ca) return canonKey;
      if (ca.length >= 5 && (compact === ca || compact.endsWith(ca) || compact.startsWith(ca))) {
        return canonKey;
      }
    }
  }
  return clean;
}

/**
 * Create a per-run opaque reference generator using a fresh ephemeral HMAC key
 * so identifiers never leak usernames/emails/personal IDs and cannot be reversed across runs.
 */
function createOpaqueRefGenerator() {
  const secret = crypto.randomBytes(32);
  return (domain, rawToken) => {
    const clean = rawToken !== undefined && rawToken !== null ? String(rawToken) : "";
    const digest = crypto.createHmac("sha256", secret).update(`${domain}:${clean}`).digest("hex").slice(0, 12);
    return `ref_${domain}_${digest}`;
  };
}

function scrubSensitiveMessage(msg) {
  return String(msg || "Unknown error")
    .replace(/mongodb(\+srv)?:\/\/[^/\s@]+@/gi, "mongodb$1://***:***@")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted-email]");
}

function resolveScannerLimits(inputLimits = {}) {
  if (inputLimits !== undefined && inputLimits !== null && (typeof inputLimits !== "object" || Array.isArray(inputLimits))) {
    return { ok: false, error: "INVALID_LIMIT: limits must be an object." };
  }
  const src = inputLimits && typeof inputLimits === "object" ? inputLimits : {};
  const checkPositiveInt = (val, defVal, maxVal, label) => {
    if (val === undefined || val === null) return { ok: true, value: defVal, clamped: false };
    if (typeof val !== "number" || !Number.isFinite(val) || val <= 0) {
      return { ok: false, error: `INVALID_LIMIT: ${label} must be a positive finite number.` };
    }
    const floored = Math.floor(val);
    return floored > maxVal
      ? { ok: true, value: maxVal, clamped: true }
      : { ok: true, value: floored, clamped: false };
  };

  const primaryBatch = checkPositiveInt(src.primaryBatchSize, DEFAULT_SCAN_LIMITS.defaultPrimaryBatchSize, DEFAULT_SCAN_LIMITS.maxPrimaryBatchSize, "primaryBatchSize");
  if (!primaryBatch.ok) return primaryBatch;

  const arrayLimit = checkPositiveInt(src.maxEmbeddedArrayLength, DEFAULT_SCAN_LIMITS.defaultEmbeddedArrayLimit, DEFAULT_SCAN_LIMITS.maxEmbeddedArrayLimit, "maxEmbeddedArrayLength");
  if (!arrayLimit.ok) return arrayLimit;

  const studentLimit = checkPositiveInt(src.maxStudentMapEntries, DEFAULT_SCAN_LIMITS.defaultStudentMapLimit, DEFAULT_SCAN_LIMITS.maxStudentMapLimit, "maxStudentMapEntries");
  if (!studentLimit.ok) return studentLimit;

  return {
    ok: true,
    primaryBatchSize: primaryBatch.value,
    maxEmbeddedArrayLength: arrayLimit.value,
    maxStudentMapEntries: studentLimit.value,
    clamped: primaryBatch.clamped || arrayLimit.clamped || studentLimit.clamped
  };
}

function classifyKeysetId(rawId) {
  if (rawId === undefined || rawId === null || typeof rawId === "boolean" || typeof rawId === "symbol" || typeof rawId === "function") {
    return { ok: false, code: "UNSUPPORTED_PAGINATION_KEY_TYPE", error: "Pagination key _id cannot be null/undefined/boolean." };
  }
  if (typeof rawId === "number") {
    if (!Number.isFinite(rawId)) {
      return { ok: false, code: "UNSUPPORTED_PAGINATION_KEY_TYPE", error: "Pagination key _id must be a finite number." };
    }
    return { ok: true, kind: "number", norm: rawId };
  }
  if (rawId instanceof Date) {
    const ms = rawId.getTime();
    if (Number.isNaN(ms)) {
      return { ok: false, code: "UNSUPPORTED_PAGINATION_KEY_TYPE", error: "Pagination key _id Date is invalid." };
    }
    return { ok: true, kind: "date", norm: ms };
  }
  if (typeof rawId === "object") {
    if (typeof rawId.toHexString === "function") {
      const hex = String(rawId.toHexString()).trim();
      if (OBJECT_ID_HEX_REGEX.test(hex)) {
        return { ok: true, kind: "objectid", norm: hex.toLowerCase() };
      }
      return { ok: false, code: "UNSUPPORTED_PAGINATION_KEY_TYPE", error: "ObjectId pagination key is not valid 24-hex." };
    }
    if (rawId._bsontype === "ObjectId" || rawId._bsontype === "ObjectID") {
      const hex = String(rawId).trim();
      if (OBJECT_ID_HEX_REGEX.test(hex)) {
        return { ok: true, kind: "objectid", norm: hex.toLowerCase() };
      }
      return { ok: false, code: "UNSUPPORTED_PAGINATION_KEY_TYPE", error: "BSON ObjectId pagination key is malformed." };
    }
    return { ok: false, code: "UNSUPPORTED_PAGINATION_KEY_TYPE", error: "Arbitrary object/array _id is unsupported for keyset pagination." };
  }
  if (typeof rawId === "string") {
    if (OBJECT_ID_HEX_REGEX.test(rawId)) {
      return { ok: true, kind: "objectid", norm: rawId.toLowerCase() };
    }
    if (!SAFE_KEYSET_STRING_REGEX.test(rawId)) {
      return { ok: false, code: "UNSUPPORTED_PAGINATION_KEY_TYPE", error: "String _id contains empty/whitespace/unsupported characters." };
    }
    if (/^\d+$/.test(rawId)) {
      return { ok: false, code: "UNSUPPORTED_PAGINATION_KEY_TYPE", error: "Variable-length pure numeric string _id is unsupported for keyset pagination." };
    }
    return { ok: true, kind: "string", norm: rawId };
  }
  return { ok: false, code: "UNSUPPORTED_PAGINATION_KEY_TYPE", error: "Unsupported pagination _id type." };
}

function compareKeysetIds(a, b) {
  const cA = classifyKeysetId(a);
  if (!cA.ok) return cA;
  const cB = classifyKeysetId(b);
  if (!cB.ok) return cB;
  if (cA.kind !== cB.kind) {
    return { ok: false, code: "INCOMPATIBLE_PAGINATION_KEY_TYPES", error: `Mixed _id types (${cA.kind} vs ${cB.kind}) in keyset pagination.` };
  }
  if (cA.kind === "string" && cA.norm.length !== cB.norm.length) {
    return { ok: false, code: "UNSAFE_VARIABLE_LENGTH_STRING_KEY", error: "Variable-length string _id comparison refused." };
  }
  const cmp = cA.norm < cB.norm ? -1 : (cA.norm > cB.norm ? 1 : 0);
  return { ok: true, cmp };
}

/**
 * Bounded primary-collection scan using strictly injected model mocks (no real DB connections).
 */
async function scanInjectedPrimaryCollection(colName, model, batchSize, options = {}) {
  if (!model || typeof model.find !== "function") {
    return { ok: false, code: "MISSING_MODEL", error: `Missing injected model for '${colName}'.`, batchesProcessed: 0, records: [] };
  }

  const projection = PRIMARY_PROJECTIONS[colName] || { _id: 1, academicYear: 1 };
  let probeQuery;
  try {
    probeQuery = model.find({});
  } catch (err) {
    return { ok: false, code: "QUERY_FAILED", error: scrubSensitiveMessage(err.message), batchesProcessed: 0, records: [] };
  }
  if (!probeQuery) {
    return { ok: false, code: "INVALID_QUERY_RESULT", error: `Query for '${colName}' returned null/undefined.`, batchesProcessed: 0, records: [] };
  }

  const supportsBounded = typeof probeQuery.limit === "function";
  if (!supportsBounded && options.requireBoundedQueryInterface) {
    return { ok: false, code: "UNBOUNDED_QUERY_INTERFACE", error: `Model '${colName}' lacks .limit() pagination support.`, batchesProcessed: 0, records: [] };
  }

  if (supportsBounded) {
    let lastId = null;
    let batchesProcessed = 0;
    const records = [];

    while (true) {
      const filter = lastId !== null ? { _id: { $gt: lastId } } : {};
      try {
        let q = batchesProcessed === 0 && lastId === null ? probeQuery : model.find(filter);
        if (!q) {
          return { ok: false, code: "INVALID_QUERY_RESULT", error: `Batch ${batchesProcessed + 1} query returned null.`, batchesProcessed, records };
        }
        if (typeof q.select === "function") q = q.select(projection);
        if (typeof q.sort === "function") q = q.sort({ _id: 1 });
        q = q.limit(batchSize);

        const rawBatch = typeof q.lean === "function" ? await q.lean() : await q;
        if (!Array.isArray(rawBatch)) {
          return { ok: false, code: "INVALID_QUERY_RESULT", error: `Batch ${batchesProcessed + 1} returned non-array.`, batchesProcessed, records };
        }
        if (rawBatch.length > batchSize) {
          return { ok: false, code: "BOUNDED_LIMIT_EXCEEDED", error: `Batch ${batchesProcessed + 1} exceeded batchSize ${batchSize}.`, batchesProcessed, records };
        }
        if (rawBatch.length === 0) break;

        if (lastId !== null) {
          const first = rawBatch.find(r => r && typeof r === "object" && r._id !== undefined);
          if (!first || first._id === undefined || first._id === null) {
            return { ok: false, code: "MISSING_PAGINATION_KEY", error: `Missing _id boundary key in '${colName}'.`, batchesProcessed, records };
          }
          const cmpRes = compareKeysetIds(first._id, lastId);
          if (!cmpRes.ok) {
            return { ok: false, code: cmpRes.code, error: `${cmpRes.error} in '${colName}'.`, batchesProcessed, records };
          }
          if (cmpRes.cmp <= 0) {
            return { ok: false, code: "KEYSET_ORDER_REGRESSION", error: `Non-advancing keyset _id boundary in '${colName}'.`, batchesProcessed, records };
          }
        }

        batchesProcessed++;
        for (const row of rawBatch) {
          if (row && typeof row === "object" && !Array.isArray(row)) {
            records.push(row);
          }
        }

        if (options.stopAfterCount && records.length >= options.stopAfterCount) break;
        if (rawBatch.length < batchSize) break;
        const tail = rawBatch[rawBatch.length - 1];
        if (!tail || tail._id === undefined || tail._id === null) {
          return { ok: false, code: "MISSING_PAGINATION_KEY", error: `Missing _id boundary key in '${colName}'.`, batchesProcessed, records };
        }
        const tailClass = classifyKeysetId(tail._id);
        if (!tailClass.ok) {
          return { ok: false, code: tailClass.code, error: `${tailClass.error} in '${colName}'.`, batchesProcessed, records };
        }
        if (rawBatch.length > 1 && rawBatch[0] && rawBatch[0]._id !== undefined) {
          const spanCmp = compareKeysetIds(tail._id, rawBatch[0]._id);
          if (!spanCmp.ok) {
            return { ok: false, code: spanCmp.code, error: `${spanCmp.error} in '${colName}'.`, batchesProcessed, records };
          }
          if (spanCmp.cmp < 0) {
            return { ok: false, code: "KEYSET_ORDER_REGRESSION", error: `Batch internal keyset order regression in '${colName}'.`, batchesProcessed, records };
          }
        }
        lastId = tail._id;
      } catch (batchErr) {
        return { ok: false, code: "QUERY_FAILED", error: scrubSensitiveMessage(batchErr.message), batchesProcessed, records };
      }
    }

    return { ok: true, batchesProcessed, boundedMode: "KEYSET_PAGINATED", records };
  }

  // Fallback for minimal mock queries lacking .limit() (enforces max cap strictly)
  try {
    let q = probeQuery;
    if (typeof q.select === "function") q = q.select(projection);
    if (typeof q.sort === "function") q = q.sort({ _id: 1 });
    const rawAll = typeof q.lean === "function" ? await q.lean() : await q;
    if (!Array.isArray(rawAll)) {
      return { ok: false, code: "INVALID_QUERY_RESULT", error: `Query for '${colName}' returned non-array.`, batchesProcessed: 0, records: [] };
    }
    if (rawAll.length > DEFAULT_SCAN_LIMITS.maxPrimaryBatchSize) {
      return {
        ok: false,
        code: "UNBOUNDED_MOCK_EXCEEDS_LIMIT",
        error: `Unpaginated mock '${colName}' (${rawAll.length}) exceeds cap ${DEFAULT_SCAN_LIMITS.maxPrimaryBatchSize}.`,
        batchesProcessed: 0,
        records: []
      };
    }
    return { ok: true, batchesProcessed: rawAll.length > 0 ? Math.ceil(rawAll.length / batchSize) : 0, boundedMode: "SYNTHETIC_CHUNKED", records: rawAll.filter(r => r && typeof r === "object") };
  } catch (err) {
    return { ok: false, code: "QUERY_FAILED", error: scrubSensitiveMessage(err.message), batchesProcessed: 0, records: [] };
  }
}

function emptyCounts() {
  return {
    SYNCHRONIZED_MATCH: 0,
    EMBEDDED_ONLY: 0,
    PRIMARY_ONLY: 0,
    DUPLICATE_IN_STORE: 0,
    DUPLICATE_IN_PRIMARY: 0,
    YEAR_CONFLICT: 0,
    MISSING_IDENTIFIER: 0,
    AMBIGUOUS_IDENTIFIER: 0,
    UNVERSIONED: 0,
    CONFIGURATION_MISMATCH: 0,
    HEURISTIC_MATCH: 0,
    UNVERIFIABLE_REFERENCE: 0,
    SCAN_INCOMPLETE: 0
  };
}

function emptyReferenceIntegrity() {
  return {
    verifiedCount: 0,
    missingReferenceCount: 0,
    malformedReferenceCount: 0,
    unresolvedReferenceCount: 0,
    unverifiableCount: 0,
    conflictCount: 0
  };
}

function mergeReferenceIntegrity(target, src) {
  if (!target || !src) return;
  target.verifiedCount += src.verifiedCount || 0;
  target.missingReferenceCount += src.missingReferenceCount || 0;
  target.malformedReferenceCount += src.malformedReferenceCount || 0;
  target.unresolvedReferenceCount += src.unresolvedReferenceCount || 0;
  target.unverifiableCount += src.unverifiableCount || 0;
  target.conflictCount += src.conflictCount || 0;
}

function normalizeRefIdForLookup(raw) {
  if (typeof raw !== "string") return "";
  const t = raw.trim();
  return OBJECT_ID_HEX_REGEX.test(t) ? t.toLowerCase() : t;
}

function buildKnownYearsContext(knownYears, knownYearsAvailable = true) {
  if (knownYearsAvailable === false) {
    return { supplied: true, available: false, byId: new Map(), usesObjectIdHex: false };
  }
  if (!Array.isArray(knownYears)) {
    return { supplied: false, available: false, byId: new Map(), usesObjectIdHex: false };
  }
  const byId = new Map();
  let hexCount = 0;
  let nonEmptyIdCount = 0;
  for (const y of knownYears) {
    if (!y || typeof y !== "object") continue;
    const idSt = inspectValueState(y, "_id");
    if (idSt.state === VALUE_STATES.VALUE) {
      nonEmptyIdCount++;
      if (OBJECT_ID_HEX_REGEX.test(idSt.value)) hexCount++;
      byId.set(normalizeRefIdForLookup(idSt.value), y);
    }
  }
  return {
    supplied: true,
    available: true,
    byId,
    usesObjectIdHex: nonEmptyIdCount > 0 && hexCount === nonEmptyIdCount
  };
}

function inspectSingleDocAcademicYearRef(doc, yearFieldSt, yearsCtx) {
  const refSt = inspectValueState(doc, "academicYearId");
  if (refSt.state === VALUE_STATES.ABSENT || refSt.state === VALUE_STATES.NULL) {
    return { state: "MISSING_REF", unverifiable: true };
  }
  if (refSt.state === VALUE_STATES.MALFORMED || refSt.state === VALUE_STATES.EMPTY_STRING) {
    return { state: "MALFORMED_REF", unverifiable: true, code: "MALFORMED_YEAR_REFERENCE" };
  }

  const refVal = refSt.value;
  if (/\s/.test(refVal) || !/^[A-Za-z0-9_-]{1,64}$/.test(refVal)) {
    return { state: "MALFORMED_REF", unverifiable: true, code: "MALFORMED_YEAR_REFERENCE" };
  }

  if (!yearsCtx || !yearsCtx.supplied || !yearsCtx.available) {
    if (yearsCtx && yearsCtx.usesObjectIdHex && !OBJECT_ID_HEX_REGEX.test(refVal)) {
      return { state: "MALFORMED_REF", unverifiable: true, code: "MALFORMED_YEAR_REFERENCE" };
    }
    return { state: "UNRESOLVED_REF", unverifiable: true, code: "UNRESOLVED_YEAR_REFERENCE", refKey: normalizeRefIdForLookup(refVal) };
  }

  const lookupKey = normalizeRefIdForLookup(refVal);
  const resolvedYear = yearsCtx.byId.get(lookupKey);
  if (!resolvedYear) {
    if (yearsCtx.usesObjectIdHex && !OBJECT_ID_HEX_REGEX.test(refVal)) {
      return { state: "MALFORMED_REF", unverifiable: true, code: "MALFORMED_YEAR_REFERENCE" };
    }
    return { state: "UNRESOLVED_REF", unverifiable: true, code: "UNRESOLVED_YEAR_REFERENCE", refKey: lookupKey };
  }

  const targetCodeSt = inspectAcademicYearField(resolvedYear, "yearCode");
  if (targetCodeSt.state !== VALUE_STATES.VALUE) {
    return { state: "CONFLICT_REF", unverifiable: false, code: "TARGET_ACADEMIC_YEAR_INVALID_CODE", refKey: lookupKey };
  }
  if (yearFieldSt.state !== VALUE_STATES.VALUE) {
    return { state: "CONFLICT_REF", unverifiable: false, code: "ACADEMIC_YEAR_STRING_MISSING_OR_MALFORMED_FOR_REF", refKey: lookupKey };
  }
  if (!areEquivalentYearCodes(yearFieldSt.value, targetCodeSt.value)) {
    return { state: "CONFLICT_REF", unverifiable: false, code: "ACADEMIC_YEAR_ID_CODE_CONFLICT", refKey: lookupKey };
  }

  return { state: "VERIFIED_REF", unverifiable: false, refKey: lookupKey, resolvedNormalizedYear: targetCodeSt.normalized };
}

function recordRefEvaluation(refIntegrity, evalRes) {
  if (!evalRes) return;
  if (evalRes.state === "VERIFIED_REF") {
    refIntegrity.verifiedCount++;
  } else if (evalRes.state === "MISSING_REF") {
    refIntegrity.missingReferenceCount++;
    refIntegrity.unverifiableCount++;
  } else if (evalRes.state === "MALFORMED_REF") {
    refIntegrity.malformedReferenceCount++;
    refIntegrity.unverifiableCount++;
  } else if (evalRes.state === "UNRESOLVED_REF") {
    refIntegrity.unresolvedReferenceCount++;
    refIntegrity.unverifiableCount++;
  } else if (evalRes.state === "CONFLICT_REF") {
    refIntegrity.conflictCount++;
  }
}

/**
 * Evaluate academicYearId reference integrity for a single document or matched store/primary pair.
 * Separates unverifiable (null/undefined, malformed, unresolved) references from confirmed conflicts.
 */
function evaluatePairYearReferences(domain, storeItem, primaryDoc, yearsCtx, counts, refIntegrity, findings, toRef, rawKey) {
  let hasConflict = false;
  let hasUnverifiableNonNull = false;
  const opaque = toRef(domain, rawKey);

  let primEval = null;
  if (primaryDoc) {
    const pYrSt = inspectAcademicYearField(primaryDoc, "academicYear");
    primEval = inspectSingleDocAcademicYearRef(primaryDoc, pYrSt, yearsCtx);
    recordRefEvaluation(refIntegrity, primEval);
    if (primEval.state === "CONFLICT_REF") {
      hasConflict = true;
      findings.push({ domain, status: RECONCILIATION_STATUSES.YEAR_CONFLICT, source: "primary", code: primEval.code, opaqueRef: opaque });
    } else if (primEval.state === "MALFORMED_REF" || primEval.state === "UNRESOLVED_REF") {
      hasUnverifiableNonNull = true;
      counts.UNVERIFIABLE_REFERENCE++;
      findings.push({ domain, status: RECONCILIATION_STATUSES.UNVERIFIABLE_REFERENCE, source: "primary", code: primEval.code, opaqueRef: opaque });
    }
  }

  let storeEval = null;
  if (storeItem && hasOwn(storeItem, "academicYearId") && storeItem.academicYearId !== undefined) {
    const sYrSt = inspectAcademicYearField(storeItem, "academicYear");
    storeEval = inspectSingleDocAcademicYearRef(storeItem, sYrSt, yearsCtx);
    recordRefEvaluation(refIntegrity, storeEval);
    if (storeEval.state === "CONFLICT_REF") {
      hasConflict = true;
      findings.push({ domain, status: RECONCILIATION_STATUSES.YEAR_CONFLICT, source: "store", code: storeEval.code, opaqueRef: opaque });
    } else if (storeEval.state === "MALFORMED_REF" || storeEval.state === "UNRESOLVED_REF") {
      hasUnverifiableNonNull = true;
      counts.UNVERIFIABLE_REFERENCE++;
      findings.push({ domain, status: RECONCILIATION_STATUSES.UNVERIFIABLE_REFERENCE, source: "store", code: storeEval.code, opaqueRef: opaque });
    }
  }

  if (storeEval && primEval && storeEval.refKey && primEval.refKey && storeEval.refKey !== primEval.refKey) {
    hasConflict = true;
    refIntegrity.conflictCount++;
    findings.push({ domain, status: RECONCILIATION_STATUSES.YEAR_CONFLICT, code: "STORE_VS_PRIMARY_ACADEMIC_YEAR_ID_CONFLICT", opaqueRef: opaque });
  }

  return { hasConflict, hasUnverifiableNonNull };
}

/**
 * Strip sensitive student PII/metrics immediately at the ingestion boundary, preserving ONLY
 * reconciliation metadata (academicYear, optional academicYearId, marks subject keys & mark year metadata).
 */
function sanitizeStudentMapAtIngestion(rawStudentsMap, maxEntries) {
  if (rawStudentsMap !== undefined && rawStudentsMap !== null && (typeof rawStudentsMap !== "object" || Array.isArray(rawStudentsMap))) {
    return { ok: false, error: "Malformed students map in AcademicStore.", entryCount: 0, sanitizedMap: null };
  }
  const keys = rawStudentsMap ? Object.keys(rawStudentsMap) : [];
  if (keys.length > maxEntries) {
    return {
      ok: false,
      error: `STUDENT_MAP_LIMIT_EXCEEDED: ${keys.length} student map entries exceed limit ${maxEntries}.`,
      entryCount: keys.length,
      sanitizedMap: null
    };
  }

  const sanitizedMap = Object.create(null);
  for (const stuKey of keys) {
    const rawEntry = rawStudentsMap[stuKey];
    if (!rawEntry || typeof rawEntry !== "object" || Array.isArray(rawEntry)) {
      sanitizedMap[stuKey] = rawEntry;
      continue;
    }
    const cleanStu = Object.create(null);
    if (hasOwn(rawEntry, "academicYear")) cleanStu.academicYear = rawEntry.academicYear;
    if (hasOwn(rawEntry, "academicYearId")) cleanStu.academicYearId = rawEntry.academicYearId;

    if (hasOwn(rawEntry, "marks") && rawEntry.marks !== undefined && rawEntry.marks !== null) {
      if (typeof rawEntry.marks === "object" && !Array.isArray(rawEntry.marks)) {
        const cleanMarks = Object.create(null);
        for (const subId of Object.keys(rawEntry.marks)) {
          const m = rawEntry.marks[subId];
          if (!m || typeof m !== "object" || Array.isArray(m)) {
            cleanMarks[subId] = null;
            continue;
          }
          const cleanMark = Object.create(null);
          if (hasOwn(m, "academicYear")) cleanMark.academicYear = m.academicYear;
          if (hasOwn(m, "academicYearId")) cleanMark.academicYearId = m.academicYearId;
          cleanMarks[subId] = cleanMark;
        }
        cleanStu.marks = cleanMarks;
      } else {
        cleanStu.marks = "malformed";
      }
    }
    sanitizedMap[stuKey] = cleanStu;
  }

  return { ok: true, entryCount: keys.length, sanitizedMap };
}

function bumpStatus(counts, status) {
  if (hasOwn(counts, status)) counts[status]++;
}

/**
 * Domain A — Reconcile AcademicStore.activeAcademicYear & AcademicStore.academicYears vs AcademicYear docs.
 */
function reconcileConfiguration(store, knownYears = [], options = {}) {
  const toRef = options.toOpaqueRef || createOpaqueRefGenerator();
  const maxArr = options.maxEmbeddedArrayLength || DEFAULT_SCAN_LIMITS.defaultEmbeddedArrayLimit;
  const counts = emptyCounts();
  const findings = [];

  if (options.primaryScanOk === false || options.storeScanOk === false || !Array.isArray(knownYears)) {
    counts.SCAN_INCOMPLETE++;
    findings.push({
      domain: "configuration",
      status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE,
      code: options.storeScanOk === false ? "STORE_SCAN_FAILED" : "PRIMARY_SCAN_FAILED",
      opaqueRef: toRef("cfg", "scan_incomplete")
    });
    return { ok: false, status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, counts, findings };
  }

  const activeDocs = knownYears.filter(y => y && y.status === "active");
  const activeStateInStore = store ? inspectAcademicYearField(store, "activeAcademicYear") : { state: VALUE_STATES.ABSENT, value: undefined, validSyntax: false };

  let configStatus = RECONCILIATION_STATUSES.SYNCHRONIZED_MATCH;

  if (!store) {
    if (activeDocs.length > 0) {
      configStatus = RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH;
      counts.CONFIGURATION_MISMATCH++;
      findings.push({
        domain: "configuration",
        status: RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH,
        code: "STORE_MISSING_WITH_ACTIVE_YEAR",
        storeActiveYearState: VALUE_STATES.ABSENT,
        opaqueRef: toRef("cfg", "store_missing")
      });
    } else {
      counts.SYNCHRONIZED_MATCH++;
    }
    return { ok: true, status: configStatus, storeActiveYearState: VALUE_STATES.ABSENT, counts, findings };
  }

  if (activeDocs.length > 1) {
    configStatus = RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH;
    counts.CONFIGURATION_MISMATCH++;
    findings.push({
      domain: "configuration",
      status: RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH,
      code: "MULTIPLE_ACTIVE_YEARS",
      activeYearsCount: activeDocs.length,
      storeActiveYearState: activeStateInStore.state,
      opaqueRef: toRef("cfg", "multiple_active")
    });
  } else if (activeStateInStore.state === VALUE_STATES.MALFORMED) {
    configStatus = RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH;
    counts.CONFIGURATION_MISMATCH++;
    findings.push({
      domain: "configuration",
      status: RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH,
      code: activeStateInStore.reason === "INVALID_YEAR_SYNTAX" ? "INVALID_STORE_ACTIVE_YEAR_SYNTAX" : "MALFORMED_STORE_ACTIVE_YEAR",
      storeActiveYearState: VALUE_STATES.MALFORMED,
      opaqueRef: toRef("cfg", "malformed_active")
    });
  } else if (activeDocs.length === 0) {
    if (activeStateInStore.state === VALUE_STATES.VALUE) {
      configStatus = RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH;
      counts.CONFIGURATION_MISMATCH++;
      findings.push({
        domain: "configuration",
        status: RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH,
        code: "STALE_STORE_ACTIVE_YEAR_WITHOUT_ACTIVE_DOC",
        storeActiveYearState: activeStateInStore.state,
        opaqueRef: toRef("cfg", activeStateInStore.value)
      });
    } else {
      counts.SYNCHRONIZED_MATCH++;
    }
  } else {
    // Exactly one active AcademicYear doc
    const authYearSt = inspectAcademicYearField(activeDocs[0], "yearCode");
    if (authYearSt.state !== VALUE_STATES.VALUE) {
      configStatus = RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH;
      counts.CONFIGURATION_MISMATCH++;
      findings.push({
        domain: "configuration",
        status: RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH,
        code: "INVALID_ACTIVE_YEAR_DOC_SYNTAX",
        storeActiveYearState: activeStateInStore.state,
        opaqueRef: toRef("cfg", "invalid_active_doc")
      });
    } else if (activeStateInStore.state !== VALUE_STATES.VALUE) {
      configStatus = RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH;
      counts.CONFIGURATION_MISMATCH++;
      findings.push({
        domain: "configuration",
        status: RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH,
        code: `STORE_ACTIVE_YEAR_${activeStateInStore.state}`,
        storeActiveYearState: activeStateInStore.state,
        opaqueRef: toRef("cfg", activeStateInStore.state)
      });
    } else if (!areEquivalentYearCodes(activeStateInStore.value, authYearSt.value)) {
      const knownMatch = knownYears.find(y => y && areEquivalentYearCodes(y.yearCode, activeStateInStore.value));
      configStatus = RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH;
      counts.CONFIGURATION_MISMATCH++;
      findings.push({
        domain: "configuration",
        status: RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH,
        code: knownMatch ? "ACTIVE_YEAR_POINTER_MISMATCH" : "UNKNOWN_ACTIVE_YEAR_POINTER",
        storeActiveYearState: activeStateInStore.state,
        opaqueRef: toRef("cfg", activeStateInStore.value)
      });
    } else {
      counts.SYNCHRONIZED_MATCH++;
    }
  }

  // Validate AcademicStore.academicYears mirror if populated
  if (hasOwn(store, "academicYears") && store.academicYears !== undefined) {
    if (!Array.isArray(store.academicYears)) {
      configStatus = RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH;
      counts.CONFIGURATION_MISMATCH++;
      findings.push({
        domain: "configuration",
        status: RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH,
        code: "MALFORMED_ACADEMIC_YEARS_MIRROR",
        opaqueRef: toRef("cfg", "malformed_mirror")
      });
    } else if (store.academicYears.length > maxArr) {
      counts.SCAN_INCOMPLETE++;
      return { ok: false, status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, storeActiveYearState: activeStateInStore.state, counts, findings };
    } else if (store.academicYears.length > 0) {
      const mirrorNormalizedCodes = new Set();
      for (const m of store.academicYears) {
        const ySt = inspectAcademicYearField(m, "yearCode");
        if (ySt.state !== VALUE_STATES.VALUE) {
          configStatus = RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH;
          counts.CONFIGURATION_MISMATCH++;
          findings.push({
            domain: "configuration",
            status: RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH,
            code: "INVALID_MIRROR_YEAR_ENTRY",
            opaqueRef: toRef("cfg_m", String(ySt.value || ySt.state))
          });
          continue;
        }
        if (mirrorNormalizedCodes.has(ySt.normalized)) {
          configStatus = RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH;
          counts.CONFIGURATION_MISMATCH++;
          findings.push({
            domain: "configuration",
            status: RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH,
            code: "DUPLICATE_YEAR_IN_STORE_MIRROR",
            opaqueRef: toRef("cfg_m", `dup_${ySt.normalized}`)
          });
          continue;
        }
        mirrorNormalizedCodes.add(ySt.normalized);
        const authDoc = knownYears.find(ky => ky && areEquivalentYearCodes(ky.yearCode, ySt.value));
        if (!authDoc) {
          configStatus = RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH;
          counts.CONFIGURATION_MISMATCH++;
          findings.push({
            domain: "configuration",
            status: RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH,
            code: "UNKNOWN_YEAR_IN_STORE_MIRROR",
            opaqueRef: toRef("cfg_m", ySt.value)
          });
        } else if (m.status && authDoc.status && m.status !== authDoc.status) {
          configStatus = RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH;
          counts.CONFIGURATION_MISMATCH++;
          findings.push({
            domain: "configuration",
            status: RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH,
            code: "STALE_MIRROR_STATUS",
            opaqueRef: toRef("cfg_m", ySt.value)
          });
        }
      }
      for (const ky of knownYears) {
        const kyNorm = ky ? normalizeAcademicYearCode(ky.yearCode) : null;
        if (kyNorm && !mirrorNormalizedCodes.has(kyNorm)) {
          configStatus = RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH;
          counts.CONFIGURATION_MISMATCH++;
          findings.push({
            domain: "configuration",
            status: RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH,
            code: "MISSING_YEAR_IN_STORE_MIRROR",
            opaqueRef: toRef("cfg_m", ky.yearCode)
          });
        }
      }
    }
  }

  return {
    ok: true,
    status: configStatus,
    storeActiveYearState: activeStateInStore.state,
    counts,
    findings
  };
}

/**
 * Shared verified-ID extractor ensuring malformed or conflicting primary/secondary IDs fail safely.
 */
function extractDualFieldId(item, primaryKey, secondaryKey) {
  const p = inspectValueState(item, primaryKey);
  const s = secondaryKey ? inspectValueState(item, secondaryKey) : { state: VALUE_STATES.ABSENT, value: undefined };

  if (p.state === VALUE_STATES.MALFORMED || s.state === VALUE_STATES.MALFORMED) {
    return { ok: false, status: RECONCILIATION_STATUSES.AMBIGUOUS_IDENTIFIER, reason: "Malformed non-scalar identifier" };
  }
  if (p.state === VALUE_STATES.VALUE && s.state === VALUE_STATES.VALUE && p.value !== s.value) {
    return { ok: false, status: RECONCILIATION_STATUSES.AMBIGUOUS_IDENTIFIER, reason: `Conflicting ${primaryKey} vs ${secondaryKey}` };
  }
  const idVal = p.state === VALUE_STATES.VALUE ? p.value : (s.state === VALUE_STATES.VALUE ? s.value : null);
  if (!idVal) {
    return { ok: false, status: RECONCILIATION_STATUSES.MISSING_IDENTIFIER, reason: `Missing ${primaryKey}/${secondaryKey || ""}` };
  }
  return { ok: true, id: idVal };
}

function indexPrimaryById(primaryDocs, extractFn) {
  const map = new Map();
  const duplicates = new Set();
  const ambiguous = [];
  const missing = [];

  for (let i = 0; i < primaryDocs.length; i++) {
    const doc = primaryDocs[i];
    const res = extractFn(doc);
    if (!res.ok) {
      if (res.status === RECONCILIATION_STATUSES.AMBIGUOUS_IDENTIFIER) ambiguous.push(i);
      else missing.push(i);
      continue;
    }
    if (map.has(res.id)) {
      duplicates.add(res.id);
      map.get(res.id).push(doc);
    } else {
      map.set(res.id, [doc]);
    }
  }
  return { map, duplicates, ambiguous, missing };
}

function compareYearStates(storeItem, primaryDoc) {
  const sY = inspectAcademicYearField(storeItem, "academicYear");
  const pY = inspectAcademicYearField(primaryDoc, "academicYear");

  if (sY.state === VALUE_STATES.MALFORMED || pY.state === VALUE_STATES.MALFORMED) {
    return {
      status: RECONCILIATION_STATUSES.YEAR_CONFLICT,
      detail: "INVALID_YEAR_SYNTAX",
      malformedYearSyntax: true,
      sState: sY.state,
      pState: pY.state
    };
  }
  const sHas = sY.state === VALUE_STATES.VALUE;
  const pHas = pY.state === VALUE_STATES.VALUE;
  if (!sHas && !pHas) {
    return { status: RECONCILIATION_STATUSES.UNVERSIONED, sState: sY.state, pState: pY.state };
  }
  if (sHas !== pHas) {
    return { status: RECONCILIATION_STATUSES.YEAR_CONFLICT, detail: "MISSING_YEAR_ON_ONE_SIDE", sState: sY.state, pState: pY.state };
  }
  if (!areEquivalentYearCodes(sY.value, pY.value)) {
    return { status: RECONCILIATION_STATUSES.YEAR_CONFLICT, detail: "MISMATCHED_YEAR_CODES", sState: sY.state, pState: pY.state };
  }
  return { status: RECONCILIATION_STATUSES.SYNCHRONIZED_MATCH, sState: sY.state, pState: pY.state };
}

function buildFailedDomainResult(domain, failedCollections, storeArrayForDiagnostics, toRef, extra = {}) {
  const counts = emptyCounts();
  counts.SCAN_INCOMPLETE = 1;
  const embeddedCount = Array.isArray(storeArrayForDiagnostics) ? storeArrayForDiagnostics.length : 0;
  const diagnosticItems = Array.isArray(storeArrayForDiagnostics)
    ? storeArrayForDiagnostics.slice(0, 50).map((item, idx) => {
        const yrSt = item && typeof item === "object" ? inspectAcademicYearField(item, "academicYear") : { state: VALUE_STATES.MALFORMED };
        return {
          domain,
          diagnosticOnly: true,
          source: "store",
          yearState: yrSt.state,
          opaqueRef: toRef(`${domain}_diag`, String(idx))
        };
      })
    : [];
  const findings = [{
    domain,
    status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE,
    code: failedCollections.includes("academicStores") ? "STORE_SCAN_FAILED" : "PRIMARY_SCAN_FAILED",
    failedCollections: failedCollections.slice(),
    embeddedDiagnosticCount: embeddedCount,
    opaqueRef: toRef(domain, `incomplete_${failedCollections.join("_")}`)
  }];
  return {
    ok: false,
    status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE,
    counts,
    findings,
    restrictedDiagnosticEvidence: diagnosticItems,
    referenceIntegrity: emptyReferenceIntegrity(),
    error: `Primary/store scan incomplete for '${domain}': ${failedCollections.join(", ")}.`,
    ...extra
  };
}

/**
 * Core set reconciliation shared cleanly across dailyAttendance, assignments, notes, and notices.
 */
function reconcileIdKeyedDomain(domain, storeArray, primaryDocs, idExtractor, options = {}) {
  const toRef = options.toOpaqueRef || createOpaqueRefGenerator();
  const maxArr = options.maxEmbeddedArrayLength || DEFAULT_SCAN_LIMITS.defaultEmbeddedArrayLimit;
  const counts = emptyCounts();
  const referenceIntegrity = emptyReferenceIntegrity();
  const findings = [];

  if (options.primaryScanOk === false || options.storeScanOk === false) {
    const failedCols = Array.isArray(options.failedCollections) && options.failedCollections.length > 0
      ? options.failedCollections
      : [options.storeScanOk === false ? "academicStores" : domain];
    return buildFailedDomainResult(domain, failedCols, storeArray, toRef);
  }

  if (storeArray !== undefined && storeArray !== null && !Array.isArray(storeArray)) {
    counts.SCAN_INCOMPLETE++;
    findings.push({ domain, status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, code: "MALFORMED_STORE_ARRAY", opaqueRef: toRef(domain, "bad_arr") });
    return { ok: false, status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, counts, referenceIntegrity, findings, error: `Malformed ${domain} array in store.` };
  }
  const storeList = Array.isArray(storeArray) ? storeArray : [];
  if (storeList.length > maxArr) {
    counts.SCAN_INCOMPLETE++;
    findings.push({ domain, status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, code: "EMBEDDED_ARRAY_LIMIT_EXCEEDED", opaqueRef: toRef(domain, "arr_limit") });
    return { ok: false, status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, counts, referenceIntegrity, findings, error: `${domain} length (${storeList.length}) exceeds limit ${maxArr}.` };
  }

  const yearsCtx = buildKnownYearsContext(options.knownYears, options.knownYearsAvailable);
  const primaryExtractor = typeof options.primaryIdExtractor === "function" ? options.primaryIdExtractor : idExtractor;
  const primIdx = indexPrimaryById(primaryDocs || [], primaryExtractor);
  for (const idx of primIdx.ambiguous) {
    counts.AMBIGUOUS_IDENTIFIER++;
    findings.push({ domain, status: RECONCILIATION_STATUSES.AMBIGUOUS_IDENTIFIER, source: "primary", opaqueRef: toRef(`${domain}_p`, `idx_${idx}`) });
  }
  for (const idx of primIdx.missing) {
    counts.MISSING_IDENTIFIER++;
    findings.push({ domain, status: RECONCILIATION_STATUSES.MISSING_IDENTIFIER, source: "primary", opaqueRef: toRef(`${domain}_p`, `miss_${idx}`) });
  }
  for (const dupId of primIdx.duplicates) {
    counts.DUPLICATE_IN_PRIMARY++;
    findings.push({ domain, status: RECONCILIATION_STATUSES.DUPLICATE_IN_PRIMARY, opaqueRef: toRef(domain, dupId), count: primIdx.map.get(dupId).length });
  }

  const storeSeen = new Map();
  const matchedPrimaryIds = new Set();

  for (let i = 0; i < storeList.length; i++) {
    const item = storeList[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      counts.AMBIGUOUS_IDENTIFIER++;
      findings.push({ domain, status: RECONCILIATION_STATUSES.AMBIGUOUS_IDENTIFIER, source: "store", opaqueRef: toRef(`${domain}_s`, `bad_${i}`) });
      continue;
    }

    const idRes = idExtractor(item);
    if (!idRes.ok) {
      if (idRes.status === RECONCILIATION_STATUSES.MISSING_IDENTIFIER && typeof options.onMissingStoreId === "function") {
        const heuristicRes = options.onMissingStoreId(item, i, primaryDocs || [], counts, findings, toRef, { yearsCtx, referenceIntegrity });
        if (heuristicRes && heuristicRes.matchedPrimaryId) {
          matchedPrimaryIds.add(heuristicRes.matchedPrimaryId);
        }
        continue;
      }
      bumpStatus(counts, idRes.status);
      findings.push({ domain, status: idRes.status, source: "store", opaqueRef: toRef(`${domain}_s`, `err_${i}`) });
      continue;
    }

    if (storeSeen.has(idRes.id)) {
      counts.DUPLICATE_IN_STORE++;
      findings.push({ domain, status: RECONCILIATION_STATUSES.DUPLICATE_IN_STORE, opaqueRef: toRef(domain, idRes.id) });
      continue;
    }
    storeSeen.set(idRes.id, item);

    if (primIdx.duplicates.has(idRes.id)) {
      matchedPrimaryIds.add(idRes.id);
      continue;
    }

    let resolvedPrimKey = idRes.id;
    let primHits = primIdx.map.get(resolvedPrimKey);
    if ((!primHits || primHits.length === 0) && Array.isArray(idRes.alternatePrimaryIds)) {
      for (const altId of idRes.alternatePrimaryIds) {
        if (primIdx.duplicates.has(altId)) {
          matchedPrimaryIds.add(altId);
          primHits = null;
          resolvedPrimKey = altId;
          break;
        }
        const altHits = primIdx.map.get(altId);
        if (altHits && altHits.length > 0 && (!idRes.canMatchPrimary || altHits.some(pd => idRes.canMatchPrimary(item, pd)))) {
          primHits = altHits;
          resolvedPrimKey = altId;
          break;
        }
      }
    }

    if (primIdx.duplicates.has(resolvedPrimKey)) {
      matchedPrimaryIds.add(resolvedPrimKey);
      continue;
    }

    if (!primHits || primHits.length === 0) {
      const yr = inspectAcademicYearField(item, "academicYear");
      const refEval = evaluatePairYearReferences(domain, item, null, yearsCtx, counts, referenceIntegrity, findings, toRef, idRes.id);
      if (yr.state === VALUE_STATES.MALFORMED) {
        counts.YEAR_CONFLICT++;
        findings.push({ domain, status: RECONCILIATION_STATUSES.YEAR_CONFLICT, source: "store", code: "MALFORMED_ACADEMIC_YEAR_SYNTAX", yearState: yr.state, opaqueRef: toRef(domain, idRes.id) });
      } else if (yr.state !== VALUE_STATES.VALUE && !refEval.hasConflict) {
        counts.UNVERSIONED++;
        findings.push({ domain, status: RECONCILIATION_STATUSES.UNVERSIONED, source: "store", yearState: yr.state, opaqueRef: toRef(domain, idRes.id) });
      }
      counts.EMBEDDED_ONLY++;
      findings.push({ domain, status: RECONCILIATION_STATUSES.EMBEDDED_ONLY, yearState: yr.state, opaqueRef: toRef(domain, idRes.id) });
    } else {
      matchedPrimaryIds.add(resolvedPrimKey);
      const cmp = compareYearStates(item, primHits[0]);
      const refEval = evaluatePairYearReferences(domain, item, primHits[0], yearsCtx, counts, referenceIntegrity, findings, toRef, idRes.id);

      if (cmp.status === RECONCILIATION_STATUSES.YEAR_CONFLICT || refEval.hasConflict) {
        counts.YEAR_CONFLICT++;
        if (cmp.status === RECONCILIATION_STATUSES.YEAR_CONFLICT) {
          findings.push({
            domain,
            status: RECONCILIATION_STATUSES.YEAR_CONFLICT,
            code: cmp.detail,
            storeYearState: cmp.sState,
            primaryYearState: cmp.pState,
            opaqueRef: toRef(domain, idRes.id)
          });
        }
      } else if (refEval.hasUnverifiableNonNull) {
        // Unverifiable non-null reference already recorded in counts.UNVERIFIABLE_REFERENCE + findings; do NOT classify as SYNCHRONIZED_MATCH
        if (cmp.status === RECONCILIATION_STATUSES.UNVERSIONED) {
          counts.UNVERSIONED++;
          findings.push({ domain, status: RECONCILIATION_STATUSES.UNVERSIONED, storeYearState: cmp.sState, primaryYearState: cmp.pState, opaqueRef: toRef(domain, idRes.id) });
        }
      } else {
        bumpStatus(counts, cmp.status);
        if (cmp.status !== RECONCILIATION_STATUSES.SYNCHRONIZED_MATCH) {
          findings.push({
            domain,
            status: cmp.status,
            storeYearState: cmp.sState,
            primaryYearState: cmp.pState,
            opaqueRef: toRef(domain, idRes.id)
          });
        }
      }
    }
  }

  for (const [pid, docs] of primIdx.map.entries()) {
    if (!matchedPrimaryIds.has(pid) && !primIdx.duplicates.has(pid)) {
      const yr = inspectAcademicYearField(docs[0], "academicYear");
      const refEval = evaluatePairYearReferences(domain, null, docs[0], yearsCtx, counts, referenceIntegrity, findings, toRef, pid);
      if (yr.state === VALUE_STATES.MALFORMED) {
        counts.YEAR_CONFLICT++;
        findings.push({ domain, status: RECONCILIATION_STATUSES.YEAR_CONFLICT, source: "primary", code: "MALFORMED_ACADEMIC_YEAR_SYNTAX", yearState: yr.state, opaqueRef: toRef(domain, pid) });
      } else if (yr.state !== VALUE_STATES.VALUE && !refEval.hasConflict) {
        counts.UNVERSIONED++;
      }
      counts.PRIMARY_ONLY++;
      findings.push({ domain, status: RECONCILIATION_STATUSES.PRIMARY_ONLY, yearState: yr.state, opaqueRef: toRef(domain, pid) });
    }
  }

  if (options.knownYearsAvailable === false) {
    counts.SCAN_INCOMPLETE++;
    findings.push({ domain, status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, code: "ACADEMIC_YEARS_UNAVAILABLE_FOR_REF_CHECK", opaqueRef: toRef(domain, "years_unavailable") });
    return { ok: false, status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, storeCount: storeList.length, primaryCount: (primaryDocs || []).length, counts, referenceIntegrity, findings, error: `Canonical AcademicYear dataset unavailable during '${domain}' reference validation.` };
  }

  return { ok: true, status: counts.SCAN_INCOMPLETE > 0 ? RECONCILIATION_STATUSES.SCAN_INCOMPLETE : "COMPLETED", storeCount: storeList.length, primaryCount: (primaryDocs || []).length, counts, referenceIntegrity, findings };
}

/**
 * Domain B — dailyAttendance vs Attendance (with explicit heuristic composite matching on missing IDs).
 */
function reconcileDailyAttendance(storeDailyAttendance, primaryAttendanceDocs, options = {}) {
  const attendanceCompositeKey = (rec) => {
    const sub = inspectValueState(rec, "subject");
    const div = inspectValueState(rec, "division");
    const sem = inspectValueState(rec, "semester");
    const iso = inspectValueState(rec, "isoDate");
    const dt = iso.state === VALUE_STATES.VALUE ? iso : inspectValueState(rec, "date");
    if (sub.state !== VALUE_STATES.VALUE || dt.state !== VALUE_STATES.VALUE) return null;
    const normSub = normalizeSubjectForComposite(sub.value);
    if (!normSub) return null;
    return `${normSub}::${(div.value || "").toLowerCase()}::${(sem.value || "").toLowerCase()}::${dt.value}`;
  };

  return reconcileIdKeyedDomain(
    "dailyAttendance",
    storeDailyAttendance,
    primaryAttendanceDocs,
    (item) => extractDualFieldId(item, "attendanceId", "id"),
    {
      ...options,
      onMissingStoreId: (item, idx, primDocs, counts, findings, toRef, extraCtx = {}) => {
        const compKey = attendanceCompositeKey(item);
        const sYr = inspectAcademicYearField(item, "academicYear");
        if (!compKey) {
          if (sYr.state === VALUE_STATES.MALFORMED) {
            counts.YEAR_CONFLICT++;
            findings.push({ domain: "dailyAttendance", status: RECONCILIATION_STATUSES.YEAR_CONFLICT, code: "MALFORMED_ACADEMIC_YEAR_SYNTAX", yearState: sYr.state, opaqueRef: toRef("att_s", `no_id_${idx}`) });
          } else if (sYr.state !== VALUE_STATES.VALUE) {
            counts.UNVERSIONED++;
          }
          counts.MISSING_IDENTIFIER++;
          findings.push({ domain: "dailyAttendance", status: RECONCILIATION_STATUSES.MISSING_IDENTIFIER, yearState: sYr.state, opaqueRef: toRef("att_s", `no_id_${idx}`) });
          return null;
        }
        const compMatches = primDocs.filter(pd => attendanceCompositeKey(pd) === compKey);
        if (compMatches.length === 1) {
          const cmp = compareYearStates(item, compMatches[0]);
          const refEval = extraCtx.yearsCtx && extraCtx.referenceIntegrity
            ? evaluatePairYearReferences("dailyAttendance", item, compMatches[0], extraCtx.yearsCtx, counts, extraCtx.referenceIntegrity, findings, toRef, compKey)
            : { hasConflict: false, hasUnverifiableNonNull: false };
          if (cmp.status === RECONCILIATION_STATUSES.YEAR_CONFLICT || refEval.hasConflict) {
            counts.YEAR_CONFLICT++;
            findings.push({ domain: "dailyAttendance", status: RECONCILIATION_STATUSES.YEAR_CONFLICT, code: cmp.detail, heuristicAttempted: true, opaqueRef: toRef("att_comp", compKey) });
          } else if (refEval.hasUnverifiableNonNull) {
            if (cmp.status === RECONCILIATION_STATUSES.UNVERSIONED) counts.UNVERSIONED++;
          } else {
            counts.HEURISTIC_MATCH++;
            if (cmp.status === RECONCILIATION_STATUSES.UNVERSIONED) counts.UNVERSIONED++;
            findings.push({
              domain: "dailyAttendance",
              status: RECONCILIATION_STATUSES.HEURISTIC_MATCH,
              heuristicBasis: "composite_subject_date_division_semester",
              yearState: cmp.sState,
              opaqueRef: toRef("att_comp", compKey)
            });
          }
          const primIdRes = extractDualFieldId(compMatches[0], "attendanceId", "id");
          return primIdRes.ok ? { matchedPrimaryId: primIdRes.id } : null;
        }
        if (compMatches.length > 1) {
          counts.AMBIGUOUS_IDENTIFIER++;
          findings.push({ domain: "dailyAttendance", status: RECONCILIATION_STATUSES.AMBIGUOUS_IDENTIFIER, heuristicBasis: "multiple_composite_matches", opaqueRef: toRef("att_comp", compKey) });
          return null;
        }
        if (sYr.state === VALUE_STATES.MALFORMED) {
          counts.YEAR_CONFLICT++;
        } else if (sYr.state !== VALUE_STATES.VALUE) {
          counts.UNVERSIONED++;
        }
        counts.MISSING_IDENTIFIER++;
        findings.push({ domain: "dailyAttendance", status: RECONCILIATION_STATUSES.MISSING_IDENTIFIER, yearState: sYr.state, opaqueRef: toRef("att_comp", compKey) });
        return null;
      }
    }
  );
}

/**
 * Domain C — assignments vs Assignment.
 * Explicitly respects base id vs `${id}_${student}` vs assignmentId, supports broadcast `student: "all"`,
 * and NEVER confuses submissions[].studentUsername with assignment identity.
 */
function extractAssignmentIdentity(item, isStore) {
  const aId = inspectValueState(item, "assignmentId");
  const baseId = inspectValueState(item, "id");
  const stu = inspectValueState(item, "student");

  if (aId.state === VALUE_STATES.MALFORMED || baseId.state === VALUE_STATES.MALFORMED || stu.state === VALUE_STATES.MALFORMED) {
    return { ok: false, status: RECONCILIATION_STATUSES.AMBIGUOUS_IDENTIFIER };
  }

  let derivedFromBase = null;
  if (baseId.state === VALUE_STATES.VALUE) {
    derivedFromBase = stu.state === VALUE_STATES.VALUE && !baseId.value.endsWith(`_${stu.value}`)
      ? `${baseId.value}_${stu.value}`
      : baseId.value;
  }

  if (aId.state === VALUE_STATES.VALUE && derivedFromBase && aId.value !== derivedFromBase && aId.value !== baseId.value) {
    return { ok: false, status: RECONCILIATION_STATUSES.AMBIGUOUS_IDENTIFIER };
  }

  const resolvedId = aId.state === VALUE_STATES.VALUE
    ? aId.value
    : (isStore ? derivedFromBase : (baseId.state === VALUE_STATES.VALUE && stu.state === VALUE_STATES.VALUE && stu.value.toLowerCase() === "all" ? derivedFromBase : null));

  if (!resolvedId) {
    return { ok: false, status: RECONCILIATION_STATUSES.MISSING_IDENTIFIER };
  }

  const isBroadcast = stu.state === VALUE_STATES.VALUE && stu.value.toLowerCase() === "all";
  const alternatePrimaryIds = [];
  if (isBroadcast && baseId.state === VALUE_STATES.VALUE) {
    if (resolvedId !== baseId.value) alternatePrimaryIds.push(baseId.value);
    if (resolvedId !== `${baseId.value}_all`) alternatePrimaryIds.push(`${baseId.value}_all`);
  }

  return {
    ok: true,
    id: resolvedId,
    alternateBaseId: baseId.state === VALUE_STATES.VALUE ? baseId.value : null,
    alternatePrimaryIds,
    canMatchPrimary: isBroadcast
      ? (_sItem, primDoc) => {
          const pStu = inspectValueState(primDoc, "student");
          return pStu.state === VALUE_STATES.VALUE && pStu.value.toLowerCase() === "all";
        }
      : null
  };
}

function reconcileAssignments(storeAssignments, primaryAssignmentDocs, options = {}) {
  return reconcileIdKeyedDomain(
    "assignments",
    storeAssignments,
    primaryAssignmentDocs,
    (item) => extractAssignmentIdentity(item, true),
    {
      ...options,
      primaryIdExtractor: (doc) => extractAssignmentIdentity(doc, false)
    }
  );
}

/**
 * Domain D — notes vs Note, and notices vs Notice.
 * Author usernames are NEVER treated as student identities.
 */
function reconcileNotes(storeNotes, primaryNoteDocs, options = {}) {
  return reconcileIdKeyedDomain("notes", storeNotes, primaryNoteDocs, (it) => extractDualFieldId(it, "noteId", "id"), options);
}

function reconcileNotices(storeNotices, primaryNoticeDocs, options = {}) {
  return reconcileIdKeyedDomain("notices", storeNotices, primaryNoticeDocs, (it) => extractDualFieldId(it, "noticeId", "id"), options);
}

function isConsistentMarkId(rawMarkId, yrVal, stuLow, subLow) {
  const mLow = rawMarkId.toLowerCase();
  const suffix = `_${stuLow}_${subLow}`;
  if (!mLow.endsWith(suffix)) return false;
  const prefix = mLow.slice(0, mLow.length - suffix.length);
  if (!yrVal) return false;
  return areEquivalentYearCodes(prefix, yrVal);
}

/**
 * Domain E — AcademicStore.students (username-keyed sensitive map) & nested marks vs User + Mark.
 * Strips sensitive fields via sanitizeStudentMapAtIngestion(); never infers missing academicYear or treats admissionYear as academicYear.
 */
function reconcileStudentsAndMarks(storeStudentsMap, primaryStudentUsers, primaryMarkDocs, options = {}) {
  const toRef = options.toOpaqueRef || createOpaqueRefGenerator();
  const maxEntries = options.maxStudentMapEntries || DEFAULT_SCAN_LIMITS.defaultStudentMapLimit;
  const counts = emptyCounts();
  const referenceIntegrity = emptyReferenceIntegrity();
  const findings = [];

  if (options.usersScanOk === false || options.marksScanOk === false || options.primaryScanOk === false || options.storeScanOk === false) {
    const failedCols = Array.isArray(options.failedCollections) && options.failedCollections.length > 0
      ? options.failedCollections
      : [options.storeScanOk === false ? "academicStores" : "marks"];
    const sanitizedCheck = sanitizeStudentMapAtIngestion(storeStudentsMap, maxEntries);
    const diagKeys = sanitizedCheck.ok && sanitizedCheck.sanitizedMap ? Object.keys(sanitizedCheck.sanitizedMap) : [];
    const diagnosticItems = diagKeys.slice(0, 50).map((stuKey, idx) => {
      const stuEntry = sanitizedCheck.sanitizedMap[stuKey];
      const yrSt = stuEntry && typeof stuEntry === "object" ? inspectAcademicYearField(stuEntry, "academicYear") : { state: VALUE_STATES.MALFORMED };
      return {
        domain: "studentsAndMarks",
        diagnosticOnly: true,
        source: "store",
        yearState: yrSt.state,
        markEntryCount: stuEntry && stuEntry.marks && typeof stuEntry.marks === "object" ? Object.keys(stuEntry.marks).length : 0,
        opaqueRef: toRef("stu_mk_diag", String(idx))
      };
    });
    counts.SCAN_INCOMPLETE = 1;
    findings.push({
      domain: "studentsAndMarks",
      status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE,
      code: failedCols.includes("academicStores") ? "STORE_SCAN_FAILED" : "PRIMARY_SCAN_FAILED",
      failedCollections: failedCols,
      embeddedDiagnosticCount: diagKeys.length,
      opaqueRef: toRef("stu_mk", `incomplete_${failedCols.join("_")}`)
    });
    return {
      ok: false,
      status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE,
      counts,
      referenceIntegrity,
      findings,
      restrictedDiagnosticEvidence: diagnosticItems,
      error: `Primary/store scan incomplete for 'studentsAndMarks': ${failedCols.join(", ")}.`
    };
  }

  const sanitizedRes = sanitizeStudentMapAtIngestion(storeStudentsMap, maxEntries);
  if (!sanitizedRes.ok) {
    counts.SCAN_INCOMPLETE++;
    findings.push({ domain: "studentsAndMarks", status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, code: "STUDENT_MAP_LIMIT_OR_MALFORMED", opaqueRef: toRef("stu", "limit_fail") });
    return {
      ok: false,
      status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE,
      counts,
      referenceIntegrity,
      findings,
      error: sanitizedRes.error
    };
  }

  const cleanStudentsMap = sanitizedRes.sanitizedMap;
  const stuEntries = Object.keys(cleanStudentsMap);
  const yearsCtx = buildKnownYearsContext(options.knownYears, options.knownYearsAvailable);

  // Index primary students safely (role === "student" only)
  const primaryUserMap = new Map();
  const duplicatePrimaryUsers = new Set();
  for (const u of primaryStudentUsers || []) {
    if (!u || u.role !== "student") continue;
    const uLow = inspectValueState(u, "usernameLower");
    const uRaw = inspectValueState(u, "username");
    const norm = uLow.state === VALUE_STATES.VALUE
      ? uLow.value.toLowerCase()
      : (uRaw.state === VALUE_STATES.VALUE ? uRaw.value.toLowerCase() : "");
    if (!norm) continue;
    if (primaryUserMap.has(norm)) {
      duplicatePrimaryUsers.add(norm);
    } else {
      primaryUserMap.set(norm, u);
    }
  }
  for (const dupU of duplicatePrimaryUsers) {
    counts.DUPLICATE_IN_PRIMARY++;
    findings.push({ domain: "students", status: RECONCILIATION_STATUSES.DUPLICATE_IN_PRIMARY, opaqueRef: toRef("stu", dupU) });
  }

  // Index primary marks by BOTH exact (normalizedYear::stu::sub) and cross-year scope (stu::sub)
  const primaryMarkExactMap = new Map();
  const primaryMarksByScope = new Map();
  const duplicatePrimaryMarks = new Set();
  const invalidPrimaryMarks = [];

  for (let i = 0; i < (primaryMarkDocs || []).length; i++) {
    const mk = primaryMarkDocs[i];
    if (!mk || typeof mk !== "object" || Array.isArray(mk)) {
      counts.AMBIGUOUS_IDENTIFIER++;
      findings.push({ domain: "marks", status: RECONCILIATION_STATUSES.AMBIGUOUS_IDENTIFIER, source: "primary", opaqueRef: toRef("mk_p", `bad_${i}`) });
      continue;
    }
    const mkIdSt = inspectValueState(mk, "markId");
    const mkYr = inspectAcademicYearField(mk, "academicYear");
    const mkStu = inspectValueState(mk, "studentUsername");
    const mkSub = inspectValueState(mk, "subject");

    if (mkIdSt.state === VALUE_STATES.MALFORMED || mkStu.state === VALUE_STATES.MALFORMED || mkSub.state === VALUE_STATES.MALFORMED) {
      counts.AMBIGUOUS_IDENTIFIER++;
      findings.push({ domain: "marks", status: RECONCILIATION_STATUSES.AMBIGUOUS_IDENTIFIER, source: "primary", opaqueRef: toRef("mk_p", `mal_${i}`) });
      continue;
    }

    if (mkStu.state !== VALUE_STATES.VALUE || mkSub.state !== VALUE_STATES.VALUE) {
      if (mkIdSt.state === VALUE_STATES.VALUE) {
        counts.MISSING_IDENTIFIER++;
        findings.push({ domain: "marks", status: RECONCILIATION_STATUSES.MISSING_IDENTIFIER, source: "primary", opaqueRef: toRef("mk_p", mkIdSt.value) });
      } else {
        counts.MISSING_IDENTIFIER++;
        findings.push({ domain: "marks", status: RECONCILIATION_STATUSES.MISSING_IDENTIFIER, source: "primary", opaqueRef: toRef("mk_p", `miss_${i}`) });
      }
      invalidPrimaryMarks.push(mk);
      continue;
    }

    const stuLow = mkStu.value.toLowerCase();
    const subLow = mkSub.value.toLowerCase();
    if (mkIdSt.state === VALUE_STATES.VALUE && mkYr.state === VALUE_STATES.VALUE && !isConsistentMarkId(mkIdSt.value, mkYr.value, stuLow, subLow)) {
      counts.AMBIGUOUS_IDENTIFIER++;
      findings.push({ domain: "marks", status: RECONCILIATION_STATUSES.AMBIGUOUS_IDENTIFIER, source: "primary", code: "CONFLICTING_MARK_ID_COMPONENTS", opaqueRef: toRef("mk_p", `${stuLow}::${subLow}::${i}`) });
      continue;
    }

    const scopeKey = `${stuLow}::${subLow}`;
    const yearTag = mkYr.state === VALUE_STATES.VALUE ? mkYr.normalized : `__${mkYr.state}__`;
    const exactKey = `${yearTag}::${scopeKey}`;

    if (primaryMarkExactMap.has(exactKey)) {
      duplicatePrimaryMarks.add(exactKey);
    } else {
      const entry = { doc: mk, exactKey, scopeKey, yearState: mkYr };
      primaryMarkExactMap.set(exactKey, entry);
      if (!primaryMarksByScope.has(scopeKey)) primaryMarksByScope.set(scopeKey, []);
      primaryMarksByScope.get(scopeKey).push(entry);
    }
  }

  for (const dKey of duplicatePrimaryMarks) {
    counts.DUPLICATE_IN_PRIMARY++;
    findings.push({ domain: "marks", status: RECONCILIATION_STATUSES.DUPLICATE_IN_PRIMARY, opaqueRef: toRef("mk", dKey) });
  }

  const matchedExactKeys = new Set();
  const seenNormalizedStudents = new Set();

  for (const rawStuKey of stuEntries) {
    const normStu = String(rawStuKey || "").trim().toLowerCase();
    const stuObj = cleanStudentsMap[rawStuKey];
    const opaqueStu = toRef("stu", normStu);

    if (!normStu || !stuObj || typeof stuObj !== "object" || Array.isArray(stuObj)) {
      counts.AMBIGUOUS_IDENTIFIER++;
      findings.push({ domain: "students", status: RECONCILIATION_STATUSES.AMBIGUOUS_IDENTIFIER, opaqueRef: opaqueStu });
      continue;
    }

    if (seenNormalizedStudents.has(normStu)) {
      counts.DUPLICATE_IN_STORE++;
      findings.push({ domain: "students", status: RECONCILIATION_STATUSES.DUPLICATE_IN_STORE, opaqueRef: opaqueStu });
    } else {
      seenNormalizedStudents.add(normStu);
    }

    const primUser = primaryUserMap.get(normStu);
    if (!primUser) {
      counts.EMBEDDED_ONLY++;
      findings.push({ domain: "students", status: RECONCILIATION_STATUSES.EMBEDDED_ONLY, opaqueRef: opaqueStu });
    } else if (!duplicatePrimaryUsers.has(normStu)) {
      const stuYearCheck = compareYearStates(stuObj, primUser);
      if (stuYearCheck.status === RECONCILIATION_STATUSES.YEAR_CONFLICT) {
        counts.YEAR_CONFLICT++;
        findings.push({ domain: "students", status: RECONCILIATION_STATUSES.YEAR_CONFLICT, code: stuYearCheck.detail, storeYearState: stuYearCheck.sState, primaryYearState: stuYearCheck.pState, opaqueRef: opaqueStu });
      }
    }

    // Reconcile nested subject marks strictly WITHOUT inferring academicYear from active year or admissionYear
    if (hasOwn(stuObj, "marks") && stuObj.marks !== undefined && stuObj.marks !== null) {
      if (typeof stuObj.marks !== "object" || Array.isArray(stuObj.marks)) {
        counts.AMBIGUOUS_IDENTIFIER++;
        findings.push({
          domain: "marks",
          status: RECONCILIATION_STATUSES.AMBIGUOUS_IDENTIFIER,
          source: "store",
          code: "MALFORMED_STUDENT_MARKS_MAP",
          opaqueRef: opaqueStu
        });
      } else {
        const seenSubjectsForStudent = new Set();
        for (const subId of Object.keys(stuObj.marks)) {
          const markEntry = stuObj.marks[subId];
          if (!markEntry || typeof markEntry !== "object" || Array.isArray(markEntry)) {
            counts.AMBIGUOUS_IDENTIFIER++;
            findings.push({ domain: "marks", status: RECONCILIATION_STATUSES.AMBIGUOUS_IDENTIFIER, source: "store", opaqueRef: toRef("mk", `${normStu}::${String(subId)}`) });
            continue;
          }
          const subLow = String(subId || "").trim().toLowerCase();
          const scopeKey = `${normStu}::${subLow}`;
          const opaqueMark = toRef("mk", scopeKey);
          if (!subLow) {
            counts.MISSING_IDENTIFIER++;
            findings.push({ domain: "marks", status: RECONCILIATION_STATUSES.MISSING_IDENTIFIER, source: "store", opaqueRef: opaqueMark });
            continue;
          }
          if (seenSubjectsForStudent.has(subLow)) {
            counts.DUPLICATE_IN_STORE++;
            findings.push({ domain: "marks", status: RECONCILIATION_STATUSES.DUPLICATE_IN_STORE, opaqueRef: opaqueMark });
            continue;
          }
          seenSubjectsForStudent.add(subLow);

          const markYrSt = inspectAcademicYearField(markEntry, "academicYear");

          // Unversioned (absent/null/"") store marks NEVER merge/infer year -> report UNVERSIONED + MISSING_IDENTIFIER
          if (markYrSt.state === VALUE_STATES.ABSENT || markYrSt.state === VALUE_STATES.NULL || markYrSt.state === VALUE_STATES.EMPTY_STRING) {
            counts.UNVERSIONED++;
            counts.MISSING_IDENTIFIER++;
            findings.push({
              domain: "marks",
              status: RECONCILIATION_STATUSES.UNVERSIONED,
              code: "MISSING_MARK_ACADEMIC_YEAR_AND_DETERMINISTIC_ID",
              yearState: markYrSt.state,
              opaqueRef: opaqueMark
            });
            continue;
          }

          // Malformed store mark year syntax: match cross-year scope if primary exists or flag YEAR_CONFLICT directly
          if (markYrSt.state === VALUE_STATES.MALFORMED) {
            const scopeCandidates = (primaryMarksByScope.get(scopeKey) || []).filter(c => !matchedExactKeys.has(c.exactKey) && !duplicatePrimaryMarks.has(c.exactKey));
            counts.YEAR_CONFLICT++;
            if (scopeCandidates.length > 0) {
              matchedExactKeys.add(scopeCandidates[0].exactKey);
              evaluatePairYearReferences("marks", markEntry, scopeCandidates[0].doc, yearsCtx, counts, referenceIntegrity, findings, toRef, scopeKey);
            }
            findings.push({
              domain: "marks",
              status: RECONCILIATION_STATUSES.YEAR_CONFLICT,
              code: "INVALID_YEAR_SYNTAX",
              storeYearState: VALUE_STATES.MALFORMED,
              opaqueRef: opaqueMark
            });
            continue;
          }

          const exactKey = `${markYrSt.normalized}::${scopeKey}`;
          if (duplicatePrimaryMarks.has(exactKey)) {
            matchedExactKeys.add(exactKey);
            continue;
          }

          const exactMatch = primaryMarkExactMap.get(exactKey);
          if (exactMatch) {
            matchedExactKeys.add(exactKey);
            const mkCmp = compareYearStates(markEntry, exactMatch.doc);
            const refEval = evaluatePairYearReferences("marks", markEntry, exactMatch.doc, yearsCtx, counts, referenceIntegrity, findings, toRef, exactKey);
            if (mkCmp.status === RECONCILIATION_STATUSES.YEAR_CONFLICT || refEval.hasConflict) {
              counts.YEAR_CONFLICT++;
              if (mkCmp.status === RECONCILIATION_STATUSES.YEAR_CONFLICT) {
                findings.push({ domain: "marks", status: RECONCILIATION_STATUSES.YEAR_CONFLICT, code: mkCmp.detail, opaqueRef: opaqueMark });
              }
            } else if (!refEval.hasUnverifiableNonNull) {
              bumpStatus(counts, mkCmp.status);
              if (mkCmp.status !== RECONCILIATION_STATUSES.SYNCHRONIZED_MATCH) {
                findings.push({ domain: "marks", status: mkCmp.status, opaqueRef: opaqueMark });
              }
            }
          } else {
            // Cross-year conflict lookup on same (studentUsername, subject) scope
            const scopeCandidates = (primaryMarksByScope.get(scopeKey) || []).filter(
              c => !matchedExactKeys.has(c.exactKey) && !duplicatePrimaryMarks.has(c.exactKey)
            );
            if (scopeCandidates.length >= 1) {
              const targetCand = scopeCandidates[0];
              matchedExactKeys.add(targetCand.exactKey);
              const mkCmp = compareYearStates(markEntry, targetCand.doc);
              const refEval = evaluatePairYearReferences("marks", markEntry, targetCand.doc, yearsCtx, counts, referenceIntegrity, findings, toRef, targetCand.exactKey);
              counts.YEAR_CONFLICT++;
              findings.push({
                domain: "marks",
                status: RECONCILIATION_STATUSES.YEAR_CONFLICT,
                code: mkCmp.detail || "MARK_CROSS_YEAR_CONFLICT",
                storeYearState: mkCmp.sState,
                primaryYearState: mkCmp.pState,
                refConflict: refEval.hasConflict,
                opaqueRef: opaqueMark
              });
            } else {
              evaluatePairYearReferences("marks", markEntry, null, yearsCtx, counts, referenceIntegrity, findings, toRef, exactKey);
              counts.EMBEDDED_ONLY++;
              findings.push({ domain: "marks", status: RECONCILIATION_STATUSES.EMBEDDED_ONLY, opaqueRef: opaqueMark });
            }
          }
        }
      }
    }
  }

  for (const [mkKey, entry] of primaryMarkExactMap.entries()) {
    if (!matchedExactKeys.has(mkKey) && !duplicatePrimaryMarks.has(mkKey)) {
      const pm = entry.doc;
      const yr = entry.yearState;
      const refEval = evaluatePairYearReferences("marks", null, pm, yearsCtx, counts, referenceIntegrity, findings, toRef, mkKey);
      if (yr.state === VALUE_STATES.MALFORMED) {
        counts.YEAR_CONFLICT++;
        findings.push({ domain: "marks", status: RECONCILIATION_STATUSES.YEAR_CONFLICT, source: "primary", code: "INVALID_YEAR_SYNTAX", yearState: yr.state, opaqueRef: toRef("mk", mkKey) });
      } else if (yr.state !== VALUE_STATES.VALUE && !refEval.hasConflict) {
        counts.UNVERSIONED++;
      }
      counts.PRIMARY_ONLY++;
      findings.push({ domain: "marks", status: RECONCILIATION_STATUSES.PRIMARY_ONLY, yearState: yr.state, opaqueRef: toRef("mk", mkKey) });
    }
  }

  if (options.knownYearsAvailable === false) {
    counts.SCAN_INCOMPLETE++;
    findings.push({ domain: "marks", status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, code: "ACADEMIC_YEARS_UNAVAILABLE_FOR_REF_CHECK", opaqueRef: toRef("mk", "years_unavailable") });
    return {
      ok: false,
      status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE,
      studentEntriesExamined: stuEntries.length,
      primaryMarkCount: (primaryMarkDocs || []).length,
      counts,
      referenceIntegrity,
      findings,
      error: "Canonical AcademicYear dataset unavailable during marks reference validation."
    };
  }

  return {
    ok: true,
    status: counts.SCAN_INCOMPLETE > 0 ? RECONCILIATION_STATUSES.SCAN_INCOMPLETE : "COMPLETED",
    studentEntriesExamined: stuEntries.length,
    primaryMarkCount: (primaryMarkDocs || []).length,
    counts,
    referenceIntegrity,
    findings
  };
}

function normalizeGridCellsFingerprint(doc) {
  if (!Array.isArray(doc.cells)) return "";
  const items = [];
  for (const c of doc.cells) {
    if (!c || typeof c !== "object") continue;
    const sub = typeof c.subject === "string" ? c.subject.trim().toLowerCase() : "";
    if (!sub) continue;
    items.push(`${c.dayIndex}:${c.slotIndex}:${sub}`);
  }
  items.sort();
  return items.join("|");
}

function inspectTimetableEntry(doc) {
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) {
    return { kind: "malformed", status: RECONCILIATION_STATUSES.AMBIGUOUS_IDENTIFIER, code: "NON_OBJECT_TIMETABLE_ENTRY" };
  }
  const hasGridIndicators = hasOwn(doc, "days") && doc.days !== undefined
    || hasOwn(doc, "timeSlots") && doc.timeSlots !== undefined
    || hasOwn(doc, "cells") && doc.cells !== undefined;

  const sem = inspectValueState(doc, "semester");
  const div = inspectValueState(doc, "division");

  if (hasGridIndicators) {
    const validDays = Array.isArray(doc.days) && doc.days.length > 0 && doc.days.every(d => typeof d === "string" && d.trim().length > 0);
    const validSlots = Array.isArray(doc.timeSlots) && doc.timeSlots.length > 0 && doc.timeSlots.every(s => typeof s === "string" && s.trim().length > 0);
    let validCells = true;
    if (hasOwn(doc, "cells") && doc.cells !== undefined) {
      if (!Array.isArray(doc.cells)) {
        validCells = false;
      } else if (validDays && validSlots) {
        for (const c of doc.cells) {
          if (!c || typeof c !== "object" || Array.isArray(c) || !Number.isInteger(c.dayIndex) || !Number.isInteger(c.slotIndex) || c.dayIndex < 0 || c.dayIndex >= doc.days.length || c.slotIndex < 0 || c.slotIndex >= doc.timeSlots.length) {
            validCells = false;
            break;
          }
        }
      }
    }
    if (sem.state !== VALUE_STATES.VALUE || div.state !== VALUE_STATES.VALUE || !validDays || !validSlots || !validCells) {
      const status = (sem.state !== VALUE_STATES.VALUE || div.state !== VALUE_STATES.VALUE || !validDays || !validSlots)
        ? RECONCILIATION_STATUSES.MISSING_IDENTIFIER
        : RECONCILIATION_STATUSES.AMBIGUOUS_IDENTIFIER;
      return { kind: "malformed_grid", status, code: "MALFORMED_TIMETABLE_GRID" };
    }
    const scopeKey = `grid::${sem.value.toLowerCase()}::${div.value.toLowerCase()}`;
    return { kind: "grid", scopeKey };
  }

  const day = inspectValueState(doc, "day");
  const time = inspectValueState(doc, "time");
  if (sem.state !== VALUE_STATES.VALUE || div.state !== VALUE_STATES.VALUE || day.state !== VALUE_STATES.VALUE || time.state !== VALUE_STATES.VALUE) {
    return { kind: "invalid_legacy", status: RECONCILIATION_STATUSES.MISSING_IDENTIFIER, code: "MISSING_TIMETABLE_SLOT_FIELDS" };
  }
  return {
    kind: "legacy",
    slotKey: `${sem.value.toLowerCase()}::${div.value.toLowerCase()}::${day.value.toLowerCase()}::${time.value.toLowerCase()}`
  };
}

/**
 * Domain F — AcademicStore.timetable grid + legacy slot reconciliation vs Timetable.
 */
function reconcileTimetable(storeTimetable, primaryTimetableDocs, options = {}) {
  const toRef = options.toOpaqueRef || createOpaqueRefGenerator();
  const maxArr = options.maxEmbeddedArrayLength || DEFAULT_SCAN_LIMITS.defaultEmbeddedArrayLimit;
  const counts = emptyCounts();
  const referenceIntegrity = emptyReferenceIntegrity();
  const findings = [];

  if (options.primaryScanOk === false || options.storeScanOk === false) {
    const failedCols = Array.isArray(options.failedCollections) && options.failedCollections.length > 0
      ? options.failedCollections
      : [options.storeScanOk === false ? "academicStores" : "timetables"];
    return buildFailedDomainResult("timetable", failedCols, storeTimetable, toRef);
  }

  if (storeTimetable !== undefined && storeTimetable !== null && !Array.isArray(storeTimetable)) {
    counts.SCAN_INCOMPLETE++;
    findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, code: "MALFORMED_STORE_TIMETABLE_ARRAY", opaqueRef: toRef("tt", "bad_arr") });
    return { ok: false, status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, counts, referenceIntegrity, findings, error: "Malformed timetable array in AcademicStore." };
  }
  const list = Array.isArray(storeTimetable) ? storeTimetable : [];
  if (list.length > maxArr) {
    counts.SCAN_INCOMPLETE++;
    findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, code: "EMBEDDED_ARRAY_LIMIT_EXCEEDED", opaqueRef: toRef("tt", "arr_limit") });
    return { ok: false, status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, counts, referenceIntegrity, findings, error: `Timetable array (${list.length}) exceeds limit ${maxArr}.` };
  }

  const yearsCtx = buildKnownYearsContext(options.knownYears, options.knownYearsAvailable);

  // Partition primary Timetable docs into modern grid docs and legacy slot docs
  const primGridExactMap = new Map();
  const primGridByScope = new Map();
  const dupPrimaryGrids = new Set();
  const primLegacyBySlot = new Map();

  const primDocsList = Array.isArray(primaryTimetableDocs) ? primaryTimetableDocs : [];
  for (let i = 0; i < primDocsList.length; i++) {
    const pt = primDocsList[i];
    const parsed = inspectTimetableEntry(pt);
    const yrSt = pt && typeof pt === "object" ? inspectAcademicYearField(pt, "academicYear") : { state: VALUE_STATES.MALFORMED };

    if (parsed.kind === "malformed" || parsed.kind === "malformed_grid" || parsed.kind === "invalid_legacy") {
      counts[parsed.status]++;
      findings.push({ domain: "timetable", status: parsed.status, source: "primary", code: parsed.code, opaqueRef: toRef("tt_p", `bad_${i}`) });
      continue;
    }

    if (parsed.kind === "grid") {
      const yrKey = yrSt.state === VALUE_STATES.VALUE ? yrSt.normalized : `__${yrSt.state}__`;
      const exactKey = `${yrKey}::${parsed.scopeKey}`;
      if (primGridExactMap.has(exactKey)) {
        dupPrimaryGrids.add(exactKey);
      } else {
        const entry = { doc: pt, exactKey, scopeKey: parsed.scopeKey, yearState: yrSt, idx: i };
        primGridExactMap.set(exactKey, entry);
        if (!primGridByScope.has(parsed.scopeKey)) primGridByScope.set(parsed.scopeKey, []);
        primGridByScope.get(parsed.scopeKey).push(entry);
      }
      continue;
    }

    // legacy slot document
    if (!primLegacyBySlot.has(parsed.slotKey)) primLegacyBySlot.set(parsed.slotKey, []);
    primLegacyBySlot.get(parsed.slotKey).push({ doc: pt, idx: i });
  }

  for (const dk of dupPrimaryGrids) {
    counts.DUPLICATE_IN_PRIMARY++;
    findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.DUPLICATE_IN_PRIMARY, code: "DUPLICATE_PRIMARY_TIMETABLE_GRID", opaqueRef: toRef("tt_grid", dk) });
  }

  const seenStoreGridExact = new Set();
  const matchedPrimaryGridKeys = new Set();
  const matchedPrimaryLegacySlotKeys = new Set();

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const parsed = inspectTimetableEntry(item);
    const opaqueTt = toRef("tt", `row_${i}`);

    if (parsed.kind === "malformed" || parsed.kind === "malformed_grid" || parsed.kind === "invalid_legacy") {
      bumpStatus(counts, parsed.status);
      const yrSt = item && typeof item === "object" ? inspectAcademicYearField(item, "academicYear") : { state: VALUE_STATES.ABSENT };
      if (yrSt.state !== VALUE_STATES.VALUE && yrSt.state !== VALUE_STATES.MALFORMED && parsed.kind === "invalid_legacy") counts.UNVERSIONED++;
      findings.push({ domain: "timetable", status: parsed.status, source: "store", code: parsed.code, yearState: yrSt.state, opaqueRef: opaqueTt });
      continue;
    }

    const yrSt = inspectAcademicYearField(item, "academicYear");

    if (parsed.kind === "grid") {
      const yrKey = yrSt.state === VALUE_STATES.VALUE ? yrSt.normalized : `__${yrSt.state}__`;
      const exactKey = `${yrKey}::${parsed.scopeKey}`;
      const gridOpaque = toRef("tt_grid", exactKey);

      if (seenStoreGridExact.has(exactKey)) {
        counts.DUPLICATE_IN_STORE++;
        findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.DUPLICATE_IN_STORE, code: "DUPLICATE_STORE_TIMETABLE_GRID", opaqueRef: gridOpaque });
        continue;
      }
      seenStoreGridExact.add(exactKey);

      if (dupPrimaryGrids.has(exactKey)) {
        matchedPrimaryGridKeys.add(exactKey);
        continue;
      }

      const exactMatch = primGridExactMap.get(exactKey);
      if (exactMatch) {
        matchedPrimaryGridKeys.add(exactKey);
        const cmp = compareYearStates(item, exactMatch.doc);
        const refEval = evaluatePairYearReferences("timetable", item, exactMatch.doc, yearsCtx, counts, referenceIntegrity, findings, toRef, exactKey);

        const layoutMismatch = (
          item.days.map(d => d.trim().toLowerCase()).join("|") !== exactMatch.doc.days.map(d => d.trim().toLowerCase()).join("|") ||
          item.timeSlots.map(s => s.trim().toLowerCase()).join("|") !== exactMatch.doc.timeSlots.map(s => s.trim().toLowerCase()).join("|") ||
          (Array.isArray(item.cells) && Array.isArray(exactMatch.doc.cells) && normalizeGridCellsFingerprint(item) !== normalizeGridCellsFingerprint(exactMatch.doc))
        );

        if (cmp.status === RECONCILIATION_STATUSES.YEAR_CONFLICT || refEval.hasConflict) {
          counts.YEAR_CONFLICT++;
          if (cmp.status === RECONCILIATION_STATUSES.YEAR_CONFLICT) {
            findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.YEAR_CONFLICT, code: cmp.detail, opaqueRef: gridOpaque });
          }
        } else if (refEval.hasUnverifiableNonNull) {
          if (cmp.status === RECONCILIATION_STATUSES.UNVERSIONED) counts.UNVERSIONED++;
        } else if (layoutMismatch) {
          counts.CONFIGURATION_MISMATCH++;
          findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH, code: "TIMETABLE_GRID_CONTENT_CONFLICT", opaqueRef: gridOpaque });
        } else {
          bumpStatus(counts, cmp.status);
          if (cmp.status !== RECONCILIATION_STATUSES.SYNCHRONIZED_MATCH) {
            findings.push({ domain: "timetable", status: cmp.status, storeYearState: cmp.sState, primaryYearState: cmp.pState, opaqueRef: gridOpaque });
          }
        }
      } else {
        const scopeCands = (primGridByScope.get(parsed.scopeKey) || []).filter(
          c => !matchedPrimaryGridKeys.has(c.exactKey) && !dupPrimaryGrids.has(c.exactKey)
        );
        if (scopeCands.length >= 1) {
          const cand = scopeCands[0];
          matchedPrimaryGridKeys.add(cand.exactKey);
          const cmp = compareYearStates(item, cand.doc);
          const refEval = evaluatePairYearReferences("timetable", item, cand.doc, yearsCtx, counts, referenceIntegrity, findings, toRef, cand.exactKey);
          if (cmp.status === RECONCILIATION_STATUSES.YEAR_CONFLICT || refEval.hasConflict) {
            counts.YEAR_CONFLICT++;
            findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.YEAR_CONFLICT, code: cmp.detail || "GRID_CROSS_YEAR_CONFLICT", opaqueRef: gridOpaque });
          } else {
            counts.YEAR_CONFLICT++;
            findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.YEAR_CONFLICT, code: "GRID_CROSS_YEAR_CONFLICT", opaqueRef: gridOpaque });
          }
        } else {
          const refEval = evaluatePairYearReferences("timetable", item, null, yearsCtx, counts, referenceIntegrity, findings, toRef, exactKey);
          if (yrSt.state === VALUE_STATES.MALFORMED) {
            counts.YEAR_CONFLICT++;
            findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.YEAR_CONFLICT, source: "store", code: "MALFORMED_ACADEMIC_YEAR_SYNTAX", opaqueRef: gridOpaque });
          } else if (yrSt.state !== VALUE_STATES.VALUE && !refEval.hasConflict) {
            counts.UNVERSIONED++;
          }
          counts.EMBEDDED_ONLY++;
          findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.EMBEDDED_ONLY, yearState: yrSt.state, opaqueRef: gridOpaque });
        }
      }
      continue;
    }

    // Legacy slot matching
    const primMatches = primLegacyBySlot.get(parsed.slotKey) || [];
    if (primMatches.length === 1) {
      matchedPrimaryLegacySlotKeys.add(parsed.slotKey);
      const cmp = compareYearStates(item, primMatches[0].doc);
      const refEval = evaluatePairYearReferences("timetable", item, primMatches[0].doc, yearsCtx, counts, referenceIntegrity, findings, toRef, parsed.slotKey);
      if (cmp.status === RECONCILIATION_STATUSES.YEAR_CONFLICT || refEval.hasConflict) {
        counts.YEAR_CONFLICT++;
        findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.YEAR_CONFLICT, code: cmp.detail, heuristicAttempted: true, opaqueRef: opaqueTt });
      } else if (refEval.hasUnverifiableNonNull) {
        if (cmp.status === RECONCILIATION_STATUSES.UNVERSIONED) counts.UNVERSIONED++;
      } else {
        counts.HEURISTIC_MATCH++;
        if (yrSt.state !== VALUE_STATES.VALUE) counts.UNVERSIONED++;
        findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.HEURISTIC_MATCH, yearState: yrSt.state, note: "Legacy store timetable lacks synced unique ID; slot match is heuristic only.", opaqueRef: opaqueTt });
      }
    } else if (primMatches.length > 1) {
      matchedPrimaryLegacySlotKeys.add(parsed.slotKey);
      counts.DUPLICATE_IN_PRIMARY++;
      findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.DUPLICATE_IN_PRIMARY, code: "DUPLICATE_LEGACY_TIMETABLE_SLOT", opaqueRef: opaqueTt });
    } else {
      if (yrSt.state === VALUE_STATES.MALFORMED) {
        counts.YEAR_CONFLICT++;
      } else if (yrSt.state !== VALUE_STATES.VALUE) {
        counts.UNVERSIONED++;
      }
      counts.MISSING_IDENTIFIER++;
      findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.MISSING_IDENTIFIER, yearState: yrSt.state, opaqueRef: opaqueTt });
    }
  }

  for (const [gKey, entry] of primGridExactMap.entries()) {
    if (!matchedPrimaryGridKeys.has(gKey) && !dupPrimaryGrids.has(gKey)) {
      const refEval = evaluatePairYearReferences("timetable", null, entry.doc, yearsCtx, counts, referenceIntegrity, findings, toRef, gKey);
      if (entry.yearState.state === VALUE_STATES.MALFORMED) {
        counts.YEAR_CONFLICT++;
        findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.YEAR_CONFLICT, source: "primary", code: "MALFORMED_ACADEMIC_YEAR_SYNTAX", opaqueRef: toRef("tt_grid", gKey) });
      } else if (entry.yearState.state !== VALUE_STATES.VALUE && !refEval.hasConflict) {
        counts.UNVERSIONED++;
      }
      counts.PRIMARY_ONLY++;
      findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.PRIMARY_ONLY, yearState: entry.yearState.state, opaqueRef: toRef("tt_grid", gKey) });
    }
  }

  for (const [sKey, slotEntries] of primLegacyBySlot.entries()) {
    if (matchedPrimaryLegacySlotKeys.has(sKey)) continue;
    if (slotEntries.length > 1) {
      counts.DUPLICATE_IN_PRIMARY++;
      findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.DUPLICATE_IN_PRIMARY, code: "DUPLICATE_LEGACY_TIMETABLE_SLOT", opaqueRef: toRef("tt_slot", sKey) });
      continue;
    }
    const pd = slotEntries[0].doc;
    const yrSt = inspectAcademicYearField(pd, "academicYear");
    const refEval = evaluatePairYearReferences("timetable", null, pd, yearsCtx, counts, referenceIntegrity, findings, toRef, sKey);
    if (yrSt.state === VALUE_STATES.MALFORMED) {
      counts.YEAR_CONFLICT++;
    } else if (yrSt.state !== VALUE_STATES.VALUE && !refEval.hasConflict) {
      counts.UNVERSIONED++;
    }
    counts.PRIMARY_ONLY++;
    findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.PRIMARY_ONLY, yearState: yrSt.state, opaqueRef: toRef("tt_slot", sKey) });
  }

  if (options.knownYearsAvailable === false) {
    counts.SCAN_INCOMPLETE++;
    findings.push({ domain: "timetable", status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, code: "ACADEMIC_YEARS_UNAVAILABLE_FOR_REF_CHECK", opaqueRef: toRef("tt", "years_unavailable") });
    return { ok: false, status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, storeCount: list.length, primaryCount: primDocsList.length, counts, referenceIntegrity, findings, error: "Canonical AcademicYear dataset unavailable during timetable reference validation." };
  }

  return { ok: true, status: counts.SCAN_INCOMPLETE > 0 ? RECONCILIATION_STATUSES.SCAN_INCOMPLETE : "COMPLETED", storeCount: list.length, primaryCount: primDocsList.length, counts, referenceIntegrity, findings };
}

/**
 * Domain G — Inspect deletedAssignments & deletedDailyAttendance strictly as tombstone inventories.
 * Never deletes or restores any record.
 */
function reconcileTombstones(store, primaryAssignments = [], primaryAttendance = [], options = {}) {
  const toRef = options.toOpaqueRef || createOpaqueRefGenerator();
  const maxArr = options.maxEmbeddedArrayLength || DEFAULT_SCAN_LIMITS.defaultEmbeddedArrayLimit;
  const counts = emptyCounts();
  const findings = [];

  if (options.assignmentsScanOk === false || options.attendanceScanOk === false || options.storeScanOk === false) {
    const failedCols = Array.isArray(options.failedCollections) && options.failedCollections.length > 0
      ? options.failedCollections
      : ["assignments/attendance"];
    counts.SCAN_INCOMPLETE = 1;
    findings.push({
      domain: "tombstones",
      status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE,
      code: failedCols.includes("academicStores") ? "STORE_SCAN_FAILED" : "PRIMARY_SCAN_FAILED",
      failedCollections: failedCols,
      opaqueRef: toRef("tombstones", `incomplete_${failedCols.join("_")}`)
    });
    return { ok: false, status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, counts, findings, error: `Primary/store scan incomplete for 'tombstones': ${failedCols.join(", ")}.` };
  }

  const checkTombstoneList = (domain, tombList, activeStoreArr, primaryArr, idMatchFn) => {
    if (tombList !== undefined && tombList !== null && !Array.isArray(tombList)) {
      counts.SCAN_INCOMPLETE++;
      return { ok: false };
    }
    const arr = Array.isArray(tombList) ? tombList : [];
    if (arr.length > maxArr) {
      counts.SCAN_INCOMPLETE++;
      return { ok: false };
    }
    const seen = new Set();
    for (let i = 0; i < arr.length; i++) {
      const rawKey = arr[i];
      if (typeof rawKey !== "string" || !rawKey.trim()) {
        counts.MISSING_IDENTIFIER++;
        findings.push({ domain, status: RECONCILIATION_STATUSES.MISSING_IDENTIFIER, opaqueRef: toRef(domain, `empty_${i}`) });
        continue;
      }
      const key = rawKey.trim();
      const opaque = toRef(domain, key);
      if (seen.has(key)) {
        counts.DUPLICATE_IN_STORE++;
        findings.push({ domain, status: RECONCILIATION_STATUSES.DUPLICATE_IN_STORE, opaqueRef: opaque });
        continue;
      }
      seen.add(key);

      const activeInStore = (activeStoreArr || []).some(item => idMatchFn(item, key));
      const activeInPrimary = (primaryArr || []).some(doc => idMatchFn(doc, key));
      if (activeInStore || activeInPrimary) {
        counts.CONFIGURATION_MISMATCH++;
        findings.push({
          domain,
          status: RECONCILIATION_STATUSES.CONFIGURATION_MISMATCH,
          code: "TOMBSTONE_CONFLICTS_WITH_LIVE_RECORD",
          stillInStore: activeInStore,
          stillInPrimary: activeInPrimary,
          opaqueRef: opaque
        });
      }
    }
    return { ok: true, count: arr.length };
  };

  const asgnRes = checkTombstoneList(
    "deletedAssignments",
    store ? store.deletedAssignments : [],
    store ? store.assignments : [],
    primaryAssignments,
    (rec, key) => {
      if (!rec || typeof rec !== "object") return false;
      if (key.includes("___")) {
        const [stu, titleOrId] = key.split("___");
        const stuLow = stu.toLowerCase();
        const tLow = titleOrId.toLowerCase();
        return String(rec.student || "").toLowerCase() === stuLow &&
          (String(rec.id || "").toLowerCase() === tLow || String(rec.assignmentId || "").toLowerCase() === `${tLow}_${stuLow}` || String(rec.title || "").toLowerCase() === tLow);
      }
      return rec.id === key || rec.assignmentId === key;
    }
  );
  if (!asgnRes.ok) {
    return { ok: false, status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, counts, findings };
  }

  const attRes = checkTombstoneList(
    "deletedDailyAttendance",
    store ? store.deletedDailyAttendance : [],
    store ? store.dailyAttendance : [],
    primaryAttendance,
    (rec, key) => Boolean(rec && typeof rec === "object" && (rec.id === key || rec.attendanceId === key))
  );
  if (!attRes.ok) {
    return { ok: false, status: RECONCILIATION_STATUSES.SCAN_INCOMPLETE, counts, findings };
  }

  return {
    ok: true,
    status: "COMPLETED",
    deletedAssignmentsCount: asgnRes.count,
    deletedDailyAttendanceCount: attRes.count,
    counts,
    findings
  };
}

/**
 * Top-level pure/injected-model orchestrator for AcademicStore consistency scanning.
 * Strictly prohibits live DB connections and returns zero raw PII/fileData.
 */
async function auditAcademicStoreConsistency(options = {}) {
  const opts = options || {};
  if (opts.mongoUri || opts.mongooseClient || opts.allowLiveDb) {
    throw new Error("REAL_DB_CONNECTION_DISABLED: Round 3.24 reconciler accepts injected synthetic models/data only.");
  }

  const limits = resolveScannerLimits(opts.limits);
  if (!limits.ok) {
    const counts = emptyCounts();
    counts.SCAN_INCOMPLETE = 1;
    return {
      success: false,
      scanCompletedCompletely: false,
      isReadOnly: true,
      writesPerformed: 0,
      migrationAuthorized: false,
      durableReportPersisted: false,
      errors: [{ scope: "configuration", code: "INVALID_LIMITS", message: limits.error }],
      summary: { totalFindingsByStatus: counts, referenceIntegrity: emptyReferenceIntegrity(), domains: {} },
      restrictedDetails: [],
      restrictedDiagnosticEvidence: []
    };
  }

  const models = opts.models || {};
  const toOpaqueRef = createOpaqueRefGenerator();
  const scanErrors = [];

  const requiredPrimary = ["academicYears", "users", "attendance", "marks", "assignments", "notes", "notices", "timetables"];
  const primaryResults = {};

  for (const name of requiredPrimary) {
    const scanRes = await scanInjectedPrimaryCollection(name, hasOwn(models, name) ? models[name] : null, limits.primaryBatchSize, {
      requireBoundedQueryInterface: Boolean(opts.requireBoundedQueryInterface)
    });
    primaryResults[name] = scanRes;
    if (!scanRes.ok) {
      scanErrors.push({ scope: "primary", collection: name, code: scanRes.code, message: scanRes.error });
    }
  }

  let storeDoc = opts.store || null;
  let storeScanOk = true;
  if (!storeDoc) {
    // Batch size 2 reads 0, 1, or >1 store doc in a single query without issuing a redundant second pagination query
    const storeScan = await scanInjectedPrimaryCollection(
      "academicStores",
      hasOwn(models, "academicStores") ? models.academicStores : null,
      2,
      { requireBoundedQueryInterface: false, stopAfterCount: 2 }
    );
    if (!storeScan.ok) {
      storeScanOk = false;
      scanErrors.push({ scope: "store", collection: "academicStores", code: storeScan.code, message: storeScan.error });
    } else if (storeScan.records.length > 1) {
      storeScanOk = false;
      scanErrors.push({ scope: "store", collection: "academicStores", code: "MULTIPLE_STORES", message: "More than one AcademicStore singleton found." });
      storeDoc = null;
    } else {
      storeDoc = storeScan.records[0] || null;
    }
  }

  const knownYears = primaryResults.academicYears.records;
  const knownYearsAvailable = primaryResults.academicYears.ok;

  const cfgRes = reconcileConfiguration(storeDoc, knownYears, {
    toOpaqueRef,
    maxEmbeddedArrayLength: limits.maxEmbeddedArrayLength,
    primaryScanOk: knownYearsAvailable,
    storeScanOk
  });
  const attRes = reconcileDailyAttendance(storeDoc ? storeDoc.dailyAttendance : [], primaryResults.attendance.records, {
    toOpaqueRef,
    maxEmbeddedArrayLength: limits.maxEmbeddedArrayLength,
    knownYears,
    knownYearsAvailable,
    primaryScanOk: primaryResults.attendance.ok,
    storeScanOk,
    failedCollections: [
      ...(!storeScanOk ? ["academicStores"] : []),
      ...(!primaryResults.attendance.ok ? ["attendance"] : []),
      ...(!knownYearsAvailable ? ["academicYears"] : [])
    ]
  });
  const asgnRes = reconcileAssignments(storeDoc ? storeDoc.assignments : [], primaryResults.assignments.records, {
    toOpaqueRef,
    maxEmbeddedArrayLength: limits.maxEmbeddedArrayLength,
    knownYears,
    knownYearsAvailable,
    primaryScanOk: primaryResults.assignments.ok,
    storeScanOk,
    failedCollections: [
      ...(!storeScanOk ? ["academicStores"] : []),
      ...(!primaryResults.assignments.ok ? ["assignments"] : []),
      ...(!knownYearsAvailable ? ["academicYears"] : [])
    ]
  });
  const noteRes = reconcileNotes(storeDoc ? storeDoc.notes : [], primaryResults.notes.records, {
    toOpaqueRef,
    maxEmbeddedArrayLength: limits.maxEmbeddedArrayLength,
    knownYears,
    knownYearsAvailable,
    primaryScanOk: primaryResults.notes.ok,
    storeScanOk,
    failedCollections: [
      ...(!storeScanOk ? ["academicStores"] : []),
      ...(!primaryResults.notes.ok ? ["notes"] : []),
      ...(!knownYearsAvailable ? ["academicYears"] : [])
    ]
  });
  const noticeRes = reconcileNotices(storeDoc ? storeDoc.notices : [], primaryResults.notices.records, {
    toOpaqueRef,
    maxEmbeddedArrayLength: limits.maxEmbeddedArrayLength,
    knownYears,
    knownYearsAvailable,
    primaryScanOk: primaryResults.notices.ok,
    storeScanOk,
    failedCollections: [
      ...(!storeScanOk ? ["academicStores"] : []),
      ...(!primaryResults.notices.ok ? ["notices"] : []),
      ...(!knownYearsAvailable ? ["academicYears"] : [])
    ]
  });
  const stuMarkRes = reconcileStudentsAndMarks(
    storeDoc ? storeDoc.students : {},
    primaryResults.users.records,
    primaryResults.marks.records,
    {
      toOpaqueRef,
      maxStudentMapEntries: limits.maxStudentMapEntries,
      knownYears,
      knownYearsAvailable,
      usersScanOk: primaryResults.users.ok,
      marksScanOk: primaryResults.marks.ok,
      storeScanOk,
      failedCollections: [
        ...(!storeScanOk ? ["academicStores"] : []),
        ...(!primaryResults.users.ok ? ["users"] : []),
        ...(!primaryResults.marks.ok ? ["marks"] : []),
        ...(!knownYearsAvailable ? ["academicYears"] : [])
      ]
    }
  );
  const ttRes = reconcileTimetable(storeDoc ? storeDoc.timetable : [], primaryResults.timetables.records, {
    toOpaqueRef,
    maxEmbeddedArrayLength: limits.maxEmbeddedArrayLength,
    knownYears,
    knownYearsAvailable,
    primaryScanOk: primaryResults.timetables.ok,
    storeScanOk,
    failedCollections: [
      ...(!storeScanOk ? ["academicStores"] : []),
      ...(!primaryResults.timetables.ok ? ["timetables"] : []),
      ...(!knownYearsAvailable ? ["academicYears"] : [])
    ]
  });
  const tombRes = reconcileTombstones(
    storeDoc,
    primaryResults.assignments.records,
    primaryResults.attendance.records,
    {
      toOpaqueRef,
      maxEmbeddedArrayLength: limits.maxEmbeddedArrayLength,
      assignmentsScanOk: primaryResults.assignments.ok,
      attendanceScanOk: primaryResults.attendance.ok,
      storeScanOk,
      failedCollections: [
        ...(!storeScanOk ? ["academicStores"] : []),
        ...(!primaryResults.assignments.ok ? ["assignments"] : []),
        ...(!primaryResults.attendance.ok ? ["attendance"] : [])
      ]
    }
  );

  const domainMap = {
    configuration: cfgRes,
    dailyAttendance: attRes,
    assignments: asgnRes,
    notes: noteRes,
    notices: noticeRes,
    studentsAndMarks: stuMarkRes,
    timetable: ttRes,
    tombstones: tombRes
  };

  const totalFindingsByStatus = emptyCounts();
  const totalReferenceIntegrity = emptyReferenceIntegrity();
  const domainSummaries = {};
  const restrictedDetails = [];
  const restrictedDiagnosticEvidence = [];

  for (const [dName, dRes] of Object.entries(domainMap)) {
    if (!dRes.ok) {
      scanErrors.push({ scope: "domain", domain: dName, code: "DOMAIN_SCAN_INCOMPLETE", message: dRes.error || `Domain '${dName}' scan failed closed.` });
    }
    for (const k of Object.keys(totalFindingsByStatus)) {
      totalFindingsByStatus[k] += dRes.counts[k] || 0;
    }
    if (dRes.referenceIntegrity) {
      mergeReferenceIntegrity(totalReferenceIntegrity, dRes.referenceIntegrity);
    }
    domainSummaries[dName] = {
      completed: Boolean(dRes.ok),
      status: dRes.status,
      counts: dRes.counts,
      referenceIntegrity: dRes.referenceIntegrity || emptyReferenceIntegrity()
    };
    for (const f of dRes.findings) {
      restrictedDetails.push(f);
    }
    if (Array.isArray(dRes.restrictedDiagnosticEvidence)) {
      for (const ev of dRes.restrictedDiagnosticEvidence) {
        restrictedDiagnosticEvidence.push(ev);
      }
    }
  }

  const scanCompletedCompletely = scanErrors.length === 0 && storeScanOk && Object.values(primaryResults).every(r => r.ok) && Object.values(domainMap).every(d => d.ok);

  return {
    success: scanCompletedCompletely,
    scanCompletedCompletely,
    isReadOnly: true,
    writesPerformed: 0,
    migrationAuthorized: false,
    durableReportPersisted: false,
    usesSyntheticFixturesOnly: true,
    limitsApplied: limits,
    errors: scanErrors,
    summary: {
      totalFindingsByStatus,
      referenceIntegrity: totalReferenceIntegrity,
      domains: domainSummaries
    },
    restrictedDetails,
    restrictedDiagnosticEvidence
  };
}

module.exports = {
  RECONCILIATION_STATUSES,
  VALUE_STATES,
  DEFAULT_SCAN_LIMITS,
  PRIMARY_PROJECTIONS,
  inspectValueState,
  inspectAcademicYearField,
  isValidAcademicYearSyntax,
  normalizeAcademicYearCode,
  areEquivalentYearCodes,
  createOpaqueRefGenerator,
  resolveScannerLimits,
  classifyKeysetId,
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
};
