const mongoose = require("mongoose");

const ROLE_ALLOWED_STATUSES = Object.freeze({
  student: ["active", "graduated", "transferred", "withdrawn", "suspended"],
  faculty: ["pending", "active", "inactive", "resigned", "retired", "suspended", "rejected"],
  admin: ["active", "inactive", "suspended"]
});

const ALL_ACCOUNT_STATUSES = Object.freeze([
  "pending",
  "active",
  "graduated",
  "transferred",
  "withdrawn",
  "suspended",
  "inactive",
  "resigned",
  "retired",
  "rejected"
]);

const TERMINAL_STATUSES = Object.freeze([
  "graduated",
  "transferred",
  "withdrawn",
  "resigned",
  "retired"
]);

const ALLOWED_TRANSITIONS = Object.freeze({
  student: {
    active: ["graduated", "transferred", "withdrawn", "suspended"],
    suspended: ["active", "withdrawn", "transferred", "graduated"],
    withdrawn: ["active"],
    transferred: ["active"],
    graduated: ["active"]
  },
  faculty: {
    pending: ["active", "rejected"],
    active: ["inactive", "resigned", "retired", "suspended"],
    inactive: ["active", "resigned", "retired", "suspended"],
    suspended: ["active", "inactive", "resigned", "retired"],
    resigned: ["active"],
    retired: ["active"],
    rejected: []
  },
  admin: {
    active: ["inactive", "suspended"],
    inactive: ["active", "suspended"],
    suspended: ["active", "inactive"]
  }
});

const VALID_BCA_COURSE_YEARS = Object.freeze(["1st Year", "2nd Year", "3rd Year"]);
const VALID_BCA_SEMESTERS = Object.freeze([
  "1st Semester",
  "2nd Semester",
  "3rd Semester",
  "4th Semester",
  "5th Semester",
  "6th Semester"
]);
const BCA_YEAR_TO_SEMESTERS = Object.freeze({
  "1st Year": ["1st Semester", "2nd Semester"],
  "2nd Year": ["3rd Semester", "4th Semester"],
  "3rd Year": ["5th Semester", "6th Semester"]
});

const OFFICIAL_PLACEMENT_SOURCES = Object.freeze([
  "admin_verified",
  "admin_approved_student_change",
  "legacy_backfill_verified",
  "registration_verified",
  "legacy_unverified"
]);

const VERIFIED_OFFICIAL_PLACEMENT_SOURCES = Object.freeze([
  "admin_verified",
  "admin_approved_student_change",
  "legacy_backfill_verified",
  "registration_verified"
]);

const PLACEMENT_STATES = Object.freeze([
  "aligned",
  "student_modified_pending_review",
  "legacy_verification_required"
]);

const ACTIVE_STATUS_FILTER = Object.freeze({
  $or: [
    { status: "active" },
    { status: { $exists: false } },
    { status: null },
    { status: "" }
  ]
});

function getEffectiveAccountStatus(user) {
  const raw = user && typeof user.status === "string" ? user.status.trim().toLowerCase() : "";
  return raw || "active";
}

function isValidStatusForRole(role, status) {
  const cleanRole = String(role || "").trim().toLowerCase();
  const cleanStatus = String(status || "").trim().toLowerCase();
  const allowed = ROLE_ALLOWED_STATUSES[cleanRole];
  return Array.isArray(allowed) && allowed.includes(cleanStatus);
}

function validateStatusTransition(role, fromStatus, toStatus, options = {}) {
  const cleanRole = String(role || "").trim().toLowerCase();
  const cleanFrom = String(fromStatus || "active").trim().toLowerCase() || "active";
  const cleanTo = String(toStatus || "").trim().toLowerCase();
  if (!isValidStatusForRole(cleanRole, cleanTo)) {
    return {
      allowed: false,
      status: 400,
      code: "INVALID_ACCOUNT_STATUS_FOR_ROLE",
      message: `Status '${cleanTo || "(empty)"}' is not valid for role '${cleanRole}'.`
    };
  }
  if (cleanFrom === cleanTo) {
    return { allowed: true, unchanged: true };
  }
  const roleMatrix = ALLOWED_TRANSITIONS[cleanRole] || {};
  const targets = roleMatrix[cleanFrom] || [];
  if (!targets.includes(cleanTo)) {
    return {
      allowed: false,
      status: 409,
      code: "INVALID_STATUS_TRANSITION",
      message: `Transition from '${cleanFrom}' to '${cleanTo}' is not permitted for role '${cleanRole}'.`
    };
  }
  if (TERMINAL_STATUSES.includes(cleanFrom) && cleanTo === "active" && options.confirmReactivation !== true) {
    return {
      allowed: false,
      status: 400,
      code: "REACTIVATION_CONFIRMATION_REQUIRED",
      message: `Reactivating a '${cleanFrom}' account requires explicit 'confirmReactivation: true' confirmation.`
    };
  }
  return { allowed: true, unchanged: false };
}

function validateBcaPlacement(courseYear, semester) {
  const cleanYear = String(courseYear || "").trim();
  const cleanSem = String(semester || "").trim();
  if (!VALID_BCA_COURSE_YEARS.includes(cleanYear)) {
    return {
      valid: false,
      message: `Invalid courseYear '${cleanYear}'. Permitted BCA values: ${VALID_BCA_COURSE_YEARS.join(", ")}.`
    };
  }
  if (!VALID_BCA_SEMESTERS.includes(cleanSem)) {
    return {
      valid: false,
      message: `Invalid semester '${cleanSem}'. Permitted BCA values: ${VALID_BCA_SEMESTERS.join(", ")}.`
    };
  }
  const allowedSems = BCA_YEAR_TO_SEMESTERS[cleanYear] || [];
  if (!allowedSems.includes(cleanSem)) {
    return {
      valid: false,
      message: `Invalid placement combination: '${cleanYear}' only permits ${allowedSems.join(" or ")}, not '${cleanSem}'.`
    };
  }
  return { valid: true, courseYear: cleanYear, semester: cleanSem };
}

const statusHistoryEntrySchema = new mongoose.Schema(
  {
    fromStatus: {
      type: String,
      default: "",
      trim: true,
      maxlength: 30
    },
    toStatus: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30
    },
    changedAt: {
      type: Date,
      default: Date.now
    },
    changedBy: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    reason: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500
    },
    exitAcademicYear: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    }
  },
  { _id: false }
);

const officialPlacementSchema = new mongoose.Schema(
  {
    courseYear: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    semester: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    division: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    academicYear: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    updatedAt: {
      type: Date,
      default: null
    },
    updatedBy: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    source: {
      type: String,
      enum: ["", ...OFFICIAL_PLACEMENT_SOURCES],
      default: "",
      trim: true
    }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    role: {
      type: String,
      required: true,
      enum: ["student", "faculty", "admin"],
      index: true
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 4,
      maxlength: 30,
      match: /^[A-Za-z0-9_.-]{4,30}$/,
      index: true
    },
    usernameLower: {
      type: String,
      trim: true,
      lowercase: true
    },
    tokenVersion: {
      type: Number,
      default: 0
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 100,
      default: ""
    },
    passwordHash: {
      type: String,
      default: ""
    },
    subject: {
      type: String,
      default: "",
      trim: true,
      maxlength: 100
    },
    subjects: {
      type: [String],
      default: []
    },
    subjectDivisions: {
      type: Map,
      of: String,
      default: {}
    },
    department: {
      type: String,
      default: "",
      trim: true,
      maxlength: 100
    },
    division: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    semester: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    courseYear: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    academicYear: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    admissionYear: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    officialPlacement: {
      type: officialPlacementSchema,
      default: undefined
    },
    placementState: {
      type: String,
      enum: PLACEMENT_STATES,
      default: "legacy_verification_required",
      trim: true,
      lowercase: true
    },
    facultyAllocations: {
      type: Array,
      default: []
    },
    course: {
      type: String,
      default: "",
      trim: true,
      maxlength: 100
    },
    languageChoice: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    mathChoice: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    profilePic: {
      type: String,
      default: ""
    },
    status: {
      type: String,
      enum: ALL_ACCOUNT_STATUSES,
      default: "active",
      trim: true,
      lowercase: true
    },
    registrationSource: {
      type: String,
      enum: ["", "self_registration", "admin_provisioned"],
      default: "",
      trim: true
    },
    pendingPushTokenHash: {
      type: String,
      default: "",
      select: false
    },
    pendingPushTokenExpiresAt: {
      type: Date,
      default: null,
      select: false
    },
    approvalPush: {
      sentAt: { type: Date, default: null },
      lastAttemptAt: { type: Date, default: null },
      attempts: { type: Number, default: 0 },
      status: {
        type: String,
        enum: ["", "sent", "partial", "failed", "no_subscriptions", "skipped"],
        default: ""
      },
      lastError: { type: String, default: "", maxlength: 200 },
      sentCount: { type: Number, default: 0 },
      failedCount: { type: Number, default: 0 },
      removedCount: { type: Number, default: 0 }
    },
    statusChangedAt: {
      type: Date,
      default: null
    },
    statusChangedBy: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    statusReason: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500
    },
    exitAcademicYear: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    statusHistory: {
      type: [statusHistoryEntrySchema],
      default: [],
      validate: {
        validator: function (arr) {
          return !Array.isArray(arr) || arr.length <= 25;
        },
        message: "statusHistory cannot exceed 25 entries."
      }
    }
  },
  {
    timestamps: true,
    strict: true
  }
);

// Compound index for role-scoped username lookups and queries
userSchema.index({ role: 1, usernameLower: 1 });
userSchema.index({ role: 1, username: 1 });
// Additive indexes for active lifecycle queries, counts, student roster filtering, and official placement
userSchema.index({ role: 1, status: 1 });
userSchema.index({ role: 1, status: 1, academicYear: 1, courseYear: 1, semester: 1, division: 1 });
userSchema.index({ role: 1, status: 1, placementState: 1 });
userSchema.index({
  role: 1,
  status: 1,
  "officialPlacement.academicYear": 1,
  "officialPlacement.courseYear": 1,
  "officialPlacement.semester": 1,
  "officialPlacement.division": 1
});

userSchema.pre("validate", function () {
  if (this.status === undefined || this.status === null || String(this.status).trim() === "") {
    this.status = "active";
  } else {
    this.status = String(this.status).trim().toLowerCase();
  }
  if (this.role && !isValidStatusForRole(this.role, this.status)) {
    this.invalidate("status", `INVALID_ACCOUNT_STATUS_FOR_ROLE: Status '${this.status}' is not permitted for role '${this.role}'.`);
  }
  if (this.role === "student") {
    if (this.placementState === undefined || this.placementState === null || String(this.placementState).trim() === "") {
      this.placementState = "legacy_verification_required";
    } else {
      this.placementState = String(this.placementState).trim().toLowerCase();
    }
    const op = this.officialPlacement;
    if (op && op.source && VERIFIED_OFFICIAL_PLACEMENT_SOURCES.includes(op.source)) {
      const check = validateBcaPlacement(op.courseYear, op.semester);
      if (!check.valid) {
        this.invalidate("officialPlacement.semester", `INVALID_OFFICIAL_PLACEMENT: ${check.message}`);
      }
      if (!op.division || !String(op.division).trim()) {
        this.invalidate("officialPlacement.division", "INVALID_OFFICIAL_PLACEMENT: Official placement division is required.");
      }
      if (!op.academicYear || !String(op.academicYear).trim()) {
        this.invalidate("officialPlacement.academicYear", "INVALID_OFFICIAL_PLACEMENT: Official placement academicYear is required.");
      }
    }
  }
});

userSchema.pre("save", function () {
  if (this.username) {
    this.usernameLower = this.username.toLowerCase();
  }
});

// Partial unique index on usernameLower: guarantees case-insensitive uniqueness among non-empty usernames
userSchema.index(
  { usernameLower: 1 },
  { unique: true, partialFilterExpression: { usernameLower: { $type: "string", $gt: "" } } }
);

// Partial unique index on email: guarantees uniqueness among non-empty emails while permitting multiple empty strings
userSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: "string", $gt: "" } } }
);

// Method to remove sensitive fields
userSchema.methods.toPublicJSON = function () {
  const obj = this.toObject();
  delete obj.passwordHash;
  delete obj.password;
  delete obj.pendingPushTokenHash;
  delete obj.pendingPushTokenExpiresAt;
  delete obj.__v;
  obj.status = getEffectiveAccountStatus(obj);
  obj.exitAcademicYear = obj.exitAcademicYear || "";
  if (obj.subjectDivisions instanceof Map) {
    obj.subjectDivisions = Object.fromEntries(obj.subjectDivisions);
  } else if (!obj.subjectDivisions || typeof obj.subjectDivisions !== "object") {
    obj.subjectDivisions = {};
  }
  if (obj.role === "student") {
    const rawOp = obj.officialPlacement && typeof obj.officialPlacement === "object" ? obj.officialPlacement : {};
    obj.officialPlacement = {
      courseYear: rawOp.courseYear || "",
      semester: rawOp.semester || "",
      division: rawOp.division || "",
      academicYear: rawOp.academicYear || "",
      updatedAt: rawOp.updatedAt || null,
      updatedBy: rawOp.updatedBy || "",
      source: rawOp.source || ""
    };
    obj.placementState = obj.placementState || "legacy_verification_required";
  }
  return obj;
};

const User = mongoose.model("User", userSchema);
User.ROLE_ALLOWED_STATUSES = ROLE_ALLOWED_STATUSES;
User.ALL_ACCOUNT_STATUSES = ALL_ACCOUNT_STATUSES;
User.TERMINAL_STATUSES = TERMINAL_STATUSES;
User.ALLOWED_TRANSITIONS = ALLOWED_TRANSITIONS;
User.ACTIVE_STATUS_FILTER = ACTIVE_STATUS_FILTER;
User.VALID_BCA_COURSE_YEARS = VALID_BCA_COURSE_YEARS;
User.VALID_BCA_SEMESTERS = VALID_BCA_SEMESTERS;
User.BCA_YEAR_TO_SEMESTERS = BCA_YEAR_TO_SEMESTERS;
User.OFFICIAL_PLACEMENT_SOURCES = OFFICIAL_PLACEMENT_SOURCES;
User.VERIFIED_OFFICIAL_PLACEMENT_SOURCES = VERIFIED_OFFICIAL_PLACEMENT_SOURCES;
User.PLACEMENT_STATES = PLACEMENT_STATES;
User.getEffectiveAccountStatus = getEffectiveAccountStatus;
User.isValidStatusForRole = isValidStatusForRole;
User.validateStatusTransition = validateStatusTransition;
User.validateBcaPlacement = validateBcaPlacement;

module.exports = User;

