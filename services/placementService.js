// services/placementService.js
// Round 4B Official Student Placement, Reconciliation, Append-Only Lifecycle Ledger,
// and Server-Controlled Head Admin Authorization Foundation.

const crypto = require("crypto");
const mongoose = require("mongoose");
const User = require("../models/User");
const AcademicYear = require("../models/AcademicYear");
const AcademicStore = require("../models/AcademicStore");
const StudentLifecycleLedger = require("../models/StudentLifecycleLedger");
const academicYearService = require("./academicYearService");
const { stripHtmlTags, areAcademicYearsEqual, getAcademicYearQueryVariants } = require("../public/js/utils");

const DEFAULT_YEAR_DIVISIONS = Object.freeze({
  "1st Year": ["Div A", "Div B"],
  "2nd Year": ["Div A", "Div B"],
  "3rd Year": ["Div A", "Div B"]
});

const PLACEMENT_RECONCILE_ACTIONS = Object.freeze([
  "approve_student_change",
  "set_official_placement",
  "verify_official_placement",
  "enforce_official_to_editable"
]);

/**
 * Resolve designated Head Admin usernames strictly from out-of-band server environment config.
 * Never reads any DB boolean or client payload field. Fails closed (empty Set) when unset.
 */
function getConfiguredHeadAdminUsernames() {
  const raw = process.env.HEAD_ADMIN_USERNAMES;
  if (typeof raw !== "string" || !raw.trim()) {
    return new Set();
  }
  const items = raw
    .split(",")
    .map(u => String(u || "").trim().toLowerCase())
    .filter(Boolean);
  return new Set(items);
}

/**
 * Determine whether an authenticated user is a designated Head Admin.
 * Requires active admin role plus exact server-side allowlist membership.
 */
function isDesignatedHeadAdmin(user) {
  if (!user || typeof user !== "object") return false;
  if (String(user.role || "").trim().toLowerCase() !== "admin") return false;
  if (User.getEffectiveAccountStatus(user) !== "active") return false;
  const allowlist = getConfiguredHeadAdminUsernames();
  if (allowlist.size === 0) return false;
  const uname = String(user.username || "").trim().toLowerCase();
  return Boolean(uname && allowlist.has(uname));
}

/**
 * Express middleware gating privileged institutional academic placement approvals.
 * Regular Admins and non-admins fail closed with HTTP 403.
 */
function requireHeadAdmin() {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to access this resource."
      });
    }
    if (String(req.user.role || "").trim().toLowerCase() !== "admin") {
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN_ADMIN_ONLY",
        message: "Access forbidden: Requires Head Admin authorization."
      });
    }
    const allowlist = getConfiguredHeadAdminUsernames();
    if (allowlist.size === 0) {
      return res.status(403).json({
        success: false,
        code: "HEAD_ADMIN_NOT_CONFIGURED",
        message: "Forbidden: Head Admin authorization is not configured on this server. Regular administrators cannot approve official placement changes."
      });
    }
    if (!isDesignatedHeadAdmin(req.user)) {
      return res.status(403).json({
        success: false,
        code: "HEAD_ADMIN_REQUIRED",
        message: "Forbidden: Only a designated Head Admin is authorized to approve official academic placement changes."
      });
    }
    return next();
  };
}

function normalizePlacementTuple(raw = {}) {
  return {
    courseYear: stripHtmlTags(String(raw?.courseYear || "").trim()),
    semester: stripHtmlTags(String(raw?.semester || "").trim()),
    division: stripHtmlTags(String(raw?.division || "").trim()),
    academicYear: stripHtmlTags(String(raw?.academicYear || "").trim())
  };
}

function normalizeOfficialPlacement(doc) {
  const op = doc && doc.officialPlacement && typeof doc.officialPlacement === "object"
    ? doc.officialPlacement
    : {};
  return {
    courseYear: stripHtmlTags(String(op.courseYear || "").trim()),
    semester: stripHtmlTags(String(op.semester || "").trim()),
    division: stripHtmlTags(String(op.division || "").trim()),
    academicYear: stripHtmlTags(String(op.academicYear || "").trim()),
    updatedAt: op.updatedAt || null,
    updatedBy: stripHtmlTags(String(op.updatedBy || "").trim()),
    source: String(op.source || "").trim()
  };
}

function hasVerifiedOfficialPlacement(doc) {
  const op = normalizeOfficialPlacement(doc);
  return Boolean(
    op.source &&
    User.VERIFIED_OFFICIAL_PLACEMENT_SOURCES.includes(op.source) &&
    op.courseYear &&
    op.semester &&
    op.division &&
    op.academicYear
  );
}

/**
 * Compare student-editable placement fields vs official institutional placement across all 4 fields.
 */
function compareStudentPlacement(userDoc) {
  const editablePlacement = normalizePlacementTuple(userDoc);
  const officialFull = normalizeOfficialPlacement(userDoc);
  const officialPlacement = normalizePlacementTuple(officialFull);
  const verified = hasVerifiedOfficialPlacement(userDoc);

  const differences = [];
  const fields = ["courseYear", "semester", "division", "academicYear"];
  for (const field of fields) {
    const isSame = field === "academicYear" && editablePlacement[field] && officialPlacement[field]
      ? areAcademicYearsEqual(editablePlacement[field], officialPlacement[field])
      : editablePlacement[field] === officialPlacement[field];
    if (!isSame) {
      differences.push({
        field,
        editableValue: editablePlacement[field],
        officialValue: officialPlacement[field]
      });
    }
  }

  let effectiveState = userDoc?.placementState
    ? String(userDoc.placementState).trim().toLowerCase()
    : "legacy_verification_required";

  if (!verified) {
    if (effectiveState !== "student_modified_pending_review") {
      effectiveState = "legacy_verification_required";
    }
  } else {
    effectiveState = differences.length > 0 ? "student_modified_pending_review" : "aligned";
  }

  return {
    hasVerifiedOfficial: verified,
    aligned: verified && differences.length === 0,
    placementState: effectiveState,
    differences,
    editablePlacement,
    officialPlacement: officialFull
  };
}

const LEGACY_DIVISION_ALIASES = Object.freeze({
  "division a": "Div A",
  "section a": "Div A",
  "division b": "Div B",
  "section b": "Div B"
});

async function getPermittedDivisionsForYear(courseYear, session = null) {
  const storeQuery = AcademicStore.findOne({ storeKey: "default_academic_store" }).select("divisions").lean();
  if (session) storeQuery.session(session);
  const store = await storeQuery.exec();
  const divisionsMap = store?.divisions && typeof store.divisions === "object"
    ? store.divisions
    : DEFAULT_YEAR_DIVISIONS;
  const list = Array.isArray(divisionsMap[courseYear]) && divisionsMap[courseYear].length > 0
    ? divisionsMap[courseYear]
    : (DEFAULT_YEAR_DIVISIONS[courseYear] || ["Div A", "Div B"]);
  return list.map(d => String(d).trim()).filter(Boolean);
}

/**
 * Validate division input against the configured institutional division catalog for courseYear.
 * Supports legacy display synonyms (e.g. "Division A" -> "Div A") only when present in the configured catalog.
 */
async function validateDivisionForCourseYear(rawDivision, courseYear, session = null) {
  const cleanDivision = stripHtmlTags(String(rawDivision || "").trim());
  if (!cleanDivision) {
    return {
      valid: false,
      status: 400,
      code: "INVALID_DIVISION",
      message: "Division is required for student placement."
    };
  }
  const allowedDivisions = await getPermittedDivisionsForYear(courseYear, session);
  let matchedDivision = allowedDivisions.find(d => d.toLowerCase() === cleanDivision.toLowerCase());
  if (!matchedDivision) {
    const aliasTarget = LEGACY_DIVISION_ALIASES[cleanDivision.toLowerCase()];
    if (aliasTarget) {
      matchedDivision = allowedDivisions.find(d => d.toLowerCase() === aliasTarget.toLowerCase());
    }
  }
  if (!matchedDivision) {
    return {
      valid: false,
      status: 400,
      code: "INVALID_DIVISION",
      message: `Division '${cleanDivision}' is not configured for ${courseYear}. Permitted divisions: ${allowedDivisions.join(", ")}.`
    };
  }
  return { valid: true, division: matchedDivision };
}

async function validatePlacementCandidate(candidate, session = null) {
  const clean = normalizePlacementTuple(candidate);

  const bcaCheck = User.validateBcaPlacement(clean.courseYear, clean.semester);
  if (!bcaCheck.valid) {
    return {
      valid: false,
      status: 400,
      code: "INVALID_STUDENT_PLACEMENT",
      message: bcaCheck.message
    };
  }

  const divCheck = await validateDivisionForCourseYear(clean.division, bcaCheck.courseYear, session);
  if (!divCheck.valid) {
    return divCheck;
  }

  if (!clean.academicYear) {
    return {
      valid: false,
      status: 400,
      code: "ACADEMIC_YEAR_REQUIRED",
      message: "Official placement requires a valid dynamic academic year."
    };
  }
  const yearVariants = getAcademicYearQueryVariants(clean.academicYear);
  const yearQuery = AcademicYear.findOne(
    yearVariants.length > 0 ? { yearCode: { $in: yearVariants } } : { yearCode: clean.academicYear }
  ).lean();
  if (session) yearQuery.session(session);
  const yearDoc = await yearQuery.exec();
  if (!yearDoc || yearDoc.status === "archived") {
    return {
      valid: false,
      status: 400,
      code: "INVALID_ACADEMIC_YEAR",
      message: `Academic year '${clean.academicYear}' does not exist or is archived.`
    };
  }

  return {
    valid: true,
    placement: {
      courseYear: bcaCheck.courseYear,
      semester: bcaCheck.semester,
      division: divCheck.division,
      academicYear: yearDoc.yearCode
    }
  };
}

/**
 * Record an immutable audit event in StudentLifecycleLedger.
 * Strips HTML on reason/strings and enforces strict size & secret rules via model validation.
 */
async function recordLifecycleLedgerEvent(params, options = {}) {
  const {
    studentId,
    studentUsername,
    eventType,
    previousPlacement = null,
    newPlacement = null,
    previousStatus = "",
    newStatus = "",
    actorUsername,
    actorRole = "system",
    eventAt = new Date(),
    operationRef = "",
    reason = "",
    metadata = {}
  } = params || {};

  const doc = new StudentLifecycleLedger({
    eventId: `ledger-${crypto.randomBytes(12).toString("hex")}`,
    studentId: String(studentId || "").trim(),
    studentUsername: String(studentUsername || "").trim().toLowerCase(),
    eventType: String(eventType || "").trim(),
    previousPlacement: previousPlacement ? {
      courseYear: stripHtmlTags(String(previousPlacement.courseYear || "").trim()),
      semester: stripHtmlTags(String(previousPlacement.semester || "").trim()),
      division: stripHtmlTags(String(previousPlacement.division || "").trim()),
      academicYear: stripHtmlTags(String(previousPlacement.academicYear || "").trim()),
      source: String(previousPlacement.source || "").trim()
    } : null,
    newPlacement: newPlacement ? {
      courseYear: stripHtmlTags(String(newPlacement.courseYear || "").trim()),
      semester: stripHtmlTags(String(newPlacement.semester || "").trim()),
      division: stripHtmlTags(String(newPlacement.division || "").trim()),
      academicYear: stripHtmlTags(String(newPlacement.academicYear || "").trim()),
      source: String(newPlacement.source || "").trim()
    } : null,
    previousStatus: String(previousStatus || "").trim().toLowerCase(),
    newStatus: String(newStatus || "").trim().toLowerCase(),
    actorUsername: stripHtmlTags(String(actorUsername || "system").trim()),
    actorRole: String(actorRole || "system").trim(),
    eventAt,
    operationRef: stripHtmlTags(String(operationRef || "").trim()),
    reason: stripHtmlTags(String(reason || "").trim()),
    metadata: metadata && typeof metadata === "object" ? metadata : {}
  });

  if (options.session) {
    await doc.save({ session: options.session });
  } else {
    await doc.save();
  }
  return doc.toObject();
}

/**
 * Reconcile or verify a student's official placement. Strictly restricted to designated Head Admin.
 * Atomic CAS guard protects against concurrent modifications and self-edits racing with reconciliation.
 */
function createPlacementError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  err.isOperational = true;
  return err;
}

async function reconcileStudentPlacement({
  targetUsername,
  action,
  targetPlacement = null,
  reason = "",
  headAdminUser,
  expectedPlacementState = null,
  syncEditable = true,
  operationRef = ""
}) {
  if (!isDesignatedHeadAdmin(headAdminUser)) {
    throw createPlacementError(
      403,
      "HEAD_ADMIN_REQUIRED",
      "Forbidden: Only a designated Head Admin can approve or modify official student placement."
    );
  }

  const cleanAction = String(action || "").trim();
  if (!PLACEMENT_RECONCILE_ACTIONS.includes(cleanAction)) {
    throw createPlacementError(
      400,
      "INVALID_RECONCILIATION_ACTION",
      `Invalid reconciliation action '${cleanAction}'.`
    );
  }

  const cleanReason = stripHtmlTags(String(reason || "").trim());
  if (!cleanReason) {
    throw createPlacementError(
      400,
      "RECONCILIATION_REASON_REQUIRED",
      "A non-empty administrative reason is required for placement reconciliation."
    );
  }

  const normUsername = String(targetUsername || "").trim();
  const runInScope = async (session = null) => {
    const findOpts = session ? { session } : {};
    const targetUser = await User.findOne(
      {
        role: "student",
        $or: [
          { usernameLower: normUsername.toLowerCase() },
          { username: normUsername }
        ]
      },
      null,
      findOpts
    ).exec();

    if (!targetUser) {
      throw createPlacementError(404, "USER_NOT_FOUND", "Student account not found.");
    }

    const comparison = compareStudentPlacement(targetUser);
    if (expectedPlacementState && comparison.placementState !== String(expectedPlacementState).trim().toLowerCase()) {
      throw createPlacementError(
        409,
        "CONCURRENT_PLACEMENT_CONFLICT",
        `Placement state changed concurrently (expected '${expectedPlacementState}', found '${comparison.placementState}'). Please refresh and retry.`
      );
    }

    const now = new Date();
    const prevOfficial = normalizeOfficialPlacement(targetUser);
    let nextOfficial = null;
    let editableUpdate = {};
    let eventType = "placement_reconciliation";

    if (cleanAction === "approve_student_change") {
      const validated = await validatePlacementCandidate(comparison.editablePlacement, session);
      if (!validated.valid) {
        throw createPlacementError(validated.status, validated.code, validated.message);
      }
      nextOfficial = {
        ...validated.placement,
        updatedAt: now,
        updatedBy: headAdminUser.username,
        source: "admin_approved_student_change"
      };
      editableUpdate = {
        courseYear: validated.placement.courseYear,
        semester: validated.placement.semester,
        division: validated.placement.division,
        academicYear: validated.placement.academicYear
      };
    } else if (cleanAction === "set_official_placement" || cleanAction === "verify_official_placement") {
      const validated = await validatePlacementCandidate(targetPlacement || comparison.editablePlacement, session);
      if (!validated.valid) {
        throw createPlacementError(validated.status, validated.code, validated.message);
      }
      eventType = prevOfficial.source === "legacy_unverified" || !prevOfficial.source
        ? "official_placement_verified"
        : "placement_reconciliation";
      nextOfficial = {
        ...validated.placement,
        updatedAt: now,
        updatedBy: headAdminUser.username,
        source: "admin_verified"
      };
      if (syncEditable !== false) {
        editableUpdate = {
          courseYear: validated.placement.courseYear,
          semester: validated.placement.semester,
          division: validated.placement.division,
          academicYear: validated.placement.academicYear
        };
      }
    } else if (cleanAction === "enforce_official_to_editable") {
      if (!comparison.hasVerifiedOfficial) {
        throw createPlacementError(
          409,
          "UNVERIFIED_OFFICIAL_PLACEMENT",
          "Cannot enforce official placement: Student currently has no verified official placement."
        );
      }
      nextOfficial = {
        courseYear: prevOfficial.courseYear,
        semester: prevOfficial.semester,
        division: prevOfficial.division,
        academicYear: prevOfficial.academicYear,
        updatedAt: now,
        updatedBy: headAdminUser.username,
        source: prevOfficial.source
      };
      editableUpdate = {
        courseYear: prevOfficial.courseYear,
        semester: prevOfficial.semester,
        division: prevOfficial.division,
        academicYear: prevOfficial.academicYear
      };
    }

    const expectedVersion = typeof targetUser.__v === "number" ? targetUser.__v : 0;
    const casFilter = {
      _id: targetUser._id,
      role: "student",
      __v: expectedVersion
    };

    const setPayload = {
      ...editableUpdate,
      officialPlacement: nextOfficial,
      placementState: "aligned"
    };

    const updatedUser = await User.findOneAndUpdate(
      casFilter,
      {
        $set: setPayload,
        $inc: { __v: 1 }
      },
      { returnDocument: "after", runValidators: true, ...(session ? { session } : {}) }
    ).exec();

    if (!updatedUser) {
      throw createPlacementError(
        409,
        "CONCURRENT_PLACEMENT_CONFLICT",
        "Concurrent student placement modification detected. Please refresh and retry."
      );
    }

    const ledgerEvent = await recordLifecycleLedgerEvent(
      {
        studentId: updatedUser.id,
        studentUsername: updatedUser.username,
        eventType,
        previousPlacement: prevOfficial.source ? prevOfficial : comparison.editablePlacement,
        newPlacement: nextOfficial,
        previousStatus: User.getEffectiveAccountStatus(targetUser),
        newStatus: User.getEffectiveAccountStatus(updatedUser),
        actorUsername: headAdminUser.username,
        actorRole: "head_admin",
        eventAt: now,
        operationRef: operationRef || `reconcile:${cleanAction}`,
        reason: cleanReason,
        metadata: {
          action: cleanAction,
          previousPlacementState: comparison.placementState,
          differences: comparison.differences
        }
      },
      { session }
    );

    return {
      user: updatedUser,
      ledgerEvent,
      previousPlacement: prevOfficial,
      officialPlacement: nextOfficial,
      placementState: updatedUser.placementState
    };
  };

  if (academicYearService.isTransactionSupported()) {
    const session = await mongoose.startSession();
    try {
      let txOutcome = null;
      await session.withTransaction(async () => {
        txOutcome = await runInScope(session);
      });
      return txOutcome;
    } finally {
      await session.endSession();
    }
  }

  return runInScope(null);
}

/**
 * Resolve authoritative student academic scope (courseYear, semester, division, academicYear).
 * Strictly enforces verified officialPlacement whenever present and FAILS CLOSED when
 * placement is missing, unverified, malformed, or legacy_verification_required.
 */
function resolveAuthoritativeStudentScope(studentDoc) {
  if (!studentDoc || typeof studentDoc !== "object") {
    return {
      isVerifiedOfficial: false,
      placementState: "legacy_verification_required",
      courseYear: "",
      semester: "",
      division: "",
      academicYear: ""
    };
  }
  const verified = hasVerifiedOfficialPlacement(studentDoc);
  const op = normalizeOfficialPlacement(studentDoc);
  const rawState = studentDoc.placementState
    ? String(studentDoc.placementState).trim().toLowerCase()
    : (verified ? "aligned" : "legacy_verification_required");

  if (verified) {
    return {
      isVerifiedOfficial: true,
      placementState: compareStudentPlacement(studentDoc).placementState,
      courseYear: op.courseYear,
      semester: op.semester,
      division: op.division,
      academicYear: op.academicYear
    };
  }

  return {
    isVerifiedOfficial: false,
    placementState: rawState === "student_modified_pending_review"
      ? "student_modified_pending_review"
      : "legacy_verification_required",
    courseYear: "",
    semester: "",
    division: "",
    academicYear: ""
  };
}

module.exports = {
  PLACEMENT_RECONCILE_ACTIONS,
  getConfiguredHeadAdminUsernames,
  isDesignatedHeadAdmin,
  requireHeadAdmin,
  normalizePlacementTuple,
  normalizeOfficialPlacement,
  hasVerifiedOfficialPlacement,
  resolveAuthoritativeStudentScope,
  compareStudentPlacement,
  validateDivisionForCourseYear,
  validatePlacementCandidate,
  getPermittedDivisionsForYear,
  recordLifecycleLedgerEvent,
  reconcileStudentPlacement
};
