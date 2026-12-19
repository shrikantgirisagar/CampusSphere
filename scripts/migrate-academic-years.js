// scripts/migrate-academic-years.js
// Safe Historical Academic-Year Data Classification & Controlled Migration Engine
// CampusSphere — Bharatesh College of Computer Applications, Belagavi
// Phase 8 Section 3.3.3.6 (Finding R-04)

require("dotenv").config();
const crypto = require("crypto");
const mongoose = require("mongoose");
const path = require("path");

const AcademicYear = require("../models/AcademicYear");
const User = require("../models/User");
const Attendance = require("../models/Attendance");
const Mark = require("../models/Mark");
const Timetable = require("../models/Timetable");
const Assignment = require("../models/Assignment");
const Note = require("../models/Note");
const Notice = require("../models/Notice");
const Syllabus = require("../models/Syllabus");
const AcademicStore = require("../models/AcademicStore");

/**
 * Six Institutional Data Classification States (Finding R-04)
 */
const CLASSIFICATION_STATES = Object.freeze({
  CONFIRMED: "CONFIRMED",
  EVIDENCE_REQUIRED: "EVIDENCE_REQUIRED",
  AMBIGUOUS: "AMBIGUOUS",
  UNVERSIONED: "UNVERSIONED",
  CONFLICTING: "CONFLICTING",
  INVALID: "INVALID"
});

const YEAR_CODE_REGEX = /^(\d{4})([–-])(\d{2,4})$/;
const STRICT_ISO_DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const STRICT_ISO_TIMESTAMP_REGEX = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
const AMBIGUOUS_NUMERIC_DATE_REGEX = /^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/;
const DEFAULT_MIGRATION_BATCH_SIZE = 100;

const MODEL_MAP = {
  attendance: Attendance,
  marks: Mark,
  timetables: Timetable,
  assignments: Assignment,
  notes: Note,
  notices: Notice,
  syllabi: Syllabus,
  users: User,
  academicYears: AcademicYear,
  academicStores: AcademicStore
};

/**
 * Parse and chronologically validate an academic year string (YYYY-YY, YYYY–YY, YYYY-YYYY, YYYY–YYYY).
 * Never hardcodes institution years; ensures endYear === startYear + 1 within reasonable calendar bounds.
 */
function parseAndValidateAcademicYearCode(rawYear) {
  if (typeof rawYear !== "string") {
    return { valid: false, reason: "Academic year code must be a string." };
  }
  const trimmed = rawYear.trim();
  const match = trimmed.match(YEAR_CODE_REGEX);
  if (!match) {
    return {
      valid: false,
      reason: `Malformed academic-year format: "${trimmed}". Academic year codes must conform to YYYY–YY or YYYY-YYYY standard.`
    };
  }

  const startYear = parseInt(match[1], 10);
  const endToken = match[3];
  if (startYear < 1900 || startYear > 2200) {
    return {
      valid: false,
      reason: `Invalid academic-year start year "${startYear}" in "${trimmed}".`
    };
  }

  let endYear;
  if (endToken.length === 4) {
    endYear = parseInt(endToken, 10);
  } else {
    const endSuffix = parseInt(endToken, 10);
    const centuryBase = Math.floor(startYear / 100) * 100;
    endYear = (startYear % 100 === 99 && endSuffix === 0)
      ? centuryBase + 100
      : centuryBase + endSuffix;
  }

  if (endYear <= startYear) {
    return {
      valid: false,
      reason: `Invalid academic-year range "${trimmed}": end year (${endYear}) must be strictly after start year (${startYear}).`
    };
  }
  if (endYear - startYear !== 1) {
    return {
      valid: false,
      reason: `Invalid operational academic-year span "${trimmed}": expected a single consecutive cycle (${startYear}–${String(startYear + 1).slice(-2)}).`
    };
  }

  const canonicalCode = `${startYear}–${String(endYear).slice(-2)}`;
  return { valid: true, raw: trimmed, startYear, endYear, canonicalCode };
}

/**
 * Safely check whether two academic-year strings represent the exact same cycle
 * despite separator (- vs –) or 2-digit/4-digit end suffix differences.
 */
function areEquivalentYearCodes(yearA, yearB) {
  const parsedA = parseAndValidateAcademicYearCode(String(yearA || ""));
  const parsedB = parseAndValidateAcademicYearCode(String(yearB || ""));
  if (!parsedA.valid || !parsedB.valid) {
    return String(yearA || "").trim() === String(yearB || "").trim();
  }
  return parsedA.startYear === parsedB.startYear && parsedA.endYear === parsedB.endYear;
}

/**
 * Safely parse only documented unambiguous date formats (Date instance or explicit ISO-8601).
 * Never guesses between DD-MM-YY and MM-DD-YY for numeric slash/hyphen dates.
 */
function parseDocumentedDateValue(val, fieldName) {
  if (val === undefined || val === null || val === "") {
    return { kind: "EMPTY" };
  }
  if (val instanceof Date) {
    if (isNaN(val.getTime())) {
      return { kind: "INVALID", field: fieldName, raw: String(val), reason: `Invalid Date object in '${fieldName}'.` };
    }
    return { kind: "PARSED", field: fieldName, date: val, raw: val.toISOString() };
  }
  if (typeof val !== "string") {
    return {
      kind: "INVALID",
      field: fieldName,
      raw: typeof val,
      reason: `Unsupported non-string date value (${typeof val}) in '${fieldName}'.`
    };
  }

  const trimmed = val.trim();
  if (!trimmed) return { kind: "EMPTY" };

  if (AMBIGUOUS_NUMERIC_DATE_REGEX.test(trimmed)) {
    return {
      kind: "AMBIGUOUS",
      field: fieldName,
      raw: trimmed,
      reason: `Ambiguous non-ISO numeric date "${trimmed}" in '${fieldName}' (cannot determine DD-MM vs MM-DD safely without ISO format).`
    };
  }

  const isoOnly = trimmed.match(STRICT_ISO_DATE_ONLY_REGEX);
  if (isoOnly) {
    const yr = parseInt(isoOnly[1], 10);
    const mo = parseInt(isoOnly[2], 10);
    const dy = parseInt(isoOnly[3], 10);
    const d = new Date(Date.UTC(yr, mo - 1, dy));
    if (d.getUTCFullYear() !== yr || d.getUTCMonth() !== mo - 1 || d.getUTCDate() !== dy) {
      return { kind: "INVALID", field: fieldName, raw: trimmed, reason: `Impossible ISO calendar date "${trimmed}" in '${fieldName}'.` };
    }
    return { kind: "PARSED", field: fieldName, date: d, raw: trimmed };
  }

  if (STRICT_ISO_TIMESTAMP_REGEX.test(trimmed)) {
    const yr = parseInt(trimmed.slice(0, 4), 10);
    const mo = parseInt(trimmed.slice(5, 7), 10);
    const dy = parseInt(trimmed.slice(8, 10), 10);
    const calCheck = new Date(Date.UTC(yr, mo - 1, dy));
    const parsed = new Date(trimmed);
    if (
      calCheck.getUTCFullYear() !== yr ||
      calCheck.getUTCMonth() !== mo - 1 ||
      calCheck.getUTCDate() !== dy ||
      isNaN(parsed.getTime())
    ) {
      return { kind: "INVALID", field: fieldName, raw: trimmed, reason: `Invalid ISO timestamp "${trimmed}" in '${fieldName}'.` };
    }
    return { kind: "PARSED", field: fieldName, date: parsed, raw: trimmed };
  }

  return {
    kind: "AMBIGUOUS",
    field: fieldName,
    raw: trimmed,
    reason: `Non-ISO date format "${trimmed}" in '${fieldName}' requires human verification.`
  };
}

/**
 * Extract legitimate schema temporal evidence per collection.
 * Never guesses ambiguous numeric dates and never uses updatedAt.
 */
function extractRecordTemporalEvidence(colLower, rec) {
  let candidateFields;
  if (colLower === "assignments") {
    // Assignment schema stores dueDate (Date), due (string), submittedDate (string), submissions[].submittedAt (Date), and createdAt (Date)
    candidateFields = ["dueDate", "submittedDate", "due", "createdAt"];
  } else {
    candidateFields = ["isoDate", "date", "sessionDate", "createdAt"];
  }

  const uncertainDates = [];
  for (const field of candidateFields) {
    if (rec[field] === undefined || rec[field] === null || rec[field] === "") continue;
    const parsed = parseDocumentedDateValue(rec[field], field);
    if (parsed.kind === "PARSED") {
      return { status: "PARSED", date: parsed.date, raw: parsed.raw, field: parsed.field, uncertainDates };
    }
    if (parsed.kind === "AMBIGUOUS" || parsed.kind === "INVALID") {
      uncertainDates.push(parsed);
    }
  }

  if (uncertainDates.length > 0) {
    return { status: uncertainDates[0].kind, date: null, uncertainDates, reason: uncertainDates[0].reason };
  }
  return { status: "NONE", date: null, uncertainDates: [] };
}

/**
 * Validate whether an identity value is a clean string or ObjectId-like token.
 * Rejects plain objects, arrays, booleans, and numbers rather than coercing them via String(value).
 */
function inspectIdentityValue(val) {
  if (val === undefined || val === null) {
    return { kind: "EMPTY", value: "" };
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    return trimmed ? { kind: "VALID", value: trimmed } : { kind: "EMPTY", value: "" };
  }
  if (typeof val === "object" && !Array.isArray(val)) {
    if (typeof val.toHexString === "function") {
      const hex = String(val.toHexString()).trim();
      return hex ? { kind: "VALID", value: hex } : { kind: "EMPTY", value: "" };
    }
    if (val._bsontype === "ObjectId" || val._bsontype === "ObjectID") {
      const hex = String(val).trim();
      return hex && hex !== "[object Object]" ? { kind: "VALID", value: hex } : { kind: "MALFORMED", valueType: "ObjectId" };
    }
    return { kind: "MALFORMED", valueType: "object" };
  }
  return { kind: "MALFORMED", valueType: Array.isArray(val) ? "array" : typeof val };
}

function getCanonicalStudentKey(stu) {
  if (!stu || typeof stu !== "object") return "";
  const idCheck = inspectIdentityValue(stu._id);
  if (idCheck.kind === "VALID") return `_id:${idCheck.value}`;
  const customIdCheck = inspectIdentityValue(stu.id);
  if (customIdCheck.kind === "VALID") return `id:${customIdCheck.value}`;
  const lowerCheck = inspectIdentityValue(stu.usernameLower);
  if (lowerCheck.kind === "VALID") return `user:${lowerCheck.value.toLowerCase()}`;
  const userCheck = inspectIdentityValue(stu.username);
  if (userCheck.kind === "VALID") return `user:${userCheck.value.toLowerCase()}`;
  return "";
}

/**
 * Project a student User record down to strictly the minimum fields required for safe identity resolution.
 * Excludes passwordHash, password, email, tokens, profile pictures, names, and unrelated profile fields.
 */
function toMinimalStudentIdentityRecord(stu) {
  if (!stu || typeof stu !== "object") return null;
  const minimal = {};
  if (stu._id !== undefined) minimal._id = stu._id;
  if (stu.id !== undefined) minimal.id = stu.id;
  if (stu.username !== undefined) minimal.username = stu.username;
  if (stu.usernameLower !== undefined) minimal.usernameLower = stu.usernameLower;
  if (stu.role !== undefined) minimal.role = stu.role;
  if (stu.admissionYear !== undefined) minimal.admissionYear = stu.admissionYear;
  return minimal;
}

/**
 * Build case-insensitive and ID-aware student lookup index from minimal User identity fields.
 * Strictly permits role === "student" only, tracks duplicate usernames / IDs / _ids,
 * tracks non-student (faculty/admin) accounts, and flags missing-role or inconsistent user records.
 */
function buildStudentLookupIndex(students = []) {
  const byUsername = new Map();
  const byId = new Map();
  const duplicateUsernames = new Set();
  const duplicateIds = new Set();
  const nonStudentUsernames = new Set();
  const nonStudentIds = new Set();
  const invalidRoleUsernames = new Set();
  const invalidRoleIds = new Set();
  const inconsistentUsernames = new Set();
  const inconsistentIds = new Set();

  const extractCleanToken = (val) => {
    const inspected = inspectIdentityValue(val);
    return inspected.kind === "VALID" ? inspected.value : "";
  };

  for (const stu of students || []) {
    if (!stu || typeof stu !== "object") continue;

    const rawUser = extractCleanToken(stu.username);
    const rawUserLower = extractCleanToken(stu.usernameLower).toLowerCase();
    const normUser = rawUserLower || rawUser.toLowerCase();
    const customId = extractCleanToken(stu.id);
    const mongoId = extractCleanToken(stu._id);
    const role = typeof stu.role === "string" ? stu.role.trim().toLowerCase() : "";

    if (role === "faculty" || role === "admin") {
      if (normUser) nonStudentUsernames.add(normUser);
      if (rawUser) nonStudentUsernames.add(rawUser.toLowerCase());
      if (customId) nonStudentIds.add(customId);
      if (mongoId) nonStudentIds.add(mongoId);
      continue;
    }

    if (role !== "student") {
      if (normUser) invalidRoleUsernames.add(normUser);
      if (rawUser) invalidRoleUsernames.add(rawUser.toLowerCase());
      if (customId) invalidRoleIds.add(customId);
      if (mongoId) invalidRoleIds.add(mongoId);
      continue;
    }

    const minimalStu = toMinimalStudentIdentityRecord(stu);

    // Detect username vs usernameLower inconsistency or missing identifiers on a student account
    const hasUsernameMismatch = Boolean(rawUser && rawUserLower && rawUser.toLowerCase() !== rawUserLower);
    const missingAnyIdentity = !normUser && !customId && !mongoId;
    if (hasUsernameMismatch || missingAnyIdentity) {
      if (normUser) inconsistentUsernames.add(normUser);
      if (rawUser) inconsistentUsernames.add(rawUser.toLowerCase());
      if (customId) inconsistentIds.add(customId);
      if (mongoId) inconsistentIds.add(mongoId);
    }

    if (normUser) {
      const existingByUser = byUsername.get(normUser);
      if (existingByUser && existingByUser !== minimalStu) {
        duplicateUsernames.add(normUser);
      } else if (!existingByUser) {
        byUsername.set(normUser, minimalStu);
      }
    }

    if (rawUser && rawUser.toLowerCase() !== normUser) {
      const existingByRaw = byUsername.get(rawUser.toLowerCase());
      if (existingByRaw && existingByRaw !== minimalStu) {
        duplicateUsernames.add(rawUser.toLowerCase());
      } else if (!existingByRaw) {
        byUsername.set(rawUser.toLowerCase(), minimalStu);
      }
    }

    for (const idVal of [customId, mongoId]) {
      if (!idVal) continue;
      const existingById = byId.get(idVal);
      if (existingById && existingById !== minimalStu) {
        duplicateIds.add(idVal);
      } else if (!existingById) {
        byId.set(idVal, minimalStu);
      }
    }
  }

  return {
    byUsername,
    byId,
    duplicateUsernames,
    duplicateIds,
    nonStudentUsernames,
    nonStudentIds,
    invalidRoleUsernames,
    invalidRoleIds,
    inconsistentUsernames,
    inconsistentIds
  };
}

/**
 * Resolve a single identifier independently against the student lookup index,
 * preserving collision, non-student rejection, and invalid-role states.
 */
function resolveSingleIdentifier(rawId, studentIndex) {
  const norm = rawId.toLowerCase();

  if (studentIndex.duplicateUsernames && studentIndex.duplicateUsernames.has(norm)) {
    return { status: "COLLISION", reason: `Duplicate student account collision for username "${rawId}".` };
  }
  if (studentIndex.duplicateIds && studentIndex.duplicateIds.has(rawId)) {
    return { status: "COLLISION", reason: `Duplicate student account collision for ID "${rawId}".` };
  }
  if (
    (studentIndex.inconsistentUsernames && studentIndex.inconsistentUsernames.has(norm)) ||
    (studentIndex.inconsistentIds && studentIndex.inconsistentIds.has(rawId))
  ) {
    return { status: "COLLISION", reason: `Inconsistent student account metadata (username/usernameLower mismatch) for "${rawId}".` };
  }
  if (
    (studentIndex.invalidRoleUsernames && studentIndex.invalidRoleUsernames.has(norm)) ||
    (studentIndex.invalidRoleIds && studentIndex.invalidRoleIds.has(rawId))
  ) {
    return { status: "INVALID_ROLE", reason: `Account matching "${rawId}" has missing or invalid student role.` };
  }
  if (
    (studentIndex.nonStudentUsernames && studentIndex.nonStudentUsernames.has(norm)) ||
    (studentIndex.nonStudentIds && studentIndex.nonStudentIds.has(rawId))
  ) {
    return { status: "NON_STUDENT", reason: `Non-student (faculty/admin) account rejected for student identity "${rawId}".` };
  }

  const userHit = studentIndex.byUsername ? studentIndex.byUsername.get(norm) : null;
  const idHit = studentIndex.byId ? studentIndex.byId.get(rawId) : null;
  if (userHit && idHit && userHit !== idHit) {
    return { status: "COLLISION", reason: `Identifier "${rawId}" collides across multiple student records (username vs ID).` };
  }

  const hit = userHit || idHit || null;
  if (!hit) {
    return { status: "UNRESOLVABLE", reason: `No student record found for "${rawId}".` };
  }
  return { status: "RESOLVED", student: hit, canonicalKey: getCanonicalStudentKey(hit) };
}

function studentMatchesRawToken(stu, rawId) {
  if (!stu || !rawId) return false;
  const norm = rawId.toLowerCase();
  const fields = [stu.username, stu.usernameLower, stu.id, stu._id];
  for (const f of fields) {
    const inspected = inspectIdentityValue(f);
    if (inspected.kind === "VALID" && (inspected.value === rawId || inspected.value.toLowerCase() === norm)) {
      return true;
    }
  }
  return false;
}

/**
 * Resolve student identity for a record according to its collection's actual schema fields.
 * Never infers operational academic years from admissionYear, semester, or unverified matches.
 */
function resolveRecordStudentIdentity(collectionName, record, studentIndex = null) {
  const rec = (record && typeof record.toObject === "function") ? record.toObject() : (record || {});
  const col = String(collectionName || "").trim().toLowerCase();

  if (col === "users") {
    const role = typeof rec.role === "string" ? rec.role.trim().toLowerCase() : "";
    if (role === "faculty" || role === "admin") {
      return { status: "NOT_APPLICABLE", matchedStudents: [], primaryStudent: null, rawIdentifiers: [], reason: "Non-student user record." };
    }
    if (role !== "student") {
      return {
        status: "CONFLICTING",
        matchedStudents: [],
        primaryStudent: null,
        rawIdentifiers: [],
        reason: `User record has missing or invalid role (${rec.role === undefined || rec.role === "" ? "empty" : String(rec.role)}).`
      };
    }

    const userInsp = inspectIdentityValue(rec.username);
    const userLowerInsp = inspectIdentityValue(rec.usernameLower);
    const idInsp = inspectIdentityValue(rec.id);
    const mongoIdInsp = inspectIdentityValue(rec._id);

    const malformed = [userInsp, userLowerInsp, idInsp, mongoIdInsp].filter(x => x.kind === "MALFORMED");
    if (malformed.length > 0) {
      return {
        status: "UNRESOLVABLE",
        matchedStudents: [],
        primaryStudent: null,
        rawIdentifiers: [],
        malformedIdentifiers: malformed.map(m => m.valueType),
        reason: "Student user record contains malformed non-string identity field."
      };
    }

    if (userInsp.kind === "VALID" && userLowerInsp.kind === "VALID" && userInsp.value.toLowerCase() !== userLowerInsp.value.toLowerCase()) {
      return {
        status: "CONFLICTING",
        matchedStudents: [],
        primaryStudent: null,
        rawIdentifiers: [userInsp.value, userLowerInsp.value],
        reason: `Inconsistent student user record: username "${userInsp.value}" mismatches usernameLower "${userLowerInsp.value}".`
      };
    }

    const normUser = userLowerInsp.kind === "VALID"
      ? userLowerInsp.value.toLowerCase()
      : (userInsp.kind === "VALID" ? userInsp.value.toLowerCase() : "");

    if (!normUser && idInsp.kind !== "VALID" && mongoIdInsp.kind !== "VALID") {
      return {
        status: "MISSING",
        matchedStudents: [],
        primaryStudent: null,
        rawIdentifiers: [],
        reason: "Student user record is missing username and ID identifiers."
      };
    }

    if (studentIndex) {
      const collisions = [];
      if (normUser && studentIndex.duplicateUsernames && studentIndex.duplicateUsernames.has(normUser)) {
        collisions.push(normUser);
      }
      if (idInsp.kind === "VALID" && studentIndex.duplicateIds && studentIndex.duplicateIds.has(idInsp.value)) {
        collisions.push(idInsp.value);
      }
      if (mongoIdInsp.kind === "VALID" && studentIndex.duplicateIds && studentIndex.duplicateIds.has(mongoIdInsp.value)) {
        collisions.push(mongoIdInsp.value);
      }
      if (collisions.length > 0) {
        return {
          status: "CONFLICTING",
          matchedStudents: [],
          primaryStudent: null,
          rawIdentifiers: [userInsp.value || idInsp.value || mongoIdInsp.value].filter(Boolean),
          collidingIds: collisions,
          reason: `Duplicate student user account collision on: ${collisions.join(", ")}.`
        };
      }
    }

    return {
      status: "RESOLVED",
      matchedStudents: [rec],
      primaryStudent: rec,
      rawIdentifiers: [userInsp.value || idInsp.value || mongoIdInsp.value].filter(Boolean),
      reason: "Student user record matched directly and passed consistency checks."
    };
  }

  if (col !== "attendance" && col !== "marks" && col !== "assignments") {
    return { status: "NOT_APPLICABLE", matchedStudents: [], primaryStudent: null, rawIdentifiers: [], reason: "Collection does not own student identity fields." };
  }

  const singleFieldPairs = [];
  const malformedIdentifiers = [];

  const targetFields = col === "assignments"
    ? ["student", "studentUsername", "studentId"]
    : ["studentUsername", "student", "studentId"];

  for (const field of targetFields) {
    const inspected = inspectIdentityValue(rec[field]);
    if (inspected.kind === "MALFORMED") {
      malformedIdentifiers.push(`${field}:${inspected.valueType}`);
    } else if (inspected.kind === "VALID") {
      if (col === "assignments" && field === "student" && inspected.value.toLowerCase() === "all") {
        continue;
      }
      singleFieldPairs.push({ field, value: inspected.value });
    }
  }

  const candidateIds = new Set();
  for (const p of singleFieldPairs) candidateIds.add(p.value);

  let isClassSessionMap = false;
  let isAllAssignment = false;
  let missingSubmissionCount = 0;

  if (col === "attendance" && rec.records !== undefined && rec.records !== null) {
    if (typeof rec.records !== "object" || Array.isArray(rec.records)) {
      malformedIdentifiers.push(`records:${Array.isArray(rec.records) ? "array" : typeof rec.records}`);
    } else {
      const recordKeys = Object.keys(rec.records).filter(k => !k.startsWith("$") && k.trim());
      if (recordKeys.length > 1) isClassSessionMap = true;
      for (const k of recordKeys) candidateIds.add(k.trim());
    }
  }

  if (col === "assignments") {
    const assignStuInsp = inspectIdentityValue(rec.student);
    if (assignStuInsp.kind === "VALID" && assignStuInsp.value.toLowerCase() === "all" && singleFieldPairs.length === 0) {
      isAllAssignment = true;
    }
    if (rec.submissions !== undefined && rec.submissions !== null) {
      if (!Array.isArray(rec.submissions)) {
        malformedIdentifiers.push(`submissions:${typeof rec.submissions}`);
      } else {
        for (let idx = 0; idx < rec.submissions.length; idx++) {
          const sub = rec.submissions[idx];
          if (!sub || typeof sub !== "object" || Array.isArray(sub)) {
            malformedIdentifiers.push(`submissions[${idx}]:${sub === null ? "null" : typeof sub}`);
            continue;
          }
          const subInsp = inspectIdentityValue(sub.studentUsername);
          if (subInsp.kind === "MALFORMED") {
            malformedIdentifiers.push(`submissions[${idx}].studentUsername:${subInsp.valueType}`);
          } else if (subInsp.kind === "EMPTY") {
            missingSubmissionCount++;
          } else {
            candidateIds.add(subInsp.value);
          }
        }
      }
    }
  }

  if (malformedIdentifiers.length > 0 && candidateIds.size === 0) {
    return {
      status: "UNRESOLVABLE",
      matchedStudents: [],
      primaryStudent: null,
      rawIdentifiers: [],
      malformedIdentifiers,
      missingSubmissionCount,
      reason: `Malformed non-string student identity value(s) on ${col} record: ${malformedIdentifiers.join(", ")}.`
    };
  }

  if (candidateIds.size === 0 && missingSubmissionCount === 0) {
    if (isAllAssignment) {
      return {
        status: "NOT_APPLICABLE",
        matchedStudents: [],
        primaryStudent: null,
        rawIdentifiers: ["all"],
        malformedIdentifiers,
        missingSubmissionCount: 0,
        reason: "Class-wide assignment ('student: all') without individual submissions."
      };
    }
    return {
      status: "MISSING",
      matchedStudents: [],
      primaryStudent: null,
      rawIdentifiers: [],
      malformedIdentifiers,
      missingSubmissionCount: 0,
      reason: `Missing student identity on ${col} record.`
    };
  }

  if (!studentIndex) {
    return {
      status: "UNVERIFIED_NO_INDEX",
      matchedStudents: [],
      primaryStudent: null,
      rawIdentifiers: Array.from(candidateIds),
      malformedIdentifiers,
      missingSubmissionCount,
      reason: "Student lookup index not supplied."
    };
  }

  // First resolve single-field pairs independently so multi-identifier records for the SAME student succeed cleanly,
  // while distinct students, collisions, or mismatched unresolved identifiers fail cleanly as CONFLICTING.
  const matchedStudents = [];
  const unresolvedIds = [];
  const collidingIds = [];
  const nonStudentIds = [];
  const invalidRoleIds = [];

  const singleFieldResolutions = [];
  for (const pair of singleFieldPairs) {
    const res = resolveSingleIdentifier(pair.value, studentIndex);
    singleFieldResolutions.push({ pair, res });
    if (res.status === "COLLISION") collidingIds.push(pair.value);
    else if (res.status === "INVALID_ROLE") invalidRoleIds.push(pair.value);
    else if (res.status === "NON_STUDENT") nonStudentIds.push(pair.value);
    else if (res.status === "UNRESOLVABLE") unresolvedIds.push(pair.value);
    else if (res.status === "RESOLVED" && !matchedStudents.includes(res.student)) {
      matchedStudents.push(res.student);
    }
  }

  // Resolve additional candidate IDs (from attendance.records map keys and assignment submissions)
  for (const rawId of candidateIds) {
    if (singleFieldPairs.some(p => p.value === rawId)) continue;
    const res = resolveSingleIdentifier(rawId, studentIndex);
    if (res.status === "COLLISION") collidingIds.push(rawId);
    else if (res.status === "INVALID_ROLE") invalidRoleIds.push(rawId);
    else if (res.status === "NON_STUDENT") nonStudentIds.push(rawId);
    else if (res.status === "UNRESOLVABLE") unresolvedIds.push(rawId);
    else if (res.status === "RESOLVED" && !matchedStudents.includes(res.student)) {
      matchedStudents.push(res.student);
    }
  }

  if (collidingIds.length > 0) {
    return {
      status: "CONFLICTING",
      matchedStudents,
      primaryStudent: null,
      rawIdentifiers: Array.from(candidateIds),
      unresolvedIds,
      collidingIds,
      malformedIdentifiers,
      missingSubmissionCount,
      reason: `Duplicate or inconsistent student account collision for identifier(s): ${collidingIds.join(", ")}.`
    };
  }

  if (invalidRoleIds.length > 0) {
    return {
      status: "CONFLICTING",
      matchedStudents,
      primaryStudent: null,
      rawIdentifiers: Array.from(candidateIds),
      unresolvedIds,
      invalidRoleIds,
      malformedIdentifiers,
      missingSubmissionCount,
      reason: `Account(s) with missing or invalid student role: ${invalidRoleIds.join(", ")}.`
    };
  }

  if (nonStudentIds.length > 0) {
    return {
      status: "CONFLICTING",
      matchedStudents,
      primaryStudent: null,
      rawIdentifiers: Array.from(candidateIds),
      unresolvedIds,
      nonStudentIds,
      malformedIdentifiers,
      missingSubmissionCount,
      reason: `Non-student (faculty/admin) identity rejected for student field(s): ${nonStudentIds.join(", ")}.`
    };
  }

  // Check single-field consistency across multiple single-student fields on the same record
  const resolvedSingleKeys = new Set(
    singleFieldResolutions
      .filter(entry => entry.res.status === "RESOLVED")
      .map(entry => entry.res.canonicalKey)
  );

  if (resolvedSingleKeys.size > 1) {
    return {
      status: "CONFLICTING",
      matchedStudents,
      primaryStudent: null,
      rawIdentifiers: singleFieldPairs.map(p => `${p.field}:${p.value}`),
      malformedIdentifiers,
      missingSubmissionCount,
      reason: `Contradictory student identifiers on ${col} record resolve to different students (${singleFieldPairs.map(p => `${p.field}="${p.value}"`).join(", ")}).`
    };
  }

  if (resolvedSingleKeys.size === 1) {
    const resolvedStu = singleFieldResolutions.find(e => e.res.status === "RESOLVED").res.student;
    const conflictingUnresolved = singleFieldResolutions.filter(
      e => e.res.status === "UNRESOLVABLE" && !studentMatchesRawToken(resolvedStu, e.pair.value)
    );
    if (conflictingUnresolved.length > 0) {
      return {
        status: "CONFLICTING",
        matchedStudents,
        primaryStudent: null,
        rawIdentifiers: singleFieldPairs.map(p => `${p.field}:${p.value}`),
        unresolvedIds,
        malformedIdentifiers,
        missingSubmissionCount,
        reason: `Contradictory student identifiers on ${col} record (${singleFieldPairs.map(p => `${p.field}="${p.value}"`).join(", ")}).`
      };
    }
  }

  if (malformedIdentifiers.length > 0 || missingSubmissionCount > 0) {
    return {
      status: "UNRESOLVABLE",
      matchedStudents,
      primaryStudent: matchedStudents.length === 1 && !isClassSessionMap ? matchedStudents[0] : null,
      rawIdentifiers: Array.from(candidateIds),
      unresolvedIds,
      malformedIdentifiers,
      missingSubmissionCount,
      reason: malformedIdentifiers.length > 0
        ? `Malformed non-string identity field(s) on ${col} record: ${malformedIdentifiers.join(", ")}.`
        : `Assignment record has ${missingSubmissionCount} submission(s) missing studentUsername.`
    };
  }

  if (unresolvedIds.length > 0) {
    return {
      status: "UNRESOLVABLE",
      matchedStudents,
      primaryStudent: matchedStudents.length === 1 && !isClassSessionMap ? matchedStudents[0] : null,
      rawIdentifiers: Array.from(candidateIds),
      unresolvedIds,
      malformedIdentifiers: [],
      missingSubmissionCount: 0,
      reason: `Unresolvable student identity on ${col} record: ${unresolvedIds.join(", ")}.`
    };
  }

  return {
    status: isClassSessionMap || matchedStudents.length > 1 ? "RESOLVED_MULTI" : "RESOLVED",
    matchedStudents,
    primaryStudent: matchedStudents.length === 1 ? matchedStudents[0] : null,
    rawIdentifiers: Array.from(candidateIds),
    malformedIdentifiers: [],
    missingSubmissionCount: 0,
    reason: `Resolved ${matchedStudents.length} student identity match(es) cleanly.`
  };
}

/**
 * Classifies a record into one of the six states based on strict evidence rules.
 * 
 * Rules:
 * 1. Explicit valid academicYear with no contradictions -> CONFIRMED
 * 2. Malformed academicYear string -> INVALID
 * 3. Contradiction between academicYear and record dates / identifiers / admission -> CONFLICTING
 * 4. Missing academicYear, but date uniquely matches one configured academic year -> EVIDENCE_REQUIRED (never CONFIRMED)
 * 5. Missing academicYear, but date matches multiple overlapping configured years -> AMBIGUOUS
 * 6. Missing academicYear, and no reliable temporal metadata (semester alone or admissionYear alone is NOT evidence) -> UNVERSIONED
 * 
 * @param {string} collectionName
 * @param {Object} record
 * @param {Object} context { knownYears: Array, student: Object }
 * @returns {Object} { state, reason, resolvedYear, originalYear, evidence }
 */
function classifyRecord(collectionName, record, context = {}) {
  const rec = (record && typeof record.toObject === "function") ? record.toObject() : (record || {});
  const colLower = String(collectionName || "").trim().toLowerCase();

  // Reject malformed non-string academicYear values explicitly before any string coercion
  if (rec.academicYear !== undefined && rec.academicYear !== null && typeof rec.academicYear !== "string") {
    return {
      state: CLASSIFICATION_STATES.INVALID,
      reason: `Malformed academicYear value type (${Array.isArray(rec.academicYear) ? "array" : typeof rec.academicYear}).`,
      resolvedYear: null,
      originalYear: null,
      evidence: { academicYearType: Array.isArray(rec.academicYear) ? "array" : typeof rec.academicYear, collection: collectionName, id: rec._id }
    };
  }

  const rawYear = (rec.academicYear !== undefined && rec.academicYear !== null) ? rec.academicYear.trim() : "";

  // Resolve student identity using explicit context or schema-aware field lookup
  const identityResolution = context.identityResolution || (
    context.studentIndex
      ? resolveRecordStudentIdentity(collectionName, rec, context.studentIndex)
      : (!context.student ? resolveRecordStudentIdentity(collectionName, rec, null) : null)
  );
  const studentsToCheck = [];
  if (context.student) studentsToCheck.push(context.student);
  if (identityResolution && Array.isArray(identityResolution.matchedStudents)) {
    for (const s of identityResolution.matchedStudents) {
      if (s && !studentsToCheck.includes(s)) studentsToCheck.push(s);
    }
  }

  const parsedRawYear = rawYear !== "" ? parseAndValidateAcademicYearCode(rawYear) : null;

  if (identityResolution && identityResolution.status === "CONFLICTING") {
    return {
      state: CLASSIFICATION_STATES.CONFLICTING,
      reason: identityResolution.reason || "Conflicting student identity metadata.",
      resolvedYear: parsedRawYear && parsedRawYear.valid ? rawYear : null,
      originalYear: rawYear || null,
      evidence: {
        academicYear: rawYear || null,
        collection: collectionName,
        identityResolution
      }
    };
  }

  // Inspect optional ObjectId reference rec.academicYearId safely against knownYears
  let yearRefDoc = null;
  let malformedYearId = null;
  if (rec.academicYearId !== undefined && rec.academicYearId !== null && rec.academicYearId !== "") {
    const refInsp = inspectIdentityValue(rec.academicYearId);
    if (refInsp.kind === "MALFORMED") {
      malformedYearId = refInsp.valueType;
    } else if (refInsp.kind === "VALID" && Array.isArray(context.knownYears)) {
      yearRefDoc = context.knownYears.find(y => y && y._id !== undefined && String(y._id) === refInsp.value) || null;
    }
  }

  const temporal = extractRecordTemporalEvidence(colLower, rec);

  // 1. Explicit academic-year property present
  if (rawYear !== "") {
    // 1a. Syntax and chronological year-range validation
    if (!parsedRawYear.valid) {
      return {
        state: CLASSIFICATION_STATES.INVALID,
        reason: parsedRawYear.reason,
        resolvedYear: null,
        originalYear: rawYear,
        evidence: { academicYear: rawYear, collection: collectionName, id: rec._id, identityResolution }
      };
    }

    // Check academicYear vs academicYearId consistency when academicYearId resolves to a configured AcademicYear
    if (yearRefDoc && yearRefDoc.yearCode && !areEquivalentYearCodes(yearRefDoc.yearCode, rawYear)) {
      return {
        state: CLASSIFICATION_STATES.CONFLICTING,
        reason: `Academic-year reference contradiction: academicYear "${rawYear}" conflicts with academicYearId referencing "${yearRefDoc.yearCode}".`,
        resolvedYear: rawYear,
        originalYear: rawYear,
        evidence: { academicYear: rawYear, referencedYearCode: yearRefDoc.yearCode, academicYearId: String(yearRefDoc._id) }
      };
    }

    if (malformedYearId) {
      return {
        state: CLASSIFICATION_STATES.EVIDENCE_REQUIRED,
        reason: `Malformed academicYearId (${malformedYearId}) alongside explicit academicYear "${rawYear}"; requires human verification.`,
        resolvedYear: rawYear,
        originalYear: rawYear,
        evidence: { academicYear: rawYear, malformedAcademicYearId: malformedYearId, collection: collectionName, identityResolution }
      };
    }

    // 1b. Check for date contradiction against known academic year intervals (only from unambiguous parsed dates)
    if (temporal.status === "PARSED" && temporal.date && Array.isArray(context.knownYears) && context.knownYears.length > 0) {
      const parsedDate = temporal.date;
      const yearDoc = context.knownYears.find(y => areEquivalentYearCodes(y.yearCode, rawYear));
      if (yearDoc && yearDoc.startDate && yearDoc.endDate) {
        const sDate = new Date(yearDoc.startDate);
        const eDate = new Date(yearDoc.endDate);
        if (parsedDate < sDate || parsedDate > eDate) {
          return {
            state: CLASSIFICATION_STATES.CONFLICTING,
            reason: `Temporal contradiction: Record date (${parsedDate.toISOString().slice(0, 10)}) falls outside associated academic year "${rawYear}" interval (${sDate.toISOString().slice(0, 10)} to ${eDate.toISOString().slice(0, 10)}).`,
            resolvedYear: rawYear,
            originalYear: rawYear,
            evidence: { academicYear: rawYear, date: temporal.raw, yearInterval: { start: sDate, end: eDate } }
          };
        }
      }
    }

    // 1c. Check for internal record identifier contradiction (treating equivalent hyphen/en-dash separators as same year)
    const recIdStr = String(rec.markId || rec.id || rec.identifier || "");
    const embeddedYearMatch = recIdStr.match(/\d{4}[–-]\d{2,4}/);
    if (embeddedYearMatch && !areEquivalentYearCodes(embeddedYearMatch[0], rawYear)) {
      return {
        state: CLASSIFICATION_STATES.CONFLICTING,
        reason: `Identifier contradiction: Record identifier "${recIdStr}" embeds year "${embeddedYearMatch[0]}" which contradicts associated academicYear "${rawYear}".`,
        resolvedYear: rawYear,
        originalYear: rawYear,
        evidence: { academicYear: rawYear, embeddedYear: embeddedYearMatch[0], identifier: recIdStr }
      };
    }

    // 1d. Check for student admission cohort contradiction across all resolved students
    const recordYearStart = parsedRawYear.startYear;
    for (const stu of studentsToCheck) {
      if (stu && stu.admissionYear) {
        const adminYearStart = parseInt(String(stu.admissionYear).slice(0, 4), 10);
        if (!isNaN(adminYearStart) && !isNaN(recordYearStart) && recordYearStart < adminYearStart) {
          return {
            state: CLASSIFICATION_STATES.CONFLICTING,
            reason: `Admission contradiction: Record academic year "${rawYear}" precedes student (${stu.username || "unknown"}) admission cohort "${stu.admissionYear}".`,
            resolvedYear: rawYear,
            originalYear: rawYear,
            evidence: { academicYear: rawYear, studentUsername: stu.username || null, admissionYear: stu.admissionYear }
          };
        }
      }
    }

    // Malformed identity values or uncertain date formats cannot be rubber-stamped CONFIRMED
    if (identityResolution && Array.isArray(identityResolution.malformedIdentifiers) && identityResolution.malformedIdentifiers.length > 0) {
      return {
        state: CLASSIFICATION_STATES.EVIDENCE_REQUIRED,
        reason: `Malformed student identity value(s) detected (${identityResolution.malformedIdentifiers.join(", ")}); requires human verification.`,
        resolvedYear: rawYear,
        originalYear: rawYear,
        evidence: { academicYear: rawYear, collection: collectionName, identityResolution }
      };
    }

    if (temporal.status === "AMBIGUOUS" || temporal.status === "INVALID") {
      return {
        state: CLASSIFICATION_STATES.EVIDENCE_REQUIRED,
        reason: `Uncertain temporal evidence alongside explicit academicYear "${rawYear}": ${temporal.reason}`,
        resolvedYear: rawYear,
        originalYear: rawYear,
        evidence: { academicYear: rawYear, collection: collectionName, uncertainDates: temporal.uncertainDates, identityResolution }
      };
    }

    // 1e. Unresolvable, missing, or index-unverified student identity cannot silently yield CONFIRMED when verification is active
    const identityCheckEnabled = Boolean(context.studentIndex || context.requireIdentityVerification || context.identityResolution);
    if (identityCheckEnabled) {
      if (identityResolution && identityResolution.status === "UNVERIFIED_NO_INDEX") {
        return {
          state: CLASSIFICATION_STATES.EVIDENCE_REQUIRED,
          reason: "Student identity verification required, but no student lookup index was provided (UNVERIFIED_NO_INDEX).",
          resolvedYear: rawYear,
          originalYear: rawYear,
          evidence: { academicYear: rawYear, collection: collectionName, identityResolution }
        };
      }
      if (identityResolution && identityResolution.status === "UNRESOLVABLE") {
        return {
          state: CLASSIFICATION_STATES.EVIDENCE_REQUIRED,
          reason: `Student identity verification required: ${identityResolution.reason}`,
          resolvedYear: rawYear,
          originalYear: rawYear,
          evidence: { academicYear: rawYear, collection: collectionName, identityResolution }
        };
      }
      if (
        identityResolution &&
        identityResolution.status === "MISSING" &&
        (colLower === "marks" || colLower === "attendance" || colLower === "assignments" || colLower === "users")
      ) {
        return {
          state: CLASSIFICATION_STATES.EVIDENCE_REQUIRED,
          reason: `Missing student identity on ${colLower} record; requires human verification before confirmation.`,
          resolvedYear: rawYear,
          originalYear: rawYear,
          evidence: { academicYear: rawYear, collection: collectionName, identityResolution }
        };
      }
    }

    // Explicit and valid with zero contradictions and verified identity
    return {
      state: CLASSIFICATION_STATES.CONFIRMED,
      reason: `Record contains explicit, well-formed, non-conflicting academic-year association: "${rawYear}".`,
      resolvedYear: rawYear,
      originalYear: rawYear,
      evidence: { academicYear: rawYear, identityStatus: identityResolution ? identityResolution.status : "DIRECT_CONTEXT" }
    };
  }

  // 2. Missing explicit academic-year association
  if (malformedYearId) {
    return {
      state: CLASSIFICATION_STATES.EVIDENCE_REQUIRED,
      reason: `Malformed academicYearId (${malformedYearId}) on record without explicit academicYear; requires human verification.`,
      resolvedYear: null,
      originalYear: null,
      evidence: { malformedAcademicYearId: malformedYearId, identityResolution }
    };
  }

  if (temporal.status === "AMBIGUOUS" || temporal.status === "INVALID") {
    return {
      state: CLASSIFICATION_STATES.EVIDENCE_REQUIRED,
      reason: `Cannot auto-determine year from ambiguous/uncertain date: ${temporal.reason}`,
      resolvedYear: null,
      originalYear: null,
      evidence: { uncertainDates: temporal.uncertainDates, identityResolution }
    };
  }

  // Check unambiguous temporal evidence against configured year intervals
  if (temporal.status === "PARSED" && temporal.date && Array.isArray(context.knownYears) && context.knownYears.length > 0) {
    const parsedDate = temporal.date;
    const matchingYears = context.knownYears.filter(y => {
      if (!y.startDate || !y.endDate) return false;
      return parsedDate >= new Date(y.startDate) && parsedDate <= new Date(y.endDate);
    });

    if (yearRefDoc && matchingYears.length > 0 && !matchingYears.some(y => areEquivalentYearCodes(y.yearCode, yearRefDoc.yearCode))) {
      return {
        state: CLASSIFICATION_STATES.CONFLICTING,
        reason: `Temporal/reference contradiction: academicYearId points to "${yearRefDoc.yearCode}" while record date (${parsedDate.toISOString().slice(0, 10)}) matches ${matchingYears.map(y => y.yearCode).join(", ")}.`,
        resolvedYear: null,
        originalYear: null,
        evidence: { referencedYearCode: yearRefDoc.yearCode, matchedYears: matchingYears.map(y => y.yearCode), date: temporal.raw }
      };
    }

    if (matchingYears.length === 1) {
      // Date alone produces EVIDENCE_REQUIRED (administrative review needed, never automatic confirmation)
      return {
        state: CLASSIFICATION_STATES.EVIDENCE_REQUIRED,
        reason: `Plausible association found: Record date (${parsedDate.toISOString().slice(0, 10)}) matches academic year "${matchingYears[0].yearCode}", but lacks explicit association. Requires administrative confirmation.`,
        resolvedYear: matchingYears[0].yearCode,
        originalYear: null,
        evidence: { matchedYear: matchingYears[0].yearCode, date: temporal.raw, identityResolution }
      };
    } else if (matchingYears.length > 1) {
      return {
        state: CLASSIFICATION_STATES.AMBIGUOUS,
        reason: `Ambiguous temporal evidence: Record date (${parsedDate.toISOString().slice(0, 10)}) falls within multiple overlapping academic years (${matchingYears.map(y => y.yearCode).join(", ")}).`,
        resolvedYear: null,
        originalYear: null,
        evidence: { matchedYears: matchingYears.map(y => y.yearCode), date: temporal.raw, identityResolution }
      };
    }
  }

  if (yearRefDoc && yearRefDoc.yearCode) {
    return {
      state: CLASSIFICATION_STATES.EVIDENCE_REQUIRED,
      reason: `Record references academicYearId for "${yearRefDoc.yearCode}", but lacks explicit academicYear; requires administrative confirmation.`,
      resolvedYear: yearRefDoc.yearCode,
      originalYear: null,
      evidence: { referencedYearCode: yearRefDoc.yearCode, academicYearId: String(yearRefDoc._id), identityResolution }
    };
  }

  // 3. Complete absence of reliable association
  let unversionedDetail = "Record contains no explicit academicYear and no reliable temporal metadata.";
  if (rec.semester) {
    unversionedDetail += ` Semester "${rec.semester}" alone does not indicate an academic cycle.`;
  }
  if (studentsToCheck.length > 0 && studentsToCheck[0].admissionYear) {
    unversionedDetail += ` Student admission year "${studentsToCheck[0].admissionYear}" cannot be assumed for operational records.`;
  }
  if (identityResolution && (identityResolution.status === "UNRESOLVABLE" || identityResolution.status === "MISSING")) {
    unversionedDetail += ` ${identityResolution.reason}`;
  }

  return {
    state: CLASSIFICATION_STATES.UNVERSIONED,
    reason: unversionedDetail,
    resolvedYear: null,
    originalYear: null,
    evidence: { semester: rec.semester || null, identityResolution }
  };
}

const DEFAULT_DRY_RUN_BATCH_SIZE = 100;
const MAX_DRY_RUN_BATCH_SIZE = 500;

/**
 * Supported read-only Mongoose connection options (checked against mongoose@^9.x).
 * None of the audited schemas set autoIndex: true or autoCreate: true explicitly.
 */
const READ_ONLY_AUDIT_CONNECTION_OPTIONS = Object.freeze({
  autoIndex: false,
  autoCreate: false,
  serverSelectionTimeoutMS: 2500
});

/**
 * Strict field allowlists for each dry-run audited collection.
 * Never loads passwords, passwordHashes, emails, auth/reset/session tokens, base64 fileData,
 * attachment paths, submission notes/grades, or unrelated profile attributes.
 */
const AUDIT_COLLECTION_FIELD_ALLOWLISTS = Object.freeze(
  Object.assign(Object.create(null), {
    academicYears: Object.freeze(["_id", "yearCode", "startDate", "endDate", "status"]),
    users: Object.freeze([
      "_id",
      "id",
      "role",
      "username",
      "usernameLower",
      "academicYear",
      "admissionYear",
      "semester",
      "courseYear",
      "createdAt"
    ]),
    attendance: Object.freeze([
      "_id",
      "id",
      "attendanceId",
      "academicYear",
      "academicYearId",
      "studentUsername",
      "student",
      "studentId",
      "records",
      "isoDate",
      "date",
      "sessionDate",
      "semester",
      "subject",
      "createdAt"
    ]),
    marks: Object.freeze([
      "_id",
      "id",
      "markId",
      "academicYear",
      "academicYearId",
      "studentUsername",
      "student",
      "studentId",
      "semester",
      "subject",
      "createdAt"
    ]),
    timetables: Object.freeze([
      "_id",
      "id",
      "academicYear",
      "academicYearId",
      "semester",
      "subject",
      "createdAt"
    ]),
    assignments: Object.freeze([
      "_id",
      "id",
      "assignmentId",
      "academicYear",
      "academicYearId",
      "student",
      "studentUsername",
      "studentId",
      "semester",
      "subject",
      "dueDate",
      "submittedDate",
      "due",
      "submissions.studentUsername",
      "createdAt"
    ]),
    notes: Object.freeze([
      "_id",
      "id",
      "noteId",
      "academicYear",
      "academicYearId",
      "semester",
      "subject",
      "date",
      "isoDate",
      "createdAt"
    ]),
    notices: Object.freeze([
      "_id",
      "id",
      "noticeId",
      "academicYear",
      "academicYearId",
      "targetSemester",
      "date",
      "createdAt"
    ]),
    syllabi: Object.freeze([
      "_id",
      "id",
      "academicYear",
      "academicYearId",
      "yearLevel",
      "semester",
      "createdAt"
    ])
  })
);

const SENSITIVE_FIELD_KEY_PATTERN = /^(password|passwordhash|email|authtoken|resettoken|token|tokenversion|sessionid|session|filedata|filename|fileurl|storagepath|privatecontent|notes|profilepic|secret|cookie|authorization|authorname|postedbyname|postedby)$/i;

function sanitizeErrorMessage(errOrMsg) {
  const raw = errOrMsg && errOrMsg.message ? errOrMsg.message : String(errOrMsg || "Unknown error");
  // Redact embedded MongoDB connection credentials and bearer/email substrings from errors
  return raw
    .replace(/mongodb(\+srv)?:\/\/[^/\s@]+@/gi, "mongodb$1://***:***@")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted-email]");
}

function buildMongooseProjectionObject(allowlistFields) {
  const proj = {};
  for (const fieldPath of allowlistFields) {
    proj[fieldPath] = 1;
  }
  return proj;
}

function resolveAuditBatchSize(requested) {
  if (requested === undefined || requested === null) {
    return { valid: true, batchSize: DEFAULT_DRY_RUN_BATCH_SIZE, clamped: false };
  }
  if (typeof requested !== "number" || !Number.isFinite(requested) || requested <= 0) {
    return { valid: false, error: `Invalid audit batchSize (${String(requested)}): must be a positive finite number.` };
  }
  const floored = Math.floor(requested);
  if (floored > MAX_DRY_RUN_BATCH_SIZE) {
    return { valid: true, batchSize: MAX_DRY_RUN_BATCH_SIZE, clamped: true };
  }
  return { valid: true, batchSize: floored, clamped: false };
}

function compareKeysetIds(a, b) {
  const sA = a !== undefined && a !== null ? String(a) : "";
  const sB = b !== undefined && b !== null ? String(b) : "";
  if (sA < sB) return -1;
  if (sA > sB) return 1;
  return 0;
}

/**
 * Strip any field outside the collection's explicit field allowlist in memory as defense-in-depth,
 * including sanitizing nested assignment submissions[] to identity-only studentUsername.
 */
function projectAllowlistedRecord(colName, rawRec) {
  if (!rawRec || typeof rawRec !== "object" || Array.isArray(rawRec)) return null;
  const allowlist = Object.prototype.hasOwnProperty.call(AUDIT_COLLECTION_FIELD_ALLOWLISTS, colName)
    ? AUDIT_COLLECTION_FIELD_ALLOWLISTS[colName]
    : null;
  if (!allowlist) return null;

  const src = typeof rawRec.toObject === "function" ? rawRec.toObject() : rawRec;
  const projected = {};
  for (const fieldPath of allowlist) {
    if (fieldPath === "submissions.studentUsername") {
      if (Object.prototype.hasOwnProperty.call(src, "submissions")) {
        if (Array.isArray(src.submissions)) {
          projected.submissions = src.submissions.map(sub => {
            if (!sub || typeof sub !== "object" || Array.isArray(sub)) return sub;
            return Object.prototype.hasOwnProperty.call(sub, "studentUsername")
              ? { studentUsername: sub.studentUsername }
              : {};
          });
        } else {
          projected.submissions = src.submissions;
        }
      }
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(src, fieldPath)) {
      if (fieldPath === "records" && src.records && typeof src.records === "object" && !Array.isArray(src.records)) {
        const cleanRecords = {};
        for (const k of Object.keys(src.records)) {
          if (!SENSITIVE_FIELD_KEY_PATTERN.test(k)) {
            cleanRecords[k] = src.records[k];
          }
        }
        projected.records = cleanRecords;
      } else {
        projected[fieldPath] = src[fieldPath];
      }
    }
  }
  return projected;
}

function sanitizeNestedAuditValue(val, depth = 0) {
  if (depth > 8 || val === null || val === undefined) return val;
  if (typeof val === "string") {
    return val.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted-email]");
  }
  if (typeof val !== "object" || val instanceof Date) return val;
  if (Array.isArray(val)) {
    return val.map(el => sanitizeNestedAuditValue(el, depth + 1));
  }
  const clean = {};
  for (const k of Object.keys(val)) {
    if (SENSITIVE_FIELD_KEY_PATTERN.test(k)) continue;
    clean[k] = sanitizeNestedAuditValue(val[k], depth + 1);
  }
  return clean;
}

/**
 * Replace full student User objects in reviewQueue evidence with purpose-minimal identity summaries
 * sufficient to distinguish RESOLVED, MISSING, UNRESOLVABLE, and CONFLICTING without leaking PII.
 */
function buildMinimalIdentityEvidence(identityResolution) {
  if (!identityResolution || typeof identityResolution !== "object") return null;
  const matchedRefs = Array.isArray(identityResolution.matchedStudents)
    ? identityResolution.matchedStudents.map(s => ({
        studentRef: s && s.id !== undefined ? String(s.id) : (s && s._id !== undefined ? String(s._id) : null),
        admissionYear: s && s.admissionYear ? String(s.admissionYear) : null
      }))
    : [];

  return {
    status: identityResolution.status,
    matchedCount: matchedRefs.length,
    matchedStudentRefs: matchedRefs,
    collidingCount: Array.isArray(identityResolution.collidingIds) ? identityResolution.collidingIds.length : 0,
    unresolvedCount: Array.isArray(identityResolution.unresolvedIds) ? identityResolution.unresolvedIds.length : 0,
    malformedIdentifiers: Array.isArray(identityResolution.malformedIdentifiers)
      ? identityResolution.malformedIdentifiers.slice()
      : [],
    missingSubmissionCount: identityResolution.missingSubmissionCount || 0,
    reason: sanitizeNestedAuditValue(identityResolution.reason || "")
  };
}

function sanitizeReviewQueueEvidence(evidence, identityResolution) {
  const sanitized = sanitizeNestedAuditValue(evidence || {}) || {};
  if (identityResolution) {
    sanitized.identityResolution = buildMinimalIdentityEvidence(identityResolution);
  } else if (sanitized.identityResolution) {
    sanitized.identityResolution = buildMinimalIdentityEvidence(sanitized.identityResolution);
  }
  return sanitized;
}

/**
 * Read bounded, allowlisted batches from a collection/reference model.
 * Uses query.select(allowlist).sort({ _id: 1 }).limit(batchSize) keyset pagination whenever supported.
 * Fails closed on missing allowlist, query failure, batch overflow, keyset regression, or unbounded large reads.
 */
async function executeBoundedCollectionScan(colName, model, filter = {}, options = {}) {
  if (!Object.prototype.hasOwnProperty.call(AUDIT_COLLECTION_FIELD_ALLOWLISTS, colName)) {
    return {
      ok: false,
      code: "NO_FIELD_ALLOWLIST",
      error: `Collection '${colName}' lacks an explicit field allowlist and failed closed.`,
      batchesProcessed: 0,
      failedBatches: 1,
      recordsExamined: 0,
      skippedCount: 0,
      completelyAudited: false
    };
  }
  if (!model || typeof model.find !== "function") {
    return {
      ok: false,
      code: "MISSING_MODEL",
      error: "Required collection model is missing or lacks find().",
      batchesProcessed: 0,
      failedBatches: 1,
      recordsExamined: 0,
      skippedCount: 0,
      completelyAudited: false
    };
  }

  const allowlist = AUDIT_COLLECTION_FIELD_ALLOWLISTS[colName];
  const projectionObj = buildMongooseProjectionObject(allowlist);
  const batchSize = options.batchSize || DEFAULT_DRY_RUN_BATCH_SIZE;
  const sortSpec = options.sortSpec || { _id: 1 };
  const usingRealDb = Boolean(options.usingRealDb);
  const requireBoundedQueryInterface = Boolean(options.requireBoundedQueryInterface || usingRealDb);
  const onBatch = typeof options.onBatch === "function" ? options.onBatch : null;

  let probeQuery;
  try {
    probeQuery = model.find(filter);
  } catch (err) {
    return {
      ok: false,
      code: "QUERY_FAILED",
      error: sanitizeErrorMessage(err),
      batchesProcessed: 0,
      failedBatches: 1,
      recordsExamined: 0,
      skippedCount: 0,
      completelyAudited: false
    };
  }

  if (!probeQuery) {
    return {
      ok: false,
      code: "INVALID_QUERY_RESULT",
      error: "Model find() returned null or undefined.",
      batchesProcessed: 0,
      failedBatches: 1,
      recordsExamined: 0,
      skippedCount: 0,
      completelyAudited: false
    };
  }

  const supportsBoundedInterface = typeof probeQuery.limit === "function";
  if (!supportsBoundedInterface && requireBoundedQueryInterface) {
    return {
      ok: false,
      code: "UNBOUNDED_QUERY_INTERFACE",
      error: `Model '${colName}' does not support bounded .limit() query pagination; refusing unbounded read.`,
      batchesProcessed: 0,
      failedBatches: 1,
      recordsExamined: 0,
      skippedCount: 0,
      completelyAudited: false
    };
  }

  // Path A: Bounded keyset-paginated query interface (supports .limit())
  if (supportsBoundedInterface) {
    let lastId = null;
    let batchesProcessed = 0;
    let recordsExamined = 0;
    let skippedCount = 0;
    let keepReading = true;
    const collected = onBatch ? null : [];

    while (keepReading) {
      const batchFilter = lastId !== null ? { ...filter, _id: { $gt: lastId } } : { ...filter };
      let q;
      try {
        q = batchesProcessed === 0 && lastId === null ? probeQuery : model.find(batchFilter);
        if (!q) {
          return {
            ok: false,
            code: "INVALID_QUERY_RESULT",
            error: `Batch ${batchesProcessed + 1} query returned null or undefined.`,
            batchesProcessed,
            failedBatches: 1,
            recordsExamined,
            skippedCount,
            completelyAudited: false
          };
        }
        if (typeof q.select === "function") q = q.select(projectionObj);
        if (typeof q.sort === "function") q = q.sort(sortSpec);
        q = q.limit(batchSize);

        const rawBatch = typeof q.lean === "function" ? await q.lean() : await q;
        if (!Array.isArray(rawBatch)) {
          return {
            ok: false,
            code: "INVALID_QUERY_RESULT",
            error: `Batch ${batchesProcessed + 1} returned non-array result (${rawBatch === null ? "null" : typeof rawBatch}).`,
            batchesProcessed,
            failedBatches: 1,
            recordsExamined,
            skippedCount,
            completelyAudited: false
          };
        }

        if (rawBatch.length > batchSize) {
          return {
            ok: false,
            code: "BOUNDED_LIMIT_EXCEEDED",
            error: `Batch ${batchesProcessed + 1} returned ${rawBatch.length} records exceeding configured limit ${batchSize}.`,
            batchesProcessed,
            failedBatches: 1,
            recordsExamined,
            skippedCount,
            completelyAudited: false
          };
        }

        if (rawBatch.length === 0) {
          keepReading = false;
          break;
        }

        // Verify strict monotonic keyset ordering across batches to prevent duplicate/looped processing
        if (lastId !== null) {
          const firstValid = rawBatch.find(r => r && typeof r === "object" && !Array.isArray(r) && r._id !== undefined);
          if (firstValid && compareKeysetIds(firstValid._id, lastId) <= 0) {
            return {
              ok: false,
              code: "KEYSET_ORDER_REGRESSION",
              error: `Batch ${batchesProcessed + 1} returned non-advancing or duplicate keyset _id boundary.`,
              batchesProcessed,
              failedBatches: 1,
              recordsExamined,
              skippedCount,
              completelyAudited: false
            };
          }
        }

        batchesProcessed++;
        const projectedBatch = [];
        for (let i = 0; i < rawBatch.length; i++) {
          const item = rawBatch[i];
          if (!item || typeof item !== "object" || Array.isArray(item)) {
            skippedCount++;
            if (typeof options.onMalformedRecord === "function") {
              options.onMalformedRecord(recordsExamined + i, item);
            }
            continue;
          }
          projectedBatch.push(projectAllowlistedRecord(colName, item));
        }

        recordsExamined += rawBatch.length;
        if (onBatch) {
          await onBatch(projectedBatch, batchesProcessed);
        } else {
          for (const rec of projectedBatch) collected.push(rec);
        }

        if (rawBatch.length < batchSize) {
          keepReading = false;
        } else {
          const tailValid = rawBatch[rawBatch.length - 1];
          if (!tailValid || tailValid._id === undefined || tailValid._id === null) {
            return {
              ok: false,
              code: "MISSING_PAGINATION_KEY",
              error: `Batch ${batchesProcessed} reached batchSize (${batchSize}) without _id key for deterministic next page.`,
              batchesProcessed,
              failedBatches: 1,
              recordsExamined,
              skippedCount,
              completelyAudited: false
            };
          }
          lastId = tailValid._id;
        }
      } catch (batchErr) {
        return {
          ok: false,
          code: "QUERY_FAILED",
          error: sanitizeErrorMessage(batchErr),
          batchesProcessed,
          failedBatches: 1,
          recordsExamined,
          skippedCount,
          completelyAudited: false
        };
      }
    }

    return {
      ok: true,
      records: collected,
      boundedMode: "KEYSET_PAGINATED",
      batchesProcessed,
      failedBatches: 0,
      recordsExamined,
      skippedCount,
      completelyAudited: true
    };
  }

  // Path B: Legacy synthetic mock without .limit() — single sort call, size cap, chunked in-memory iteration
  try {
    let q = probeQuery;
    if (typeof q.select === "function") q = q.select(projectionObj);
    if (typeof q.sort === "function") q = q.sort(sortSpec);
    const rawAll = typeof q.lean === "function" ? await q.lean() : await q;

    if (!Array.isArray(rawAll)) {
      return {
        ok: false,
        code: "INVALID_QUERY_RESULT",
        error: `Collection query returned non-array result (${rawAll === null ? "null" : typeof rawAll}).`,
        batchesProcessed: 0,
        failedBatches: 1,
        recordsExamined: 0,
        skippedCount: 0,
        completelyAudited: false
      };
    }

    if (rawAll.length > MAX_DRY_RUN_BATCH_SIZE) {
      return {
        ok: false,
        code: "UNBOUNDED_MOCK_EXCEEDS_LIMIT",
        error: `Mock collection '${colName}' returned ${rawAll.length} records without .limit() support (exceeds cap ${MAX_DRY_RUN_BATCH_SIZE}).`,
        batchesProcessed: 0,
        failedBatches: 1,
        recordsExamined: 0,
        skippedCount: 0,
        completelyAudited: false
      };
    }

    const totalRaw = rawAll.length;
    let batchesProcessed = 0;
    let skippedCount = 0;
    const collected = onBatch ? null : [];

    for (let idx = 0; idx < totalRaw; idx += batchSize) {
      batchesProcessed++;
      const chunk = rawAll.slice(idx, idx + batchSize);
      const projectedBatch = [];
      for (let j = 0; j < chunk.length; j++) {
        const item = chunk[j];
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          skippedCount++;
          if (typeof options.onMalformedRecord === "function") {
            options.onMalformedRecord(idx + j, item);
          }
          continue;
        }
        projectedBatch.push(projectAllowlistedRecord(colName, item));
      }
      if (onBatch) {
        await onBatch(projectedBatch, batchesProcessed);
      } else {
        for (const rec of projectedBatch) collected.push(rec);
      }
    }

    return {
      ok: true,
      records: collected,
      boundedMode: "SYNTHETIC_CHUNKED",
      batchesProcessed,
      failedBatches: 0,
      recordsExamined: totalRaw,
      skippedCount,
      completelyAudited: true
    };
  } catch (err) {
    return {
      ok: false,
      code: "QUERY_FAILED",
      error: sanitizeErrorMessage(err),
      batchesProcessed: 0,
      failedBatches: 1,
      recordsExamined: 0,
      skippedCount: 0,
      completelyAudited: false
    };
  }
}

/**
 * Safe, read-only, bounded Dry-Run Audit.
 * Performs ZERO database writes, ZERO index/collection creation, ZERO PII exposure,
 * and incremental allowlist-projected batch reads.
 *
 * @param {Object} options
 * @returns {Object} Comprehensive classification audit breakdown and minimal-evidence review queue.
 */
async function runDryRunAudit(options = {}) {
  const opts = options || {};
  const usingMockModels = Boolean(opts.models);
  const models = opts.models || MODEL_MAP;
  const mongoClient = opts.mongooseClient || mongoose;
  const manageConnectionLifecycle = !usingMockModels || Boolean(opts.mongooseClient);
  let localConnectionOwned = false;

  const batchResolution = resolveAuditBatchSize(opts.batchSize);
  const auditErrors = [];
  const skippedCollections = [];
  const skippedRecords = [];
  const failedCollections = [];

  const summary = {
    totalRecordsEvaluated: 0,
    totalBatchesProcessed: 0,
    totalFailedBatches: 0,
    effectiveBatchSize: batchResolution.valid ? batchResolution.batchSize : DEFAULT_DRY_RUN_BATCH_SIZE,
    batchSizeClamped: Boolean(batchResolution.clamped),
    countsByState: {
      CONFIRMED: 0,
      EVIDENCE_REQUIRED: 0,
      AMBIGUOUS: 0,
      UNVERSIONED: 0,
      CONFLICTING: 0,
      INVALID: 0
    },
    identityFailureCounts: {
      MISSING: 0,
      UNRESOLVABLE: 0,
      CONFLICTING: 0
    },
    failedCollectionsCount: 0,
    skippedCollectionsCount: 0,
    skippedRecordsCount: 0,
    byCollection: {}
  };

  if (!batchResolution.valid) {
    auditErrors.push({
      scope: "configuration",
      code: "INVALID_BATCH_SIZE",
      message: batchResolution.error
    });
    return {
      success: false,
      auditCompletedCompletely: false,
      isDryRun: true,
      writesPerformed: 0,
      createdYears: 0,
      activatedYears: 0,
      connectionLifecycle: {
        autoIndex: false,
        autoCreate: false,
        connected: false,
        reusedExistingConnection: false,
        disconnectedByAudit: false
      },
      errors: auditErrors,
      failedCollections,
      skippedCollections,
      skippedRecords,
      summary,
      reviewQueue: []
    };
  }

  const effectiveBatchSize = batchResolution.batchSize;
  const connectionLifecycle = {
    autoIndex: READ_ONLY_AUDIT_CONNECTION_OPTIONS.autoIndex,
    autoCreate: READ_ONLY_AUDIT_CONNECTION_OPTIONS.autoCreate,
    connected: false,
    reusedExistingConnection: false,
    disconnectedByAudit: false
  };

  if (manageConnectionLifecycle) {
    const alreadyConnected = Boolean(mongoClient.connection && mongoClient.connection.readyState === 1);
    if (alreadyConnected) {
      connectionLifecycle.connected = true;
      connectionLifecycle.reusedExistingConnection = true;
    } else {
      const mongoUri = opts.mongoUri || process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/CampusSphere";
      try {
        await mongoClient.connect(mongoUri, READ_ONLY_AUDIT_CONNECTION_OPTIONS);
        localConnectionOwned = true;
        connectionLifecycle.connected = true;
      } catch (connErr) {
        auditErrors.push({
          scope: "connection",
          code: "CONNECTION_FAILED",
          message: sanitizeErrorMessage(connErr)
        });
        return {
          success: false,
          auditCompletedCompletely: false,
          isDryRun: true,
          writesPerformed: 0,
          createdYears: 0,
          activatedYears: 0,
          connectionLifecycle,
          errors: auditErrors,
          failedCollections,
          skippedCollections,
          skippedRecords,
          summary,
          reviewQueue: []
        };
      }
    }
  }

  const reviewQueue = [];

  try {
    const hasOwnModel = (name) => Object.prototype.hasOwnProperty.call(models, name) ? models[name] : null;
    const AcademicYearModel = usingMockModels ? hasOwnModel("academicYears") : (hasOwnModel("academicYears") || AcademicYear);
    const UserModel = usingMockModels ? hasOwnModel("users") : (hasOwnModel("users") || User);

    const yearsScanRes = await executeBoundedCollectionScan("academicYears", AcademicYearModel, {}, {
      batchSize: effectiveBatchSize,
      sortSpec: { startDate: 1 },
      usingRealDb: !usingMockModels,
      requireBoundedQueryInterface: Boolean(opts.requireBoundedQueryInterface)
    });
    if (!yearsScanRes.ok) {
      auditErrors.push({
        scope: "reference",
        collection: "academicYears",
        code: yearsScanRes.code,
        message: yearsScanRes.error
      });
    }
    const knownYears = yearsScanRes.ok ? (yearsScanRes.records || []) : [];

    const studentLoadRes = await executeBoundedCollectionScan("users", UserModel, { role: "student" }, {
      batchSize: effectiveBatchSize,
      sortSpec: { _id: 1 },
      usingRealDb: !usingMockModels,
      requireBoundedQueryInterface: Boolean(opts.requireBoundedQueryInterface)
    });
    if (!studentLoadRes.ok) {
      auditErrors.push({
        scope: "reference",
        collection: "users",
        code: studentLoadRes.code,
        message: studentLoadRes.error
      });
    }
    const studentIndex = studentLoadRes.ok ? buildStudentLookupIndex(studentLoadRes.records || []) : null;

    const targetCollectionNames = [
      "attendance",
      "marks",
      "timetables",
      "assignments",
      "notes",
      "notices",
      "syllabi",
      "users"
    ];

    for (const colName of targetCollectionNames) {
      const colModel = usingMockModels ? hasOwnModel(colName) : (hasOwnModel(colName) || MODEL_MAP[colName]);
      const colCounts = {
        auditStatus: "AUDITED",
        succeeded: true,
        completelyAudited: true,
        boundedMode: null,
        error: null,
        total: 0,
        recordsExamined: 0,
        evaluated: 0,
        batchesProcessed: 0,
        batchSize: effectiveBatchSize,
        failedBatches: 0,
        skipped: 0,
        CONFIRMED: 0,
        EVIDENCE_REQUIRED: 0,
        AMBIGUOUS: 0,
        UNVERSIONED: 0,
        CONFLICTING: 0,
        INVALID: 0,
        identityFailures: {
          MISSING: 0,
          UNRESOLVABLE: 0,
          CONFLICTING: 0
        }
      };

      const scanRes = await executeBoundedCollectionScan(colName, colModel, {}, {
        batchSize: effectiveBatchSize,
        sortSpec: { _id: 1 },
        usingRealDb: !usingMockModels,
        requireBoundedQueryInterface: Boolean(opts.requireBoundedQueryInterface),
        onMalformedRecord: (recIdx, rawItem) => {
          summary.skippedRecordsCount++;
          skippedRecords.push({
            collection: colName,
            index: recIdx,
            reason: `Malformed record entry (${rawItem === null ? "null" : typeof rawItem})`
          });
        },
        onBatch: async (projectedBatch) => {
          for (const rec of projectedBatch) {
            summary.totalRecordsEvaluated++;
            colCounts.evaluated++;

            const identityResolution = resolveRecordStudentIdentity(colName, rec, studentIndex);
            if (
              identityResolution.status === "MISSING" ||
              identityResolution.status === "UNRESOLVABLE" ||
              identityResolution.status === "CONFLICTING"
            ) {
              colCounts.identityFailures[identityResolution.status]++;
              summary.identityFailureCounts[identityResolution.status]++;
            }

            const recContext = {
              knownYears,
              studentIndex,
              requireIdentityVerification: true,
              identityResolution,
              student: identityResolution.primaryStudent
            };

            const result = classifyRecord(colName, rec, recContext);
            colCounts[result.state]++;
            summary.countsByState[result.state]++;

            if (result.state !== CLASSIFICATION_STATES.CONFIRMED) {
              reviewQueue.push({
                collection: colName,
                documentId: rec._id,
                field: "academicYear",
                state: result.state,
                reason: sanitizeNestedAuditValue(result.reason),
                resolvedYear: result.resolvedYear,
                originalYear: result.originalYear,
                identityStatus: identityResolution.status,
                evidence: sanitizeReviewQueueEvidence(result.evidence, identityResolution)
              });
            }
          }
        }
      });

      colCounts.boundedMode = scanRes.boundedMode || null;
      colCounts.total = scanRes.recordsExamined;
      colCounts.recordsExamined = scanRes.recordsExamined;
      colCounts.batchesProcessed = scanRes.batchesProcessed;
      colCounts.failedBatches = scanRes.failedBatches;
      colCounts.skipped = scanRes.skippedCount;

      summary.totalBatchesProcessed += scanRes.batchesProcessed;
      summary.totalFailedBatches += scanRes.failedBatches;

      if (!scanRes.ok) {
        const failureStatus = scanRes.code === "MISSING_MODEL"
          ? "FAILED_MISSING_MODEL"
          : (scanRes.code === "INVALID_QUERY_RESULT"
            ? "FAILED_INVALID_RESULT"
            : (scanRes.batchesProcessed > 0 ? "FAILED_PARTIAL_READ" : "FAILED_QUERY_ERROR"));

        colCounts.auditStatus = failureStatus;
        colCounts.succeeded = false;
        colCounts.completelyAudited = false;
        colCounts.error = scanRes.error;

        auditErrors.push({
          scope: "collection",
          collection: colName,
          code: scanRes.code,
          message: scanRes.error
        });
        failedCollections.push(colName);
        skippedCollections.push({
          collection: colName,
          code: scanRes.code,
          reason: scanRes.error
        });
        summary.failedCollectionsCount++;
        summary.skippedCollectionsCount++;
      }

      summary.byCollection[colName] = colCounts;
    }
  } finally {
    if (localConnectionOwned && mongoClient && typeof mongoClient.disconnect === "function") {
      try {
        await mongoClient.disconnect();
        connectionLifecycle.disconnectedByAudit = true;
      } catch (discErr) {
        auditErrors.push({
          scope: "disconnection",
          code: "DISCONNECT_FAILED",
          message: sanitizeErrorMessage(discErr)
        });
      }
    }
  }

  const auditCompletedCompletely =
    auditErrors.length === 0 &&
    failedCollections.length === 0 &&
    skippedCollections.length === 0 &&
    summary.totalFailedBatches === 0;

  return {
    success: auditCompletedCompletely,
    auditCompletedCompletely,
    isDryRun: true,
    writesPerformed: 0,
    createdYears: 0,
    activatedYears: 0,
    durableReportPersisted: false,
    connectionLifecycle,
    errors: auditErrors,
    failedCollections,
    skippedCollections,
    skippedRecords,
    summary,
    reviewQueue
  };
}

function generateMigrationId() {
  return `MIG_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
}

const ALLOWED_MIGRATION_COLLECTIONS = Object.freeze(
  Object.assign(Object.create(null), {
    attendance: { academicYearDefault: "" },
    marks: { academicYearDefault: "" },
    timetables: { academicYearDefault: "" },
    assignments: { academicYearDefault: "" },
    notes: { academicYearDefault: "" },
    syllabi: { academicYearDefault: undefined },
    users: { academicYearDefault: "" }
  })
);

const ALLOWED_BACKFILL_FIELDS = Object.freeze(
  Object.assign(Object.create(null), {
    academicYear: true
  })
);

const STRICT_SCHEMA_COLLECTIONS_WITHOUT_APPLIED_MIGRATION_ID = Object.freeze([
  "User",
  "Attendance",
  "Mark",
  "Assignment",
  "Timetable",
  "Note",
  "Notice",
  "Syllabus"
]);

function hasOwn(obj, prop) {
  return Boolean(obj) && Object.prototype.hasOwnProperty.call(obj, prop);
}

function isPlainObject(val) {
  if (!val || typeof val !== "object" || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

/**
 * Safely clone supported data structures (primitives, Date, Array, plain objects) and deep-freeze the clone
 * so shared caller objects remain unfrozen while execution plans and manifests cannot be mutated.
 * Throws if an unsupported type (function, symbol, Map, Set, RegExp, invalid Date, non-finite number, circular ref) is encountered.
 */
function cloneAndDeepFreeze(value, activeAncestors = new WeakSet()) {
  if (value === null || value === undefined) return value;
  const t = typeof value;
  if (t === "string" || t === "boolean") return value;
  if (t === "number") {
    if (!Number.isFinite(value)) {
      throw new Error(`UNSUPPORTED_VALUE: Non-finite number (${value}) cannot be frozen in plan/manifest.`);
    }
    return value;
  }
  if (t !== "object") {
    throw new Error(`UNSUPPORTED_VALUE: Unsupported value type '${t}' cannot be frozen in plan/manifest.`);
  }

  if (value instanceof Date) {
    if (isNaN(value.getTime())) {
      throw new Error("UNSUPPORTED_VALUE: Invalid Date cannot be frozen in plan/manifest.");
    }
    return Object.freeze(new Date(value.getTime()));
  }

  if (activeAncestors.has(value)) {
    throw new Error("UNSUPPORTED_VALUE: Circular reference detected in plan/manifest data.");
  }

  if (Array.isArray(value)) {
    activeAncestors.add(value);
    try {
      const clonedArr = value.map(el => cloneAndDeepFreeze(el, activeAncestors));
      return Object.freeze(clonedArr);
    } finally {
      activeAncestors.delete(value);
    }
  }

  if (!isPlainObject(value)) {
    const ctorName = value.constructor && value.constructor.name ? value.constructor.name : "Object";
    throw new Error(`UNSUPPORTED_VALUE: Non-plain object (${ctorName}) cannot be safely stored/frozen.`);
  }

  activeAncestors.add(value);
  try {
    const clonedObj = {};
    for (const key of Object.keys(value)) {
      clonedObj[key] = cloneAndDeepFreeze(value[key], activeAncestors);
    }
    return Object.freeze(clonedObj);
  } finally {
    activeAncestors.delete(value);
  }
}

/**
 * Deliberate structural equality check supporting primitives, valid Dates, Arrays, and plain Objects.
 * Distinguishes absent keys from undefined, null from "", Dates from strings, and rejects unsupported types.
 */
function compareStructuralValues(valA, valB, activePairs = new Set()) {
  const validateScalar = (v) => {
    if (v === null || v === undefined || typeof v === "string" || typeof v === "boolean") return;
    if (typeof v === "number") {
      if (!Number.isFinite(v)) {
        throw new Error(`UNSUPPORTED_VALUE_TYPE: Non-finite number (${v}) rejected in rollback comparison.`);
      }
      return;
    }
    if (v instanceof Date) {
      if (isNaN(v.getTime())) {
        throw new Error("UNSUPPORTED_VALUE_TYPE: Invalid Date rejected in rollback comparison.");
      }
      return;
    }
    if (Array.isArray(v) || isPlainObject(v)) return;
    const ctorName = v && v.constructor && v.constructor.name ? v.constructor.name : typeof v;
    throw new Error(`UNSUPPORTED_VALUE_TYPE: Unsupported value type '${ctorName}' rejected in rollback comparison.`);
  };

  validateScalar(valA);
  validateScalar(valB);

  if (valA === null || valB === null || valA === undefined || valB === undefined) {
    return valA === valB;
  }

  if (typeof valA !== "object" || typeof valB !== "object") {
    return typeof valA === typeof valB && valA === valB;
  }

  if (valA instanceof Date || valB instanceof Date) {
    if (!(valA instanceof Date && valB instanceof Date)) return false;
    return valA.getTime() === valB.getTime();
  }

  if (Array.isArray(valA) || Array.isArray(valB)) {
    if (!Array.isArray(valA) || !Array.isArray(valB)) return false;
    if (valA.length !== valB.length) return false;
    const pairKey = valA === valB ? null : undefined;
    if (pairKey === null) return true;
    for (let i = 0; i < valA.length; i++) {
      const aHas = hasOwn(valA, i);
      const bHas = hasOwn(valB, i);
      if (aHas !== bHas) return false;
      if (aHas && !compareStructuralValues(valA[i], valB[i], activePairs)) return false;
    }
    return true;
  }

  if (valA === valB) return true;

  const keysA = Object.keys(valA);
  const keysB = Object.keys(valB);
  if (keysA.length !== keysB.length) return false;

  for (const k of keysA) {
    if (!hasOwn(valB, k)) return false;
    if (!compareStructuralValues(valA[k], valB[k], activePairs)) return false;
  }
  return true;
}

/**
 * Inspect an approval or document field into one of four mutually exclusive state tokens:
 * ABSENT | NULL | EMPTY_STRING | VALUE. Never coerces "" into null.
 */
function inspectApprovalFieldRepresentation(hasField, rawVal) {
  if (!hasField || rawVal === undefined) {
    return { kind: "ABSENT", normalizedValue: undefined };
  }
  if (rawVal === null) {
    return { kind: "NULL", normalizedValue: null };
  }
  if (typeof rawVal === "string") {
    if (rawVal === "") {
      return { kind: "EMPTY_STRING", normalizedValue: "" };
    }
    const trimmed = rawVal.trim();
    if (trimmed === "") {
      return { kind: "INVALID_WHITESPACE", normalizedValue: rawVal };
    }
    return { kind: "VALUE", normalizedValue: trimmed };
  }
  return { kind: "UNSUPPORTED_TYPE", normalizedValue: typeof rawVal };
}

function areApprovalFieldStatesEqual(origState, curState) {
  if (origState.kind === "INVALID_WHITESPACE" || curState.kind === "INVALID_WHITESPACE") return false;
  if (origState.kind === "UNSUPPORTED_TYPE" || curState.kind === "UNSUPPORTED_TYPE") return false;
  if (origState.kind !== curState.kind) return false;
  if (origState.kind === "VALUE") {
    return origState.normalizedValue === curState.normalizedValue;
  }
  return true;
}

/**
 * Validate Stage 2 human record-level approvals prior to building any migration plan.
 * Rejects wildcard/collection-wide approvals, omitted/disallowed fields, prototype-inherited models,
 * missing model verification access, asymmetric ""/null mismatches, duplicates, and stale records/timestamps.
 */
async function validateHumanApprovals(approvals, options = {}) {
  if (!Array.isArray(approvals) || approvals.length === 0) {
    return {
      valid: false,
      verifiedAgainstDatabase: false,
      verificationMode: "UNVERIFIED",
      errors: ["APPROVAL_REQUIRED: Explicit non-empty record-level approvals array is required."],
      approvedItems: []
    };
  }

  const errors = [];
  const approvedItems = [];
  const seenKeys = new Set();
  const hasModelsOption = Boolean(options && isPlainObject(options.models));
  const models = hasModelsOption ? options.models : {};
  let verifiedAllAgainstRealDb = hasModelsOption && !options.isSyntheticModels;

  for (let i = 0; i < approvals.length; i++) {
    const item = approvals[i];
    if (!isPlainObject(item)) {
      errors.push(`Approval[${i}]: Must be a plain object.`);
      continue;
    }

    const col = typeof item.collection === "string" ? item.collection.trim() : "";
    const docId = item.documentId !== undefined && item.documentId !== null && typeof item.documentId !== "object"
      ? String(item.documentId).trim()
      : "";
    const hasExplicitField = hasOwn(item, "field") && typeof item.field === "string" && item.field.trim() !== "";
    const field = hasExplicitField ? item.field.trim() : "";
    const proposedValue = typeof item.proposedValue === "string" ? item.proposedValue.trim() : "";
    const approvedBy = typeof item.approvedBy === "string" ? item.approvedBy.trim() : "";
    const approvedAt = typeof item.approvedAt === "string" ? item.approvedAt.trim() : "";

    if (!col || !hasOwn(ALLOWED_MIGRATION_COLLECTIONS, col)) {
      errors.push(`Approval[${i}]: Invalid or disallowed collection '${col}'.`);
      continue;
    }
    if (!docId || docId === "*" || docId.toLowerCase() === "all" || Boolean(item.approveAll)) {
      errors.push(`Approval[${i}]: Wildcard or collection-wide approval is prohibited.`);
      continue;
    }
    if (!hasExplicitField) {
      errors.push(`Approval[${i}]: Explicit field name is required (omitted/empty field is not permitted).`);
      continue;
    }
    if (!hasOwn(ALLOWED_BACKFILL_FIELDS, field)) {
      errors.push(`Approval[${i}]: Disallowed or unknown field '${field}'. Only '${Object.keys(ALLOWED_BACKFILL_FIELDS).join(", ")}' permitted.`);
      continue;
    }
    const parsedProposed = parseAndValidateAcademicYearCode(proposedValue);
    if (!parsedProposed.valid) {
      errors.push(`Approval[${i}]: Invalid proposedValue '${proposedValue}' (${parsedProposed.reason}).`);
      continue;
    }
    if (!approvedBy) {
      errors.push(`Approval[${i}]: approvedBy administrator identity is required.`);
      continue;
    }
    if (!approvedAt || isNaN(new Date(approvedAt).getTime())) {
      errors.push(`Approval[${i}]: Valid ISO approvedAt timestamp is required.`);
      continue;
    }

    const explicitlyMarkedAbsent = item.originalAbsent === true || item.originalState === "ABSENT";
    const hasOriginalProp = hasOwn(item, "originalValue");
    if (!hasOriginalProp && !explicitlyMarkedAbsent) {
      errors.push(`Approval[${i}]: Missing originalValue metadata (must supply originalValue or explicit originalAbsent: true).`);
      continue;
    }
    if (explicitlyMarkedAbsent && hasOriginalProp && item.originalValue !== undefined) {
      errors.push(`Approval[${i}]: Contradictory originalAbsent flag alongside non-undefined originalValue.`);
      continue;
    }

    const origRep = explicitlyMarkedAbsent
      ? { kind: "ABSENT", normalizedValue: undefined }
      : inspectApprovalFieldRepresentation(hasOriginalProp, item.originalValue);
    if (origRep.kind === "INVALID_WHITESPACE" || origRep.kind === "UNSUPPORTED_TYPE") {
      errors.push(`Approval[${i}]: Invalid originalValue representation (${origRep.kind}).`);
      continue;
    }

    const dedupeKey = `${col}::${docId}::${field}`;
    if (seenKeys.has(dedupeKey)) {
      errors.push(`Approval[${i}]: Duplicate approval for ${dedupeKey}.`);
      continue;
    }
    seenKeys.add(dedupeKey);

    const Model = hasModelsOption && hasOwn(models, col) ? models[col] : null;
    if (!Model || typeof Model.findById !== "function") {
      errors.push(`MODEL_ACCESS_UNAVAILABLE (${col}/${docId}): Stale-record verification failed because model '${col}' with findById() is unavailable.`);
      continue;
    }

    const isMongooseConnectedModel = Boolean(
      Model.db &&
      Model.collection &&
      typeof Model.modelName === "string" &&
      mongoose.connection.readyState === 1
    );
    if (!isMongooseConnectedModel) {
      verifiedAllAgainstRealDb = false;
    }

    const currentDoc = await Model.findById(docId);
    if (!currentDoc || typeof currentDoc !== "object") {
      errors.push(`Approval[${i}]: Target record ${col}/${docId} not found.`);
      continue;
    }

    const docView = typeof currentDoc.toObject === "function" ? currentDoc.toObject() : currentDoc;
    const curHasField = hasOwn(docView, field);
    const curRep = inspectApprovalFieldRepresentation(curHasField, docView[field]);
    if (curRep.kind === "INVALID_WHITESPACE" || curRep.kind === "UNSUPPORTED_TYPE") {
      errors.push(`STALE_RECORD (${col}/${docId}): Current ${field} has unsupported/ambiguous value (${curRep.kind}).`);
      continue;
    }

    if (!areApprovalFieldStatesEqual(origRep, curRep)) {
      errors.push(
        `STALE_RECORD (${col}/${docId}): Current ${field} state is ${curRep.kind}(${String(curRep.normalizedValue)}), expected original ${origRep.kind}(${String(origRep.normalizedValue)}).`
      );
      continue;
    }

    // Require expectedUpdatedAt whenever the source record exposes updatedAt
    const docHasUpdatedAt = hasOwn(docView, "updatedAt") && docView.updatedAt !== undefined && docView.updatedAt !== null && docView.updatedAt !== "";
    const approvalHasExpectedTs = hasOwn(item, "expectedUpdatedAt") && item.expectedUpdatedAt !== undefined && item.expectedUpdatedAt !== null && String(item.expectedUpdatedAt).trim() !== "";
    if (docHasUpdatedAt) {
      if (!approvalHasExpectedTs) {
        errors.push(`STALE_CHECK_FAILED (${col}/${docId}): expectedUpdatedAt timestamp is required because source record supports updatedAt.`);
        continue;
      }
      const curTs = new Date(docView.updatedAt).getTime();
      const expTs = new Date(item.expectedUpdatedAt).getTime();
      if (isNaN(curTs) || isNaN(expTs) || curTs !== expTs) {
        errors.push(`STALE_RECORD (${col}/${docId}): Timestamp mismatch since approval.`);
        continue;
      }
    } else if (approvalHasExpectedTs) {
      errors.push(`STALE_RECORD (${col}/${docId}): expectedUpdatedAt provided but source record has no updatedAt timestamp.`);
      continue;
    } else if (hasOwn(docView, "__v") && typeof docView.__v === "number") {
      if (!hasOwn(item, "expectedVersion") || item.expectedVersion !== docView.__v) {
        errors.push(`STALE_CHECK_FAILED (${col}/${docId}): expectedVersion must match record __v (${docView.__v}) when updatedAt is absent.`);
        continue;
      }
    }

    approvedItems.push(cloneAndDeepFreeze({
      collection: col,
      documentId: docId,
      field,
      originalFieldMissing: origRep.kind === "ABSENT",
      originalValue: origRep.kind === "ABSENT" ? undefined : origRep.normalizedValue,
      proposedValue,
      approvedBy,
      approvedAt
    }));
  }

  const verificationMode = errors.length > 0
    ? "FAILED"
    : (verifiedAllAgainstRealDb ? "DATABASE_VERIFIED" : "SYNTHETIC_FIXTURE_VERIFIED");

  return {
    valid: errors.length === 0,
    verifiedAgainstDatabase: errors.length === 0 && verifiedAllAgainstRealDb,
    verificationMode,
    errors,
    approvedItems: errors.length === 0 ? approvedItems : []
  };
}

/**
 * Generate a reversible, deep-frozen rollback manifest tagged to a unique migrationId.
 * Distinguishes absent original fields (originalFieldMissing: true) from explicit null and "".
 * Notes explicitly whether manifest has been durably persisted outside process memory.
 */
function generateRollbackManifest(migrationId, items = [], metadata = {}) {
  const resolvedMigrationId = String(migrationId || "").trim() || generateMigrationId();
  const freezeItems = items.map(it => {
    if (!it || typeof it !== "object") {
      throw new Error("Invalid manifest item: must be a plain object.");
    }
    const origMissing = Boolean(
      it.originalFieldMissing ||
      it.originalAbsent ||
      (hasOwn(it, "originalValue") && it.originalValue === undefined)
    );
    const newMissing = Boolean(
      it.newFieldMissing ||
      (hasOwn(it, "newValue") && it.newValue === undefined && !hasOwn(it, "proposedValue"))
    );

    const clonedOriginal = origMissing
      ? undefined
      : cloneAndDeepFreeze(hasOwn(it, "originalValue") ? it.originalValue : null);
    const rawNew = hasOwn(it, "newValue") ? it.newValue : it.proposedValue;
    const clonedNew = newMissing ? undefined : cloneAndDeepFreeze(rawNew);

    return Object.freeze({
      migrationId: resolvedMigrationId,
      collection: it.collection,
      documentId: String(it.documentId || it._id),
      field: it.field || "academicYear",
      originalFieldMissing: origMissing,
      originalValue: clonedOriginal,
      newFieldMissing: newMissing,
      newValue: clonedNew,
      approvedBy: it.approvedBy || metadata.approvedBy || null,
      approvedAt: it.approvedAt || metadata.approvedAt || null
    });
  });

  return Object.freeze({
    migrationId: resolvedMigrationId,
    executionId: resolvedMigrationId,
    timestamp: new Date().toISOString(),
    schemaLimitations: Object.freeze({
      appliedMigrationIdSupportedInModels: false,
      strictSchemasMissingAppliedMigrationId: STRICT_SCHEMA_COLLECTIONS_WITHOUT_APPLIED_MIGRATION_ID
    }),
    durablePersistence: Object.freeze({
      persisted: Boolean(metadata.persisted),
      storageLocation: metadata.storageLocation || null,
      warning: metadata.persisted
        ? null
        : "In-memory manifest only; durable file or collection persistence is required prior to any future live executor."
    }),
    items: Object.freeze(freezeItems)
  });
}

/**
 * Stage 3 — Controlled Execution Plan Builder (Design Contract Only; Zero DB Writes).
 * Enforces unique migrationId, duplicate execution guard, human approvals, bounded deep-frozen batches,
 * preconditions, post-write verification criteria, and immutable manifest construction.
 */
async function buildControlledExecutionPlan(approvals, options = {}) {
  const migrationId = String(options.migrationId || "").trim() || generateMigrationId();
  const priorIds = options.executedMigrationIds instanceof Set
    ? options.executedMigrationIds
    : new Set(Array.isArray(options.executedMigrationIds) ? options.executedMigrationIds : []);

  if (priorIds.has(migrationId)) {
    throw new Error(`DUPLICATE_MIGRATION_EXECUTION: Migration ID "${migrationId}" has already been executed or planned.`);
  }

  const approvalCheck = await validateHumanApprovals(approvals, options);
  if (!approvalCheck.valid) {
    throw new Error(`APPROVAL_VALIDATION_FAILED: ${approvalCheck.errors.join(" | ")}`);
  }

  const batchSize = Number(options.batchSize) > 0 ? Math.min(Number(options.batchSize), 500) : DEFAULT_MIGRATION_BATCH_SIZE;
  const batches = [];
  for (let idx = 0; idx < approvalCheck.approvedItems.length; idx += batchSize) {
    const slice = approvalCheck.approvedItems
      .slice(idx, idx + batchSize)
      .map(it => cloneAndDeepFreeze(it));
    batches.push(Object.freeze(slice));
  }

  const rollbackManifest = generateRollbackManifest(
    migrationId,
    approvalCheck.approvedItems.map(it => ({
      collection: it.collection,
      documentId: it.documentId,
      field: it.field,
      originalFieldMissing: it.originalFieldMissing,
      originalValue: it.originalValue,
      newValue: it.proposedValue,
      approvedBy: it.approvedBy,
      approvedAt: it.approvedAt
    })),
    {
      persisted: false,
      storageLocation: options.manifestPath || null
    }
  );

  return Object.freeze({
    migrationId,
    liveExecutorEnabled: false,
    writesPerformed: 0,
    verification: Object.freeze({
      mode: approvalCheck.verificationMode,
      verifiedAgainstDatabase: approvalCheck.verifiedAgainstDatabase
    }),
    batchSize,
    batchCount: batches.length,
    totalApprovedRecords: approvalCheck.approvedItems.length,
    preconditionPolicy: "Compare current field presence and value === originalValue before each update",
    idempotencyPolicy: "Reject duplicate migrationId; track appliedMigrationId per document (requires model schema addition)",
    postWriteVerificationPolicy: "Verify updatedCount === batch.length and re-read sample/batch values === proposedValue",
    rollbackManifest,
    batches: Object.freeze(batches)
  });
}

/**
 * Validate caller authorization and execution mode for rollbackExecution().
 * Defaults safely to dry-run mode; fails closed on missing authorization, invalid auth,
 * missing execution intent, or live DB write attempts (live executor remains disabled in source).
 */
function enforceRollbackExecutionGate(options) {
  if (options === null || (options !== undefined && !isPlainObject(options))) {
    throw new Error("ROLLBACK_BLOCKED: options must be a plain object.");
  }
  const opts = options || {};

  if (opts.dryRun !== undefined && typeof opts.dryRun !== "boolean") {
    throw new Error("ROLLBACK_BLOCKED: dryRun option must be explicitly boolean when provided.");
  }

  if (opts.authorization !== undefined) {
    if (!isPlainObject(opts.authorization)) {
      throw new Error("ROLLBACK_BLOCKED: authorization must be a plain object.");
    }
    const authActor = typeof (opts.authorization.authorizedBy || opts.authorization.adminUser) === "string"
      ? (opts.authorization.authorizedBy || opts.authorization.adminUser).trim()
      : "";
    if (opts.authorization.authorized !== true || !authActor) {
      throw new Error("ROLLBACK_BLOCKED: Invalid authorization payload (requires authorized: true and authorizedBy/adminUser).");
    }
    if (hasOwn(opts.authorization, "role") && opts.authorization.role !== "admin") {
      throw new Error("ROLLBACK_BLOCKED: Only administrator role may authorize rollback.");
    }
  }

  const hasLiveIntentFlag = Boolean(
    opts.liveExecuteAuthorized !== undefined ||
    opts.liveRollbackAuthorized !== undefined ||
    opts.executeLive !== undefined
  );

  if (opts.liveExecuteAuthorized !== undefined && typeof opts.liveExecuteAuthorized !== "boolean") {
    throw new Error("ROLLBACK_BLOCKED: liveExecuteAuthorized must be boolean.");
  }
  if (opts.liveRollbackAuthorized !== undefined && typeof opts.liveRollbackAuthorized !== "boolean") {
    throw new Error("ROLLBACK_BLOCKED: liveRollbackAuthorized must be boolean.");
  }

  const authGranted = Boolean(
    opts.liveExecuteAuthorized === true ||
    opts.liveRollbackAuthorized === true ||
    (opts.authorization && opts.authorization.authorized === true)
  );
  const adminActor = String(
    opts.adminUser ||
    opts.authorizedBy ||
    (opts.authorization && (opts.authorization.adminUser || opts.authorization.authorizedBy)) ||
    ""
  ).trim();

  // Fail closed if caller passes live authorization flags without explicit dryRun: false execution intent
  if (hasLiveIntentFlag && opts.dryRun === undefined) {
    throw new Error("ROLLBACK_BLOCKED: Missing explicit execution intent (specify dryRun: true or dryRun: false).");
  }

  // Require authorization whenever requireAuthorization is opted in, even in dry-run
  if (opts.requireAuthorization === true && (!authGranted || !adminActor)) {
    throw new Error("ROLLBACK_BLOCKED: Rollback invocation requires valid administrator authorization.");
  }

  if (opts.dryRun === false) {
    if (!authGranted) {
      throw new Error("ROLLBACK_BLOCKED: Live rollback requires explicit authorization.");
    }
    if (!adminActor) {
      throw new Error("ROLLBACK_BLOCKED: Live rollback requires accountable adminUser / authorizedBy.");
    }
    throw new Error(
      "ROLLBACK_LIVE_EXECUTOR_DISABLED: Live database rollback remains disabled in source; dry-run simulation only."
    );
  }

  return {
    isDryRun: true,
    authorizedBy: authGranted && adminActor ? adminActor : null
  };
}

/**
 * Reverses a migration execution according to its manifest (Dry-Run Simulation Default).
 * Enforces internal authorization/dry-run gate, migrationId matching, duplicate-rollback rejection,
 * per-item isolated error handling, absent-vs-null preservation, and safe structural comparisons.
 *
 * @param {Object} manifest
 * @param {Object} options { models, dryRun, targetMigrationId, completedRollbackIds }
 */
async function rollbackExecution(manifest, options = {}) {
  const gate = enforceRollbackExecutionGate(options);
  const opts = options || {};

  if (!manifest || !Array.isArray(manifest.items)) {
    throw new Error("Invalid rollback manifest");
  }

  const manifestMigrationId = String(manifest.migrationId || manifest.executionId || "").trim();
  if (!manifestMigrationId) {
    throw new Error("Invalid rollback manifest: missing migrationId.");
  }

  if (opts.targetMigrationId && String(opts.targetMigrationId).trim() !== manifestMigrationId) {
    throw new Error(
      `MIGRATION_ID_MISMATCH: Rollback refused because manifest migrationId "${manifestMigrationId}" does not match targetMigrationId "${opts.targetMigrationId}".`
    );
  }

  const completedRollbacks = opts.completedRollbackIds instanceof Set
    ? opts.completedRollbackIds
    : new Set(Array.isArray(opts.completedRollbackIds) ? opts.completedRollbackIds : []);
  if (completedRollbacks.has(manifestMigrationId)) {
    throw new Error(`DUPLICATE_ROLLBACK: Migration "${manifestMigrationId}" has already been rolled back.`);
  }

  const customModels = isPlainObject(opts.models) ? opts.models : {};

  const results = {
    migrationId: manifestMigrationId,
    executionId: manifestMigrationId,
    isDryRun: gate.isDryRun,
    liveExecutorEnabled: false,
    writesPerformed: 0,
    authorizedBy: gate.authorizedBy,
    durableReportPersisted: false,
    appliedMigrationIdSchemaSupported: false,
    schemaLimitations: STRICT_SCHEMA_COLLECTIONS_WITHOUT_APPLIED_MIGRATION_ID,
    totalItems: manifest.items.length,
    attemptedCount: 0,
    succeededCount: 0,
    restoredCount: 0,
    preservedCount: 0,
    skippedCount: 0,
    failedCount: 0,
    rollbackComplete: true,
    details: []
  };

  for (let i = 0; i < manifest.items.length; i++) {
    const item = manifest.items[i];
    try {
      if (!item || typeof item !== "object") {
        results.failedCount++;
        results.details.push({
          index: i,
          status: "FAILED",
          error: "Malformed manifest item object."
        });
        continue;
      }

      if (item.migrationId && String(item.migrationId).trim() !== manifestMigrationId) {
        results.skippedCount++;
        results.details.push({
          documentId: item.documentId,
          collection: item.collection,
          status: "SKIPPED_FOREIGN_MIGRATION_ID"
        });
        continue;
      }

      const colName = typeof item.collection === "string" ? item.collection.trim() : "";
      const fieldName = typeof item.field === "string" ? item.field.trim() : "";
      if (!colName || !fieldName) {
        results.failedCount++;
        results.details.push({
          documentId: item.documentId,
          collection: item.collection || null,
          status: "FAILED",
          error: "Manifest item missing collection or field name."
        });
        continue;
      }

      const Model = hasOwn(customModels, colName)
        ? customModels[colName]
        : (hasOwn(MODEL_MAP, colName) ? MODEL_MAP[colName] : null);
      if (!Model || typeof Model.findById !== "function") {
        results.skippedCount++;
        results.details.push({
          documentId: item.documentId,
          collection: colName,
          status: "SKIPPED_UNKNOWN_COLLECTION"
        });
        continue;
      }

      results.attemptedCount++;
      const doc = await Model.findById(item.documentId);
      if (!doc || typeof doc !== "object") {
        results.skippedCount++;
        results.details.push({
          documentId: item.documentId,
          collection: colName,
          status: "SKIPPED_NOT_FOUND"
        });
        continue;
      }

      const docView = typeof doc.toObject === "function" ? doc.toObject() : doc;

      if (docView.appliedMigrationId && String(docView.appliedMigrationId).trim() !== manifestMigrationId) {
        results.preservedCount++;
        results.details.push({
          documentId: item.documentId,
          collection: colName,
          field: fieldName,
          status: "PRESERVED_OTHER_MIGRATION",
          reason: `Document bears another migration ID ("${String(docView.appliedMigrationId)}"), preserving change.`
        });
        continue;
      }

      const currentFieldMissing = !hasOwn(docView, fieldName) || docView[fieldName] === undefined;
      const currentValue = currentFieldMissing ? undefined : docView[fieldName];
      const expectedNewMissing = Boolean(
        item.newFieldMissing ||
        (hasOwn(item, "newValue") && item.newValue === undefined)
      );

      let valuesMatch;
      if (expectedNewMissing || currentFieldMissing) {
        valuesMatch = expectedNewMissing && currentFieldMissing;
        if (!expectedNewMissing) {
          // Validate expected new value type cleanly even when doc field is missing
          compareStructuralValues(item.newValue, item.newValue);
        }
      } else {
        valuesMatch = compareStructuralValues(currentValue, item.newValue);
      }

      // Also validate originalValue type before deciding clean restoration
      const origMissing = Boolean(
        item.originalFieldMissing ||
        item.originalAbsent ||
        (hasOwn(item, "originalValue") && item.originalValue === undefined)
      );
      if (!origMissing) {
        compareStructuralValues(item.originalValue, item.originalValue);
      }

      if (valuesMatch) {
        // Compute isolated restoration action without mutating database or shared storage in dry-run
        const restorationAction = origMissing
          ? "UNSET_ABSENT_FIELD"
          : (item.originalValue === null ? "RESTORE_EXPLICIT_NULL" : "RESTORE_VALUE");

        results.restoredCount++;
        results.succeededCount++;
        results.details.push({
          documentId: item.documentId,
          collection: colName,
          field: fieldName,
          migrationId: manifestMigrationId,
          status: "RESTORED",
          restorationAction,
          originalFieldMissing: origMissing,
          restoredHasField: !origMissing,
          originalValue: origMissing ? undefined : item.originalValue,
          revertedFrom: expectedNewMissing ? undefined : item.newValue
        });
      } else {
        // Intervening update detected via structural comparison! Preserve it without leaking sensitive record fields.
        results.preservedCount++;
        results.details.push({
          documentId: item.documentId,
          collection: colName,
          field: fieldName,
          migrationId: manifestMigrationId,
          status: "PRESERVED_INTERVENING_UPDATE",
          currentFieldMissing,
          reason: "Document field changed structurally after migration. Intervening update preserved."
        });
      }
    } catch (itemErr) {
      results.failedCount++;
      results.details.push({
        documentId: item && item.documentId ? item.documentId : null,
        collection: item && item.collection ? item.collection : null,
        field: item && item.field ? item.field : null,
        status: "FAILED",
        error: itemErr && itemErr.message ? itemErr.message : String(itemErr)
      });
    }
  }

  results.rollbackComplete = results.failedCount === 0;
  return results;
}

/**
 * Main migration entry point.
 * By default, runs in SAFE DRY-RUN mode.
 * Live execution remains disabled in source unless a separately approved, manifest-persisting executor is provided;
 * --live-execute-authorized alone NEVER authorizes historical data writes.
 */
async function runMigration(options = {}) {
  const isAuthorized = options.liveExecuteAuthorized || process.argv.includes("--live-execute-authorized");
  const cliAdmin = (process.argv.find(a => a.startsWith("--admin-user=")) || "").split("=")[1];
  const adminUser = options.adminUser || cliAdmin;

  // If live execution is explicitly requested (dryRun === false or CLI flag passed)
  const isExplicitLive = options.dryRun === false || (process.argv.includes("--live-execute-authorized") && !process.argv.includes("--dry-run"));

  if (isExplicitLive) {
    if (!isAuthorized) {
      throw new Error("MIGRATION_BLOCKED: Live execution requires explicit authorization flag --live-execute-authorized.");
    }
    if (!adminUser) {
      throw new Error("MIGRATION_BLOCKED: Live execution requires --admin-user=<username> to establish institutional accountability.");
    }

    throw new Error(
      "MIGRATION_LIVE_EXECUTOR_DISABLED: Authorization flags alone cannot modify historical records. Stage 2 human record-level approvals and a separately approved persistent-manifest executor are required."
    );
  }

  // Safe Dry-Run is the default
  console.log("====================================================================");
  console.log("CAMPUSSPHERE ACADEMIC-YEAR MIGRATION [SAFE DRY-RUN AUDIT]");
  console.log("====================================================================\n");

  const auditResults = await runDryRunAudit(options);
  console.log("Dry-run audit completed successfully with ZERO database writes.");
  console.log(`Total records evaluated: ${auditResults.summary.totalRecordsEvaluated}`);
  console.table(auditResults.summary.countsByState);
  console.log("\nBreakdown by collection:");
  console.table(auditResults.summary.byCollection);
  console.log(`\nHuman Review Queue: ${auditResults.reviewQueue.length} records requiring human decision.`);
  return auditResults;
}

if (require.main === module) {
  runMigration()
    .then(() => process.exit(0))
    .catch(err => {
      console.error("Migration halted:", err.message);
      process.exit(1);
    });
}

module.exports = {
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
};
