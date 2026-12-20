// models/StudentLifecycleLedger.js
// Append-only institutional lifecycle & official placement audit ledger for CampusSphere.
// Guarantees immutability (no update/delete via Mongoose hooks), strict payload/metadata bounds,
// and zero storage of authentication secrets or credentials.

const mongoose = require("mongoose");
const crypto = require("crypto");

const LEDGER_EVENT_TYPES = Object.freeze([
  "admission",
  "official_placement_verified",
  "semester_advancement",
  "cohort_promotion",
  "transfer_in",
  "transfer_out",
  "withdrawal",
  "graduation",
  "graduation_correction",
  "suspension",
  "reactivation",
  "placement_reconciliation",
  "legacy_verification"
]);

const LEDGER_ACTOR_ROLES = Object.freeze([
  "student",
  "faculty",
  "admin",
  "head_admin",
  "migration",
  "system"
]);

const FORBIDDEN_SECRET_KEYS = new Set([
  "password",
  "passwordhash",
  "token",
  "authtoken",
  "sessiontoken",
  "resettoken",
  "refreshtoken",
  "secret",
  "sessionsecret",
  "privatekey"
]);

const MAX_METADATA_BYTES = 2048;

function inspectMetadataSafety(val, depth = 0) {
  if (val === null || val === undefined) return null;
  if (depth > 5) return "Metadata nesting depth exceeds limit (max 5).";
  if (typeof val === "object") {
    if (Array.isArray(val)) {
      if (val.length > 50) return "Metadata array exceeds max items (50).";
      for (const item of val) {
        const err = inspectMetadataSafety(item, depth + 1);
        if (err) return err;
      }
      return null;
    }
    const keys = Object.keys(val);
    if (keys.length > 40) return "Metadata object exceeds max keys (40).";
    for (const k of keys) {
      if (k.startsWith("$") || k.includes(".")) {
        return `Invalid metadata key '${k}': MongoDB operator or dot characters prohibited.`;
      }
      if (FORBIDDEN_SECRET_KEYS.has(k.toLowerCase())) {
        return `Forbidden sensitive key '${k}' cannot be stored in lifecycle ledger metadata.`;
      }
      const err = inspectMetadataSafety(val[k], depth + 1);
      if (err) return err;
    }
  }
  return null;
}

const ledgerPlacementSnapshotSchema = new mongoose.Schema(
  {
    courseYear: { type: String, default: "", trim: true, maxlength: 50 },
    semester: { type: String, default: "", trim: true, maxlength: 50 },
    division: { type: String, default: "", trim: true, maxlength: 50 },
    academicYear: { type: String, default: "", trim: true, maxlength: 50 },
    source: { type: String, default: "", trim: true, maxlength: 60 }
  },
  { _id: false }
);

const studentLifecycleLedgerSchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 80,
      default: () => `ledger-${crypto.randomBytes(12).toString("hex")}`
    },
    studentId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
      index: true
    },
    studentUsername: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 50,
      index: true
    },
    eventType: {
      type: String,
      required: true,
      enum: LEDGER_EVENT_TYPES,
      trim: true,
      index: true
    },
    previousPlacement: {
      type: ledgerPlacementSnapshotSchema,
      default: null
    },
    newPlacement: {
      type: ledgerPlacementSnapshotSchema,
      default: null
    },
    previousStatus: {
      type: String,
      default: "",
      trim: true,
      maxlength: 30
    },
    newStatus: {
      type: String,
      default: "",
      trim: true,
      maxlength: 30
    },
    actorUsername: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50
    },
    actorRole: {
      type: String,
      required: true,
      enum: LEDGER_ACTOR_ROLES,
      default: "system",
      trim: true
    },
    eventAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true
    },
    operationRef: {
      type: String,
      default: "",
      trim: true,
      maxlength: 100
    },
    reason: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    strict: true,
    versionKey: false
  }
);

studentLifecycleLedgerSchema.index({ studentId: 1, eventAt: -1 });
studentLifecycleLedgerSchema.index({ studentUsername: 1, eventAt: -1 });
studentLifecycleLedgerSchema.index({ eventType: 1, eventAt: -1 });
studentLifecycleLedgerSchema.index({ operationRef: 1, studentId: 1 });

studentLifecycleLedgerSchema.pre("validate", function () {
  if (!this.isNew) {
    const err = new Error("APPEND_ONLY_LEDGER: Existing StudentLifecycleLedger documents cannot be modified.");
    err.code = "APPEND_ONLY_LEDGER";
    throw err;
  }
  if (this.metadata !== undefined && this.metadata !== null) {
    if (typeof this.metadata !== "object" || Array.isArray(this.metadata)) {
      this.invalidate("metadata", "Ledger metadata must be a plain object.");
      return;
    }
    const safetyErr = inspectMetadataSafety(this.metadata);
    if (safetyErr) {
      this.invalidate("metadata", safetyErr);
      return;
    }
    const serializedBytes = Buffer.byteLength(JSON.stringify(this.metadata), "utf8");
    if (serializedBytes > MAX_METADATA_BYTES) {
      this.invalidate("metadata", `Ledger metadata exceeds maximum allowed size (${MAX_METADATA_BYTES} bytes).`);
    }
  }
});

// Enforce strict append-only immutability on write/delete operations through Mongoose
const IMMUTABLE_OPS = [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "findByIdAndUpdate",
  "replaceOne",
  "findOneAndReplace",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
  "findByIdAndDelete"
];

for (const op of IMMUTABLE_OPS) {
  studentLifecycleLedgerSchema.pre(op, function () {
    const err = new Error(`APPEND_ONLY_LEDGER: Operation '${op}' is prohibited on StudentLifecycleLedger.`);
    err.code = "APPEND_ONLY_LEDGER";
    throw err;
  });
}

studentLifecycleLedgerSchema.pre("save", function () {
  if (!this.isNew) {
    const err = new Error("APPEND_ONLY_LEDGER: Existing StudentLifecycleLedger records cannot be re-saved or modified.");
    err.code = "APPEND_ONLY_LEDGER";
    throw err;
  }
});

const StudentLifecycleLedger = mongoose.model("StudentLifecycleLedger", studentLifecycleLedgerSchema);
StudentLifecycleLedger.LEDGER_EVENT_TYPES = LEDGER_EVENT_TYPES;
StudentLifecycleLedger.LEDGER_ACTOR_ROLES = LEDGER_ACTOR_ROLES;
StudentLifecycleLedger.MAX_METADATA_BYTES = MAX_METADATA_BYTES;
StudentLifecycleLedger.inspectMetadataSafety = inspectMetadataSafety;

module.exports = StudentLifecycleLedger;
