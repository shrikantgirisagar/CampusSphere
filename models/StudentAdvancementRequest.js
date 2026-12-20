// models/StudentAdvancementRequest.js
// Bounded institutional model tracking student-initiated semester advancement requests
// derived strictly from verified official placement.

const mongoose = require("mongoose");
const crypto = require("crypto");
const User = require("./User");

const ADVANCEMENT_REQUEST_STATUSES = Object.freeze([
  "pending",
  "approved",
  "cancelled"
]);

const REQUESTED_NEXT_SEMESTERS = Object.freeze([
  ...User.VALID_BCA_SEMESTERS,
  "Graduated"
]);

const studentAdvancementRequestSchema = new mongoose.Schema(
  {
    requestId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 80,
      default: () => `advreq-${crypto.randomBytes(12).toString("hex")}`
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
    currentCourseYear: {
      type: String,
      required: true,
      enum: User.VALID_BCA_COURSE_YEARS,
      trim: true
    },
    currentSemester: {
      type: String,
      required: true,
      enum: User.VALID_BCA_SEMESTERS,
      trim: true,
      index: true
    },
    currentDivision: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50
    },
    currentAcademicYear: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50
    },
    requestedCourseYear: {
      type: String,
      required: true,
      enum: User.VALID_BCA_COURSE_YEARS,
      trim: true
    },
    requestedNextSemester: {
      type: String,
      required: true,
      enum: REQUESTED_NEXT_SEMESTERS,
      trim: true
    },
    targetAcademicYear: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    isGraduationRequest: {
      type: Boolean,
      default: false
    },
    officialPlacementSource: {
      type: String,
      default: "",
      trim: true,
      maxlength: 60
    },
    status: {
      type: String,
      required: true,
      enum: ADVANCEMENT_REQUEST_STATUSES,
      default: "pending",
      trim: true,
      lowercase: true,
      index: true
    },
    processedAt: {
      type: Date,
      default: null
    },
    processedBy: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    cancelledAt: {
      type: Date,
      default: null
    },
    cancelledBy: {
      type: String,
      default: "",
      trim: true,
      maxlength: 50
    },
    batchId: {
      type: String,
      default: "",
      trim: true,
      maxlength: 80,
      index: true
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: true },
    strict: true
  }
);

// DB-enforced guarantee: at most ONE active pending request per student at any instant
studentAdvancementRequestSchema.index(
  { studentId: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "pending" }
  }
);

studentAdvancementRequestSchema.index(
  { studentUsername: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "pending" }
  }
);

// Semester-wise batch listing & history queries
studentAdvancementRequestSchema.index({ status: 1, currentSemester: 1, createdAt: 1 });
studentAdvancementRequestSchema.index({ studentId: 1, createdAt: -1 });
studentAdvancementRequestSchema.index({ batchId: 1, studentId: 1 });

studentAdvancementRequestSchema.methods.toSafeJSON = function (viewerRole = "student") {
  const obj = this.toObject();
  delete obj.__v;
  if (viewerRole === "student") {
    obj.processedBy = obj.processedBy ? "head_admin" : "";
    obj.cancelledBy = obj.cancelledBy ? (obj.cancelledBy === obj.studentUsername ? obj.studentUsername : "head_admin") : "";
  }
  return obj;
};

const StudentAdvancementRequest = mongoose.model("StudentAdvancementRequest", studentAdvancementRequestSchema);
StudentAdvancementRequest.ADVANCEMENT_REQUEST_STATUSES = ADVANCEMENT_REQUEST_STATUSES;
StudentAdvancementRequest.REQUESTED_NEXT_SEMESTERS = REQUESTED_NEXT_SEMESTERS;

module.exports = StudentAdvancementRequest;
