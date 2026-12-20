// models/ProgressionBatch.js
// Bounded batch execution & idempotency record for Head Admin semester-wise bulk approvals
// and automatic post-Semester-6 graduation runs.

const mongoose = require("mongoose");
const crypto = require("crypto");
const User = require("./User");

const BATCH_STATUSES = Object.freeze([
  "completed",
  "completed_with_exclusions"
]);

const TARGET_BATCH_SEMESTERS = Object.freeze([
  ...User.VALID_BCA_SEMESTERS,
  "Graduated"
]);

const EXCLUSION_TYPES = Object.freeze([
  "automatic",
  "manual"
]);

const processedItemSchema = new mongoose.Schema(
  {
    requestId: { type: String, required: true, trim: true, maxlength: 80 },
    studentId: { type: String, required: true, trim: true, maxlength: 80 },
    studentUsername: { type: String, required: true, trim: true, lowercase: true, maxlength: 50 },
    fromCourseYear: { type: String, required: true, trim: true, maxlength: 50 },
    fromSemester: { type: String, required: true, trim: true, maxlength: 50 },
    fromAcademicYear: { type: String, required: true, trim: true, maxlength: 50 },
    toCourseYear: { type: String, required: true, trim: true, maxlength: 50 },
    toSemester: { type: String, required: true, trim: true, maxlength: 50 },
    toAcademicYear: { type: String, required: true, trim: true, maxlength: 50 },
    division: { type: String, required: true, trim: true, maxlength: 50 },
    newStatus: { type: String, required: true, trim: true, maxlength: 30 },
    ledgerEventId: { type: String, default: "", trim: true, maxlength: 80 }
  },
  { _id: false }
);

const excludedItemSchema = new mongoose.Schema(
  {
    requestId: { type: String, default: "", trim: true, maxlength: 80 },
    studentId: { type: String, default: "", trim: true, maxlength: 80 },
    studentUsername: { type: String, default: "", trim: true, lowercase: true, maxlength: 50 },
    exclusionType: { type: String, enum: EXCLUSION_TYPES, default: "automatic", trim: true },
    code: { type: String, required: true, trim: true, maxlength: 80 },
    reason: { type: String, required: true, trim: true, maxlength: 300 }
  },
  { _id: false }
);

const progressionBatchSchema = new mongoose.Schema(
  {
    batchId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 80,
      default: () => `progbatch-${crypto.randomBytes(12).toString("hex")}`
    },
    operationId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 100
    },
    sourceSemester: {
      type: String,
      required: true,
      enum: User.VALID_BCA_SEMESTERS,
      trim: true,
      index: true
    },
    targetSemester: {
      type: String,
      required: true,
      enum: TARGET_BATCH_SEMESTERS,
      trim: true
    },
    targetCourseYear: {
      type: String,
      required: true,
      enum: User.VALID_BCA_COURSE_YEARS,
      trim: true
    },
    targetAcademicYear: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50
    },
    isGraduationBatch: {
      type: Boolean,
      default: false
    },
    initiatedBy: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50
    },
    initiatedByRole: {
      type: String,
      default: "head_admin",
      trim: true,
      maxlength: 30
    },
    executedAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true
    },
    totalPendingCount: {
      type: Number,
      required: true,
      min: 0
    },
    selectedCount: {
      type: Number,
      default: 0,
      min: 0
    },
    processedCount: {
      type: Number,
      required: true,
      min: 0
    },
    excludedCount: {
      type: Number,
      required: true,
      min: 0
    },
    manualExcludedCount: {
      type: Number,
      default: 0,
      min: 0
    },
    automaticExcludedCount: {
      type: Number,
      default: 0,
      min: 0
    },
    graduatedCount: {
      type: Number,
      default: 0,
      min: 0
    },
    manuallyExcludedStudentIds: {
      type: [String],
      default: []
    },
    status: {
      type: String,
      required: true,
      enum: BATCH_STATUSES,
      trim: true
    },
    outcome: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500
    },
    processedRequests: {
      type: [processedItemSchema],
      default: []
    },
    excludedRequests: {
      type: [excludedItemSchema],
      default: []
    },
    resultsTruncated: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    strict: true,
    versionKey: false
  }
);

progressionBatchSchema.index({ sourceSemester: 1, executedAt: -1 });
progressionBatchSchema.index({ initiatedBy: 1, executedAt: -1 });

const ProgressionBatch = mongoose.model("ProgressionBatch", progressionBatchSchema);
ProgressionBatch.BATCH_STATUSES = BATCH_STATUSES;
ProgressionBatch.TARGET_BATCH_SEMESTERS = TARGET_BATCH_SEMESTERS;
ProgressionBatch.EXCLUSION_TYPES = EXCLUSION_TYPES;

module.exports = ProgressionBatch;
