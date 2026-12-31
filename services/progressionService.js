// services/progressionService.js
// Round 4C Backend Foundation:
// Student Semester Advancement Requests, Semester-wise Head Admin Bulk Approval,
// Automatic Post-Semester-6 Graduation, Transaction-Safe Idempotent Batch Execution,
// Division-Transfer Prohibition, and Head Admin Graduation Correction.

const crypto = require("crypto");
const mongoose = require("mongoose");
const User = require("../models/User");
const AcademicYear = require("../models/AcademicYear");
const PushSubscription = require("../models/PushSubscription");
const StudentAdvancementRequest = require("../models/StudentAdvancementRequest");
const ProgressionBatch = require("../models/ProgressionBatch");
const StudentLifecycleLedger = require("../models/StudentLifecycleLedger");
const academicYearService = require("./academicYearService");
const placementService = require("./placementService");
const { stripHtmlTags, areAcademicYearsEqual, getAcademicYearQueryVariants } = require("../public/js/utils");

const MAX_BATCH_STORED_ITEMS = 1000;

const SEMESTER_TRANSITION_MAP = Object.freeze({
  "1st Semester": Object.freeze({
    currentCourseYear: "1st Year",
    targetCourseYear: "1st Year",
    targetSemester: "2nd Semester",
    isYearPromotion: false,
    graduates: false
  }),
  "2nd Semester": Object.freeze({
    currentCourseYear: "1st Year",
    targetCourseYear: "2nd Year",
    targetSemester: "3rd Semester",
    isYearPromotion: true,
    graduates: false
  }),
  "3rd Semester": Object.freeze({
    currentCourseYear: "2nd Year",
    targetCourseYear: "2nd Year",
    targetSemester: "4th Semester",
    isYearPromotion: false,
    graduates: false
  }),
  "4th Semester": Object.freeze({
    currentCourseYear: "2nd Year",
    targetCourseYear: "3rd Year",
    targetSemester: "5th Semester",
    isYearPromotion: true,
    graduates: false
  }),
  "5th Semester": Object.freeze({
    currentCourseYear: "3rd Year",
    targetCourseYear: "3rd Year",
    targetSemester: "6th Semester",
    isYearPromotion: false,
    graduates: false
  }),
  "6th Semester": Object.freeze({
    currentCourseYear: "3rd Year",
    targetCourseYear: "3rd Year",
    targetSemester: "Graduated",
    isYearPromotion: false,
    graduates: true
  })
});

function createServiceError(status, code, message, extra = null) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  if ((status >= 400 && status < 500) || (status === 503 && code === "TRANSACTIONS_REQUIRED")) {
    err.isOperational = true;
  }
  if (extra && typeof extra === "object") {
    Object.assign(err, extra);
  }
  return err;
}

function containsDangerousHtmlLocal(str) {
  if (!str || typeof str !== "string") return false;
  return /<\s*script\b|<\/\s*script\s*>|<\s*iframe\b|<\/\s*iframe\s*>|javascript:|onerror\s*=|onload\s*=|<[^>]+>/i.test(str);
}

function escapeRegex(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isSemesterConfiguredOperational(yearDoc, semesterName) {
  if (!yearDoc || !Array.isArray(yearDoc.semesterConfiguration)) return false;
  const target = String(semesterName || "").trim().toLowerCase();
  const entry = yearDoc.semesterConfiguration.find(
    item => item && String(item.semester || "").trim().toLowerCase() === target
  );
  return Boolean(entry && entry.isOperational === true && String(entry.status || "").trim().toLowerCase() === "active");
}

/**
 * Resolve next semester & target operational academic year strictly from existing AcademicYear config.
 * Never infers, fabricates, or hardcodes academic years; fails closed when missing or ambiguous.
 */
async function resolveSemesterTransitionForPlacement(officialPlacement, options = {}) {
  const session = options.session || null;
  const explicitTargetAcademicYear = options.explicitTargetAcademicYear
    ? stripHtmlTags(String(options.explicitTargetAcademicYear).trim())
    : "";

  const clean = placementService.normalizePlacementTuple(officialPlacement);
  const bcaCheck = User.validateBcaPlacement(clean.courseYear, clean.semester);
  if (!bcaCheck.valid) {
    return {
      valid: false,
      status: 400,
      code: "INVALID_STUDENT_PLACEMENT",
      message: bcaCheck.message
    };
  }

  const transition = SEMESTER_TRANSITION_MAP[bcaCheck.semester];
  if (!transition || transition.currentCourseYear !== bcaCheck.courseYear) {
    return {
      valid: false,
      status: 400,
      code: "INVALID_SEMESTER_TRANSITION",
      message: `No configured semester advancement rule matches '${bcaCheck.courseYear}' / '${bcaCheck.semester}'.`
    };
  }

  const divisionCheck = await placementService.validateDivisionForCourseYear(
    clean.division,
    transition.targetCourseYear,
    session
  );
  if (!divisionCheck.valid) {
    return divisionCheck;
  }

  if (!clean.academicYear) {
    return {
      valid: false,
      status: 400,
      code: "ACADEMIC_YEAR_REQUIRED",
      message: "Student official placement does not reference an operational academic year."
    };
  }

  const sourceVariants = getAcademicYearQueryVariants(clean.academicYear);
  const sourceYearQuery = AcademicYear.findOne(
    sourceVariants.length > 0 ? { yearCode: { $in: sourceVariants } } : { yearCode: clean.academicYear }
  ).lean();
  if (session) sourceYearQuery.session(session);
  const sourceYearDoc = await sourceYearQuery.exec();
  if (!sourceYearDoc || sourceYearDoc.status === "archived") {
    return {
      valid: false,
      status: 400,
      code: "INVALID_SOURCE_ACADEMIC_YEAR",
      message: `Current official academic year '${clean.academicYear}' does not exist or is archived.`
    };
  }

  const activeQuery = AcademicYear.find({ status: "active" }).lean();
  if (session) activeQuery.session(session);
  const activeYears = await activeQuery.exec();

  if (activeYears.length > 1) {
    return {
      valid: false,
      status: 409,
      code: "INVALID_ACADEMIC_YEAR_CONFIGURATION",
      message: "Academic year integrity error: Multiple academic years are marked active."
    };
  }
  if (activeYears.length === 0) {
    return {
      valid: false,
      status: 400,
      code: "ACTIVE_ACADEMIC_YEAR_REQUIRED",
      message: "No active institutional AcademicYear is configured."
    };
  }

  const targetYearDoc = activeYears[0];

  if (explicitTargetAcademicYear) {
    const expVariants = getAcademicYearQueryVariants(explicitTargetAcademicYear);
    const expQuery = AcademicYear.findOne(
      expVariants.length > 0 ? { yearCode: { $in: expVariants } } : { yearCode: explicitTargetAcademicYear }
    ).lean();
    if (session) expQuery.session(session);
    const expDoc = await expQuery.exec();
    if (!expDoc) {
      return {
        valid: false,
        status: 400,
        code: "INVALID_TARGET_ACADEMIC_YEAR",
        message: `Specified target academic year '${explicitTargetAcademicYear}' does not exist.`
      };
    }
    if (expDoc.status !== "active" || !areAcademicYearsEqual(expDoc.yearCode, targetYearDoc.yearCode)) {
      return {
        valid: false,
        status: 409,
        code: "TARGET_ACADEMIC_YEAR_NOT_ACTIVE",
        message: `Specified target academic year '${explicitTargetAcademicYear}' is '${expDoc.status}', not the single active operational AcademicYear ('${targetYearDoc.yearCode}').`
      };
    }
  }

  const sourceStartMs = new Date(sourceYearDoc.startDate).getTime();
  const targetStartMs = new Date(targetYearDoc.startDate).getTime();
  if (Number.isNaN(sourceStartMs) || Number.isNaN(targetStartMs)) {
    return {
      valid: false,
      status: 409,
      code: "INVALID_ACADEMIC_YEAR_CONFIGURATION",
      message: "Academic year start dates are missing or invalid for chronology verification."
    };
  }

  if (transition.isYearPromotion) {
    if (areAcademicYearsEqual(targetYearDoc.yearCode, sourceYearDoc.yearCode) || targetStartMs <= sourceStartMs) {
      return {
        valid: false,
        status: 409,
        code: "SUCCESSOR_ACADEMIC_YEAR_REQUIRED",
        message: `Transition from '${bcaCheck.semester}' to '${transition.targetSemester}' promotes into '${transition.targetCourseYear}' and requires activating a subsequent operational AcademicYear later than '${sourceYearDoc.yearCode}'.`
      };
    }
  } else if (targetStartMs < sourceStartMs) {
    return {
      valid: false,
      status: 409,
      code: "INVALID_TARGET_ACADEMIC_YEAR",
      message: `Active academic year '${targetYearDoc.yearCode}' precedes student official academic year '${sourceYearDoc.yearCode}'.`
    };
  }

  const requiredOperationalSemester = transition.graduates
    ? bcaCheck.semester
    : transition.targetSemester;
  if (!isSemesterConfiguredOperational(targetYearDoc, requiredOperationalSemester)) {
    return {
      valid: false,
      status: 409,
      code: "TARGET_SEMESTER_NOT_OPERATIONAL",
      message: `Semester '${requiredOperationalSemester}' is not configured as operational and active in AcademicYear '${targetYearDoc.yearCode}'.`
    };
  }

  return {
    valid: true,
    currentCourseYear: bcaCheck.courseYear,
    currentSemester: bcaCheck.semester,
    currentDivision: divisionCheck.division,
    currentAcademicYear: sourceYearDoc.yearCode,
    targetCourseYear: transition.targetCourseYear,
    targetSemester: transition.targetSemester,
    targetAcademicYear: targetYearDoc.yearCode,
    isYearPromotion: transition.isYearPromotion,
    graduates: transition.graduates
  };
}

/**
 * Student self-service: submit an advancement request anchored strictly to verified official placement.
 */
async function submitAdvancementRequest({ studentUser, body = {} }) {
  if (!studentUser || String(studentUser.role || "").toLowerCase() !== "student") {
    throw createServiceError(403, "FORBIDDEN_STUDENT_ONLY", "Only active student accounts can submit advancement requests.");
  }

  const payload = body && typeof body === "object" ? body : {};
  const forbiddenMutationKeys = [
    "status",
    "officialPlacement",
    "placementState",
    "batchId",
    "processedBy",
    "processedAt",
    "cancelledBy",
    "cancelledAt",
    "approvedBy",
    "academicYear",
    "targetAcademicYear",
    "admissionYear",
    "studentId",
    "studentUsername"
  ];
  for (const key of forbiddenMutationKeys) {
    if (payload[key] !== undefined) {
      throw createServiceError(
        403,
        "FORBIDDEN_ADVANCEMENT_FIELD",
        `Field '${key}' cannot be supplied directly in a student advancement request.`
      );
    }
  }

  if (payload.newDivision !== undefined || payload.targetDivision !== undefined || payload.requestedDivision !== undefined) {
    throw createServiceError(
      403,
      "DIVISION_TRANSFER_PROHIBITED",
      "Division transfers are strictly prohibited for current and upcoming semesters."
    );
  }

  const dbUser = await User.findOne({ id: studentUser.id, role: "student" }).exec();
  if (!dbUser) {
    throw createServiceError(404, "USER_NOT_FOUND", "Student account not found.");
  }

  const effectiveStatus = User.getEffectiveAccountStatus(dbUser);
  if (effectiveStatus !== "active") {
    throw createServiceError(
      403,
      "ACCOUNT_NOT_ACTIVE",
      `Advancement requests are only available for active student accounts (current status: '${effectiveStatus}').`
    );
  }

  const comparison = placementService.compareStudentPlacement(dbUser);
  if (!comparison.hasVerifiedOfficial) {
    throw createServiceError(
      409,
      "OFFICIAL_PLACEMENT_UNVERIFIED",
      "Advancement requests require verified official student placement."
    );
  }
  if (comparison.placementState !== "aligned" || !comparison.aligned) {
    throw createServiceError(
      409,
      "PLACEMENT_PENDING_REVIEW",
      "Advancement request blocked: Official and editable placement must be aligned before requesting semester advancement."
    );
  }

  const official = comparison.officialPlacement;
  if (payload.division !== undefined) {
    const cleanDiv = stripHtmlTags(String(payload.division || "").trim());
    if (cleanDiv && cleanDiv.toLowerCase() !== official.division.toLowerCase()) {
      throw createServiceError(
        403,
        "DIVISION_TRANSFER_PROHIBITED",
        "Division transfers are strictly prohibited during semester advancement."
      );
    }
  }

  const transition = await resolveSemesterTransitionForPlacement(official);
  if (!transition.valid) {
    throw createServiceError(transition.status, transition.code, transition.message);
  }

  const requestedSemInput = payload.requestedNextSemester !== undefined
    ? payload.requestedNextSemester
    : payload.targetSemester;
  if (requestedSemInput !== undefined && requestedSemInput !== null && String(requestedSemInput).trim() !== "") {
    if (typeof requestedSemInput !== "string" || containsDangerousHtmlLocal(requestedSemInput)) {
      throw createServiceError(400, "INVALID_SEMESTER_TRANSITION", "Invalid requestedNextSemester value.");
    }
    const cleanReqSem = stripHtmlTags(requestedSemInput).trim();
    if (cleanReqSem.toLowerCase() !== transition.targetSemester.toLowerCase()) {
      throw createServiceError(
        400,
        "INVALID_SEMESTER_TRANSITION",
        `Student in '${transition.currentSemester}' may only request '${transition.targetSemester}', not '${cleanReqSem}'.`
      );
    }
  }

  if (payload.requestedCourseYear !== undefined && payload.requestedCourseYear !== null && String(payload.requestedCourseYear).trim() !== "") {
    const cleanReqCourseYear = stripHtmlTags(String(payload.requestedCourseYear)).trim();
    if (cleanReqCourseYear.toLowerCase() !== transition.targetCourseYear.toLowerCase()) {
      throw createServiceError(
        400,
        "INVALID_SEMESTER_TRANSITION",
        `Expected target course year '${transition.targetCourseYear}', not '${cleanReqCourseYear}'.`
      );
    }
  }

  const existingPending = await StudentAdvancementRequest.findOne({
    studentId: dbUser.id,
    status: "pending"
  }).lean().exec();
  if (existingPending) {
    throw createServiceError(
      409,
      "DUPLICATE_PENDING_ADVANCEMENT_REQUEST",
      "An unresolved pending advancement request already exists for this student account."
    );
  }

  try {
    const created = await StudentAdvancementRequest.create({
      studentId: dbUser.id,
      studentUsername: dbUser.username.toLowerCase(),
      currentCourseYear: official.courseYear,
      currentSemester: official.semester,
      currentDivision: official.division,
      currentAcademicYear: official.academicYear,
      requestedCourseYear: transition.targetCourseYear,
      requestedNextSemester: transition.targetSemester,
      targetAcademicYear: transition.targetAcademicYear,
      isGraduationRequest: transition.graduates,
      officialPlacementSource: official.source,
      status: "pending"
    });
    return {
      request: created.toSafeJSON("student"),
      transition
    };
  } catch (err) {
    if (err && err.code === 11000) {
      throw createServiceError(
        409,
        "DUPLICATE_PENDING_ADVANCEMENT_REQUEST",
        "An unresolved pending advancement request already exists for this student account."
      );
    }
    throw err;
  }
}

async function getStudentAdvancementRequests(studentUser) {
  if (!studentUser || String(studentUser.role || "").toLowerCase() !== "student") {
    throw createServiceError(403, "FORBIDDEN_STUDENT_ONLY", "Student authentication required.");
  }
  const docs = await StudentAdvancementRequest.find({ studentId: studentUser.id })
    .sort({ createdAt: -1, _id: -1 })
    .limit(50)
    .exec();
  return docs.map(d => d.toSafeJSON("student"));
}

async function getAdvancementRequestById(requestId, viewerUser) {
  const cleanId = stripHtmlTags(String(requestId || "").trim());
  if (!cleanId) {
    throw createServiceError(400, "INVALID_REQUEST_ID", "Valid requestId is required.");
  }
  const doc = await StudentAdvancementRequest.findOne({ requestId: cleanId }).exec();
  if (!doc) {
    throw createServiceError(404, "ADVANCEMENT_REQUEST_NOT_FOUND", "Advancement request not found.");
  }
  const role = String(viewerUser?.role || "").toLowerCase();
  if (role === "admin") {
    return doc.toSafeJSON("admin");
  }
  if (role === "student" && doc.studentId === viewerUser.id) {
    return doc.toSafeJSON("student");
  }
  throw createServiceError(403, "FORBIDDEN", "Access forbidden: You may only view your own advancement requests.");
}

async function cancelStudentAdvancementRequest(requestId, studentUser) {
  if (!studentUser || String(studentUser.role || "").toLowerCase() !== "student") {
    throw createServiceError(403, "FORBIDDEN_STUDENT_ONLY", "Student authentication required.");
  }
  const cleanId = stripHtmlTags(String(requestId || "").trim());
  if (!cleanId) {
    throw createServiceError(400, "INVALID_REQUEST_ID", "Valid requestId is required.");
  }

  const existing = await StudentAdvancementRequest.findOne({ requestId: cleanId }).exec();
  if (!existing) {
    throw createServiceError(404, "ADVANCEMENT_REQUEST_NOT_FOUND", "Advancement request not found.");
  }
  if (existing.studentId !== studentUser.id) {
    throw createServiceError(403, "FORBIDDEN", "Access forbidden: You cannot cancel another student's request.");
  }
  if (existing.status !== "pending") {
    throw createServiceError(409, "REQUEST_NOT_PENDING", `Cannot cancel request with status '${existing.status}'.`);
  }

  const updated = await StudentAdvancementRequest.findOneAndUpdate(
    { _id: existing._id, studentId: studentUser.id, status: "pending" },
    {
      $set: {
        status: "cancelled",
        cancelledAt: new Date(),
        cancelledBy: studentUser.username
      }
    },
    { returnDocument: "after" }
  ).exec();

  if (!updated) {
    throw createServiceError(409, "CONCURRENT_REQUEST_CONFLICT", "Advancement request state changed concurrently.");
  }
  return updated.toSafeJSON("student");
}

/**
 * Re-evaluate a single pending request against freshly loaded User + AcademicYear rules.
 * Used identically by read-only Batch Preview and transactional Batch Execute.
 */
async function evaluateRequestForBatch(reqDoc, userDoc, explicitTargetAcademicYear = "", session = null) {
  if (!reqDoc || reqDoc.status !== "pending") {
    return {
      eligible: false,
      category: "invalid_request",
      code: "REQUEST_NOT_PENDING",
      reason: `Request status is '${reqDoc?.status || "unknown"}', not pending.`
    };
  }

  if (!userDoc || userDoc.role !== "student") {
    return {
      eligible: false,
      category: "excluded_lifecycle",
      code: "USER_NOT_FOUND",
      reason: "Referenced student account no longer exists."
    };
  }

  const effectiveStatus = User.getEffectiveAccountStatus(userDoc);
  if (effectiveStatus !== "active") {
    return {
      eligible: false,
      category: "excluded_lifecycle",
      code: "ACCOUNT_NOT_ACTIVE",
      reason: `Student account status is '${effectiveStatus}', not active.`
    };
  }

  const comparison = placementService.compareStudentPlacement(userDoc);
  if (!comparison.hasVerifiedOfficial) {
    return {
      eligible: false,
      category: "excluded_placement",
      code: "OFFICIAL_PLACEMENT_UNVERIFIED",
      reason: "Student lacks verified official institutional placement."
    };
  }

  if (comparison.placementState !== "aligned" || !comparison.aligned) {
    return {
      eligible: false,
      category: "placement_conflict",
      code: "PLACEMENT_CONFLICT",
      reason: "Student editable placement diverges from verified official placement and requires reconciliation first."
    };
  }

  const official = comparison.officialPlacement;
  if (
    official.courseYear !== reqDoc.currentCourseYear ||
    official.semester !== reqDoc.currentSemester ||
    official.division !== reqDoc.currentDivision ||
    !areAcademicYearsEqual(official.academicYear, reqDoc.currentAcademicYear)
  ) {
    return {
      eligible: false,
      category: "invalid_request",
      code: "REQUEST_PLACEMENT_MISMATCH",
      reason: "Request snapshot no longer matches student's current verified official placement."
    };
  }

  const transition = await resolveSemesterTransitionForPlacement(official, {
    session,
    explicitTargetAcademicYear
  });
  if (!transition.valid) {
    return {
      eligible: false,
      category: "invalid_request",
      code: transition.code,
      reason: transition.message
    };
  }

  if (
    reqDoc.requestedNextSemester !== transition.targetSemester ||
    reqDoc.requestedCourseYear !== transition.targetCourseYear
  ) {
    return {
      eligible: false,
      category: "invalid_request",
      code: "INVALID_REQUESTED_TRANSITION",
      reason: `Request target '${reqDoc.requestedCourseYear}' / '${reqDoc.requestedNextSemester}' does not match configured transition '${transition.targetCourseYear}' / '${transition.targetSemester}'.`
    };
  }

  return {
    eligible: true,
    user: userDoc,
    expectedVersion: typeof userDoc.__v === "number" ? userDoc.__v : 0,
    prevOfficial: official,
    transition
  };
}

/**
 * Preview a single semester's pending advancement batch without mutating any DB state.
 */
async function previewSemesterAdvancementBatch({ sourceSemester, targetAcademicYear = "", headAdminUser }) {
  if (!placementService.isDesignatedHeadAdmin(headAdminUser)) {
    throw createServiceError(403, "HEAD_ADMIN_REQUIRED", "Only a designated Head Admin may preview advancement batches.");
  }

  const cleanSourceSem = stripHtmlTags(String(sourceSemester || "").trim());
  if (!User.VALID_BCA_SEMESTERS.includes(cleanSourceSem)) {
    throw createServiceError(400, "INVALID_SEMESTER", `Invalid sourceSemester '${cleanSourceSem}'.`);
  }

  const transitionMeta = SEMESTER_TRANSITION_MAP[cleanSourceSem];
  const pendingRequests = await StudentAdvancementRequest.find({
    status: "pending",
    currentSemester: cleanSourceSem
  })
    .sort({ createdAt: 1, _id: 1 })
    .lean()
    .exec();

  const studentIds = Array.from(new Set(pendingRequests.map(r => r.studentId).filter(Boolean)));
  const users = studentIds.length > 0
    ? await User.find({ id: { $in: studentIds }, role: "student" }).lean().exec()
    : [];
  const userById = new Map(users.map(u => [u.id, u]));

  const eligibleStudents = [];
  const excludedStudents = [];
  const invalidRequests = [];
  const placementConflicts = [];
  const resolvedTargetYears = new Set();

  for (const reqDoc of pendingRequests) {
    const userDoc = userById.get(reqDoc.studentId) || null;
    const evalRes = await evaluateRequestForBatch(reqDoc, userDoc, targetAcademicYear, null);
    if (evalRes.eligible) {
      resolvedTargetYears.add(evalRes.transition.targetAcademicYear);
      eligibleStudents.push({
        requestId: reqDoc.requestId,
        studentId: reqDoc.studentId,
        studentUsername: evalRes.user.username,
        name: evalRes.user.name,
        admissionYear: evalRes.user.admissionYear || "",
        currentCourseYear: evalRes.prevOfficial.courseYear,
        currentSemester: evalRes.prevOfficial.semester,
        division: evalRes.prevOfficial.division,
        currentAcademicYear: evalRes.prevOfficial.academicYear,
        targetCourseYear: evalRes.transition.targetCourseYear,
        targetSemester: evalRes.transition.targetSemester,
        targetAcademicYear: evalRes.transition.targetAcademicYear,
        willGraduate: evalRes.transition.graduates
      });
    } else {
      const item = {
        requestId: reqDoc.requestId,
        studentId: reqDoc.studentId,
        studentUsername: reqDoc.studentUsername,
        exclusionType: "automatic",
        category: evalRes.category,
        code: evalRes.code,
        reason: evalRes.reason
      };
      excludedStudents.push(item);
      if (evalRes.category === "placement_conflict") {
        placementConflicts.push(item);
      } else if (evalRes.category === "invalid_request") {
        invalidRequests.push(item);
      }
    }
  }

  let resolvedTargetAcademicYear = resolvedTargetYears.size === 1
    ? Array.from(resolvedTargetYears)[0]
    : (resolvedTargetYears.size > 1 ? "MIXED" : "");
  let transitionReady = eligibleStudents.length > 0;
  let transitionError = null;

  if (!resolvedTargetAcademicYear) {
    const sampleCheck = await resolveSemesterTransitionForPlacement(
      {
        courseYear: transitionMeta.currentCourseYear,
        semester: cleanSourceSem,
        division: "Div A",
        academicYear: explicitOrActiveFallbackYear(pendingRequests, targetAcademicYear) || ""
      },
      { explicitTargetAcademicYear: targetAcademicYear }
    ).catch(() => null);
    if (sampleCheck && !sampleCheck.valid && !["ACADEMIC_YEAR_REQUIRED"].includes(sampleCheck.code)) {
      transitionError = { code: sampleCheck.code, message: sampleCheck.message };
    }
  }

  // Fallback check against active year when no pending requests or all failed on academic-year rule
  const activeYearDoc = await academicYearService.getActiveAcademicYear().catch(err => ({ _err: err }));
  if (activeYearDoc && Object.prototype.hasOwnProperty.call(activeYearDoc, "_err")) {
    const rawErr = activeYearDoc._err;
    const safeErr = rawErr !== null && typeof rawErr === "object" ? rawErr : null;
    transitionReady = false;
    if (safeErr && safeErr.code === "MULTIPLE_ACTIVE_YEARS") {
      transitionError = {
        code: "MULTIPLE_ACTIVE_YEARS",
        message: "Data integrity error: Multiple academic years are marked active. Please contact administrator."
      };
    } else {
      console.error("Preview batch active academic year lookup error:", rawErr);
      transitionError = {
        code: "ACTIVE_ACADEMIC_YEAR_UNAVAILABLE",
        message: "Unable to verify active academic year configuration. Please try again later."
      };
    }
  } else if (!activeYearDoc) {
    transitionReady = false;
    transitionError = {
      code: "ACTIVE_ACADEMIC_YEAR_REQUIRED",
      message: "No active institutional AcademicYear is configured."
    };
  } else if (!resolvedTargetAcademicYear && pendingRequests.length === 0) {
    const reqOpSem = transitionMeta.graduates ? cleanSourceSem : transitionMeta.targetSemester;
    if (isSemesterConfiguredOperational(activeYearDoc, reqOpSem) && !transitionMeta.isYearPromotion) {
      resolvedTargetAcademicYear = activeYearDoc.yearCode;
    }
  }

  if (eligibleStudents.length === 0 && excludedStudents.length > 0 && !transitionError) {
    transitionError = {
      code: excludedStudents[0].code,
      message: excludedStudents[0].reason
    };
  }

  return {
    currentSemester: cleanSourceSem,
    targetSemester: transitionMeta.targetSemester,
    targetCourseYear: transitionMeta.targetCourseYear,
    targetAcademicYear: resolvedTargetAcademicYear,
    isGraduationBatch: transitionMeta.graduates,
    pendingCount: pendingRequests.length,
    eligibleCount: eligibleStudents.length,
    excludedCount: excludedStudents.length,
    transitionReady,
    transitionError,
    eligibleStudents,
    invalidRequests,
    placementConflicts,
    excludedStudents
  };
}

function explicitOrActiveFallbackYear(pendingRequests, explicit) {
  if (explicit) return explicit;
  if (Array.isArray(pendingRequests) && pendingRequests.length > 0) {
    return pendingRequests[0].currentAcademicYear || "";
  }
  return "";
}

/**
 * List pending advancement requests grouped across semesters for the Head Admin review queue.
 */
async function getPendingRequestsGroupedBySemester({ headAdminUser }) {
  if (!placementService.isDesignatedHeadAdmin(headAdminUser)) {
    throw createServiceError(403, "HEAD_ADMIN_REQUIRED", "Only a designated Head Admin may review pending advancement batches.");
  }

  const groups = [];
  for (const sem of User.VALID_BCA_SEMESTERS) {
    const preview = await previewSemesterAdvancementBatch({
      sourceSemester: sem,
      headAdminUser
    });
    if (preview.pendingCount > 0) {
      groups.push(preview);
    }
  }
  return groups;
}

function normalizeValidatedStudentIdList(rawList, listCode, itemCode, dupCode) {
  if (rawList === undefined) {
    return null;
  }
  if (!Array.isArray(rawList)) {
    throw createServiceError(400, listCode, "Exclusion and preview student identifiers must be provided as an array.");
  }
  if (rawList.length > 2000) {
    throw createServiceError(400, listCode, "Too many student identifiers supplied in batch request.");
  }
  const seen = new Set();
  const cleaned = [];
  for (const rawItem of rawList) {
    if (typeof rawItem !== "string") {
      throw createServiceError(400, itemCode, "Invalid student identifier type: expected non-empty string.");
    }
    const id = rawItem.trim();
    if (!id || id.length > 80 || containsDangerousHtmlLocal(id) || !/^[A-Za-z0-9_.:-]{1,80}$/.test(id)) {
      throw createServiceError(400, itemCode, `Malformed student identifier '${stripHtmlTags(id).slice(0, 40)}'.`);
    }
    if (seen.has(id)) {
      throw createServiceError(400, dupCode, `Duplicate student identifier '${id}' is not allowed.`);
    }
    seen.add(id);
    cleaned.push(id);
  }
  return cleaned;
}

function sortedIdArraysMatch(a = [], b = []) {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((val, idx) => val === sb[idx]);
}

function assertBatchReplayCompatible(existingBatch, cleanSourceSem, cleanOperationId, normalizedExcludedIds) {
  if (existingBatch.sourceSemester !== cleanSourceSem) {
    throw createServiceError(
      409,
      "OPERATION_ID_MISMATCH",
      `Operation ID '${cleanOperationId}' was already used for '${existingBatch.sourceSemester}', not '${cleanSourceSem}'.`
    );
  }
  if (
    normalizedExcludedIds !== null &&
    !sortedIdArraysMatch(existingBatch.manuallyExcludedStudentIds || [], normalizedExcludedIds)
  ) {
    throw createServiceError(
      409,
      "OPERATION_ID_MISMATCH",
      `Operation ID '${cleanOperationId}' cannot replay with a modified student exclusion list.`
    );
  }
  return {
    idempotentReplay: true,
    batch: existingBatch
  };
}

/**
 * Execute Head Admin semester-wise bulk advancement (and automatic graduation after Sem 6).
 * Enforces MongoDB replica-set ACID transactions, CAS guards, validated manual exclusions, and strict idempotency on operationId.
 */
async function executeSemesterAdvancementBatch({
  sourceSemester,
  targetAcademicYear = "",
  operationId = "",
  excludedStudentIds = undefined,
  expectedEligibleStudentIds = undefined,
  headAdminUser
}) {
  if (!placementService.isDesignatedHeadAdmin(headAdminUser)) {
    throw createServiceError(403, "HEAD_ADMIN_REQUIRED", "Only a designated Head Admin may execute semester advancement batches.");
  }

  const cleanSourceSem = stripHtmlTags(String(sourceSemester || "").trim());
  if (!User.VALID_BCA_SEMESTERS.includes(cleanSourceSem)) {
    throw createServiceError(400, "INVALID_SEMESTER", `Invalid sourceSemester '${cleanSourceSem}'.`);
  }

  const cleanTargetYear = stripHtmlTags(String(targetAcademicYear || "").trim());
  const cleanOperationId = stripHtmlTags(String(operationId || "").trim()) ||
    `op-${crypto.randomBytes(12).toString("hex")}`;
  if (cleanOperationId.length > 100) {
    throw createServiceError(400, "INVALID_OPERATION_ID", "operationId cannot exceed 100 characters.");
  }

  const normalizedExcludedIds = normalizeValidatedStudentIdList(
    excludedStudentIds,
    "INVALID_EXCLUSION_LIST",
    "INVALID_EXCLUSION_ID",
    "DUPLICATE_EXCLUSION_ID"
  );
  const normalizedExpectedEligibleIds = normalizeValidatedStudentIdList(
    expectedEligibleStudentIds,
    "INVALID_EXPECTED_ELIGIBLE_LIST",
    "INVALID_EXPECTED_ELIGIBLE_ID",
    "DUPLICATE_EXPECTED_ELIGIBLE_ID"
  );

  if (!academicYearService.isTransactionSupported()) {
    throw createServiceError(
      503,
      "TRANSACTIONS_REQUIRED",
      "Semester batch advancement requires a transaction-capable MongoDB deployment (replica set or sharded cluster).",
      { atomicTransactionsSupported: false }
    );
  }

  return academicYearService.runWithYearMutationGuard(async () => {
    const existingPreCheck = await ProgressionBatch.findOne({ operationId: cleanOperationId }).lean().exec();
    if (existingPreCheck) {
      return assertBatchReplayCompatible(existingPreCheck, cleanSourceSem, cleanOperationId, normalizedExcludedIds);
    }

    const session = await mongoose.startSession();
    let txOutcome = null;

    try {
      await session.withTransaction(async () => {
        txOutcome = null;

        const existingInTx = await ProgressionBatch.findOne({ operationId: cleanOperationId }).session(session).lean().exec();
        if (existingInTx) {
          txOutcome = assertBatchReplayCompatible(existingInTx, cleanSourceSem, cleanOperationId, normalizedExcludedIds);
          return;
        }

        const pendingRequests = await StudentAdvancementRequest.find({
          status: "pending",
          currentSemester: cleanSourceSem
        })
          .sort({ createdAt: 1, _id: 1 })
          .session(session)
          .exec();

        if (pendingRequests.length === 0) {
          throw createServiceError(
            409,
            "NO_PENDING_REQUESTS",
            `No pending advancement requests found for '${cleanSourceSem}'.`
          );
        }

        const transitionMeta = SEMESTER_TRANSITION_MAP[cleanSourceSem];
        const eligibleEntries = [];
        const autoExcludedItems = [];

        // Run queries sequentially inside session to prevent MongoDB ConflictingOperationInProgress
        for (const reqDoc of pendingRequests) {
          const userDoc = await User.findOne({ id: reqDoc.studentId, role: "student" })
            .session(session)
            .exec();
          const evalRes = await evaluateRequestForBatch(reqDoc, userDoc, cleanTargetYear, session);
          if (evalRes.eligible) {
            eligibleEntries.push({ reqDoc, ...evalRes });
          } else {
            autoExcludedItems.push({
              requestId: reqDoc.requestId,
              studentId: reqDoc.studentId,
              studentUsername: reqDoc.studentUsername,
              exclusionType: "automatic",
              code: evalRes.code,
              reason: evalRes.reason
            });
          }
        }

        const eligibleByStudentId = new Map(eligibleEntries.map(entry => [entry.user.id, entry]));
        const autoExcludedIdSet = new Set(autoExcludedItems.map(item => item.studentId));

        if (normalizedExpectedEligibleIds !== null) {
          const liveEligibleIds = eligibleEntries.map(entry => entry.user.id);
          if (!sortedIdArraysMatch(liveEligibleIds, normalizedExpectedEligibleIds)) {
            throw createServiceError(
              409,
              "STALE_BATCH_PREVIEW",
              "The eligible students in this semester batch changed after your preview was loaded. Please refresh the preview and confirm your selection again."
            );
          }
        }

        const manualExclusionIdList = normalizedExcludedIds || [];
        for (const exId of manualExclusionIdList) {
          if (autoExcludedIdSet.has(exId)) {
            throw createServiceError(
              409,
              "INVALID_BATCH_EXCLUSION_TARGET",
              `Student identifier '${exId}' is automatically ineligible in '${cleanSourceSem}' and cannot be manually selected or excluded.`
            );
          }
          if (!eligibleByStudentId.has(exId)) {
            throw createServiceError(
              409,
              "INVALID_BATCH_EXCLUSION_TARGET",
              `Exclusion student identifier '${exId}' does not belong to an eligible pending request in '${cleanSourceSem}'.`
            );
          }
        }

        if (eligibleEntries.length === 0) {
          throw createServiceError(
            409,
            "BATCH_NO_ELIGIBLE_REQUESTS",
            `All ${pendingRequests.length} pending request(s) in '${cleanSourceSem}' were excluded due to validation or placement conflicts.`,
            { excludedRequests: autoExcludedItems }
          );
        }

        const excludedIdSet = new Set(manualExclusionIdList);
        const selectedEntries = eligibleEntries.filter(entry => !excludedIdSet.has(entry.user.id));
        const manualExcludedEntries = eligibleEntries.filter(entry => excludedIdSet.has(entry.user.id));

        if (selectedEntries.length === 0) {
          throw createServiceError(
            409,
            "NO_STUDENTS_SELECTED_FOR_ADVANCEMENT",
            "All eligible students in this batch were excluded. At least one eligible student must remain selected to execute advancement."
          );
        }

        const manualExcludedItems = manualExcludedEntries.map(entry => ({
          requestId: entry.reqDoc.requestId,
          studentId: entry.user.id,
          studentUsername: entry.user.username.toLowerCase(),
          exclusionType: "manual",
          code: "MANUAL_HEAD_ADMIN_EXCLUSION",
          reason: "Manually excluded by Head Admin during batch review (request remains pending)."
        }));
        const excludedItems = [...autoExcludedItems, ...manualExcludedItems];

        const targetAcademicYearResolved = selectedEntries[0].transition.targetAcademicYear;
        const batchId = `progbatch-${crypto.randomBytes(12).toString("hex")}`;
        const now = new Date();
        const processedItems = [];
        let graduatedCount = 0;

        for (const entry of selectedEntries) {
          const { reqDoc, user: targetUser, expectedVersion, prevOfficial, transition } = entry;

          // 1. Atomic CAS claim on StudentAdvancementRequest (prevents double approval)
          const approvedReq = await StudentAdvancementRequest.findOneAndUpdate(
            { _id: reqDoc._id, status: "pending" },
            {
              $set: {
                status: "approved",
                processedAt: now,
                processedBy: headAdminUser.username,
                batchId,
                targetAcademicYear: transition.targetAcademicYear
              }
            },
            { returnDocument: "after", session }
          ).exec();

          if (!approvedReq) {
            throw createServiceError(
              409,
              "CONCURRENT_BATCH_CONFLICT",
              `Advancement request '${reqDoc.requestId}' was modified concurrently. Batch aborted with zero partial changes.`
            );
          }

          let updatedUser = null;
          let ledgerEvent = null;

          if (!transition.graduates) {
            // Semesters 1->2, 2->3, 3->4, 4->5, 5->6: advance placement while preserving admissionYear & division
            const nextOfficial = {
              courseYear: transition.targetCourseYear,
              semester: transition.targetSemester,
              division: prevOfficial.division,
              academicYear: transition.targetAcademicYear,
              updatedAt: now,
              updatedBy: headAdminUser.username,
              source: "admin_verified"
            };

            const casUserFilter = {
              _id: targetUser._id,
              role: "student",
              ...User.ACTIVE_STATUS_FILTER,
              placementState: "aligned",
              __v: expectedVersion
            };

            updatedUser = await User.findOneAndUpdate(
              casUserFilter,
              {
                $set: {
                  courseYear: nextOfficial.courseYear,
                  semester: nextOfficial.semester,
                  division: nextOfficial.division,
                  academicYear: nextOfficial.academicYear,
                  officialPlacement: nextOfficial,
                  placementState: "aligned"
                },
                $inc: { __v: 1 }
              },
              { returnDocument: "after", runValidators: true, session }
            ).exec();

            if (!updatedUser) {
              throw createServiceError(
                409,
                "CONCURRENT_STUDENT_MODIFICATION",
                `Student '${targetUser.username}' placement or status changed concurrently. Batch aborted with zero partial changes.`
              );
            }

            ledgerEvent = await placementService.recordLifecycleLedgerEvent(
              {
                studentId: updatedUser.id,
                studentUsername: updatedUser.username,
                eventType: "semester_advancement",
                previousPlacement: prevOfficial,
                newPlacement: nextOfficial,
                previousStatus: "active",
                newStatus: "active",
                actorUsername: headAdminUser.username,
                actorRole: "head_admin",
                eventAt: now,
                operationRef: batchId,
                reason: "",
                metadata: {
                  batchId,
                  operationId: cleanOperationId,
                  requestId: reqDoc.requestId,
                  isYearPromotion: transition.isYearPromotion
                }
              },
              { session }
            );

            processedItems.push({
              requestId: reqDoc.requestId,
              studentId: updatedUser.id,
              studentUsername: updatedUser.username.toLowerCase(),
              fromCourseYear: prevOfficial.courseYear,
              fromSemester: prevOfficial.semester,
              fromAcademicYear: prevOfficial.academicYear,
              toCourseYear: nextOfficial.courseYear,
              toSemester: nextOfficial.semester,
              toAcademicYear: nextOfficial.academicYear,
              division: nextOfficial.division,
              newStatus: "active",
              ledgerEventId: ledgerEvent?.eventId || ""
            });
          } else {
            // Approved Semester 6 batch automatically graduates valid students
            const gradReason = "Automatic graduation upon approved Semester 6 progression";
            const historyEntry = {
              fromStatus: "active",
              toStatus: "graduated",
              changedAt: now,
              changedBy: headAdminUser.username,
              reason: gradReason,
              exitAcademicYear: transition.targetAcademicYear
            };

            const casGradFilter = {
              _id: targetUser._id,
              role: "student",
              ...User.ACTIVE_STATUS_FILTER,
              placementState: "aligned",
              __v: expectedVersion
            };

            updatedUser = await User.findOneAndUpdate(
              casGradFilter,
              {
                $set: {
                  status: "graduated",
                  exitAcademicYear: transition.targetAcademicYear,
                  statusChangedAt: now,
                  statusChangedBy: headAdminUser.username,
                  statusReason: gradReason
                },
                $inc: { tokenVersion: 1, __v: 1 },
                $push: {
                  statusHistory: {
                    $each: [historyEntry],
                    $slice: -25
                  }
                }
              },
              { returnDocument: "after", runValidators: true, session }
            ).exec();

            if (!updatedUser) {
              throw createServiceError(
                409,
                "CONCURRENT_STUDENT_MODIFICATION",
                `Student '${targetUser.username}' state changed concurrently. Semester 6 graduation batch aborted cleanly.`
              );
            }

            const userRegex = new RegExp(`^${escapeRegex(targetUser.username)}$`, "i");
            await PushSubscription.deleteMany({
              role: "student",
              $or: [
                { username: userRegex },
                { userId: targetUser.id || String(targetUser._id) }
              ]
            }).session(session).exec();

            ledgerEvent = await placementService.recordLifecycleLedgerEvent(
              {
                studentId: updatedUser.id,
                studentUsername: updatedUser.username,
                eventType: "graduation",
                previousPlacement: prevOfficial,
                newPlacement: prevOfficial,
                previousStatus: "active",
                newStatus: "graduated",
                actorUsername: headAdminUser.username,
                actorRole: "head_admin",
                eventAt: now,
                operationRef: batchId,
                reason: gradReason,
                metadata: {
                  batchId,
                  operationId: cleanOperationId,
                  requestId: reqDoc.requestId,
                  exitAcademicYear: transition.targetAcademicYear
                }
              },
              { session }
            );

            graduatedCount += 1;
            processedItems.push({
              requestId: reqDoc.requestId,
              studentId: updatedUser.id,
              studentUsername: updatedUser.username.toLowerCase(),
              fromCourseYear: prevOfficial.courseYear,
              fromSemester: prevOfficial.semester,
              fromAcademicYear: prevOfficial.academicYear,
              toCourseYear: prevOfficial.courseYear,
              toSemester: "Graduated",
              toAcademicYear: transition.targetAcademicYear,
              division: prevOfficial.division,
              newStatus: "graduated",
              ledgerEventId: ledgerEvent?.eventId || ""
            });
          }
        }

        const resultsTruncated =
          processedItems.length > MAX_BATCH_STORED_ITEMS ||
          excludedItems.length > MAX_BATCH_STORED_ITEMS;

        const batchStatus = excludedItems.length > 0 ? "completed_with_exclusions" : "completed";
        const batchOutcome = transitionMeta.graduates
          ? `Processed ${processedItems.length} Semester 6 graduation(s) automatically${excludedItems.length > 0 ? `; excluded ${excludedItems.length} request(s) (${manualExcludedItems.length} manual, ${autoExcludedItems.length} automatic)` : ""}.`
          : `Advanced ${processedItems.length} student(s) from ${cleanSourceSem} to ${transitionMeta.targetSemester} (${targetAcademicYearResolved})${excludedItems.length > 0 ? `; excluded ${excludedItems.length} request(s) (${manualExcludedItems.length} manual, ${autoExcludedItems.length} automatic)` : ""}.`;

        const batchDoc = new ProgressionBatch({
          batchId,
          operationId: cleanOperationId,
          sourceSemester: cleanSourceSem,
          targetSemester: transitionMeta.targetSemester,
          targetCourseYear: transitionMeta.targetCourseYear,
          targetAcademicYear: targetAcademicYearResolved,
          isGraduationBatch: transitionMeta.graduates,
          initiatedBy: headAdminUser.username,
          initiatedByRole: "head_admin",
          executedAt: now,
          totalPendingCount: pendingRequests.length,
          selectedCount: selectedEntries.length,
          processedCount: processedItems.length,
          excludedCount: excludedItems.length,
          manualExcludedCount: manualExcludedItems.length,
          automaticExcludedCount: autoExcludedItems.length,
          graduatedCount,
          manuallyExcludedStudentIds: manualExclusionIdList.slice(0, MAX_BATCH_STORED_ITEMS),
          status: batchStatus,
          outcome: batchOutcome,
          processedRequests: processedItems.slice(0, MAX_BATCH_STORED_ITEMS),
          excludedRequests: excludedItems.slice(0, MAX_BATCH_STORED_ITEMS),
          resultsTruncated
        });

        await batchDoc.save({ session });
        txOutcome = {
          idempotentReplay: false,
          batch: batchDoc.toObject()
        };
      });
    } catch (err) {
      if (err && err.code === 11000 && err.keyPattern && err.keyPattern.operationId) {
        const racedBatch = await ProgressionBatch.findOne({ operationId: cleanOperationId }).lean().exec();
        if (racedBatch) {
          return assertBatchReplayCompatible(racedBatch, cleanSourceSem, cleanOperationId, normalizedExcludedIds);
        }
      }
      throw err;
    } finally {
      await session.endSession();
    }

    return txOutcome;
  });
}

async function getProgressionBatchResult(identifier, headAdminUser) {
  if (!placementService.isDesignatedHeadAdmin(headAdminUser)) {
    throw createServiceError(403, "HEAD_ADMIN_REQUIRED", "Only a designated Head Admin may retrieve progression batch details.");
  }
  const cleanId = stripHtmlTags(String(identifier || "").trim());
  if (!cleanId) {
    throw createServiceError(400, "INVALID_BATCH_ID", "Batch identifier is required.");
  }
  const batch = await ProgressionBatch.findOne({
    $or: [{ batchId: cleanId }, { operationId: cleanId }]
  }).lean().exec();
  if (!batch) {
    throw createServiceError(404, "BATCH_NOT_FOUND", "Progression batch record not found.");
  }
  return batch;
}

async function listProgressionBatches({ sourceSemester = "", page = 1, limit = 25, headAdminUser }) {
  if (!placementService.isDesignatedHeadAdmin(headAdminUser)) {
    throw createServiceError(403, "HEAD_ADMIN_REQUIRED", "Only a designated Head Admin may list progression batches.");
  }
  const filter = {};
  const cleanSem = stripHtmlTags(String(sourceSemester || "").trim());
  if (cleanSem) {
    if (!User.VALID_BCA_SEMESTERS.includes(cleanSem)) {
      throw createServiceError(400, "INVALID_SEMESTER", `Invalid sourceSemester '${cleanSem}'.`);
    }
    filter.sourceSemester = cleanSem;
  }
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
  const skip = (safePage - 1) * safeLimit;
  const [items, total] = await Promise.all([
    ProgressionBatch.find(filter)
      .sort({ executedAt: -1, _id: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean()
      .exec(),
    ProgressionBatch.countDocuments(filter)
  ]);
  return { items, total, page: safePage, limit: safeLimit };
}

/**
 * Head Admin-only Graduation Correction:
 * Reverses an incorrect 'graduated' status back to 'active' without requiring a written reason.
 * Never invents placement: requires verified existing officialPlacement and preserves original ledger history.
 */
async function correctStudentGraduation({
  targetUsername,
  confirmCorrection,
  reason = "",
  operationId = "",
  headAdminUser
}) {
  if (!placementService.isDesignatedHeadAdmin(headAdminUser)) {
    throw createServiceError(403, "HEAD_ADMIN_REQUIRED", "Only a designated Head Admin may reverse an incorrect graduation status.");
  }

  if (confirmCorrection !== true) {
    throw createServiceError(
      400,
      "GRADUATION_CORRECTION_CONFIRMATION_REQUIRED",
      "Reversing graduation requires explicit 'confirmCorrection: true' confirmation."
    );
  }

  if (reason !== undefined && reason !== null && typeof reason !== "string") {
    throw createServiceError(400, "INVALID_REASON", "Optional correction reason must be a string.");
  }
  if (typeof reason === "string" && containsDangerousHtmlLocal(reason)) {
    throw createServiceError(400, "INVALID_INPUT", "Correction reason cannot contain HTML or script tags.");
  }
  const cleanReason = stripHtmlTags(String(reason || "")).trim();
  if (cleanReason.length > 500) {
    throw createServiceError(400, "INVALID_REASON", "Correction reason cannot exceed 500 characters.");
  }

  const cleanOpId = stripHtmlTags(String(operationId || "").trim());
  if (cleanOpId.length > 100) {
    throw createServiceError(400, "INVALID_OPERATION_ID", "operationId cannot exceed 100 characters.");
  }

  if (!academicYearService.isTransactionSupported()) {
    throw createServiceError(
      503,
      "TRANSACTIONS_REQUIRED",
      "Graduation correction requires a transaction-capable MongoDB deployment (replica set or sharded cluster).",
      { atomicTransactionsSupported: false }
    );
  }

  const normUsername = String(targetUsername || "").trim();

  return academicYearService.runWithYearMutationGuard(async () => {
    const session = await mongoose.startSession();
    let txOutcome = null;

    try {
      await session.withTransaction(async () => {
        txOutcome = null;

        const targetUser = await User.findOne({
          role: "student",
          $or: [
            { usernameLower: normUsername.toLowerCase() },
            { username: new RegExp(`^${escapeRegex(normUsername)}$`, "i") }
          ]
        }).session(session).exec();

        if (!targetUser) {
          throw createServiceError(404, "USER_NOT_FOUND", "Student account not found.");
        }

        const effectiveStatus = User.getEffectiveAccountStatus(targetUser);
        if (effectiveStatus !== "graduated") {
          throw createServiceError(
            409,
            "STUDENT_NOT_GRADUATED",
            `Cannot apply graduation correction: student '${targetUser.username}' currently has status '${effectiveStatus}', not 'graduated'.`
          );
        }

        if (cleanOpId) {
          const dupLedger = await StudentLifecycleLedger.findOne({
            studentId: targetUser.id,
            eventType: "graduation_correction",
            operationRef: cleanOpId
          }).session(session).lean().exec();
          if (dupLedger) {
            throw createServiceError(
              409,
              "DUPLICATE_GRADUATION_CORRECTION",
              `Graduation correction operation '${cleanOpId}' was already recorded for '${targetUser.username}'.`
            );
          }
        }

        if (!placementService.hasVerifiedOfficialPlacement(targetUser)) {
          throw createServiceError(
            409,
            "GRADUATION_CORRECTION_PLACEMENT_BLOCKED",
            "Cannot safely reverse graduation: Student lacks a verified official placement record."
          );
        }

        const official = placementService.normalizeOfficialPlacement(targetUser);
        const placementCheck = await placementService.validatePlacementCandidate(official, session);
        if (!placementCheck.valid) {
          throw createServiceError(
            409,
            "GRADUATION_CORRECTION_PLACEMENT_BLOCKED",
            `Cannot safely reverse graduation: Verified official placement failed validation (${placementCheck.message}).`
          );
        }

        const now = new Date();
        const expectedVersion = typeof targetUser.__v === "number" ? targetUser.__v : 0;
        const previousExitYear = targetUser.exitAcademicYear || "";
        const historyReason = cleanReason || "Graduation status reversed by Head Admin correction";
        const historyEntry = {
          fromStatus: "graduated",
          toStatus: "active",
          changedAt: now,
          changedBy: headAdminUser.username,
          reason: historyReason,
          exitAcademicYear: ""
        };

        const updatedUser = await User.findOneAndUpdate(
          {
            _id: targetUser._id,
            role: "student",
            status: "graduated",
            __v: expectedVersion
          },
          {
            $set: {
              status: "active",
              exitAcademicYear: "",
              statusChangedAt: now,
              statusChangedBy: headAdminUser.username,
              statusReason: cleanReason,
              courseYear: placementCheck.placement.courseYear,
              semester: placementCheck.placement.semester,
              division: placementCheck.placement.division,
              academicYear: placementCheck.placement.academicYear,
              placementState: "aligned"
            },
            $inc: { tokenVersion: 1, __v: 1 },
            $push: {
              statusHistory: {
                $each: [historyEntry],
                $slice: -25
              }
            }
          },
          { returnDocument: "after", runValidators: true, session }
        ).exec();

        if (!updatedUser) {
          throw createServiceError(
            409,
            "CONCURRENT_STATUS_CONFLICT",
            "Student lifecycle state changed concurrently during graduation correction. Please refresh and retry."
          );
        }

        const opRef = cleanOpId || `gradcorr-${crypto.randomBytes(10).toString("hex")}`;
        const ledgerEvent = await placementService.recordLifecycleLedgerEvent(
          {
            studentId: updatedUser.id,
            studentUsername: updatedUser.username,
            eventType: "graduation_correction",
            previousPlacement: official,
            newPlacement: official,
            previousStatus: "graduated",
            newStatus: "active",
            actorUsername: headAdminUser.username,
            actorRole: "head_admin",
            eventAt: now,
            operationRef: opRef,
            reason: cleanReason,
            metadata: {
              previousExitAcademicYear: previousExitYear,
              confirmCorrection: true
            }
          },
          { session }
        );

        txOutcome = {
          user: updatedUser,
          ledgerEvent,
          correctedBy: headAdminUser.username,
          correctedAt: now
        };
      });
    } finally {
      await session.endSession();
    }

    return txOutcome;
  });
}

module.exports = {
  SEMESTER_TRANSITION_MAP,
  resolveSemesterTransitionForPlacement,
  submitAdvancementRequest,
  getStudentAdvancementRequests,
  getAdvancementRequestById,
  cancelStudentAdvancementRequest,
  getPendingRequestsGroupedBySemester,
  previewSemesterAdvancementBatch,
  executeSemesterAdvancementBatch,
  getProgressionBatchResult,
  listProgressionBatches,
  correctStudentGraduation
};
