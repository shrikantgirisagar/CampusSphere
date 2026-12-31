const mongoose = require("mongoose");

const authSessionSchema = new mongoose.Schema(
  {
    sessionIdHash: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    userId: {
      type: String,
      required: true,
      index: true,
      trim: true
    },
    role: {
      type: String,
      required: true,
      enum: ["student", "faculty", "admin"],
      index: true
    },
    username: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30
    },
    tokenVersion: {
      type: Number,
      required: true,
      default: 0
    },
    userAgent: {
      type: String,
      default: "",
      maxlength: 256
    },
    createdAt: {
      type: Date,
      default: Date.now
    },
    lastActiveAt: {
      type: Date,
      default: Date.now
    },
    expiresAt: {
      type: Date,
      required: true
    }
  },
  {
    strict: true
  }
);

// MongoDB TTL index automatically removes expired persistent sessions
authSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
authSessionSchema.index({ userId: 1, expiresAt: 1 });

const AuthSession = mongoose.model("AuthSession", authSessionSchema);

module.exports = AuthSession;
