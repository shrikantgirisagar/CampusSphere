const NO_RUNTIME_SIDE_EFFECTS = process.env.CAMPUSSPHERE_SKIP_STARTUP === "1";
const IS_TEST_MODE = process.env.NODE_ENV === "test";
if (!NO_RUNTIME_SIDE_EFFECTS && !IS_TEST_MODE) {
  require("dotenv").config();
}
const dns = require("dns");
try { dns.setDefaultResultOrder("ipv4first"); } catch (_) {}

const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { promisify } = require("util");
const { AsyncLocalStorage } = require("async_hooks");
const mongoose = require("mongoose");

// Mongoose Models
const User = require("./models/User");
const { ACTIVE_STATUS_FILTER, getEffectiveAccountStatus } = User;
const GRADUATED_ARCHIVE_ACCESS = String(process.env.GRADUATED_ARCHIVE_ACCESS || "read_only").trim().toLowerCase() === "disabled" ? "disabled" : "read_only";
const Notice = require("./models/Notice");
const Attendance = require("./models/Attendance");
const Mark = require("./models/Mark");
const Assignment = require("./models/Assignment");
const Timetable = require("./models/Timetable");
const Note = require("./models/Note");
const AcademicStore = require("./models/AcademicStore");
const Syllabus = require("./models/Syllabus");
const PushSubscription = require("./models/PushSubscription");
const AcademicYear = require("./models/AcademicYear");
const AuthSession = require("./models/AuthSession");
const StudentLifecycleLedger = require("./models/StudentLifecycleLedger");
const StudentAdvancementRequest = require("./models/StudentAdvancementRequest");
const ProgressionBatch = require("./models/ProgressionBatch");
const academicYearService = require("./services/academicYearService");
const placementService = require("./services/placementService");
const progressionService = require("./services/progressionService");
const { COURSE_YEAR_LEVELS } = require("./models/Syllabus");
const {
  normalizeAcademicYear,
  areAcademicYearsEqual,
  getAcademicYearQueryVariants
} = require("./public/js/utils");
const multer = require("multer");
const pushService = NO_RUNTIME_SIDE_EFFECTS
  ? {
      initWebPush: () => {},
      getVapidPublicKey: () => "",
      isPushConfigured: () => false,
      validatePushSubscriptionPayload: (sub) => sub,
      saveSubscription: async () => null,
      listUserSubscriptions: async () => [],
      removeSubscription: async () => false,
      removeSubscriptionById: async () => false,
      notifyAttendance: async () => {},
      notifyMarks: async () => {},
      notifyAssignment: async () => {},
      notifyNote: async () => {},
      notifyFacultyApproved: async () => ({ total: 0, sent: 0, failed: 0, removed: 0, skipped: true, reason: "skipped_startup", status: "skipped" })
    }
  : require("./services/pushNotificationService");
const fileSyncService = require("./services/fileSyncService");

// Initialize Web Push VAPID configuration
if (!NO_RUNTIME_SIDE_EFFECTS) {
  pushService.initWebPush();
}

// Uploads and Syllabus Storage Configuration
// NOTE: Multi-instance or containerized production environments should configure
// persistent volumes for UPLOAD_DIR or migrate to cloud object storage (S3/GCS).
const UPLOAD_BASE_DIR = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.resolve(__dirname, "uploads");
const SYLLABUS_BASE_DIR = path.join(UPLOAD_BASE_DIR, "syllabi");
const SYLLABUS_YEAR_DIRS = {
  1: path.join(SYLLABUS_BASE_DIR, "first-year"),
  2: path.join(SYLLABUS_BASE_DIR, "second-year"),
  3: path.join(SYLLABUS_BASE_DIR, "third-year")
};
const ATTACHMENT_BASE_DIR = path.join(UPLOAD_BASE_DIR, "attachments");

// Guarantee all storage directories exist on boot
if (!NO_RUNTIME_SIDE_EFFECTS) {
  for (const dir of [...Object.values(SYLLABUS_YEAR_DIRS), ATTACHMENT_BASE_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

// Unified helper to extract yearLevel from any format (yearLevel, year, or semester)
function extractYearLevel(input) {
  if (!input) return null;
  if (typeof input === "object") {
    return extractYearLevel(input.yearLevel || input.year || input.semester);
  }
  const s = String(input).trim().toLowerCase();
  if (s === "1" || s === "first" || s === "first-year" || s === "1st year" || s === "year 1") return 1;
  if (s === "2" || s === "second" || s === "second-year" || s === "2nd year" || s === "year 2") return 2;
  if (s === "3" || s === "third" || s === "third-year" || s === "3rd year" || s === "year 3") return 3;
  const num = parseInt(s, 10);
  if (!isNaN(num)) {
    if (num >= 1 && num <= 3) return num;
    if (num === 4) return 2;
    if (num === 5 || num === 6) return 3;
  }
  if (s.includes("sem")) {
    const semNum = parseInt(s.replace(/[^0-9]/g, ""), 10);
    if (semNum === 1 || semNum === 2) return 1;
    if (semNum === 3 || semNum === 4) return 2;
    if (semNum === 5 || semNum === 6) return 3;
  }
  return null;
}

const SYLLABUS_MAX_FILE_SIZE_MB = parseInt(process.env.SYLLABUS_MAX_FILE_SIZE_MB || "100", 10);
const SYLLABUS_MAX_FILE_SIZE_BYTES = SYLLABUS_MAX_FILE_SIZE_MB * 1024 * 1024;

const syllabusStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const yr = extractYearLevel(req.body) || extractYearLevel(req.params);
    const targetDir = yr && SYLLABUS_YEAR_DIRS[yr] ? SYLLABUS_YEAR_DIRS[yr] : SYLLABUS_BASE_DIR;
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    cb(null, targetDir);
  },
  filename: function (req, file, cb) {
    const yr = extractYearLevel(req.body) || extractYearLevel(req.params);
    const randomHex = crypto.randomBytes(16).toString("hex");
    const safeExt = ".pdf";
    const generated = `syllabus-year${yr || "x"}-${Date.now()}-${randomHex}${safeExt}`;
    cb(null, generated);
  }
});

const uploadSyllabus = multer({
  storage: syllabusStorage,
  limits: {
    fileSize: SYLLABUS_MAX_FILE_SIZE_BYTES,
    files: 1
  },
  fileFilter: function (req, file, cb) {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (ext !== ".pdf") {
      const err = new Error("Only PDF files are allowed.");
      err.code = "INVALID_FILE_TYPE";
      return cb(err, false);
    }
    if (file.mimetype && file.mimetype !== "application/pdf") {
      const err = new Error("Only PDF files are allowed.");
      err.code = "INVALID_FILE_TYPE";
      return cb(err, false);
    }
    cb(null, true);
  }
});

function isValidPdfBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8) return false;
  let offset = 0;
  // Permit optional 3-byte UTF-8 BOM immediately before the PDF header; reject all other leading bytes (polyglots/HTML/SVG/whitespace)
  if (buffer.length >= 11 && buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
    offset = 3;
  }
  const head = buffer.slice(offset, Math.min(buffer.length, offset + 12)).toString("latin1");
  return /^%PDF-(?:1\.[0-7]|2\.0)(?:[\r\n \t]|$)/.test(head);
}

function verifyPdfMagicBytes(filePath) {
  try {
    if (!fs.existsSync(filePath)) return false;
    const fd = fs.openSync(filePath, "r");
    const buffer = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buffer, 0, 16, 0);
    fs.closeSync(fd);

    if (bytesRead < 8) return false;
    return isValidPdfBuffer(buffer.slice(0, bytesRead));
  } catch (err) {
    console.error("PDF magic bytes verification error:", err.message);
    return false;
  }
}

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB decoded binary limit for shared/sync attachment validator
const MAX_SCOPED_ATTACHMENT_BYTES = 2 * 1024 * 1024; // 2 MiB decoded binary limit for POST /api/academic/{assignments,notes}
const MAX_PROFILE_IMAGE_BYTES = 512 * 1024; // 512 KB decoded binary limit for profile images
const MAX_IMAGE_URL_LENGTH = 2048;

function normalizeImageMime(mime) {
  const m = String(mime || "").trim().toLowerCase();
  return m === "image/jpg" ? "image/jpeg" : m;
}

function isValidStrictBase64(b64) {
  if (typeof b64 !== "string" || !b64.length) return false;
  if (b64.length % 4 !== 0) return false;
  return /^[A-Za-z0-9+/]+={0,2}$/.test(b64);
}

function detectImageMimeFromBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 3) return null;
  // Full 8-byte PNG signature
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47 &&
    buffer[4] === 0x0D && buffer[5] === 0x0A && buffer[6] === 0x1A && buffer[7] === 0x0A
  ) {
    return "image/png";
  }
  // JPEG signature (FF D8 FF)
  if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
    return "image/jpeg";
  }
  // WebP signature (RIFF....WEBP)
  if (
    buffer.length >= 12 &&
    buffer.slice(0, 4).toString("latin1") === "RIFF" &&
    buffer.slice(8, 12).toString("latin1") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

function parseValidatedImageDataUrl(dataUrl, maxDecodedBytes) {
  if (typeof dataUrl !== "string") return null;
  if (!dataUrl.startsWith("data:")) return null;

  // Reject oversized encoded Base64 payloads before decoding
  const maxEncodedLen = Math.ceil(maxDecodedBytes / 3) * 4 + 64;
  if (dataUrl.length > maxEncodedLen) return null;

  const match = dataUrl.match(/^data:([^;,\s]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;

  const declaredMime = normalizeImageMime(match[1]);
  const allowedImageMimes = ["image/png", "image/jpeg", "image/webp"];
  if (!allowedImageMimes.includes(declaredMime)) return null;

  const b64Payload = match[2];
  if (!isValidStrictBase64(b64Payload)) return null;

  const padding = b64Payload.endsWith("==") ? 2 : (b64Payload.endsWith("=") ? 1 : 0);
  const estimatedBytes = Math.floor((b64Payload.length * 3) / 4) - padding;
  if (estimatedBytes <= 0 || estimatedBytes > maxDecodedBytes) return null;

  let buffer;
  try {
    buffer = Buffer.from(b64Payload, "base64");
  } catch (_) {
    return null;
  }
  if (!buffer || buffer.length === 0 || buffer.length > maxDecodedBytes) return null;

  const detectedMime = detectImageMimeFromBuffer(buffer);
  if (!detectedMime || detectedMime !== declaredMime) return null;

  return { mimeType: detectedMime, buffer };
}

function verifyAttachmentMagicBytes(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const fd = fs.openSync(filePath, "r");
    const buffer = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buffer, 0, 16, 0);
    fs.closeSync(fd);
    if (bytesRead < 3) return null;
    const slice = buffer.slice(0, bytesRead);

    if (isValidPdfBuffer(slice)) return "application/pdf";
    return detectImageMimeFromBuffer(slice);
  } catch (_) {
    return null;
  }
}

function inspectAttachmentBuffer(buffer, originalFileName = "attachment.pdf", options = {}) {
  const maxBytes = (options && Number.isFinite(options.maxBytes) && options.maxBytes > 0)
    ? Math.min(Math.floor(options.maxBytes), MAX_ATTACHMENT_BYTES)
    : MAX_ATTACHMENT_BYTES;
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) return null;
  if (buffer.length > maxBytes) return null;

  let detectedType = null;
  let ext = ".pdf";
  if (isValidPdfBuffer(buffer)) {
    detectedType = "application/pdf";
    ext = ".pdf";
  } else {
    const imgMime = detectImageMimeFromBuffer(buffer);
    if (imgMime === "image/png") {
      detectedType = "image/png";
      ext = ".png";
    } else if (imgMime === "image/jpeg") {
      detectedType = "image/jpeg";
      ext = ".jpg";
    } else if (imgMime === "image/webp") {
      detectedType = "image/webp";
      ext = ".webp";
    } else {
      return null;
    }
  }

  const randomHex = crypto.randomBytes(16).toString("hex");
  const filename = `att-${Date.now()}-${randomHex}${ext}`;
  const filePath = path.join(ATTACHMENT_BASE_DIR, filename);
  return {
    filename,
    filePath,
    mimeType: detectedType,
    url: `/api/academic/attachments/${filename}`,
    originalName: originalFileName,
    buffer
  };
}

function saveAttachmentFromBuffer(buffer, originalFileName = "attachment.pdf") {
  const prepared = inspectAttachmentBuffer(buffer, originalFileName);
  if (!prepared) return null;
  fs.writeFileSync(prepared.filePath, prepared.buffer);
  return {
    filename: prepared.filename,
    filePath: prepared.filePath,
    mimeType: prepared.mimeType,
    url: prepared.url,
    originalName: prepared.originalName
  };
}

function prepareAttachmentDataUrl(dataUrl, originalName, options = {}) {
  const maxBytes = (options && Number.isFinite(options.maxBytes) && options.maxBytes > 0)
    ? Math.min(Math.floor(options.maxBytes), MAX_ATTACHMENT_BYTES)
    : MAX_ATTACHMENT_BYTES;
  if (!dataUrl || typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) return null;
  const maxEncodedLen = Math.ceil(maxBytes / 3) * 4 + 64;
  if (dataUrl.length > maxEncodedLen) return null; // Cap encoded data URL length before Buffer decode
  const match = dataUrl.match(/^data:([^;,\s]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const declaredMime = normalizeImageMime(match[1]);
  const allowedMimes = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
  if (!allowedMimes.includes(declaredMime)) return null;

  const b64Payload = match[2];
  if (!isValidStrictBase64(b64Payload)) return null;

  const padding = b64Payload.endsWith("==") ? 2 : (b64Payload.endsWith("=") ? 1 : 0);
  const estimatedBytes = Math.floor((b64Payload.length * 3) / 4) - padding;
  if (estimatedBytes <= 0 || estimatedBytes > maxBytes) return null;

  try {
    const buf = Buffer.from(b64Payload, "base64");
    const prepared = inspectAttachmentBuffer(buf, originalName, { maxBytes });
    if (!prepared || prepared.mimeType !== declaredMime) return null;
    return prepared;
  } catch (_) {
    return null;
  }
}

function validateIncomingAttachmentField(rawFileData, rawFileName, options = {}) {
  const maxBytes = (options && Number.isFinite(options.maxBytes) && options.maxBytes > 0)
    ? Math.min(Math.floor(options.maxBytes), MAX_ATTACHMENT_BYTES)
    : MAX_ATTACHMENT_BYTES;
  const maxLabel = maxBytes === MAX_SCOPED_ATTACHMENT_BYTES ? "2 MB" : "10 MB";
  const cleanName = rawFileName && typeof rawFileName === "string" ? stripHtmlTags(rawFileName).trim() : "";
  const rawData = typeof rawFileData === "string" ? rawFileData.trim() : "";

  if (!rawData) {
    if (cleanName) {
      return {
        valid: false,
        status: 400,
        code: "INVALID_ATTACHMENT",
        message: `Attachment upload rejected: File name was provided without valid file data. Supported types: PDF, PNG, JPEG, and WEBP (max ${maxLabel}).`
      };
    }
    return { valid: true, fileName: "", fileData: "", prepared: null };
  }

  if (rawData.startsWith("/api/academic/attachments/")) {
    const baseName = rawData.slice("/api/academic/attachments/".length).split("?")[0];
    if (!baseName || !/^[A-Za-z0-9_.-]+$/.test(baseName) || baseName.includes("..")) {
      return { valid: false, status: 400, code: "INVALID_ATTACHMENT", message: "Invalid attachment reference." };
    }
    return { valid: true, fileName: cleanName || baseName, fileData: `/api/academic/attachments/${baseName}`, prepared: null };
  }

  if (!rawData.startsWith("data:")) {
    return {
      valid: false,
      status: 400,
      code: "INVALID_ATTACHMENT",
      message: `Unsupported attachment format. Only valid PDF, PNG, JPEG, and WEBP files (max ${maxLabel}) are accepted.`
    };
  }

  const prepared = prepareAttachmentDataUrl(rawData, cleanName || "attachment", { maxBytes });
  if (!prepared) {
    return {
      valid: false,
      status: 400,
      code: "INVALID_ATTACHMENT",
      message: `Unsupported or corrupted attachment file. Only valid PDF, PNG, JPEG, and WEBP files (max ${maxLabel}) are accepted.`
    };
  }

  return {
    valid: true,
    fileName: cleanName || prepared.originalName,
    fileData: prepared.url,
    prepared
  };
}

function processAttachmentDataUrl(dataUrl, originalName) {
  const prepared = prepareAttachmentDataUrl(dataUrl, originalName);
  if (!prepared) return null;
  fs.writeFileSync(prepared.filePath, prepared.buffer);
  return {
    filename: prepared.filename,
    filePath: prepared.filePath,
    mimeType: prepared.mimeType,
    url: prepared.url,
    originalName: prepared.originalName
  };
}

function cleanupAttachmentFiles(filePaths = []) {
  for (const fp of filePaths) {
    if (!fp) continue;
    try {
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    } catch (_) {}
  }
}

function parseTrustProxy(raw) {
  if (raw === undefined || raw === null) return 0;
  const s = String(raw).trim();
  if (!s) return 0;
  if (/^\d+$/.test(s)) {
    return Number(s);
  }
  return 0;
}

const app = express();
app.set("trust proxy", parseTrustProxy(process.env.TRUST_PROXY));
const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION_ENV = String(process.env.NODE_ENV || "").trim() === "production";
const DEV_FALLBACK_MONGODB_URI = "mongodb://127.0.0.1:27017/CampusSphere";
const MONGODB_URI = String(
  process.env.MONGODB_URI || ""
).trim()
if (!MONGODB_URI){
  throw new Error("MONGODB_URI is missing from environmental variables");
}
const DB_FILE = path.join(__dirname, "data", "database.json");

app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-XSS-Protection", "0");
  res.setHeader("Permissions-Policy", "geolocation=(), camera=(), microphone=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com 'unsafe-inline'; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'self';"
  );

  if (req.secure) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
});

const defaultAllowedOrigins = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:3099",
  "http://127.0.0.1:3099"
];

const configuredOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(",").map(o => o.trim()).filter(Boolean)
  : (IS_PRODUCTION_ENV ? [] : defaultAllowedOrigins);

const allowedCorsHeaders = ["Content-Type", "Authorization", "x-auth-token"];
if (process.env.NODE_ENV === "test") {
  allowedCorsHeaders.push("x-test-rate-limit");
}

const corsOptions = {
  origin: function (origin, callback) {
    // When credentials: true, Origin "null" is strictly disallowed
    if (origin === "null") {
      return callback(new Error("Not allowed by CORS"));
    }
    // Allow same-origin or non-browser/curl requests without Origin header
    if (!origin) return callback(null, true);

    const normalized = origin.toLowerCase();
    // With credentials: true, wildcard '*' is ignored and forbidden by CORS specification
    const isAllowed = configuredOrigins.some(allowed => {
      const a = allowed.toLowerCase();
      if (a === "*") return false; // Ignore wildcard when credentials are true
      return a === normalized;
    });
    if (isAllowed) {
      return callback(null, true);
    }
    return callback(new Error("Not allowed by CORS"));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
  allowedHeaders: allowedCorsHeaders,
  exposedHeaders: ["Retry-After", "RateLimit-Limit", "RateLimit-Remaining", "RateLimit-Reset", "X-Refreshed-Token"]
};

app.use(cors(corsOptions));

// Scoped JSON parser alignment:
// - POST /api/academic/{assignments,notes}: 4 MiB JSON limit (2 MiB decoded attachment limit), parsed after auth/RBAC
// - POST /api/academic/sync: 6 MiB JSON limit (accommodates 5 MiB serialized-payload guard + envelope/whitespace), parsed after auth/RBAC
const SCOPED_UPLOAD_JSON_PATHS = new Set([
  "/api/academic/assignments",
  "/api/academic/notes"
]);
const ACADEMIC_SYNC_JSON_LIMIT = "6mb";
const globalJsonParser = express.json({ limit: "1mb" });
const scopedUploadJsonParser = express.json({ limit: "4mb" });
const academicSyncJsonParser = express.json({ limit: ACADEMIC_SYNC_JSON_LIMIT });

function isScopedUploadPostRequest(req) {
  if (req.method !== "POST") return false;
  const reqPath = String(req.path || "").replace(/\/+$/, "");
  return SCOPED_UPLOAD_JSON_PATHS.has(reqPath);
}

function isAcademicSyncPostRequest(req) {
  if (req.method !== "POST") return false;
  const reqPath = String(req.path || "").replace(/\/+$/, "");
  return reqPath === "/api/academic/sync";
}

// Standard body limit for all other routes (skip global 1 MiB parser only for auth-first scoped upload/sync POST paths)
app.use((req, res, next) => {
  if (isScopedUploadPostRequest(req) || isAcademicSyncPostRequest(req)) return next();
  return globalJsonParser(req, res, next);
});
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// In-memory rate limiter factory with sliding window and automatic cleanup
function normalizeClientIp(rawIp) {
  if (!rawIp || typeof rawIp !== "string") return "unknown";
  let ip = rawIp.trim();
  if (ip.startsWith("::ffff:")) {
    ip = ip.slice(7);
  }
  if (ip === "::1") {
    ip = "127.0.0.1";
  }
  return ip;
}

// Rate Limiter Store Architecture & Store Hook:
// By default, CampusSphere uses an in-memory Map store for sliding window rate limiting.
// NOTE ON PRODUCTION / MULTI-INSTANCE LIMITATIONS:
// In-memory rate limits reset when the server restarts or restarts in cluster mode, and
// limits are not synchronized across multiple load-balanced instances or worker processes.
// For clustered or multi-instance production environments, plug in a distributed store hook
// (such as Redis with ioredis or rate-limit-redis, or a MongoDB collection with TTL index)
// by passing a custom `store` object: { get(key), set(key, record, windowMs), reset(key) }.
function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  maxRequests = 100,
  message = "Too many requests. Please try again later.",
  bypassInTest = false,
  skipSuccessfulRequests = false,
  skip = null,
  store = null // Optional external store hook (e.g., Redis or Mongo-backed)
}) {
  const memoryHits = new Map();
  const effectiveStore = store || {
    get: (key) => memoryHits.get(key),
    set: (key, val) => memoryHits.set(key, val),
    delete: (key) => memoryHits.delete(key),
    entries: () => memoryHits.entries()
  };

  const cleanupTimer = NO_RUNTIME_SIDE_EFFECTS
    ? null
    : setInterval(() => {
        if (store) return; // External store manages its own TTL / eviction
        const now = Date.now();
        for (const [ip, record] of memoryHits.entries()) {
          if (now - record.startTime > windowMs) {
            memoryHits.delete(ip);
          }
        }
      }, Math.min(windowMs, 60000));
  if (cleanupTimer && cleanupTimer.unref) cleanupTimer.unref();

  return function rateLimiter(req, res, next) {
    if (bypassInTest && process.env.NODE_ENV === "test" && !req.headers["x-test-rate-limit"]) {
      return next();
    }

    if (typeof skip === "function" && skip(req)) {
      return next();
    }

    const ip = normalizeClientIp(req.ip || req.socket?.remoteAddress || "unknown");
    const now = Date.now();
    let record = effectiveStore.get(ip);

    if (!record || now - record.startTime > windowMs) {
      record = { count: 1, startTime: now };
      effectiveStore.set(ip, record);
    } else {
      record.count++;
      effectiveStore.set(ip, record);
    }

    const effectiveMax = typeof maxRequests === "function" ? maxRequests(req) : maxRequests;
    const remaining = Math.max(0, effectiveMax - record.count);
    const resetSeconds = Math.ceil((record.startTime + windowMs - now) / 1000);

    res.setHeader("RateLimit-Limit", effectiveMax);
    res.setHeader("RateLimit-Remaining", remaining);
    res.setHeader("RateLimit-Reset", resetSeconds);

    if (record.count > effectiveMax) {
      res.setHeader("Retry-After", resetSeconds);
      return res.status(429).json({
        success: false,
        message,
        retryAfter: resetSeconds
      });
    }

    if (skipSuccessfulRequests) {
      res.on("finish", () => {
        if (res.statusCode < 400 && record && record.count > 0) {
          record.count--;
          if (record.count <= 0) {
            effectiveStore.delete(ip);
          } else {
            effectiveStore.set(ip, record);
          }
        }
      });
    }

    next();
  };
}

const isDev = process.env.NODE_ENV !== "production" && process.env.NODE_ENV !== "test";

// 1. Auth Login Rate Limiter (25 requests per 15 min per IP in prod/test, 100 in dev)
const rateLimitLogin = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: Number(process.env.RATE_LIMIT_LOGIN_MAX || (isDev ? 100 : 25)),
  message: "Too many login attempts. Please try again after 15 minutes.",
  skipSuccessfulRequests: true
});

// 2. User Registration Rate Limiter (30 requests per 15 min per IP)
const rateLimitRegistration = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: Number(process.env.RATE_LIMIT_REGISTER_MAX || (isDev ? 100 : 30)),
  message: "Too many registration attempts. Please try again later.",
  bypassInTest: true
});

// 3. Heavy / Expensive Operations Rate Limiter (60 requests per 15 min per IP)
const rateLimitExpensive = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: Number(process.env.RATE_LIMIT_EXPENSIVE_MAX || (isDev ? 200 : 60)),
  message: "Too many synchronization requests. Please try again later.",
  bypassInTest: true
});

// 4. General API Rate Limiter (300 requests per 15 min per IP in prod/test, 2000 in dev)
// Excludes dedicated auth login endpoint so general background polling,
// divisions sync, or stats traffic never exhausts the login limiter or blocks logins.
const rateLimitApi = createRateLimiter({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  maxRequests: Number(process.env.RATE_LIMIT_MAX || (isDev ? 2000 : 300)),
  message: "Too many requests to the API. Please try again later.",
  bypassInTest: true,
  skip: (req) => {
    const pathStr = req.path || "";
    const origStr = req.originalUrl ? req.originalUrl.split("?")[0] : "";
    return pathStr === "/auth/login" || origStr === "/api/auth/login";
  }
});

// Isolated public directory static serving: guarantees sensitive system files (.env, server.js, package.json)
// are strictly isolated outside the public directory. (Preserves BLOCKED_STATIC_FILES reference for legacy audits)
const BLOCKED_STATIC_FILES = new Set([".env", ".env.example", "server.js", "package.json", "package-lock.json"]);
const PUBLIC_DIR = path.join(__dirname, "public");

// Favicon handler with safe fallback to logo if favicon.ico is not found
app.get("/favicon.ico", (req, res) => {
  const icoPath = path.join(PUBLIC_DIR, "favicon.ico");
  if (fs.existsSync(icoPath)) {
    return res.sendFile(icoPath);
  }
  return res.sendFile(path.join(PUBLIC_DIR, "CampusSphere-logo.png"));
});

// Serve static portal assets and SPA entry with no-cache headers from public/ directory
app.get(["/", "/index.html", "/login", "/login.html", "/signup", "/signup.html"], (req, res) => {
  res.set("Cache-Control", "no-cache, no-store, must-revalidate");
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});
app.get(["/courses", "/courses.html"], (req, res) => {
  res.set("Cache-Control", "no-cache, no-store, must-revalidate");
  res.sendFile(path.join(PUBLIC_DIR, "courses.html"));
});
app.get(["/about", "/about.html"], (req, res) => {
  res.set("Cache-Control", "no-cache, no-store, must-revalidate");
  res.sendFile(path.join(PUBLIC_DIR, "about.html"));
});
app.get(["/head-admin/login", "/head-admin/login.html"], (req, res) => {
  res.set("Cache-Control", "no-cache, no-store, must-revalidate");
  res.sendFile(path.join(PUBLIC_DIR, "head-admin-login.html"));
});
app.get(["/students", "/students.html"], (req, res) => {
  res.redirect("/#students-faculty-count");
});
app.get("/style.css", (req, res) => {
  res.set("Cache-Control", "no-cache, no-store, must-revalidate");
  res.sendFile(path.join(PUBLIC_DIR, "style.css"));
});
app.get("/script.js", (req, res) => {
  res.set("Cache-Control", "no-cache, no-store, must-revalidate");
  res.sendFile(path.join(PUBLIC_DIR, "script.js"));
});
app.get("/bgcode.js", (req, res) => {
  res.set("Cache-Control", "no-cache, no-store, must-revalidate");
  res.sendFile(path.join(PUBLIC_DIR, "bgcode.js"));
});

// Service Worker & PWA Manifest explicit handlers
app.get("/service-worker.js", (req, res) => {
  res.set({
    "Content-Type": "application/javascript; charset=utf-8",
    "Service-Worker-Allowed": "/",
    "Cache-Control": "no-cache, no-store, must-revalidate"
  });
  res.sendFile(path.join(PUBLIC_DIR, "service-worker.js"));
});

app.get(["/manifest.json", "/manifest.webmanifest"], (req, res) => {
  res.set({
    "Content-Type": "application/manifest+json; charset=utf-8",
    "Cache-Control": "no-cache, no-store, must-revalidate"
  });
  res.sendFile(path.join(PUBLIC_DIR, "manifest.json"));
});

// Protect uploads directory against direct unauthenticated static access
app.use("/uploads", (req, res) => {
  res.status(403).json({ success: false, message: "Direct access to uploads directory is forbidden." });
});

// Serve remaining static assets strictly from public/ directory
app.use(express.static(PUBLIC_DIR, { index: false }));


const scryptAsync = promisify(crypto.scrypt);

function hasMongoOperators(obj) {
  if (!obj || typeof obj !== "object") return false;
  for (const key of Object.keys(obj)) {
    if (key.startsWith("$")) return true;
    if (typeof obj[key] === "object" && obj[key] !== null) {
      if (hasMongoOperators(obj[key])) return true;
    }
  }
  return false;
}

function getCourseYearForSemester(sem) {
  if (!sem) return "1st Year";
  const s = String(sem).toLowerCase();
  if (s.includes("1") || s.includes("2")) return "1st Year";
  if (s.includes("3") || s.includes("4")) return "2nd Year";
  if (s.includes("5") || s.includes("6")) return "3rd Year";
  return "1st Year";
}

function sanitizeUser(user, options = {}) {
  if (!user) return null;
  const doc = typeof user.toPublicJSON === "function" ? user.toPublicJSON() : (user.toObject ? user.toObject() : { ...user });
  delete doc.passwordHash;
  delete doc.password;
  delete doc.authToken;
  delete doc.sessionToken;
  delete doc.resetToken;
  delete doc.pendingPushTokenHash;
  delete doc.pendingPushTokenExpiresAt;
  delete doc.__v;
  delete doc._id;

  if (doc.role === "faculty") {
    if (Array.isArray(doc.subjects)) {
      doc.subjects = doc.subjects.map(s => String(s).trim()).filter(Boolean);
    } else if (doc.subject) {
      doc.subjects = [String(doc.subject).trim()];
    } else {
      doc.subjects = [];
    }
    if (!doc.subject && doc.subjects.length > 0) {
      doc.subject = doc.subjects[0];
    } else if (doc.subject && !doc.subjects.includes(doc.subject)) {
      doc.subjects.unshift(doc.subject);
    }
    if (doc.subjectDivisions instanceof Map) {
      doc.subjectDivisions = Object.fromEntries(doc.subjectDivisions);
    } else if (!doc.subjectDivisions || typeof doc.subjectDivisions !== "object") {
      doc.subjectDivisions = {};
    }
  }

  doc.status = getEffectiveAccountStatus(doc);
  doc.exitAcademicYear = doc.exitAcademicYear || "";

  if (options.redactSensitive) {
    delete doc.email;
    delete doc.facultyAllocations;
    delete doc.statusReason;
    delete doc.statusHistory;
    delete doc.statusChangedBy;
    delete doc.statusChangedAt;
    delete doc.registrationSource;
    delete doc.approvalPush;
  }

  if (doc.role === "student") {
    // Section 3.3.3.4: Preserve admission cohort and operational academic context as separate attributes.
    // Zero cross-fallback or fabrication between admissionYear and academicYear.
    doc.admissionYear = doc.admissionYear || "";
    doc.academicYear = doc.academicYear || "";
    const normOp = placementService.normalizeOfficialPlacement(doc);
    if (options.redactSensitive) {
      normOp.updatedBy = "";
    }
    doc.officialPlacement = normOp;
    doc.placementState = doc.placementState || "legacy_verification_required";
  }

  if (doc.role === "faculty") {
    doc.facultyAllocations = Array.isArray(doc.facultyAllocations) ? doc.facultyAllocations : [];
  }

  if (doc.role === "admin" && !options.redactSensitive) {
    doc.isHeadAdmin = placementService.isDesignatedHeadAdmin(doc);
  }

  return doc;
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}


function isValidEmailAddress(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ""));
}

function normalizeUsername(username) {
  return String(username || "").trim();
}

function escapeRegex(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function validRole(role) {
  return ["student", "faculty", "admin"].includes(role);
}

function isValidImageUrl(url) {
  if (url === undefined || url === null || url === "") return true;
  if (typeof url !== "string") return false;
  const s = url.trim();
  if (!s) return true;
  if (/[\u0000-\u001f\u007f]/.test(s)) return false;

  if (/^data:/i.test(s)) {
    // Only validated Base64 PNG/JPEG/WebP within MAX_PROFILE_IMAGE_BYTES decoded size are permitted;
    // SVG, HTML, XML, malformed Base64, and MIME/signature mismatches are strictly rejected.
    return Boolean(parseValidatedImageDataUrl(s, MAX_PROFILE_IMAGE_BYTES));
  }

  if (s.length > MAX_IMAGE_URL_LENGTH) return false;
  if (/^(javascript:|vbscript:)/i.test(s)) return false;
  if (/<[^>]*>|<[a-z/!?]/i.test(s)) return false;
  if (/\.svg(?:$|[?#])/i.test(s)) return false;
  if (/^(https?:\/\/|\/(?!\/)|\.\/)/i.test(s)) return true;
  return false;
}

function containsDangerousHtml(str) {
  if (!str || typeof str !== "string") return false;
  return /<[a-z\/!?[\]]|javascript:|data:text\/html/i.test(str);
}

function stripHtmlTags(str) {
  if (!str || typeof str !== "string") return "";
  return str
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/javascript:/gi, "")
    .trim();
}

function validateUserFields({ name, username, email, role, subject, subjects }) {
  if (!validRole(role)) return "Invalid account role.";
  if (!String(name || "").trim()) return "Full name is required.";
  if (/<[a-z\/!?[\]]/i.test(String(name || ""))) return "Full name cannot contain HTML or script tags.";
  if (String(name).trim().length > 100) return "Full name cannot exceed 100 characters.";
  if (!/^[A-Za-z0-9_.-]{4,30}$/.test(username || "")) return "Username must be 4–30 letters, numbers, dot, dash or underscore.";
  if (role !== "admin" && !isValidEmailAddress(normalizeEmail(email))) return "Enter a valid email address.";
  if (role === "admin" && email && !isValidEmailAddress(normalizeEmail(email))) return "Enter a valid email address.";
  if (role === "faculty") {
    const hasSub = (Array.isArray(subjects) && subjects.length > 0) || Boolean(subject);
    if (!hasSub) return "Please select at least one faculty subject.";
  }
  return "";
}

// Upper bound enforced before scrypt hashing to prevent excessive CPU/memory work
const MAX_PASSWORD_LENGTH = 128;

function validatePasswordStrength(password) {
  if (!password || typeof password !== "string") {
    return "Password is required and must be a string.";
  }
  if (password.length < 10) {
    return "Password must contain at least 10 characters.";
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `Password cannot exceed ${MAX_PASSWORD_LENGTH} characters.`;
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return "Password must contain at least one letter and one number.";
  }
  return null;
}

function createId(role) {
  return `${role}-${crypto.randomBytes(8).toString("hex")}`;
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = await scryptAsync(String(password), salt, 64, {
    N: 16384,
    r: 8,
    p: 1
  });
  return `scrypt$16384$8$1$${salt.toString("base64url")}$${Buffer.from(derived).toString("base64url")}`;
}


async function verifyPassword(password, stored) {
  try {
    const parts = String(stored || "").split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt") return false;
    const [, n, r, p, saltText, hashText] = parts;
    const salt = Buffer.from(saltText, "base64url");
    const expected = Buffer.from(hashText, "base64url");
    const actual = await scryptAsync(String(password), salt, expected.length, {
      N: Number(n), r: Number(r), p: Number(p)
    });
    return crypto.timingSafeEqual(Buffer.from(actual), expected);
  } catch {
    return false;
  }
}

// Session Token Secret Management & Production Validation
const KNOWN_PLACEHOLDER_SECRETS = new Set([
  "replace_with_a_secure_random_32_character_key_in_production",
  "your_super_secret_session_key_replace_in_production",
  "campussphere_session_secret_key_2026_secure",
  "campussphere_dev_session_secret_2026_insecure",
  "secret",
  "password",
  "123456",
  "change_me",
  "changeme",
  "session_secret"
]);

function isPlaceholderOrWeak(secret) {
  if (!secret || typeof secret !== "string") return true;
  const s = secret.trim().toLowerCase();
  if (KNOWN_PLACEHOLDER_SECRETS.has(s)) return true;
  if (s.startsWith("replace_with")) return true;
  if (
    s.includes("placeholder") ||
    s.includes("changeme") ||
    s.includes("change_me") ||
    s === "secret" ||
    s === "password" ||
    s === "session_secret"
  ) {
    return true;
  }
  return false;
}

function validateAuthConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV;
  const isProd = nodeEnv === "production";
  const secret = env.SESSION_SECRET;

  if (isProd) {
    if (!secret || typeof secret !== "string" || !secret.trim()) {
      return {
        valid: false,
        error: "In production (NODE_ENV=production), SESSION_SECRET must be configured with a cryptographically secure key of at least 32 characters."
      };
    }
    const trimmed = secret.trim();
    if (trimmed.length < 32) {
      return {
        valid: false,
        error: "In production (NODE_ENV=production), SESSION_SECRET must contain at least 32 characters and cannot be a common placeholder."
      };
    }
    if (isPlaceholderOrWeak(trimmed)) {
      return {
        valid: false,
        error: "In production (NODE_ENV=production), SESSION_SECRET cannot be a placeholder or start with 'replace_with' or contain 'placeholder', 'changeme', 'secret', or 'password'."
      };
    }
    return { valid: true, secret: trimmed };
  }

  // Non-production (development, test, local, or unset):
  if (secret && typeof secret === "string" && secret.trim()) {
    const trimmed = secret.trim();
    if (trimmed.length >= 32 && !isPlaceholderOrWeak(trimmed)) {
      return { valid: true, secret: trimmed };
    }
    if (nodeEnv === "development" || !nodeEnv) {
      return { valid: true, secret: trimmed };
    }
  }

  // Derive stable dev secret from gitignored .dev-secret when missing or short in development
  const devSecretPath = path.resolve(__dirname, ".dev-secret");
  let devSecret = "";
  if (fs.existsSync(devSecretPath)) {
    try {
      devSecret = fs.readFileSync(devSecretPath, "utf8").trim();
    } catch (_) {}
  }
  if (!devSecret || devSecret.length < 32) {
    devSecret = crypto.randomBytes(32).toString("hex");
    try {
      fs.writeFileSync(devSecretPath, devSecret, { mode: 0o600 });
    } catch (_) {}
  }
  console.warn("[WARNING] SESSION_SECRET is missing or shorter than 32 characters; derived stable dev secret from .dev-secret for local session persistence.");
  return { valid: true, secret: devSecret, generated: true };
}

function isLoopbackHost(hostname) {
  const h = String(hostname || "").trim().toLowerCase().replace(/^\[|\]$/g, "");
  return h === "localhost" || h === "127.0.0.1" || h === "::1" || h === "0.0.0.0";
}

function validateMongoConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV ? String(env.NODE_ENV).trim() : "";
  const isProd = nodeEnv === "production";
  const raw = typeof env.MONGODB_URI === "string" ? env.MONGODB_URI.trim() : "";

  if (!raw) {
    if (isProd) {
      return {
        valid: false,
        host: "(missing)",
        error: "In production (NODE_ENV=production), MONGODB_URI must be explicitly configured and cannot fall back to localhost."
      };
    }
    return { valid: true, host: "127.0.0.1:27017", isFallback: true };
  }

  let parsed;
  try {
    parsed = new URL(raw);
  } catch (_) {
    if (isProd) {
      return { valid: false, host: "(unparseable host)", error: "Invalid MONGODB_URI format." };
    }
    return { valid: true, host: "(unparseable host)", isFallback: false };
  }

  if (isProd && parsed.protocol !== "mongodb:" && parsed.protocol !== "mongodb+srv:") {
    return { valid: false, host: "(invalid protocol)", error: "In production (NODE_ENV=production), MONGODB_URI must use mongodb:// or mongodb+srv://." };
  }

  if (isProd && isLoopbackHost(parsed.hostname)) {
    return {
      valid: false,
      host: "(loopback blocked)",
      error: "In production (NODE_ENV=production), MONGODB_URI cannot point to a localhost/loopback address."
    };
  }

  return { valid: true, host: parsed.host || parsed.hostname || "(unknown)", isFallback: false };
}

function validateCorsConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV ? String(env.NODE_ENV).trim() : "";
  const isProd = nodeEnv === "production";
  const raw = typeof env.CORS_ORIGINS === "string" ? env.CORS_ORIGINS.trim() : "";

  if (!raw) {
    if (isProd) {
      return {
        valid: false,
        origins: [],
        error: "In production (NODE_ENV=production), CORS_ORIGINS must be explicitly configured and cannot fall back to localhost."
      };
    }
    return { valid: true, origins: defaultAllowedOrigins, isFallback: true };
  }

  const origins = raw.split(",").map(o => o.trim()).filter(Boolean);
  if (origins.length === 0) {
    if (isProd) {
      return {
        valid: false,
        origins: [],
        error: "In production (NODE_ENV=production), CORS_ORIGINS must contain at least one valid origin."
      };
    }
    return { valid: true, origins: defaultAllowedOrigins, isFallback: true };
  }

  if (isProd) {
    for (const origin of origins) {
      if (origin === "*" || origin.toLowerCase() === "null") {
        return {
          valid: false,
          origins: [],
          error: "In production (NODE_ENV=production), CORS_ORIGINS cannot contain wildcard '*' or 'null' when credentials are enabled."
        };
      }
      let parsed;
      try {
        parsed = new URL(origin);
      } catch (_) {
        return {
          valid: false,
          origins: [],
          error: "In production (NODE_ENV=production), CORS_ORIGINS contains an invalid origin URL."
        };
      }
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return {
          valid: false,
          origins: [],
          error: "In production (NODE_ENV=production), CORS_ORIGINS must use http:// or https:// origins."
        };
      }
      if (isLoopbackHost(parsed.hostname)) {
        return {
          valid: false,
          origins: [],
          error: "In production (NODE_ENV=production), CORS_ORIGINS cannot include localhost/loopback origins."
        };
      }
    }
  }

  return { valid: true, origins, isFallback: false };
}

function validateStartupConfig(env = process.env, options = { silent: false }) {
  const nodeEnv = env.NODE_ENV ? env.NODE_ENV.trim() : "";
  const isProd = nodeEnv === "production";
  const errors = [];
  const warnings = [];

  // 1. Session Secret
  const authRes = validateAuthConfig(env);
  let sessionSecretStatus = "";
  if (authRes.valid) {
    if (authRes.generated) {
      sessionSecretStatus = "Derived from .dev-secret (development persistence)";
    } else {
      sessionSecretStatus = "Configured & Valid (>= 32 chars)";
    }
  } else {
    sessionSecretStatus = "INVALID / MISSING";
    errors.push(authRes.error);
  }

  // 2. MONGODB_URI (host only — never logs credentials or full URI)
  const mongoRes = validateMongoConfig(env);
  const mongoHost = mongoRes.host;
  if (!mongoRes.valid) {
    errors.push(mongoRes.error);
  }

  // 3. CORS Origins validation & count
  const corsRes = validateCorsConfig(env);
  const corsCount = corsRes.origins.length;
  if (!corsRes.valid) {
    errors.push(corsRes.error);
  }

  // 4. Trust proxy
  const trustProxy = parseTrustProxy(env.TRUST_PROXY);

  // 5. VAPID Keys
  const vapidPresent = Boolean(
    (env.VAPID_PUBLIC_KEY || env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) &&
    env.VAPID_PRIVATE_KEY
  );

  // 6. Upload Directory
  const uploadDir = env.UPLOAD_DIR
    ? path.resolve(env.UPLOAD_DIR)
    : path.resolve(__dirname, "uploads");

  // 7. Head Admin Allowlist Presence (count only — never log usernames)
  const headAdminCount = new Set(
    String(env.HEAD_ADMIN_USERNAMES || "")
      .split(",")
      .map(u => u.trim().toLowerCase())
      .filter(Boolean)
  ).size;

  const summary = {
    NODE_ENV: nodeEnv || "(unset - defaults to development)",
    SESSION_SECRET: sessionSecretStatus,
    MONGODB_HOST: mongoHost,
    CORS_ORIGINS_COUNT: corsCount,
    TRUST_PROXY: trustProxy,
    HEAD_ADMIN_CONFIGURED: headAdminCount > 0 ? `Yes (${headAdminCount} configured)` : "No (fail-closed)",
    VAPID_KEYS_CONFIGURED: vapidPresent ? "Yes" : "No",
    UPLOAD_DIR: uploadDir
  };

  if (!options.silent) {
    console.log("==================================================");
    console.log("           CAMPUSSPHERE STARTUP CONFIG            ");
    console.log("==================================================");
    console.log(` Environment      : ${summary.NODE_ENV}`);
    console.log(` Session Secret   : ${summary.SESSION_SECRET}`);
    console.log(` MongoDB Host     : ${summary.MONGODB_HOST}`);
    console.log(` CORS Origins     : ${summary.CORS_ORIGINS_COUNT} configured`);
    console.log(` Trust Proxy      : ${summary.TRUST_PROXY}`);
    console.log(` Head Admin Users : ${summary.HEAD_ADMIN_CONFIGURED}`);
    console.log(` Push VAPID Keys  : ${summary.VAPID_KEYS_CONFIGURED}`);
    console.log(` Upload Directory : ${summary.UPLOAD_DIR}`);
    console.log("==================================================");
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings, summary };
  }
  return { valid: true, errors: [], warnings, summary };
}

const startupValidation = validateStartupConfig(process.env, { silent: process.env.NODE_ENV === "test" || NO_RUNTIME_SIDE_EFFECTS });
if (!startupValidation.valid) {
  console.error(`[FATAL] ${startupValidation.errors[0] || "Startup configuration validation failed."}`);
  process.exit(1);
}

const authConfigResult = validateAuthConfig();
if (!authConfigResult.valid) {
  console.error(`[FATAL] ${authConfigResult.error}`);
  process.exit(1);
}

const AUTH_SECRET = authConfigResult.secret;

// ============================================================================
// PERSISTENT SERVER-MANAGED SESSIONS (MongoDB-backed HttpOnly Cookies)
// Zero auth secrets stored in browser storage; survives tab/browser/server restarts.
// ============================================================================
const SESSION_COOKIE_NAME = "cs_session";
const _rawMaxAgeDays = Number(process.env.SESSION_MAX_AGE_DAYS || 30);
const SESSION_MAX_AGE_DAYS = Number.isFinite(_rawMaxAgeDays)
  ? Math.min(90, Math.max(1, Math.floor(_rawMaxAgeDays)))
  : 30;
const SESSION_MAX_AGE_MS = SESSION_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
const SESSION_REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000; // Sliding refresh at most once per 24h

function hashSessionId(rawSessionId) {
  return crypto.createHash("sha256").update(String(rawSessionId || "")).digest("hex");
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return cookies;
  const pairs = cookieHeader.split(";");
  for (let i = 0; i < pairs.length; i++) {
    const part = pairs[i];
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (!key) continue;
    let val = part.slice(eqIdx + 1).trim();
    if (val.startsWith('"') && val.endsWith('"')) {
      val = val.slice(1, -1);
    }
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function shouldUseSecureCookie(req) {
  const explicit = String(process.env.SESSION_COOKIE_SECURE || "").trim().toLowerCase();
  if (explicit === "true") return true;
  if (explicit === "false" && !IS_PRODUCTION_ENV) return false;
  if (IS_PRODUCTION_ENV) return true;
  if (req && req.secure) {
    return true;
  }
  return false;
}

function setSessionCookie(req, res, rawSessionId, expiresAt) {
  const maxAgeSec = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawSessionId)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
    `Expires=${expiresAt.toUTCString()}`
  ];
  if (shouldUseSecureCookie(req)) {
    parts.push("Secure");
  }
  res.append("Set-Cookie", parts.join("; "));
}

function clearSessionCookie(req, res) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT"
  ];
  if (shouldUseSecureCookie(req)) {
    parts.push("Secure");
  }
  res.append("Set-Cookie", parts.join("; "));
}

function isTrustedCookieMutationOrigin(req) {
  const method = String(req.method || "GET").toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;

  // Exempt credentialed login endpoint (no pre-existing session needed)
  const reqPath = String(req.path || "").toLowerCase();
  if (reqPath === "/auth/login" || reqPath === "/login") return true;

  const secFetchSite = String(req.headers["sec-fetch-site"] || "").trim().toLowerCase();
  if (secFetchSite === "cross-site") return false;

  const originHeader = String(req.headers["origin"] || "").trim();
  const refererHeader = String(req.headers["referer"] || "").trim();
  const candidate = originHeader || refererHeader;
  if (!candidate) {
    // Allow non-browser clients (no Origin/Referer and not marked cross-site)
    return true;
  }
  if (candidate.toLowerCase() === "null") return false;

  let parsedCandidate;
  try {
    parsedCandidate = new URL(candidate);
  } catch {
    return false;
  }
  const candidateOrigin = parsedCandidate.origin.toLowerCase();
  const candidateHost = parsedCandidate.host.toLowerCase();

  const reqHost = String(req.get("host") || "").trim().toLowerCase();
  if (reqHost && candidateHost === reqHost) return true;

  if (Array.isArray(configuredOrigins)) {
    return configuredOrigins.some(allowed => String(allowed || "").trim().toLowerCase() === candidateOrigin);
  }
  return false;
}

async function createPersistentSession(req, res, user) {
  // Session fixation prevention: delete any prior session cookie attached to this request
  try {
    const cookies = parseCookies(req.headers?.cookie);
    const oldRaw = cookies[SESSION_COOKIE_NAME];
    if (oldRaw) {
      await AuthSession.deleteOne({ sessionIdHash: hashSessionId(oldRaw) });
    }
  } catch (_) {}

  const rawSessionId = crypto.randomBytes(32).toString("base64url");
  const sessionIdHash = hashSessionId(rawSessionId);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_MAX_AGE_MS);
  const userAgent = String(req.headers?.["user-agent"] || "").slice(0, 256);

  await AuthSession.create({
    sessionIdHash,
    userId: String(user.id || ""),
    role: String(user.role || ""),
    username: String(user.username || ""),
    tokenVersion: typeof user.tokenVersion === "number" ? user.tokenVersion : 0,
    userAgent,
    createdAt: now,
    lastActiveAt: now,
    expiresAt
  });

  setSessionCookie(req, res, rawSessionId, expiresAt);
  return { expiresAt };
}

function generateAuthToken(user) {
  if (!user) return "";
  const expiresAt = Date.now() + 12 * 60 * 60 * 1000; // 12 hours
  const tokenVersion = typeof user.tokenVersion === "number" ? user.tokenVersion : 0;
  const data = JSON.stringify({
    id: String(user.id || ""),
    role: String(user.role || ""),
    username: String(user.username || ""),
    tokenVersion,
    exp: expiresAt
  });
  const payload = Buffer.from(data).toString("base64url");
  const sig = crypto.createHmac("sha256", AUTH_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function verifyAuthToken(token) {
  try {
    if (!token || typeof token !== "string") return { error: "malformed" };
    if (!token.includes(".")) return { error: "malformed" };
    const parts = token.split(".");
    if (parts.length !== 2) return { error: "malformed" };
    const [payload, sig] = parts;
    if (!payload || !sig) return { error: "malformed" };
    const expected = crypto.createHmac("sha256", AUTH_SECRET).update(payload).digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return { error: "invalid" };
    let data;
    try {
      data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    } catch {
      return { error: "malformed" };
    }
    if (!data || typeof data !== "object") return { error: "malformed" };
    if (!data.exp || typeof data.exp !== "number" || data.exp < Date.now()) return { error: "expired" };
    if (!data.id || !data.role || !data.username) return { error: "malformed" };
    return {
      id: data.id,
      role: data.role,
      username: data.username,
      tokenVersion: typeof data.tokenVersion === "number" ? data.tokenVersion : 0,
      expiresAt: data.exp
    };
  } catch {
    return { error: "malformed" };
  }
}

function isMongoConnectivityError(err) {
  if (mongoose.connection.readyState !== 1) return true;
  if (!err || typeof err !== "object") return false;
  const name = String(err.name || "");
  const code = String(err.code || "");
  const msg = String(err.message || "");
  if (
    name === "MongoNetworkError" ||
    name === "MongoServerSelectionError" ||
    name === "MongooseServerSelectionError" ||
    name === "MongoNotConnectedError" ||
    name === "MongoTimeoutError" ||
    name === "MongoNetworkTimeoutError" ||
    name === "MongoTopologyClosedError" ||
    name === "MongoWaitQueueTimeoutError"
  ) {
    return true;
  }
  if (
    code === "ECONNREFUSED" ||
    code === "ETIMEDOUT" ||
    code === "ENOTFOUND" ||
    code === "ECONNRESET" ||
    code === "EPIPE"
  ) {
    return true;
  }
  return /buffering timed out|client must be connected|topology is closed|connection .* closed|server selection timed out|failed to connect/i.test(msg);
}

function sendAuthServiceUnavailable(res) {
  return res.status(503).json({
    success: false,
    code: "SERVICE_UNAVAILABLE",
    message: "Authentication service is temporarily unavailable. Please try again shortly."
  });
}

async function authenticateRequest(req, res, next) {
  const authHeader = req.headers["authorization"] || req.headers["x-auth-token"];
  let token = "";
  if (authHeader && String(authHeader).startsWith("Bearer ")) {
    token = String(authHeader).slice(7).trim();
  } else if (authHeader) {
    token = String(authHeader).trim();
  }

  const isAuthExemptPath = req.path === "/auth/login" || req.path === "/login" || req.path === "/auth/session" || req.path === "/auth/logout";

  // 1. Bearer / x-auth-token header takes priority (preserves existing API & test contracts)
  if (!token) {
    // 2. Fallback to persistent HttpOnly session cookie (browser sessions)
    const cookies = parseCookies(req.headers?.cookie);
    const rawSessionId = cookies[SESSION_COOKIE_NAME];
    if (!rawSessionId) {
      req.user = null;
      req.authMethod = "none";
      return next();
    }

    // Fail closed with 503 (never 401 and never clear cookie) when MongoDB is disconnected
    if (mongoose.connection.readyState !== 1) {
      return sendAuthServiceUnavailable(res);
    }

    const sessionIdHash = hashSessionId(rawSessionId);
    try {
      const sessionDoc = await AuthSession.findOne({ sessionIdHash }).lean();
      if (!sessionDoc || !sessionDoc.expiresAt || new Date(sessionDoc.expiresAt).getTime() <= Date.now()) {
        if (sessionDoc) {
          AuthSession.deleteOne({ sessionIdHash }).catch(() => {});
        }
        clearSessionCookie(req, res);
        req.user = null;
        req.authMethod = "none";
        if (isAuthExemptPath) return next();
        return res.status(401).json({ success: false, message: "Your session has expired. Please log in again." });
      }

      const dbUser = await User.findOne({
        id: sessionDoc.userId,
        role: sessionDoc.role
      }).lean();

      if (!dbUser) {
        await AuthSession.deleteOne({ sessionIdHash }).catch(() => {});
        clearSessionCookie(req, res);
        req.user = null;
        req.authMethod = "none";
        if (isAuthExemptPath) return next();
        return res.status(401).json({ success: false, message: "Authenticated user account no longer exists." });
      }

      const expectedVersion = typeof dbUser.tokenVersion === "number" ? dbUser.tokenVersion : 0;
      const providedVersion = typeof sessionDoc.tokenVersion === "number" ? sessionDoc.tokenVersion : 0;
      if (providedVersion !== expectedVersion) {
        if (providedVersion < expectedVersion) {
          await AuthSession.deleteMany({
            userId: dbUser.id,
            $or: [
              { tokenVersion: { $lt: expectedVersion } },
              { tokenVersion: { $exists: false } }
            ]
          }).catch(() => {});
        } else {
          await AuthSession.deleteOne({ sessionIdHash }).catch(() => {});
        }
        clearSessionCookie(req, res);
        req.user = null;
        req.authMethod = "none";
        if (isAuthExemptPath) return next();
        return res.status(401).json({ success: false, message: "Your session has been revoked. Please log in again." });
      }

      const effectiveStatus = getEffectiveAccountStatus(dbUser);
      if (effectiveStatus === "graduated") {
        if (GRADUATED_ARCHIVE_ACCESS === "disabled") {
          await AuthSession.deleteOne({ sessionIdHash }).catch(() => {});
          clearSessionCookie(req, res);
          req.user = null;
          req.authMethod = "none";
          if (isAuthExemptPath) return next();
          return res.status(401).json({
            success: false,
            code: "ACCOUNT_INACTIVE",
            message: "Portal access for graduated accounts is currently disabled."
          });
        }
      } else if (effectiveStatus !== "active") {
        await AuthSession.deleteOne({ sessionIdHash }).catch(() => {});
        clearSessionCookie(req, res);
        req.user = null;
        req.authMethod = "none";
        if (isAuthExemptPath) return next();
        const isPendingFac = dbUser.role === "faculty" && effectiveStatus === "pending";
        const isRejectedFac = dbUser.role === "faculty" && effectiveStatus === "rejected";
        return res.status(401).json({
          success: false,
          code: isPendingFac
            ? "FACULTY_PENDING_APPROVAL"
            : (isRejectedFac ? "FACULTY_REGISTRATION_REJECTED" : "ACCOUNT_INACTIVE"),
          status: effectiveStatus,
          message: isPendingFac
            ? "Your faculty account is pending administrator approval. Please wait for approval before accessing the portal."
            : (isRejectedFac
              ? "Your faculty registration has been rejected by an administrator. Access is denied."
              : "Your account is currently inactive or disabled. Please contact the administrator.")
        });
      }

      // CSRF protection for cookie-authenticated state-changing requests
      if (!isTrustedCookieMutationOrigin(req)) {
        return res.status(403).json({
          success: false,
          code: "CSRF_ORIGIN_REJECTED",
          message: "Cross-site request rejected for security reasons."
        });
      }

      // Sliding expiration refresh (at most once every 24h).
      // Transient refresh failures never invalidate an otherwise valid session.
      const nowMs = Date.now();
      const lastActiveMs = sessionDoc.lastActiveAt ? new Date(sessionDoc.lastActiveAt).getTime() : 0;
      if (!lastActiveMs || (nowMs - lastActiveMs) >= SESSION_REFRESH_INTERVAL_MS) {
        const nextExpiresAt = new Date(nowMs + SESSION_MAX_AGE_MS);
        try {
          const refreshResult = await AuthSession.updateOne(
            { sessionIdHash },
            { $set: { lastActiveAt: new Date(nowMs), expiresAt: nextExpiresAt } }
          );
          if (refreshResult && refreshResult.matchedCount > 0) {
            setSessionCookie(req, res, rawSessionId, nextExpiresAt);
          }
        } catch (refreshErr) {
          console.warn("[AuthSession] Sliding refresh skipped due to transient DB error:", refreshErr && refreshErr.message ? refreshErr.message : String(refreshErr));
        }
      }

      req.user = sanitizeUser(dbUser);
      req.user.status = effectiveStatus;
      req.authMethod = "cookie";
      req.authSessionIdHash = sessionIdHash;
      return next();
    } catch (err) {
      if (isMongoConnectivityError(err)) {
        return sendAuthServiceUnavailable(res);
      }
      return res.status(401).json({ success: false, message: "Authentication validation error." });
    }
  }

  // A Bearer token was supplied; verify it strictly
  const result = verifyAuthToken(token);
  if (result.error) {
    // Exempt login/session/logout endpoints so a stale client-side header does not break them
    if (isAuthExemptPath) {
      req.user = null;
      req.authMethod = "none";
      return next();
    }
    const message = result.error === "expired"
      ? "Authentication token has expired. Please log in again."
      : (result.error === "malformed" ? "Malformed authentication token." : "Invalid authentication token signature.");
    return res.status(401).json({ success: false, message });
  }

  // Fail closed with 503 when MongoDB is disconnected during Bearer user lookup
  if (mongoose.connection.readyState !== 1) {
    return sendAuthServiceUnavailable(res);
  }

  try {
    const dbUser = await User.findOne({
      id: result.id,
      role: result.role,
      $or: [
        { usernameLower: result.username.toLowerCase() },
        { username: new RegExp(`^${escapeRegex(result.username)}$`, "i") }
      ]
    }).lean();
    if (!dbUser) {
      if (isAuthExemptPath) {
        req.user = null;
        req.authMethod = "none";
        return next();
      }
      return res.status(401).json({ success: false, message: "Authenticated user account no longer exists." });
    }

    // Token revocation check
    const expectedVersion = typeof dbUser.tokenVersion === "number" ? dbUser.tokenVersion : 0;
    const providedVersion = typeof result.tokenVersion === "number" ? result.tokenVersion : 0;
    if (providedVersion !== expectedVersion) {
      if (isAuthExemptPath) {
        req.user = null;
        req.authMethod = "none";
        return next();
      }
      return res.status(401).json({ success: false, message: "Authentication token has been revoked. Please log in again." });
    }

    // Lifecycle status gate for active session tokens
    const effectiveStatus = getEffectiveAccountStatus(dbUser);
    if (effectiveStatus === "graduated") {
      if (GRADUATED_ARCHIVE_ACCESS === "disabled") {
        if (isAuthExemptPath) {
          req.user = null;
          req.authMethod = "none";
          return next();
        }
        return res.status(401).json({
          success: false,
          code: "ACCOUNT_INACTIVE",
          message: "Portal access for graduated accounts is currently disabled."
        });
      }
    } else if (effectiveStatus !== "active") {
      if (isAuthExemptPath) {
        req.user = null;
        req.authMethod = "none";
        return next();
      }
      const isPendingFac = dbUser.role === "faculty" && effectiveStatus === "pending";
      const isRejectedFac = dbUser.role === "faculty" && effectiveStatus === "rejected";
      return res.status(401).json({
        success: false,
        code: isPendingFac
          ? "FACULTY_PENDING_APPROVAL"
          : (isRejectedFac ? "FACULTY_REGISTRATION_REJECTED" : "ACCOUNT_INACTIVE"),
        status: effectiveStatus,
        message: isPendingFac
          ? "Your faculty account is pending administrator approval. Please wait for approval before accessing the portal."
          : (isRejectedFac
            ? "Your faculty registration has been rejected by an administrator. Access is denied."
            : "Your account is currently inactive or disabled. Please contact the administrator.")
      });
    }

    // Sliding refresh: if token has < 6 hours remaining, send new token in response header
    if (result.expiresAt && (result.expiresAt - Date.now()) < 6 * 60 * 60 * 1000) {
      try {
        const refreshedToken = generateAuthToken(dbUser);
        res.setHeader("X-Refreshed-Token", refreshedToken);
      } catch (_) {}
    }

    req.user = sanitizeUser(dbUser);
    req.user.status = effectiveStatus;
    req.authMethod = "bearer";
    next();
  } catch (err) {
    if (isMongoConnectivityError(err)) {
      return sendAuthServiceUnavailable(res);
    }
    return res.status(401).json({ success: false, message: "Authentication validation error." });
  }
}

function requireAuth(roles = [], options = {}) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required to access this resource." });
    }
    if (Array.isArray(roles) && roles.length > 0 && !roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: `Access forbidden: Requires ${roles.join(" or ")} role.` });
    }
    if (req.user.role === "student" && getEffectiveAccountStatus(req.user) === "graduated") {
      if (GRADUATED_ARCHIVE_ACCESS === "disabled") {
        return res.status(403).json({
          success: false,
          code: "ACCOUNT_GRADUATED",
          message: "Portal access for graduated accounts is currently disabled."
        });
      }
      const isReadMethod = req.method === "GET" || req.method === "HEAD";
      if (options.requireActive === true || (!isReadMethod && options.allowGraduatedWrite !== true)) {
        return res.status(403).json({
          success: false,
          code: "ARCHIVE_READ_ONLY",
          message: "Graduated student accounts have read-only historical archive access and cannot perform active or write operations."
        });
      }
    }
    next();
  };
}

// Global Mongoose Connection Event Listeners (Single Reconnect & Recovery Strategy)
let isDatabaseInitialized = false;
let databaseInitStatus = "pending"; // "pending" | "initializing" | "ready" | "failed"
let databaseInitError = null;
let databaseIndexReady = false;
let databaseIndexStatus = "unverified"; // "pending" | "unverified" | "verified" | "failed"
let databaseIndexErrors = [];
let databaseIndexWarnings = [];
let isShuttingDown = false;
let initInFlightPromise = null;
let shutdownPromise = null;

function ensureDatabaseInitialized(options = {}) {
  const skipRuntime = NO_RUNTIME_SIDE_EFFECTS && process.env.CAMPUSSPHERE_SKIP_STARTUP === "1";
  if ((skipRuntime && !options.explicit) || isShuttingDown) return Promise.resolve();
  if (initInFlightPromise) return initInFlightPromise;
  initInFlightPromise = initDatabase().finally(() => {
    initInFlightPromise = null;
  });
  return initInFlightPromise;
}

mongoose.connection.on("connected", () => {
  console.log("[MongoDB] Connection established successfully.");
  const skipRuntime = NO_RUNTIME_SIDE_EFFECTS && process.env.CAMPUSSPHERE_SKIP_STARTUP === "1";
  if (!skipRuntime && !isShuttingDown && (databaseInitStatus === "failed" || !isDatabaseInitialized || !databaseIndexReady)) {
    ensureDatabaseInitialized().catch(() => {});
  }
});
mongoose.connection.on("reconnected", () => {
  console.log("[MongoDB] Connection re-established.");
  const skipRuntime = NO_RUNTIME_SIDE_EFFECTS && process.env.CAMPUSSPHERE_SKIP_STARTUP === "1";
  if (!skipRuntime && !isShuttingDown) {
    ensureDatabaseInitialized().catch(() => {});
  }
});
mongoose.connection.on("error", (err) => {
  console.error("[MongoDB] Connection error:", err.message);
});
mongoose.connection.on("disconnected", () => {
  console.warn("[MongoDB] Connection lost. Built-in driver reconnecting...");
  if (!isShuttingDown) {
    isDatabaseInitialized = false;
    databaseIndexReady = false;
    databaseIndexStatus = "unverified";
    databaseInitStatus = "failed";
    databaseInitError = "MongoDB connection lost.";
  }
});

const CRITICAL_INDEX_MODELS = [
  { name: "Attendance", model: Attendance },
  { name: "AcademicYear", model: AcademicYear },
  { name: "AuthSession", model: AuthSession, requiredIndexes: [{ key: { userId: 1, expiresAt: 1 } }] },
  { name: "Timetable", model: Timetable },
  { name: "Mark", model: Mark },
  { name: "StudentAdvancementRequest", model: StudentAdvancementRequest },
  { name: "ProgressionBatch", model: ProgressionBatch },
  { name: "User", model: User },
  { name: "Syllabus", model: Syllabus },
  { name: "StudentLifecycleLedger", model: StudentLifecycleLedger },
  { name: "PushSubscription", model: PushSubscription },
  { name: "AcademicStore", model: AcademicStore }
];

function canonicalIndexKeyString(keyObj) {
  if (!keyObj || typeof keyObj !== "object") return "";
  return JSON.stringify(Object.entries(keyObj).map(([k, v]) => [k, v]));
}

function getExpectedCriticalIndexes(Model) {
  const expected = [];
  const seenKeys = new Set();

  if (Model.schema && typeof Model.schema.eachPath === "function") {
    Model.schema.eachPath((pathname, schemaType) => {
      if (schemaType && schemaType.options && schemaType.options.unique) {
        const keySpec = { [pathname]: 1 };
        const sig = `${canonicalIndexKeyString(keySpec)}|1||`;
        if (!seenKeys.has(sig)) {
          seenKeys.add(sig);
          expected.push({ key: keySpec, unique: true, partialFilterExpression: null, expireAfterSeconds: null });
        }
      }
    });
  }

  if (Model.schema && typeof Model.schema.indexes === "function") {
    for (const [keySpec, opts] of Model.schema.indexes()) {
      const unique = Boolean(opts && opts.unique);
      const partial = opts && opts.partialFilterExpression ? opts.partialFilterExpression : null;
      const expireAfterSeconds = (opts && typeof opts.expireAfterSeconds === "number") ? opts.expireAfterSeconds : null;
      const sig = `${canonicalIndexKeyString(keySpec)}|${unique ? "1" : "0"}|${partial ? JSON.stringify(partial) : ""}|${expireAfterSeconds === null ? "" : expireAfterSeconds}`;
      if (!seenKeys.has(sig)) {
        seenKeys.add(sig);
        expected.push({ key: keySpec, unique, partialFilterExpression: partial, expireAfterSeconds });
      }
    }
  }
  return expected;
}

/**
 * Strictly read-only startup index verification (PRA-2-B).
 * Never calls syncIndexes(), createIndexes(), or dropIndex().
 */
async function verifyDatabaseIndexesReadOnly() {
  const errors = [];
  const warnings = [];
  let hasMissingOrUnverified = false;
  let hasFatalFailure = false;

  if (mongoose.connection.readyState !== 1) {
    return {
      ready: false,
      status: "unverified",
      errors: ["MongoDB connection is not open; index readiness unverified."],
      warnings: []
    };
  }

  for (const target of CRITICAL_INDEX_MODELS) {
    try {
      const liveIndexes = await target.model.collection.listIndexes().toArray();
      const expected = getExpectedCriticalIndexes(target.model);
      const explicitRequired = Array.isArray(target.requiredIndexes) ? target.requiredIndexes : [];

      for (const exp of expected) {
        const expKeySig = canonicalIndexKeyString(exp.key);
        const isExplicit = explicitRequired.some(reqIdx => canonicalIndexKeyString(reqIdx.key) === expKeySig);
        if (!exp.unique && !exp.partialFilterExpression && exp.expireAfterSeconds === null && !isExplicit) continue;
        const match = liveIndexes.find(live => {
          if (canonicalIndexKeyString(live.key) !== expKeySig) return false;
          if (exp.unique && !live.unique) return false;
          if (exp.partialFilterExpression && !live.partialFilterExpression) return false;
          if (exp.expireAfterSeconds !== null && live.expireAfterSeconds !== exp.expireAfterSeconds) return false;
          return true;
        });
        if (!match) {
          hasMissingOrUnverified = true;
          const details = [];
          if (exp.unique) details.push("unique");
          if (exp.expireAfterSeconds !== null) details.push(`expireAfterSeconds: ${exp.expireAfterSeconds}`);
          errors.push(`${target.name} missing required index on ${expKeySig}${details.length ? ` (${details.join(", ")})` : ""}`);
        }
      }

      const expectedKeySigs = new Set([
        canonicalIndexKeyString({ _id: 1 }),
        ...expected.map(e => canonicalIndexKeyString(e.key))
      ]);
      for (const live of liveIndexes) {
        const liveSig = canonicalIndexKeyString(live.key);
        if (!expectedKeySigs.has(liveSig)) {
          const uniqueLabel = live.unique ? ", unique" : "";
          warnings.push(`${target.name} contains out-of-schema index '${live.name}' (${liveSig}${uniqueLabel}) — preserved without automatic drop.`);
        }
      }
    } catch (idxErr) {
      const msg = idxErr && (idxErr.code === 26 || idxErr.codeName === "NamespaceNotFound" || /ns does not exist/i.test(idxErr.message || ""))
        ? `${target.name} collection does not exist yet; required indexes unverified.`
        : `${target.name} index inspection failed: ${idxErr.message || String(idxErr)}`;
      if (idxErr && (idxErr.code === 26 || idxErr.codeName === "NamespaceNotFound" || /ns does not exist/i.test(idxErr.message || ""))) {
        hasMissingOrUnverified = true;
      } else {
        hasFatalFailure = true;
      }
      errors.push(msg);
    }
  }

  // Read-only duplicate username collision audit (never mutates indexes)
  try {
    const collisions = await User.aggregate([
      {
        $group: {
          _id: { $toLower: "$username" },
          count: { $sum: 1 },
          variants: { $push: "$username" }
        }
      },
      { $match: { count: { $gt: 1 } } }
    ]);
    if (collisions.length > 0) {
      hasFatalFailure = true;
      const collisionList = collisions
        .map(c => `"${c._id}" (found: ${c.variants.join(", ")})`)
        .join("; ");
      errors.push(`Case-insensitive username collisions detected: ${collisionList}`);
    }
  } catch (aggErr) {
    hasFatalFailure = true;
    errors.push(`User collision inspection failed: ${aggErr.message || String(aggErr)}`);
  }

  const ready = errors.length === 0;
  const status = ready ? "verified" : (hasFatalFailure ? "failed" : (hasMissingOrUnverified ? "unverified" : "failed"));
  return { ready, status, errors, warnings };
}

// Connect to MongoDB & Seed Initial Accounts
async function initDatabase() {
  if (isShuttingDown) return;
  isDatabaseInitialized = false;
  databaseInitStatus = "initializing";
  databaseInitError = null;
  databaseIndexReady = false;
  databaseIndexStatus = "pending";
  databaseIndexErrors = [];
  databaseIndexWarnings = [];

  try {
    let targetDbName = "CampusSphere";
    try {
      const parsedPath = new URL(MONGODB_URI).pathname.replace(/^\//, "").split("?")[0];
      if (parsedPath) targetDbName = parsedPath;
    } catch (_) {}

    const isProdEnv = process.env.NODE_ENV === "production";
    const disableAutoIndex = isProdEnv || process.env.CAMPUSSPHERE_DISABLE_AUTO_INDEX === "1";

    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(MONGODB_URI, {
        dbName: targetDbName,
        serverSelectionTimeoutMS: 5000,
        autoIndex: !disableAutoIndex
      });
      console.log("Connected to MongoDB successfully.");
    } else if (mongoose.connection.readyState === 2) {
      await new Promise(resolve => mongoose.connection.once("open", resolve));
    }

    // In non-production isolated environments with autoIndex enabled, wait for Mongoose's
    // non-destructive createIndexes() before read-only verification. Never call syncIndexes()!
    if (!disableAutoIndex && process.env.CAMPUSSPHERE_VERIFY_INDEXES_ONLY !== "1") {
      for (const target of CRITICAL_INDEX_MODELS) {
        try {
          if (typeof target.model.init === "function") {
            await target.model.init();
          }
        } catch (initErr) {
          const msg = `${target.name} non-destructive index init failed: ${initErr.message || String(initErr)}`;
          console.error(`[INIT INDEX ERROR] ${msg}`);
          databaseIndexErrors.push(msg);
        }
      }
    }

    // ADI-03: Startup database.json auto-migration is strictly opt-in (disabled by default to avoid seeding sanitized/test accounts)
    const userCount = await User.countDocuments();
    if (userCount === 0 && !isProdEnv) {
      if (process.env.CAMPUSSPHERE_ENABLE_JSON_AUTO_MIGRATION === "true") {
        console.log("No users found in MongoDB. Checking local database.json for opt-in migration...");
        if (fs.existsSync(DB_FILE)) {
          try {
            const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
            const users = Array.isArray(parsed?.users) ? parsed.users : [];
            if (users.length > 0) {
              for (const u of users) {
                await User.updateOne({ id: u.id }, { $set: u }, { upsert: true });
              }
              console.log(`Migrated ${users.length} users from data/database.json into MongoDB.`);
            }
          } catch (e) {
            console.error("Auto-migration error:", e.message);
          }
        }
      } else {
        console.log("[INIT] Skipping database.json auto-migration (set CAMPUSSPHERE_ENABLE_JSON_AUTO_MIGRATION=true to opt in).");
      }
    }

    // Idempotent backfill of usernameLower for all users missing the field
    try {
      const usersNeedingBackfill = await User.find({
        $or: [
          { usernameLower: { $exists: false } },
          { usernameLower: "" },
          { usernameLower: null }
        ]
      });
      for (const u of usersNeedingBackfill) {
        if (u.username) {
          await User.updateOne(
            { _id: u._id },
            { $set: { usernameLower: String(u.username).trim().toLowerCase() } }
          );
        }
      }
    } catch (backfillErr) {
      console.warn("[WARNING] Failed usernameLower backfill check:", backfillErr.message);
    }

    // Read-only index & collision verification (never calls syncIndexes or drops any index)
    const idxReport = await verifyDatabaseIndexesReadOnly();
    databaseIndexWarnings = idxReport.warnings;
    if (idxReport.warnings.length > 0) {
      idxReport.warnings.forEach(w => console.warn(`[INDEX REVIEW NOTICE] ${w}`));
    }
    if (idxReport.errors.length > 0) {
      databaseIndexErrors.push(...idxReport.errors);
    }
    databaseIndexStatus = idxReport.errors.length > 0 && idxReport.status === "verified" ? "failed" : idxReport.status;

    // AcademicStore size threshold check (8 MB startup warning)
    try {
      const currentStore = await AcademicStore.findOne({ storeKey: "default_academic_store" }).lean();
      if (currentStore) {
        const storeBytes = Buffer.byteLength(JSON.stringify(currentStore), "utf8");
        const storeMb = (storeBytes / (1024 * 1024)).toFixed(2);
        if (storeBytes >= 8 * 1024 * 1024) {
          console.warn(`[WARNING] AcademicStore document size is ${storeMb} MB (exceeds 8 MB warning threshold). Consider archiving old semester data.`);
        }
      }
    } catch (_) {}

    // Ensure administrator account exists or provision securely
    const adminExists = await User.findOne({ role: "admin" });
    if (!adminExists) {
      const isProd = process.env.NODE_ENV === "production";
      const isExplicitDev = process.env.NODE_ENV === "development";
      if (isExplicitDev) {
        // Development mode: seed development admin account for local workflows and testing
        const adminPasswordHash = await hashPassword("admin@123");
        await User.create({
          id: "admin-001",
          role: "admin",
          name: "Administrator",
          username: "admin",
          usernameLower: "admin",
          email: "admin@campussphere.edu",
          passwordHash: adminPasswordHash,
          tokenVersion: 0
        });
        console.log("Default development admin account created in MongoDB (admin / admin@123).");
      } else {
        // Production mode: NEVER create a default account with admin@123
        const bootstrapPassword = process.env.ADMIN_BOOTSTRAP_PASSWORD;
        if (bootstrapPassword && typeof bootstrapPassword === "string" && bootstrapPassword.trim()) {
          const trimmedPass = bootstrapPassword.trim();
          if (trimmedPass.length < 12 || trimmedPass === "admin@123" || trimmedPass.toLowerCase() === "password") {
            console.error("[FATAL] In production, ADMIN_BOOTSTRAP_PASSWORD must contain at least 12 characters and cannot be a common placeholder.");
            process.exit(1);
          }
          const bootstrapUsername = (process.env.ADMIN_BOOTSTRAP_USERNAME || "admin").trim();
          const bootstrapEmail = (process.env.ADMIN_BOOTSTRAP_EMAIL || "admin@campussphere.edu").trim();
          const adminPasswordHash = await hashPassword(trimmedPass);
          await User.create({
            id: `admin-${crypto.randomBytes(4).toString("hex")}`,
            role: "admin",
            name: "Production Administrator",
            username: bootstrapUsername,
            email: bootstrapEmail,
            passwordHash: adminPasswordHash
          });
          console.log("[SECURITY] Initial production administrator account provisioned from ADMIN_BOOTSTRAP_PASSWORD. Please remove ADMIN_BOOTSTRAP_PASSWORD from your environment once initial access is verified.");
        } else {
          console.warn("[SECURITY WARNING] No administrator account found in MongoDB. In production, configure ADMIN_BOOTSTRAP_PASSWORD to initialize the administrator, or seed an admin account via a secure administrative script.");
        }
      }
    }

    // Startup does not run full-store write-through synchronization across collections
    // (explicit synchronization runs strictly via authorized transactional POST /api/academic/sync).
    try {
      await getCachedUserCounts(true);
    } catch (_) {}
    if (!isProdEnv && process.env.NODE_ENV !== "test") {
      try {
        await fileSyncService.syncFromMongoToFiles();
      } catch (fsErr) {
        console.warn("[FileSync] Initial sync warning:", fsErr.message);
      }
    }

    databaseIndexReady = mongoose.connection.readyState === 1 && databaseIndexErrors.length === 0 && databaseIndexStatus === "verified";
    if (!databaseIndexReady) {
      databaseInitStatus = "failed";
      isDatabaseInitialized = false;
      if (databaseIndexStatus === "pending" || databaseIndexStatus === "verified") {
        databaseIndexStatus = "unverified";
      }
      databaseInitError = databaseIndexErrors.join("; ") || "Required database indexes are unverified.";
      console.error("[INIT] Startup initialization failed index readiness (server stays up in 503 unready state without dropping/modifying indexes):", databaseInitError);
    } else {
      databaseInitStatus = "ready";
      isDatabaseInitialized = true;
      databaseInitError = null;
    }
  } catch (error) {
    isDatabaseInitialized = false;
    databaseInitStatus = "failed";
    databaseIndexReady = false;
    databaseIndexStatus = "failed";
    databaseInitError = error.message || String(error);
    console.error("MongoDB Initialization Error:", error.message);
    if (process.env.NODE_ENV === "production") {
      console.error("[FATAL] MongoDB initialization failed in production environment; readiness probes will fail closed (503) until recovery.");
    } else {
      console.log("Note: Please make sure MongoDB is running locally or set MONGODB_URI in your .env file.");
    }
  }
}

if (!NO_RUNTIME_SIDE_EFFECTS) {
  ensureDatabaseInitialized();
}

// --- API Endpoints ---

// General API rate limiter for all /api endpoints
app.use("/api", rateLimitApi);

app.use("/api", (req, res, next) => {
  if (req.path === "/status" || req.path === "/health") return next();
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      success: false,
      message: "Database connection error. Please check your MongoDB status or network access whitelist."
    });
  }
  next();
});

// Authenticate all /api requests (attaches req.user if a valid token is provided)
app.use("/api", authenticateRequest);

function getReadinessSnapshot() {
  if (isShuttingDown) {
    return { ready: false, status: "failed", httpStatus: 503 };
  }
  const readyState = mongoose.connection.readyState;
  const isConnected = readyState === 1;
  const effectiveReady =
    isConnected &&
    databaseInitStatus === "ready" &&
    isDatabaseInitialized &&
    databaseIndexReady;

  if (effectiveReady) {
    return { ready: true, status: "ready", httpStatus: 200 };
  }

  const isInitializing =
    databaseInitStatus !== "failed" &&
    readyState !== 0 &&
    readyState !== 3 &&
    (readyState === 2 || databaseInitStatus === "initializing" || databaseInitStatus === "pending");

  return {
    ready: false,
    status: isInitializing ? "initializing" : "failed",
    httpStatus: 503
  };
}

app.get("/api/status", (req, res) => {
  const snap = getReadinessSnapshot();
  res.status(snap.httpStatus).json({
    success: snap.ready,
    message: snap.ready ? "CampusSphere backend is running." : "CampusSphere backend is not ready.",
    status: snap.status,
    ready: snap.ready
  });
});

app.get("/api/health", (req, res) => {
  const snap = getReadinessSnapshot();
  res.status(snap.httpStatus).json({
    success: snap.ready,
    status: snap.status,
    ready: snap.ready
  });
});

// Admin-only database & index diagnostic endpoint (full diagnostics logged server-side; never public)
app.get("/api/admin/diagnostics/database", requireAuth(["admin"]), (req, res) => {
  const states = ["disconnected", "connected", "connecting", "disconnecting"];
  const dbState = states[mongoose.connection.readyState] || "unknown";
  const snap = getReadinessSnapshot();
  res.json({
    success: true,
    database: "MongoDB",
    databaseState: dbState,
    initStatus: databaseInitStatus,
    initialized: isDatabaseInitialized,
    indexReady: databaseIndexReady,
    indexStatus: databaseIndexStatus,
    ready: snap.ready,
    initError: databaseInitError,
    indexErrors: databaseIndexErrors,
    indexWarnings: databaseIndexWarnings
  });
});

let userCountsCache = {
  data: null,
  expiresAt: 0
};
let userCountsInFlight = null;

function invalidateUserCountsCache() {
  userCountsCache.expiresAt = 0;
}

async function getCachedUserCounts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && userCountsCache.data && userCountsCache.expiresAt > now) {
    return userCountsCache.data;
  }
  if (!forceRefresh && userCountsInFlight) {
    return userCountsInFlight;
  }

  const run = (async () => {
    try {
      const [activeStudents, activeFaculty, activeAdmins, activeTotal, totalStudents, totalFaculty, totalAll] = await Promise.all([
        User.countDocuments({ role: "student", ...ACTIVE_STATUS_FILTER }),
        User.countDocuments({ role: "faculty", ...ACTIVE_STATUS_FILTER }),
        User.countDocuments({ role: "admin", ...ACTIVE_STATUS_FILTER }),
        User.countDocuments({ ...ACTIVE_STATUS_FILTER }),
        User.countDocuments({ role: "student" }),
        User.countDocuments({ role: "faculty" }),
        User.countDocuments({})
      ]);
      userCountsCache.data = {
        students: activeStudents,
        faculty: activeFaculty,
        total: activeTotal,
        activeStudents,
        activeFaculty,
        activeAdmins,
        activeTotal,
        totalStudents,
        totalFaculty,
        totalAll
      };
      userCountsCache.expiresAt = Date.now() + 30000; // 30s TTL cache for ultra-fast <1ms responses
      return userCountsCache.data;
    } catch (err) {
      if (userCountsCache.data) return userCountsCache.data;
      throw err;
    } finally {
      if (userCountsInFlight === run) {
        userCountsInFlight = null;
      }
    }
  })();

  if (!forceRefresh) {
    userCountsInFlight = run;
  }
  return run;
}

let academicOverviewCache = {
  data: null,
  expiresAt: 0
};
let academicOverviewInFlight = null;

function invalidateAcademicOverviewCache() {
  academicOverviewCache.expiresAt = 0;
}

async function getCachedAcademicOverview(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && academicOverviewCache.data && academicOverviewCache.expiresAt > now) {
    return academicOverviewCache.data;
  }
  if (!forceRefresh && academicOverviewInFlight) {
    return academicOverviewInFlight;
  }

  const run = (async () => {
    const semesterKeys = new Map(); // lowercase -> canonical display label
    const yearKeys = new Map();     // lowercase -> canonical display label
    let usedStore = false;
    let usedActiveYear = false;

    const addSemester = (val) => {
      const clean = String(val || "").trim();
      if (!clean) return;
      const lower = clean.toLowerCase();
      if (!semesterKeys.has(lower)) semesterKeys.set(lower, clean);
    };

    const addYear = (val) => {
      const clean = String(val || "").trim();
      if (!clean) return;
      const lower = clean.toLowerCase();
      if (!yearKeys.has(lower)) yearKeys.set(lower, clean);
    };

    // Query both authoritative sources in parallel:
    // 1. AcademicStore.subjects / divisions represents the full institutional curriculum catalog
    //    (not limited to a single operational odd/even cycle).
    // 2. Active AcademicYear.semesterConfiguration supplements/confirms configured semesters & years
    //    without allowing a partial operational cycle (e.g., odd-only) to shrink curriculum totals.
    const [storeResult, activeYearResult] = await Promise.allSettled([
      AcademicStore.findOne({ storeKey: "default_academic_store" })
        .select("subjects.id subjects.semester divisions")
        .lean(),
      academicYearService.getActiveAcademicYear()
    ]);

    let subjectsCount = null;
    let divisionsCount = null;
    const subjectIds = new Set();
    let divisionSectionsCount = 0;

    if (storeResult.status === "fulfilled" && storeResult.value) {
      const store = storeResult.value;
      if (Array.isArray(store.subjects)) {
        for (const sub of store.subjects) {
          if (!sub || typeof sub !== "object") continue;
          const cleanId = typeof sub.id === "string" ? sub.id.trim().toLowerCase() : "";
          if (cleanId) {
            subjectIds.add(cleanId);
          }
          if (sub.semester) addSemester(sub.semester);
        }
        if (subjectIds.size > 0) {
          subjectsCount = subjectIds.size;
          usedStore = true;
        }
        if (semesterKeys.size > 0) usedStore = true;
      }
      if (store.divisions && typeof store.divisions === "object" && !Array.isArray(store.divisions)) {
        for (const [key, list] of Object.entries(store.divisions)) {
          const cleanYear = String(key || "").trim();
          if (!cleanYear) continue;
          addYear(cleanYear);
          usedStore = true;
          if (!Array.isArray(list)) continue;
          const yearDivisions = new Set();
          for (const item of list) {
            const cleanDiv = typeof item === "string" ? item.trim().toLowerCase() : "";
            if (cleanDiv) yearDivisions.add(cleanDiv);
          }
          divisionSectionsCount += yearDivisions.size;
        }
        if (divisionSectionsCount > 0) {
          divisionsCount = divisionSectionsCount;
        }
      }
    }

    if (activeYearResult.status === "fulfilled" && activeYearResult.value) {
      const semConfig = Array.isArray(activeYearResult.value.semesterConfiguration)
        ? activeYearResult.value.semesterConfiguration
        : [];
      for (const item of semConfig) {
        if (!item || typeof item !== "object") continue;
        if (item.semester) {
          addSemester(item.semester);
          usedActiveYear = true;
        }
        if (item.courseYear) {
          addYear(item.courseYear);
          usedActiveYear = true;
        }
      }
    }

    // If semesters are configured in AcademicStore.subjects without divisions keys,
    // infer programme years strictly from canonical User.BCA_YEAR_TO_SEMESTERS mapping.
    if (yearKeys.size === 0 && semesterKeys.size > 0 && User.BCA_YEAR_TO_SEMESTERS) {
      for (const [yr, sems] of Object.entries(User.BCA_YEAR_TO_SEMESTERS)) {
        if (Array.isArray(sems) && sems.some(s => semesterKeys.has(String(s).trim().toLowerCase()))) {
          addYear(yr);
        }
      }
    }

    const semesterCount = semesterKeys.size > 0 ? semesterKeys.size : null;
    const programmeYears = yearKeys.size > 0 ? yearKeys.size : null;
    const source = (usedStore && usedActiveYear)
      ? "academic_store_and_active_year"
      : (usedStore ? "academic_store" : (usedActiveYear ? "active_academic_year" : "unconfigured"));

    const overview = {
      programmeYears,
      semesterCount,
      subjectsCount,
      divisionsCount,
      programmeDurationLabel: programmeYears ? `${programmeYears}-Year Degree` : null,
      semesterCountLabel: semesterCount ? `${semesterCount} ${semesterCount === 1 ? "Semester" : "Semesters"}` : null,
      source
    };
    if (storeResult.status === "fulfilled" && activeYearResult.status === "fulfilled") {
      academicOverviewCache.data = overview;
      academicOverviewCache.expiresAt = Date.now() + 30000;
    }
    return overview;
  })().finally(() => {
    if (academicOverviewInFlight === run) {
      academicOverviewInFlight = null;
    }
  });

  if (!forceRefresh) {
    academicOverviewInFlight = run;
  }
  return run;
}

app.get(["/api/stats/counts", "/api/users/counts"], async (req, res) => {
  res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  try {
    const forceFresh = req.query.fresh === "1";
    const [counts, overview] = await Promise.all([
      getCachedUserCounts(forceFresh),
      getCachedAcademicOverview(forceFresh)
    ]);
    res.json({
      success: true,
      students: counts.students,
      faculty: counts.faculty,
      total: counts.total,
      activeStudents: counts.activeStudents,
      activeFaculty: counts.activeFaculty,
      activeAdmins: counts.activeAdmins,
      activeTotal: counts.activeTotal,
      totalStudents: counts.totalStudents,
      totalFaculty: counts.totalFaculty,
      totalAll: counts.totalAll,
      programmeYears: overview.programmeYears,
      semesterCount: overview.semesterCount,
      subjectsCount: overview.subjectsCount,
      divisionsCount: overview.divisionsCount,
      programmeDurationLabel: overview.programmeDurationLabel,
      semesterCountLabel: overview.semesterCountLabel,
      academicOverviewSource: overview.source
    });
  } catch (error) {
    console.error("Stats count query error:", error);
    res.status(500).json({ success: false, message: "Unable to retrieve user counts." });
  }
});

app.get(["/api/students/count", "/api/users/count"], async (req, res) => {
  res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  try {
    const role = req.query.role || "student";
    const includeInactive = req.query.includeInactive === "true";
    const counts = await getCachedUserCounts(req.query.fresh === "1");
    const count = includeInactive
      ? (role === "all" ? counts.totalAll : (role === "faculty" ? counts.totalFaculty : counts.totalStudents))
      : (role === "all" ? counts.total : (role === "faculty" ? counts.faculty : counts.students));
    res.json({ success: true, count, role, activeOnly: !includeInactive });
  } catch (error) {
    console.error("Student count query error:", error);
    res.status(500).json({ success: false, message: "Unable to retrieve student count." });
  }
});

app.get("/api/users/public", async (req, res) => {
  try {
    if (req.user) {
      if (req.user.role === "admin") {
        const statusParam = typeof req.query.status === "string" ? stripHtmlTags(req.query.status).trim().toLowerCase() : "";
        let adminQuery = {};
        if (statusParam === "active") {
          adminQuery = { ...ACTIVE_STATUS_FILTER };
        } else if (statusParam === "archived" || statusParam === "inactive_all") {
          adminQuery = { status: { $exists: true, $nin: ["active", "", null] } };
        } else if (statusParam && statusParam !== "all" && User.ALL_ACCOUNT_STATUSES.includes(statusParam)) {
          adminQuery = { status: statusParam };
        }
        const users = await User.find(adminQuery).select("-passwordHash -__v").limit(500).lean();
        return res.json({
          success: true,
          users: users.map(u => sanitizeUser(u))
        });
      }

      if (req.user.role === "faculty") {
        // Faculty receives ONLY active students and active faculty peers (non-active excluded from operational rosters)
        const [students, facultySelf, otherFaculty] = await Promise.all([
          User.find({ role: "student", ...ACTIVE_STATUS_FILTER }).select("-passwordHash -__v").limit(500).lean(),
          User.findOne({ id: req.user.id, role: "faculty" }).select("-passwordHash -__v").lean(),
          User.find({ role: "faculty", id: { $ne: req.user.id }, ...ACTIVE_STATUS_FILTER }).select("-passwordHash -__v").limit(100).lean()
        ]);

        const safeStudents = students.map(s => sanitizeUser(s, { redactSensitive: true }));
        const safeSelf = facultySelf ? [sanitizeUser(facultySelf)] : [sanitizeUser(req.user)];
        const safeOtherFaculty = otherFaculty.map(f => sanitizeUser(f, { redactSensitive: true }));

        return res.json({
          success: true,
          users: [...safeStudents, ...safeSelf, ...safeOtherFaculty]
        });
      }

      if (req.user.role === "student") {
        // Students only receive their own profile. No directory of other students, faculty, or admin is exposed.
        const selfUser = await User.findOne({ id: req.user.id, role: "student" }).lean();
        return res.json({
          success: true,
          users: [sanitizeUser(selfUser || req.user)]
        });
      }
    }

    // Unauthenticated public request: return empty list to protect directory privacy
    res.json({
      success: true,
      users: []
    });
  } catch (error) {
    console.error("Get users error:", error);
    res.status(500).json({ success: false, message: "Unable to fetch users." });
  }
});

app.get("/api/users/:role/:username", requireAuth(), async (req, res) => {
  try {
    const { role, username } = req.params;
    const targetRole = String(role || "").trim().toLowerCase();
    if (!validRole(targetRole)) {
      return res.status(400).json({ success: false, message: "Invalid account role." });
    }

    const decodedUsername = normalizeUsername(decodeURIComponent(username || ""));
    if (!decodedUsername || !/^[A-Za-z0-9_.-]{1,50}$/.test(decodedUsername)) {
      return res.status(400).json({ success: false, message: "Invalid username format." });
    }

    const isSelf = req.user.username.toLowerCase() === decodedUsername.toLowerCase() && req.user.role === targetRole;
    const isAdmin = req.user.role === "admin";
    const isFaculty = req.user.role === "faculty";

    // Strict RBAC and IDOR protection:
    // 1. Students can ONLY view their own profile.
    if (req.user.role === "student" && !isSelf) {
      return res.status(403).json({ success: false, message: "Forbidden: Students may only view their own profile." });
    }

    // 2. Faculty can view their own profile and students, but NEVER other faculty or admin accounts.
    if (isFaculty && !isSelf) {
      if (targetRole !== "student") {
        return res.status(403).json({ success: false, message: `Forbidden: Faculty cannot access ${targetRole} profiles.` });
      }
    }

    const user = await User.findOne({
      role: targetRole,
      username: new RegExp(`^${escapeRegex(decodedUsername)}$`, "i")
    });
    if (!user) return res.status(404).json({ success: false, message: "User not found." });

    // Privacy protection: Redact email if faculty viewing a student
    const redactSensitive = !isSelf && !isAdmin;
    res.json({ success: true, user: sanitizeUser(user, { redactSensitive }) });
  } catch (error) {
    console.error("Get single user error:", error);
    res.status(500).json({ success: false, message: "Unable to fetch user." });
  }
});

app.post("/api/users/migrate", rateLimitExpensive, requireAuth(["admin"]), async (req, res) => {
  try {
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "Invalid request: MongoDB operators not allowed." });
    }
    const incoming = req.body?.users;
    if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) {
      return res.status(400).json({ success: false, message: "Invalid migration data." });
    }

    // PRA-2-A: Administrator accounts cannot be created or overwritten via legacy migration payloads.
    if (Array.isArray(incoming.admin) && incoming.admin.length > 0) {
      return res.status(403).json({
        success: false,
        code: "ADMIN_MIGRATION_PROHIBITED",
        message: "Forbidden: Administrator accounts cannot be created or overwritten via user migration."
      });
    }

    const totalIncoming = ["student", "faculty"].reduce((sum, r) => sum + (Array.isArray(incoming[r]) ? incoming[r].length : 0), 0);
    if (totalIncoming > 1000) {
      return res.status(400).json({ success: false, message: "Migration batch exceeds maximum allowed limit of 1000 users." });
    }

    // Batch preflight: reject before any writes if a non-Head Admin attempts to create a new student/faculty with a reserved Head Admin username
    const reservedHeadAdminUsernames = placementService.getConfiguredHeadAdminUsernames();
    if (reservedHeadAdminUsernames.size > 0 && !placementService.isDesignatedHeadAdmin(req.user)) {
      const candidateReserved = [];
      for (const role of ["student", "faculty"]) {
        const list = Array.isArray(incoming[role]) ? incoming[role] : [];
        for (const item of list) {
          if (!item || typeof item !== "object") continue;
          if (item.role !== undefined && String(item.role).trim().toLowerCase() === "admin") {
            return res.status(403).json({
              success: false,
              code: "ROLE_ESCALATION_PROHIBITED",
              message: "Forbidden: Client-supplied administrator role escalation is prohibited."
            });
          }
          const candidateUsername = normalizeUsername(item.username);
          if (candidateUsername && /^[A-Za-z0-9_.-]{4,30}$/.test(candidateUsername)) {
            if (reservedHeadAdminUsernames.has(candidateUsername.toLowerCase())) {
              candidateReserved.push(candidateUsername);
            }
          }
        }
      }
      if (candidateReserved.length > 0) {
        const uniqueLower = Array.from(new Set(candidateReserved.map(u => u.toLowerCase())));
        const existingDocs = await User.find({
          $or: [
            { usernameLower: { $in: uniqueLower } },
            { username: { $in: uniqueLower.map(u => new RegExp(`^${escapeRegex(u)}$`, "i")) } }
          ]
        }).select("username usernameLower role").lean();
        const existingSet = new Set();
        existingDocs.forEach(doc => {
          if (doc.usernameLower) existingSet.add(String(doc.usernameLower).toLowerCase());
          if (doc.username) existingSet.add(String(doc.username).toLowerCase());
        });
        if (uniqueLower.some(u => !existingSet.has(u))) {
          return res.status(403).json({
            success: false,
            code: "HEAD_ADMIN_REQUIRED",
            message: "Forbidden: Only a designated Head Admin can create an account with a reserved Head Admin username."
          });
        }
      }
    }

    let added = 0;
    let updated = 0;

    for (const role of ["student", "faculty"]) {
      const list = Array.isArray(incoming[role]) ? incoming[role] : [];
      for (const item of list) {
        if (!item || typeof item !== "object") continue;
        if (item.role !== undefined && String(item.role).trim().toLowerCase() === "admin") {
          return res.status(403).json({
            success: false,
            code: "ROLE_ESCALATION_PROHIBITED",
            message: "Forbidden: Client-supplied administrator role escalation is prohibited."
          });
        }
        const username = normalizeUsername(item.username);
        if (!username || !/^[A-Za-z0-9_.-]{4,30}$/.test(username)) {
          return res.status(400).json({
            success: false,
            code: "INVALID_USERNAME",
            message: "Migration rejected: Username must be 4–30 letters, numbers, dot, dash or underscore."
          });
        }

        const cleanName = item.name !== undefined ? stripHtmlTags(String(item.name || "")).trim() : "";
        if (item.name !== undefined && (!cleanName || containsDangerousHtml(String(item.name)) || cleanName.length > 100)) {
          return res.status(400).json({ success: false, message: "Migration rejected: Invalid full name." });
        }

        let normalizedEmail;
        if (item.email !== undefined) {
          normalizedEmail = normalizeEmail(item.email);
          if (normalizedEmail && !isValidEmailAddress(normalizedEmail)) {
            return res.status(400).json({ success: false, message: "Migration rejected: Invalid email address." });
          }
        }

        if (item.profilePic !== undefined) {
          const picStr = String(item.profilePic || "").trim();
          if (picStr && !isValidImageUrl(picStr)) {
            return res.status(400).json({ success: false, message: "Migration rejected: Invalid or oversized profile image." });
          }
        }

        // Check if user exists under ANY role to prevent duplicate key crashes or role hijacking
        const existing = await User.findOne({ username: new RegExp(`^${escapeRegex(username)}$`, "i") });
        if (existing) {
          // Never modify administrators or cross-role accounts via migration
          if (existing.role !== role || existing.role === "admin") {
            console.warn(`Migration skip: Username '${username}' is already registered with role '${existing.role}'.`);
            continue;
          }

          if (normalizedEmail !== undefined) existing.email = normalizedEmail;
          if (cleanName) existing.name = cleanName;
          if (item.subject !== undefined) existing.subject = stripHtmlTags(String(item.subject)).trim();
          if (Array.isArray(item.subjects)) existing.subjects = item.subjects.map(s => stripHtmlTags(String(s)).trim()).filter(Boolean);
          else if (item.subject && (!existing.subjects || !existing.subjects.length)) existing.subjects = [existing.subject];
          if (item.department !== undefined) existing.department = stripHtmlTags(String(item.department)).trim();
          if (item.profilePic !== undefined) existing.profilePic = String(item.profilePic || "").trim();
          if (!existing.status || String(existing.status).trim() === "") {
            existing.status = "active";
          }
          // Preserve existing credentials; only initialize locked accounts if a strong password or valid scrypt hash is explicitly given
          if (!existing.passwordHash) {
            if (typeof item.passwordHash === "string" && /^scrypt\$\d+\$\d+\$\d+\$[^$]+\$[^$]+$/.test(item.passwordHash)) {
              existing.passwordHash = item.passwordHash;
            } else if (typeof item.password === "string" && item.password.length > 0) {
              const pwdErr = validatePasswordStrength(item.password);
              if (pwdErr) {
                return res.status(400).json({ success: false, message: `Migration rejected: ${pwdErr}` });
              }
              existing.passwordHash = await hashPassword(item.password);
            }
          }
          if (role === "faculty") {
            if (item.subjectDivisions !== undefined && typeof item.subjectDivisions === "object" && !Array.isArray(item.subjectDivisions)) {
              existing.subjectDivisions = item.subjectDivisions;
              existing.markModified("subjectDivisions");
            }
          }
          if (role === "student") {
            if (item.division !== undefined) existing.division = stripHtmlTags(String(item.division)).trim();
            if (item.semester !== undefined) existing.semester = stripHtmlTags(String(item.semester)).trim();
            if (item.courseYear !== undefined) existing.courseYear = stripHtmlTags(String(item.courseYear)).trim();
            if (item.course !== undefined) existing.course = stripHtmlTags(String(item.course)).trim();
            if (item.languageChoice !== undefined) existing.languageChoice = stripHtmlTags(String(item.languageChoice)).trim();
            if (item.mathChoice !== undefined) existing.mathChoice = stripHtmlTags(String(item.mathChoice)).trim();
          }
          await existing.save();
          updated++;
          continue;
        }

        const facultySubs = Array.isArray(item.subjects) && item.subjects.length
          ? item.subjects.map(s => stripHtmlTags(String(s)).trim()).filter(Boolean)
          : (item.subject ? [stripHtmlTags(String(item.subject)).trim()] : []);
        const migratedStatus = item.status !== undefined && String(item.status).trim()
          ? String(item.status).trim().toLowerCase()
          : "active";
        if (!User.isValidStatusForRole(role, migratedStatus)) {
          console.warn(`Migration skip: Invalid lifecycle status '${migratedStatus}' for role '${role}' (${username}).`);
          continue;
        }

        // PRA-2-A: Never assign default/fallback passwords. Uncredentialed migrated accounts receive a non-login !LOCKED marker.
        let initialPasswordHash;
        if (typeof item.passwordHash === "string" && /^scrypt\$\d+\$\d+\$\d+\$[^$]+\$[^$]+$/.test(item.passwordHash)) {
          initialPasswordHash = item.passwordHash;
        } else if (typeof item.password === "string" && item.password.length > 0) {
          const pwdErr = validatePasswordStrength(item.password);
          if (pwdErr) {
            return res.status(400).json({ success: false, message: `Migration rejected: ${pwdErr}` });
          }
          initialPasswordHash = await hashPassword(item.password);
        } else {
          initialPasswordHash = `!LOCKED_${crypto.randomBytes(24).toString("hex")}`;
        }

        const newUser = {
          id: createId(role),
          role,
          status: migratedStatus,
          name: cleanName || username,
          username,
          email: normalizedEmail || "",
          subject: role === "faculty" ? (facultySubs[0] || stripHtmlTags(String(item.subject || "")).trim()) : "",
          subjects: role === "faculty" ? facultySubs : [],
          subjectDivisions: role === "faculty" && item.subjectDivisions && typeof item.subjectDivisions === "object" && !Array.isArray(item.subjectDivisions)
            ? item.subjectDivisions
            : {},
          department: role === "faculty" ? stripHtmlTags(String(item.department || "Department of Computer Science & Applications")).trim() : "",
          profilePic: item.profilePic ? String(item.profilePic).trim() : "",
          passwordHash: initialPasswordHash
        };
        if (role === "student") {
          newUser.division = stripHtmlTags(String(item.division || "Div A")).trim();
          newUser.semester = stripHtmlTags(String(item.semester || "1st Semester")).trim();
          newUser.courseYear = stripHtmlTags(String(item.courseYear || "1st Year")).trim();
          newUser.course = stripHtmlTags(String(item.course || "Bachelor of Computer Applications (BCA)")).trim();
          newUser.languageChoice = stripHtmlTags(String(item.languageChoice || "Kannada")).trim();
          newUser.mathChoice = stripHtmlTags(String(item.mathChoice || "Mathematics")).trim();
        }
        await User.create(newUser);
        added++;
      }
    }

    if (added > 0 || updated > 0) invalidateUserCountsCache();
    const allUsers = await User.find({}).select("-passwordHash -__v").limit(500).lean();
    res.json({ success: true, added, updated, users: allUsers.map(sanitizeUser) });
  } catch (error) {
    console.error("Migration error:", error);
    res.status(500).json({ success: false, message: "Unable to migrate users." });
  }
});

function isReservedHeadAdminAccount(userDoc) {
  if (!userDoc || typeof userDoc !== "object") return false;
  if (String(userDoc.role || "").trim().toLowerCase() !== "admin") return false;
  const allowlist = placementService.getConfiguredHeadAdminUsernames();
  if (allowlist.size === 0) return false;
  const uname = String(userDoc.username || "").trim().toLowerCase();
  return Boolean(uname && allowlist.has(uname));
}

app.post("/api/users", rateLimitRegistration, async (req, res) => {
  try {
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "Invalid request: MongoDB operators not allowed." });
    }
    const { name, username, password, email, role, subject, subjects, subjectDivisions, department, division, semester, courseYear, course, languageChoice, mathChoice, profilePic } = req.body || {};
    
    if (typeof name !== "string" || typeof username !== "string" || typeof password !== "string") {
      return res.status(400).json({ success: false, message: "Full name, username, and password must be string values." });
    }

    const targetRole = String(role || "student").trim().toLowerCase();

    // Privileged accounts (admin and faculty) can strictly only be created by an authenticated administrator.
    // Public self-registration is strictly restricted to students.
    if (targetRole !== "student") {
      if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({
          success: false,
          message: `Forbidden: Only administrators can create ${targetRole} accounts.`
        });
      }
    }

    // Reserve usernames listed in HEAD_ADMIN_USERNAMES exclusively for designated Head Admins
    const candidateNormalizedUsername = normalizeUsername(username).toLowerCase();
    if (
      candidateNormalizedUsername &&
      placementService.getConfiguredHeadAdminUsernames().has(candidateNormalizedUsername) &&
      !placementService.isDesignatedHeadAdmin(req.user)
    ) {
      return res.status(403).json({
        success: false,
        code: "HEAD_ADMIN_REQUIRED",
        message: "Forbidden: Only a designated Head Admin can create an account with a reserved Head Admin username."
      });
    }

    const validation = validateUserFields({ name, username, email, role: targetRole, subject, subjects });
    if (validation) return res.status(400).json({ success: false, message: validation });
    const passwordError = validatePasswordStrength(password);
    if (passwordError) return res.status(400).json({ success: false, message: passwordError });

    if (profilePic !== undefined && profilePic !== "" && !isValidImageUrl(profilePic)) {
      return res.status(400).json({ success: false, message: "Invalid profile picture URL format." });
    }

    if (
      containsDangerousHtml(department) ||
      containsDangerousHtml(division) ||
      containsDangerousHtml(semester) ||
      containsDangerousHtml(courseYear) ||
      containsDangerousHtml(course) ||
      containsDangerousHtml(languageChoice) ||
      containsDangerousHtml(mathChoice)
    ) {
      return res.status(400).json({ success: false, message: "Input fields cannot contain HTML or script tags." });
    }

    const normUser = normalizeUsername(username);
    const existingUsername = await User.findOne({
      $or: [
        { usernameLower: normUser.toLowerCase() },
        { username: new RegExp(`^${escapeRegex(normUser)}$`, "i") }
      ]
    });
    if (existingUsername) return res.status(409).json({ success: false, message: "That username is already in use." });

    if (email && normalizeEmail(email)) {
      const existingEmail = await User.findOne({ email: normalizeEmail(email) });
      if (existingEmail) return res.status(409).json({ success: false, message: "That email address is already in use." });
    }

    let facultySubjects = [];
    if (Array.isArray(subjects)) {
      facultySubjects = subjects.map(s => String(s).trim()).filter(Boolean);
    } else if (subject) {
      facultySubjects = [String(subject).trim()];
    }
    const primarySubject = facultySubjects.length > 0 ? facultySubjects[0] : String(subject || "");

    const userObj = {
      id: createId(targetRole),
      role: targetRole,
      status: "active",
      registrationSource: targetRole === "faculty" ? "admin_provisioned" : "",
      statusChangedAt: null,
      statusChangedBy: "",
      statusReason: "",
      exitAcademicYear: "",
      statusHistory: [],
      name: stripHtmlTags(String(name).trim()),
      username: normUser,
      usernameLower: normUser.toLowerCase(),
      tokenVersion: 0,
      email: normalizeEmail(email),
      subject: targetRole === "faculty" ? primarySubject : "",
      subjects: targetRole === "faculty" ? facultySubjects : [],
      subjectDivisions: targetRole === "faculty" && subjectDivisions && typeof subjectDivisions === "object" ? subjectDivisions : {},
      department: targetRole === "faculty" ? stripHtmlTags(String(department || "Department of Computer Science & Applications").trim()) : "",
      division: targetRole === "faculty" ? stripHtmlTags(String(division || "Both Divisions").trim()) : "",
      profilePic: String(profilePic || ""),
      passwordHash: await hashPassword(password)
    };

    if (targetRole === "faculty" && Array.isArray(req.body.facultyAllocations)) {
      userObj.facultyAllocations = req.body.facultyAllocations;
    }

    if (targetRole === "student") {
      if (
        req.body &&
        (req.body.officialPlacement !== undefined || req.body.placementState !== undefined)
      ) {
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN_OFFICIAL_PLACEMENT_MODIFICATION",
          message: "Official placement fields cannot be supplied directly during account creation."
        });
      }

      const rawDivisionInput = division === undefined ? "Div A" : stripHtmlTags(String(division).trim());
      const cleanSemester = stripHtmlTags(String(semester || "1st Semester").trim());
      const cleanCourseYear = stripHtmlTags(String(courseYear || "1st Year").trim());
      const placementCheck = User.validateBcaPlacement(cleanCourseYear, cleanSemester);
      if (!placementCheck.valid) {
        return res.status(400).json({
          success: false,
          code: "INVALID_STUDENT_PLACEMENT",
          message: placementCheck.message
        });
      }

      const divisionCheck = await placementService.validateDivisionForCourseYear(rawDivisionInput, placementCheck.courseYear);
      if (!divisionCheck.valid) {
        return res.status(divisionCheck.status).json({
          success: false,
          code: divisionCheck.code,
          message: divisionCheck.message
        });
      }
      const cleanDivision = divisionCheck.division;

      let activeYearDoc = null;
      try {
        activeYearDoc = await academicYearService.getActiveAcademicYear();
      } catch (yrErr) {
        if (yrErr && yrErr.code === "MULTIPLE_ACTIVE_YEARS") {
          return res.status(409).json({
            success: false,
            code: "INVALID_ACADEMIC_YEAR_CONFIGURATION",
            message: "Student registration unavailable: Multiple active institutional academic years are configured."
          });
        }
        throw yrErr;
      }

      if (!activeYearDoc || !activeYearDoc.yearCode || activeYearDoc.status !== "active") {
        return res.status(400).json({
          success: false,
          code: "ACTIVE_ACADEMIC_YEAR_REQUIRED",
          message: "Student registration unavailable: Active institutional academic year configuration is missing or invalid."
        });
      }

      // ACADEMIC_YEAR_POLICY = server_controlled:
      // Never trust client-submitted academicYear or admissionYear.
      // Operational academicYear is strictly assigned by the server; admissionYear is assigned only for 1st Year entry intake (never fabricated from academicYear for later years).
      userObj.division = cleanDivision;
      userObj.semester = placementCheck.semester;
      userObj.courseYear = placementCheck.courseYear;
      userObj.course = stripHtmlTags(String(course || "Bachelor of Computer Applications (BCA)").trim());
      userObj.languageChoice = stripHtmlTags(String(languageChoice || "Kannada").trim());
      userObj.mathChoice = stripHtmlTags(String(mathChoice || "Mathematics").trim());
      userObj.academicYear = activeYearDoc.yearCode;
      userObj.admissionYear = placementCheck.courseYear === "1st Year" ? activeYearDoc.yearCode : "";

      const isHeadAdminIntake = placementService.isDesignatedHeadAdmin(req.user);
      const now = new Date();
      userObj.officialPlacement = {
        courseYear: placementCheck.courseYear,
        semester: placementCheck.semester,
        division: cleanDivision,
        academicYear: activeYearDoc.yearCode,
        updatedAt: now,
        updatedBy: isHeadAdminIntake ? req.user.username : "system:registration",
        source: isHeadAdminIntake ? "admin_verified" : "registration_verified"
      };
      userObj.placementState = "aligned";
    }

    let createdUser = null;
    if (targetRole === "student" && academicYearService.isTransactionSupported()) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const docs = await User.create([userObj], { session });
          createdUser = docs[0];
          await placementService.recordLifecycleLedgerEvent(
            {
              studentId: createdUser.id,
              studentUsername: createdUser.username,
              eventType: "admission",
              previousPlacement: null,
              newPlacement: {
                courseYear: createdUser.courseYear,
                semester: createdUser.semester,
                division: createdUser.division,
                academicYear: createdUser.academicYear,
                source: createdUser.officialPlacement?.source || ""
              },
              previousStatus: "",
              newStatus: "active",
              actorUsername: req.user?.username || createdUser.username,
              actorRole: placementService.isDesignatedHeadAdmin(req.user)
                ? "head_admin"
                : (req.user?.role === "admin" ? "admin" : "student"),
              eventAt: new Date(),
              operationRef: "registration:create",
              metadata: {
                placementState: createdUser.placementState,
                admissionYear: createdUser.admissionYear || ""
              }
            },
            { session }
          );
        });
      } finally {
        await session.endSession();
      }
    } else {
      createdUser = await User.create(userObj);
      if (targetRole === "student") {
        try {
          await placementService.recordLifecycleLedgerEvent({
            studentId: createdUser.id,
            studentUsername: createdUser.username,
            eventType: "admission",
            previousPlacement: null,
            newPlacement: {
              courseYear: createdUser.courseYear,
              semester: createdUser.semester,
              division: createdUser.division,
              academicYear: createdUser.academicYear,
              source: createdUser.officialPlacement?.source || ""
            },
            previousStatus: "",
            newStatus: "active",
            actorUsername: req.user?.username || createdUser.username,
            actorRole: placementService.isDesignatedHeadAdmin(req.user)
              ? "head_admin"
              : (req.user?.role === "admin" ? "admin" : "student"),
            eventAt: new Date(),
            operationRef: "registration:create",
            metadata: {
              placementState: createdUser.placementState,
              admissionYear: createdUser.admissionYear || ""
            }
          });
        } catch (ledgerErr) {
          // ADI-10: Roll back student account instead of silently leaving an unlogged admission
          try { await User.deleteOne({ _id: createdUser._id }); } catch (_) {}
          throw ledgerErr;
        }
      }
    }
    invalidateUserCountsCache();
    fileSyncService.triggerSync();
    const token = generateAuthToken(createdUser);
    res.status(201).json({ success: true, token, user: sanitizeUser(createdUser) });
  } catch (error) {
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0] || "username or email";
      return res.status(409).json({ success: false, message: `That ${field} is already in use.` });
    }
    console.error("Create user error:", error);
    res.status(500).json({ success: false, message: "Unable to save the user." });
  }
});

app.put("/api/users/:role/:username", requireAuth(), async (req, res) => {
  try {
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "Invalid request: MongoDB operators not allowed." });
    }

    const targetRole = String(req.params.role || "").trim().toLowerCase();
    if (!validRole(targetRole)) {
      return res.status(400).json({ success: false, message: "Invalid account role." });
    }

    const targetUsername = normalizeUsername(decodeURIComponent(req.params.username || ""));
    if (!targetUsername || !/^[A-Za-z0-9_.-]{4,30}$/.test(targetUsername)) {
      return res.status(400).json({ success: false, message: "Invalid username format. Must be 4-30 characters [A-Za-z0-9_.-]." });
    }

    const isAdmin = req.user.role === "admin";
    const isOwner = req.user.role === targetRole && req.user.username.toLowerCase() === targetUsername.toLowerCase();

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: "Forbidden: You are not authorized to modify another user's account." });
    }

    const { id, name, username: incomingUser, newUsername, role: newRoleBody, password, currentPassword, email, subject, subjects, subjectDivisions, department, division, semester, courseYear, course, languageChoice, mathChoice, profilePic } = req.body || {};

    const chosenNewUsername = newUsername !== undefined ? newUsername : incomingUser;

    if (name !== undefined && typeof name !== "string") return res.status(400).json({ success: false, message: "Name must be a string." });
    if (chosenNewUsername !== undefined && typeof chosenNewUsername !== "string") return res.status(400).json({ success: false, message: "Username must be a string." });
    if (email !== undefined && typeof email !== "string") return res.status(400).json({ success: false, message: "Email must be a string." });
    if (password !== undefined && typeof password !== "string") return res.status(400).json({ success: false, message: "Password must be a string." });
    if (currentPassword !== undefined && typeof currentPassword !== "string") return res.status(400).json({ success: false, message: "Current password must be a string." });

    let user;
    if (isAdmin) {
      user = await User.findOne({
        role: targetRole,
        $or: [
          { usernameLower: targetUsername.toLowerCase() },
          { username: new RegExp(`^${escapeRegex(targetUsername)}$`, "i") }
        ]
      });
      if (!user && id) {
        user = await User.findOne({ role: targetRole, id: String(id) });
      }
    } else {
      // Non-admin can ONLY modify their own authenticated record
      user = await User.findOne({ id: req.user.id, role: req.user.role });
    }
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });

    // Designated Head Admin account protection: Regular Admins cannot modify Head Admin accounts
    if (isReservedHeadAdminAccount(user) && !placementService.isDesignatedHeadAdmin(req.user)) {
      return res.status(403).json({
        success: false,
        code: "HEAD_ADMIN_REQUIRED",
        message: "Forbidden: Only a designated Head Admin can modify a designated Head Admin account."
      });
    }

    // Official placement tampering protection on generic profile updates (must go through Head Admin reconciliation)
    if (
      req.body &&
      (req.body.officialPlacement !== undefined || req.body.placementState !== undefined)
    ) {
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN_OFFICIAL_PLACEMENT_MODIFICATION",
        message: "Forbidden: Official student placement cannot be modified via profile updates. Dedicated Head Admin approval is required."
      });
    }

    // Lifecycle status tampering protection on generic profile update
    if (
      req.body &&
      (req.body.status !== undefined ||
        req.body.statusReason !== undefined ||
        req.body.exitAcademicYear !== undefined ||
        req.body.statusHistory !== undefined ||
        req.body.statusChangedAt !== undefined ||
        req.body.statusChangedBy !== undefined)
    ) {
      if (!isAdmin) {
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN_LIFECYCLE_MODIFICATION",
          message: "Forbidden: Account lifecycle status cannot be modified via profile updates."
        });
      }
      if (
        req.body.status !== undefined &&
        String(req.body.status).trim().toLowerCase() !== getEffectiveAccountStatus(user)
      ) {
        return res.status(400).json({
          success: false,
          code: "USE_LIFECYCLE_ENDPOINT",
          message: "Account status transitions must use PATCH /api/users/:role/:username/status with transition validation and audit reason."
        });
      }
    }

    // Admin role change handling with validation, last-active-admin guard, lifecycle check, and audit log
    if (newRoleBody !== undefined) {
      const candidateRole = String(newRoleBody).trim().toLowerCase();
      if (candidateRole !== user.role) {
        if (!isAdmin) {
          return res.status(403).json({ success: false, message: "Forbidden: You cannot change account roles." });
        }
        if (!validRole(candidateRole)) {
          return res.status(400).json({ success: false, message: `Invalid target role '${candidateRole}'. Allowed roles: student, faculty, admin.` });
        }
        const currentEffectiveStatus = getEffectiveAccountStatus(user);
        if (currentEffectiveStatus !== "active") {
          return res.status(409).json({
            success: false,
            code: "LIFECYCLE_CONFLICT",
            message: `Cannot change role of a '${currentEffectiveStatus}' account. Reactivate the account to 'active' first.`
          });
        }
        if (user.role === "admin" && candidateRole !== "admin") {
          const activeAdminCount = await User.countDocuments({ role: "admin", ...ACTIVE_STATUS_FILTER });
          if (activeAdminCount <= 1) {
            return res.status(400).json({ success: false, message: "Cannot change role of the last remaining active administrator." });
          }
        }
        console.log(`[AUDIT] Admin ${req.user.username} changed role of user ${user.username} from ${user.role} to ${candidateRole} at ${new Date().toISOString()}`);
        user.role = candidateRole;
        // Revoke active sessions for target user upon administrative role change
        user.tokenVersion = (typeof user.tokenVersion === "number" ? user.tokenVersion : 0) + 1;
      }
    }

    const role = user.role;
    const nextUsername = normalizeUsername(chosenNewUsername || user.username);
    const nextEmail = email !== undefined ? normalizeEmail(email) : user.email;
    const validation = validateUserFields({
      name: name || user.name,
      username: nextUsername,
      email: nextEmail,
      role,
      subject: role === "faculty" ? (subject !== undefined ? subject : user.subject) : "",
      subjects: role === "faculty" ? (subjects !== undefined ? subjects : user.subjects) : []
    });
    if (validation) return res.status(400).json({ success: false, message: validation });

    if (profilePic !== undefined && profilePic !== "" && !isValidImageUrl(profilePic)) {
      return res.status(400).json({ success: false, message: "Invalid profile picture URL format." });
    }

    if (
      containsDangerousHtml(department) ||
      containsDangerousHtml(division) ||
      containsDangerousHtml(semester) ||
      containsDangerousHtml(courseYear) ||
      containsDangerousHtml(course) ||
      containsDangerousHtml(languageChoice) ||
      containsDangerousHtml(mathChoice)
    ) {
      return res.status(400).json({ success: false, message: "Input fields cannot contain HTML or script tags." });
    }

    if (nextUsername.toLowerCase() !== user.username.toLowerCase()) {
      if (
        placementService.getConfiguredHeadAdminUsernames().has(nextUsername.toLowerCase()) &&
        !placementService.isDesignatedHeadAdmin(req.user)
      ) {
        return res.status(403).json({
          success: false,
          code: "HEAD_ADMIN_REQUIRED",
          message: "Forbidden: Only a designated Head Admin can assign a reserved Head Admin username."
        });
      }
      const takenUser = await User.findOne({
        $or: [
          { usernameLower: nextUsername.toLowerCase() },
          { username: new RegExp(`^${escapeRegex(nextUsername)}$`, "i") }
        ],
        id: { $ne: user.id }
      });
      if (takenUser) return res.status(409).json({ success: false, message: "That username is already in use." });

      const oldUsername = user.username;
      const normOld = oldUsername.toLowerCase();
      const normNext = nextUsername.toLowerCase();
      const oldUserRegex = new RegExp(`^${escapeRegex(oldUsername)}$`, "i");
      try {
        const outcomeRename = await academicYearService.runWithYearMutationGuard(async () => {
          const oldStoreBackup = await AcademicStore.findOne({ storeKey: "default_academic_store" }).lean();
          const activeYearCode = (await resolveActiveYearCodeWithSession(null)) || "";

          // B1. Historical & unversioned protection across ALL schemas & attendance.records map (no operator injection on keys)
          const nonActiveFilter = activeYearCode
            ? { $or: [{ academicYear: { $ne: activeYearCode } }, { academicYear: { $exists: false } }, { academicYear: null }, { academicYear: "" }] }
            : {};

          const [allAttDocs, hasHistMark, hasHistAsgn, hasHistNote, hasHistNotice] = await Promise.all([
            Attendance.find({}).select("academicYear studentUsername facultyUsername records").lean(),
            Mark.exists({ studentUsername: oldUserRegex, ...nonActiveFilter }).then(Boolean),
            Assignment.exists({
              $or: [{ student: oldUserRegex }, { facultyUsername: oldUserRegex }, { "submissions.studentUsername": oldUserRegex }],
              ...nonActiveFilter
            }).then(Boolean),
            Note.exists({ uploadedBy: oldUserRegex, ...nonActiveFilter }).then(Boolean),
            Notice.exists({
              $or: [{ authorUsername: oldUserRegex }, { postedBy: oldUserRegex }],
              ...nonActiveFilter
            }).then(Boolean)
          ]);

          const hasHistAtt = allAttDocs.some(doc => {
            if (!doc) return false;
            const docYear = typeof doc.academicYear === "string" ? doc.academicYear.trim() : "";
            const isNonActive = !activeYearCode || !docYear || !areAcademicYearsEqual(docYear, activeYearCode);
            if (!isNonActive) return false;
            if (String(doc.studentUsername || "").trim().toLowerCase() === normOld) return true;
            if (String(doc.facultyUsername || "").trim().toLowerCase() === normOld) return true;
            if (doc.records && typeof doc.records === "object") {
              return Object.keys(doc.records).some(k => !k.startsWith("$") && String(k).trim().toLowerCase() === normOld);
            }
            return false;
          });

          const storeHasHistStudentMarks = (() => {
            if (!oldStoreBackup?.students || typeof oldStoreBackup.students !== "object") return false;
            const sKey = Object.keys(oldStoreBackup.students).find(k => k.toLowerCase() === normOld);
            if (!sKey || !oldStoreBackup.students[sKey]) return false;
            const marks = oldStoreBackup.students[sKey].marks && typeof oldStoreBackup.students[sKey].marks === "object"
              ? Object.values(oldStoreBackup.students[sKey].marks)
              : [];
            return marks.some(m => m && (!activeYearCode || !areAcademicYearsEqual(m.academicYear, activeYearCode)));
          })();
          const storeHasHistAsgn = (oldStoreBackup?.assignments || []).some(a => {
            if (!a) return false;
            const aYr = typeof a.academicYear === "string" ? a.academicYear.trim() : "";
            if (activeYearCode && areAcademicYearsEqual(aYr, activeYearCode)) return false;
            if (String(a.student || "").toLowerCase() === normOld || String(a.facultyUsername || "").toLowerCase() === normOld) return true;
            return Array.isArray(a.submissions) && a.submissions.some(s => s && String(s.studentUsername || "").toLowerCase() === normOld);
          });
          const storeHasHistAtt = (oldStoreBackup?.dailyAttendance || []).some(att =>
            att &&
            (!activeYearCode || !areAcademicYearsEqual(att.academicYear, activeYearCode)) &&
            (String(att.studentUsername || "").toLowerCase() === normOld ||
             String(att.facultyUsername || "").toLowerCase() === normOld ||
             (att.records && typeof att.records === "object" && Object.keys(att.records).some(k => !k.startsWith("$") && k.toLowerCase() === normOld)))
          );
          const storeHasHistNotes = (oldStoreBackup?.notes || []).some(n =>
            n &&
            (!activeYearCode || !areAcademicYearsEqual(n.academicYear, activeYearCode)) &&
            String(n.uploadedBy || n.authorUsername || "").toLowerCase() === normOld
          );
          const storeHasHistNotices = (oldStoreBackup?.notices || []).some(n =>
            n &&
            (!activeYearCode || !areAcademicYearsEqual(n.academicYear, activeYearCode)) &&
            (String(n.authorUsername || "").toLowerCase() === normOld || String(n.postedBy || "").toLowerCase() === normOld)
          );

          if (hasHistAtt || hasHistMark || hasHistAsgn || hasHistNote || hasHistNotice ||
              storeHasHistStudentMarks || storeHasHistAsgn || storeHasHistAtt || storeHasHistNotes || storeHasHistNotices) {
            return {
              earlyResponse: {
                status: 409,
                body: {
                  success: false,
                  code: "IMMUTABLE_RECORD",
                  message: "Username rename rejected: Account references immutable historical or unversioned academic records."
                }
              }
            };
          }

          if (!activeYearCode) {
            return { earlyResponse: null };
          }

          const runActiveScopedRename = async (opts = {}) => {
            const yrCheck = await validateAcademicYearOperationalForWrite(activeYearCode, {
              session: opts.session || null,
              bumpEpoch: Boolean(opts.session),
              actionLabel: "Username rename"
            });
            if (!yrCheck.valid) {
              return {
                earlyResponse: { status: yrCheck.status, body: { success: false, code: yrCheck.code, message: yrCheck.message } }
              };
            }
            const cleanYear = yrCheck.academicYear;

            const activeAttDocs = await Attendance.find({ academicYear: buildAcademicYearDbFilter(cleanYear) })
              .setOptions(opts.session ? { session: opts.session } : {})
              .lean();
            const store = await AcademicStore.findOne({ storeKey: "default_academic_store" }, null, opts);

            // B2. Collision check: reject if target username key already exists in attendance.records or AcademicStore.students
            const hasDbRecordCollision = activeAttDocs.some(doc => {
              if (!doc?.records || typeof doc.records !== "object") return false;
              const keys = Object.keys(doc.records).filter(k => !k.startsWith("$"));
              const hasOld = keys.some(k => k.toLowerCase() === normOld);
              const hasDest = keys.some(k => k.toLowerCase() === normNext);
              return hasOld && hasDest && normOld !== normNext;
            });
            const hasStoreCollision = (() => {
              if (!store) return false;
              const stuKeys = store.students && typeof store.students === "object" ? Object.keys(store.students) : [];
              if (stuKeys.some(k => k.toLowerCase() === normOld) && stuKeys.some(k => k.toLowerCase() === normNext) && normOld !== normNext) {
                return true;
              }
              return Array.isArray(store.dailyAttendance) && store.dailyAttendance.some(att => {
                if (!att || !areAcademicYearsEqual(att.academicYear, cleanYear) || !att.records || typeof att.records !== "object") return false;
                const keys = Object.keys(att.records).filter(k => !k.startsWith("$"));
                return keys.some(k => k.toLowerCase() === normOld) && keys.some(k => k.toLowerCase() === normNext) && normOld !== normNext;
              });
            })();
            if (hasDbRecordCollision || hasStoreCollision) {
              return {
                earlyResponse: {
                  status: 409,
                  body: {
                    success: false,
                    code: "IMMUTABLE_RECORD",
                    message: "Username rename rejected: Target username would collide with existing attendance or student store records."
                  }
                }
              };
            }

            if (store) {
              if (store.students && typeof store.students === "object") {
                const oldStuKey = Object.keys(store.students).find(k => k.toLowerCase() === normOld);
                if (oldStuKey && store.students[oldStuKey]) {
                  store.students[nextUsername] = store.students[oldStuKey];
                  if (oldStuKey !== nextUsername) delete store.students[oldStuKey];
                  store.markModified("students");
                }
              }
              if (Array.isArray(store.assignments)) {
                store.assignments.forEach(a => {
                  if (a && areAcademicYearsEqual(a.academicYear, cleanYear)) {
                    if (a.student && a.student.toLowerCase() === normOld) a.student = nextUsername;
                    if (a.facultyUsername && a.facultyUsername.toLowerCase() === normOld) a.facultyUsername = nextUsername;
                    if (Array.isArray(a.submissions)) {
                      a.submissions.forEach(s => {
                        if (s && String(s.studentUsername || "").toLowerCase() === normOld) s.studentUsername = nextUsername;
                      });
                    }
                  }
                });
                store.markModified("assignments");
              }
              if (Array.isArray(store.dailyAttendance)) {
                let attMod = false;
                store.dailyAttendance.forEach(att => {
                  if (att && areAcademicYearsEqual(att.academicYear, cleanYear)) {
                    if (att.studentUsername && att.studentUsername.toLowerCase() === normOld) {
                      att.studentUsername = nextUsername;
                      attMod = true;
                    }
                    if (att.facultyUsername && att.facultyUsername.toLowerCase() === normOld) {
                      att.facultyUsername = nextUsername;
                      attMod = true;
                    }
                    if (att.records && typeof att.records === "object") {
                      const matchedKey = Object.keys(att.records).find(k => !k.startsWith("$") && k.toLowerCase() === normOld);
                      if (matchedKey) {
                        const val = att.records[matchedKey];
                        if (matchedKey !== nextUsername) delete att.records[matchedKey];
                        att.records[nextUsername] = val;
                        attMod = true;
                      }
                    }
                  }
                });
                if (attMod) store.markModified("dailyAttendance");
              }
              if (Array.isArray(store.notes)) {
                store.notes.forEach(n => {
                  if (n && areAcademicYearsEqual(n.academicYear, cleanYear) && String(n.uploadedBy || "").toLowerCase() === normOld) {
                    n.uploadedBy = nextUsername;
                  }
                });
                store.markModified("notes");
              }
              if (Array.isArray(store.notices)) {
                store.notices.forEach(n => {
                  if (n && areAcademicYearsEqual(n.academicYear, cleanYear)) {
                    if (String(n.authorUsername || "").toLowerCase() === normOld) n.authorUsername = nextUsername;
                    if (String(n.postedBy || "").toLowerCase() === normOld) n.postedBy = nextUsername;
                  }
                });
                store.markModified("notices");
              }
              await store.save(opts);
            }

            for (const doc of activeAttDocs) {
              let changed = false;
              const setUpdate = {};
              if (doc.studentUsername && String(doc.studentUsername).trim().toLowerCase() === normOld) {
                setUpdate.studentUsername = nextUsername;
                changed = true;
              }
              if (doc.facultyUsername && String(doc.facultyUsername).trim().toLowerCase() === normOld) {
                setUpdate.facultyUsername = nextUsername;
                changed = true;
              }
              if (doc.records && typeof doc.records === "object") {
                const matchedKeys = Object.keys(doc.records).filter(k => !k.startsWith("$") && k.toLowerCase() === normOld);
                if (matchedKeys.length > 0) {
                  const nextRecords = { ...doc.records };
                  const val = nextRecords[matchedKeys[0]];
                  for (const mk of matchedKeys) {
                    if (mk !== nextUsername) delete nextRecords[mk];
                  }
                  nextRecords[nextUsername] = val;
                  setUpdate.records = nextRecords;
                  changed = true;
                }
              }
              if (changed) {
                await Attendance.updateOne({ _id: doc._id, academicYear: cleanYear }, { $set: setUpdate }, opts);
              }
            }

            const activeMarks = await Mark.find({ academicYear: cleanYear, studentUsername: oldUserRegex })
              .setOptions(opts.session ? { session: opts.session } : {})
              .lean();
            for (const mk of activeMarks) {
              await Mark.updateOne(
                { _id: mk._id, academicYear: cleanYear },
                { $set: { studentUsername: nextUsername, markId: `${cleanYear}_${nextUsername}_${mk.subject}` } },
                opts
              );
            }

            await Assignment.updateMany({ academicYear: cleanYear, student: oldUserRegex }, { $set: { student: nextUsername } }, opts);
            await Assignment.updateMany({ academicYear: cleanYear, facultyUsername: oldUserRegex }, { $set: { facultyUsername: nextUsername } }, opts);
            const activeSubAsgns = await Assignment.find({ academicYear: cleanYear, "submissions.studentUsername": oldUserRegex })
              .setOptions(opts.session ? { session: opts.session } : {});
            for (const asgnDoc of activeSubAsgns) {
              asgnDoc.submissions.forEach(sub => {
                if (sub && String(sub.studentUsername || "").toLowerCase() === normOld) sub.studentUsername = nextUsername;
              });
              await asgnDoc.save(opts);
            }

            await Note.updateMany({ academicYear: cleanYear, uploadedBy: oldUserRegex }, { $set: { uploadedBy: nextUsername } }, opts);
            await Notice.updateMany({ academicYear: cleanYear, authorUsername: oldUserRegex }, { $set: { authorUsername: nextUsername } }, opts);
            await Notice.updateMany({ academicYear: cleanYear, postedBy: oldUserRegex }, { $set: { postedBy: nextUsername } }, opts);
            await StudentAdvancementRequest.updateMany(
              { studentId: user.id },
              { $set: { studentUsername: nextUsername.toLowerCase() } },
              opts
            );
            await PushSubscription.updateMany({ role, username: oldUserRegex }, { $set: { username: nextUsername } }, opts);
            return { earlyResponse: null, cleanYear };
          };

          if (academicYearService.isTransactionSupported()) {
            const session = await mongoose.startSession();
            let txOutcome = null;
            try {
              await session.withTransaction(async () => {
                txOutcome = null;
                txOutcome = await runActiveScopedRename({ session });
              });
            } finally {
              await session.endSession();
            }
            return txOutcome;
          }

          // Snapshot affected active-year collections for standalone rollback symmetry
          const activeAttSnap = await Attendance.find({ academicYear: activeYearCode }).lean();
          const activeMarkSnap = await Mark.find({ academicYear: activeYearCode, studentUsername: oldUserRegex }).lean();
          const activeAsgnSnap = await Assignment.find({ academicYear: activeYearCode }).lean();
          const activeNoteSnap = await Note.find({ academicYear: activeYearCode, uploadedBy: oldUserRegex }).lean();
          const activeNoticeSnap = await Notice.find({
            academicYear: activeYearCode,
            $or: [{ authorUsername: oldUserRegex }, { postedBy: oldUserRegex }]
          }).lean();
          const activeAdvSnap = await StudentAdvancementRequest.find({ studentId: user.id }).lean();

          try {
            return await runActiveScopedRename({});
          } catch (syncErr) {
            try {
              for (const adv of activeAdvSnap) {
                const { _id, ...rest } = adv;
                await StudentAdvancementRequest.replaceOne({ _id }, rest);
              }
              for (const doc of activeAttSnap) {
                const { _id, ...rest } = doc;
                await Attendance.replaceOne({ _id }, rest);
              }
              for (const mk of activeMarkSnap) {
                const { _id, ...rest } = mk;
                await Mark.replaceOne({ _id }, rest);
              }
              for (const a of activeAsgnSnap) {
                const { _id, ...rest } = a;
                await Assignment.replaceOne({ _id }, rest);
              }
              for (const n of activeNoteSnap) {
                const { _id, ...rest } = n;
                await Note.replaceOne({ _id }, rest);
              }
              for (const nt of activeNoticeSnap) {
                const { _id, ...rest } = nt;
                await Notice.replaceOne({ _id }, rest);
              }
              if (oldStoreBackup) {
                await AcademicStore.updateOne(
                  { storeKey: "default_academic_store" },
                  {
                    $set: {
                      students: oldStoreBackup.students,
                      assignments: oldStoreBackup.assignments,
                      dailyAttendance: oldStoreBackup.dailyAttendance,
                      notes: oldStoreBackup.notes,
                      notices: oldStoreBackup.notices
                    }
                  }
                );
              }
            } catch (rbErr) {
              console.error("Compensating rollback failed:", rbErr.message);
            }
            throw syncErr;
          }
        });

        if (outcomeRename?.earlyResponse) {
          return res.status(outcomeRename.earlyResponse.status).json(outcomeRename.earlyResponse.body);
        }
      } catch (syncErr) {
        console.error("Username rename synchronization failed:", syncErr);
        return res.status(500).json({ success: false, message: "Failed to synchronize academic records for renamed username. Changes were rolled back." });
      }
      user.usernameLower = nextUsername.toLowerCase();
    }

    if (nextEmail && nextEmail !== user.email) {
      const takenEmail = await User.findOne({ email: nextEmail, id: { $ne: user.id } });
      if (takenEmail) return res.status(409).json({ success: false, message: "That email address is already in use." });
    }

    // Role-based strict field allowlists
    user.name = stripHtmlTags(String(name || user.name).trim());
    user.username = nextUsername;
    user.usernameLower = nextUsername.toLowerCase();
    if (role !== "admin" || email !== undefined) user.email = nextEmail;
    if (profilePic !== undefined) user.profilePic = String(profilePic);

    if (role === "faculty") {
      const restrictedAllocationFields = [
        division !== undefined ? "division" : null,
        subject !== undefined ? "subject" : null,
        subjects !== undefined ? "subjects" : null,
        subjectDivisions !== undefined ? "subjectDivisions" : null,
        req.body.facultyAllocations !== undefined ? "facultyAllocations" : null,
        req.body.allocationAcademicYear !== undefined ? "allocationAcademicYear" : null,
        req.body.yearAllocations !== undefined ? "yearAllocations" : null
      ].filter(Boolean);

      if (!isAdmin && restrictedAllocationFields.length > 0) {
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN_FACULTY_ALLOCATION_MODIFICATION",
          message: `Access forbidden: Only administrators can modify faculty division or subject allocations (${restrictedAllocationFields.join(", ")}).`
        });
      }

      if (department !== undefined) user.department = stripHtmlTags(String(department).trim());

      // Only administrators can assign subjects and divisions to faculty
      if (isAdmin) {
        if (division !== undefined) user.division = stripHtmlTags(String(division).trim());
        if (subjects !== undefined && Array.isArray(subjects)) {
          user.subjects = subjects.map(s => stripHtmlTags(String(s).trim())).filter(Boolean);
          if (subject !== undefined && String(subject).trim()) {
            user.subject = stripHtmlTags(String(subject).trim());
          } else if (!user.subjects.includes(user.subject) && user.subjects.length > 0) {
            user.subject = user.subjects[0];
          }
        } else if (subject !== undefined) {
          user.subject = stripHtmlTags(String(subject).trim());
          if (!Array.isArray(user.subjects) || !user.subjects.includes(user.subject)) {
            user.subjects = user.subject ? [user.subject] : [];
          }
        }
        if (subjectDivisions !== undefined && typeof subjectDivisions === "object") {
          user.subjectDivisions = subjectDivisions;
          user.markModified("subjectDivisions");
        }
        if (req.body.facultyAllocations !== undefined && Array.isArray(req.body.facultyAllocations)) {
          user.facultyAllocations = req.body.facultyAllocations.filter(a => a && typeof a === "object").map(a => ({
            ...a,
            academicYear: stripHtmlTags(String(a.academicYear || a.yearCode || "").trim()),
            subject: a.subject ? stripHtmlTags(String(a.subject).trim()) : undefined,
            division: a.division ? stripHtmlTags(String(a.division).trim()) : undefined,
            semester: a.semester ? stripHtmlTags(String(a.semester).trim()) : undefined
          }));
          user.markModified("facultyAllocations");
        }
        if (req.body.allocationAcademicYear && Array.isArray(req.body.yearAllocations)) {
          const targetYear = stripHtmlTags(String(req.body.allocationAcademicYear).trim());
          const canonicalAllocTarget = normalizeAcademicYear(targetYear);
          const otherYearsAllocs = (user.facultyAllocations || []).filter(a => {
            const y = String(a.academicYear || a.yearCode || "").trim();
            if (canonicalAllocTarget) {
              return !areAcademicYearsEqual(y, canonicalAllocTarget);
            }
            return y !== targetYear;
          });
          const newYearAllocs = req.body.yearAllocations.map(a => ({
            ...a,
            academicYear: canonicalAllocTarget || targetYear
          }));
          user.facultyAllocations = [...otherYearsAllocs, ...newYearAllocs];
          user.markModified("facultyAllocations");
        }
      }
    }

    if (role === "student") {
      if (!isAdmin) {
        if (
          req.body.admissionYear !== undefined &&
          String(req.body.admissionYear).trim() !== String(user.admissionYear || "").trim()
        ) {
          return res.status(403).json({
            success: false,
            code: "ACADEMIC_COHORT_IMMUTABLE",
            message: "Forbidden: Students cannot modify their admissionYear cohort."
          });
        }
        if (
          req.body.academicYear !== undefined &&
          !(areAcademicYearsEqual(req.body.academicYear, user.academicYear) ||
            String(req.body.academicYear).trim() === String(user.academicYear || "").trim())
        ) {
          return res.status(403).json({
            success: false,
            code: "ACADEMIC_YEAR_IMMUTABLE",
            message: "Forbidden: Students cannot modify their operational academicYear."
          });
        }
      }

      let nextDivision = division !== undefined ? stripHtmlTags(String(division).trim()) : user.division;
      const nextSemester = semester !== undefined ? stripHtmlTags(String(semester).trim()) : user.semester;
      const nextCourseYear = courseYear !== undefined ? stripHtmlTags(String(courseYear).trim()) : user.courseYear;
      const effectiveCourseYearForPlacement = nextCourseYear || "1st Year";
      const effectiveSemesterForPlacement = nextSemester || "1st Semester";
      const isLegacyAdminSemOnly =
        isAdmin &&
        courseYear === undefined &&
        !user.courseYear &&
        /^Semester\s+[1-6]$/i.test(effectiveSemesterForPlacement);

      if (semester !== undefined || courseYear !== undefined) {
        if (!isLegacyAdminSemOnly) {
          const placementCheck = User.validateBcaPlacement(effectiveCourseYearForPlacement, effectiveSemesterForPlacement);
          if (!placementCheck.valid) {
            return res.status(400).json({
              success: false,
              code: "INVALID_STUDENT_PLACEMENT",
              message: placementCheck.message
            });
          }
        }
      }

      if ((division !== undefined || ((semester !== undefined || courseYear !== undefined) && nextDivision)) && !isLegacyAdminSemOnly) {
        const divCheck = await placementService.validateDivisionForCourseYear(nextDivision, effectiveCourseYearForPlacement);
        if (!divCheck.valid) {
          return res.status(divCheck.status).json({
            success: false,
            code: divCheck.code,
            message: divCheck.message
          });
        }
        nextDivision = divCheck.division;
      }

      if (division !== undefined) user.division = nextDivision;
      if (semester !== undefined) user.semester = nextSemester;
      if (courseYear !== undefined) user.courseYear = nextCourseYear;
      if (course !== undefined) user.course = stripHtmlTags(String(course).trim());
      if (languageChoice !== undefined) user.languageChoice = stripHtmlTags(String(languageChoice).trim());
      if (mathChoice !== undefined) user.mathChoice = stripHtmlTags(String(mathChoice).trim());
      // Section 3.3.3.4: Admission cohort is an immutable historical attribute.
      // Ordinary profile updates cannot overwrite admissionYear. Only authorized admin can correct it.
      if (isAdmin) {
        if (req.body.admissionYear !== undefined) {
          user.admissionYear = stripHtmlTags(String(req.body.admissionYear).trim());
        }
        if (req.body.academicYear !== undefined) {
          user.academicYear = stripHtmlTags(String(req.body.academicYear).trim());
        }
      }

      // Preserve officialPlacement untouched; track pending review divergence automatically
      if (placementService.hasVerifiedOfficialPlacement(user)) {
        const comp = placementService.compareStudentPlacement(user);
        user.placementState = comp.aligned ? "aligned" : "student_modified_pending_review";
      } else if (user.placementState !== "legacy_verification_required") {
        user.placementState = "student_modified_pending_review";
      }
    }

    if (password) {
      const pwdErr = validatePasswordStrength(password);
      if (pwdErr) return res.status(400).json({ success: false, message: pwdErr });
      // Non-admin users must verify currentPassword before changing password
      if (!isAdmin) {
        if (!currentPassword) {
          return res.status(400).json({ success: false, message: "Current password is required to change password." });
        }
        if (typeof currentPassword !== "string" || currentPassword.length > MAX_PASSWORD_LENGTH) {
          return res.status(400).json({ success: false, message: `Current password cannot exceed ${MAX_PASSWORD_LENGTH} characters.` });
        }
        if (!user.passwordHash || !(await verifyPassword(currentPassword, user.passwordHash))) {
          return res.status(400).json({ success: false, message: "Current password is incorrect." });
        }
      }
      user.passwordHash = await hashPassword(password);
      // Increment tokenVersion on password change / reset to revoke existing tokens
      user.tokenVersion = (typeof user.tokenVersion === "number" ? user.tokenVersion : 0) + 1;
    }

    await user.save();
    invalidateUserCountsCache();
    fileSyncService.triggerSync();
    res.json({ success: true, user: sanitizeUser(user) });
  } catch (error) {
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0] || "username or email";
      return res.status(409).json({ success: false, message: `That ${field} is already in use.` });
    }
    console.error("Update user error:", error);
    res.status(500).json({ success: false, message: "Unable to update the user." });
  }
});

app.get("/api/users/:role/:username/lifecycle", requireAuth(["admin"]), async (req, res) => {
  try {
    const targetRole = String(req.params.role || "").trim().toLowerCase();
    if (!validRole(targetRole)) {
      return res.status(400).json({ success: false, message: "Invalid account role." });
    }
    const targetUsername = normalizeUsername(decodeURIComponent(req.params.username || ""));
    if (!targetUsername || !/^[A-Za-z0-9_.-]{4,30}$/.test(targetUsername)) {
      return res.status(400).json({ success: false, message: "Invalid username format." });
    }

    const targetUser = await User.findOne({
      role: targetRole,
      $or: [
        { usernameLower: targetUsername.toLowerCase() },
        { username: new RegExp(`^${escapeRegex(targetUsername)}$`, "i") }
      ]
    }).lean();
    if (!targetUser) {
      return res.status(404).json({ success: false, message: "Account not found." });
    }

    const currentStatus = getEffectiveAccountStatus(targetUser);
    const allowedNextStatuses = (User.ALLOWED_TRANSITIONS[targetRole]?.[currentStatus] || []).slice();

    res.json({
      success: true,
      lifecycle: {
        id: targetUser.id,
        role: targetUser.role,
        username: targetUser.username,
        name: targetUser.name,
        status: currentStatus,
        statusChangedAt: targetUser.statusChangedAt || null,
        statusChangedBy: targetUser.statusChangedBy || "",
        statusReason: targetUser.statusReason || "",
        exitAcademicYear: targetUser.exitAcademicYear || "",
        statusHistory: Array.isArray(targetUser.statusHistory) ? targetUser.statusHistory : [],
        allowedNextStatuses,
        requiresReactivationConfirmation: User.TERMINAL_STATUSES.includes(currentStatus)
      }
    });
  } catch (error) {
    console.error("Get user lifecycle error:", error);
    res.status(500).json({ success: false, message: "Unable to retrieve lifecycle metadata." });
  }
});

// Round 4B: View student editable vs official placement reconciliation state (Admin & self Student only)
app.get("/api/users/:role/:username/placement", requireAuth(["admin", "student"]), async (req, res) => {
  try {
    const targetRole = String(req.params.role || "").trim().toLowerCase();
    if (targetRole !== "student") {
      return res.status(400).json({ success: false, message: "Official placement comparison is only applicable to student accounts." });
    }
    const targetUsername = normalizeUsername(decodeURIComponent(req.params.username || ""));
    if (!targetUsername || !/^[A-Za-z0-9_.-]{4,30}$/.test(targetUsername)) {
      return res.status(400).json({ success: false, message: "Invalid username format." });
    }

    const isAdmin = req.user.role === "admin";
    const isSelf = req.user.role === "student" && req.user.username.toLowerCase() === targetUsername.toLowerCase();
    if (!isAdmin && !isSelf) {
      return res.status(403).json({ success: false, message: "Forbidden: Students may only view their own placement record." });
    }

    const targetUser = await User.findOne({
      role: "student",
      $or: [
        { usernameLower: targetUsername.toLowerCase() },
        { username: new RegExp(`^${escapeRegex(targetUsername)}$`, "i") }
      ]
    }).lean();
    if (!targetUser) {
      return res.status(404).json({ success: false, message: "Student account not found." });
    }

    const comparison = placementService.compareStudentPlacement(targetUser);
    if (!isAdmin && comparison.officialPlacement) {
      comparison.officialPlacement = {
        ...comparison.officialPlacement,
        updatedBy: ""
      };
    }

    return res.json({
      success: true,
      student: {
        id: targetUser.id,
        username: targetUser.username,
        name: targetUser.name,
        status: getEffectiveAccountStatus(targetUser),
        admissionYear: targetUser.admissionYear || ""
      },
      placement: comparison
    });
  } catch (error) {
    console.error("Get student placement comparison error:", error);
    return res.status(500).json({ success: false, message: "Unable to retrieve placement details." });
  }
});

function sendPlacementProgressionErrorResponse(res, error, fallbackMessage, options = {}) {
  const defaultCode = typeof options.defaultCode === "string" && options.defaultCode
    ? options.defaultCode
    : "REQUEST_FAILED";
  const logLabel = typeof options.logLabel === "string" && options.logLabel
    ? options.logLabel
    : "Placement/progression error:";
  const safeFallback = typeof fallbackMessage === "string" && fallbackMessage
    ? fallbackMessage
    : "Unable to process request.";

  try {
    const safeErr = error !== null && typeof error === "object" ? error : null;

    // 1. MongoDB duplicate-key error (409)
    if (safeErr && safeErr.code === 11000) {
      return res.status(409).json({
        success: false,
        code: typeof options.duplicateCode === "string" && options.duplicateCode ? options.duplicateCode : "CONFLICT",
        message: typeof options.duplicateMessage === "string" && options.duplicateMessage
          ? options.duplicateMessage
          : "A conflicting record already exists. Please refresh and try again."
      });
    }

    // 2. Explicit operational TRANSACTIONS_REQUIRED (503) — preserve structured contract
    if (
      safeErr &&
      safeErr.isOperational === true &&
      safeErr.status === 503 &&
      safeErr.code === "TRANSACTIONS_REQUIRED"
    ) {
      return res.status(503).json({
        success: false,
        code: "TRANSACTIONS_REQUIRED",
        message: typeof safeErr.message === "string" && safeErr.message
          ? safeErr.message
          : "This operation requires a transaction-capable MongoDB deployment.",
        ...(safeErr.atomicTransactionsSupported === false ? { atomicTransactionsSupported: false } : {})
      });
    }

    // 3. MongoDB connectivity / topology / outage errors (503)
    if (isMongoConnectivityError(safeErr)) {
      return res.status(503).json({
        success: false,
        code: "SERVICE_UNAVAILABLE",
        message: "Service is temporarily unavailable. Please try again shortly."
      });
    }

    // 4. Explicitly tagged operational domain/validation errors (integer 4xx only)
    if (
      safeErr &&
      safeErr.isOperational === true &&
      Number.isInteger(safeErr.status) &&
      safeErr.status >= 400 &&
      safeErr.status < 500
    ) {
      const safeCode = typeof safeErr.code === "string" && safeErr.code ? safeErr.code : defaultCode;
      const safeMessage = typeof safeErr.message === "string" && safeErr.message ? safeErr.message : safeFallback;
      return res.status(safeErr.status).json({
        success: false,
        code: safeCode,
        message: safeMessage,
        ...(options.includeExcludedRequests && Array.isArray(safeErr.excludedRequests)
          ? { excludedRequests: safeErr.excludedRequests }
          : {})
      });
    }

    // 5. Mongoose ValidationError / CastError (400)
    if (safeErr && (safeErr.name === "ValidationError" || safeErr.name === "CastError")) {
      return res.status(400).json({
        success: false,
        code: "INVALID_REQUEST",
        message: "Invalid request data or identifier."
      });
    }

    // 6. All unexpected / non-operational / runtime exceptions (500)
    console.error(logLabel, error);
    return res.status(500).json({
      success: false,
      code: defaultCode,
      message: safeFallback
    });
  } catch (handlerErr) {
    console.error(logLabel, handlerErr);
    return res.status(500).json({
      success: false,
      code: defaultCode,
      message: safeFallback
    });
  }
}

// Round 4B: Head Admin Only — Approve, verify, or reconcile official student placement
app.post(
  "/api/users/student/:username/official-placement/reconcile",
  rateLimitExpensive,
  requireAuth(["admin"], { requireActive: true }),
  placementService.requireHeadAdmin(),
  async (req, res) => {
    try {
      if (hasMongoOperators(req.body)) {
        return res.status(400).json({ success: false, message: "Invalid request: MongoDB operators not allowed." });
      }
      const targetUsername = normalizeUsername(decodeURIComponent(req.params.username || ""));
      if (!targetUsername || !/^[A-Za-z0-9_.-]{4,30}$/.test(targetUsername)) {
        return res.status(400).json({ success: false, message: "Invalid username format." });
      }

      const { action, targetPlacement, reason, expectedPlacementState, syncEditable } = req.body || {};
      const outcome = await placementService.reconcileStudentPlacement({
        targetUsername,
        action,
        targetPlacement,
        reason,
        headAdminUser: req.user,
        expectedPlacementState: expectedPlacementState || null,
        syncEditable: syncEditable !== false
      });

      invalidateUserCountsCache();
      fileSyncService.triggerSync();

      return res.json({
        success: true,
        message: `Official placement updated for student '${outcome.user.username}'.`,
        user: sanitizeUser(outcome.user),
        placement: placementService.compareStudentPlacement(outcome.user),
        ledgerEventId: outcome.ledgerEvent?.eventId || ""
      });
    } catch (error) {
      return sendPlacementProgressionErrorResponse(res, error, "Unable to reconcile official student placement.", {
        defaultCode: "RECONCILIATION_FAILED",
        logLabel: "Reconcile student placement error:"
      });
    }
  }
);

// Round 4B: Read-only Student Lifecycle Ledger query (Admin or owning Student only, bounded pagination)
app.get("/api/users/student/:username/ledger", requireAuth(["admin", "student"]), async (req, res) => {
  try {
    const targetUsername = normalizeUsername(decodeURIComponent(req.params.username || ""));
    if (!targetUsername || !/^[A-Za-z0-9_.-]{4,30}$/.test(targetUsername)) {
      return res.status(400).json({ success: false, message: "Invalid username format." });
    }

    const isAdmin = req.user.role === "admin";
    const isSelf = req.user.role === "student" && req.user.username.toLowerCase() === targetUsername.toLowerCase();
    if (!isAdmin && !isSelf) {
      return res.status(403).json({ success: false, message: "Forbidden: Students may only view their own lifecycle ledger." });
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const targetUser = await User.findOne({
      role: "student",
      $or: [
        { usernameLower: targetUsername.toLowerCase() },
        { username: new RegExp(`^${escapeRegex(targetUsername)}$`, "i") }
      ]
    }).select("id username").lean();

    if (!targetUser) {
      return res.status(404).json({ success: false, message: "Student account not found." });
    }

    const filter = targetUser.id
      ? {
          $or: [
            { studentId: targetUser.id },
            { studentId: { $in: ["", null] }, studentUsername: targetUser.username.toLowerCase() }
          ]
        }
      : { studentUsername: targetUser.username.toLowerCase() };
    const [items, total] = await Promise.all([
      StudentLifecycleLedger.find(filter)
        .sort({ eventAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select("-__v")
        .lean(),
      StudentLifecycleLedger.countDocuments(filter)
    ]);

    const safeItems = isAdmin
      ? items
      : items.map(ev => ({ ...ev, actorUsername: ev.actorRole === "student" ? ev.actorUsername : ev.actorRole }));

    return res.json({
      success: true,
      items: safeItems,
      total,
      page,
      limit
    });
  } catch (error) {
    console.error("Get student ledger error:", error);
    return res.status(500).json({ success: false, message: "Unable to retrieve student lifecycle ledger." });
  }
});

// ============================================================================
// ROUND 4C: STUDENT SEMESTER ADVANCEMENT, HEAD ADMIN BULK APPROVAL & GRADUATION
// ============================================================================

// Student self-service: submit semester advancement request anchored to verified officialPlacement
app.post(
  "/api/advancement-requests",
  rateLimitExpensive,
  requireAuth(["student"], { requireActive: true }),
  async (req, res) => {
    try {
      if (hasMongoOperators(req.body)) {
        return res.status(400).json({ success: false, message: "Invalid request: MongoDB operators not allowed." });
      }
      const outcome = await progressionService.submitAdvancementRequest({
        studentUser: req.user,
        body: req.body || {}
      });
      return res.status(201).json({
        success: true,
        message: outcome.transition?.graduates
          ? "Graduation advancement request submitted for Head Admin batch approval."
          : `Advancement request to ${outcome.transition?.targetSemester} submitted for Head Admin batch approval.`,
        request: outcome.request,
        transition: outcome.transition
      });
    } catch (error) {
      return sendPlacementProgressionErrorResponse(res, error, "Unable to submit semester advancement request.", {
        defaultCode: "ADVANCEMENT_REQUEST_FAILED",
        logLabel: "Submit advancement request error:"
      });
    }
  }
);

// Student self-service: view own advancement request status & history (read-only archive safe)
app.get("/api/advancement-requests/my", requireAuth(["student"]), async (req, res) => {
  try {
    const queryUser = typeof req.query.studentUsername === "string"
      ? req.query.studentUsername.trim()
      : (typeof req.query.username === "string" ? req.query.username.trim() : "");
    if (queryUser && queryUser.toLowerCase() !== String(req.user.username || "").toLowerCase()) {
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN_IDOR",
        message: "Access forbidden: Students may only view their own advancement requests."
      });
    }
    if (typeof req.query.studentId === "string" && req.query.studentId.trim() && req.query.studentId.trim() !== req.user.id) {
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN_IDOR",
        message: "Access forbidden: Students may only view their own advancement requests."
      });
    }
    const [requests, dbUser] = await Promise.all([
      progressionService.getStudentAdvancementRequests(req.user),
      User.findOne({ id: req.user.id, role: "student" }).lean()
    ]);

    let eligibility = {
      canSubmit: false,
      code: "USER_NOT_FOUND",
      message: "Student account not found.",
      hasPendingRequest: false
    };

    if (dbUser) {
      const effectiveStatus = getEffectiveAccountStatus(dbUser);
      const comparison = placementService.compareStudentPlacement(dbUser);
      const pendingReq = requests.find(r => r.status === "pending") || null;

      if (effectiveStatus !== "active") {
        eligibility = {
          canSubmit: false,
          code: "ACCOUNT_NOT_ACTIVE",
          status: effectiveStatus,
          message: effectiveStatus === "graduated"
            ? "Graduated student accounts have read-only archive access and cannot submit advancement requests."
            : `Advancement requests are available only for active student accounts (current status: '${effectiveStatus}').`,
          currentOfficialPlacement: comparison.hasVerifiedOfficial ? comparison.officialPlacement : null,
          editablePlacement: comparison.editablePlacement,
          placementState: comparison.placementState,
          hasPendingRequest: Boolean(pendingReq)
        };
      } else if (!comparison.hasVerifiedOfficial) {
        eligibility = {
          canSubmit: false,
          code: "OFFICIAL_PLACEMENT_UNVERIFIED",
          message: "Your official institutional placement has not been verified yet. Head Admin verification is required before requesting semester advancement.",
          currentOfficialPlacement: null,
          editablePlacement: comparison.editablePlacement,
          placementState: comparison.placementState,
          hasPendingRequest: Boolean(pendingReq)
        };
      } else if (comparison.placementState !== "aligned" || !comparison.aligned) {
        eligibility = {
          canSubmit: false,
          code: "PLACEMENT_PENDING_REVIEW",
          message: "Your profile placement edits differ from official institutional records and remain pending Head Admin review before advancement can be requested.",
          currentOfficialPlacement: comparison.officialPlacement,
          editablePlacement: comparison.editablePlacement,
          placementState: comparison.placementState,
          hasPendingRequest: Boolean(pendingReq)
        };
      } else {
        let transition = null;
        try {
          transition = await progressionService.resolveSemesterTransitionForPlacement(comparison.officialPlacement);
        } catch (tErr) {
          console.error("Resolve semester transition error:", tErr);
          const safeTErr = tErr !== null && typeof tErr === "object" ? tErr : null;
          const isOperationalTransitionErr = Boolean(
            safeTErr &&
            safeTErr.isOperational === true &&
            Number.isInteger(safeTErr.status) &&
            safeTErr.status >= 400 &&
            safeTErr.status < 500
          );
          transition = {
            valid: false,
            code: isOperationalTransitionErr && typeof safeTErr.code === "string" && safeTErr.code
              ? safeTErr.code
              : "TRANSITION_UNAVAILABLE",
            message: isOperationalTransitionErr && typeof safeTErr.message === "string" && safeTErr.message
              ? safeTErr.message
              : "Unable to resolve next-semester transition right now. Please try again later."
          };
        }

        if (!transition || !transition.valid) {
          eligibility = {
            canSubmit: false,
            code: transition?.code || "TRANSITION_UNAVAILABLE",
            message: transition?.message || "Next-semester transition is not currently configured or operational.",
            currentOfficialPlacement: comparison.officialPlacement,
            editablePlacement: comparison.editablePlacement,
            placementState: comparison.placementState,
            hasPendingRequest: Boolean(pendingReq)
          };
        } else if (pendingReq) {
          eligibility = {
            canSubmit: false,
            hasPendingRequest: true,
            code: "DUPLICATE_PENDING_ADVANCEMENT_REQUEST",
            message: "You already have a pending advancement request awaiting Head Admin batch approval.",
            currentOfficialPlacement: comparison.officialPlacement,
            editablePlacement: comparison.editablePlacement,
            placementState: comparison.placementState,
            requestedCourseYear: transition.targetCourseYear,
            requestedNextSemester: transition.targetSemester,
            targetAcademicYear: transition.targetAcademicYear,
            graduates: Boolean(transition.graduates)
          };
        } else {
          eligibility = {
            canSubmit: true,
            hasPendingRequest: false,
            code: "ELIGIBLE",
            message: transition.graduates
              ? "Eligible to submit a Semester 6 completion advancement request (Head Admin bulk approval automatically graduates valid students)."
              : `Eligible to request advancement to ${transition.targetSemester} (${transition.targetAcademicYear}). Requires Head Admin batch approval.`,
            currentOfficialPlacement: comparison.officialPlacement,
            editablePlacement: comparison.editablePlacement,
            placementState: comparison.placementState,
            requestedCourseYear: transition.targetCourseYear,
            requestedNextSemester: transition.targetSemester,
            targetAcademicYear: transition.targetAcademicYear,
            graduates: Boolean(transition.graduates)
          };
        }
      }
    }

    return res.json({ success: true, requests, eligibility });
  } catch (error) {
    return sendPlacementProgressionErrorResponse(res, error, "Unable to retrieve advancement requests.", {
      defaultCode: "ADVANCEMENT_HISTORY_FAILED",
      logLabel: "Get own advancement requests error:"
    });
  }
});

// View single advancement request (owning student or admin only; IDOR locked)
app.get("/api/advancement-requests/:requestId", requireAuth(["student", "admin"]), async (req, res) => {
  try {
    const requestItem = await progressionService.getAdvancementRequestById(req.params.requestId, req.user);
    return res.json({ success: true, request: requestItem });
  } catch (error) {
    return sendPlacementProgressionErrorResponse(res, error, "Unable to retrieve advancement request.", {
      defaultCode: "ADVANCEMENT_LOOKUP_FAILED",
      logLabel: "Get advancement request error:"
    });
  }
});

// Active owning student may cancel their own pending request
app.post(
  "/api/advancement-requests/:requestId/cancel",
  rateLimitExpensive,
  requireAuth(["student"], { requireActive: true }),
  async (req, res) => {
    try {
      const updated = await progressionService.cancelStudentAdvancementRequest(req.params.requestId, req.user);
      return res.json({ success: true, message: "Advancement request cancelled.", request: updated });
    } catch (error) {
      return sendPlacementProgressionErrorResponse(res, error, "Unable to cancel advancement request.", {
        defaultCode: "ADVANCEMENT_CANCEL_FAILED",
        logLabel: "Cancel advancement request error:"
      });
    }
  }
);

// Explicit lockdown: prohibit direct student/admin status tampering or per-student approval bypass
app.all(
  ["/api/advancement-requests/:requestId", "/api/advancement-requests/:requestId/approve"],
  requireAuth(),
  (req, res, next) => {
    if (req.method === "GET") return next();
    return res.status(403).json({
      success: false,
      code: "INDIVIDUAL_APPROVAL_PROHIBITED",
      message: "Individual request approval or direct status modification is prohibited. Advancement requests are processed only via Head Admin semester-wise bulk approval."
    });
  }
);

// Head Admin Only: list pending requests grouped by current semester
app.get(
  "/api/admin/progression/requests/pending",
  requireAuth(["admin"], { requireActive: true }),
  placementService.requireHeadAdmin(),
  async (req, res) => {
    try {
      const groups = await progressionService.getPendingRequestsGroupedBySemester({ headAdminUser: req.user });
      return res.json({ success: true, groups });
    } catch (error) {
      return sendPlacementProgressionErrorResponse(res, error, "Unable to retrieve pending advancement requests.", {
        defaultCode: "PROGRESSION_LIST_FAILED",
        logLabel: "List pending advancement groups error:"
      });
    }
  }
);

// Head Admin Only: read-only semester batch preview (zero DB mutations)
const handlePreviewProgressionBatch = async (req, res) => {
  try {
    const input = req.method === "GET" ? (req.query || {}) : (req.body || {});
    if (hasMongoOperators(input)) {
      return res.status(400).json({ success: false, message: "Invalid request: MongoDB operators not allowed." });
    }
    if (
      input.division !== undefined ||
      input.newDivision !== undefined ||
      input.targetDivision !== undefined ||
      input.divisionTransfers !== undefined
    ) {
      return res.status(403).json({
        success: false,
        code: "DIVISION_TRANSFER_PROHIBITED",
        message: "Division transfers are prohibited for the current and upcoming semester."
      });
    }
    const preview = await progressionService.previewSemesterAdvancementBatch({
      sourceSemester: input.sourceSemester,
      targetAcademicYear: input.targetAcademicYear || "",
      headAdminUser: req.user
    });
    return res.json({ success: true, preview });
  } catch (error) {
    return sendPlacementProgressionErrorResponse(res, error, "Unable to preview semester advancement batch.", {
      defaultCode: "BATCH_PREVIEW_FAILED",
      logLabel: "Preview progression batch error:"
    });
  }
};

app.get(
  "/api/admin/progression/batches/preview",
  requireAuth(["admin"], { requireActive: true }),
  placementService.requireHeadAdmin(),
  handlePreviewProgressionBatch
);

app.post(
  "/api/admin/progression/batches/preview",
  requireAuth(["admin"], { requireActive: true }),
  placementService.requireHeadAdmin(),
  handlePreviewProgressionBatch
);

// Head Admin Only: execute semester-wise bulk approval (with automatic Sem-6 graduation)
app.post(
  "/api/admin/progression/batches/execute",
  rateLimitExpensive,
  requireAuth(["admin"], { requireActive: true }),
  placementService.requireHeadAdmin(),
  async (req, res) => {
    try {
      if (hasMongoOperators(req.body)) {
        return res.status(400).json({ success: false, message: "Invalid request: MongoDB operators not allowed." });
      }
      const body = req.body && typeof req.body === "object" ? req.body : {};
      if (
        body.division !== undefined ||
        body.newDivision !== undefined ||
        body.targetDivision !== undefined ||
        body.divisionTransfers !== undefined
      ) {
        return res.status(403).json({
          success: false,
          code: "DIVISION_TRANSFER_PROHIBITED",
          message: "Division transfers are prohibited during semester advancement."
        });
      }
      const headerOpId = typeof req.headers["x-idempotency-key"] === "string"
        ? req.headers["x-idempotency-key"].trim()
        : "";
      const operationId = body.operationId !== undefined ? body.operationId : (body.idempotencyKey || headerOpId);

      const outcome = await progressionService.executeSemesterAdvancementBatch({
        sourceSemester: body.sourceSemester,
        targetAcademicYear: body.targetAcademicYear || "",
        operationId,
        excludedStudentIds: body.excludedStudentIds,
        expectedEligibleStudentIds: body.expectedEligibleStudentIds,
        headAdminUser: req.user
      });

      if (!outcome.idempotentReplay) {
        invalidateUserCountsCache();
        fileSyncService.triggerSync();
      }

      return res.json({
        success: true,
        idempotentReplay: Boolean(outcome.idempotentReplay),
        batch: outcome.batch
      });
    } catch (error) {
      return sendPlacementProgressionErrorResponse(res, error, "Unable to execute semester advancement batch.", {
        defaultCode: "BATCH_EXECUTION_FAILED",
        logLabel: "Execute progression batch error:",
        includeExcludedRequests: true
      });
    }
  }
);

// Head Admin Only: list executed progression batches (paginated)
app.get(
  "/api/admin/progression/batches",
  requireAuth(["admin"], { requireActive: true }),
  placementService.requireHeadAdmin(),
  async (req, res) => {
    try {
      const result = await progressionService.listProgressionBatches({
        sourceSemester: req.query.sourceSemester || "",
        page: req.query.page,
        limit: req.query.limit,
        headAdminUser: req.user
      });
      return res.json({ success: true, ...result });
    } catch (error) {
      return sendPlacementProgressionErrorResponse(res, error, "Unable to list progression batches.", {
        defaultCode: "BATCH_LIST_FAILED",
        logLabel: "List progression batches error:"
      });
    }
  }
);

// Head Admin Only: inspect a specific executed batch by batchId or operationId
app.get(
  "/api/admin/progression/batches/:batchId",
  requireAuth(["admin"], { requireActive: true }),
  placementService.requireHeadAdmin(),
  async (req, res) => {
    try {
      const batch = await progressionService.getProgressionBatchResult(req.params.batchId, req.user);
      return res.json({ success: true, batch });
    } catch (error) {
      return sendPlacementProgressionErrorResponse(res, error, "Unable to retrieve progression batch.", {
        defaultCode: "BATCH_LOOKUP_FAILED",
        logLabel: "Get progression batch error:"
      });
    }
  }
);

// Head Admin Only: Graduation Correction (reverses incorrect 'graduated' -> 'active', no mandatory reason)
app.post(
  "/api/users/student/:username/graduation-correction",
  rateLimitExpensive,
  requireAuth(["admin"], { requireActive: true }),
  placementService.requireHeadAdmin(),
  async (req, res) => {
    try {
      if (hasMongoOperators(req.body)) {
        return res.status(400).json({ success: false, message: "Invalid request: MongoDB operators not allowed." });
      }
      const targetUsername = normalizeUsername(decodeURIComponent(req.params.username || ""));
      if (!targetUsername || !/^[A-Za-z0-9_.-]{4,30}$/.test(targetUsername)) {
        return res.status(400).json({ success: false, message: "Invalid username format." });
      }
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const forbiddenFields = [
        "status",
        "toStatus",
        "division",
        "newDivision",
        "targetDivision",
        "admissionYear",
        "academicYear",
        "semester",
        "courseYear",
        "officialPlacement",
        "placementState"
      ];
      for (const field of forbiddenFields) {
        if (body[field] !== undefined) {
          return res.status(403).json({
            success: false,
            code: "FORBIDDEN_GRADUATION_CORRECTION_FIELD",
            message: `Field '${field}' is not permitted in graduation correction. Reversal safely restores verified pre-graduation placement.`
          });
        }
      }

      const headerOpId = typeof req.headers["x-idempotency-key"] === "string"
        ? req.headers["x-idempotency-key"].trim()
        : "";
      const operationId = body.operationId !== undefined ? body.operationId : (body.idempotencyKey || headerOpId);

      const outcome = await progressionService.correctStudentGraduation({
        targetUsername,
        confirmCorrection: body.confirmCorrection,
        reason: body.reason,
        operationId,
        headAdminUser: req.user
      });

      invalidateUserCountsCache();
      fileSyncService.triggerSync();

      return res.json({
        success: true,
        message: `Graduation reversed for student '${outcome.user.username}'. Account restored to active status.`,
        user: sanitizeUser(outcome.user),
        correctedBy: outcome.correctedBy,
        correctedAt: outcome.correctedAt,
        ledgerEventId: outcome.ledgerEvent?.eventId || ""
      });
    } catch (error) {
      return sendPlacementProgressionErrorResponse(res, error, "Unable to reverse student graduation status.", {
        defaultCode: "GRADUATION_CORRECTION_FAILED",
        logLabel: "Graduation correction error:"
      });
    }
  }
);

app.patch("/api/users/:role/:username/status", rateLimitExpensive, requireAuth(["admin"]), async (req, res) => {
  try {
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "Invalid request: MongoDB operators not allowed." });
    }

    const targetRole = String(req.params.role || "").trim().toLowerCase();
    if (!validRole(targetRole)) {
      return res.status(400).json({ success: false, message: "Invalid account role." });
    }

    const targetUsername = normalizeUsername(decodeURIComponent(req.params.username || ""));
    if (!targetUsername || !/^[A-Za-z0-9_.-]{4,30}$/.test(targetUsername)) {
      return res.status(400).json({ success: false, message: "Invalid username format. Must be 4-30 characters [A-Za-z0-9_.-]." });
    }

    const { toStatus, status: statusAlias, reason, exitAcademicYear, confirmReactivation, operationId } = req.body || {};
    const rawTargetStatus = toStatus !== undefined ? toStatus : statusAlias;
    if (typeof rawTargetStatus !== "string" || !rawTargetStatus.trim()) {
      return res.status(400).json({ success: false, code: "STATUS_REQUIRED", message: "Target lifecycle status 'toStatus' is required." });
    }
    const cleanTargetStatus = stripHtmlTags(rawTargetStatus).trim().toLowerCase();

    if (reason !== undefined && typeof reason !== "string") {
      return res.status(400).json({ success: false, message: "Lifecycle transition reason must be a string." });
    }
    if (exitAcademicYear !== undefined && typeof exitAcademicYear !== "string") {
      return res.status(400).json({ success: false, message: "exitAcademicYear must be a string." });
    }
    if (
      (reason !== undefined && containsDangerousHtml(reason)) ||
      (exitAcademicYear !== undefined && containsDangerousHtml(exitAcademicYear))
    ) {
      return res.status(400).json({ success: false, message: "Input fields cannot contain HTML or script tags." });
    }

    const targetUser = await User.findOne({
      role: targetRole,
      $or: [
        { usernameLower: targetUsername.toLowerCase() },
        { username: new RegExp(`^${escapeRegex(targetUsername)}$`, "i") }
      ]
    });
    if (!targetUser) {
      return res.status(404).json({ success: false, message: "Account not found." });
    }

    // Designated Head Admin account protection: Regular Admins cannot suspend/deactivate/change status of Head Admins
    if (isReservedHeadAdminAccount(targetUser) && !placementService.isDesignatedHeadAdmin(req.user)) {
      return res.status(403).json({
        success: false,
        code: "HEAD_ADMIN_REQUIRED",
        message: "Forbidden: Only a designated Head Admin can change the status of a designated Head Admin account."
      });
    }

    const currentStatus = getEffectiveAccountStatus(targetUser);
    if (targetRole === "student" && (cleanTargetStatus === "graduated" || currentStatus === "graduated")) {
      if (!placementService.isDesignatedHeadAdmin(req.user)) {
        return res.status(403).json({
          success: false,
          code: "HEAD_ADMIN_REQUIRED",
          message: "Forbidden: Only a designated Head Admin can graduate or reactivate a graduated student."
        });
      }
      if (cleanTargetStatus === "graduated" && String(targetUser.placementState || "").trim().toLowerCase() === "student_modified_pending_review") {
        return res.status(409).json({
          success: false,
          code: "PLACEMENT_RECONCILIATION_REQUIRED",
          message: "Cannot graduate student while editable placement changes remain pending Head Admin reconciliation."
        });
      }
    }

    const transitionCheck = User.validateStatusTransition(targetRole, currentStatus, cleanTargetStatus, {
      confirmReactivation: confirmReactivation === true
    });
    if (!transitionCheck.allowed) {
      return res.status(transitionCheck.status).json({
        success: false,
        code: transitionCheck.code,
        message: transitionCheck.message
      });
    }

    if (transitionCheck.unchanged) {
      return res.json({
        success: true,
        unchanged: true,
        message: `Account '${targetUser.username}' is already '${currentStatus}'.`,
        user: sanitizeUser(targetUser)
      });
    }

    const cleanReason = stripHtmlTags(String(reason || "")).trim();
    if (!cleanReason) {
      return res.status(400).json({
        success: false,
        code: "STATUS_REASON_REQUIRED",
        message: "A non-empty reason is required for account lifecycle status transitions."
      });
    }
    if (cleanReason.length > 500) {
      return res.status(400).json({ success: false, message: "Status reason cannot exceed 500 characters." });
    }

    if (targetRole === "admin" && currentStatus === "active" && cleanTargetStatus !== "active") {
      if (req.user && req.user.username && req.user.username.toLowerCase() === targetUser.username.toLowerCase()) {
        return res.status(400).json({
          success: false,
          code: "SELF_DEACTIVATION_PROHIBITED",
          message: "You cannot deactivate or suspend your own administrative account."
        });
      }
      const activeAdmins = await User.countDocuments({ role: "admin", ...ACTIVE_STATUS_FILTER });
      if (activeAdmins <= 1) {
        return res.status(400).json({
          success: false,
          code: "LAST_ADMIN_PROTECTION",
          message: "The last remaining active administrator account cannot be deactivated or suspended."
        });
      }
    }

    let resolvedExitYear = stripHtmlTags(String(exitAcademicYear || "")).trim();
    if (cleanTargetStatus === "active") {
      resolvedExitYear = "";
    } else if (!resolvedExitYear && User.TERMINAL_STATUSES.includes(cleanTargetStatus)) {
      resolvedExitYear = (await academicYearService.getActiveYearCode()) || "";
    }

    const cleanOperationId = operationId !== undefined && operationId !== null ? stripHtmlTags(String(operationId)).trim() : "";
    if (cleanOperationId.length > 100) {
      return res.status(400).json({ success: false, code: "INVALID_OPERATION_ID", message: "operationId cannot exceed 100 characters." });
    }
    if (targetRole === "student" && currentStatus === "graduated" && cleanTargetStatus === "active") {
      if (!placementService.hasVerifiedOfficialPlacement(targetUser)) {
        return res.status(409).json({
          success: false,
          code: "GRADUATION_CORRECTION_PLACEMENT_BLOCKED",
          message: "Cannot safely reactivate graduated student: Verified official placement record is required."
        });
      }
      if (cleanOperationId) {
        const dupGradCorr = await StudentLifecycleLedger.findOne({
          studentId: targetUser.id || String(targetUser._id),
          eventType: "graduation_correction",
          operationRef: cleanOperationId
        }).lean();
        if (dupGradCorr) {
          return res.status(409).json({
            success: false,
            code: "DUPLICATE_GRADUATION_CORRECTION",
            message: `Graduation correction operation '${cleanOperationId}' was already recorded for '${targetUser.username}'.`
          });
        }
      }
    }

    const now = new Date();
    const casCondition = currentStatus === "active"
      ? ACTIVE_STATUS_FILTER
      : { status: currentStatus };

    const historyEntry = {
      fromStatus: currentStatus,
      toStatus: cleanTargetStatus,
      changedAt: now,
      changedBy: req.user.username,
      reason: cleanReason,
      exitAcademicYear: resolvedExitYear
    };

    const runStatusTransition = async (session = null) => {
      const optSession = session ? { session } : {};
      const updated = await User.findOneAndUpdate(
        {
          _id: targetUser._id,
          role: targetRole,
          ...casCondition
        },
        {
          $set: {
            status: cleanTargetStatus,
            statusChangedAt: now,
            statusChangedBy: req.user.username,
            statusReason: cleanReason,
            exitAcademicYear: resolvedExitYear
          },
          $inc: { tokenVersion: 1, __v: 1 },
          $push: {
            statusHistory: {
              $each: [historyEntry],
              $slice: -25
            }
          }
        },
        { returnDocument: "after", runValidators: true, ...optSession }
      );

      if (!updated) {
        return null;
      }

      if (cleanTargetStatus !== "active") {
        const targetRegex = new RegExp(`^${escapeRegex(targetUser.username)}$`, "i");
        await PushSubscription.deleteMany({
          role: targetRole,
          $or: [
            { username: targetRegex },
            { userId: targetUser.id || String(targetUser._id) }
          ]
        }).setOptions(optSession);
      }

      if (targetRole === "student") {
        const prevOp = placementService.normalizeOfficialPlacement(targetUser);
        const ledgerPrevPlacement = prevOp.source
          ? prevOp
          : placementService.normalizePlacementTuple(targetUser);
        const ledgerNextPlacement = {
          ...ledgerPrevPlacement,
          ...(cleanTargetStatus === "graduated" && resolvedExitYear ? { academicYear: resolvedExitYear } : {})
        };
        const eventType =
          cleanTargetStatus === "graduated"
            ? "graduation"
            : (currentStatus === "graduated" && cleanTargetStatus === "active")
              ? "graduation_correction"
              : cleanTargetStatus === "transferred"
                ? "transfer_out"
                : cleanTargetStatus === "withdrawn"
                  ? "withdrawal"
                  : cleanTargetStatus === "suspended"
                    ? "suspension"
                    : "reactivation";

        await placementService.recordLifecycleLedgerEvent(
          {
            studentId: updated.id || String(updated._id),
            studentUsername: updated.username,
            eventType,
            previousPlacement: ledgerPrevPlacement,
            newPlacement: ledgerNextPlacement,
            previousStatus: currentStatus,
            newStatus: cleanTargetStatus,
            actorUsername: req.user.username,
            actorRole: placementService.isDesignatedHeadAdmin(req.user) ? "head_admin" : "admin",
            eventAt: now,
            operationRef: cleanOperationId || `status_transition:${now.getTime()}`,
            reason: cleanReason,
            metadata: {
              source: "patch_user_status",
              exitAcademicYear: resolvedExitYear
            }
          },
          optSession
        );
      }

      return updated;
    };

    let updatedUser = null;
    if (academicYearService.isTransactionSupported()) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          updatedUser = await runStatusTransition(session);
        });
      } finally {
        await session.endSession();
      }
    } else {
      const prevUserObj = targetUser.toObject();
      try {
        updatedUser = await runStatusTransition(null);
      } catch (statusTxErr) {
        if (updatedUser) {
          try {
            await User.updateOne(
              { _id: targetUser._id },
              {
                $set: {
                  status: prevUserObj.status,
                  statusChangedAt: prevUserObj.statusChangedAt || null,
                  statusChangedBy: prevUserObj.statusChangedBy || "",
                  statusReason: prevUserObj.statusReason || "",
                  exitAcademicYear: prevUserObj.exitAcademicYear || "",
                  statusHistory: prevUserObj.statusHistory || [],
                  tokenVersion: prevUserObj.tokenVersion || 0
                },
                $inc: { __v: 1 }
              }
            );
          } catch (rbErr) {
            console.error("[StatusTransition] Standalone rollback failed:", rbErr.message);
          }
        }
        throw statusTxErr;
      }
    }

    if (!updatedUser) {
      return res.status(409).json({
        success: false,
        code: "CONCURRENT_STATUS_CONFLICT",
        message: "Account lifecycle status changed concurrently. Please refresh and retry."
      });
    }

    console.log(
      `[AUDIT] Admin ${req.user.username} transitioned ${targetRole} account '${targetUser.username}' from '${currentStatus}' to '${cleanTargetStatus}' at ${now.toISOString()} (reason: ${cleanReason})`
    );

    invalidateUserCountsCache();
    fileSyncService.triggerSync();

    res.json({
      success: true,
      message: `Account '${updatedUser.username}' transitioned from '${currentStatus}' to '${cleanTargetStatus}'.`,
      user: sanitizeUser(updatedUser)
    });
  } catch (error) {
    console.error("Update user lifecycle status error:", error);
    res.status(500).json({ success: false, message: "Unable to update account lifecycle status." });
  }
});

app.delete("/api/users/:role/:username", requireAuth(["admin"]), async (req, res) => {
  try {
    const { role, username } = req.params;
    const targetRole = String(role || "").trim().toLowerCase();
    if (!validRole(targetRole)) {
      return res.status(400).json({ success: false, message: "Invalid account role." });
    }

    const targetUsername = normalizeUsername(decodeURIComponent(username || ""));
    if (!targetUsername || !/^[A-Za-z0-9_.-]{4,30}$/.test(targetUsername)) {
      return res.status(400).json({ success: false, message: "Invalid username format. Must be 4-30 characters [A-Za-z0-9_.-]." });
    }

    // Prohibit self-deletion by an authenticated administrator
    if (req.user && req.user.username && req.user.username.toLowerCase() === targetUsername.toLowerCase()) {
      return res.status(400).json({ success: false, message: "You cannot delete your own administrative account." });
    }

    if (targetRole === "admin") {
      const remainingActiveAdmins = await User.countDocuments({ role: "admin", ...ACTIVE_STATUS_FILTER });
      if (remainingActiveAdmins <= 1) {
        return res.status(400).json({ success: false, message: "The last remaining active administrator account cannot be deleted." });
      }
    }

    // Step 1: Verify target account exists
    const targetUser = await User.findOne({
      role: targetRole,
      $or: [
        { usernameLower: targetUsername.toLowerCase() },
        { username: new RegExp(`^${escapeRegex(targetUsername)}$`, "i") }
      ]
    });

    if (!targetUser) return res.status(404).json({ success: false, message: "Account not found." });

    // Designated Head Admin account protection: Regular Admins cannot delete Head Admin accounts
    if (isReservedHeadAdminAccount(targetUser) && !placementService.isDesignatedHeadAdmin(req.user)) {
      return res.status(403).json({
        success: false,
        code: "HEAD_ADMIN_REQUIRED",
        message: "Forbidden: Only a designated Head Admin can delete a designated Head Admin account."
      });
    }

    const effectiveTargetStatus = getEffectiveAccountStatus(targetUser);
    if (targetRole === "student" && effectiveTargetStatus === "graduated") {
      return res.status(409).json({
        success: false,
        code: "GRADUATED_DELETION_PROHIBITED",
        message: "Graduated student accounts and their historical academic archive cannot be permanently deleted."
      });
    }

    const canonicalUsername = targetUser.username;
    const normCanon = canonicalUsername.toLowerCase();
    const userRegex = new RegExp(`^${escapeRegex(canonicalUsername)}$`, "i");

    // Step 2: Atomic strict deletion verification boundary (ACCOUNT_DELETION_POLICY = strict)
    const executeAccountDeletion = async (session) => {
      const writeOpts = { session };

      if (targetRole === "admin") {
        const remainingActiveAdmins = await User.countDocuments({ role: "admin", ...ACTIVE_STATUS_FILTER }).session(session);
        if (remainingActiveAdmins <= 1) {
          return {
            earlyResponse: {
              status: 400,
              body: { success: false, message: "The last remaining active administrator account cannot be deleted." }
            }
          };
        }
      }

      // MongoDB transactions prohibit concurrent operations on the same ClientSession (ConflictingOperationInProgress);
      // run each collection dependency check sequentially within the transaction session.
      const allDbAtt = await Attendance.find({}).select("studentUsername facultyUsername records").setOptions(writeOpts).lean();
      const hasMarkRefs = Boolean(await Mark.exists({ $or: [{ studentUsername: userRegex }, { facultyUsername: userRegex }] }).session(session));
      const hasAssignRefs = Boolean(await Assignment.exists({
        $or: [
          { student: userRegex },
          { facultyUsername: userRegex },
          { "submissions.studentUsername": userRegex }
        ]
      }).session(session));
      const hasNoteRefs = Boolean(await Note.exists({ uploadedBy: userRegex }).session(session));
      const hasNoticeRefs = Boolean(await Notice.exists({
        $or: [
          { authorUsername: userRegex },
          { postedBy: userRegex },
          { postedByName: userRegex }
        ]
      }).session(session));
      const hasTimetableRefs = Boolean(await Timetable.exists({ faculty: userRegex }).session(session));
      const hasSyllabusRefs = Boolean(await Syllabus.exists({ uploadedBy: userRegex }).session(session));
      const hasSubscriptionRefs = Boolean(await PushSubscription.exists({
        role: targetRole,
        $or: [
          { username: userRegex },
          { userId: targetUser.id || String(targetUser._id) }
        ]
      }).session(session));
      const store = await AcademicStore.findOne({ storeKey: "default_academic_store" }).setOptions(writeOpts);

      const hasAttRefs = allDbAtt.some(doc =>
        doc && (
          String(doc.studentUsername || "").trim().toLowerCase() === normCanon ||
          String(doc.facultyUsername || "").trim().toLowerCase() === normCanon ||
          (doc.records && typeof doc.records === "object" && Object.keys(doc.records).some(k => !k.startsWith("$") && k.toLowerCase() === normCanon))
        )
      );

      let hasStoreRefs = false;
      let emptyShellStudentKey = null;
      if (store) {
        const hasStoreAtt = Array.isArray(store.dailyAttendance) && store.dailyAttendance.some(att =>
          att && (
            String(att.studentUsername || "").toLowerCase() === normCanon ||
            String(att.facultyUsername || "").toLowerCase() === normCanon ||
            (att.records && typeof att.records === "object" && Object.keys(att.records).some(k => !k.startsWith("$") && k.toLowerCase() === normCanon))
          )
        );
        const hasStoreAsgn = Array.isArray(store.assignments) && store.assignments.some(a =>
          a && (
            String(a.student || "").toLowerCase() === normCanon ||
            String(a.facultyUsername || "").toLowerCase() === normCanon
          )
        );
        const hasStoreDelAsgn = Array.isArray(store.deletedAssignments) && store.deletedAssignments.some(k =>
          String(k || "").toLowerCase().startsWith(`${normCanon}___`)
        );
        const hasStoreNotes = Array.isArray(store.notes) && store.notes.some(n =>
          n && String(n.uploadedBy || "").toLowerCase() === normCanon
        );
        const hasStoreNotices = Array.isArray(store.notices) && store.notices.some(n =>
          n && (String(n.authorUsername || "").toLowerCase() === normCanon || String(n.postedBy || "").toLowerCase() === normCanon)
        );
        const hasStoreTimetable = Array.isArray(store.timetable) && store.timetable.some(t =>
          t && String(t.faculty || "").toLowerCase() === normCanon
        );

        let hasStoreStudentData = false;
        if (store.students && typeof store.students === "object") {
          const studentKey = Object.keys(store.students).find(k => k.toLowerCase() === normCanon);
          if (studentKey && store.students[studentKey]) {
            const stuEntry = store.students[studentKey];
            const markVals = stuEntry.marks && typeof stuEntry.marks === "object" ? Object.values(stuEntry.marks) : [];
            const attVals = stuEntry.attendance && typeof stuEntry.attendance === "object" ? Object.keys(stuEntry.attendance) : [];
            if (markVals.length > 0 || attVals.length > 0) {
              hasStoreStudentData = true;
            } else {
              emptyShellStudentKey = studentKey;
            }
          }
        }
        hasStoreRefs = hasStoreAtt || hasStoreAsgn || hasStoreDelAsgn || hasStoreNotes || hasStoreNotices || hasStoreTimetable || hasStoreStudentData;
      }

      const dependencies = {
        attendance: hasAttRefs,
        marks: hasMarkRefs,
        assignments: hasAssignRefs,
        notes: hasNoteRefs,
        notices: hasNoticeRefs,
        timetable: hasTimetableRefs,
        syllabus: hasSyllabusRefs,
        pushSubscriptions: hasSubscriptionRefs,
        academicStore: hasStoreRefs
      };

      if (Object.values(dependencies).some(Boolean)) {
        return {
          earlyResponse: {
            status: 409,
            body: {
              success: false,
              code: "PERMANENT_DELETION_BLOCKED",
              dependencies,
              message: "Account has existing academic records, dependent records, or subscriptions and cannot be permanently deleted. Use account deactivation/status transition instead."
            }
          }
        };
      }

      if (emptyShellStudentKey && store && store.students) {
        delete store.students[emptyShellStudentKey];
        store.markModified("students");
        await store.save(writeOpts);
      }

      const deleteResult = await User.deleteOne({ _id: targetUser._id }, writeOpts);
      if (deleteResult.deletedCount === 0) {
        return {
          earlyResponse: { status: 404, body: { success: false, message: "Account not found." } }
        };
      }
      if (targetRole === "admin") {
        console.log(`[AUDIT] Admin ${req.user.username} deleted administrator account ${canonicalUsername} at ${new Date().toISOString()}`);
      }
      return { earlyResponse: null };
    };

    const outcomeDel = await academicYearService.runWithYearMutationGuard(async () => {
      if (!academicYearService.isTransactionSupported()) {
        return {
          earlyResponse: {
            status: 503,
            body: {
              success: false,
              code: "TRANSACTIONS_REQUIRED",
              atomicTransactionsSupported: false,
              message: "Account deletion rejected: Deleting accounts across user and academic collections requires a transaction-capable MongoDB deployment (replica set or sharded cluster)."
            }
          }
        };
      }

      const session = await mongoose.startSession();
      let txResult = null;
      try {
        await session.withTransaction(async () => {
          txResult = null;
          txResult = await executeAccountDeletion(session);
        });
      } finally {
        await session.endSession();
      }
      return txResult;
    });

    if (outcomeDel?.earlyResponse) {
      return res.status(outcomeDel.earlyResponse.status).json(outcomeDel.earlyResponse.body);
    }

    // Step 5: Invalidate caches and trigger synchronization
    invalidateUserCountsCache();
    fileSyncService.triggerSync();

    const remaining = await User.countDocuments();
    res.json({ success: true, message: "Account and details removed permanently from MongoDB.", remaining });
  } catch (error) {
    console.error("Delete user error:", error);
    res.status(500).json({ success: false, message: "Unable to delete the user." });
  }
});

// Per-account login throttling store (keyed by IP+username AND username-only) with exponential backoff
const accountLoginFailures = new Map();
const accountThrottleCleanupTimer = NO_RUNTIME_SIDE_EFFECTS
  ? null
  : setInterval(() => {
      const now = Date.now();
      for (const [key, record] of accountLoginFailures.entries()) {
        if (now - record.lastFailure > 15 * 60 * 1000) {
          accountLoginFailures.delete(key);
        }
      }
    }, 60000);
if (accountThrottleCleanupTimer && accountThrottleCleanupTimer.unref) accountThrottleCleanupTimer.unref();

// Dummy scrypt hash strictly matching real scrypt parameters (64 bytes derived, 16-byte salt, N=16384, r=8, p=1)
const DUMMY_SCRYPT_SALT = Buffer.alloc(16, 0x42).toString("base64url");
const DUMMY_SCRYPT_HASH = Buffer.alloc(64, 0x42).toString("base64url");
const DUMMY_SCRYPT_STRING = `scrypt$16384$8$1$${DUMMY_SCRYPT_SALT}$${DUMMY_SCRYPT_HASH}`;

app.post("/api/auth/login", rateLimitLogin, async (req, res) => {
  try {
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "Invalid request: MongoDB operators not allowed." });
    }

    const { role, username, password, portal } = req.body || {};
    if (typeof role !== "string" || typeof username !== "string" || typeof password !== "string") {
      return res.status(400).json({ success: false, message: "Invalid input types: expected string values." });
    }
    if (portal !== undefined && typeof portal !== "string") {
      return res.status(400).json({ success: false, message: "Invalid input types: expected string values." });
    }
    const isHeadAdminPortalLogin = typeof portal === "string" && portal.trim().toLowerCase() === "head_admin";

    if (!validRole(role) || !username.trim() || !password) {
      return res.status(400).json({ success: false, message: "Role, username and password are required." });
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      return res.status(400).json({ success: false, message: `Password cannot exceed ${MAX_PASSWORD_LENGTH} characters.` });
    }
    if (isHeadAdminPortalLogin && role !== "admin") {
      return res.status(403).json({
        success: false,
        code: "HEAD_ADMIN_REQUIRED",
        message: "Access denied: This login is restricted to authorized Head Admin accounts."
      });
    }

    const normUsername = normalizeUsername(username).toLowerCase();
    const clientIp = normalizeClientIp(req.ip || req.socket?.remoteAddress || "unknown");
    const ipUserKey = `ip:${clientIp}:${normUsername}`;
    const userOnlyKey = `user:${normUsername}`;

    const ipUserRecord = accountLoginFailures.get(ipUserKey);
    const userOnlyRecord = accountLoginFailures.get(userOnlyKey);

    // 1. IP + username throttle (threshold 5 failures with exponential backoff)
    if (ipUserRecord && ipUserRecord.count >= 5) {
      const delayMs = Math.min(15 * 60 * 1000, Math.pow(2, ipUserRecord.count - 5) * 1000);
      const elapsed = Date.now() - ipUserRecord.lastFailure;
      if (elapsed < delayMs) {
        const retryAfterSeconds = Math.ceil((delayMs - elapsed) / 1000);
        res.setHeader("Retry-After", retryAfterSeconds);
        return res.status(429).json({
          success: false,
          message: `Too many failed login attempts for this account. Please retry in ${retryAfterSeconds} seconds.`,
          retryAfter: retryAfterSeconds
        });
      }
    }

    // 2. Username-only throttle (threshold 15 failures across rotating IPs)
    if (userOnlyRecord && userOnlyRecord.count >= 15) {
      const delayMs = Math.min(15 * 60 * 1000, Math.pow(2, userOnlyRecord.count - 15) * 1000);
      const elapsed = Date.now() - userOnlyRecord.lastFailure;
      if (elapsed < delayMs) {
        const retryAfterSeconds = Math.ceil((delayMs - elapsed) / 1000);
        res.setHeader("Retry-After", retryAfterSeconds);
        return res.status(429).json({
          success: false,
          message: `Too many failed login attempts for this account. Please retry in ${retryAfterSeconds} seconds.`,
          retryAfter: retryAfterSeconds
        });
      }
    }

    const user = await User.findOne({
      role,
      $or: [
        { usernameLower: normUsername },
        { username: new RegExp(`^${escapeRegex(normalizeUsername(username))}$`, "i") }
      ]
    });

    let isMatch = false;
    if (user && user.passwordHash) {
      isMatch = await verifyPassword(password, user.passwordHash);
    } else {
      // Dummy check with exact parameter & length equalization against username enumeration
      await verifyPassword(password, DUMMY_SCRYPT_STRING);
    }

    if (!user || !isMatch) {
      const now = Date.now();
      const curIp = accountLoginFailures.get(ipUserKey) || { count: 0, lastFailure: 0 };
      curIp.count += 1;
      curIp.lastFailure = now;
      accountLoginFailures.set(ipUserKey, curIp);

      const curUser = accountLoginFailures.get(userOnlyKey) || { count: 0, lastFailure: 0 };
      curUser.count += 1;
      curUser.lastFailure = now;
      accountLoginFailures.set(userOnlyKey, curUser);

      return res.status(401).json({ success: false, message: "Invalid username or password." });
    }

    // Reset account throttle records on successful password authentication
    accountLoginFailures.delete(ipUserKey);
    accountLoginFailures.delete(userOnlyKey);

    const effectiveStatus = getEffectiveAccountStatus(user);
    if (effectiveStatus === "graduated") {
      if (GRADUATED_ARCHIVE_ACCESS === "disabled") {
        return res.status(403).json({
          success: false,
          code: "ACCOUNT_GRADUATED",
          status: "graduated",
          message: "Portal access for graduated student accounts is currently disabled."
        });
      }
      const token = generateAuthToken(user);
      await createPersistentSession(req, res, user);
      return res.json({
        success: true,
        archiveReadOnly: true,
        token,
        user: sanitizeUser(user)
      });
    }

    if (effectiveStatus !== "active") {
      const isPendingFac = user.role === "faculty" && effectiveStatus === "pending";
      const isRejectedFac = user.role === "faculty" && effectiveStatus === "rejected";
      return res.status(403).json({
        success: false,
        code: isPendingFac
          ? "FACULTY_PENDING_APPROVAL"
          : (isRejectedFac ? "FACULTY_REGISTRATION_REJECTED" : "ACCOUNT_INACTIVE"),
        status: effectiveStatus,
        message: isPendingFac
          ? "Your faculty account is pending administrator approval. Please wait for an administrator to approve your registration before logging in."
          : (isRejectedFac
            ? "Your faculty registration was rejected by the administrator. Please contact the college office for assistance."
            : "This account is currently inactive or disabled. Please contact the administrator.")
      });
    }

    // Dedicated Head Admin login gate: reject non-designated Admins BEFORE issuing any session token or cookie
    if (isHeadAdminPortalLogin && !placementService.isDesignatedHeadAdmin(user)) {
      return res.status(403).json({
        success: false,
        code: "HEAD_ADMIN_REQUIRED",
        message: "Access denied: This login is restricted to authorized Head Admin accounts."
      });
    }

    const token = generateAuthToken(user);
    await createPersistentSession(req, res, user);
    res.json({ success: true, token, user: sanitizeUser(user) });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ success: false, message: "Unable to log in right now." });
  }
});

app.get("/api/auth/session", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!req.user) {
    return res.json({
      success: true,
      authenticated: false,
      user: null
    });
  }
  return res.json({
    success: true,
    authenticated: true,
    authMethod: req.authMethod || "cookie",
    archiveReadOnly: req.user.status === "graduated",
    isHeadAdmin: Boolean(req.user.isHeadAdmin),
    user: req.user
  });
});

app.post("/api/auth/logout", async (req, res) => {
  try {
    if (req.authMethod === "cookie" && req.authSessionIdHash) {
      // Cookie logout revokes only this browser/device session, keeping other sessions independent
      await AuthSession.deleteOne({ sessionIdHash: req.authSessionIdHash });
    } else if (req.authMethod === "bearer" && req.user && req.user.id) {
      // Bearer logout preserves legacy tokenVersion revocation semantics
      await User.updateOne({ id: req.user.id }, { $inc: { tokenVersion: 1 } });
    } else {
      // Best-effort cleanup if a raw cookie was present
      const cookies = parseCookies(req.headers?.cookie);
      if (cookies[SESSION_COOKIE_NAME]) {
        await AuthSession.deleteOne({ sessionIdHash: hashSessionId(cookies[SESSION_COOKIE_NAME]) }).catch(() => {});
      }
    }
    clearSessionCookie(req, res);
    res.json({ success: true, message: "Logged out successfully." });
  } catch (error) {
    console.error("Logout error:", error);
    clearSessionCookie(req, res);
    res.json({ success: true, message: "Logged out." });
  }
});

// ============================================================================
// PUBLIC FACULTY SELF-REGISTRATION & ADMIN APPROVAL WORKFLOW
// ============================================================================

const FACULTY_SELF_REG_ALLOWED_DIVISIONS_FALLBACK = ["Div A", "Div B"];

function sanitizeFacultyRegistrationReason(rawReason, fallback) {
  if (rawReason === undefined || rawReason === null) return fallback;
  if (typeof rawReason !== "string") return { error: "Reason must be a string." };
  if (containsDangerousHtml(rawReason)) return { error: "Reason cannot contain HTML or script tags." };
  const cleaned = stripHtmlTags(rawReason).trim();
  if (cleaned.length > 500) return { error: "Reason cannot exceed 500 characters." };
  return cleaned || fallback;
}

async function getPermittedFacultyRegistrationDivisions() {
  const allowed = new Set(["both divisions", "all divisions"]);
  try {
    const store = await AcademicStore.findOne({ storeKey: "default_academic_store" }).select("divisions").lean();
    const divMap = store && store.divisions && typeof store.divisions === "object" ? store.divisions : null;
    if (divMap) {
      Object.values(divMap).forEach(list => {
        if (Array.isArray(list)) {
          list.forEach(d => {
            const clean = String(d || "").trim().toLowerCase();
            if (clean) allowed.add(clean);
          });
        }
      });
    }
  } catch (_) {}
  if (allowed.size <= 2) {
    FACULTY_SELF_REG_ALLOWED_DIVISIONS_FALLBACK.forEach(d => allowed.add(d.toLowerCase()));
  }
  return allowed;
}

app.post("/api/auth/register-faculty", rateLimitRegistration, async (req, res) => {
  try {
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "Invalid request: MongoDB operators not allowed." });
    }

    const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    // Strictly ignore any client-supplied role, status, approvalStatus, permissions, isHeadAdmin,
    // tokenVersion, statusHistory, officialPlacement, placementState, or administrative flags.
    const { name, username, password, email, subject, subjects, subjectDivisions, department, profilePic } = body;

    if (typeof name !== "string" || typeof username !== "string" || typeof password !== "string" || typeof email !== "string") {
      return res.status(400).json({ success: false, message: "Full name, username, email, and password must be string values." });
    }
    if (department !== undefined && typeof department !== "string") {
      return res.status(400).json({ success: false, message: "Department must be a string." });
    }
    if (subject !== undefined && typeof subject !== "string") {
      return res.status(400).json({ success: false, message: "Subject must be a string." });
    }
    if (subjects !== undefined && !Array.isArray(subjects)) {
      return res.status(400).json({ success: false, message: "Subjects must be an array of strings." });
    }
    if (subjectDivisions !== undefined && (subjectDivisions === null || typeof subjectDivisions !== "object" || Array.isArray(subjectDivisions))) {
      return res.status(400).json({ success: false, message: "subjectDivisions must be a plain object." });
    }
    if (profilePic !== undefined && typeof profilePic !== "string") {
      return res.status(400).json({ success: false, message: "Profile picture must be a string." });
    }

    // Reserve HEAD_ADMIN_USERNAMES before DB lookups, password hashing, or duplicate checks (prevents squatting and existence oracle)
    const normUser = normalizeUsername(username);
    if (normUser && placementService.getConfiguredHeadAdminUsernames().has(normUser.toLowerCase())) {
      return res.status(403).json({
        success: false,
        code: "HEAD_ADMIN_REQUIRED",
        message: "Forbidden: Reserved Head Admin usernames cannot be used for faculty registration."
      });
    }

    if (profilePic !== undefined && profilePic !== "" && !isValidImageUrl(profilePic)) {
      return res.status(400).json({ success: false, message: "Invalid profile picture URL format." });
    }
    if (containsDangerousHtml(name) || containsDangerousHtml(department) || containsDangerousHtml(subject)) {
      return res.status(400).json({ success: false, message: "Input fields cannot contain HTML or script tags." });
    }

    const cleanDepartment = department !== undefined && department.trim()
      ? stripHtmlTags(department).trim()
      : "Department of Computer Science & Applications";
    if (cleanDepartment.length > 100) {
      return res.status(400).json({ success: false, message: "Department cannot exceed 100 characters." });
    }

    // Normalize and validate faculty subject selections against authoritative institutional catalog
    const rawSubjectsList = Array.isArray(subjects) && subjects.length > 0
      ? subjects
      : (subject && subject.trim() ? [subject] : []);
    if (rawSubjectsList.length > 20) {
      return res.status(400).json({ success: false, message: "Cannot request more than 20 subjects during registration." });
    }

    const seenSubjects = new Set();
    const candidateSubjects = [];
    for (const item of rawSubjectsList) {
      if (typeof item !== "string") {
        return res.status(400).json({ success: false, message: "Each subject must be a string." });
      }
      if (containsDangerousHtml(item)) {
        return res.status(400).json({ success: false, message: "Subjects cannot contain HTML or script tags." });
      }
      const cleanSub = stripHtmlTags(item).trim();
      if (!cleanSub) continue;
      if (cleanSub.length > 100 || cleanSub.startsWith("$")) {
        return res.status(400).json({ success: false, message: "Invalid subject identifier." });
      }
      const subKey = cleanSub.toLowerCase();
      if (!seenSubjects.has(subKey)) {
        seenSubjects.add(subKey);
        candidateSubjects.push(cleanSub);
      }
    }

    const catalog = await getAuthoritativeInstitutionalSubjects();
    if (catalog.unavailable || catalog.subjects.length === 0) {
      return res.status(503).json({
        success: false,
        code: "SUBJECT_CATALOG_UNAVAILABLE",
        message: "Institutional subject catalog is currently unavailable. Please contact the administrator."
      });
    }
    const catalogByLower = new Map(catalog.subjects.map(s => [s.id.toLowerCase(), s]));
    const facultySubjects = [];
    for (const candidate of candidateSubjects) {
      const matched = catalogByLower.get(candidate.toLowerCase());
      if (!matched) {
        return res.status(400).json({
          success: false,
          code: "INVALID_SUBJECT",
          message: `Invalid subject selection: '${candidate}' is not an available institutional subject.`
        });
      }
      facultySubjects.push(matched.id);
    }

    const primarySubject = facultySubjects.length > 0 ? facultySubjects[0] : "";
    const normEmail = normalizeEmail(email);

    const validation = validateUserFields({
      name,
      username: normUser,
      email: normEmail,
      role: "faculty",
      subject: primarySubject,
      subjects: facultySubjects
    });
    if (validation) {
      return res.status(400).json({ success: false, message: validation });
    }

    const passwordError = validatePasswordStrength(password);
    if (passwordError) {
      return res.status(400).json({ success: false, message: passwordError });
    }

    // Validate subjectDivisions safely (only allow selected subjects and permitted division labels)
    const cleanSubjectDivisions = {};
    if (subjectDivisions) {
      const permittedDivs = await getPermittedFacultyRegistrationDivisions();
      const selectedByLower = new Map(facultySubjects.map(s => [s.toLowerCase(), s]));
      for (const rawKey of Object.keys(subjectDivisions)) {
        if (rawKey === "__proto__" || rawKey === "constructor" || rawKey === "prototype" || rawKey.startsWith("$") || rawKey.includes(".")) {
          return res.status(400).json({ success: false, message: "Invalid subjectDivisions key." });
        }
        const matchedSubject = selectedByLower.get(rawKey.trim().toLowerCase());
        if (!matchedSubject) continue;
        const rawDivVal = subjectDivisions[rawKey];
        if (typeof rawDivVal !== "string" || containsDangerousHtml(rawDivVal)) {
          return res.status(400).json({ success: false, message: "Invalid division value in subjectDivisions." });
        }
        const cleanDivVal = stripHtmlTags(rawDivVal).trim();
        if (!cleanDivVal || cleanDivVal.length > 50) {
          return res.status(400).json({ success: false, message: "Invalid division value in subjectDivisions." });
        }
        const normalizedAlias = cleanDivVal.toLowerCase() === "division a" || cleanDivVal.toLowerCase() === "section a"
          ? "div a"
          : (cleanDivVal.toLowerCase() === "division b" || cleanDivVal.toLowerCase() === "section b" ? "div b" : cleanDivVal.toLowerCase());
        if (!permittedDivs.has(normalizedAlias)) {
          return res.status(400).json({ success: false, message: `Division '${cleanDivVal}' is not a valid institutional division.` });
        }
        const canonicalDiv = normalizedAlias === "div a"
          ? "Div A"
          : (normalizedAlias === "div b"
            ? "Div B"
            : (normalizedAlias === "both divisions" || normalizedAlias === "all divisions" ? "Both Divisions" : cleanDivVal));
        cleanSubjectDivisions[matchedSubject] = canonicalDiv;
      }
    }
    facultySubjects.forEach(s => {
      if (!cleanSubjectDivisions[s]) cleanSubjectDivisions[s] = "Both Divisions";
    });
    const primaryDivision = (primarySubject && cleanSubjectDivisions[primarySubject]) || "Both Divisions";

    // Cross-role uniqueness check for username and email
    const existingUsername = await User.findOne({
      $or: [
        { usernameLower: normUser.toLowerCase() },
        { username: new RegExp(`^${escapeRegex(normUser)}$`, "i") }
      ]
    });
    if (existingUsername) {
      return res.status(409).json({ success: false, message: "That username is already in use." });
    }

    const existingEmail = await User.findOne({ email: normEmail });
    if (existingEmail) {
      return res.status(409).json({ success: false, message: "That email address is already in use." });
    }

    const now = new Date();
    const pendingPushEnrollmentToken = crypto.randomBytes(32).toString("hex");
    const pendingPushTokenHash = crypto.createHash("sha256").update(pendingPushEnrollmentToken).digest("hex");
    const pendingPushTokenExpiresAt = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    const createdUser = await User.create({
      id: createId("faculty"),
      role: "faculty", // Strictly server-assigned
      status: "pending", // Mandatory pending approval state
      registrationSource: "self_registration",
      pendingPushTokenHash,
      pendingPushTokenExpiresAt,
      statusChangedAt: now,
      statusChangedBy: "system:self_registration",
      statusReason: "Public faculty registration submitted (pending administrator approval).",
      exitAcademicYear: "",
      statusHistory: [{
        fromStatus: "",
        toStatus: "pending",
        changedAt: now,
        changedBy: "system:self_registration",
        reason: "Public faculty registration submitted (pending administrator approval).",
        exitAcademicYear: ""
      }],
      name: stripHtmlTags(name.trim()),
      username: normUser,
      usernameLower: normUser.toLowerCase(),
      tokenVersion: 0,
      email: normEmail,
      subject: primarySubject,
      subjects: facultySubjects,
      subjectDivisions: cleanSubjectDivisions,
      department: cleanDepartment,
      division: primaryDivision,
      facultyAllocations: [],
      profilePic: profilePic ? profilePic.trim() : "",
      passwordHash: await hashPassword(password)
    });

    console.log(`[AUDIT] Public faculty self-registration submitted: username='${createdUser.username}' at ${now.toISOString()} (status: pending)`);
    invalidateUserCountsCache();
    fileSyncService.triggerSync();

    // Never issue a session token for pending faculty registrations.
    // pushEnrollmentToken ONLY permits attaching a Web Push endpoint to this pending registration.
    return res.status(201).json({
      success: true,
      pendingApproval: true,
      message: "Faculty registration submitted successfully. Your account is pending administrator approval before you can log in.",
      pushEnrollmentToken: pendingPushEnrollmentToken,
      pushEnrollmentExpiresAt: pendingPushTokenExpiresAt.toISOString(),
      user: sanitizeUser(createdUser)
    });
  } catch (error) {
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0] || "username or email";
      return res.status(409).json({ success: false, message: `That ${field} is already in use.` });
    }
    console.error("Faculty self-registration error:", error);
    return res.status(500).json({ success: false, message: "Unable to submit faculty registration right now." });
  }
});

app.get("/api/admin/faculty-registrations", requireAuth(["admin"]), async (req, res) => {
  try {
    const rawFilter = typeof req.query.status === "string" ? req.query.status.trim().toLowerCase() : "all";
    const allowedFilters = new Set(["all", "pending", "approved", "active", "rejected"]);
    if (!allowedFilters.has(rawFilter)) {
      return res.status(400).json({
        success: false,
        message: "Invalid status filter. Allowed values: all, pending, approved, active, rejected."
      });
    }

    let query;
    if (rawFilter === "pending") {
      query = { role: "faculty", status: "pending" };
    } else if (rawFilter === "rejected") {
      query = { role: "faculty", status: "rejected" };
    } else if (rawFilter === "approved" || rawFilter === "active") {
      query = { role: "faculty", status: "active", registrationSource: "self_registration" };
    } else {
      query = {
        role: "faculty",
        $or: [
          { status: { $in: ["pending", "rejected"] } },
          { registrationSource: "self_registration" }
        ]
      };
    }

    const [docs, pendingCount, approvedSelfRegCount, rejectedCount, activeFacultyCount] = await Promise.all([
      User.find(query).select("-passwordHash -pendingPushTokenHash -pendingPushTokenExpiresAt -__v").sort({ createdAt: -1 }).limit(500).lean(),
      User.countDocuments({ role: "faculty", status: "pending" }),
      User.countDocuments({ role: "faculty", status: "active", registrationSource: "self_registration" }),
      User.countDocuments({ role: "faculty", status: "rejected" }),
      User.countDocuments({ role: "faculty", ...ACTIVE_STATUS_FILTER })
    ]);

    return res.json({
      success: true,
      registrations: docs.map(u => sanitizeUser(u)),
      counts: {
        pending: pendingCount,
        approvedSelfRegistered: approvedSelfRegCount,
        activeFaculty: activeFacultyCount,
        rejected: rejectedCount,
        total: pendingCount + approvedSelfRegCount + rejectedCount
      }
    });
  } catch (error) {
    console.error("List faculty registrations error:", error);
    return res.status(500).json({ success: false, message: "Unable to retrieve faculty registrations." });
  }
});

async function handleFacultyRegistrationDecision(req, res, targetDecision) {
  try {
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "Invalid request: MongoDB operators not allowed." });
    }

    const rawUsername = decodeURIComponent(req.params.username || "");
    const targetUsername = normalizeUsername(rawUsername);
    if (!targetUsername || !/^[A-Za-z0-9_.-]{4,30}$/.test(targetUsername)) {
      return res.status(400).json({ success: false, message: "Invalid username format. Must be 4-30 characters [A-Za-z0-9_.-]." });
    }

    const isApprove = targetDecision === "active";
    const defaultReason = isApprove
      ? "Faculty registration approved by administrator."
      : "Faculty registration rejected by administrator.";
    const cleanReason = sanitizeFacultyRegistrationReason(req.body?.reason, defaultReason);
    if (typeof cleanReason === "object" && cleanReason.error) {
      return res.status(400).json({ success: false, message: cleanReason.error });
    }

    const targetUser = await User.findOne({
      role: "faculty",
      $or: [
        { usernameLower: targetUsername.toLowerCase() },
        { username: new RegExp(`^${escapeRegex(targetUsername)}$`, "i") }
      ]
    });
    if (!targetUser) {
      return res.status(404).json({ success: false, message: "Faculty registration not found." });
    }

    const currentStatus = getEffectiveAccountStatus(targetUser);
    if (currentStatus === "active") {
      return res.status(409).json({
        success: false,
        code: "ALREADY_APPROVED",
        message: isApprove
          ? `Faculty account '${targetUser.username}' is already approved and active.`
          : `Faculty account '${targetUser.username}' is already approved/active and cannot be rejected via the registration approval workflow.`
      });
    }
    if (currentStatus === "rejected") {
      return res.status(409).json({
        success: false,
        code: "ALREADY_REJECTED",
        message: isApprove
          ? `Faculty registration '${targetUser.username}' has already been rejected and cannot be approved.`
          : `Faculty registration '${targetUser.username}' has already been rejected.`
      });
    }
    if (currentStatus !== "pending") {
      return res.status(409).json({
        success: false,
        code: "INVALID_STATUS_TRANSITION",
        message: `Faculty account '${targetUser.username}' is in '${currentStatus}' status and cannot be ${isApprove ? "approved" : "rejected"} through registration review.`
      });
    }

    const now = new Date();
    const historyEntry = {
      fromStatus: "pending",
      toStatus: targetDecision,
      changedAt: now,
      changedBy: req.user.username,
      reason: cleanReason,
      exitAcademicYear: ""
    };

    // Atomic CAS strictly from 'pending' so concurrent or repeated approvals/rejections are blocked
    const updatedUser = await User.findOneAndUpdate(
      { _id: targetUser._id, role: "faculty", status: "pending" },
      {
        $set: {
          status: targetDecision,
          statusChangedAt: now,
          statusChangedBy: req.user.username,
          statusReason: cleanReason,
          exitAcademicYear: "",
          pendingPushTokenHash: "",
          pendingPushTokenExpiresAt: null
        },
        $inc: { tokenVersion: 1 },
        $push: {
          statusHistory: {
            $each: [historyEntry],
            $slice: -25
          }
        }
      },
      { returnDocument: "after", runValidators: true }
    );

    if (!updatedUser) {
      return res.status(409).json({
        success: false,
        code: "CONCURRENT_STATUS_CONFLICT",
        message: "Faculty registration status changed concurrently. Please refresh and retry."
      });
    }

    if (!isApprove) {
      const targetRegex = new RegExp(`^${escapeRegex(targetUser.username)}$`, "i");
      await PushSubscription.deleteMany({
        role: "faculty",
        $or: [
          { username: targetRegex },
          { userId: targetUser.id || String(targetUser._id) }
        ]
      });
    }

    console.log(
      `[AUDIT] Admin ${req.user.username} ${isApprove ? "approved" : "rejected"} faculty registration '${updatedUser.username}' at ${now.toISOString()} (reason: ${cleanReason})`
    );

    invalidateUserCountsCache();
    fileSyncService.triggerSync();

    // Send Web Push approval notification independently — delivery failure NEVER rolls back approval
    let pushNotification = null;
    if (isApprove) {
      try {
        pushNotification = await pushService.notifyFacultyApproved(updatedUser, {
          initiatedBy: req.user.username
        });
      } catch (pushErr) {
        console.warn("[WebPush] Non-fatal approval notification error:", pushErr.message);
        pushNotification = { total: 0, sent: 0, failed: 0, removed: 0, skipped: false, reason: "delivery_error", status: "failed" };
      }
    }

    return res.json({
      success: true,
      message: isApprove
        ? `Faculty account '${updatedUser.username}' approved and activated.`
        : `Faculty registration '${updatedUser.username}' has been rejected.`,
      user: sanitizeUser(updatedUser),
      ...(isApprove ? { pushNotification } : {})
    });
  } catch (error) {
    console.error(`Faculty registration ${targetDecision} error:`, error);
    return res.status(500).json({
      success: false,
      message: `Unable to ${targetDecision === "active" ? "approve" : "reject"} faculty registration.`
    });
  }
}

app.post("/api/admin/faculty-registrations/:username/approve", rateLimitExpensive, requireAuth(["admin"]), async (req, res) => {
  return handleFacultyRegistrationDecision(req, res, "active");
});

app.post("/api/admin/faculty-registrations/:username/reject", rateLimitExpensive, requireAuth(["admin"]), async (req, res) => {
  return handleFacultyRegistrationDecision(req, res, "rejected");
});

// Retry sending the approval Web Push notification for an already-approved faculty member without re-approving
app.post("/api/admin/faculty-registrations/:username/retry-approval-push", rateLimitExpensive, requireAuth(["admin"]), async (req, res) => {
  try {
    const rawUsername = typeof req.params.username === "string" ? req.params.username.trim() : "";
    if (!rawUsername || rawUsername.length > 50 || !/^[A-Za-z0-9_.-]+$/.test(rawUsername)) {
      return res.status(400).json({ success: false, message: "Invalid faculty username." });
    }
    const targetUser = await User.findOne({
      role: "faculty",
      $or: [
        { usernameLower: rawUsername.toLowerCase() },
        { username: new RegExp(`^${escapeRegex(rawUsername)}$`, "i") }
      ]
    });
    if (!targetUser) {
      return res.status(404).json({ success: false, message: "Faculty account not found." });
    }
    if (getEffectiveAccountStatus(targetUser) !== "active") {
      return res.status(409).json({
        success: false,
        code: "NOT_APPROVED",
        message: "Approval notifications can only be sent for approved active faculty accounts."
      });
    }
    if (targetUser.approvalPush && targetUser.approvalPush.status === "sent") {
      return res.status(409).json({
        success: false,
        code: "ALREADY_SENT",
        message: "Approval push notification has already been delivered to this faculty account."
      });
    }

    const pushNotification = await pushService.notifyFacultyApproved(targetUser, {
      forceRetry: true,
      initiatedBy: req.user.username
    });
    return res.json({
      success: true,
      pushNotification,
      message: pushNotification.sent > 0
        ? `Approval notification sent to ${pushNotification.sent} device(s).`
        : (pushNotification.reason === "no_subscriptions"
          ? "No push-subscribed devices found for this faculty account."
          : "Approval notification retry did not complete.")
    });
  } catch (error) {
    console.error("Retry faculty approval push error:", error);
    return res.status(500).json({ success: false, message: "Unable to retry approval notification." });
  }
});

function sendPushSubscribeErrorResponse(res, err, logLabel = "Push subscribe error:") {
  try {
    const safeErr = err !== null && typeof err === "object" ? err : null;

    // 1. MongoDB duplicate-key error (e.g., concurrent upsert race on unique PushSubscription.endpoint)
    if (safeErr && safeErr.code === 11000) {
      return res.status(409).json({
        success: false,
        code: "ENDPOINT_CONFLICT",
        message: "This push subscription endpoint is already registered. Please refresh and try again."
      });
    }

    // 2. MongoDB connectivity / topology / outage errors
    if (isMongoConnectivityError(safeErr)) {
      return res.status(503).json({
        success: false,
        code: "SERVICE_UNAVAILABLE",
        message: "Push subscription service is temporarily unavailable. Please try again shortly."
      });
    }

    // 3. Explicitly tagged operational push-domain errors (4xx)
    if (
      safeErr &&
      safeErr.isOperational === true &&
      Number.isInteger(safeErr.statusCode) &&
      safeErr.statusCode >= 400 &&
      safeErr.statusCode < 500
    ) {
      const safeCode = typeof safeErr.code === "string" && safeErr.code ? safeErr.code : "INVALID_PUSH_SUBSCRIPTION";
      const safeMessage = typeof safeErr.message === "string" && safeErr.message ? safeErr.message : "Invalid push subscription request.";
      return res.status(safeErr.statusCode).json({
        success: false,
        code: safeCode,
        message: safeMessage
      });
    }

    // 4. Mongoose ValidationError / CastError (never expose schema paths or cast internals)
    if (safeErr && (safeErr.name === "ValidationError" || safeErr.name === "CastError")) {
      return res.status(400).json({
        success: false,
        code: "INVALID_PUSH_SUBSCRIPTION",
        message: "Invalid push subscription data."
      });
    }

    // 5. Unexpected / non-operational / runtime exceptions
    console.error(logLabel, err);
    return res.status(500).json({
      success: false,
      code: "PUSH_SUBSCRIBE_ERROR",
      message: "Failed to register push subscription."
    });
  } catch (handlerErr) {
    console.error(logLabel, handlerErr);
    return res.status(500).json({
      success: false,
      code: "PUSH_SUBSCRIBE_ERROR",
      message: "Failed to register push subscription."
    });
  }
}

// Pre-approval Web Push enrollment for a freshly submitted pending faculty registration.
// Strictly authorized by the one-time SHA-256 hashed enrollmentToken (NOT a session token).
app.post("/api/push/faculty-registration/subscribe", rateLimitRegistration, async (req, res) => {
  try {
    const { enrollmentToken, subscription } = req.body || {};
    const rawToken = typeof enrollmentToken === "string" ? enrollmentToken.trim() : "";
    if (!rawToken || !/^[a-f0-9]{64}$/i.test(rawToken)) {
      return res.status(401).json({
        success: false,
        code: "INVALID_ENROLLMENT_TOKEN",
        message: "Valid faculty push enrollment token is required."
      });
    }
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const pendingFaculty = await User.findOne({
      role: "faculty",
      status: "pending",
      pendingPushTokenHash: tokenHash,
      pendingPushTokenExpiresAt: { $gt: new Date() }
    }).select("+pendingPushTokenHash +pendingPushTokenExpiresAt");

    if (!pendingFaculty) {
      return res.status(401).json({
        success: false,
        code: "INVALID_ENROLLMENT_TOKEN",
        message: "Push enrollment token is invalid, expired, or already used."
      });
    }

    await pushService.saveSubscription(pendingFaculty, subscription, req.headers["user-agent"]);
    return res.json({
      success: true,
      message: "Device subscribed for your faculty approval notification."
    });
  } catch (err) {
    return sendPushSubscribeErrorResponse(res, err, "Pending faculty push subscribe error:");
  }
});

// ============================================================================
// PROMPT 29: REAL SYSTEM-LEVEL WEB PUSH SUBSCRIPTION ENDPOINTS
// ============================================================================

app.get("/api/push/public-key", (req, res) => {
  const publicKey = pushService.getVapidPublicKey();
  if (!publicKey) {
    return res.status(503).json({
      success: false,
      message: "Web Push notifications are not configured on this server."
    });
  }
  res.json({ success: true, publicKey });
});

app.post("/api/push/subscribe", rateLimitExpensive, requireAuth(), async (req, res) => {
  try {
    const { subscription } = req.body || {};
    if (!subscription || typeof subscription !== "object") {
      return res.status(400).json({ success: false, message: "Missing or invalid subscription payload." });
    }
    const saved = await pushService.saveSubscription(req.user, subscription, req.headers["user-agent"]);
    res.json({
      success: true,
      message: "Push notification subscription registered successfully.",
      endpoint: saved.endpoint
    });
  } catch (err) {
    return sendPushSubscribeErrorResponse(res, err, "Push subscribe error:");
  }
});

app.get("/api/push/subscriptions", requireAuth(), async (req, res) => {
  try {
    const subscriptions = await pushService.listUserSubscriptions(req.user);
    return res.json({ success: true, subscriptions, count: subscriptions.length });
  } catch (err) {
    console.error("List push subscriptions error:", err.message);
    return res.status(500).json({ success: false, message: "Unable to load push subscriptions." });
  }
});

app.delete("/api/push/subscriptions/:id", rateLimitExpensive, requireAuth(), async (req, res) => {
  try {
    const subId = String(req.params.id || "").trim();
    if (!mongoose.Types.ObjectId.isValid(subId)) {
      return res.status(400).json({ success: false, message: "Invalid subscription identifier." });
    }
    const removed = await pushService.removeSubscriptionById(req.user, subId);
    if (!removed) {
      return res.status(404).json({ success: false, message: "Subscription not found." });
    }
    return res.json({ success: true, message: "Device push subscription removed successfully." });
  } catch (err) {
    console.error("Delete push subscription by id error:", err.message);
    return res.status(500).json({ success: false, message: "Unable to remove push subscription." });
  }
});

const handlePushUnsubscribe = async (req, res) => {
  try {
    const endpoint = String(req.body?.endpoint || req.query?.endpoint || "").trim();
    if (!endpoint) {
      return res.status(400).json({ success: false, message: "Subscription endpoint is required for unsubscription." });
    }
    const removed = await pushService.removeSubscription(req.user, endpoint);
    res.json({
      success: true,
      message: removed ? "Unsubscribed from push notifications successfully." : "Subscription not found or already removed."
    });
  } catch (err) {
    console.error("Push unsubscribe error:", err.message);
    res.status(500).json({ success: false, message: "Failed to unsubscribe from push notifications." });
  }
};

app.delete("/api/push/subscribe", rateLimitExpensive, requireAuth(), handlePushUnsubscribe);
app.post("/api/push/unsubscribe", rateLimitExpensive, requireAuth(), handlePushUnsubscribe);

// ============================================================================
// --- Dynamic Academic Year Architecture REST API Endpoints ---
// ============================================================================

// GET /api/academic-years - List all academic years
app.get("/api/academic-years", async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) {
      filter.status = String(req.query.status).trim().toLowerCase();
    }
    const years = await academicYearService.getAllAcademicYears(filter);
    const publicYears = years.map(y => academicYearService.formatPublicAcademicYear(y));
    res.json({ success: true, academicYears: publicYears, count: publicYears.length });
  } catch (error) {
    console.error("Fetch academic years error:", error);
    res.status(500).json({ success: false, message: "Failed to retrieve academic years." });
  }
});

// GET /api/academic-years/active - Get currently active academic year
app.get("/api/academic-years/active", async (req, res) => {
  try {
    const active = await academicYearService.getActiveAcademicYear();
    if (!active) {
      return res.status(404).json({ success: false, message: "No active academic year configured." });
    }
    res.json({ success: true, academicYear: academicYearService.formatPublicAcademicYear(active) });
  } catch (error) {
    if (error && error.code === "MULTIPLE_ACTIVE_YEARS") {
      return res.status(500).json({
        success: false,
        code: "MULTIPLE_ACTIVE_YEARS",
        message: "Data integrity error: Multiple academic years are marked active. Please contact administrator."
      });
    }
    console.error("Fetch active academic year error:", error);
    res.status(500).json({ success: false, message: "Failed to retrieve active academic year." });
  }
});

// GET /api/academic-years/:id - Get specific academic year by id or yearCode
app.get("/api/academic-years/:id", async (req, res) => {
  try {
    const year = await academicYearService.getAcademicYearByIdOrCode(req.params.id);
    if (!year) {
      return res.status(404).json({ success: false, message: "Academic year not found." });
    }
    res.json({ success: true, academicYear: academicYearService.formatPublicAcademicYear(year) });
  } catch (error) {
    console.error("Fetch academic year by ID error:", error);
    res.status(500).json({ success: false, message: "Failed to retrieve academic year." });
  }
});

// GET /api/academic-years/:id/semesters - Get operational semesters for a specific academic year
app.get("/api/academic-years/:id/semesters", async (req, res) => {
  try {
    const year = await academicYearService.getAcademicYearByIdOrCode(req.params.id);
    if (!year) {
      return res.status(404).json({ success: false, message: "Academic year not found." });
    }
    const rawSemesters = Array.isArray(year.semesterConfiguration) ? year.semesterConfiguration : [];
    const semesters = rawSemesters.map(s => ({
      semester: s.semester,
      cycle: s.cycle,
      courseYear: s.courseYear,
      isOperational: Boolean(s.isOperational),
      status: s.status
    }));
    const operationalSemesters = semesters
      .filter(s => s && s.isOperational && s.status === "active")
      .map(s => s.semester);
    res.json({
      success: true,
      academicYear: year.yearCode,
      semesters,
      operationalSemesters,
      count: semesters.length
    });
  } catch (error) {
    console.error("Fetch year semesters error:", error);
    res.status(500).json({ success: false, message: "Failed to retrieve semester configuration." });
  }
});

function sendAcademicYearErrorResponse(res, error, fallbackMessage, options = {}) {
  const err = error && typeof error === "object" ? error : {};

  // 1. MongoDB duplicate-key error (also catches E11000 normalized to LIFECYCLE_CONFLICT without isOperational)
  if (err.code === 11000 || (err.code === "LIFECYCLE_CONFLICT" && err.isOperational !== true)) {
    return res.status(409).json({
      success: false,
      code: options.duplicateCode || "LIFECYCLE_CONFLICT",
      message: options.duplicateMessage || "Academic year conflict: duplicate or concurrent update detected."
    });
  }

  // 2. MongoDB connectivity / topology / outage errors
  if (isMongoConnectivityError(err)) {
    return res.status(503).json({
      success: false,
      code: "SERVICE_UNAVAILABLE",
      message: "Database service is temporarily unavailable. Please try again shortly."
    });
  }

  // 3. Explicitly tagged operational domain/validation errors
  if (err.isOperational === true && typeof err.status === "number" && err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({
      success: false,
      ...(err.code ? { code: err.code } : {}),
      message: err.message || fallbackMessage
    });
  }

  // 4. Mongoose ValidationError / CastError (never expose schema paths or cast internals)
  if (err.name === "ValidationError" || err.name === "CastError") {
    return res.status(400).json({
      success: false,
      code: "INVALID_ACADEMIC_YEAR",
      message: "Invalid academic year data or identifier."
    });
  }

  // 5. All unexpected / internal / runtime exceptions
  return res.status(500).json({
    success: false,
    message: fallbackMessage
  });
}

// POST /api/academic-years - Create new academic year (Admin only)
app.post("/api/academic-years", rateLimitExpensive, requireAuth(["admin"]), async (req, res) => {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({ success: false, code: "INVALID_ACADEMIC_YEAR", message: "Request body must be a valid JSON object." });
    }
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }
    const created = await academicYearService.createAcademicYear(req.body, req.user?.username || "admin");
    invalidateAcademicOverviewCache();
    fileSyncService.triggerSync();
    res.status(201).json({ success: true, message: "Academic year created successfully.", academicYear: created });
  } catch (error) {
    console.error("Create academic year error:", error);
    return sendAcademicYearErrorResponse(res, error, "Failed to create academic year.", {
      duplicateCode: "DUPLICATE_ACADEMIC_YEAR",
      duplicateMessage: "An academic year with this code already exists."
    });
  }
});

// PATCH /api/academic-years/:id - Update academic year metadata (Admin only)
app.patch("/api/academic-years/:id", rateLimitExpensive, requireAuth(["admin"]), async (req, res) => {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({ success: false, code: "INVALID_ACADEMIC_YEAR", message: "Request body must be a valid JSON object." });
    }
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }
    const updated = await academicYearService.updateAcademicYear(req.params.id, req.body, req.user?.username || "admin");
    invalidateAcademicOverviewCache();
    fileSyncService.triggerSync();
    res.json({ success: true, message: "Academic year updated successfully.", academicYear: updated });
  } catch (error) {
    console.error("Update academic year error:", error);
    return sendAcademicYearErrorResponse(res, error, "Failed to update academic year.", {
      duplicateCode: "DUPLICATE_ACADEMIC_YEAR",
      duplicateMessage: "An academic year with this code already exists."
    });
  }
});

// PATCH /api/academic-years/:id/semesters - Update operational semesters (Admin only)
app.patch("/api/academic-years/:id/semesters", rateLimitExpensive, requireAuth(["admin"]), async (req, res) => {
  try {
    if (req.body === undefined || req.body === null || typeof req.body !== "object") {
      return res.status(400).json({ success: false, code: "INVALID_ACADEMIC_YEAR", message: "Request body must be a valid JSON object or array." });
    }
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }
    const semesters = Array.isArray(req.body)
      ? req.body
      : (req.body.semesterConfiguration ?? req.body.semesters);
    const updated = await academicYearService.updateSemesterConfiguration(req.params.id, semesters, req.user?.username || "admin");
    invalidateAcademicOverviewCache();
    fileSyncService.triggerSync();
    res.json({ success: true, message: "Semester configuration updated successfully.", academicYear: updated });
  } catch (error) {
    console.error("Update semester configuration error:", error);
    return sendAcademicYearErrorResponse(res, error, "Failed to update semester configuration.");
  }
});

// PATCH /api/academic-years/:id/activate - Safe atomic academic year activation (Admin only)
app.patch("/api/academic-years/:id/activate", rateLimitExpensive, requireAuth(["admin"]), async (req, res) => {
  try {
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const activateOptions = {};
    if (body.expectedActiveYearId !== undefined && body.expectedActiveYearId !== null) {
      if (typeof body.expectedActiveYearId !== "string" || !stripHtmlTags(body.expectedActiveYearId).trim()) {
        return res.status(400).json({ success: false, message: "expectedActiveYearId must be a valid non-empty identifier." });
      }
      activateOptions.expectedActiveYearId = stripHtmlTags(body.expectedActiveYearId).trim();
    }
    if (body.expectedActiveYearCode !== undefined && body.expectedActiveYearCode !== null) {
      if (typeof body.expectedActiveYearCode !== "string" || !stripHtmlTags(body.expectedActiveYearCode).trim()) {
        return res.status(400).json({ success: false, message: "expectedActiveYearCode must be a valid non-empty year code." });
      }
      activateOptions.expectedActiveYearCode = stripHtmlTags(body.expectedActiveYearCode).trim();
    }
    if (body.requireNoActiveYear !== undefined) {
      activateOptions.requireNoActiveYear = Boolean(body.requireNoActiveYear);
    }

    const result = await academicYearService.activateAcademicYear(req.params.id, req.user?.username || "admin", activateOptions);
    invalidateAcademicOverviewCache();
    fileSyncService.triggerSync();
    res.json({
      success: true,
      message: result.message,
      previousActiveYear: result.previousActiveYear,
      activeAcademicYear: result.activeAcademicYear
    });
  } catch (error) {
    console.error("Activate academic year error:", error);
    return sendAcademicYearErrorResponse(res, error, "Failed to activate academic year.", {
      duplicateCode: "LIFECYCLE_CONFLICT",
      duplicateMessage: "Academic year conflict: another active academic year transition occurred."
    });
  }
});

// PATCH /api/academic-years/:id/complete - Mark academic year completed (Admin only)
app.patch("/api/academic-years/:id/complete", rateLimitExpensive, requireAuth(["admin"]), async (req, res) => {
  try {
    if (req.body !== undefined && req.body !== null && (typeof req.body !== "object" || Array.isArray(req.body))) {
      return res.status(400).json({ success: false, code: "INVALID_ACADEMIC_YEAR", message: "Request body must be a valid JSON object." });
    }
    const body = req.body && typeof req.body === "object" ? req.body : {};
    if (hasMongoOperators(body)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }
    const options = {
      successorId: body.successorId || body.transitionToYear,
      intentionalDeactivation: Boolean(body.intentionalDeactivation || body.allowZeroActive)
    };
    const completed = await academicYearService.completeAcademicYear(req.params.id, req.user?.username || "admin", options);
    invalidateAcademicOverviewCache();
    fileSyncService.triggerSync();
    res.json({ success: true, message: `Academic year transition completed successfully.`, academicYear: completed });
  } catch (error) {
    console.error("Complete academic year error:", error);
    return sendAcademicYearErrorResponse(res, error, "Failed to complete academic year.", {
      duplicateCode: "LIFECYCLE_CONFLICT",
      duplicateMessage: "Academic year conflict: duplicate or concurrent update detected."
    });
  }
});

// PATCH /api/academic-years/:id/archive - Archive academic year (Admin only)
app.patch("/api/academic-years/:id/archive", rateLimitExpensive, requireAuth(["admin"]), async (req, res) => {
  try {
    if (req.body !== undefined && req.body !== null && (typeof req.body !== "object" || Array.isArray(req.body))) {
      return res.status(400).json({ success: false, code: "INVALID_ACADEMIC_YEAR", message: "Request body must be a valid JSON object." });
    }
    if (req.body && hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }
    const archived = await academicYearService.archiveAcademicYear(req.params.id, req.user?.username || "admin");
    invalidateAcademicOverviewCache();
    fileSyncService.triggerSync();
    res.json({ success: true, message: `Academic year "${archived.yearCode}" archived.`, academicYear: archived });
  } catch (error) {
    console.error("Archive academic year error:", error);
    return sendAcademicYearErrorResponse(res, error, "Failed to archive academic year.", {
      duplicateCode: "LIFECYCLE_CONFLICT",
      duplicateMessage: "Academic year conflict: duplicate or concurrent update detected."
    });
  }
});

// --- Prompt 17: Timetable Dynamic Builder & Server-Side RBAC ---

const TIMETABLE_ALLOWED_FONTS = ["DM Sans", "Sora", "Arial", "Inter", "Roboto", "Times New Roman", "Georgia", "Courier New", "Outfit", "Plus Jakarta Sans"];
const TIMETABLE_ALLOWED_FONT_SIZES = ["11px", "12px", "13px", "14px", "16px", "18px", "20px"];
const TIMETABLE_ALLOWED_ALIGNMENTS = ["left", "center", "right"];
const TIMETABLE_ALLOWED_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const SUBJECT_SEMESTER_CATALOGUE = {
  // 1st Semester
  "cprog": "1st Semester", "c_programming": "1st Semester", "c programming": "1st Semester",
  "digital_electronics": "1st Semester", "digital electronics": "1st Semester",
  "dbms": "1st Semester", "ic": "1st Semester",
  "clab": "1st Semester", "dbmslab": "1st Semester", "oalab": "1st Semester",
  "maths": "1st Semester", "accountancy": "1st Semester",
  "kannada": "1st Semester", "english": "1st Semester", "hindi": "1st Semester",
  "sub-bca101": "1st Semester", "sub-cs101": "1st Semester", "sub-cs102": "1st Semester", "sub-cs103": "1st Semester",
  // 2nd Semester
  "nsm": "2nd Semester", "ds": "2nd Semester", "java": "2nd Semester", "data_structures": "2nd Semester",
  "nsmlab": "2nd Semester", "dslab": "2nd Semester", "javalab": "2nd Semester",
  "kannada_sem2": "2nd Semester", "english_sem2": "2nd Semester", "hindi_sem2": "2nd Semester",
  // 3rd Semester
  "python": "3rd Semester", "python_programming": "3rd Semester", "python programming": "3rd Semester",
  "os": "3rd Semester", "advjava": "3rd Semester",
  "ost": "3rd Semester", "evs": "3rd Semester", "oslab": "3rd Semester",
  "pythonlab": "3rd Semester", "advjavalab": "3rd Semester",
  "kannada_sem3": "3rd Semester", "english_sem3": "3rd Semester", "hindi_sem3": "3rd Semester",
  // 4th Semester
  "cn": "4th Semester", "se": "4th Semester", "webtech": "4th Semester",
  "cnlab": "4th Semester", "weblab": "4th Semester",
  "kannada_sem4": "4th Semester", "english_sem4": "4th Semester", "hindi_sem4": "4th Semester",
  // 5th Semester
  "ai": "5th Semester", "cloud": "5th Semester", "cyber": "5th Semester",
  "ailab": "5th Semester", "cloudlab": "5th Semester",
  "kannada_sem5": "5th Semester", "english_sem5": "5th Semester", "hindi_sem5": "5th Semester",
  // 6th Semester
  "ml": "6th Semester", "iot": "6th Semester", "majorproject": "6th Semester",
  "mllab": "6th Semester", "iotlab": "6th Semester",
  "kannada_sem6": "6th Semester", "english_sem6": "6th Semester", "hindi_sem6": "6th Semester"
};

function getSubjectSemester(subId) {
  if (!subId) return "";
  const norm = String(subId).trim().toLowerCase();
  const cleanNorm = norm.replace(/[\s_-]+/g, "");
  if (SUBJECT_SEMESTER_CATALOGUE[norm]) return SUBJECT_SEMESTER_CATALOGUE[norm];
  for (const [k, sem] of Object.entries(SUBJECT_SEMESTER_CATALOGUE)) {
    const cleanK = k.replace(/[\s_-]+/g, "");
    if (cleanNorm === cleanK || cleanNorm.includes(cleanK) || cleanK.includes(cleanNorm)) return sem;
  }
  if (norm.includes("sem1") || norm.includes("1st")) return "1st Semester";
  if (norm.includes("sem2") || norm.includes("2nd")) return "2nd Semester";
  if (norm.includes("sem3") || norm.includes("3rd")) return "3rd Semester";
  if (norm.includes("sem4") || norm.includes("4th")) return "4th Semester";
  if (norm.includes("sem5") || norm.includes("5th")) return "5th Semester";
  if (norm.includes("sem6") || norm.includes("6th")) return "6th Semester";
  return "";
}

function getFacultyAuthorizedScope(user, academicYear) {
  if (!user || user.role !== "faculty") {
    return {
      isAuthorized: false,
      subjects: [],
      semesters: [],
      divisionsBySubject: {},
      defaultDivision: "all",
      reason: "User is not authenticated or not in faculty role.",
      code: "ROLE_NOT_AUTHORIZED"
    };
  }

  const rawYear = academicYear !== undefined && academicYear !== null ? String(academicYear).trim() : "";
  const targetYear = rawYear || null;
  const hasVersionedAllocations = Array.isArray(user.facultyAllocations) && user.facultyAllocations.length > 0;

  if (hasVersionedAllocations) {
    if (!targetYear) {
      return {
        isAuthorized: false,
        subjects: [],
        semesters: [],
        divisionsBySubject: {},
        defaultDivision: "all",
        reason: "Academic-year context is required to resolve versioned faculty allocations.",
        code: "ACADEMIC_YEAR_REQUIRED"
      };
    }

    const canonicalTargetYear = normalizeAcademicYear(targetYear);
    if (!canonicalTargetYear) {
      return {
        isAuthorized: false,
        subjects: [],
        semesters: [],
        divisionsBySubject: {},
        defaultDivision: "all",
        reason: `Invalid academic year '${targetYear}'. Expected consecutive format such as 'YYYY-YY'.`,
        code: "INVALID_ACADEMIC_YEAR"
      };
    }
    const matchingAllocations = user.facultyAllocations.filter(alloc => {
      if (!alloc || typeof alloc !== "object") return false;
      const allocYear = String(alloc.academicYear || alloc.yearCode || "").trim();
      if (!areAcademicYearsEqual(allocYear, canonicalTargetYear)) return false;
      if (alloc.status && (alloc.status === "inactive" || alloc.status === "revoked")) return false;
      if (alloc.isActive === false) return false;
      return true;
    });

    if (matchingAllocations.length === 0) {
      return {
        isAuthorized: false,
        subjects: [],
        semesters: [],
        divisionsBySubject: {},
        defaultDivision: "all",
        reason: `Faculty has no active allocations for academic year '${targetYear}'.`,
        code: "NO_ACTIVE_ALLOCATIONS"
      };
    }

    const assignedSubjects = new Set();
    const authorizedSemesters = new Set();
    const divisionsBySubject = {};
    const allocSemestersBySubject = {};

    matchingAllocations.forEach(alloc => {
      const sub = alloc.subject ? String(alloc.subject).trim() : null;
      if (sub) {
        assignedSubjects.add(sub);
        const div = alloc.division ? String(alloc.division).trim() : (user.division || "all");
        if (divisionsBySubject[sub]) {
          const prevRaw = String(divisionsBySubject[sub]).trim();
          if (isUniversalDivisionValue(prevRaw) || isUniversalDivisionValue(div)) {
            divisionsBySubject[sub] = "Both Divisions";
          } else {
            const combined = Array.from(new Set([...normalizeDivisionTokens(prevRaw), ...normalizeDivisionTokens(div)]));
            const normCombined = combined.map(c => c.toLowerCase().replace(/^(?:division|div)\.?\s*/i, "").trim());
            if (combined.length === 2 && normCombined.includes("a") && normCombined.includes("b")) {
              divisionsBySubject[sub] = "Both Divisions";
            } else {
              divisionsBySubject[sub] = combined.join(", ");
            }
          }
        } else {
          divisionsBySubject[sub] = div;
        }

        const explicitSem = alloc.semester ? String(alloc.semester).trim() : "";
        if (explicitSem) {
          if (!allocSemestersBySubject[sub]) allocSemestersBySubject[sub] = [];
          if (!allocSemestersBySubject[sub].includes(explicitSem)) {
            allocSemestersBySubject[sub].push(explicitSem);
          }
        }

        const sem = explicitSem || getSubjectSemester(sub);
        if (sem) authorizedSemesters.add(sem);
      }
      if (alloc.semester) authorizedSemesters.add(String(alloc.semester).trim());
    });

    return {
      isAuthorized: true,
      subjects: Array.from(assignedSubjects),
      semesters: Array.from(authorizedSemesters),
      divisionsBySubject,
      allocSemestersBySubject,
      defaultDivision: user.division || "all"
    };
  }

  // Legacy fallback policy: requires an explicit legacy academicYear bound to the profile.
  // Profiles lacking both versioned allocations and an academicYear fail closed rather than granting cross-year access.
  const normProfileYear = String(user.academicYear || "").trim();
  if (!normProfileYear) {
    return {
      isAuthorized: false,
      subjects: [],
      semesters: [],
      divisionsBySubject: {},
      defaultDivision: "all",
      reason: "Legacy faculty profile has no academicYear or versioned facultyAllocations; academic-year scope cannot be established safely.",
      code: "FACULTY_YEAR_REQUIRED"
    };
  }
  if (!targetYear) {
    return {
      isAuthorized: false,
      subjects: [],
      semesters: [],
      divisionsBySubject: {},
      defaultDivision: "all",
      reason: "Academic-year context is required to verify legacy faculty authorization.",
      code: "ACADEMIC_YEAR_REQUIRED"
    };
  }
  if (!areAcademicYearsEqual(normProfileYear, targetYear)) {
    return {
      isAuthorized: false,
      subjects: [],
      semesters: [],
      divisionsBySubject: {},
      defaultDivision: "all",
      reason: `Legacy profile associated with academic year '${user.academicYear}' cannot grant access for requested year '${targetYear}'.`,
      code: "LEGACY_YEAR_MISMATCH"
    };
  }

  const assignedSubjects = Array.from(new Set([
    ...(Array.isArray(user.subjects) ? user.subjects : []),
    ...(user.subject ? [user.subject] : [])
  ].map(s => String(s).trim()).filter(Boolean)));

  const subjectDivs = {};
  const userSubDivs = user.subjectDivisions && typeof user.subjectDivisions === "object" ? user.subjectDivisions : {};

  assignedSubjects.forEach(sub => {
    let rawDiv = userSubDivs[sub];
    if (!rawDiv) {
      const matchedKey = Object.keys(userSubDivs).find(k => isSameSubject(k, sub));
      if (matchedKey) rawDiv = userSubDivs[matchedKey];
    }
    subjectDivs[sub] = rawDiv || user.division || "all";
  });

  const allocSemestersBySubject = {};
  const authorizedSemesters = new Set();
  if (user.semester) authorizedSemesters.add(user.semester);
  assignedSubjects.forEach(sub => {
    const sem = getSubjectSemester(sub);
    if (sem) {
      authorizedSemesters.add(sem);
      allocSemestersBySubject[sub] = [sem];
    } else if (user.semester) {
      allocSemestersBySubject[sub] = [String(user.semester).trim()];
    }
  });

  return {
    isAuthorized: true,
    subjects: assignedSubjects,
    semesters: Array.from(authorizedSemesters),
    divisionsBySubject: subjectDivs,
    allocSemestersBySubject,
    defaultDivision: user.division || "all"
  };
}

const CANONICAL_SUBJECT_MAP = {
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
};

function resolveCanonicalSubjectKey(clean) {
  if (!clean) return null;

  // Pass 1: exact canonical key or exact normalized alias match (prevents e.g. 'python' swallowing 'pythonlab')
  for (const [key, aliases] of Object.entries(CANONICAL_SUBJECT_MAP)) {
    if (clean === key) return key;
    for (const a of aliases) {
      const ca = a.replace(/[\s_.-]+/g, "");
      if (clean === ca) return key;
    }
  }

  // Pass 2: longer alias prefix/suffix fallback while keeping Lab vs Theory strictly separated
  const cleanHasLab = clean.includes("lab");
  for (const [key, aliases] of Object.entries(CANONICAL_SUBJECT_MAP)) {
    const keyHasLab = key.endsWith("lab");
    if (cleanHasLab !== keyHasLab) continue;
    for (const a of aliases) {
      const ca = a.replace(/[\s_.-]+/g, "");
      if (ca.length >= 5 && (clean.endsWith(ca) || clean.startsWith(ca))) {
        return key;
      }
    }
  }

  return null;
}

function isSameSubject(subA, subB) {
  if (!subA || !subB) return false;
  const sA = String(subA).trim().toLowerCase();
  const sB = String(subB).trim().toLowerCase();
  if (sA === sB) return true;
  const cleanA = sA.replace(/[\s_.-]+/g, "");
  const cleanB = sB.replace(/[\s_.-]+/g, "");
  if (cleanA === cleanB) return true;

  const keyA = resolveCanonicalSubjectKey(cleanA);
  const keyB = resolveCanonicalSubjectKey(cleanB);
  if (keyA && keyB && keyA === keyB) return true;

  return false;
}

function isFacultyAuthorizedForTimetable(user, semester, division, academicYear) {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (user.role !== "faculty") return false;

  const scope = getFacultyAuthorizedScope(user, academicYear);
  if (!scope.isAuthorized || !scope.subjects.length) return false;

  const normTargetDiv = String(division || "").trim().toLowerCase();
  const normTargetSem = String(semester || "").trim().toLowerCase();

  return scope.subjects.some(sub => {
    const explicitSems = scope.allocSemestersBySubject && Array.isArray(scope.allocSemestersBySubject[sub])
      ? scope.allocSemestersBySubject[sub]
      : [];
    const allowedSems = explicitSems.length > 0
      ? explicitSems
      : (getSubjectSemester(sub) ? [getSubjectSemester(sub)] : []);
    if (allowedSems.length > 0 && normTargetSem && !allowedSems.some(s => s.toLowerCase() === normTargetSem)) {
      return false;
    }
    const divRule = scope.divisionsBySubject[sub] || scope.defaultDivision || "all";
    return doesDivisionRuleAllow(divRule, division);
  });
}

function normalizeDivisionTokens(divValue) {
  if (Array.isArray(divValue)) {
    return divValue.flatMap(v => normalizeDivisionTokens(v));
  }
  return String(divValue || "")
    .split(/[,&+/]/)
    .map(part => part.trim())
    .filter(Boolean);
}

function isUniversalDivisionValue(divValue) {
  const norm = String(divValue || "").trim().toLowerCase();
  return norm === "all" || norm === "both divisions" || norm === "all divisions" || norm === "both" || norm === "div a & b" || norm === "a & b";
}

function doesDivisionRuleAllow(divRule, targetDivision) {
  const rawRule = Array.isArray(divRule) ? divRule.join(", ") : String(divRule || "").trim();
  const cleanTarget = String(targetDivision || "").trim();
  if (!cleanTarget) return false;

  if (isUniversalDivisionValue(rawRule)) {
    return true;
  }

  // Restricted faculty cannot publish/modify across universal division targets
  if (isUniversalDivisionValue(cleanTarget)) {
    return false;
  }

  const normalizeSingle = v => String(v || "").trim().toLowerCase().replace(/^(?:division|div)\.?\s*/i, "").trim();
  const targetNorm = cleanTarget.toLowerCase();
  const targetShort = normalizeSingle(cleanTarget);
  if (!targetShort) return false;

  const allowedTokens = normalizeDivisionTokens(divRule);
  return allowedTokens.some(token => {
    const tokenNorm = token.toLowerCase();
    const tokenShort = normalizeSingle(token);
    return tokenNorm === targetNorm || (tokenShort && tokenShort === targetShort);
  });
}

function canFacultySetSubject(user, subject, semester, division) {
  const academicYear = arguments[4];
  if (!user) return false;
  if (user.role === "admin") return true;
  if (user.role !== "faculty") return false;

  const cleanSub = String(subject || "").trim();
  if (!cleanSub) return false;

  const scope = getFacultyAuthorizedScope(user, academicYear);
  if (!scope.isAuthorized) return false;

  const normTargetSem = String(semester || "").trim().toLowerCase().replace(/[\s_-]+/g, "");
  const hasVersionedAllocs = Array.isArray(user.facultyAllocations) && user.facultyAllocations.length > 0;

  return scope.subjects.some(assigned => {
    if (!isSameSubject(assigned, cleanSub)) {
      return false;
    }

    // Enforce exact semester match from versioned allocation or catalog semester (never cross-semester)
    const allocSems = scope.allocSemestersBySubject && Array.isArray(scope.allocSemestersBySubject[assigned])
      ? scope.allocSemestersBySubject[assigned]
      : [];
    const allowedSems = allocSems.length > 0
      ? allocSems
      : [getSubjectSemester(assigned) || user.semester].filter(Boolean);
    if (normTargetSem) {
      if (allowedSems.length === 0) return false;
      const semMatch = allowedSems.some(s => String(s || "").trim().toLowerCase().replace(/[\s_-]+/g, "") === normTargetSem);
      if (!semMatch) return false;
    } else if (allowedSems.length > 0 || hasVersionedAllocs) {
      return false;
    }

    const divRule = scope.divisionsBySubject[assigned] || scope.defaultDivision || "all";
    return doesDivisionRuleAllow(divRule, division);
  });
}


function validateTimetablePayload(body) {
  const { semester, division, days, timeSlots, cells } = body || {};
  if (!semester || typeof semester !== "string" || !semester.trim()) {
    return { error: "Semester is required and must be a valid string." };
  }
  if (!division || typeof division !== "string" || !division.trim()) {
    return { error: "Division is required and must be a valid string." };
  }
  if (!Array.isArray(days) || days.length === 0 || days.length > 6) {
    return { error: "Days must be an array of up to 6 fixed day labels (Monday to Saturday)." };
  }
  if (!Array.isArray(timeSlots) || timeSlots.length === 0 || timeSlots.length > 25) {
    return { error: "Time slots must be an array with 1 to 25 slot labels." };
  }
  if (cells !== undefined && !Array.isArray(cells)) {
    return { error: "Cells must be an array of grid cell items." };
  }

  const cleanDays = days.map(d => stripHtmlTags(String(d || "").trim())).filter(Boolean);
  if (cleanDays.length !== days.length) {
    return { error: "All day column labels must be non-empty strings." };
  }

  const invalidDay = cleanDays.find(d => !TIMETABLE_ALLOWED_DAYS.includes(d));
  if (invalidDay) {
    return { error: `Invalid day column '${invalidDay}'. Timetable is strictly fixed to Monday through Saturday.` };
  }

  const cleanTimeSlots = timeSlots.map(t => stripHtmlTags(String(t || "").trim())).filter(Boolean);
  if (cleanTimeSlots.length !== timeSlots.length) {
    return { error: "All time slot row labels must be non-empty strings." };
  }

  const cleanCells = [];
  if (Array.isArray(cells)) {
    for (const c of cells) {
      if (!c || typeof c !== "object") continue;
      const dayIdx = Number(c.dayIndex);
      const slotIdx = Number(c.slotIndex);
      if (isNaN(dayIdx) || dayIdx < 0 || dayIdx >= cleanDays.length) {
        return { error: `Invalid cell dayIndex: ${c.dayIndex}. Out of bounds.` };
      }
      if (isNaN(slotIdx) || slotIdx < 0 || slotIdx >= cleanTimeSlots.length) {
        return { error: `Invalid cell slotIndex: ${c.slotIndex}. Out of bounds.` };
      }

      const subject = stripHtmlTags(String(c.subject || "")).trim();
      if (subject.length > 200) {
        return { error: "Subject text exceeds maximum allowed length of 200 characters." };
      }

      const bold = Boolean(c.bold);
      const fontFamily = String(c.fontFamily || "DM Sans").trim();
      if (!TIMETABLE_ALLOWED_FONTS.includes(fontFamily)) {
        return { error: `Invalid fontFamily: '${fontFamily}'. Allowed: ${TIMETABLE_ALLOWED_FONTS.join(", ")}` };
      }

      const fontSize = String(c.fontSize || "14px").trim();
      if (!TIMETABLE_ALLOWED_FONT_SIZES.includes(fontSize)) {
        return { error: `Invalid fontSize: '${fontSize}'. Allowed: ${TIMETABLE_ALLOWED_FONT_SIZES.join(", ")}` };
      }

      const textAlign = String(c.textAlign || "center").trim().toLowerCase();
      if (!TIMETABLE_ALLOWED_ALIGNMENTS.includes(textAlign)) {
        return { error: `Invalid textAlign: '${textAlign}'. Allowed: ${TIMETABLE_ALLOWED_ALIGNMENTS.join(", ")}` };
      }

      const rowSpan = Math.max(1, Math.min(20, Number(c.rowSpan) || 1));
      const colSpan = Math.max(1, Math.min(20, Number(c.colSpan) || 1));

      if (dayIdx + colSpan > cleanDays.length) {
        return { error: "Cell colSpan exceeds grid day column boundaries." };
      }
      if (slotIdx + rowSpan > cleanTimeSlots.length) {
        return { error: "Cell rowSpan exceeds grid time slot row boundaries." };
      }

      let mergedInto = null;
      if (c.mergedInto && typeof c.mergedInto === "object") {
        const mDay = Number(c.mergedInto.dayIndex);
        const mSlot = Number(c.mergedInto.slotIndex);
        if (!isNaN(mDay) && !isNaN(mSlot)) {
          mergedInto = { dayIndex: mDay, slotIndex: mSlot };
        }
      }

      cleanCells.push({
        dayIndex: dayIdx,
        slotIndex: slotIdx,
        subject,
        bold,
        fontFamily,
        fontSize,
        textAlign,
        rowSpan,
        colSpan,
        mergedInto
      });
    }
  }

  return {
    semester: stripHtmlTags(String(semester).trim()),
    division: stripHtmlTags(String(division).trim()),
    days: cleanDays,
    timeSlots: cleanTimeSlots,
    cells: cleanCells
  };
}

function sanitizeTimetableForFaculty(doc, user, academicYear) {
  if (!doc) return null;
  const sanitized = JSON.parse(JSON.stringify(doc));
  const targetYear = academicYear || sanitized.academicYear || null;
  if (Array.isArray(sanitized.cells)) {
    sanitized.cells = sanitized.cells.map(cell => {
      if (!cell || !cell.subject) {
        return {
          ...cell,
          textAlign: "center"
        };
      }
      // Keep cell subject only if assigned to this faculty member
      if (canFacultySetSubject(user, cell.subject, sanitized.semester, sanitized.division, targetYear)) {
        return {
          ...cell,
          textAlign: "center"
        };
      }
      // Redact subject belonging to other faculty members
      return {
        ...cell,
        subject: "",
        bold: false,
        textAlign: "center"
      };
    });
  }
  return sanitized;
}

async function hasStudentHistoricalYearEntitlement(studentDoc, targetYearCode) {
  if (!studentDoc || !targetYearCode) return { entitled: false, yrDoc: null };
  const yrDoc = await academicYearService.getAcademicYearByIdOrCode(targetYearCode);
  if (!yrDoc) return { entitled: false, yrDoc: null };
  const stuScope = placementService.resolveAuthoritativeStudentScope(studentDoc);
  const username = String(studentDoc.username || "").trim();
  const stuRegex = new RegExp(`^${escapeRegex(username)}$`, "i");
  const yearFilter = buildAcademicYearDbFilter(yrDoc.yearCode);
  const [mHit, aHit, storeHit, asgnHit, ledgerHit] = await Promise.all([
    Mark.exists({ academicYear: yearFilter, studentUsername: stuRegex }).then(Boolean),
    Attendance.exists({ academicYear: yearFilter, $or: [{ studentUsername: stuRegex }, { [`records.${username}`]: { $exists: true } }] }).then(Boolean),
    AcademicStore.exists({
      storeKey: "default_academic_store",
      dailyAttendance: {
        $elemMatch: {
          academicYear: yearFilter,
          $or: [
            { studentUsername: stuRegex },
            { [`records.${username}`]: { $exists: true } }
          ]
        }
      }
    }).then(Boolean),
    Assignment.exists({ academicYear: yearFilter, $or: [{ student: stuRegex }, { "submissions.studentUsername": stuRegex }] }).then(Boolean),
    StudentLifecycleLedger.exists({
      $or: [
        { studentId: studentDoc.id || "", "previousPlacement.academicYear": yearFilter },
        { studentId: studentDoc.id || "", "newPlacement.academicYear": yearFilter }
      ]
    }).then(Boolean)
  ]);
  const entitled = Boolean(
    mHit ||
    aHit ||
    storeHit ||
    asgnHit ||
    ledgerHit ||
    (stuScope.isVerifiedOfficial && areAcademicYearsEqual(stuScope.academicYear, yrDoc.yearCode)) ||
    areAcademicYearsEqual(studentDoc.exitAcademicYear, yrDoc.yearCode)
  );
  return { entitled, yrDoc };
}

app.get("/api/timetable", requireAuth(), async (req, res) => {
  try {
    const { semester, division, academicYear } = req.query;

    // 1. Student role: strictly lock to authoritative placement & validated year scope (IDOR + historical protection)
    if (req.user.role === "student") {
      const hasYearQuery = Boolean(req.query && Object.prototype.hasOwnProperty.call(req.query, "academicYear"));
      const requestedYear = hasYearQuery ? stripHtmlTags(String(academicYear || "")).trim() : "";
      if (hasYearQuery && !requestedYear) {
        return res.status(400).json({ success: false, code: "ACADEMIC_YEAR_REQUIRED", message: "Invalid academicYear query parameter." });
      }

      const stuScope = placementService.resolveAuthoritativeStudentScope(req.user);
      if (!stuScope.isVerifiedOfficial || !stuScope.semester || !stuScope.division) {
        return res.status(403).json({
          success: false,
          code: "OFFICIAL_PLACEMENT_REQUIRED",
          message: "Access forbidden: Your official academic placement has not been verified by administration."
        });
      }
      const studentSem = stuScope.semester;
      const studentDiv = stuScope.division;
      const activeYearCode = (await academicYearService.getActiveYearCode()) || "";
      const isGraduatedStudent = getEffectiveAccountStatus(req.user) === "graduated";
      const targetYear = requestedYear || (isGraduatedStudent ? (req.user.exitAcademicYear || stuScope.academicYear || "") : (activeYearCode || stuScope.academicYear));

      if (hasYearQuery) {
        let allowed = !isGraduatedStudent && Boolean(activeYearCode) && areAcademicYearsEqual(requestedYear, activeYearCode);
        if (!allowed) {
          const hist = await hasStudentHistoricalYearEntitlement(req.user, requestedYear);
          allowed = hist.entitled;
        }
        if (!allowed) {
          return res.status(403).json({
            success: false,
            code: "HISTORICAL_YEAR_FORBIDDEN",
            message: "Access forbidden: You are not authorized to access timetables for the requested academic year."
          });
        }
      }

      if (!targetYear) {
        return res.json({
          success: true,
          timetable: (semester || division) ? null : [],
          timetableDoc: null,
          semester: studentSem,
          division: studentDiv,
          academicYear: ""
        });
      }

      let doc = await Timetable.findOne({ semester: studentSem, division: studentDiv, academicYear: buildAcademicYearDbFilter(targetYear) }).select("-__v").lean();
      if (!doc) {
        return res.json({
          success: true,
          timetable: (semester || division) ? null : [],
          timetableDoc: null,
          semester: studentSem,
          division: studentDiv,
          academicYear: targetYear
        });
      }
      if (!Array.isArray(doc.days)) {
        const legacyDocs = await Timetable.find({ semester: studentSem, division: studentDiv, academicYear: buildAcademicYearDbFilter(targetYear) }).select("-__v").limit(1000).lean();
        return res.json({
          success: true,
          timetable: legacyDocs,
          timetableDoc: legacyDocs[0] || null,
          semester: studentSem,
          division: studentDiv,
          academicYear: targetYear
        });
      }
      return res.json({
        success: true,
        timetable: doc,
        timetableDoc: doc,
        semester: studentSem,
        division: studentDiv,
        academicYear: targetYear
      });
    }

    // 2. Faculty role: verify scope & filter strictly to assigned subjects
    if (req.user.role === "faculty") {
      const targetYear = academicYear || (await academicYearService.getActiveYearCode());
      if (!targetYear) {
        return res.json({
          success: true,
          timetable: (semester && division) ? null : [],
          timetableDoc: null,
          academicYear: "",
          message: "No active academic year configured."
        });
      }
      const scope = getFacultyAuthorizedScope(req.user, targetYear);
      if (!scope.isAuthorized || !scope.subjects || !scope.subjects.length) {
        return res.json({
          success: true,
          timetable: null,
          timetableDoc: null,
          academicYear: targetYear,
          message: scope.reason || "No assigned subjects found for this faculty member."
        });
      }

      if (semester && division) {
        if (!isFacultyAuthorizedForTimetable(req.user, semester, division, targetYear)) {
          return res.status(403).json({ success: false, message: "Access forbidden: You are not authorized to view this timetable." });
        }
        let doc = await Timetable.findOne({ semester, division, academicYear: buildAcademicYearDbFilter(targetYear) }).select("-__v").lean();
        const facultyDoc = doc ? sanitizeTimetableForFaculty(doc, req.user, targetYear) : null;
        return res.json({ success: true, timetable: facultyDoc, timetableDoc: facultyDoc, academicYear: targetYear });
      }

      // If no query parameters, return all timetables within faculty scope sanitized for this faculty
      const query = { academicYear: buildAcademicYearDbFilter(targetYear) };
      const allDocs = await Timetable.find(query).select("-__v").limit(1000).lean();
      const authorizedDocs = allDocs
        .filter(doc => isFacultyAuthorizedForTimetable(req.user, doc.semester, doc.division, targetYear))
        .map(doc => sanitizeTimetableForFaculty(doc, req.user, targetYear));
      return res.json({ success: true, timetable: authorizedDocs, timetableDoc: authorizedDocs[0] || null, academicYear: targetYear });
    }

    // 3. Admin role: unrestricted
    if (req.user.role === "admin") {
      const targetYear = academicYear || (await academicYearService.getActiveYearCode());
      if (!targetYear) {
        return res.json({
          success: true,
          timetable: (semester && division) ? null : [],
          timetableDoc: null,
          academicYear: "",
          message: "No active academic year configured."
        });
      }
      if (semester && division) {
        let doc = await Timetable.findOne({ semester, division, academicYear: buildAcademicYearDbFilter(targetYear) }).select("-__v").lean();
        return res.json({
          success: true,
          timetable: doc || null,
          timetableDoc: doc || null,
          academicYear: targetYear
        });
      }

      const filter = { academicYear: buildAcademicYearDbFilter(targetYear) };
      if (semester) filter.semester = semester;
      if (division) filter.division = division;
      const docs = await Timetable.find(filter).select("-__v").limit(1000).lean();
      return res.json({
        success: true,
        timetable: docs,
        timetableDoc: docs[0] || null,
        academicYear: targetYear
      });
    }

    return res.status(403).json({ success: false, message: "Access forbidden." });
  } catch (error) {
    console.error("Fetch timetable error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch timetable." });
  }
});

app.get("/api/timetable/faculty-view", requireAuth(["faculty", "admin"]), async (req, res) => {
  try {
    const targetYear = req.query.academicYear ? stripHtmlTags(String(req.query.academicYear)).trim() : (await academicYearService.getActiveYearCode());
    if (!targetYear) {
      return res.json({
        success: true,
        academicYear: "",
        facultyView: [],
        message: "No active academic year configured."
      });
    }
    let subjects = [];
    if (req.user.role === "admin") {
      subjects = Object.keys(SUBJECT_SEMESTER_CATALOGUE);
    } else {
      const scope = getFacultyAuthorizedScope(req.user, targetYear);
      if (!scope.isAuthorized) {
        return res.json({ success: true, academicYear: targetYear, facultyView: [] });
      }
      subjects = scope.subjects;
      // If query param 'subject' was requested by faculty, verify it is in their scope canonically
      if (req.query.subject) {
        const requestedRaw = stripHtmlTags(String(req.query.subject)).trim();
        const isAllowed = scope.subjects.some(s => isSameSubject(s, requestedRaw));
        if (!isAllowed) {
          return res.status(403).json({ success: false, message: "Access forbidden: You are not authorized to view this subject schedule." });
        }
        subjects = scope.subjects.filter(s => isSameSubject(s, requestedRaw));
      }
    }
    if (!subjects || !subjects.length) {
      return res.json({ success: true, academicYear: targetYear, facultyView: [] });
    }

    const allDocs = await Timetable.find({ academicYear: buildAcademicYearDbFilter(targetYear) }).select("-__v").lean();
    const facultyViewList = [];

    for (const sub of subjects) {
      const slotMap = new Map();

      for (const tt of allDocs) {
        if (!tt.days || !tt.timeSlots || !Array.isArray(tt.cells)) continue;
        if (req.user.role === "faculty" && !isFacultyAuthorizedForTimetable(req.user, tt.semester, tt.division, targetYear)) {
          continue;
        }
        for (const cell of tt.cells) {
          if (!cell || !cell.subject || cell.mergedInto) continue;
          if (!isSameSubject(cell.subject, sub)) continue;
          if (req.user.role === "faculty" && !canFacultySetSubject(req.user, cell.subject, tt.semester, tt.division, targetYear)) {
            continue;
          }

          const dayName = tt.days[cell.dayIndex] || `Day ${cell.dayIndex + 1}`;
          const timeName = tt.timeSlots[cell.slotIndex] || `Slot ${cell.slotIndex + 1}`;
          const key = `${tt.academicYear || targetYear}__${tt.semester}__${dayName}__${timeName}`;

          if (!slotMap.has(key)) {
            slotMap.set(key, {
              subject: cell.subject,
              assignedSubject: sub,
              semester: tt.semester,
              academicYear: tt.academicYear || targetYear,
              day: dayName,
              time: timeName,
              dayIndex: cell.dayIndex,
              slotIndex: cell.slotIndex,
              divisions: [tt.division]
            });
          } else {
            const existing = slotMap.get(key);
            if (!existing.divisions.includes(tt.division)) {
              existing.divisions.push(tt.division);
            }
          }
        }
      }

      for (const item of slotMap.values()) {
        const sortedDivs = item.divisions.sort();
        facultyViewList.push({
          subject: item.subject,
          assignedSubject: item.assignedSubject,
          semester: item.semester,
          academicYear: item.academicYear,
          day: item.day,
          time: item.time,
          dayIndex: item.dayIndex,
          slotIndex: item.slotIndex,
          divisions: sortedDivs,
          divisionLabel: sortedDivs.join(" + "),
          divisionsLabel: sortedDivs.join(" + ")
        });
      }
    }

    res.json({ success: true, academicYear: targetYear, facultyView: facultyViewList });
  } catch (error) {
    console.error("Fetch faculty view timetable error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch faculty timetable view." });
  }
});

async function executeSaveTimetableWrite({ req, validated, explicitYear, explicitId }, session = null) {
  const { semester, division, days, timeSlots, cells } = validated;

  let existingById = null;
  if (explicitId) {
    if (!mongoose.Types.ObjectId.isValid(explicitId)) {
      return {
        earlyResponse: {
          status: 400,
          body: { success: false, code: "INVALID_TIMETABLE_ID", message: "Invalid timetable identifier." }
        }
      };
    }
    existingById = await Timetable.findById(explicitId)
      .setOptions(session ? { session } : {})
      .lean();
    if (!existingById) {
      return {
        earlyResponse: {
          status: 404,
          body: { success: false, code: "TIMETABLE_NOT_FOUND", message: `Timetable '${explicitId}' not found.` }
        }
      };
    }
    const idStoredYear = existingById.academicYear && typeof existingById.academicYear === "string"
      ? existingById.academicYear.trim()
      : "";
    if (!idStoredYear) {
      return {
        earlyResponse: {
          status: 409,
          body: {
            success: false,
            code: "IMMUTABLE_RECORD",
            message: "Timetable modification rejected: Unversioned historical timetables are immutable."
          }
        }
      };
    }
    if (idStoredYear !== explicitYear) {
      return {
        earlyResponse: {
          status: 409,
          body: {
            success: false,
            code: "IMMUTABLE_RECORD",
            message: `Timetable modification rejected: Record '${explicitId}' belongs to '${idStoredYear}' and cannot be reassigned to '${explicitYear}'.`
          }
        }
      };
    }
    if (existingById.semester !== semester || existingById.division !== division) {
      return {
        earlyResponse: {
          status: 409,
          body: {
            success: false,
            code: "IMMUTABLE_RECORD",
            message: "Timetable modification rejected: Stored timetable semester or division cannot be reassigned via ID reuse."
          }
        }
      };
    }
  }

  // Resolve matching grid timetable(s) strictly within target academicYear
  const naturalMatches = await Timetable.find({
    semester,
    division,
    academicYear: explicitYear,
    days: { $exists: true, $type: "array" }
  }).setOptions(session ? { session } : {}).lean();

  if (naturalMatches.length > 1) {
    return {
      earlyResponse: {
        status: 409,
        body: {
          success: false,
          code: "AMBIGUOUS_TIMETABLE_RECORD",
          message: "Timetable modification rejected: Multiple ambiguous timetable records match target key."
        }
      }
    };
  }

  const existing = existingById || naturalMatches[0] || null;
  if (existing) {
    const storedYear = existing.academicYear && typeof existing.academicYear === "string"
      ? existing.academicYear.trim()
      : "";
    if (!storedYear) {
      return {
        earlyResponse: {
          status: 409,
          body: {
            success: false,
            code: "IMMUTABLE_RECORD",
            message: "Timetable modification rejected: Unversioned historical timetables are immutable."
          }
        }
      };
    }
    if (storedYear !== explicitYear) {
      return {
        earlyResponse: {
          status: 409,
          body: {
            success: false,
            code: "IMMUTABLE_RECORD",
            message: `Timetable modification rejected: Stored academic year '${storedYear}' conflicts with '${explicitYear}'.`
          }
        }
      };
    }
  }

  const serverActiveYear = await resolveActiveYearCodeWithSession(session);
  if (!serverActiveYear) {
    return {
      earlyResponse: {
        status: 400,
        body: {
          success: false,
          code: "ACADEMIC_YEAR_REQUIRED",
          message: "Timetable modification rejected: No active academic year is configured on the server."
        }
      }
    };
  }

  // Fail-closed lifecycle check for BOTH admin and faculty + mutationEpoch fence inside tx
  const yearCheck = await validateAcademicYearOperationalForWrite(explicitYear, {
    session,
    bumpEpoch: Boolean(session),
    actionLabel: "Timetable modification"
  });
  if (!yearCheck.valid) {
    return {
      earlyResponse: {
        status: yearCheck.status,
        body: { success: false, code: yearCheck.code, message: yearCheck.message }
      }
    };
  }
  const cleanAcademicYear = yearCheck.academicYear;

  const workingCells = Array.isArray(cells) ? cells.map(c => ({ ...c })) : [];

  // Faculty authorization verification
  if (req.user.role === "faculty") {
    if (!isFacultyAuthorizedForTimetable(req.user, semester, division, cleanAcademicYear)) {
      return {
        earlyResponse: {
          status: 403,
          body: { success: false, message: "Access forbidden: You are not authorized to manage timetable for this Semester and Division." }
        }
      };
    }

    // 1. Faculty can ONLY author/assign subjects that are authorized for them
    for (const c of workingCells) {
      if (!c.subject) continue;
      const matchingExisting = existing && Array.isArray(existing.cells)
        ? existing.cells.find(ec => ec.dayIndex === c.dayIndex && ec.slotIndex === c.slotIndex)
        : null;
      const isUnchangedSubject = matchingExisting && isSameSubject(matchingExisting.subject, c.subject);
      if (!isUnchangedSubject && !canFacultySetSubject(req.user, c.subject, semester, division, cleanAcademicYear)) {
        return {
          earlyResponse: {
            status: 403,
            body: {
              success: false,
              message: `Access forbidden: You are not authorized to assign subject '${c.subject}'.`
            }
          }
        };
      }
    }

    // 2. Protect existing cells belonging to other faculty members
    if (existing && Array.isArray(existing.cells)) {
      for (const ec of existing.cells) {
        if (ec.subject && !canFacultySetSubject(req.user, ec.subject, semester, division, cleanAcademicYear)) {
          const matchingNewCell = workingCells.find(nc => nc.dayIndex === ec.dayIndex && nc.slotIndex === ec.slotIndex);
          if (matchingNewCell) {
            if (matchingNewCell.subject && !isSameSubject(matchingNewCell.subject, ec.subject)) {
              return {
                earlyResponse: {
                  status: 403,
                  body: {
                    success: false,
                    message: `Access forbidden: You cannot overwrite subject '${ec.subject}' belonging to another faculty member.`
                  }
                }
              };
            }
            // Safely preserve other faculty member's existing cell content
            matchingNewCell.subject = ec.subject;
            matchingNewCell.bold = ec.bold;
            matchingNewCell.fontFamily = ec.fontFamily;
            matchingNewCell.fontSize = ec.fontSize;
            matchingNewCell.textAlign = "center";
            matchingNewCell.rowSpan = ec.rowSpan || 1;
            matchingNewCell.colSpan = ec.colSpan || 1;
            matchingNewCell.mergedInto = ec.mergedInto || null;
          } else {
            workingCells.push(ec);
          }
        }
      }
    }
  }

  const updateFilter = existingById
    ? { _id: existingById._id, academicYear: cleanAcademicYear }
    : { semester, division, academicYear: cleanAcademicYear, days: { $exists: true, $type: "array" } };

  const updated = await Timetable.findOneAndUpdate(
    updateFilter,
    { $set: { semester, division, academicYear: cleanAcademicYear, days, timeSlots, cells: workingCells } },
    { upsert: !existingById, returnDocument: "after", runValidators: true, ...(session ? { session } : {}) }
  );

  return { earlyResponse: null, updated, cleanAcademicYear };
}

async function handleSaveTimetable(req, res) {
  try {
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }

    const validated = validateTimetablePayload(req.body);
    if (validated.error) {
      return res.status(400).json({ success: false, message: validated.error });
    }

    const rawYear = req.body?.academicYear;
    if (typeof rawYear !== "string" || !stripHtmlTags(rawYear).trim()) {
      return res.status(400).json({
        success: false,
        code: "ACADEMIC_YEAR_REQUIRED",
        message: "Timetable modification rejected: Explicit active 'academicYear' is required."
      });
    }
    const explicitYear = stripHtmlTags(rawYear).trim();
    const explicitId = req.body?._id || req.body?.id ? stripHtmlTags(String(req.body._id || req.body.id)).trim() : "";

    const outcome = await academicYearService.runWithYearMutationGuard(async () => {
      if (academicYearService.isTransactionSupported()) {
        const session = await mongoose.startSession();
        let txResult = null;
        try {
          await session.withTransaction(async () => {
            txResult = null;
            txResult = await executeSaveTimetableWrite({ req, validated, explicitYear, explicitId }, session);
          });
        } finally {
          await session.endSession();
        }
        return txResult;
      }
      return executeSaveTimetableWrite({ req, validated, explicitYear, explicitId }, null);
    });

    if (outcome?.earlyResponse) {
      return res.status(outcome.earlyResponse.status).json(outcome.earlyResponse.body);
    }

    const returnDoc = req.user.role === "faculty"
      ? sanitizeTimetableForFaculty(outcome.updated.toObject ? outcome.updated.toObject() : outcome.updated, req.user, outcome.cleanAcademicYear)
      : outcome.updated;

    fileSyncService.triggerSync();
    res.json({ success: true, message: "Timetable saved successfully.", timetable: returnDoc });
  } catch (error) {
    console.error("Save timetable error:", error);
    res.status(500).json({ success: false, message: "Failed to save timetable." });
  }
}

app.post("/api/timetable", rateLimitExpensive, requireAuth(["faculty", "admin"]), handleSaveTimetable);
app.put("/api/timetable", rateLimitExpensive, requireAuth(["faculty", "admin"]), handleSaveTimetable);

async function executeDeleteTimetableWrite({ req, semester, division, targetYear, targetId }, session = null) {
  let matches = [];
  if (targetId) {
    if (!mongoose.Types.ObjectId.isValid(targetId)) {
      return {
        earlyResponse: { status: 400, body: { success: false, code: "INVALID_TIMETABLE_ID", message: "Invalid timetable identifier." } }
      };
    }
    const byId = await Timetable.findById(targetId).setOptions(session ? { session } : {}).lean();
    if (byId) matches = [byId];
  } else {
    matches = await Timetable.find({ semester, division, academicYear: buildAcademicYearDbFilter(targetYear) })
      .setOptions(session ? { session } : {})
      .lean();
  }

  for (const doc of matches) {
    const docYear = doc.academicYear && typeof doc.academicYear === "string" ? doc.academicYear.trim() : "";
    if (!docYear) {
      return {
        earlyResponse: {
          status: 409,
          body: { success: false, code: "IMMUTABLE_RECORD", message: "Timetable deletion rejected: Unversioned historical timetables are immutable." }
        }
      };
    }
    if (!areAcademicYearsEqual(docYear, targetYear)) {
      return {
        earlyResponse: {
          status: 409,
          body: {
            success: false,
            code: "IMMUTABLE_RECORD",
            message: `Timetable deletion rejected: Stored academic year '${docYear}' does not match '${targetYear}'.`
          }
        }
      };
    }
  }

  if (matches.length > 1) {
    return {
      earlyResponse: {
        status: 409,
        body: { success: false, code: "AMBIGUOUS_TIMETABLE_RECORD", message: "Timetable deletion rejected: Multiple ambiguous timetable records match target." }
      }
    };
  }

  // Fail-closed lifecycle check for BOTH admin and faculty + mutationEpoch fence inside tx
  const yearCheck = await validateAcademicYearOperationalForWrite(targetYear, {
    session,
    bumpEpoch: Boolean(session),
    actionLabel: "Timetable deletion"
  });
  if (!yearCheck.valid) {
    return {
      earlyResponse: { status: yearCheck.status, body: { success: false, code: yearCheck.code, message: yearCheck.message } }
    };
  }

  if (matches.length === 0) {
    return {
      earlyResponse: {
        status: 404,
        body: { success: false, code: "TIMETABLE_NOT_FOUND", message: "No timetable found for the specified Semester, Division, and Academic Year." }
      }
    };
  }

  const targetDoc = matches[0];
  if (!req.user || req.user.role !== "admin") {
    return {
      earlyResponse: {
        status: 403,
        code: "FORBIDDEN_TIMETABLE_DELETE",
        body: {
          success: false,
          code: "FORBIDDEN_TIMETABLE_DELETE",
          message: "Access forbidden: Only administrators can delete an entire shared division timetable."
        }
      }
    };
  }

  await Timetable.deleteOne(
    { _id: targetDoc._id, academicYear: yearCheck.academicYear },
    session ? { session } : {}
  );
  return { earlyResponse: null };
}

app.delete("/api/timetable", rateLimitExpensive, requireAuth(["admin"]), async (req, res) => {
  try {
    const queryYear = req.query?.academicYear !== undefined ? stripHtmlTags(String(req.query.academicYear)).trim() : "";
    const bodyYear = req.body?.academicYear !== undefined ? stripHtmlTags(String(req.body.academicYear)).trim() : "";
    if (req.query?.academicYear !== undefined && req.body?.academicYear !== undefined &&
        !(areAcademicYearsEqual(queryYear, bodyYear) || queryYear === bodyYear)) {
      return res.status(400).json({
        success: false,
        code: "ACADEMIC_YEAR_MISMATCH",
        message: "Query and body 'academicYear' parameters conflict."
      });
    }
    const rawYear = req.query?.academicYear !== undefined ? req.query.academicYear : req.body?.academicYear;
    if (typeof rawYear !== "string" || !stripHtmlTags(rawYear).trim()) {
      return res.status(400).json({
        success: false,
        code: "ACADEMIC_YEAR_REQUIRED",
        message: "Timetable deletion rejected: Explicit active 'academicYear' is required."
      });
    }
    const targetYear = stripHtmlTags(rawYear).trim();

    const queryId = req.query?.id ? stripHtmlTags(String(req.query.id)).trim() : "";
    const bodyId = req.body?._id || req.body?.id ? stripHtmlTags(String(req.body._id || req.body.id)).trim() : "";
    if (queryId && bodyId && queryId !== bodyId) {
      return res.status(400).json({
        success: false,
        code: "INVALID_TIMETABLE_ID",
        message: "Conflicting timetable IDs in query and request body."
      });
    }
    const targetId = queryId || bodyId;

    const semester = stripHtmlTags(String(req.query?.semester || req.body?.semester || "").trim());
    const division = stripHtmlTags(String(req.query?.division || req.body?.division || "").trim());

    if (!targetId && (!semester || !division)) {
      return res.status(400).json({ success: false, message: "Both semester and division are required to delete a timetable." });
    }

    const outcome = await academicYearService.runWithYearMutationGuard(async () => {
      if (academicYearService.isTransactionSupported()) {
        const session = await mongoose.startSession();
        let txResult = null;
        try {
          await session.withTransaction(async () => {
            txResult = null;
            txResult = await executeDeleteTimetableWrite({ req, semester, division, targetYear, targetId }, session);
          });
        } finally {
          await session.endSession();
        }
        return txResult;
      }
      return executeDeleteTimetableWrite({ req, semester, division, targetYear, targetId }, null);
    });

    if (outcome?.earlyResponse) {
      return res.status(outcome.earlyResponse.status).json(outcome.earlyResponse.body);
    }

    fileSyncService.triggerSync();
    res.json({ success: true, message: "Timetable deleted successfully." });
  } catch (error) {
    console.error("Delete timetable error:", error);
    res.status(500).json({ success: false, message: "Failed to delete timetable." });
  }
});

// Backward compatibility endpoint for legacy slot sync (hardened with explicit academicYear & auth checks)
async function executeSyncTimetableSlotsWrite({ req, cleanYear, validEntries }, session = null) {
  // Check existing slot keys and explicit IDs for unversioned or cross-year immutable conflicts
  if (validEntries.length > 0) {
    for (const item of validEntries) {
      if (item.rawMongoId && !mongoose.Types.ObjectId.isValid(item.rawMongoId)) {
        return {
          earlyResponse: {
            status: 400,
            body: { success: false, code: "INVALID_TIMETABLE_ID", message: "Invalid timetable identifier in sync payload." }
          }
        };
      }
      const lookupId = item.rawMongoId || (item.explicitId && mongoose.Types.ObjectId.isValid(item.explicitId) ? item.explicitId : "");
      if (lookupId) {
        const idDoc = await Timetable.findById(lookupId).setOptions(session ? { session } : {}).lean();
        if (idDoc) {
          const idYear = idDoc.academicYear && typeof idDoc.academicYear === "string" ? idDoc.academicYear.trim() : "";
          if (!idYear || idYear !== cleanYear) {
            return {
              earlyResponse: {
                status: 409,
                body: {
                  success: false,
                  code: "IMMUTABLE_RECORD",
                  message: `Timetable sync rejected: Record '${lookupId}' belongs to ${idYear || "unversioned historical storage"}, not '${cleanYear}'.`
                }
              }
            };
          }
        }
      }
    }

    const slotQueries = validEntries.map(item => ({
      division: item.division,
      semester: item.semester,
      day: item.day,
      time: item.time
    }));
    // Reject only unversioned legacy slot collisions while permitting legitimate cross-year slot coexistence
    const existingUnversionedSlots = await Timetable.find({
      $and: [
        { $or: slotQueries },
        { $or: [{ academicYear: { $exists: false } }, { academicYear: null }, { academicYear: "" }] }
      ]
    })
      .setOptions(session ? { session } : {})
      .lean();

    if (existingUnversionedSlots.length > 0) {
      return {
        earlyResponse: {
          status: 409,
          body: {
            success: false,
            code: "IMMUTABLE_RECORD",
            message: "Timetable sync rejected: Unversioned historical timetable slot records are immutable."
          }
        }
      };
    }
  }

  const yearCheck = await validateAcademicYearOperationalForWrite(cleanYear, {
    session,
    bumpEpoch: Boolean(session),
    actionLabel: "Timetable sync"
  });
  if (!yearCheck.valid) {
    return {
      earlyResponse: { status: yearCheck.status, body: { success: false, code: yearCheck.code, message: yearCheck.message } }
    };
  }
  const activeYear = yearCheck.academicYear;

  if (req.user.role === "faculty") {
    for (const item of validEntries) {
      if (!isFacultyAuthorizedForTimetable(req.user, item.semester, item.division, activeYear) ||
          !canFacultySetSubject(req.user, item.subject || item.subjectText, item.semester, item.division, activeYear)) {
        return {
          earlyResponse: {
            status: 403,
            body: {
              success: false,
              code: "FACULTY_UNAUTHORIZED",
              message: `Access forbidden: Not authorized to sync timetable slot for '${item.subject || item.subjectText}' in ${item.semester} ${item.division}.`
            }
          }
        };
      }
    }
  }

  if (validEntries.length > 0) {
    const ops = validEntries.map(item => ({
      updateOne: {
        filter: {
          academicYear: activeYear,
          division: item.division,
          semester: item.semester,
          day: item.day,
          time: item.time
        },
        update: {
          $set: {
            division: item.division,
            semester: item.semester,
            day: item.day,
            time: item.time,
            subject: item.subject,
            subjectText: item.subjectText,
            faculty: item.faculty,
            academicYear: activeYear
          }
        },
        upsert: true
      }
    }));
    await Timetable.bulkWrite(ops, { ordered: true, ...(session ? { session } : {}) });
  }

  return { earlyResponse: null };
}

app.post("/api/timetable/sync", rateLimitExpensive, requireAuth(["faculty", "admin"]), async (req, res) => {
  try {
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }

    const { timetable, academicYear } = req.body || {};
    if (!timetable || !Array.isArray(timetable)) {
      return res.status(400).json({ success: false, message: "Timetable must be an array of schedule entries." });
    }
    if (timetable.length > 1000) {
      return res.status(400).json({ success: false, message: "Timetable exceeds maximum allowed limit of 1000 entries." });
    }
    if (typeof academicYear !== "string" || !stripHtmlTags(academicYear).trim()) {
      return res.status(400).json({
        success: false,
        code: "ACADEMIC_YEAR_REQUIRED",
        message: "Timetable sync rejected: Explicit active 'academicYear' is required."
      });
    }
    const cleanYear = stripHtmlTags(academicYear).trim();

    const validDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const validEntries = [];

    for (const item of timetable) {
      if (!item || typeof item !== "object") continue;
      if (Object.prototype.hasOwnProperty.call(item, "academicYear")) {
        if (typeof item.academicYear !== "string" || !stripHtmlTags(item.academicYear).trim()) {
          return res.status(400).json({
            success: false,
            code: "ACADEMIC_YEAR_REQUIRED",
            message: "Timetable entry contains empty or invalid 'academicYear'."
          });
        }
        const itemYr = stripHtmlTags(item.academicYear).trim();
        if (itemYr !== cleanYear) {
          return res.status(409).json({
            success: false,
            code: "IMMUTABLE_RECORD",
            message: `Timetable entry academicYear '${itemYr}' conflicts with payload academicYear '${cleanYear}'.`
          });
        }
      }

      const division = stripHtmlTags(String(item.division || "Div A"));
      const semester = stripHtmlTags(String(item.semester || "1st Semester"));
      const day = stripHtmlTags(String(item.day || ""));
      const time = stripHtmlTags(String(item.time || ""));
      const subject = stripHtmlTags(String(item.subject || ""));
      const subjectText = stripHtmlTags(String(item.subjectText || item.subject || "Class"));
      const faculty = stripHtmlTags(String(item.faculty || ""));

      if (!division || !day || !time || !subjectText || !validDays.includes(day)) {
        continue;
      }

      const rawMongoId = item._id !== undefined && item._id !== null ? stripHtmlTags(String(item._id)).trim() : "";
      const explicitId = item.id !== undefined && item.id !== null ? stripHtmlTags(String(item.id)).trim() : "";
      validEntries.push({
        rawMongoId,
        explicitId,
        division,
        semester,
        day,
        time,
        subject,
        subjectText,
        faculty
      });
    }

    const outcome = await academicYearService.runWithYearMutationGuard(async () => {
      if (academicYearService.isTransactionSupported()) {
        const session = await mongoose.startSession();
        let txResult = null;
        try {
          await session.withTransaction(async () => {
            txResult = null;
            txResult = await executeSyncTimetableSlotsWrite({ req, cleanYear, validEntries }, session);
          });
        } finally {
          await session.endSession();
        }
        return txResult;
      }
      return executeSyncTimetableSlotsWrite({ req, cleanYear, validEntries }, null);
    });

    if (outcome?.earlyResponse) {
      return res.status(outcome.earlyResponse.status).json(outcome.earlyResponse.body);
    }

    fileSyncService.triggerSync();
    res.json({ success: true, message: "Timetable synchronized safely." });
  } catch (error) {
    console.error("Sync timetable error:", error);
    res.status(500).json({ success: false, message: "Failed to sync timetable." });
  }
});



// --- Attendance Validation & Authorization Helpers ---

function validateAttendanceDate(dateStr, isoDateStr) {
  const target = (isoDateStr || dateStr || "").trim();
  if (!target) {
    return { valid: false, error: "Attendance date is required." };
  }
  let y, m, d;

  if (/^\d{4}-\d{2}-\d{2}$/.test(target)) {
    const parts = target.split("-").map(Number);
    y = parts[0];
    m = parts[1];
    d = parts[2];
  } else if (/^\d{2}-\d{2}-\d{2,4}$/.test(target)) {
    const parts = target.split("-").map(Number);
    d = parts[0];
    m = parts[1];
    y = parts[2] < 100 ? parts[2] + 2000 : parts[2];
  } else {
    return { valid: false, error: "Invalid date format. Expected YYYY-MM-DD or DD-MM-YY." };
  }

  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) {
    return { valid: false, error: "Impossible calendar date: month or day out of bounds." };
  }

  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (d > daysInMonth) {
    return { valid: false, error: `Invalid calendar date: Month ${m} has only ${daysInMonth} days.` };
  }

  const entryDate = new Date(Date.UTC(y, m - 1, d));
  const now = new Date();
  const tomorrow = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  if (entryDate > tomorrow) {
    return { valid: false, error: "Attendance date cannot be in the future." };
  }

  const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const display = `${String(d).padStart(2, "0")}-${String(m).padStart(2, "0")}-${String(y).slice(-2)}`;

  return { valid: true, isoDate: iso, date: display };
}

function normalizeAttendanceStatus(status) {
  if (status === null || status === undefined) return null;
  const s = String(status).trim().toUpperCase();
  if (s === "P" || s === "PRESENT") return "P";
  if (s === "A" || s === "ABSENT") return "A";
  return null;
}

function validateAttendanceRecords(records) {
  if (!records || typeof records !== "object" || Array.isArray(records)) {
    return { valid: false, error: "Attendance records must be an object mapping student usernames to statuses." };
  }
  const normalized = {};
  for (const [username, status] of Object.entries(records)) {
    const cleanUser = String(username).trim();
    if (!cleanUser || cleanUser.length < 2 || cleanUser.length > 50 || cleanUser.includes("$") || /<[^>]+>/.test(cleanUser)) {
      return { valid: false, error: `Invalid student username in attendance records: ${cleanUser}` };
    }
    const normStatus = normalizeAttendanceStatus(status);
    if (!normStatus) {
      return { valid: false, error: `Invalid attendance status '${status}' for student ${cleanUser}. Allowed values: P, A, Present, Absent.` };
    }
    normalized[cleanUser] = normStatus;
  }
  return { valid: true, records: normalized };
}

function validateFacultyAttendanceAuthorization(user, subject, division, semester, academicYear, options = {}) {
  if (!user) return { authorized: false, reason: "Authentication required.", code: "AUTH_REQUIRED" };
  if (user.role === "admin") return { authorized: true };
  if (user.role !== "faculty") return { authorized: false, reason: "Requires faculty or admin role.", code: "ROLE_NOT_AUTHORIZED" };

  const cleanSub = String(subject || "").trim();
  if (!cleanSub) return { authorized: false, reason: "Subject is required.", code: "SUBJECT_REQUIRED" };

  const scope = getFacultyAuthorizedScope(user, academicYear);
  if (!scope.isAuthorized) {
    return {
      authorized: false,
      reason: scope.reason || "Faculty is not authorized for the requested academic year.",
      code: scope.code || "ACADEMIC_YEAR_SCOPE_UNAUTHORIZED"
    };
  }
  if (!scope.subjects || scope.subjects.length === 0) {
    return { authorized: false, reason: "Faculty has no assigned subjects.", code: "NO_ASSIGNED_SUBJECTS" };
  }

  const matchedSubjects = scope.subjects.filter(assigned => isSameSubject(assigned, cleanSub));
  if (matchedSubjects.length === 0) {
    return {
      authorized: false,
      reason: `Faculty is not authorized to manage attendance for unassigned subject: ${cleanSub}`,
      code: "UNAUTHORIZED_SUBJECT"
    };
  }
  const matchedSubject = matchedSubjects[0];

  const cleanDiv = String(division || "").trim();
  const cleanSem = String(semester || "").trim();

  // Division check (omitted division cannot bypass authorization unless explicitly allowed for pre-filtered reads)
  const divRule = scope.divisionsBySubject[matchedSubject] || scope.defaultDivision || "all";
  if (!cleanDiv) {
    if (!options.allowOmittedDivision) {
      return {
        authorized: false,
        reason: "Division is required for faculty authorization.",
        code: "UNAUTHORIZED_DIVISION"
      };
    }
  } else if (!doesDivisionRuleAllow(divRule, cleanDiv)) {
    return {
      authorized: false,
      reason: `Faculty is not authorized to manage attendance for division: ${cleanDiv}`,
      code: "UNAUTHORIZED_DIVISION"
    };
  }

  // Semester check: validate strictly against this specific subject's allowed semesters (never another subject's semester)
  const allocSemsForSub = scope.allocSemestersBySubject && Array.isArray(scope.allocSemestersBySubject[matchedSubject])
    ? scope.allocSemestersBySubject[matchedSubject]
    : [];
  const allowedSemsForSub = allocSemsForSub.length > 0
    ? allocSemsForSub
    : [getSubjectSemester(matchedSubject) || user.semester].filter(Boolean);
  const hasVersionedAllocs = Array.isArray(user.facultyAllocations) && user.facultyAllocations.length > 0;

  if (!cleanSem) {
    if (!options.allowOmittedSemester && (allowedSemsForSub.length > 0 || hasVersionedAllocs)) {
      return {
        authorized: false,
        reason: `Semester is required for subject '${cleanSub}' authorization.`,
        code: "UNAUTHORIZED_SEMESTER"
      };
    }
  } else {
    const cleanTargetSem = cleanSem.toLowerCase().replace(/[\s_-]+/g, "");
    if (allowedSemsForSub.length === 0) {
      return {
        authorized: false,
        reason: `Faculty is not authorized for semester '${cleanSem}' on subject '${cleanSub}'.`,
        code: "UNAUTHORIZED_SEMESTER"
      };
    }
    const semMatched = allowedSemsForSub.some(s => String(s || "").trim().toLowerCase().replace(/[\s_-]+/g, "") === cleanTargetSem);
    if (!semMatched) {
      return {
        authorized: false,
        reason: `Faculty is not authorized to manage attendance for semester '${cleanSem}' on subject '${cleanSub}'.`,
        code: "UNAUTHORIZED_SEMESTER"
      };
    }
  }

  return { authorized: true };
}

function hasAnyNumericCieMark(markObj) {
  if (!markObj || typeof markObj !== "object") return false;
  return [markObj.internal1, markObj.internal2, markObj.assignment, markObj.final].some(
    v => typeof v === "number" && Number.isFinite(v)
  );
}

function areNumericMarksEqual(nextMark, prevMark) {
  if (!prevMark || typeof prevMark !== "object") return !hasAnyNumericCieMark(nextMark);
  const nVal = v => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return (
    nVal(nextMark.internal1) === nVal(prevMark.internal1) &&
    nVal(nextMark.internal2) === nVal(prevMark.internal2) &&
    nVal(nextMark.assignment) === nVal(prevMark.assignment) &&
    nVal(nextMark.final) === nVal(prevMark.final)
  );
}

function isUniversalSemesterValue(semValue) {
  const s = String(semValue || "").trim().toLowerCase().replace(/[\s_-]+/g, "");
  return !s || s === "all" || s === "allsemesters";
}

function recalculateOverallAttendance(dailyAttendance = [], students = {}, targetSubject = null, targetAcademicYear = null) {
  if (!Array.isArray(dailyAttendance) || !students || typeof students !== "object") return;
  const fallbackYear = targetAcademicYear ? String(targetAcademicYear).trim() : "";

  // Auto-vivify student entry for any user present in matching dailyAttendance
  dailyAttendance.forEach(log => {
    if (!log || !log.records || typeof log.records !== "object") return;
    const logYear = log.academicYear ? String(log.academicYear).trim() : "";
    if (fallbackYear && logYear && logYear !== fallbackYear) return;
    Object.keys(log.records).forEach(u => {
      const cleanU = String(u).trim();
      if (cleanU && !students[cleanU]) {
        students[cleanU] = { marks: {}, attendance: {}, ...(fallbackYear ? { academicYear: fallbackYear } : {}) };
      }
    });
  });

  for (const [username, studentRec] of Object.entries(students)) {
    if (!studentRec || typeof studentRec !== "object") continue;
    if (!studentRec.attendance || typeof studentRec.attendance !== "object") {
      studentRec.attendance = {};
    }

    const effectiveYear = (studentRec.academicYear && String(studentRec.academicYear).trim()) || fallbackYear;
    const countsBySubject = {};
    dailyAttendance.forEach(log => {
      if (!log || !log.subject || !log.records || typeof log.records !== "object") return;
      if (targetSubject && !isSameSubject(log.subject, targetSubject)) return;
      const logYear = log.academicYear ? String(log.academicYear).trim() : "";
      if (effectiveYear && logYear && logYear !== effectiveYear) return;

      const subKey = String(log.subject).trim();
      let status = "";
      for (const [rUser, rVal] of Object.entries(log.records)) {
        if (String(rUser).trim().toLowerCase() === username.trim().toLowerCase()) {
          status = normalizeAttendanceStatus(rVal);
          break;
        }
      }
      if (status) {
        if (!countsBySubject[subKey]) countsBySubject[subKey] = { total: 0, present: 0 };
        countsBySubject[subKey].total++;
        if (status === "P") countsBySubject[subKey].present++;
      }
    });

    if (targetSubject && !effectiveYear || !effectiveYear || !studentRec.academicYear || String(studentRec.academicYear).trim() === fallbackYear || !fallbackYear) {
      for (const [subKey, counts] of Object.entries(countsBySubject)) {
        if (counts.total > 0) {
          studentRec.attendance[subKey] = Math.round((counts.present / counts.total) * 100);
        }
      }
      if (targetSubject) {
        for (const existingSub of Object.keys(studentRec.attendance)) {
          if (isSameSubject(existingSub, targetSubject)) {
            const hasRemaining = Object.keys(countsBySubject).some(k => isSameSubject(k, targetSubject) && countsBySubject[k].total > 0);
            if (!hasRemaining) {
              delete studentRec.attendance[existingSub];
            }
          }
        }
      }
    }
  }
}

// --- Dedicated RESTful Attendance API Endpoints ---

function buildAcademicYearDbFilter(yearCode) {
  const variants = getAcademicYearQueryVariants(yearCode);
  if (variants.length > 1) return { $in: variants };
  return variants[0] || String(yearCode || "").trim();
}

function extractSingleAcademicYearIdValue(val) {
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed || /[<>$]/.test(trimmed) || trimmed === "[object Object]") return null;
    return trimmed;
  }
  if (val && typeof val === "object" && !Array.isArray(val)) {
    if (typeof val.toHexString === "function") {
      const hex = String(val.toHexString()).trim();
      return hex || null;
    }
    if (val._bsontype === "ObjectId" || val._bsontype === "ObjectID") {
      const hex = String(val).trim();
      return hex && hex !== "[object Object]" ? hex : null;
    }
  }
  return null;
}

function inspectRecordAcademicYearId(rawRef, cleanRecordYear) {
  // AcademicYear ObjectId references default to null in schema; absent/null means unreferenced.
  if (rawRef === undefined || rawRef === null) {
    return { status: "ABSENT", id: "" };
  }

  const directId = extractSingleAcademicYearIdValue(rawRef);
  if (directId) {
    return { status: "PRESENT", id: directId };
  }

  // Confirmed populated AcademicYear reference representation ({ _id, yearCode? })
  if (
    rawRef &&
    typeof rawRef === "object" &&
    !Array.isArray(rawRef) &&
    !(rawRef instanceof Date) &&
    !(rawRef instanceof RegExp) &&
    Object.prototype.hasOwnProperty.call(rawRef, "_id")
  ) {
    const popId = extractSingleAcademicYearIdValue(rawRef._id);
    if (!popId) return { status: "MALFORMED", id: "" };
    if (Object.prototype.hasOwnProperty.call(rawRef, "yearCode") && rawRef.yearCode !== undefined && rawRef.yearCode !== null) {
      if (typeof rawRef.yearCode !== "string" || !rawRef.yearCode.trim()) {
        return { status: "MALFORMED", id: "" };
      }
      if (!areAcademicYearsEqual(rawRef.yearCode, cleanRecordYear)) {
        return { status: "CONFLICTING", id: "" };
      }
    }
    return { status: "PRESENT", id: popId };
  }

  return { status: "MALFORMED", id: "" };
}

function isRecordStrictAcademicYearMatch(record, targetYear, options = {}) {
  if (!record || typeof record !== "object" || Array.isArray(record)) return false;
  const canonicalTargetYear = normalizeAcademicYear(targetYear);
  if (!canonicalTargetYear) return false;

  if (typeof record.academicYear !== "string") return false;
  const cleanRecordYear = record.academicYear.trim();
  const canonicalRecordYear = normalizeAcademicYear(cleanRecordYear);
  if (!canonicalRecordYear) return false;

  // Reject records with conflicting or malformed secondary academic-year aliases
  const aliasKeys = ["yearCode", "academicYearCode", "academic_year"];
  for (const key of aliasKeys) {
    if (!Object.prototype.hasOwnProperty.call(record, key)) continue;
    const val = record[key];
    if (val === undefined || val === null || val === "") continue;
    if (typeof val !== "string") return false;
    const cleanAlias = val.trim();
    if (cleanAlias && !areAcademicYearsEqual(cleanAlias, canonicalRecordYear)) return false;
  }

  // Fail closed when academicYearId is present: never accept unverified, unresolvable, malformed, or conflicting refs
  const refState = inspectRecordAcademicYearId(record.academicYearId, cleanRecordYear);
  if (refState.status === "MALFORMED" || refState.status === "CONFLICTING") {
    return false;
  }
  if (refState.status === "PRESENT") {
    const expectedIdStr = extractSingleAcademicYearIdValue(options.expectedYearId);
    if (!expectedIdStr || refState.id !== expectedIdStr) {
      return false;
    }
  }

  return canonicalRecordYear === canonicalTargetYear;
}

function filterDailyAttendanceFallback(dailyAttendance, criteria = {}) {
  if (!Array.isArray(dailyAttendance)) return [];
  const {
    targetYear,
    expectedYearId = null,
    subject,
    division,
    semester,
    date,
    isoDate,
    studentUsername,
    requireSubject = false,
    authorizeFacultyRecord = null
  } = criteria;

  // Fail closed when no valid target academic year is resolved
  if (!normalizeAcademicYear(targetYear)) {
    return [];
  }

  const normStudent = studentUsername ? String(studentUsername).trim().toLowerCase() : "";
  const targetIso = isoDate || date;
  const targetDisp = date || isoDate;

  return dailyAttendance.filter(a => {
    if (!isRecordStrictAcademicYearMatch(a, targetYear, { expectedYearId })) return false;
    if (requireSubject && !a.subject) return false;
    if (subject && !isSameSubject(a.subject, subject)) return false;
    if (division && String(a.division || "").trim() !== String(division).trim()) return false;
    if (semester && String(a.semester || "").trim() !== String(semester).trim()) return false;
    if (targetIso && a.isoDate !== targetIso && a.date !== targetDisp) return false;

    if (normStudent) {
      const hasRec = a.records &&
        typeof a.records === "object" &&
        !Array.isArray(a.records) &&
        Object.keys(a.records).some(k => String(k).trim().toLowerCase() === normStudent);
      const matchesTopUser = Boolean(a.studentUsername && String(a.studentUsername).trim().toLowerCase() === normStudent);
      if (!hasRec && !matchesTopUser) return false;
    }

    if (typeof authorizeFacultyRecord === "function" && !authorizeFacultyRecord(a)) {
      return false;
    }

    return true;
  });
}

async function resolveAttendanceQueryYear(rawAcademicYear, hasYearQuery) {
  if (hasYearQuery) {
    if (typeof rawAcademicYear !== "string") {
      return {
        valid: false,
        status: 400,
        code: "INVALID_ACADEMIC_YEAR",
        message: "Invalid academicYear query parameter."
      };
    }
    const cleaned = stripHtmlTags(rawAcademicYear).trim();
    const canonical = normalizeAcademicYear(cleaned);
    if (
      !cleaned ||
      cleaned !== rawAcademicYear.trim() ||
      /[<>$]/.test(rawAcademicYear) ||
      !canonical
    ) {
      return {
        valid: false,
        status: 400,
        code: "INVALID_ACADEMIC_YEAR",
        message: "Invalid academicYear query parameter."
      };
    }
    return { valid: true, academicYear: cleaned, isExplicit: true };
  }

  const activeCode = await academicYearService.getActiveYearCode();
  const cleanActive = typeof activeCode === "string" ? activeCode.trim() : "";
  const canonicalActive = normalizeAcademicYear(cleanActive);
  if (!canonicalActive) {
    return {
      valid: false,
      status: 400,
      code: "ACADEMIC_YEAR_REQUIRED",
      message: "Active academic year is not configured. Specify academicYear explicitly."
    };
  }
  return { valid: true, academicYear: cleanActive, isExplicit: false };
}

async function resolveExpectedAcademicYearId(dailyAttendance, targetYear) {
  if (!Array.isArray(dailyAttendance) || dailyAttendance.length === 0) return null;
  const hasYearIdRef = dailyAttendance.some(
    a => a && a.academicYearId !== undefined && a.academicYearId !== null && a.academicYearId !== ""
  );
  if (hasYearIdRef && typeof academicYearService.getAcademicYearByIdOrCode === "function") {
    const yearDoc = await academicYearService.getAcademicYearByIdOrCode(targetYear);
    if (yearDoc && yearDoc._id !== undefined && yearDoc._id !== null) {
      if (yearDoc.yearCode && !areAcademicYearsEqual(yearDoc.yearCode, targetYear)) {
        return null;
      }
      return extractSingleAcademicYearIdValue(yearDoc._id);
    }
  }
  return null;
}

async function fetchAttendanceFallbackFromStore(targetYear, criteria = {}) {
  const store = await AcademicStore.findOne({ storeKey: "default_academic_store" }).lean();
  if (!store || !Array.isArray(store.dailyAttendance) || store.dailyAttendance.length === 0) {
    return [];
  }

  const expectedYearId = await resolveExpectedAcademicYearId(store.dailyAttendance, targetYear);

  return filterDailyAttendanceFallback(store.dailyAttendance, {
    ...criteria,
    targetYear,
    expectedYearId
  });
}

// GET /api/attendance
app.get("/api/attendance", requireAuth(), async (req, res) => {
  try {
    for (const [paramKey, paramVal] of Object.entries(req.query || {})) {
      if (paramKey.includes("$") || paramKey.includes("[") || typeof paramVal !== "string") {
        return res.status(400).json({
          success: false,
          code: paramKey.startsWith("academicYear") ? "INVALID_ACADEMIC_YEAR" : "INVALID_QUERY_PARAMETER",
          message: `Invalid query parameter '${paramKey}'.`
        });
      }
    }

    const { semester, division, subject, date, isoDate, studentUsername } = req.query || {};

    const hasYearQuery = Boolean(req.query && Object.prototype.hasOwnProperty.call(req.query, "academicYear"));
    const yearResolution = await resolveAttendanceQueryYear(req.query ? req.query.academicYear : undefined, hasYearQuery);
    if (!yearResolution.valid) {
      return res.status(yearResolution.status).json({
        success: false,
        code: yearResolution.code,
        message: yearResolution.message
      });
    }
    const academicYear = yearResolution.academicYear;

    // 1. Student role: IDOR, verified official placement, and historical-year entitlement lockdown
    if (req.user.role === "student") {
      const stuScope = placementService.resolveAuthoritativeStudentScope(req.user);
      if (!stuScope.isVerifiedOfficial || !stuScope.division || !stuScope.semester) {
        return res.status(403).json({
          success: false,
          code: "OFFICIAL_PLACEMENT_REQUIRED",
          message: "Access forbidden: Verified official academic placement is required to access attendance records."
        });
      }

      const activeYearCode = (await academicYearService.getActiveYearCode()) || "";
      const isGraduatedStudent = getEffectiveAccountStatus(req.user) === "graduated";
      let targetStudentAttYear = academicYear;

      if (hasYearQuery) {
        let allowed = !isGraduatedStudent && Boolean(activeYearCode) && areAcademicYearsEqual(academicYear, activeYearCode);
        if (!allowed) {
          const histCheck = await hasStudentHistoricalYearEntitlement(req.user, academicYear);
          allowed = histCheck.entitled;
        }
        if (!allowed) {
          return res.status(403).json({
            success: false,
            code: "HISTORICAL_YEAR_FORBIDDEN",
            message: "Access forbidden: You are not authorized to access attendance records for the requested academic year."
          });
        }
      } else if (isGraduatedStudent) {
        targetStudentAttYear = String(req.user.exitAcademicYear || stuScope.academicYear || "").trim();
        if (!targetStudentAttYear) {
          return res.status(403).json({
            success: false,
            code: "HISTORICAL_YEAR_FORBIDDEN",
            message: "Access forbidden: Graduated account lacks an authorized archive academic year."
          });
        }
      }

      const normStudent = req.user.username.trim().toLowerCase();
      const normStuSem = stuScope.semester.trim().toLowerCase().replace(/[\s_-]+/g, "");
      const isCurrentActiveYearScope = !isGraduatedStudent && Boolean(activeYearCode) && areAcademicYearsEqual(targetStudentAttYear, activeYearCode);

      const studentMatchOr = [
        { studentUsername: new RegExp(`^${escapeRegex(req.user.username)}$`, "i") },
        { [`records.${req.user.username}`]: { $exists: true } }
      ];
      const query = {};
      if (isoDate || date) {
        query.$and = [
          { $or: studentMatchOr },
          { $or: [{ isoDate: isoDate || date }, { date: date || isoDate }] }
        ];
      } else {
        query.$or = studentMatchOr;
      }
      if (subject) query.subject = subject;
      if (targetStudentAttYear) query.academicYear = buildAcademicYearDbFilter(targetStudentAttYear);

      let docs = await Attendance.find(query).sort({ date: -1, createdAt: -1 }).lean();

      if (!docs || docs.length === 0) {
        docs = await fetchAttendanceFallbackFromStore(targetStudentAttYear, {
          subject,
          date,
          isoDate,
          studentUsername: req.user.username
        });
      }

      if (isCurrentActiveYearScope) {
        docs = docs.filter(doc => {
          if (doc.division && !isUniversalDivisionValue(doc.division) && !doesDivisionRuleAllow(doc.division, stuScope.division)) {
            return false;
          }
          if (doc.semester && !isUniversalSemesterValue(doc.semester) && String(doc.semester).trim().toLowerCase().replace(/[\s_-]+/g, "") !== normStuSem) {
            return false;
          }
          return true;
        });
      }

      // Strictly redact other students' attendance data
      const scoped = docs.map(doc => {
        const item = { ...doc };
        if (item.records && typeof item.records === "object") {
          let st = "";
          for (const [k, v] of Object.entries(item.records)) {
            if (String(k).trim().toLowerCase() === normStudent) {
              st = v;
              break;
            }
          }
          item.records = { [req.user.username]: st };
        }
        item.studentUsername = req.user.username;
        return item;
      });

      return res.json({ success: true, attendance: scoped });
    }

    // 2. Faculty role: scope strictly to assigned subjects and divisions
    if (req.user.role === "faculty") {
      const targetYear = academicYear;
      const scope = getFacultyAuthorizedScope(req.user, targetYear);
      if (!scope.isAuthorized) {
        return res.status(403).json({ success: false, message: scope.reason || "Access forbidden." });
      }
      if (subject) {
        const authCheck = validateFacultyAttendanceAuthorization(req.user, subject, division, semester, targetYear, {
          allowOmittedDivision: !division,
          allowOmittedSemester: !semester
        });
        if (!authCheck.authorized) {
          return res.status(403).json({ success: false, message: authCheck.reason });
        }
      }
      if (division) {
        const targetSubjectsForDivCheck = subject ? [subject] : (req.user.subject ? [req.user.subject] : scope.subjects);
        const divChecks = targetSubjectsForDivCheck.map(sub =>
          validateFacultyAttendanceAuthorization(req.user, sub, division, semester, targetYear, {
            allowOmittedSemester: !semester
          })
        );
        const anyAuthorized = divChecks.some(c => c.authorized);
        if (!anyAuthorized) {
          return res.status(403).json({ success: false, message: divChecks[0]?.reason || `Faculty is not authorized to manage attendance for division: ${division}` });
        }
      }
      const query = {};
      if (subject) {
        query.subject = subject;
      } else {
        const scopedSubjects = division
          ? scope.subjects.filter(sub => validateFacultyAttendanceAuthorization(req.user, sub, division, semester, targetYear, { allowOmittedSemester: !semester }).authorized)
          : scope.subjects;
        query.subject = { $in: scopedSubjects };
      }
      if (division) query.division = division;
      if (semester) query.semester = semester;
      if (targetYear) query.academicYear = buildAcademicYearDbFilter(targetYear);
      if (isoDate || date) query.$or = [{ isoDate: isoDate || date }, { date: date || isoDate }];

      let docs = await Attendance.find(query).sort({ date: -1, createdAt: -1 }).lean();
      docs = docs.filter(d => {
        const effSem = d.semester || getSubjectSemester(d.subject) || "";
        return validateFacultyAttendanceAuthorization(req.user, d.subject, d.division, effSem, targetYear).authorized;
      });

      if (!docs || docs.length === 0) {
        docs = await fetchAttendanceFallbackFromStore(targetYear, {
          subject,
          division,
          semester,
          date,
          isoDate,
          requireSubject: true,
          authorizeFacultyRecord: a => canFacultySetSubject(req.user, a.subject, a.semester || getSubjectSemester(a.subject) || "", a.division, targetYear)
        });
      }

      return res.json({ success: true, attendance: docs });
    }

    // 3. Admin role: full attendance administration
    if (req.user.role === "admin") {
      const query = {};
      if (subject) query.subject = subject;
      if (division) query.division = division;
      if (semester) query.semester = semester;
      if (academicYear) query.academicYear = buildAcademicYearDbFilter(academicYear);
      const andClauses = [];
      if (studentUsername) {
        const stuRegex = new RegExp(`^${escapeRegex(studentUsername)}$`, "i");
        andClauses.push({ $or: [{ studentUsername: stuRegex }, { [`records.${studentUsername}`]: { $exists: true } }] });
      }
      if (isoDate || date) {
        andClauses.push({ $or: [{ isoDate: isoDate || date }, { date: date || isoDate }] });
      }
      if (andClauses.length === 1) {
        query.$or = andClauses[0].$or;
      } else if (andClauses.length > 1) {
        query.$and = andClauses;
      }

      let docs = await Attendance.find(query).sort({ date: -1, createdAt: -1 }).lean();
      if (!docs || docs.length === 0) {
        docs = await fetchAttendanceFallbackFromStore(academicYear, {
          subject,
          division,
          semester,
          date,
          isoDate,
          studentUsername
        });
      }

      return res.json({ success: true, attendance: docs });
    }

    return res.status(403).json({ success: false, message: "Access forbidden." });
  } catch (error) {
    console.error("Fetch attendance error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch attendance." });
  }
});

async function resolveActiveYearCodeWithSession(session = null) {
  if (session) {
    const activeDocs = await AcademicYear.find({ status: "active" }).session(session).exec();
    if (!activeDocs || activeDocs.length === 0) return "";
    if (activeDocs.length > 1) {
      const err = new Error("Data integrity error: Multiple academic years are marked active.");
      err.code = "MULTIPLE_ACTIVE_YEARS";
      throw err;
    }
    return activeDocs[0].yearCode || "";
  }
  const activeCode = await academicYearService.getActiveYearCode();
  return activeCode || "";
}

/**
 * Strict fail-closed academic-year operational write guard for ALL roles (faculty and admin).
 * Requires a non-empty academicYear resolving to an existing AcademicYear document with status === "active".
 * Optionally increments mutationEpoch inside replica-set transactions to catch concurrent transitions.
 */
async function validateAcademicYearOperationalForWrite(yearCode, options = {}) {
  const {
    session = null,
    bumpEpoch = false,
    actionLabel = "Academic modification"
  } = options;

  if (typeof yearCode !== "string" || !yearCode.trim()) {
    return {
      valid: false,
      status: 400,
      code: "ACADEMIC_YEAR_REQUIRED",
      message: `${actionLabel} rejected: Valid active academicYear is required.`
    };
  }

  const cleanYear = stripHtmlTags(yearCode).trim();
  if (!cleanYear) {
    return {
      valid: false,
      status: 400,
      code: "ACADEMIC_YEAR_REQUIRED",
      message: `${actionLabel} rejected: Valid active academicYear is required.`
    };
  }

  const yearDoc = await academicYearService.getAcademicYearByIdOrCode(cleanYear, session);
  if (!yearDoc) {
    return {
      valid: false,
      status: 400,
      code: "ACADEMIC_YEAR_NOT_FOUND",
      message: `${actionLabel} rejected: Academic year '${cleanYear}' does not exist.`
    };
  }

  if (yearDoc.status === "completed") {
    return {
      valid: false,
      status: 403,
      code: "ACADEMIC_YEAR_COMPLETED",
      message: `${actionLabel} rejected: Academic year '${yearDoc.yearCode}' is completed and strictly read-only.`
    };
  }

  if (yearDoc.status === "archived") {
    return {
      valid: false,
      status: 403,
      code: "ACADEMIC_YEAR_ARCHIVED",
      message: `${actionLabel} rejected: Academic year '${yearDoc.yearCode}' is archived and strictly read-only.`
    };
  }

  if (yearDoc.status !== "active") {
    return {
      valid: false,
      status: 403,
      code: "ACADEMIC_YEAR_NOT_ACTIVE",
      message: `${actionLabel} rejected: Academic year '${yearDoc.yearCode}' has status '${yearDoc.status}' and is not active.`
    };
  }

  if (bumpEpoch && session) {
    const fenced = await AcademicYear.findOneAndUpdate(
      { _id: yearDoc._id, status: "active" },
      { $inc: { mutationEpoch: 1 } },
      { session, returnDocument: "after" }
    );
    if (!fenced) {
      return {
        valid: false,
        status: 409,
        code: "ACADEMIC_YEAR_CONFLICT",
        message: `${actionLabel} rejected: Academic year '${yearDoc.yearCode}' changed status concurrently during mutation.`
      };
    }
  }

  return {
    valid: true,
    academicYear: yearDoc.yearCode,
    yearDoc
  };
}

async function executeSaveAttendanceWrite(ctx, session = null) {
  const {
    req,
    cleanSub,
    cleanDiv,
    cleanSem,
    cleanYear,
    dateRes,
    validatedRecords,
    topStatus,
    studentUsername,
    facultyUser,
    explicitTargetId,
    isPathIdUpdate,
    isUpdateMethod,
    requestedYear
  } = ctx;

  let store = await AcademicStore.findOne({ storeKey: "default_academic_store" })
    .setOptions(session ? { session } : {});

  let storedYear = "";
  let allExistingById = [];
  if (explicitTargetId) {
    const existingAttMatches = await Attendance.find({
      $or: [{ attendanceId: explicitTargetId }, { id: explicitTargetId }]
    }).setOptions(session ? { session } : {}).lean();

    const existingStoreMatches = store
      ? (store.dailyAttendance || []).filter(d => d && (d.id === explicitTargetId || d.attendanceId === explicitTargetId))
      : [];

    allExistingById = [...existingAttMatches, ...existingStoreMatches];

    if ((isPathIdUpdate || isUpdateMethod) && allExistingById.length === 0) {
      return {
        earlyResponse: {
          status: 404,
          body: {
            success: false,
            code: "ATTENDANCE_NOT_FOUND",
            message: `Attendance record '${explicitTargetId}' not found.`
          }
        }
      };
    }

    if (allExistingById.length > 0) {
      const hasUnversioned = allExistingById.some(d => !d.academicYear || typeof d.academicYear !== "string" || !d.academicYear.trim());
      if (hasUnversioned) {
        return {
          earlyResponse: {
            status: 409,
            body: {
              success: false,
              code: "IMMUTABLE_RECORD",
              message: "Attendance modification rejected: Unversioned historical attendance records are immutable."
            }
          }
        };
      }

      const existingYears = new Set(allExistingById.map(d => String(d.academicYear).trim()));
      if (existingYears.size > 1) {
        return {
          earlyResponse: {
            status: 409,
            body: {
              success: false,
              code: "IMMUTABLE_RECORD",
              message: "Attendance modification rejected: Target attendance ID spans multiple academic years."
            }
          }
        };
      }

      storedYear = Array.from(existingYears)[0];
      if (requestedYear && requestedYear !== storedYear) {
        return {
          earlyResponse: {
            status: 409,
            body: {
              success: false,
              code: "IMMUTABLE_RECORD",
              message: `Attendance modification rejected: Record '${explicitTargetId}' belongs to academic year '${storedYear}' and cannot be reassigned to '${requestedYear}'.`
            }
          }
        };
      }
    }
  }

  let cleanAcademicYear = storedYear || requestedYear || (await resolveActiveYearCodeWithSession(session));

  const targetAttId = explicitTargetId ||
    ("att_" + crypto.createHash("sha256").update(`${dateRes.isoDate}_${cleanSub}_${cleanDiv}_${cleanSem}_${cleanAcademicYear}`).digest("hex").slice(0, 16));

  // Verify natural deterministic IDs also cannot silently collide with unversioned or cross-year records
  if (!explicitTargetId && cleanAcademicYear) {
    const idCollAtt = await Attendance.find({
      $or: [{ attendanceId: targetAttId }, { id: targetAttId }]
    }).setOptions(session ? { session } : {}).lean();
    const idCollStore = store
      ? (store.dailyAttendance || []).filter(d => d && (d.id === targetAttId || d.attendanceId === targetAttId))
      : [];
    const idCollAll = [...idCollAtt, ...idCollStore];
    if (idCollAll.some(d => !d.academicYear || String(d.academicYear).trim() !== cleanAcademicYear)) {
      return {
        earlyResponse: {
          status: 409,
          body: {
            success: false,
            code: "IMMUTABLE_RECORD",
            message: "Attendance modification rejected: Deterministic attendance ID conflicts with historical or cross-year data."
          }
        }
      };
    }
  }

  // Fail-closed lifecycle check for BOTH faculty and admin
  const yearValidation = await validateAcademicYearOperationalForWrite(cleanAcademicYear, {
    session,
    bumpEpoch: Boolean(session),
    actionLabel: "Attendance modification"
  });
  if (!yearValidation.valid) {
    return {
      earlyResponse: {
        status: yearValidation.status,
        body: {
          success: false,
          code: yearValidation.code,
          message: yearValidation.message
        }
      }
    };
  }
  cleanAcademicYear = yearValidation.academicYear;

  // Faculty authorization against existing matched records AND target payload scope
  if (req.user.role === "faculty") {
    for (const rec of allExistingById) {
      const existingAuth = validateFacultyAttendanceAuthorization(
        req.user,
        rec.subject,
        rec.division,
        rec.semester,
        cleanAcademicYear
      );
      if (!existingAuth.authorized) {
        return {
          earlyResponse: {
            status: 403,
            body: {
              success: false,
              code: existingAuth.code || "FACULTY_UNAUTHORIZED",
              message: `Attendance modification rejected for existing record scope: ${existingAuth.reason}`
            }
          }
        };
      }
    }

    const auth = validateFacultyAttendanceAuthorization(
      req.user,
      req.body.subject,
      req.body.division,
      req.body.semester,
      cleanAcademicYear
    );
    if (!auth.authorized) {
      return {
        earlyResponse: {
          status: 403,
          body: {
            success: false,
            code: auth.code || "FACULTY_UNAUTHORIZED",
            message: auth.reason
          }
        }
      };
    }
  }

  // Capture previous state to ensure idempotency and prevent duplicate pushes on identical saves
  // Strictly scoped by academicYear: unversioned legacy or other years' records will never match
  const prevAtt = await Attendance.findOne({
      academicYear: cleanAcademicYear,
      $or: [
        { attendanceId: targetAttId },
        { subject: cleanSub, division: cleanDiv, semester: cleanSem, isoDate: dateRes.isoDate }
      ]
    }).setOptions(session ? { session } : {}).lean();

  const prevStoreMatch = store
    ? (store.dailyAttendance || []).some(d =>
        d &&
        d.academicYear === cleanAcademicYear &&
        (
          (d.id === targetAttId || d.attendanceId === targetAttId) ||
          (isSameSubject(d.subject, cleanSub) && d.division === cleanDiv && d.semester === cleanSem && (d.isoDate === dateRes.isoDate || d.date === dateRes.date))
        )
      )
    : false;

  if (isUpdateMethod && !prevAtt && !prevStoreMatch) {
    return {
      earlyResponse: {
        status: 404,
        body: {
          success: false,
          code: "ATTENDANCE_NOT_FOUND",
          message: "Attendance record not found for update. Use POST /api/attendance to create a new record."
        }
      }
    };
  }

  // Validate every student key in records / studentUsername against authoritative placement & active status
  const recordKeysToValidate = Array.from(new Set([
    ...Object.keys(validatedRecords || {}),
    ...(studentUsername ? [stripHtmlTags(String(studentUsername)).trim()] : [])
  ].map(k => String(k || "").trim()).filter(Boolean)));

  if (recordKeysToValidate.length > 0) {
    const dbStuDocs = await User.find({
      role: "student",
      usernameLower: { $in: recordKeysToValidate.map(k => k.toLowerCase()) }
    })
      .select("username usernameLower status division semester courseYear academicYear officialPlacement placementState")
      .setOptions(session ? { session } : {})
      .lean();
    const stuByLower = new Map(dbStuDocs.map(u => [String(u.usernameLower || u.username || "").trim().toLowerCase(), u]));
    const normCleanSem = cleanSem.toLowerCase().replace(/[\s_-]+/g, "");

    for (const stuKey of recordKeysToValidate) {
      const stuDoc = stuByLower.get(stuKey.toLowerCase());
      if (!stuDoc) {
        return {
          earlyResponse: {
            status: 404,
            body: {
              success: false,
              code: "STUDENT_NOT_FOUND",
              message: `Attendance save rejected: Student '${stuKey}' was not found.`
            }
          }
        };
      }
      if (getEffectiveAccountStatus(stuDoc) !== "active") {
        return {
          earlyResponse: {
            status: 403,
            body: {
              success: false,
              code: "INACTIVE_STUDENT",
              message: `Attendance save rejected: Student '${stuKey}' is not an active enrolled student.`
            }
          }
        };
      }
      const stuScope = placementService.resolveAuthoritativeStudentScope(stuDoc);
      if (!stuScope.isVerifiedOfficial || !stuScope.division || !stuScope.semester || !stuScope.academicYear) {
        return {
          earlyResponse: {
            status: 403,
            body: {
              success: false,
              code: "OFFICIAL_PLACEMENT_REQUIRED",
              message: `Attendance save rejected: Student '${stuKey}' does not have verified official placement.`
            }
          }
        };
      }
      if (!doesDivisionRuleAllow(cleanDiv, stuScope.division)) {
        return {
          earlyResponse: {
            status: 403,
            body: {
              success: false,
              code: "UNAUTHORIZED_DIVISION",
              message: `Attendance save rejected: Student '${stuKey}' belongs to official division '${stuScope.division}', not '${cleanDiv}'.`
            }
          }
        };
      }
      if (stuScope.semester.trim().toLowerCase().replace(/[\s_-]+/g, "") !== normCleanSem) {
        return {
          earlyResponse: {
            status: 403,
            body: {
              success: false,
              code: "UNAUTHORIZED_SEMESTER",
              message: `Attendance save rejected: Student '${stuKey}' belongs to official semester '${stuScope.semester}', not '${cleanSem}'.`
            }
          }
        };
      }
      if (!areAcademicYearsEqual(stuScope.academicYear, cleanAcademicYear)) {
        return {
          earlyResponse: {
            status: 403,
            body: {
              success: false,
              code: "STUDENT_PLACEMENT_MISMATCH",
              message: `Attendance save rejected: Student '${stuKey}' official placement belongs to academic year '${stuScope.academicYear}', not '${cleanAcademicYear}'.`
            }
          }
        };
      }
    }
  }

  // 1. Non-destructive update in dedicated Attendance collection
  // Guaranteed to match ONLY records belonging to the exact target academicYear
  const attDoc = await Attendance.findOneAndUpdate(
    {
      academicYear: cleanAcademicYear,
      $or: [
        { attendanceId: targetAttId },
        { subject: cleanSub, division: cleanDiv, semester: cleanSem, isoDate: dateRes.isoDate }
      ]
    },
    {
      $set: {
        id: targetAttId,
        attendanceId: targetAttId,
        subject: cleanSub,
        division: cleanDiv,
        semester: cleanSem,
        courseYear: cleanYear,
        academicYear: cleanAcademicYear,
        date: dateRes.date,
        isoDate: dateRes.isoDate,
        records: validatedRecords,
        studentUsername: studentUsername ? stripHtmlTags(studentUsername) : "",
        status: topStatus,
        facultyUsername: facultyUser
      }
    },
    { upsert: !isUpdateMethod || prevStoreMatch, returnDocument: "after", setDefaultsOnInsert: true, ...(session ? { session } : {}) }
  );

  // 2. Synchronize AcademicStore.dailyAttendance
  if (!store) {
    store = new AcademicStore({
      storeKey: "default_academic_store",
      activeAcademicYear: cleanAcademicYear,
      students: {},
      notices: [],
      assignments: [],
      notes: [],
      dailyAttendance: []
    });
  }
  if (!store.students) store.students = {};
  const daily = store.dailyAttendance || [];
  // Strict year-scoped matching: unversioned legacy attendance (d.academicYear is empty/missing)
  // or attendance records from different academic years will NEVER match and are 100% preserved.
  const existingIdx = daily.findIndex(d =>
    d &&
    d.academicYear === cleanAcademicYear &&
    (
      (d.id === targetAttId || d.attendanceId === targetAttId) ||
      (isSameSubject(d.subject, cleanSub) && d.division === cleanDiv && d.semester === cleanSem && (d.isoDate === dateRes.isoDate || d.date === dateRes.date))
    )
  );

  const entryToSave = {
    id: targetAttId,
    attendanceId: targetAttId,
    subject: cleanSub,
    division: cleanDiv,
    semester: cleanSem,
    courseYear: cleanYear,
    academicYear: cleanAcademicYear,
    date: dateRes.date,
    isoDate: dateRes.isoDate,
    records: validatedRecords,
    studentUsername: studentUsername ? stripHtmlTags(studentUsername) : "",
    status: topStatus,
    facultyUsername: facultyUser,
    updatedAt: new Date().toISOString()
  };

  if (existingIdx >= 0) {
    daily[existingIdx] = entryToSave;
  } else {
    daily.push(entryToSave);
  }
  store.dailyAttendance = daily;

  // Recalculate student overall percentages scoped to operational academic year
  recalculateOverallAttendance(daily, store.students, cleanSub, cleanAcademicYear);
  store.markModified("students");
  store.markModified("dailyAttendance");

  try {
    await store.save(session ? { session } : {});
  } catch (storeErr) {
    // On standalone MongoDB (without multi-doc transactions), compensate Attendance update
    if (!session) {
      try {
        if (prevAtt && prevAtt._id) {
          const restoreDoc = { ...prevAtt };
          delete restoreDoc._id;
          await Attendance.replaceOne({ _id: prevAtt._id }, restoreDoc);
        } else if (attDoc && attDoc._id) {
          await Attendance.deleteOne({ _id: attDoc._id });
        }
      } catch (compErr) {
        console.error("[Attendance] Standalone rollback compensation failed:", compErr.message);
      }
    }
    throw storeErr;
  }

  return {
    earlyResponse: null,
    attDoc,
    targetAttId,
    prevAtt,
    academicYear: cleanAcademicYear
  };
}

// Common handler for POST and PUT /api/attendance and PUT /api/attendance/:id
async function handleSaveAttendance(req, res) {
  try {
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }

    const {
      id,
      attendanceId,
      subject,
      division,
      semester,
      courseYear,
      date,
      isoDate,
      records,
      status,
      studentUsername,
      facultyUsername
    } = req.body || {};

    const paramId = req.params?.id ? stripHtmlTags(String(req.params.id)).trim() : "";
    const bodyAttId = attendanceId ? stripHtmlTags(String(attendanceId)).trim() : "";
    const bodyId = id ? stripHtmlTags(String(id)).trim() : "";

    if (paramId && ((bodyAttId && bodyAttId !== paramId) || (bodyId && bodyId !== paramId))) {
      return res.status(400).json({
        success: false,
        code: "ATTENDANCE_ID_MISMATCH",
        message: "Path attendance ID does not match body attendance ID."
      });
    }
    if (bodyAttId && bodyId && bodyAttId !== bodyId) {
      return res.status(400).json({
        success: false,
        code: "ATTENDANCE_ID_MISMATCH",
        message: "Conflicting 'attendanceId' and 'id' fields in request body."
      });
    }

    const explicitTargetId = paramId || bodyAttId || bodyId;
    const isPathIdUpdate = Boolean(paramId);
    const isUpdateMethod = req.method === "PUT";

    const hasAcademicYearField = Boolean(req.body && Object.prototype.hasOwnProperty.call(req.body, "academicYear"));
    let requestedYear = "";
    if (hasAcademicYearField) {
      if (typeof req.body.academicYear !== "string") {
        return res.status(400).json({
          success: false,
          code: "ACADEMIC_YEAR_REQUIRED",
          message: "Attendance modification rejected: 'academicYear' must be a valid non-empty string."
        });
      }
      requestedYear = stripHtmlTags(req.body.academicYear).trim();
      if (!requestedYear) {
        return res.status(400).json({
          success: false,
          code: "ACADEMIC_YEAR_REQUIRED",
          message: "Attendance modification rejected: 'academicYear' cannot be empty or whitespace."
        });
      }
    }

    if (!subject || typeof subject !== "string" || !subject.trim()) {
      return res.status(400).json({ success: false, message: "Subject is required." });
    }
    if (!division || typeof division !== "string" || !division.trim()) {
      return res.status(400).json({ success: false, message: "Division is required." });
    }
    if (!semester || typeof semester !== "string" || !semester.trim()) {
      return res.status(400).json({ success: false, message: "Semester is required." });
    }

    // Date validation
    const dateRes = validateAttendanceDate(date, isoDate);
    if (!dateRes.valid) {
      return res.status(400).json({ success: false, message: dateRes.error });
    }

    // Status / Records validation
    let validatedRecords = {};
    if (records && typeof records === "object") {
      const recRes = validateAttendanceRecords(records);
      if (!recRes.valid) {
        return res.status(400).json({ success: false, message: recRes.error });
      }
      validatedRecords = recRes.records;
    }

    let topStatus = "";
    if (status !== undefined && status !== "") {
      const normSt = normalizeAttendanceStatus(status);
      if (!normSt) {
        return res.status(400).json({ success: false, message: `Invalid attendance status '${status}'. Allowed values: P, A, Present, Absent.` });
      }
      topStatus = normSt === "P" ? "Present" : "Absent";
    }

    const cleanSub = stripHtmlTags(subject).trim();
    const cleanDiv = stripHtmlTags(division).trim();
    const cleanSem = stripHtmlTags(semester).trim();
    const cleanYear = stripHtmlTags(courseYear || "").trim();
    const facultyUser = req.user.role === "faculty" ? req.user.username : (stripHtmlTags(facultyUsername || "admin"));

    const writeContext = {
      req,
      cleanSub,
      cleanDiv,
      cleanSem,
      cleanYear,
      dateRes,
      validatedRecords,
      topStatus,
      studentUsername,
      facultyUser,
      explicitTargetId,
      isPathIdUpdate,
      isUpdateMethod,
      requestedYear
    };

    const outcome = await academicYearService.runWithYearMutationGuard(async () => {
      if (academicYearService.isTransactionSupported()) {
        const session = await mongoose.startSession();
        let txResult = null;
        try {
          await session.withTransaction(async () => {
            txResult = null;
            txResult = await executeSaveAttendanceWrite(writeContext, session);
          });
        } finally {
          await session.endSession();
        }
        return txResult;
      }
      return executeSaveAttendanceWrite(writeContext, null);
    });

    if (outcome?.earlyResponse) {
      return res.status(outcome.earlyResponse.status).json(outcome.earlyResponse.body);
    }

    const { attDoc, targetAttId, prevAtt, academicYear: savedAttYear } = outcome;

    // Prompt 29: Immediate Web Push Notification for Present attendance
    pushService.notifyAttendance({
      subject: cleanSub,
      division: cleanDiv,
      semester: cleanSem,
      academicYear: savedAttYear || attDoc?.academicYear || "",
      date: dateRes.date,
      isoDate: dateRes.isoDate,
      attendanceId: targetAttId,
      records: validatedRecords,
      singleStudent: studentUsername ? stripHtmlTags(studentUsername) : "",
      singleStatus: topStatus,
      prevRecords: prevAtt?.records,
      prevSingleStatus: prevAtt?.status
    }).catch(pushErr => console.warn("[WebPush] notifyAttendance async error:", pushErr.message));

    res.json({ success: true, message: "Attendance saved successfully.", attendance: attDoc });
  } catch (error) {
    console.error("Save attendance error:", error);
    res.status(500).json({ success: false, message: "Failed to save attendance." });
  }
}

app.post("/api/attendance", rateLimitExpensive, requireAuth(["faculty", "admin"]), handleSaveAttendance);
app.put("/api/attendance", rateLimitExpensive, requireAuth(["faculty", "admin"]), handleSaveAttendance);
app.put("/api/attendance/:id", rateLimitExpensive, requireAuth(["faculty", "admin"]), handleSaveAttendance);

async function executeDeleteAttendanceWrite({ req, targetId, requestedYear }, session = null) {
  const attMatches = await Attendance.find({
    $or: [{ attendanceId: targetId }, { id: targetId }]
  }).setOptions(session ? { session } : {}).lean();

  const store = await AcademicStore.findOne({ storeKey: "default_academic_store" })
    .setOptions(session ? { session } : {});
  const storeMatches = (store?.dailyAttendance || []).filter(
    d => d && (d.id === targetId || d.attendanceId === targetId)
  );

  const allMatches = [...attMatches, ...storeMatches];
  if (allMatches.length === 0) {
    return {
      earlyResponse: {
        status: 404,
        body: { success: false, code: "ATTENDANCE_NOT_FOUND", message: "Attendance record not found." }
      }
    };
  }

  // Fail closed on unversioned historical records: never fall back to the currently active year
  const hasUnversioned = allMatches.some(d => !d.academicYear || typeof d.academicYear !== "string" || !d.academicYear.trim());
  if (hasUnversioned) {
    return {
      earlyResponse: {
        status: 409,
        body: {
          success: false,
          code: "IMMUTABLE_RECORD",
          message: "Attendance deletion rejected: Unversioned historical attendance records are immutable."
        }
      }
    };
  }

  const foundYears = new Set(allMatches.map(d => normalizeAcademicYear(d.academicYear) || String(d.academicYear).trim()));
  if (foundYears.size > 1) {
    return {
      earlyResponse: {
        status: 409,
        body: {
          success: false,
          code: "AMBIGUOUS_ATTENDANCE_RECORD",
          message: "Attendance deletion rejected: Attendance ID spans multiple academic years."
        }
      }
    };
  }

  const recYear = String(allMatches[0].academicYear).trim();
  if (requestedYear && !areAcademicYearsEqual(requestedYear, recYear)) {
    return {
      earlyResponse: {
        status: 409,
        body: {
          success: false,
          code: "IMMUTABLE_RECORD",
          message: `Attendance deletion rejected: Record belongs to academic year '${recYear}', not '${requestedYear}'.`
        }
      }
    };
  }

  // Fail-closed lifecycle check for BOTH faculty and admin
  const yearValidation = await validateAcademicYearOperationalForWrite(recYear, {
    session,
    bumpEpoch: Boolean(session),
    actionLabel: "Attendance deletion"
  });
  if (!yearValidation.valid) {
    return {
      earlyResponse: {
        status: yearValidation.status,
        body: {
          success: false,
          code: yearValidation.code,
          message: yearValidation.message
        }
      }
    };
  }

  if (req.user.role === "faculty") {
    for (const rec of allMatches) {
      const auth = validateFacultyAttendanceAuthorization(
        req.user,
        rec.subject || "",
        rec.division || "",
        rec.semester || "",
        recYear
      );
      if (!auth.authorized) {
        return {
          earlyResponse: {
            status: 403,
            body: { success: false, code: auth.code || "FACULTY_UNAUTHORIZED", message: auth.reason }
          }
        };
      }
    }
  }

  const primaryRecSubject = attMatches[0]?.subject || storeMatches[0]?.subject || "";

  await Attendance.deleteMany(
    {
      academicYear: buildAcademicYearDbFilter(recYear),
      $or: [{ attendanceId: targetId }, { id: targetId }]
    },
    session ? { session } : {}
  );

  if (store) {
    store.dailyAttendance = (store.dailyAttendance || []).filter(
      d => !d || !(areAcademicYearsEqual(d.academicYear, recYear) && (d.id === targetId || d.attendanceId === targetId))
    );
    if (store.students) {
      recalculateOverallAttendance(store.dailyAttendance, store.students, primaryRecSubject, recYear);
      store.markModified("students");
    }
    store.markModified("dailyAttendance");

    try {
      await store.save(session ? { session } : {});
    } catch (storeErr) {
      if (!session && attMatches.length > 0) {
        try {
          await Attendance.insertMany(attMatches, { ordered: false });
        } catch (compErr) {
          console.error("[Attendance] Standalone delete rollback compensation failed:", compErr.message);
        }
      }
      throw storeErr;
    }
  }

  return { earlyResponse: null };
}

// DELETE /api/attendance/:id and DELETE /api/attendance
async function handleDeleteAttendance(req, res) {
  try {
    if (hasMongoOperators(req.body) || hasMongoOperators(req.query)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }

    const paramId = req.params?.id ? stripHtmlTags(String(req.params.id)).trim() : "";
    const bodyAttId = req.body?.attendanceId ? stripHtmlTags(String(req.body.attendanceId)).trim() : "";
    const bodyId = req.body?.id ? stripHtmlTags(String(req.body.id)).trim() : "";
    const queryAttId = req.query?.attendanceId ? stripHtmlTags(String(req.query.attendanceId)).trim() : "";
    const queryId = req.query?.id ? stripHtmlTags(String(req.query.id)).trim() : "";

    const suppliedIds = [paramId, bodyAttId, bodyId, queryAttId, queryId].filter(Boolean);
    if (new Set(suppliedIds).size > 1) {
      return res.status(400).json({
        success: false,
        code: "ATTENDANCE_ID_MISMATCH",
        message: "Conflicting attendance identifiers provided across path, body, and query parameters."
      });
    }

    const targetId = suppliedIds[0] || "";
    if (!targetId) {
      return res.status(400).json({ success: false, message: "Attendance ID is required for deletion." });
    }

    const hasBodyYear = Boolean(req.body && Object.prototype.hasOwnProperty.call(req.body, "academicYear"));
    const hasQueryYear = Boolean(req.query && Object.prototype.hasOwnProperty.call(req.query, "academicYear"));
    let requestedYear = "";
    if (hasBodyYear || hasQueryYear) {
      if (hasBodyYear && (typeof req.body.academicYear !== "string" || !stripHtmlTags(req.body.academicYear).trim())) {
        return res.status(400).json({
          success: false,
          code: "ACADEMIC_YEAR_REQUIRED",
          message: "Attendance deletion rejected: Explicit 'academicYear' cannot be empty or invalid."
        });
      }
      if (hasQueryYear && (typeof req.query.academicYear !== "string" || !stripHtmlTags(req.query.academicYear).trim())) {
        return res.status(400).json({
          success: false,
          code: "ACADEMIC_YEAR_REQUIRED",
          message: "Attendance deletion rejected: Explicit query 'academicYear' cannot be empty or invalid."
        });
      }
      const cleanBodyYr = hasBodyYear ? stripHtmlTags(req.body.academicYear).trim() : "";
      const cleanQueryYr = hasQueryYear ? stripHtmlTags(req.query.academicYear).trim() : "";
      if (cleanBodyYr && cleanQueryYr && cleanBodyYr !== cleanQueryYr) {
        return res.status(400).json({
          success: false,
          code: "ACADEMIC_YEAR_MISMATCH",
          message: "Conflicting 'academicYear' values in request body and query."
        });
      }
      requestedYear = cleanBodyYr || cleanQueryYr;
    }

    const outcome = await academicYearService.runWithYearMutationGuard(async () => {
      if (academicYearService.isTransactionSupported()) {
        const session = await mongoose.startSession();
        let txResult = null;
        try {
          await session.withTransaction(async () => {
            txResult = null;
            txResult = await executeDeleteAttendanceWrite({ req, targetId, requestedYear }, session);
          });
        } finally {
          await session.endSession();
        }
        return txResult;
      }
      return executeDeleteAttendanceWrite({ req, targetId, requestedYear }, null);
    });

    if (outcome?.earlyResponse) {
      return res.status(outcome.earlyResponse.status).json(outcome.earlyResponse.body);
    }

    res.json({ success: true, message: "Attendance record deleted successfully." });
  } catch (error) {
    console.error("Delete attendance error:", error);
    res.status(500).json({ success: false, message: "Failed to delete attendance." });
  }
}

// DELETE /api/attendance/subject/:subject (Bulk clear scoped strictly to authorized subject, division(s), and operational year)
app.delete("/api/attendance/subject/:subject", rateLimitExpensive, requireAuth(["faculty", "admin"]), async (req, res) => {
  try {
    if (hasMongoOperators(req.body) || hasMongoOperators(req.query)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }
    const rawSub = req.params?.subject ? stripHtmlTags(String(req.params.subject)).trim() : "";
    if (!rawSub) {
      return res.status(400).json({ success: false, message: "Subject is required for clearing attendance logs." });
    }

    const rawYear = Object.prototype.hasOwnProperty.call(req.query || {}, "academicYear")
      ? req.query.academicYear
      : (Object.prototype.hasOwnProperty.call(req.body || {}, "academicYear") ? req.body.academicYear : undefined);
    if (rawYear !== undefined && (typeof rawYear !== "string" || !stripHtmlTags(rawYear).trim())) {
      return res.status(400).json({
        success: false,
        code: "ACADEMIC_YEAR_REQUIRED",
        message: "Attendance clear rejected: Explicit 'academicYear' cannot be empty or invalid."
      });
    }

    const filterDiv = req.query?.division ? stripHtmlTags(String(req.query.division)).trim() : (req.body?.division ? stripHtmlTags(String(req.body.division)).trim() : "");
    const filterSem = req.query?.semester ? stripHtmlTags(String(req.query.semester)).trim() : (req.body?.semester ? stripHtmlTags(String(req.body.semester)).trim() : "");

    const outcome = await academicYearService.runWithYearMutationGuard(async () => {
      const execClear = async (session = null) => {
        const targetYear = rawYear !== undefined
          ? stripHtmlTags(String(rawYear)).trim()
          : (await resolveActiveYearCodeWithSession(session));
        if (!targetYear) {
          return { earlyResponse: { status: 400, body: { success: false, code: "ACADEMIC_YEAR_REQUIRED", message: "No active academic year configured." } } };
        }
        const yearCheck = await validateAcademicYearOperationalForWrite(targetYear, {
          session,
          bumpEpoch: Boolean(session),
          actionLabel: "Attendance subject clear"
        });
        if (!yearCheck.valid) {
          return { earlyResponse: { status: yearCheck.status, body: { success: false, code: yearCheck.code, message: yearCheck.message } } };
        }
        const cleanYear = yearCheck.academicYear;

        if (req.user.role === "faculty") {
          const baseScope = getFacultyAuthorizedScope(req.user, cleanYear);
          if (!baseScope.isAuthorized || !baseScope.subjects.some(s => isSameSubject(s, rawSub))) {
            return { earlyResponse: { status: 403, body: { success: false, code: "UNAUTHORIZED_SUBJECT", message: `Faculty is not authorized for subject '${rawSub}'.` } } };
          }
          if (filterDiv || filterSem) {
            const explicitCheck = validateFacultyAttendanceAuthorization(req.user, rawSub, filterDiv, filterSem, cleanYear, {
              allowOmittedDivision: !filterDiv,
              allowOmittedSemester: !filterSem
            });
            if (!explicitCheck.authorized) {
              return { earlyResponse: { status: 403, body: { success: false, code: explicitCheck.code || "FACULTY_UNAUTHORIZED", message: explicitCheck.reason } } };
            }
          }
        }

        const dbLogs = await Attendance.find({ academicYear: buildAcademicYearDbFilter(cleanYear) }).setOptions(session ? { session } : {}).lean();
        const store = await AcademicStore.findOne({ storeKey: "default_academic_store" }).setOptions(session ? { session } : {});

        const matchesRecord = (rec) => {
          if (!rec || !areAcademicYearsEqual(rec.academicYear, cleanYear)) return false;
          if (!isSameSubject(rec.subject, rawSub)) return false;
          if (filterDiv && !doesDivisionRuleAllow(filterDiv, rec.division)) return false;
          if (filterSem && String(rec.semester || "").trim().toLowerCase().replace(/[\s_-]+/g, "") !== filterSem.toLowerCase().replace(/[\s_-]+/g, "")) return false;
          if (req.user.role === "faculty") {
            return validateFacultyAttendanceAuthorization(req.user, rec.subject, rec.division, rec.semester, cleanYear).authorized;
          }
          return true;
        };

        const dbToDelete = dbLogs.filter(matchesRecord);
        const storeDaily = Array.isArray(store?.dailyAttendance) ? store.dailyAttendance : [];
        const storeToDelete = storeDaily.filter(matchesRecord);
        const deletedIds = new Set();
        dbToDelete.forEach(d => { if (d.attendanceId || d.id) deletedIds.add(String(d.attendanceId || d.id)); });
        storeToDelete.forEach(d => { if (d.attendanceId || d.id) deletedIds.add(String(d.attendanceId || d.id)); });

        if (dbToDelete.length > 0) {
          await Attendance.deleteMany(
            { academicYear: cleanYear, _id: { $in: dbToDelete.map(d => d._id) } },
            session ? { session } : {}
          );
        }

        if (store && storeToDelete.length > 0) {
          store.dailyAttendance = storeDaily.filter(d => !matchesRecord(d));
          if (store.students) {
            recalculateOverallAttendance(store.dailyAttendance, store.students, rawSub, cleanYear);
            store.markModified("students");
          }
          store.markModified("dailyAttendance");
          try {
            await store.save(session ? { session } : {});
          } catch (storeErr) {
            if (!session && dbToDelete.length > 0) {
              try {
                await Attendance.insertMany(dbToDelete, { ordered: false });
              } catch (rbErr) {
                console.error("[Attendance] Standalone bulk-clear rollback failed:", rbErr.message);
              }
            }
            throw storeErr;
          }
        }

        return { earlyResponse: null, deletedCount: Math.max(dbToDelete.length, storeToDelete.length), deletedIds: Array.from(deletedIds), academicYear: cleanYear };
      };

      if (academicYearService.isTransactionSupported()) {
        const session = await mongoose.startSession();
        let txResult = null;
        try {
          await session.withTransaction(async () => {
            txResult = null;
            txResult = await execClear(session);
          });
        } finally {
          await session.endSession();
        }
        return txResult;
      }
      return execClear(null);
    });

    if (outcome?.earlyResponse) {
      return res.status(outcome.earlyResponse.status).json(outcome.earlyResponse.body);
    }

    fileSyncService.triggerSync();
    return res.json({
      success: true,
      message: "Attendance logs cleared successfully.",
      deletedCount: outcome.deletedCount || 0,
      deletedIds: outcome.deletedIds || [],
      academicYear: outcome.academicYear
    });
  } catch (error) {
    console.error("Clear attendance logs error:", error);
    return res.status(500).json({ success: false, message: "Failed to clear attendance logs." });
  }
});

app.delete("/api/attendance/:id", rateLimitExpensive, requireAuth(["faculty", "admin"]), handleDeleteAttendance);
app.delete("/api/attendance", rateLimitExpensive, requireAuth(["faculty", "admin"]), handleDeleteAttendance);



// --- Academic Data MongoDB Persistence Endpoints ---

const DEFAULT_COURSE_YEAR_DIVISIONS = {
  "1st Year": ["Div A", "Div B"],
  "2nd Year": ["Div A", "Div B"],
  "3rd Year": ["Div A", "Div B"]
};

function normalizeStoreDivisions(divisions) {
  const defaultDivs = { ...DEFAULT_COURSE_YEAR_DIVISIONS };
  if (!divisions) return defaultDivs;
  if (Array.isArray(divisions)) {
    const list = divisions.length ? divisions : ["Div A", "Div B"];
    return {
      "1st Year": [...list],
      "2nd Year": [...list],
      "3rd Year": [...list]
    };
  }
  if (typeof divisions === "object") {
    const result = { ...defaultDivs };
    for (const [yr, list] of Object.entries(divisions)) {
      if (Array.isArray(list) && list.length) {
        result[yr] = list;
      }
    }
    return result;
  }
  return defaultDivs;
}

// Authoritative public institutional subject catalog helper (curriculum metadata only; never exposes private records)
async function getAuthoritativeInstitutionalSubjects() {
  const store = await AcademicStore.findOne({ storeKey: "default_academic_store" }).select("subjects").lean();
  const rawList = store && Array.isArray(store.subjects) ? store.subjects : [];
  const seen = new Set();
  const subjects = [];
  for (const s of rawList) {
    if (!s || typeof s !== "object") continue;
    const id = typeof s.id === "string" ? stripHtmlTags(s.id).trim() : "";
    if (!id) continue;
    const key = id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const semester = typeof s.semester === "string" ? stripHtmlTags(s.semester).trim() : "";
    const courseYear = (typeof s.courseYear === "string" && s.courseYear.trim())
      ? stripHtmlTags(s.courseYear).trim()
      : getCourseYearForSemester(semester);
    subjects.push({
      id,
      name: typeof s.name === "string" && s.name.trim() ? stripHtmlTags(s.name).trim() : id,
      short: typeof s.short === "string" && s.short.trim() ? stripHtmlTags(s.short).trim() : id,
      semester,
      courseYear,
      credits: typeof s.credits === "number" && Number.isFinite(s.credits) ? s.credits : null,
      icon: typeof s.icon === "string" ? stripHtmlTags(s.icon).trim() : ""
    });
  }
  return { subjects, unavailable: !store || subjects.length === 0 };
}

// Public read-only endpoint for institutional curriculum subjects (used by Faculty self-registration picker)
app.get("/api/academic/subjects", async (req, res) => {
  res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  try {
    const catalog = await getAuthoritativeInstitutionalSubjects();
    return res.json({ success: true, subjects: catalog.subjects });
  } catch (err) {
    console.error("Get public subjects error:", err);
    return res.status(500).json({ success: false, message: "Unable to load institutional subjects right now." });
  }
});

// Public endpoint for reading class divisions configuration
app.get("/api/academic/divisions", async (req, res) => {
  try {
    let store = await AcademicStore.findOne({ storeKey: "default_academic_store" }).lean();
    const divisions = store ? normalizeStoreDivisions(store.divisions) : DEFAULT_COURSE_YEAR_DIVISIONS;
    return res.json({ success: true, divisions });
  } catch (err) {
    return res.json({ success: true, divisions: DEFAULT_COURSE_YEAR_DIVISIONS });
  }
});

app.get("/api/academic/data", requireAuth(), async (req, res) => {
  try {
    let store = await AcademicStore.findOne({ storeKey: "default_academic_store" }).lean();
    if (!store) {
      store = {
        storeKey: "default_academic_store",
        students: {},
        notices: [],
        timetable: [],
        timetableHeader: {},
        customBreakRows: {},
        assignments: [],
        notes: [],
        deletedAssignments: [],
        deletedDailyAttendance: [],
        dailyAttendance: [],
        subjectMarksConfig: {},
        subjects: [],
        divisions: DEFAULT_COURSE_YEAR_DIVISIONS,
        activeAcademicYear: ""
      };
    }

    const activeYearCode = (await academicYearService.getActiveYearCode()) || "";

    // Student role: SCOPE academic data strictly by verified official placement and validated academic year
    if (req.user.role === "student") {
      const username = req.user.username;
      const normUsername = String(username).toLowerCase();
      const stuScope = placementService.resolveAuthoritativeStudentScope(req.user);
      if (!stuScope.isVerifiedOfficial || !stuScope.division || !stuScope.semester) {
        return res.json({
          success: true,
          placementVerificationRequired: true,
          data: {
            students: {},
            notices: [],
            timetable: [],
            timetableHeader: {},
            customBreakRows: {},
            assignments: [],
            notes: [],
            deletedAssignments: [],
            dailyAttendance: [],
            subjectMarksConfig: {},
            subjects: store.subjects || [],
            divisions: normalizeStoreDivisions(store.divisions),
            activeAcademicYear: activeYearCode
          }
        });
      }
      const studentDiv = String(stuScope.division).trim();
      const studentSem = String(stuScope.semester).trim().toLowerCase();
      const isUniversalDiv = (d) => !d || d === "all" || d === "All Divisions" || d === "Both Divisions" || d.toLowerCase() === "all divisions" || d.toLowerCase() === "both divisions";

      const isGraduatedStudent = getEffectiveAccountStatus(req.user) === "graduated";
      const hasYearQuery = req.query && Object.prototype.hasOwnProperty.call(req.query, "academicYear");
      const requestedYear = hasYearQuery ? stripHtmlTags(String(req.query.academicYear || "")).trim() : "";
      if (hasYearQuery && !requestedYear) {
        return res.status(400).json({ success: false, code: "ACADEMIC_YEAR_REQUIRED", message: "Invalid academicYear query parameter." });
      }
      const targetStudentYear = requestedYear || (isGraduatedStudent ? (req.user.exitAcademicYear || stuScope.academicYear || "") : activeYearCode);
      let historicalAllowed = !requestedYear && !isGraduatedStudent;
      if (hasYearQuery) {
        if (!isGraduatedStudent && activeYearCode && areAcademicYearsEqual(requestedYear, activeYearCode)) {
          historicalAllowed = true;
        } else {
          const histCheck = await hasStudentHistoricalYearEntitlement(req.user, requestedYear);
          historicalAllowed = histCheck.entitled;
        }
        if (!historicalAllowed) {
          return res.status(403).json({
            success: false,
            code: "HISTORICAL_YEAR_FORBIDDEN",
            message: "Access forbidden: You are not authorized to access records for the requested academic year."
          });
        }
      } else if (isGraduatedStudent) {
        historicalAllowed = Boolean(targetStudentYear);
      }

      let studentRec = {};
      if (store.students && typeof store.students === "object") {
        for (const [sKey, sVal] of Object.entries(store.students)) {
          if (String(sKey).toLowerCase() === normUsername) {
            if (sVal && typeof sVal === "object" && sVal.marks && typeof sVal.marks === "object") {
              const filteredMarks = {};
              const fallbackYear = stuScope.academicYear || req.user.academicYear || activeYearCode;
              for (const [subId, markObj] of Object.entries(sVal.marks)) {
                if (!markObj || typeof markObj !== "object") continue;
                const mYear = String(markObj.academicYear || "").trim();
                if (!targetStudentYear) {
                  filteredMarks[subId] = markObj;
                } else if (mYear) {
                  if (areAcademicYearsEqual(mYear, targetStudentYear)) {
                    filteredMarks[subId] = markObj;
                  }
                } else if (!hasYearQuery && fallbackYear && areAcademicYearsEqual(targetStudentYear, fallbackYear)) {
                  filteredMarks[subId] = markObj;
                }
              }
              studentRec = { [sKey]: { ...sVal, marks: filteredMarks } };
            } else {
              studentRec = { [sKey]: sVal };
            }
            break;
          }
        }
      }

      // Overlay authoritative year-scoped marks from MongoDB Mark collection (prevents cross-year loss from ADI-01)
      if (historicalAllowed && targetStudentYear) {
        const yearVariants = getAcademicYearQueryVariants(targetStudentYear);
        const dbYearMarks = await Mark.find({
          studentUsername: new RegExp(`^${escapeRegex(username)}$`, "i"),
          academicYear: yearVariants.length > 0 ? { $in: yearVariants } : targetStudentYear
        }).lean();
        if (dbYearMarks.length > 0) {
          const existingKey = Object.keys(studentRec)[0] || username;
          const baseEntry = studentRec[existingKey] && typeof studentRec[existingKey] === "object"
            ? { ...studentRec[existingKey], marks: { ...(studentRec[existingKey].marks || {}) } }
            : { name: req.user.name || username, division: stuScope.division || "", semester: stuScope.semester || "", marks: {}, attendance: {} };
          for (const dm of dbYearMarks) {
            if (!dm || !dm.subject) continue;
            baseEntry.marks[dm.subject] = {
              internal1: typeof dm.internal1 === "number" ? dm.internal1 : null,
              internal2: typeof dm.internal2 === "number" ? dm.internal2 : null,
              assignment: typeof dm.assignment === "number" ? dm.assignment : null,
              ...(typeof dm.final === "number" ? { final: dm.final } : {}),
              maxInternal1: typeof dm.maxInternal1 === "number" ? dm.maxInternal1 : 20,
              maxInternal2: typeof dm.maxInternal2 === "number" ? dm.maxInternal2 : 20,
              maxAssignment: typeof dm.maxAssignment === "number" ? dm.maxAssignment : 10,
              total: typeof dm.total === "number" ? dm.total : null,
              ...(dm.grade ? { grade: dm.grade } : {}),
              academicYear: dm.academicYear
            };
          }
          studentRec = { [existingKey]: baseEntry };
        }
      }

      const allowAllStudentBroadcast = !isGraduatedStudent || (hasYearQuery && historicalAllowed && (!activeYearCode || !areAcademicYearsEqual(targetStudentYear, activeYearCode)));

      const scopedAssignments = (store.assignments || []).filter(a => {
        if (!a || typeof a !== "object") return false;
        const aYear = String(a.academicYear || "").trim();
        if (a.student && a.student.toLowerCase() === normUsername) {
          if (targetStudentYear) {
            if (hasYearQuery && !aYear) return false;
            if (aYear && !areAcademicYearsEqual(aYear, targetStudentYear)) return false;
          }
          return true;
        }
        if (a.student === "all") {
          if (!allowAllStudentBroadcast) return false;
          if (!targetStudentYear || !aYear || !areAcademicYearsEqual(aYear, targetStudentYear)) return false;
          if (!isUniversalDiv(a.targetDivision) && (!studentDiv || !doesDivisionRuleAllow(a.targetDivision, studentDiv))) return false;
          const aSem = String(a.semester || "").trim() || getSubjectSemester(a.subject) || "";
          if (!aSem) return false;
          if (!isUniversalSemesterValue(aSem) && (!studentSem || aSem.toLowerCase().replace(/[\s_-]+/g, "") !== studentSem.replace(/[\s_-]+/g, ""))) return false;
          return true;
        }
        return false;
      });

      const scopedNotes = (store.notes || []).filter(n => {
        if (!n || typeof n !== "object") return false;
        if (!allowAllStudentBroadcast) return false;
        const nYear = String(n.academicYear || "").trim();
        if (!targetStudentYear || !nYear || !areAcademicYearsEqual(nYear, targetStudentYear)) return false;
        const nSem = String(n.semester || "").trim() || getSubjectSemester(n.subject) || "";
        if (!nSem) return false;
        if (!isUniversalSemesterValue(nSem) && (!studentSem || nSem.toLowerCase().replace(/[\s_-]+/g, "") !== studentSem.replace(/[\s_-]+/g, ""))) return false;
        if (!n.division || !String(n.division).trim()) return false;
        if (isUniversalDiv(n.division) || (studentDiv && doesDivisionRuleAllow(n.division, studentDiv))) return true;
        return false;
      });

      // Redact other students' records from daily attendance logs and require explicit student participation + year/placement match
      const isCurrentPlacementYear = !hasYearQuery || areAcademicYearsEqual(targetStudentYear, activeYearCode) || Boolean(stuScope.academicYear && areAcademicYearsEqual(targetStudentYear, stuScope.academicYear));
      const scopedAttendance = (store.dailyAttendance || [])
        .filter(att => {
          if (!att || !historicalAllowed) return false;
          const hasStudentInRecords = att.records && typeof att.records === "object" &&
            Object.keys(att.records).some(k => String(k).toLowerCase() === normUsername);
          const hasDirectStudent = Boolean(att.studentUsername && String(att.studentUsername).toLowerCase() === normUsername);
          if (!hasStudentInRecords && !hasDirectStudent) return false;
          if (targetStudentYear) {
            const attYear = String(att.academicYear || "").trim();
            if (!attYear || !areAcademicYearsEqual(attYear, targetStudentYear)) return false;
          }
          if (isCurrentPlacementYear && !isGraduatedStudent) {
            if (studentDiv && att.division && !isUniversalDiv(att.division) && !doesDivisionRuleAllow(att.division, studentDiv)) return false;
            if (studentSem && att.semester && String(att.semester).trim().toLowerCase().replace(/[\s_-]+/g, "") !== studentSem.replace(/[\s_-]+/g, "")) return false;
          }
          return true;
        })
        .map(att => {
          const logObj = { ...att };
          if (logObj.records && typeof logObj.records === "object") {
            let status = "";
            for (const [rKey, rVal] of Object.entries(logObj.records)) {
              if (String(rKey).toLowerCase() === normUsername) {
                status = rVal;
                break;
              }
            }
            logObj.records = { [username]: status };
          }
          if (logObj.studentUsername && String(logObj.studentUsername).toLowerCase() !== normUsername) {
            logObj.studentUsername = username;
          }
          return logObj;
        });

      const scopedLegacyTimetable = (store.timetable || []).filter(t => {
        if (!t || typeof t !== "object") return false;
        if (!historicalAllowed) return false;
        if (isGraduatedStudent && !hasYearQuery) return false;
        if (targetStudentYear) {
          const tYear = String(t.academicYear || "").trim();
          if (!tYear || !areAcademicYearsEqual(tYear, targetStudentYear)) return false;
        }
        if (studentDiv && t.division && !isUniversalDiv(t.division) && !doesDivisionRuleAllow(t.division, studentDiv)) return false;
        if (studentSem && t.semester && String(t.semester).trim().toLowerCase().replace(/[\s_-]+/g, "") !== studentSem.replace(/[\s_-]+/g, "")) return false;
        return true;
      });

      return res.json({
        success: true,
        data: {
          students: studentRec,
          notices: [],
          timetable: scopedLegacyTimetable,
          timetableHeader: store.timetableHeader || {},
          customBreakRows: store.customBreakRows || {},
          assignments: scopedAssignments,
          notes: scopedNotes,
          deletedAssignments: (store.deletedAssignments || []).filter(k => String(k || "").toLowerCase().startsWith(`${normUsername}___`)),
          dailyAttendance: scopedAttendance,
          subjectMarksConfig: store.subjectMarksConfig || {},
          subjects: store.subjects || [],
          divisions: normalizeStoreDivisions(store.divisions),
          activeAcademicYear: activeYearCode
        }
      });
    }

    // Faculty role: strictly scope all returned academic data to authorized subjects, divisions, semesters & ownership
    if (req.user.role === "faculty") {
      const targetYear = req.query.academicYear ? stripHtmlTags(String(req.query.academicYear)).trim() : activeYearCode;
      const scope = getFacultyAuthorizedScope(req.user, targetYear);
      const hasVersionedAllocs = Array.isArray(req.user.facultyAllocations) && req.user.facultyAllocations.length > 0;
      const facultyUserLower = String(req.user.username || "").trim().toLowerCase();

      const studentUsers = await User.find({ role: "student" })
        .select("username name division semester courseYear academicYear officialPlacement placementState")
        .lean();
      const studentUserMap = new Map(
        studentUsers.map(u => [String(u.username || "").trim().toLowerCase(), u])
      );

      const isStudentInFacultyDivScope = (stuDiv, stuSem) => {
        if (!scope.isAuthorized || !scope.subjects || scope.subjects.length === 0) return false;
        return scope.subjects.some(sub => {
          const effSem = stuSem || (!hasVersionedAllocs ? (getSubjectSemester(sub) || "") : "");
          return validateFacultyAttendanceAuthorization(req.user, sub, stuDiv, effSem, targetYear).authorized;
        });
      };

      const facultyStudents = {};
      for (const [stuUsername, rawStuRec] of Object.entries(store.students || {})) {
        if (!rawStuRec || typeof rawStuRec !== "object") continue;
        const dbStu = studentUserMap.get(String(stuUsername).trim().toLowerCase()) || null;
        const dbStuScope = dbStu ? placementService.resolveAuthoritativeStudentScope(dbStu) : null;
        if (!dbStuScope || !dbStuScope.isVerifiedOfficial || !dbStuScope.division || !dbStuScope.semester) continue;
        const stuDiv = dbStuScope.division;
        const stuSem = dbStuScope.semester;
        const stuYear = dbStuScope.academicYear || "";

        const scopedMarks = {};
        if (rawStuRec.marks && typeof rawStuRec.marks === "object") {
          for (const [subId, markObj] of Object.entries(rawStuRec.marks)) {
            if (!markObj || typeof markObj !== "object") continue;
            const effSem = stuSem || (!hasVersionedAllocs ? (getSubjectSemester(subId) || "") : "");
            const effYear = (markObj.academicYear && String(markObj.academicYear).trim()) || stuYear || targetYear;
            if (validateFacultyAttendanceAuthorization(req.user, subId, stuDiv, effSem, effYear).authorized) {
              scopedMarks[subId] = markObj;
            }
          }
        }

        const scopedStuAttendance = {};
        if (rawStuRec.attendance && typeof rawStuRec.attendance === "object") {
          for (const [subId, attPct] of Object.entries(rawStuRec.attendance)) {
            const effSem = stuSem || (!hasVersionedAllocs ? (getSubjectSemester(subId) || "") : "");
            const effYear = stuYear || targetYear;
            if (validateFacultyAttendanceAuthorization(req.user, subId, stuDiv, effSem, effYear).authorized) {
              scopedStuAttendance[subId] = attPct;
            }
          }
        }

        if (Object.keys(scopedMarks).length > 0 || Object.keys(scopedStuAttendance).length > 0) {
          facultyStudents[stuUsername] = {
            ...rawStuRec,
            division: stuDiv || rawStuRec.division,
            semester: stuSem || rawStuRec.semester,
            marks: scopedMarks,
            attendance: scopedStuAttendance
          };
        }
      }

      const facultyAttendance = (store.dailyAttendance || []).filter(att => {
        if (!att || !att.subject) return false;
        const effSem = att.semester || (!hasVersionedAllocs ? (getSubjectSemester(att.subject) || "") : "");
        const effYear = att.academicYear || targetYear;
        return validateFacultyAttendanceAuthorization(req.user, att.subject, att.division, effSem, effYear).authorized;
      });

      const facultyAssignments = (store.assignments || []).filter(asgn => {
        if (!asgn || typeof asgn !== "object") return false;
        const owner = String(asgn.facultyUsername || asgn.authorUsername || asgn.createdBy || "").trim().toLowerCase();
        const isOwner = Boolean(owner && owner === facultyUserLower);
        if (!asgn.subject) return isOwner;

        const isSpecificStu = Boolean(asgn.student && String(asgn.student).trim().toLowerCase() !== "all");
        const targetStu = isSpecificStu
          ? studentUserMap.get(String(asgn.student).trim().toLowerCase()) || null
          : null;
        const targetStuScope = targetStu ? placementService.resolveAuthoritativeStudentScope(targetStu) : null;
        if (isSpecificStu && (!targetStuScope || !targetStuScope.isVerifiedOfficial)) {
          return false;
        }
        const effDiv = (targetStuScope && targetStuScope.division) || asgn.targetDivision || asgn.division || "";
        const effSem = (targetStuScope && targetStuScope.semester) || asgn.semester || (!hasVersionedAllocs ? (getSubjectSemester(asgn.subject) || "") : "");
        const effYear = asgn.academicYear || targetYear;
        const scopeOk = validateFacultyAttendanceAuthorization(req.user, asgn.subject, effDiv, effSem, effYear).authorized;
        return scopeOk || (isOwner && (!effDiv || isStudentInFacultyDivScope(effDiv, effSem)));
      });

      const facultyNotes = (store.notes || []).filter(note => {
        if (!note || typeof note !== "object") return false;
        const owner = String(note.uploadedBy || note.authorUsername || "").trim().toLowerCase();
        const isOwner = Boolean(owner && owner === facultyUserLower);
        if (!note.subject) return isOwner;

        const effDiv = note.division || "";
        const effSem = note.semester || (!hasVersionedAllocs ? (getSubjectSemester(note.subject) || "") : "");
        const effYear = note.academicYear || targetYear;
        return validateFacultyAttendanceAuthorization(req.user, note.subject, effDiv, effSem, effYear).authorized;
      });

      const facultySubjectMarksConfig = {};
      if (scope.isAuthorized && Array.isArray(scope.subjects)) {
        for (const [cfgSub, cfgVal] of Object.entries(store.subjectMarksConfig || {})) {
          if (scope.subjects.some(s => isSameSubject(s, cfgSub))) {
            facultySubjectMarksConfig[cfgSub] = cfgVal;
          }
        }
      }

      const facultyTimetable = (store.timetable || []).filter(t => {
        if (!t || typeof t !== "object") return false;
        if (!t.subject) return false;
        if (!scope.isAuthorized || !scope.subjects.some(s => isSameSubject(s, t.subject))) return false;
        return isFacultyAuthorizedForTimetable(req.user, t.semester, t.division, t.academicYear || targetYear);
      });

      const facultyDeletedAssignments = (store.deletedAssignments || []).filter(key => {
        const strKey = String(key || "");
        if (!strKey.includes("___")) return false;
        const stuPart = strKey.split("___")[0].trim().toLowerCase();
        const dbStu = studentUserMap.get(stuPart);
        if (!dbStu) return false;
        const dbStuScope = placementService.resolveAuthoritativeStudentScope(dbStu);
        if (!dbStuScope.isVerifiedOfficial) return false;
        return isStudentInFacultyDivScope(dbStuScope.division || "", dbStuScope.semester || "");
      });

      return res.json({
        success: true,
        data: {
          students: facultyStudents,
          notices: [],
          timetable: facultyTimetable,
          timetableHeader: store.timetableHeader || {},
          customBreakRows: store.customBreakRows || {},
          assignments: facultyAssignments,
          notes: facultyNotes,
          deletedAssignments: facultyDeletedAssignments,
          deletedDailyAttendance: [],
          dailyAttendance: facultyAttendance,
          subjectMarksConfig: facultySubjectMarksConfig,
          subjects: store.subjects || [],
          divisions: normalizeStoreDivisions(store.divisions),
          activeAcademicYear: activeYearCode
        }
      });
    }

    // Admin role: return complete operational store data
    if (req.user.role === "admin") {
      return res.json({
        success: true,
        data: {
          students: store.students || {},
          notices: [],
          timetable: store.timetable || [],
          timetableHeader: store.timetableHeader || {},
          customBreakRows: store.customBreakRows || {},
          assignments: store.assignments || [],
          notes: store.notes || [],
          deletedAssignments: store.deletedAssignments || [],
          deletedDailyAttendance: store.deletedDailyAttendance || [],
          dailyAttendance: store.dailyAttendance || [],
          subjectMarksConfig: store.subjectMarksConfig || {},
          subjects: store.subjects || [],
          divisions: normalizeStoreDivisions(store.divisions),
          activeAcademicYear: activeYearCode
        }
      });
    }

    return res.status(403).json({ success: false, message: "Access forbidden." });
  } catch (error) {
    console.error("Fetch academic data error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch academic data." });
  }
});

function getDeterministicAttendanceId(a, idx = 0) {
  if (a.id) return String(a.id).trim();
  if (a.attendanceId) return String(a.attendanceId).trim();
  const raw = `${a.date || ""}_${a.subject || ""}_${a.division || ""}_${a.facultyUsername || ""}_${idx}`;
  return "att-" + crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16);
}

function getDeterministicAssignmentId(as, idx = 0) {
  if (as.assignmentId) return String(as.assignmentId).trim();
  if (as.id) {
    return as.student ? `${as.id}_${as.student}` : String(as.id);
  }
  const raw = `${as.title || ""}_${as.subject || ""}_${as.student || ""}_${as.due || ""}_${idx}`;
  return "assign-" + crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16);
}

function getDeterministicNoteId(n, idx = 0) {
  if (n.id) return String(n.id).trim();
  if (n.noteId) return String(n.noteId).trim();
  const raw = `${n.title || ""}_${n.subject || ""}_${n.uploadedBy || ""}_${idx}`;
  return "note-" + crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16);
}

// Re-entrant concurrency serializer for academic collection synchronization
const _syncQueueAls = new AsyncLocalStorage();
let academicSyncQueue = Promise.resolve();

function enqueueAcademicSync(task) {
  if (_syncQueueAls.getStore()?.inSyncQueue) {
    return task();
  }
  const runTask = () => _syncQueueAls.run({ inSyncQueue: true }, task);
  const next = academicSyncQueue.then(runTask, runTask);
  academicSyncQueue = next.catch(() => {});
  return next;
}

async function syncCollectionsFromAcademicData(payload = {}, options = {}) {
  const {
    session = null,
    ordered = false,
    throwOnError = false,
    deletedAttendanceScoped = null,
    deletedAssignmentsScoped = null,
    deletedNotesScoped = null
  } = options || {};

  return enqueueAcademicSync(async () => {
    try {
      const bulkOpts = { ordered, ...(session ? { session } : {}) };
      const writeOpts = session ? { session } : {};

      // Notices feature retired: historical 'notices' collection and records remain preserved untouched.

      // 2. Sync Daily Attendance into MongoDB 'attendances' collection via year-scoped bulkWrite upsert
      if (Array.isArray(payload.dailyAttendance) && payload.dailyAttendance.length > 0) {
        const attOps = payload.dailyAttendance
          .filter(a => a && typeof a === "object")
          .map((a, idx) => {
            const attendanceId = getDeterministicAttendanceId(a, idx);
            const attYear = a.academicYear ? String(a.academicYear).trim() : "";
            return {
              updateOne: {
                filter: attYear ? { attendanceId, academicYear: attYear } : { attendanceId },
                update: {
                  $set: {
                    id: a.id ? String(a.id).trim() : attendanceId,
                    attendanceId,
                    subject: a.subject || "",
                    division: a.division || "",
                    semester: a.semester || "",
                    courseYear: a.courseYear || "",
                    academicYear: attYear,
                    date: a.date || "",
                    isoDate: a.isoDate || "",
                    records: a.records && typeof a.records === "object" ? a.records : {},
                    studentUsername: a.studentUsername || "",
                    status: a.status || "",
                    facultyUsername: a.facultyUsername || ""
                  }
                },
                upsert: true
              }
            };
          });
        if (attOps.length > 0) {
          await Attendance.bulkWrite(attOps, bulkOpts);
        }
      }

      // Explicit year-scoped attendance deletion ONLY (unscoped bare ID deletion prohibited)
      if (Array.isArray(deletedAttendanceScoped) && deletedAttendanceScoped.length > 0) {
        const scopedConditions = deletedAttendanceScoped
          .filter(item => item && typeof item.academicYear === "string" && item.academicYear.trim() && item.id)
          .map(item => ({
            academicYear: String(item.academicYear).trim(),
            $or: [{ attendanceId: item.id }, { id: item.id }]
          }));
        if (scopedConditions.length > 0) {
          await Attendance.deleteMany({ $or: scopedConditions }, writeOpts);
        }
      }

      // 3. Sync Student Marks into MongoDB 'marks' collection via safe bulkWrite upsert
      // F-02 & WP-E Remediation: Year-scoped identity (<academicYear>_<username>_<subId>); zero active-year fallback attribution
      if (payload.students && typeof payload.students === "object") {
        const markOps = [];
        for (const [username, record] of Object.entries(payload.students)) {
          if (record && record.marks && typeof record.marks === "object") {
            const studentAcademicYear = (record.academicYear && String(record.academicYear).trim()) || "";
            for (const [subId, m] of Object.entries(record.marks)) {
              if (m && typeof m === "object") {
                const markAcademicYear = (m.academicYear && String(m.academicYear).trim()) || studentAcademicYear;
                if (!markAcademicYear) {
                  console.warn(`[SyncMarks] Skipping mark for ${username}/${subId}: Missing required academicYear context.`);
                  continue;
                }
                const markId = `${markAcademicYear}_${username}_${subId}`;
                const hasNumericMarkComponent =
                  typeof m.internal1 === "number" ||
                  typeof m.internal2 === "number" ||
                  typeof m.assignment === "number" ||
                  typeof m.final === "number";
                const totalVal = hasNumericMarkComponent
                  ? (typeof m.total === "number" ? m.total : (
                      (typeof m.internal1 === "number" ? m.internal1 : 0) +
                      (typeof m.internal2 === "number" ? m.internal2 : 0) +
                      (typeof m.assignment === "number" ? m.assignment : 0)
                    ))
                  : null;
                markOps.push({
                  updateOne: {
                    filter: { markId, academicYear: markAcademicYear, studentUsername: username, subject: subId },
                    update: {
                      $set: {
                        markId,
                        studentUsername: username,
                        studentName: record.name || username,
                        subject: subId,
                        internal1: typeof m.internal1 === "number" ? m.internal1 : null,
                        internal2: typeof m.internal2 === "number" ? m.internal2 : null,
                        assignment: typeof m.assignment === "number" ? m.assignment : null,
                        final: typeof m.final === "number" ? m.final : null,
                        maxInternal1: typeof m.maxInternal1 === "number" ? m.maxInternal1 : 20,
                        maxInternal2: typeof m.maxInternal2 === "number" ? m.maxInternal2 : 20,
                        maxAssignment: typeof m.maxAssignment === "number" ? m.maxAssignment : 10,
                        maxFinal: typeof m.maxFinal === "number" ? m.maxFinal : 70,
                        total: totalVal,
                        grade: m.grade || "",
                        marksObtained: totalVal,
                        academicYear: markAcademicYear
                      }
                    },
                    upsert: true
                  }
                });
              }
            }
          }
        }
        if (markOps.length > 0) {
          await Mark.bulkWrite(markOps, bulkOpts);
        }
      }

      // 4. Sync Assignments into MongoDB 'assignments' collection via year-scoped bulkWrite upsert
      if (Array.isArray(payload.assignments) && payload.assignments.length > 0) {
        const assignOps = payload.assignments
          .filter(as => as && typeof as === "object")
          .map((as, idx) => {
            const assignmentId = getDeterministicAssignmentId(as, idx);
            const asgnYear = as.academicYear ? String(as.academicYear).trim() : "";
            return {
              updateOne: {
                filter: asgnYear ? { assignmentId, academicYear: asgnYear } : { assignmentId },
                update: {
                  $set: {
                    id: as.id ? String(as.id).trim() : assignmentId,
                    assignmentId,
                    title: stripHtmlTags(as.title) || "Untitled Assignment",
                    description: stripHtmlTags(as.description || ""),
                    subject: as.subject || "",
                    semester: as.semester ? stripHtmlTags(String(as.semester)).trim() : (getSubjectSemester(as.subject) || ""),
                    student: as.student || "",
                    targetDivision: as.targetDivision || "",
                    fileName: stripHtmlTags(as.fileName || ""),
                    fileData: as.fileData || "",
                    due: as.due || "",
                    status: as.status || "Pending",
                    submittedDate: as.submittedDate || "",
                    facultyUsername: as.facultyUsername || "",
                    submissions: Array.isArray(as.submissions) ? as.submissions : [],
                    academicYear: asgnYear
                  }
                },
                upsert: true
              }
            };
          });
        if (assignOps.length > 0) {
          await Assignment.bulkWrite(assignOps, bulkOpts);
        }
      }

      // Explicit year-scoped assignment deletions ONLY (unscoped bare assignmentId/title deletion prohibited)
      if (Array.isArray(deletedAssignmentsScoped) && deletedAssignmentsScoped.length > 0) {
        const validDelAsgn = deletedAssignmentsScoped.filter(
          item => item && typeof item.academicYear === "string" && item.academicYear.trim() && item.assignmentId
        );
        if (validDelAsgn.length > 0) {
          await Assignment.deleteMany({ $or: validDelAsgn }, writeOpts);
        }
      }

      // 5. Sync Study Notes into MongoDB 'notes' collection via year-scoped bulkWrite upsert
      if (Array.isArray(payload.notes) && payload.notes.length > 0) {
        const noteOps = payload.notes
          .filter(n => n && typeof n === "object")
          .map((n, idx) => {
            const noteId = getDeterministicNoteId(n, idx);
            const noteYear = n.academicYear ? String(n.academicYear).trim() : "";
            return {
              updateOne: {
                filter: noteYear ? { noteId, academicYear: noteYear } : { noteId },
                update: {
                  $set: {
                    id: n.id ? String(n.id).trim() : noteId,
                    noteId,
                    subject: n.subject || "",
                    title: stripHtmlTags(n.title) || "Untitled Note",
                    division: stripHtmlTags(n.division || "All Divisions"),
                    ...(n.semester ? { semester: stripHtmlTags(String(n.semester)).trim() } : {}),
                    fileName: stripHtmlTags(n.fileName || ""),
                    fileData: n.fileData || "",
                    uploadedBy: n.uploadedBy || "",
                    uploadedByName: stripHtmlTags(n.uploadedByName || "Faculty"),
                    date: n.date ? stripHtmlTags(String(n.date)).trim() : "",
                    academicYear: noteYear
                  }
                },
                upsert: true
              }
            };
          });
        if (noteOps.length > 0) {
          await Note.bulkWrite(noteOps, bulkOpts);
        }
      }

      // Explicit year-scoped study notes deletion ONLY (unscoped bare noteId deletion prohibited)
      if (Array.isArray(deletedNotesScoped) && deletedNotesScoped.length > 0) {
        const validDelNotes = deletedNotesScoped.filter(
          item => item && typeof item.academicYear === "string" && item.academicYear.trim() && item.$or
        );
        if (validDelNotes.length > 0) {
          await Note.deleteMany({ $or: validDelNotes }, writeOpts);
        }
      }
    } catch (syncErr) {
      console.warn("Collection sync helper warning:", syncErr.message);
      if (throwOnError) {
        throw syncErr;
      }
    }
  });
}

function makeSyncRejection(status, code, message) {
  return { earlyResponse: { status, body: { success: false, code, message } } };
}

/**
 * Validate EVERY entity and mutation in POST /api/academic/sync inside the active session (when present)
 * BEFORE staging attachments, modifying AcademicStore, running collection bulkWrites, or performing deletes.
 */
async function prepareAndValidateAcademicSync(req, payload, existingStore, session = null) {
  const hasPayloadYear = Boolean(payload && Object.prototype.hasOwnProperty.call(payload, "academicYear"));
  let explicitPayloadYear = "";
  if (hasPayloadYear) {
    if (typeof payload.academicYear !== "string" || !payload.academicYear.trim()) {
      return makeSyncRejection(
        400,
        "ACADEMIC_YEAR_REQUIRED",
        "Academic sync rejected: 'academicYear' must be a valid non-empty string."
      );
    }
    explicitPayloadYear = stripHtmlTags(payload.academicYear).trim();
  }

  const touchedActiveYears = new Set();
  const validatedYearCache = new Map();

  async function requireOperationalYear(rawYear, actionLabel) {
    if (typeof rawYear !== "string" || !rawYear.trim()) {
      return {
        ok: false,
        rejection: makeSyncRejection(
          400,
          "ACADEMIC_YEAR_REQUIRED",
          `${actionLabel} rejected: Valid active academicYear is required.`
        )
      };
    }
    const clean = stripHtmlTags(rawYear).trim();
    if (validatedYearCache.has(clean)) {
      return validatedYearCache.get(clean);
    }
    // Always bind read to active transaction session so Snapshot Isolation sees consistent year state
    const resCheck = await validateAcademicYearOperationalForWrite(clean, { session, actionLabel });
    if (!resCheck.valid) {
      return {
        ok: false,
        rejection: makeSyncRejection(resCheck.status, resCheck.code, resCheck.message)
      };
    }
    touchedActiveYears.add(resCheck.academicYear);
    const cached = { ok: true, academicYear: resCheck.academicYear };
    validatedYearCache.set(clean, cached);
    validatedYearCache.set(resCheck.academicYear, cached);
    return cached;
  }

  if (hasPayloadYear) {
    const topCheck = await requireOperationalYear(explicitPayloadYear, "Academic sync");
    if (!topCheck.ok) return topCheck.rejection;
    explicitPayloadYear = topCheck.academicYear;
  }

  const defaultAcademicYear = explicitPayloadYear || (await resolveActiveYearCodeWithSession(session));
  const update = {};
  const pendingAttachmentWrites = [];

  // 0. Timetable items (if sent inside sync payload, validate operational year & reject legacy bypass)
  if (Array.isArray(payload.timetable) && payload.timetable.length > 0) {
    for (const tItem of payload.timetable) {
      if (!tItem || typeof tItem !== "object") {
        return makeSyncRejection(400, "INVALID_TIMETABLE_ENTRY", "Invalid timetable entry inside academic sync.");
      }
      const rawTYear = Object.prototype.hasOwnProperty.call(tItem, "academicYear")
        ? tItem.academicYear
        : defaultAcademicYear;
      const tYearCheck = await requireOperationalYear(rawTYear, "Academic timetable sync");
      if (!tYearCheck.ok) return tYearCheck.rejection;
      if (req.user.role === "faculty") {
        if (!isFacultyAuthorizedForTimetable(req.user, tItem.semester, tItem.division, tYearCheck.academicYear) ||
            !canFacultySetSubject(req.user, tItem.subject || tItem.subjectText, tItem.semester, tItem.division, tYearCheck.academicYear)) {
          return makeSyncRejection(403, "FACULTY_UNAUTHORIZED", "Access forbidden: Not authorized to sync timetable entry.");
        }
      }
    }
  }

  // 0.5 Subject CIE Marks Configuration (validate BEFORE marks so authoritative max marks apply in same sync)
  const mergedSubjectMarksConfig = { ...(existingStore?.subjectMarksConfig || {}) };
  if (Object.prototype.hasOwnProperty.call(payload, "subjectMarksConfig") && payload.subjectMarksConfig !== undefined) {
    if (!payload.subjectMarksConfig || typeof payload.subjectMarksConfig !== "object" || Array.isArray(payload.subjectMarksConfig) || hasMongoOperators(payload.subjectMarksConfig)) {
      return makeSyncRejection(400, "INVALID_MARKS_CONFIG", "Invalid subjectMarksConfig payload: Expected a plain object.");
    }

    const configEntries = Object.entries(payload.subjectMarksConfig);
    let facultyConfigScope = null;
    if (req.user.role === "faculty" && configEntries.length > 0) {
      facultyConfigScope = getFacultyAuthorizedScope(req.user, defaultAcademicYear);
      if (!facultyConfigScope.isAuthorized) {
        return makeSyncRejection(403, facultyConfigScope.code || "FACULTY_UNAUTHORIZED", facultyConfigScope.reason || "Faculty is not authorized for the target academic year.");
      }
    }

    for (const [cfgSubId, rawCfg] of configEntries) {
      const cleanCfgSub = stripHtmlTags(String(cfgSubId || "")).trim();
      if (!cleanCfgSub || !rawCfg || typeof rawCfg !== "object" || Array.isArray(rawCfg) || hasMongoOperators(rawCfg)) {
        return makeSyncRejection(400, "INVALID_MARKS_CONFIG", `Invalid marks configuration entry for subject '${cfgSubId}'.`);
      }

      if (req.user.role === "faculty") {
        const isAllowedCfgSub = facultyConfigScope.subjects.some(assigned => isSameSubject(assigned, cleanCfgSub));
        if (!isAllowedCfgSub) {
          return makeSyncRejection(
            403,
            "FACULTY_UNAUTHORIZED",
            `Forbidden: Faculty cannot modify marks configuration for unassigned subject '${cleanCfgSub}'.`
          );
        }
      }

      const prevCfg = mergedSubjectMarksConfig[cfgSubId] || {};
      const m1 = Object.prototype.hasOwnProperty.call(rawCfg, "maxInternal1") ? rawCfg.maxInternal1 : (prevCfg.maxInternal1 ?? 20);
      const m2 = Object.prototype.hasOwnProperty.call(rawCfg, "maxInternal2") ? rawCfg.maxInternal2 : (prevCfg.maxInternal2 ?? 20);
      if (typeof m1 !== "number" || !Number.isInteger(m1) || (m1 !== 20 && m1 !== 40)) {
        return makeSyncRejection(400, "INVALID_MARKS_CONFIG", `Invalid maxInternal1 for '${cleanCfgSub}': Permitted values are 20 or 40.`);
      }
      if (typeof m2 !== "number" || !Number.isInteger(m2) || (m2 !== 20 && m2 !== 40)) {
        return makeSyncRejection(400, "INVALID_MARKS_CONFIG", `Invalid maxInternal2 for '${cleanCfgSub}': Permitted values are 20 or 40.`);
      }

      if (Object.prototype.hasOwnProperty.call(rawCfg, "maxAssignment") && rawCfg.maxAssignment !== undefined && rawCfg.maxAssignment !== null) {
        if (typeof rawCfg.maxAssignment !== "number" || !Number.isInteger(rawCfg.maxAssignment) || rawCfg.maxAssignment !== 10) {
          return makeSyncRejection(400, "INVALID_MARKS_CONFIG", `Invalid maxAssignment for '${cleanCfgSub}': Assignment maximum is fixed at 10.`);
        }
      }
      if (Object.prototype.hasOwnProperty.call(rawCfg, "maxFinal") && rawCfg.maxFinal !== undefined && rawCfg.maxFinal !== null) {
        return makeSyncRejection(400, "INVALID_MARKS_CONFIG", `Cannot set maxFinal for '${cleanCfgSub}': No authoritative final-marks policy is defined.`);
      }

      mergedSubjectMarksConfig[cfgSubId] = {
        maxInternal1: m1,
        maxInternal2: m2,
        maxAssignment: 10
      };
    }
    update.subjectMarksConfig = mergedSubjectMarksConfig;
  }

  function resolveAuthoritativeSubjectMarksConfig(subId) {
    let matchedCfg = mergedSubjectMarksConfig[subId];
    if (!matchedCfg) {
      const matchedKey = Object.keys(mergedSubjectMarksConfig).find(k => isSameSubject(k, subId));
      if (matchedKey) matchedCfg = mergedSubjectMarksConfig[matchedKey];
    }
    return {
      maxInternal1: Number(matchedCfg?.maxInternal1) === 40 ? 40 : 20,
      maxInternal2: Number(matchedCfg?.maxInternal2) === 40 ? 40 : 20,
      maxAssignment: 10
    };
  }

  // 1. Per-student & CIE Marks validation (all subjects/years fail-closed for BOTH faculty & admin)
  let stagedStudents = null;
  if (payload.students && typeof payload.students === "object") {
    const mergedStudents = { ...(existingStore?.students || {}) };
    const payloadStudentKeys = Object.keys(payload.students);
    const dbStudentDocs = payloadStudentKeys.length > 0
      ? await User.find({ role: "student", username: { $in: payloadStudentKeys } }).setOptions(session ? { session } : {}).lean()
      : [];
    const dbStudentMap = new Map(dbStudentDocs.map(u => [u.username, u]));

    for (const [studentKey, studentData] of Object.entries(payload.students)) {
      if (!studentData || typeof studentData !== "object") {
        return makeSyncRejection(400, "INVALID_STUDENT_RECORD", `Invalid student entry '${studentKey}' in sync payload.`);
      }
      if (hasMongoOperators(studentData)) {
        return makeSyncRejection(400, "INVALID_PAYLOAD", "MongoDB operators are not permitted in student records.");
      }
      const existingStudent = mergedStudents[studentKey] || { marks: {}, attendance: {} };
      const dbStudent = dbStudentMap.get(studentKey) || null;
      const updatedStudent = {
        ...existingStudent,
        marks: existingStudent.marks && typeof existingStudent.marks === "object" ? { ...existingStudent.marks } : {},
        attendance: existingStudent.attendance && typeof existingStudent.attendance === "object" ? { ...existingStudent.attendance } : {}
      };

      if (Object.prototype.hasOwnProperty.call(studentData, "academicYear")) {
        if (typeof studentData.academicYear !== "string" || !studentData.academicYear.trim()) {
          return makeSyncRejection(400, "ACADEMIC_YEAR_REQUIRED", `Student '${studentKey}' has empty or invalid academicYear.`);
        }
      }
      const studentYear = studentData.academicYear
        ? stripHtmlTags(String(studentData.academicYear)).trim()
        : defaultAcademicYear;

      let facStuScope = null;
      if (req.user.role === "admin") {
        for (const [prop, val] of Object.entries(studentData)) {
          if (prop !== "marks") {
            updatedStudent[prop] = prop === "attendance" && val && typeof val === "object" ? { ...val } : val;
          }
        }
      } else {
        if (!dbStudent) {
          return makeSyncRejection(404, "STUDENT_NOT_FOUND", `Student '${studentKey}' was not found.`);
        }
        facStuScope = placementService.resolveAuthoritativeStudentScope(dbStudent);
        if (!facStuScope.isVerifiedOfficial || !facStuScope.division || !facStuScope.semester) {
          return makeSyncRejection(403, "OFFICIAL_PLACEMENT_REQUIRED", `Student '${studentKey}' does not have verified official academic placement.`);
        }
        // Faculty must not spoof a student's division or semester to bypass isolation
        if (studentData.division) {
          if (String(studentData.division).trim().toLowerCase() !== String(facStuScope.division).trim().toLowerCase()) {
            return makeSyncRejection(403, "UNAUTHORIZED_DIVISION", `Division mismatch for student '${studentKey}': Cannot override authoritative student division.`);
          }
        }
        if (studentData.semester) {
          const normPayloadSem = String(studentData.semester).trim().toLowerCase().replace(/[\s_-]+/g, "");
          const normDbSem = String(facStuScope.semester).trim().toLowerCase().replace(/[\s_-]+/g, "");
          if (normPayloadSem && normDbSem && normPayloadSem !== normDbSem) {
            return makeSyncRejection(403, "UNAUTHORIZED_SEMESTER", `Semester mismatch for student '${studentKey}': Cannot override authoritative student semester.`);
          }
        }
        if (!updatedStudent.name && studentData.name) updatedStudent.name = stripHtmlTags(String(studentData.name));
        updatedStudent.division = facStuScope.division;
        updatedStudent.semester = facStuScope.semester;
      }

      if (studentData.marks && typeof studentData.marks === "object") {
        updatedStudent.marks = { ...(existingStudent.marks || {}) };
        const stagedMarks = {};
        for (const [subId, markVal] of Object.entries(studentData.marks)) {
          if (markVal === null || markVal === undefined) continue;
          if (typeof markVal !== "object" || Array.isArray(markVal) || hasMongoOperators(markVal)) {
            return makeSyncRejection(400, "INVALID_MARKS", `Malformed marks entry for '${subId}'.`);
          }

          if (Object.prototype.hasOwnProperty.call(markVal, "academicYear")) {
            if (typeof markVal.academicYear !== "string" || !markVal.academicYear.trim()) {
              return makeSyncRejection(400, "ACADEMIC_YEAR_REQUIRED", `Mark entry '${studentKey}/${subId}' has empty or invalid academicYear.`);
            }
          }
          const rawMarkYear = markVal.academicYear
            ? stripHtmlTags(String(markVal.academicYear)).trim()
            : studentYear;

          const markYearCheck = await requireOperationalYear(rawMarkYear, "Academic marks sync");
          if (!markYearCheck.ok) return markYearCheck.rejection;

          const authCfg = resolveAuthoritativeSubjectMarksConfig(subId);
          const prevMark = existingStudent.marks && existingStudent.marks[subId] && typeof existingStudent.marks[subId] === "object"
            ? existingStudent.marks[subId]
            : null;

          const cieFields = ["internal1", "internal2", "assignment"];
          for (const nf of cieFields) {
            if (markVal[nf] !== undefined && markVal[nf] !== null) {
              if (typeof markVal[nf] !== "number" || !Number.isFinite(markVal[nf]) || markVal[nf] < 0) {
                return makeSyncRejection(400, "INVALID_MARKS", `Invalid negative, non-numeric, or malformed score for '${subId}' (${nf}).`);
              }
            }
          }
          if (typeof markVal.internal1 === "number" && markVal.internal1 > authCfg.maxInternal1) {
            return makeSyncRejection(400, "INVALID_MARKS", `Marks for '${subId}' internal1 (${markVal.internal1}) exceed authoritative maximum (${authCfg.maxInternal1}).`);
          }
          if (typeof markVal.internal2 === "number" && markVal.internal2 > authCfg.maxInternal2) {
            return makeSyncRejection(400, "INVALID_MARKS", `Marks for '${subId}' internal2 (${markVal.internal2}) exceed authoritative maximum (${authCfg.maxInternal2}).`);
          }
          if (typeof markVal.assignment === "number" && markVal.assignment > authCfg.maxAssignment) {
            return makeSyncRejection(400, "INVALID_MARKS", `Marks for '${subId}' assignment (${markVal.assignment}) exceed authoritative maximum (${authCfg.maxAssignment}).`);
          }

          // Final marks policy guard: do not invent an arbitrary cap; reject newly submitted or modified final marks
          if (markVal.final !== undefined && markVal.final !== null) {
            if (typeof markVal.final !== "number" || !Number.isFinite(markVal.final) || markVal.final < 0) {
              return makeSyncRejection(400, "INVALID_MARKS", `Invalid negative, non-numeric, or malformed score for '${subId}' (final).`);
            }
            const prevFinal = prevMark && typeof prevMark.final === "number" ? prevMark.final : null;
            if (prevFinal === null || markVal.final !== prevFinal) {
              return makeSyncRejection(
                400,
                "FINAL_MARKS_POLICY_UNDEFINED",
                `Marks rejected for '${subId}': CampusSphere enforces CIE components only; no authoritative final examination maximum policy is defined.`
              );
            }
          }

          const hasAnyNumericComponent =
            typeof markVal.internal1 === "number" ||
            typeof markVal.internal2 === "number" ||
            typeof markVal.assignment === "number" ||
            typeof markVal.final === "number";

          if (markVal.total !== undefined && markVal.total !== null) {
            if (typeof markVal.total !== "number" || !Number.isFinite(markVal.total) || markVal.total < 0) {
              return makeSyncRejection(400, "INVALID_MARKS", `Invalid total score for '${subId}'.`);
            }
            const cieLimit = authCfg.maxInternal1 + authCfg.maxInternal2 + authCfg.maxAssignment;
            if ((markVal.final === undefined || markVal.final === null) && markVal.total > cieLimit) {
              return makeSyncRejection(400, "INVALID_MARKS", `Total CIE score (${markVal.total}) for '${subId}' exceeds authoritative limit (${cieLimit}).`);
            }
          }

          if (req.user.role === "faculty") {
            const trustedDiv = facStuScope.division;
            const trustedSem = facStuScope.semester;
            const subAuth = validateFacultyAttendanceAuthorization(
              req.user,
              subId,
              trustedDiv,
              trustedSem,
              markYearCheck.academicYear
            );
            if (!subAuth.authorized) {
              return makeSyncRejection(
                403,
                subAuth.code || "FACULTY_UNAUTHORIZED",
                `Unauthorized: Faculty cannot modify marks for subject '${subId}'. ${subAuth.reason}`
              );
            }
          }

          const sanitizedMark = {
            ...markVal,
            internal1: typeof markVal.internal1 === "number" ? markVal.internal1 : null,
            internal2: typeof markVal.internal2 === "number" ? markVal.internal2 : null,
            assignment: typeof markVal.assignment === "number" ? markVal.assignment : null,
            final: typeof markVal.final === "number" ? markVal.final : null,
            maxInternal1: authCfg.maxInternal1,
            maxInternal2: authCfg.maxInternal2,
            maxAssignment: authCfg.maxAssignment,
            academicYear: markYearCheck.academicYear
          };
          if (!hasAnyNumericComponent) {
            sanitizedMark.total = null;
          }
          // ADI-01: Preserve prior-year mark in authoritative Mark collection before updating AcademicStore.students[u].marks[subId]
          const prevMarkYear = prevMark && prevMark.academicYear ? String(prevMark.academicYear).trim() : "";
          const isCrossYearOverwrite = Boolean(prevMark && prevMarkYear && !areAcademicYearsEqual(prevMarkYear, markYearCheck.academicYear));
          if (isCrossYearOverwrite) {
            const normPrevYear = normalizeAcademicYear(prevMarkYear) || prevMarkYear;
            const prevMarkId = `${normPrevYear}_${studentKey}_${subId}`;
            const prevHasNum = typeof prevMark.internal1 === "number" || typeof prevMark.internal2 === "number" || typeof prevMark.assignment === "number" || typeof prevMark.final === "number";
            const prevTotal = prevHasNum ? (typeof prevMark.total === "number" ? prevMark.total : ((typeof prevMark.internal1 === "number" ? prevMark.internal1 : 0) + (typeof prevMark.internal2 === "number" ? prevMark.internal2 : 0) + (typeof prevMark.assignment === "number" ? prevMark.assignment : 0))) : null;
            await Mark.updateOne(
              { academicYear: normPrevYear, studentUsername: studentKey, subject: subId },
              {
                $setOnInsert: {
                  markId: prevMarkId,
                  studentUsername: studentKey,
                  studentName: updatedStudent.name || studentKey,
                  subject: subId,
                  internal1: typeof prevMark.internal1 === "number" ? prevMark.internal1 : null,
                  internal2: typeof prevMark.internal2 === "number" ? prevMark.internal2 : null,
                  assignment: typeof prevMark.assignment === "number" ? prevMark.assignment : null,
                  final: typeof prevMark.final === "number" ? prevMark.final : null,
                  maxInternal1: typeof prevMark.maxInternal1 === "number" ? prevMark.maxInternal1 : 20,
                  maxInternal2: typeof prevMark.maxInternal2 === "number" ? prevMark.maxInternal2 : 20,
                  maxAssignment: typeof prevMark.maxAssignment === "number" ? prevMark.maxAssignment : 10,
                  total: prevTotal,
                  grade: prevMark.grade || "",
                  marksObtained: prevTotal,
                  academicYear: normPrevYear
                }
              },
              { upsert: true, ...(session ? { session } : {}) }
            );
          }
          // Preserve newer year in AcademicStore.students map if markVal targets an older year
          const prevYearDocForOrder = isCrossYearOverwrite
            ? (await academicYearService.getAcademicYearByIdOrCode(prevMarkYear, session))
            : null;
          const newYearDocForOrder = isCrossYearOverwrite
            ? (await academicYearService.getAcademicYearByIdOrCode(markYearCheck.academicYear, session))
            : null;
          const keepPrevInStore = Boolean(
            prevYearDocForOrder && newYearDocForOrder &&
            new Date(newYearDocForOrder.startDate).getTime() < new Date(prevYearDocForOrder.startDate).getTime()
          );
          if (!keepPrevInStore) {
            updatedStudent.marks[subId] = sanitizedMark;
          }
          stagedMarks[subId] = sanitizedMark;
        }
        if (Object.keys(stagedMarks).length > 0) {
          if (!stagedStudents) stagedStudents = {};
          stagedStudents[studentKey] = {
            ...updatedStudent,
            marks: stagedMarks
          };
        }
      }
      mergedStudents[studentKey] = updatedStudent;
    }
    update.students = mergedStudents;
  }

  // 2. Notices feature retired: ignore incoming notices/deletedNotices payloads so historical records remain preserved untouched.

  // 3. Daily Attendance & Deletions: fail-closed year validation, cross-collection deletion lookup, & ID reuse guard
  let stagedDailyAttendance = null;
  let deletedAttendanceScoped = null;
  if (Array.isArray(payload.dailyAttendance) || Array.isArray(payload.deletedDailyAttendance) || Array.isArray(payload.deletedAttendance)) {
    const rawDelDaily = [
      ...(Array.isArray(payload.deletedDailyAttendance) ? payload.deletedDailyAttendance : []),
      ...(Array.isArray(payload.deletedAttendance) ? payload.deletedAttendance : [])
    ];
    const cleanDelIds = [];
    for (const dId of rawDelDaily) {
      if (typeof dId !== "string" || !dId.trim()) {
        return makeSyncRejection(400, "INVALID_ATTENDANCE_ID", "Deletion list contains an empty or invalid attendance ID.");
      }
      cleanDelIds.push(stripHtmlTags(dId).trim());
    }

    const referencedIds = new Set(cleanDelIds);
    const incomingAtt = Array.isArray(payload.dailyAttendance) ? payload.dailyAttendance : [];
    incomingAtt.forEach((a, idx) => {
      if (a && typeof a === "object") {
        const cid = a.attendanceId || a.id ? String(a.attendanceId || a.id).trim() : getDeterministicAttendanceId(a, idx);
        if (cid) referencedIds.add(cid);
      }
    });

    const refIdArray = Array.from(referencedIds);
    const dbAttMatches = refIdArray.length > 0
      ? await Attendance.find({
          $or: [{ attendanceId: { $in: refIdArray } }, { id: { $in: refIdArray } }]
        }).setOptions(session ? { session } : {}).lean()
      : [];

    const storeByBareId = new Map();
    const attMap = new Map();
    (existingStore?.dailyAttendance || []).forEach((entry, idx) => {
      if (!entry || typeof entry !== "object") return;
      const entryYear = entry.academicYear && typeof entry.academicYear === "string" ? entry.academicYear.trim() : "";
      const rawId = entry.id || entry.attendanceId ? String(entry.id || entry.attendanceId).trim() : "";
      const mapKey = `${entryYear || "__unversioned__"}::${rawId || `__anon_${idx}`}`;
      attMap.set(mapKey, entry);
      if (rawId) {
        if (!storeByBareId.has(rawId)) storeByBareId.set(rawId, []);
        storeByBareId.get(rawId).push(entry);
      }
    });

    const dbByBareId = new Map();
    for (const doc of dbAttMatches) {
      for (const k of [doc.attendanceId, doc.id]) {
        if (!k) continue;
        const cleanK = String(k).trim();
        if (!dbByBareId.has(cleanK)) dbByBareId.set(cleanK, []);
        if (!dbByBareId.get(cleanK).includes(doc)) dbByBareId.get(cleanK).push(doc);
      }
    }

    stagedDailyAttendance = [];
    for (let idx = 0; idx < incomingAtt.length; idx++) {
      const raw = incomingAtt[idx];
      if (!raw || typeof raw !== "object") {
        return makeSyncRejection(400, "INVALID_ATTENDANCE_ENTRY", "Invalid attendance entry: Expected an object.");
      }
      if (hasMongoOperators(raw)) {
        return makeSyncRejection(400, "INVALID_PAYLOAD", "MongoDB operators are not permitted in attendance payloads.");
      }
      if (!raw.subject || typeof raw.subject !== "string" || !raw.subject.trim()) {
        return makeSyncRejection(400, "INVALID_ATTENDANCE_ENTRY", "Attendance entry requires a valid subject.");
      }

      const entryCopy = { ...raw };
      if (entryCopy.date || entryCopy.isoDate) {
        const dateCheck = validateAttendanceDate(entryCopy.date, entryCopy.isoDate);
        if (!dateCheck.valid) {
          return makeSyncRejection(400, "INVALID_ATTENDANCE_DATE", dateCheck.error);
        }
        entryCopy.isoDate = dateCheck.isoDate;
        entryCopy.date = dateCheck.date;
      }
      if (entryCopy.records && typeof entryCopy.records === "object") {
        const recCheck = validateAttendanceRecords(entryCopy.records);
        if (!recCheck.valid) {
          return makeSyncRejection(400, "INVALID_ATTENDANCE_RECORDS", recCheck.error);
        }
        entryCopy.records = recCheck.records;
      }
      if (entryCopy.status !== undefined && entryCopy.status !== "") {
        const stNorm = normalizeAttendanceStatus(entryCopy.status);
        if (!stNorm) {
          return makeSyncRejection(400, "INVALID_ATTENDANCE_STATUS", `Invalid attendance status '${entryCopy.status}'. Allowed values: P, A, Present, Absent.`);
        }
        entryCopy.status = stNorm === "P" ? "Present" : "Absent";
      }

      if (Object.prototype.hasOwnProperty.call(entryCopy, "academicYear")) {
        if (typeof entryCopy.academicYear !== "string" || !entryCopy.academicYear.trim()) {
          return makeSyncRejection(400, "ACADEMIC_YEAR_REQUIRED", "Attendance entry contains empty or invalid academicYear.");
        }
      }
      const rawAttYear = entryCopy.academicYear
        ? stripHtmlTags(String(entryCopy.academicYear)).trim()
        : defaultAcademicYear;

      const attYearCheck = await requireOperationalYear(rawAttYear, "Academic attendance sync");
      if (!attYearCheck.ok) return attYearCheck.rejection;
      entryCopy.academicYear = attYearCheck.academicYear;

      const rawId = entryCopy.attendanceId || entryCopy.id
        ? stripHtmlTags(String(entryCopy.attendanceId || entryCopy.id)).trim()
        : "";
      const resolvedId = rawId || getDeterministicAttendanceId(entryCopy, idx);
      entryCopy.id = entryCopy.id ? stripHtmlTags(String(entryCopy.id)).trim() : resolvedId;
      entryCopy.attendanceId = entryCopy.attendanceId ? stripHtmlTags(String(entryCopy.attendanceId)).trim() : resolvedId;

      // Prevent historical ID reuse or cross-year ID reassignment across Store AND Attendance collection
      const existingMatches = [
        ...(storeByBareId.get(resolvedId) || []),
        ...(dbByBareId.get(resolvedId) || [])
      ];
      for (const ex of existingMatches) {
        const exYear = ex.academicYear && typeof ex.academicYear === "string" ? ex.academicYear.trim() : "";
        if (!exYear) {
          return makeSyncRejection(
            409,
            "IMMUTABLE_RECORD",
            `Academic sync rejected: Attendance ID '${resolvedId}' references an unversioned historical record.`
          );
        }
        if (exYear !== entryCopy.academicYear) {
          return makeSyncRejection(
            409,
            "IMMUTABLE_RECORD",
            `Academic sync rejected: Attendance ID '${resolvedId}' belongs to academic year '${exYear}' and cannot be reassigned to '${entryCopy.academicYear}'.`
          );
        }
      }

      if (req.user.role === "faculty") {
        for (const ex of existingMatches) {
          const exAuth = validateFacultyAttendanceAuthorization(req.user, ex.subject, ex.division, ex.semester, entryCopy.academicYear);
          if (!exAuth.authorized) {
            return makeSyncRejection(403, exAuth.code || "FACULTY_UNAUTHORIZED", exAuth.reason);
          }
        }
        const authCheck = validateFacultyAttendanceAuthorization(req.user, entryCopy.subject, entryCopy.division, entryCopy.semester, entryCopy.academicYear);
        if (!authCheck.authorized) {
          return makeSyncRejection(403, authCheck.code || "FACULTY_UNAUTHORIZED", authCheck.reason);
        }
      }

      attMap.set(`${entryCopy.academicYear}::${resolvedId}`, entryCopy);
      stagedDailyAttendance.push(entryCopy);
    }

    // Resolve and authorize every attendance deletion target across Store AND Attendance collection
    for (const delId of cleanDelIds) {
      const storeMatches = storeByBareId.get(delId) || [];
      const dbMatches = dbByBareId.get(delId) || [];
      const allDelMatches = [...storeMatches, ...dbMatches];

      if (allDelMatches.length > 0) {
        const hasUnversioned = allDelMatches.some(d => !d.academicYear || typeof d.academicYear !== "string" || !d.academicYear.trim());
        if (hasUnversioned) {
          return makeSyncRejection(
            409,
            "IMMUTABLE_RECORD",
            `Academic sync deletion rejected: Attendance ID '${delId}' refers to an unversioned historical record.`
          );
        }
        const delYears = new Set(allDelMatches.map(d => String(d.academicYear).trim()));
        if (delYears.size > 1) {
          return makeSyncRejection(
            409,
            "AMBIGUOUS_ATTENDANCE_RECORD",
            `Academic sync deletion rejected: Attendance ID '${delId}' spans multiple academic years.`
          );
        }
        const delYear = Array.from(delYears)[0];
        if (explicitPayloadYear && explicitPayloadYear !== delYear) {
          return makeSyncRejection(
            409,
            "IMMUTABLE_RECORD",
            `Academic sync deletion rejected: Attendance ID '${delId}' belongs to '${delYear}', not '${explicitPayloadYear}'.`
          );
        }

        const delYearCheck = await requireOperationalYear(delYear, "Academic attendance sync deletion");
        if (!delYearCheck.ok) return delYearCheck.rejection;

        if (req.user.role === "faculty") {
          for (const m of allDelMatches) {
            const authCheck = validateFacultyAttendanceAuthorization(req.user, m.subject, m.division, m.semester, delYearCheck.academicYear);
            if (!authCheck.authorized) {
              return makeSyncRejection(403, authCheck.code || "FACULTY_UNAUTHORIZED", authCheck.reason);
            }
          }
        }

        if (!deletedAttendanceScoped) deletedAttendanceScoped = [];
        deletedAttendanceScoped.push({ id: delId, academicYear: delYearCheck.academicYear });
        attMap.delete(`${delYearCheck.academicYear}::${delId}`);
      } else {
        // Even if the target ID does not exist in Store or Attendance, fail closed when no active year context exists
        const fallbackYearCheck = await requireOperationalYear(defaultAcademicYear, "Academic attendance sync deletion");
        if (!fallbackYearCheck.ok) return fallbackYearCheck.rejection;
      }
    }

    update.dailyAttendance = Array.from(attMap.values());
  }

  // 4. Assignments & Assignment Deletions: fail-closed year/auth/ID-reuse & tombstone hygiene
  let stagedAssignments = null;
  let deletedAssignmentsScoped = null;
  if (Array.isArray(payload.assignments) || Array.isArray(payload.deletedAssignments)) {
    const incomingAssignments = Array.isArray(payload.assignments) ? payload.assignments : [];
    const rawDelAsgnKeys = Array.isArray(payload.deletedAssignments) ? payload.deletedAssignments : [];
    const delAsgnKeys = [];
    for (const rawKey of rawDelAsgnKeys) {
      if (typeof rawKey !== "string" || !rawKey.trim()) {
        return makeSyncRejection(400, "INVALID_ASSIGNMENT_ID", "Assignment deletion list contains an empty or invalid key.");
      }
      delAsgnKeys.push(stripHtmlTags(rawKey).trim());
    }

    const asgnIds = incomingAssignments
      .filter(a => a && typeof a === "object" && (a.assignmentId || a.id))
      .map((a, idx) => getDeterministicAssignmentId(a, idx));

    const delConditions = [];
    for (const k of delAsgnKeys) {
      if (k.includes("___")) {
        const [stu, titleOrId] = k.split("___");
        delConditions.push({ assignmentId: `${titleOrId}_${stu}` });
        delConditions.push({ student: new RegExp(`^${escapeRegex(stu)}$`, "i"), title: new RegExp(`^${escapeRegex(titleOrId)}$`, "i") });
      } else {
        delConditions.push({ assignmentId: k });
        delConditions.push({ id: k });
      }
    }

    const dbAsgnQuery = [];
    if (asgnIds.length > 0) dbAsgnQuery.push({ assignmentId: { $in: asgnIds } });
    if (delConditions.length > 0) dbAsgnQuery.push(...delConditions);
    const dbAssignments = dbAsgnQuery.length > 0
      ? await Assignment.find({ $or: dbAsgnQuery }).setOptions(session ? { session } : {}).lean()
      : [];

    const dbAsgnById = new Map();
    for (const doc of dbAssignments) {
      for (const dk of [doc.assignmentId, doc.id]) {
        if (dk && !dbAsgnById.has(String(dk))) dbAsgnById.set(String(dk), doc);
      }
    }

    const asgnMap = new Map();
    const storeAsgnByComposite = new Map();
    (existingStore?.assignments || []).forEach((a, idx) => {
      if (!a || typeof a !== "object") return;
      const aYear = a.academicYear && typeof a.academicYear === "string" ? a.academicYear.trim() : "";
      const keyBase = a.id || a.assignmentId || `__anon_${idx}`;
      asgnMap.set(`${aYear || "__unversioned__"}::${keyBase}_${a.student || ""}`, a);
      if (a.id) storeAsgnByComposite.set(`${a.id}_${a.student || ""}`, a);
      if (a.assignmentId) storeAsgnByComposite.set(String(a.assignmentId), a);
    });

    stagedAssignments = [];
    for (let idx = 0; idx < incomingAssignments.length; idx++) {
      const raw = incomingAssignments[idx];
      if (!raw || typeof raw !== "object") continue;
      if (hasMongoOperators(raw)) {
        return makeSyncRejection(400, "INVALID_PAYLOAD", "MongoDB operators are not permitted in assignments.");
      }
      if (Object.prototype.hasOwnProperty.call(raw, "academicYear")) {
        if (typeof raw.academicYear !== "string" || !raw.academicYear.trim()) {
          return makeSyncRejection(400, "ACADEMIC_YEAR_REQUIRED", "Assignment entry contains empty or invalid academicYear.");
        }
      }
      const rawAsgnYear = raw.academicYear
        ? stripHtmlTags(String(raw.academicYear)).trim()
        : defaultAcademicYear;
      const asgnYearCheck = await requireOperationalYear(rawAsgnYear, "Academic assignment sync");
      if (!asgnYearCheck.ok) return asgnYearCheck.rejection;

      const resolvedAsgnId = getDeterministicAssignmentId(raw, idx);
      const compositeKey = `${raw.id || ""}_${raw.student || ""}`;
      const existingMatches = [
        storeAsgnByComposite.get(compositeKey),
        raw.assignmentId ? storeAsgnByComposite.get(String(raw.assignmentId)) : null,
        dbAsgnById.get(resolvedAsgnId)
      ].filter(Boolean);

      for (const ex of existingMatches) {
        const exYear = ex.academicYear && typeof ex.academicYear === "string" ? ex.academicYear.trim() : "";
        if (!exYear || exYear !== asgnYearCheck.academicYear) {
          return makeSyncRejection(
            409,
            "IMMUTABLE_RECORD",
            `Academic sync rejected: Assignment '${resolvedAsgnId}' cannot overwrite record from ${exYear || "unversioned historical storage"}.`
          );
        }
      }

      if (req.user.role === "faculty") {
        const hasVersionedAllocs = Array.isArray(req.user.facultyAllocations) && req.user.facultyAllocations.length > 0;
        const targetDivRaw = raw.targetDivision !== undefined && raw.targetDivision !== null ? String(raw.targetDivision).trim() : "";
        const bodyDivRaw = raw.division !== undefined && raw.division !== null ? String(raw.division).trim() : "";

        // Reject conflicting division & targetDivision fields
        if (targetDivRaw && bodyDivRaw) {
          const normTarget = targetDivRaw.toLowerCase().replace(/^(?:division|div)\.?\s*/i, "").trim();
          const normBody = bodyDivRaw.toLowerCase().replace(/^(?:division|div)\.?\s*/i, "").trim();
          if (normTarget !== normBody) {
            return makeSyncRejection(403, "UNAUTHORIZED_DIVISION", "Conflicting division and targetDivision values in assignment payload.");
          }
        }

        let resolvedAsgnDiv = targetDivRaw || bodyDivRaw;
        let resolvedAsgnSem = raw.semester ? String(raw.semester).trim() : "";

        // Validate specific student target against authoritative official placement (never mutable division/semester)
        if (raw.student && String(raw.student).trim().toLowerCase() !== "all") {
          const targetStuUser = await User.findOne({ role: "student", username: String(raw.student).trim() })
            .setOptions(session ? { session } : {})
            .lean();
          if (!targetStuUser) {
            return makeSyncRejection(404, "STUDENT_NOT_FOUND", `Assignment target student '${raw.student}' was not found.`);
          }
          const targetScope = placementService.resolveAuthoritativeStudentScope(targetStuUser);
          if (!targetScope.isVerifiedOfficial || !targetScope.division || !targetScope.semester) {
            return makeSyncRejection(403, "OFFICIAL_PLACEMENT_REQUIRED", `Assignment target student '${raw.student}' does not have verified official placement.`);
          }
          if (resolvedAsgnDiv && !isUniversalDivisionValue(resolvedAsgnDiv) && !doesDivisionRuleAllow(resolvedAsgnDiv, targetScope.division)) {
            return makeSyncRejection(403, "UNAUTHORIZED_DIVISION", `Assignment target student '${raw.student}' belongs to official division '${targetScope.division}', not '${resolvedAsgnDiv}'.`);
          }
          if (resolvedAsgnSem && resolvedAsgnSem.toLowerCase().replace(/[\s_-]+/g, "") !== targetScope.semester.toLowerCase().replace(/[\s_-]+/g, "")) {
            return makeSyncRejection(403, "UNAUTHORIZED_SEMESTER", `Assignment target student '${raw.student}' belongs to official semester '${targetScope.semester}', not '${resolvedAsgnSem}'.`);
          }
          resolvedAsgnDiv = targetScope.division;
          resolvedAsgnSem = targetScope.semester;
        }

        if (!resolvedAsgnSem && !hasVersionedAllocs) {
          resolvedAsgnSem = getSubjectSemester(raw.subject) || "";
        }

        const authCheck = validateFacultyAttendanceAuthorization(req.user, raw.subject, resolvedAsgnDiv, resolvedAsgnSem, asgnYearCheck.academicYear);
        if (!authCheck.authorized) {
          return makeSyncRejection(
            403,
            authCheck.code || "FACULTY_UNAUTHORIZED",
            `Unauthorized: Faculty cannot create/modify assignments for unassigned scope '${raw.subject}'. ${authCheck.reason}`
          );
        }
        // Fail closed on missing authorship fields for faculty overwrites
        for (const existingAsgn of existingMatches) {
          const owner = String(existingAsgn.facultyUsername || existingAsgn.authorUsername || existingAsgn.createdBy || "").trim().toLowerCase();
          if (!owner || owner !== req.user.username.toLowerCase()) {
            return makeSyncRejection(403, "FACULTY_UNAUTHORIZED", "Forbidden: Faculty cannot overwrite assignments created by other faculty or lacking authorship metadata.");
          }
        }
      }

      const cleanEntry = {
        ...raw,
        id: raw.id ? stripHtmlTags(String(raw.id)).trim() : resolvedAsgnId,
        assignmentId: raw.assignmentId ? stripHtmlTags(String(raw.assignmentId)).trim() : resolvedAsgnId,
        title: stripHtmlTags(raw.title),
        description: stripHtmlTags(raw.description),
        semester: raw.semester ? stripHtmlTags(String(raw.semester)).trim() : (getSubjectSemester(raw.subject) || ""),
        fileName: stripHtmlTags(raw.fileName),
        academicYear: asgnYearCheck.academicYear
      };
      const asgnAttCheck = validateIncomingAttachmentField(cleanEntry.fileData, cleanEntry.fileName);
      if (!asgnAttCheck.valid) {
        return makeSyncRejection(asgnAttCheck.status, asgnAttCheck.code, asgnAttCheck.message);
      }
      if (asgnAttCheck.prepared) {
        pendingAttachmentWrites.push(asgnAttCheck.prepared);
        cleanEntry.fileData = asgnAttCheck.fileData;
        cleanEntry.attachmentPath = asgnAttCheck.prepared.filename;
      } else {
        cleanEntry.fileData = asgnAttCheck.fileData;
      }
      cleanEntry.fileName = asgnAttCheck.fileName;
      stagedAssignments.push(cleanEntry);
      asgnMap.set(`${asgnYearCheck.academicYear}::${cleanEntry.id}_${cleanEntry.student || ""}`, cleanEntry);
    }

    if (delAsgnKeys.length > 0) {
      deletedAssignmentsScoped = [];
      const confirmedDelAsgnKeys = [];
      const existingDelTombstones = new Set(existingStore?.deletedAssignments || []);

      for (const k of delAsgnKeys) {
        const matched = [];
        if (k.includes("___")) {
          const [stu, titleOrId] = k.split("___");
          const stuLower = stu.toLowerCase();
          const tLower = titleOrId.toLowerCase();
          (existingStore?.assignments || []).forEach(a => {
            if (a && String(a.student || "").toLowerCase() === stuLower &&
                (String(a.id || "").toLowerCase() === tLower || String(a.title || "").toLowerCase() === tLower)) {
              matched.push(a);
            }
          });
          dbAssignments.forEach(a => {
            if (a && (a.assignmentId === `${titleOrId}_${stu}` ||
                (String(a.student || "").toLowerCase() === stuLower && String(a.title || "").toLowerCase() === tLower))) {
              matched.push(a);
            }
          });
        } else {
          (existingStore?.assignments || []).forEach(a => {
            if (a && (a.id === k || a.assignmentId === k)) matched.push(a);
          });
          if (dbAsgnById.has(k)) matched.push(dbAsgnById.get(k));
        }

        if (matched.length > 0) {
          const hasUnversioned = matched.some(m => !m.academicYear || typeof m.academicYear !== "string" || !m.academicYear.trim());
          if (hasUnversioned) {
            return makeSyncRejection(409, "IMMUTABLE_RECORD", `Assignment deletion rejected: Unversioned historical assignment '${k}' is immutable.`);
          }
          const matchedYears = new Set(matched.map(m => String(m.academicYear).trim()));
          if (matchedYears.size > 1) {
            return makeSyncRejection(409, "AMBIGUOUS_ASSIGNMENT_RECORD", `Assignment deletion rejected: Target '${k}' spans multiple academic years.`);
          }
          const matchedYear = Array.from(matchedYears)[0];
          if (explicitPayloadYear && explicitPayloadYear !== matchedYear) {
            return makeSyncRejection(409, "IMMUTABLE_RECORD", `Assignment deletion rejected: Record '${k}' belongs to '${matchedYear}', not '${explicitPayloadYear}'.`);
          }

          const yCheck = await requireOperationalYear(matchedYear, "Academic assignment sync deletion");
          if (!yCheck.ok) return yCheck.rejection;

          for (const m of matched) {
            if (req.user.role === "faculty") {
              let effDiv = m.targetDivision || m.division || "";
              let effSem = m.semester || getSubjectSemester(m.subject) || "";
              if (m.student && String(m.student).trim().toLowerCase() !== "all") {
                const targetStu = await User.findOne({ role: "student", usernameLower: String(m.student).trim().toLowerCase() })
                  .select("username division semester courseYear academicYear officialPlacement placementState")
                  .setOptions(session ? { session } : {})
                  .lean();
                const tScope = targetStu ? placementService.resolveAuthoritativeStudentScope(targetStu) : null;
                if (!tScope || !tScope.isVerifiedOfficial) {
                  return makeSyncRejection(403, "OFFICIAL_PLACEMENT_REQUIRED", `Cannot delete assignment '${k}': Target student '${m.student}' lacks verified official placement.`);
                }
                effDiv = tScope.division;
                effSem = tScope.semester;
              }
              const aCheck = validateFacultyAttendanceAuthorization(req.user, m.subject, effDiv, effSem, yCheck.academicYear);
              if (!aCheck.authorized) return makeSyncRejection(403, aCheck.code || "FACULTY_UNAUTHORIZED", aCheck.reason);
              const owner = String(m.facultyUsername || m.authorUsername || m.createdBy || "").trim().toLowerCase();
              if (!owner || owner !== req.user.username.toLowerCase()) {
                return makeSyncRejection(403, "FACULTY_UNAUTHORIZED", "Forbidden: Faculty cannot delete assignments created by other faculty or lacking authorship metadata.");
              }
            }
            const mapKeyBase = m.id || m.assignmentId || k;
            asgnMap.delete(`${yCheck.academicYear}::${mapKeyBase}_${m.student || ""}`);
            deletedAssignmentsScoped.push({
              assignmentId: m.assignmentId || (m.student ? `${m.id}_${m.student}` : k),
              academicYear: yCheck.academicYear
            });
          }
          confirmedDelAsgnKeys.push(k);
        } else if (!existingDelTombstones.has(k)) {
          // Only validate operational year when non-existent/stale tombstone wasn't already recorded;
          // NEVER append non-existent IDs to update.deletedAssignments
          const fallbackCheck = await requireOperationalYear(defaultAcademicYear, "Academic assignment sync deletion");
          if (!fallbackCheck.ok) return fallbackCheck.rejection;
        }
      }

      if (confirmedDelAsgnKeys.length > 0) {
        update.deletedAssignments = Array.from(new Set([...existingDelTombstones, ...confirmedDelAsgnKeys]));
      }
    }

    if (Array.isArray(payload.assignments) || (Array.isArray(payload.deletedAssignments) && (deletedAssignmentsScoped || []).length > 0)) {
      update.assignments = Array.from(asgnMap.values());
    }
  }

  // 5. Study Notes & Deletions: year/auth/ID-reuse & authorless fail-closed checks
  let stagedNotes = null;
  let deletedNotesScoped = null;
  if (Array.isArray(payload.notes) || Array.isArray(payload.deletedNotes)) {
    const incomingNotes = Array.isArray(payload.notes) ? payload.notes : [];
    const rawDelNoteIds = Array.isArray(payload.deletedNotes) ? payload.deletedNotes : [];
    const delNoteIds = [];
    for (const rawId of rawDelNoteIds) {
      if (typeof rawId !== "string" || !rawId.trim()) {
        return makeSyncRejection(400, "INVALID_NOTE_ID", "Note deletion list contains an empty or invalid note ID.");
      }
      delNoteIds.push(stripHtmlTags(rawId).trim());
    }

    const noteRefIds = Array.from(new Set([
      ...incomingNotes.filter(n => n && typeof n === "object").flatMap((n, idx) => [
        n.id ? String(n.id).trim() : "",
        n.noteId ? String(n.noteId).trim() : "",
        getDeterministicNoteId(n, idx)
      ]),
      ...delNoteIds
    ].filter(Boolean)));

    const dbNotes = noteRefIds.length > 0
      ? await Note.find({
          $or: [{ noteId: { $in: noteRefIds } }, { id: { $in: noteRefIds } }]
        }).setOptions(session ? { session } : {}).lean()
      : [];

    const dbNoteById = new Map();
    for (const doc of dbNotes) {
      for (const nk of [doc.noteId, doc.id]) {
        if (!nk) continue;
        const cleanK = String(nk).trim();
        if (!dbNoteById.has(cleanK)) dbNoteById.set(cleanK, []);
        if (!dbNoteById.get(cleanK).includes(doc)) dbNoteById.get(cleanK).push(doc);
      }
    }

    const noteMap = new Map();
    const storeNoteById = new Map();
    (existingStore?.notes || []).forEach((n, idx) => {
      if (!n || typeof n !== "object") return;
      const nYear = n.academicYear && typeof n.academicYear === "string" ? n.academicYear.trim() : "";
      const primaryKey = String(n.id || n.noteId || `__anon_${idx}`).trim();
      const mapKey = `${nYear || "__unversioned__"}::${primaryKey}`;
      noteMap.set(mapKey, n);
      for (const sk of [n.id, n.noteId]) {
        if (!sk) continue;
        const cleanSk = String(sk).trim();
        if (!storeNoteById.has(cleanSk)) storeNoteById.set(cleanSk, []);
        storeNoteById.get(cleanSk).push({ entry: n, mapKey });
      }
    });

    stagedNotes = [];
    for (let idx = 0; idx < incomingNotes.length; idx++) {
      const raw = incomingNotes[idx];
      if (!raw || typeof raw !== "object") continue;
      if (hasMongoOperators(raw)) {
        return makeSyncRejection(400, "INVALID_PAYLOAD", "MongoDB operators are not permitted in notes.");
      }
      if (Object.prototype.hasOwnProperty.call(raw, "academicYear")) {
        if (typeof raw.academicYear !== "string" || !raw.academicYear.trim()) {
          return makeSyncRejection(400, "ACADEMIC_YEAR_REQUIRED", "Study note entry contains empty or invalid academicYear.");
        }
      }
      const rawNoteYear = raw.academicYear
        ? stripHtmlTags(String(raw.academicYear)).trim()
        : defaultAcademicYear;
      const noteYearCheck = await requireOperationalYear(rawNoteYear, "Academic notes sync");
      if (!noteYearCheck.ok) return noteYearCheck.rejection;

      const resolvedNoteId = getDeterministicNoteId(raw, idx);
      const lookupKeys = Array.from(new Set([
        raw.id ? String(raw.id).trim() : "",
        raw.noteId ? String(raw.noteId).trim() : "",
        resolvedNoteId
      ].filter(Boolean)));
      const existingMatches = [];
      for (const lk of lookupKeys) {
        (storeNoteById.get(lk) || []).forEach(h => existingMatches.push(h.entry));
        (dbNoteById.get(lk) || []).forEach(d => existingMatches.push(d));
      }

      for (const ex of existingMatches) {
        const exYear = ex.academicYear && typeof ex.academicYear === "string" ? ex.academicYear.trim() : "";
        if (!exYear || exYear !== noteYearCheck.academicYear) {
          return makeSyncRejection(
            409,
            "IMMUTABLE_RECORD",
            `Academic sync rejected: Study note '${resolvedNoteId}' cannot overwrite record from ${exYear || "unversioned historical storage"}.`
          );
        }
      }

      if (req.user.role === "faculty") {
        const hasVersionedAllocs = Array.isArray(req.user.facultyAllocations) && req.user.facultyAllocations.length > 0;
        const resolvedNoteDiv = raw.division ? String(raw.division).trim() : "";
        const resolvedNoteSem = raw.semester ? String(raw.semester).trim() : (!hasVersionedAllocs ? (getSubjectSemester(raw.subject) || "") : "");
        const authCheck = validateFacultyAttendanceAuthorization(req.user, raw.subject, resolvedNoteDiv, resolvedNoteSem, noteYearCheck.academicYear);
        if (!authCheck.authorized) {
          return makeSyncRejection(
            403,
            authCheck.code || "FACULTY_UNAUTHORIZED",
            `Unauthorized: Faculty cannot create/modify notes for unassigned scope '${raw.subject}'. ${authCheck.reason}`
          );
        }
        // Fail closed on missing authorship fields for faculty overwrites
        for (const existingNote of existingMatches) {
          const owner = String(existingNote.uploadedBy || existingNote.authorUsername || "").trim().toLowerCase();
          if (!owner || owner !== req.user.username.toLowerCase()) {
            return makeSyncRejection(403, "FACULTY_UNAUTHORIZED", "Forbidden: Faculty cannot overwrite notes uploaded by other faculty or lacking authorship metadata.");
          }
        }
      }

      const cleanNote = {
        ...raw,
        id: raw.id ? stripHtmlTags(String(raw.id)).trim() : resolvedNoteId,
        noteId: raw.noteId ? stripHtmlTags(String(raw.noteId)).trim() : resolvedNoteId,
        title: stripHtmlTags(raw.title),
        division: stripHtmlTags(raw.division),
        ...(raw.semester !== undefined ? { semester: stripHtmlTags(String(raw.semester || "")).trim() } : {}),
        fileName: stripHtmlTags(raw.fileName),
        uploadedByName: stripHtmlTags(raw.uploadedByName),
        academicYear: noteYearCheck.academicYear
      };
      const noteAttCheck = validateIncomingAttachmentField(cleanNote.fileData, cleanNote.fileName);
      if (!noteAttCheck.valid) {
        return makeSyncRejection(noteAttCheck.status, noteAttCheck.code, noteAttCheck.message);
      }
      if (noteAttCheck.prepared) {
        pendingAttachmentWrites.push(noteAttCheck.prepared);
        cleanNote.fileData = noteAttCheck.fileData;
        cleanNote.attachmentPath = noteAttCheck.prepared.filename;
      } else {
        cleanNote.fileData = noteAttCheck.fileData;
      }
      cleanNote.fileName = noteAttCheck.fileName;
      stagedNotes.push(cleanNote);
      noteMap.set(`${noteYearCheck.academicYear}::${cleanNote.id}`, cleanNote);
    }

    if (delNoteIds.length > 0) {
      deletedNotesScoped = [];
      for (const delId of delNoteIds) {
        const storeHits = storeNoteById.get(delId) || [];
        const dbHits = dbNoteById.get(delId) || [];
        const matched = [...storeHits.map(h => h.entry), ...dbHits];

        if (matched.length > 0) {
          const hasUnversioned = matched.some(m => !m.academicYear || typeof m.academicYear !== "string" || !m.academicYear.trim());
          if (hasUnversioned) {
            return makeSyncRejection(409, "IMMUTABLE_RECORD", `Note deletion rejected: Unversioned historical note '${delId}' is immutable.`);
          }
          const matchedYears = new Set(matched.map(m => String(m.academicYear).trim()));
          if (matchedYears.size > 1) {
            return makeSyncRejection(409, "AMBIGUOUS_NOTE_RECORD", `Note deletion rejected: Note '${delId}' spans multiple academic years.`);
          }
          const matchedYear = Array.from(matchedYears)[0];
          if (explicitPayloadYear && explicitPayloadYear !== matchedYear) {
            return makeSyncRejection(409, "IMMUTABLE_RECORD", `Note deletion rejected: Note '${delId}' belongs to '${matchedYear}', not '${explicitPayloadYear}'.`);
          }

          const yCheck = await requireOperationalYear(matchedYear, "Academic notes sync deletion");
          if (!yCheck.ok) return yCheck.rejection;

          for (const m of matched) {
            if (req.user.role === "faculty") {
              const authCheck = validateFacultyAttendanceAuthorization(req.user, m.subject, m.division, m.semester, yCheck.academicYear);
              if (!authCheck.authorized) return makeSyncRejection(403, authCheck.code || "FACULTY_UNAUTHORIZED", authCheck.reason);
              const owner = String(m.uploadedBy || m.authorUsername || "").trim().toLowerCase();
              if (!owner || owner !== req.user.username.toLowerCase()) {
                return makeSyncRejection(403, "FACULTY_UNAUTHORIZED", "Forbidden: Faculty cannot delete notes uploaded by other faculty or lacking authorship metadata.");
              }
            }
          }

          storeHits.forEach(h => noteMap.delete(h.mapKey));
          noteMap.delete(`${yCheck.academicYear}::${delId}`);
          deletedNotesScoped.push({
            academicYear: yCheck.academicYear,
            $or: [{ noteId: dbHits[0]?.noteId || storeHits[0]?.entry?.noteId || delId }, { id: delId }]
          });
        } else {
          const fallbackCheck = await requireOperationalYear(defaultAcademicYear, "Academic notes sync deletion");
          if (!fallbackCheck.ok) return fallbackCheck.rejection;
        }
      }
    }

    if (Array.isArray(payload.notes) || Array.isArray(payload.deletedNotes)) {
      update.notes = Array.from(noteMap.values());
    }
  }

  // Privileged admin-only structural synchronizations with sanitization
  if (req.user.role === "admin") {
    if (payload.timetableHeader && typeof payload.timetableHeader === "object") {
      const sanitizedHeader = {};
      for (const [k, v] of Object.entries(payload.timetableHeader)) {
        if (v && typeof v === "object") {
          sanitizedHeader[k] = {
            title: stripHtmlTags(v.title),
            subtitle: stripHtmlTags(v.subtitle)
          };
        } else {
          sanitizedHeader[k] = v;
        }
      }
      update.timetableHeader = { ...(existingStore?.timetableHeader || {}), ...sanitizedHeader };
    }
    if (payload.customBreakRows && typeof payload.customBreakRows === "object") {
      const sanitizedBreaks = {};
      for (const [k, v] of Object.entries(payload.customBreakRows)) {
        if (v && typeof v === "object") {
          sanitizedBreaks[k] = {
            breakTime: stripHtmlTags(v.breakTime),
            breakLabel: stripHtmlTags(v.breakLabel),
            lunchTime: stripHtmlTags(v.lunchTime),
            lunchLabel: stripHtmlTags(v.lunchLabel)
          };
        } else {
          sanitizedBreaks[k] = v;
        }
      }
      update.customBreakRows = { ...(existingStore?.customBreakRows || {}), ...sanitizedBreaks };
    }
    if (Array.isArray(payload.subjects)) {
      update.subjects = payload.subjects.map(s => {
        if (typeof s === "string") return stripHtmlTags(s);
        if (typeof s === "object" && s) {
          return {
            ...s,
            id: stripHtmlTags(s.id),
            name: stripHtmlTags(s.name),
            short: stripHtmlTags(s.short)
          };
        }
        return s;
      });
    }
    if (payload.divisions) update.divisions = normalizeStoreDivisions(payload.divisions);
  }

  if (update.dailyAttendance && (update.students || existingStore?.students)) {
    if (!update.students) {
      const clonedStudents = {};
      for (const [sKey, sVal] of Object.entries(existingStore?.students || {})) {
        if (sVal && typeof sVal === "object") {
          clonedStudents[sKey] = {
            ...sVal,
            marks: sVal.marks && typeof sVal.marks === "object" ? { ...sVal.marks } : {},
            attendance: sVal.attendance && typeof sVal.attendance === "object" ? { ...sVal.attendance } : {}
          };
        }
      }
      update.students = clonedStudents;
    }
    recalculateOverallAttendance(update.dailyAttendance, update.students, null, defaultAcademicYear);
  }

  return {
    earlyResponse: null,
    update,
    defaultAcademicYear: defaultAcademicYear || "",
    touchedActiveYears: Array.from(touchedActiveYears),
    pendingAttachmentWrites,
    stagedStudents,
    stagedDailyAttendance,
    stagedAssignments,
    stagedNotes,
    deletedAttendanceScoped,
    deletedAssignmentsScoped,
    deletedNotesScoped
  };
}

app.post("/api/academic/sync", rateLimitExpensive, requireAuth(["faculty", "admin"]), academicSyncJsonParser, async (req, res) => {
  const writtenAttachmentPaths = [];
  try {
    const payload = req.body?.data || req.body || {};

    // 1. Hard payload size guard well below 16MB BSON limit (5MB max)
    const rawPayloadStr = JSON.stringify(payload);
    if (Buffer.byteLength(rawPayloadStr, "utf8") > 5 * 1024 * 1024) {
      return res.status(413).json({
        success: false,
        message: "Academic sync payload exceeds maximum allowed size limit of 5MB."
      });
    }

    // 2. Validate payload structure before locks or database operations
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return res.status(400).json({ success: false, message: "Invalid academic synchronization payload." });
    }
    if (hasMongoOperators(payload)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted in academic synchronization payloads." });
    }
    if (payload.students !== undefined && (typeof payload.students !== "object" || Array.isArray(payload.students) || payload.students === null)) {
      return res.status(400).json({ success: false, message: "Invalid students payload format: Expected an object." });
    }
    const arrayPayloadFields = {
      notices: "Invalid notices payload format: Expected an array.",
      dailyAttendance: "Invalid dailyAttendance payload format: Expected an array.",
      deletedDailyAttendance: "Invalid deletedDailyAttendance payload format: Expected an array.",
      deletedAttendance: "Invalid deletedAttendance payload format: Expected an array.",
      assignments: "Invalid assignments payload format: Expected an array.",
      notes: "Invalid notes payload format: Expected an array.",
      timetable: "Invalid timetable payload format: Expected an array.",
      deletedNotices: "Invalid deletedNotices payload format: Expected an array.",
      deletedAssignments: "Invalid deletedAssignments payload format: Expected an array.",
      deletedNotes: "Invalid deletedNotes payload format: Expected an array."
    };
    for (const [field, msg] of Object.entries(arrayPayloadFields)) {
      if (payload[field] !== undefined && !Array.isArray(payload[field])) {
        return res.status(400).json({ success: false, message: msg });
      }
    }

    // Input bounds validation to prevent memory exhaustion
    const MAX_LIMITS = {
      notices: 500,
      dailyAttendance: 5000,
      deletedDailyAttendance: 1000,
      deletedAttendance: 1000,
      assignments: 1000,
      notes: 1000,
      timetable: 1000,
      deletedNotices: 500,
      deletedAssignments: 1000,
      deletedNotes: 1000
    };
    for (const [key, max] of Object.entries(MAX_LIMITS)) {
      if (Array.isArray(payload[key]) && payload[key].length > max) {
        return res.status(400).json({
          success: false,
          message: `Academic sync payload exceeds maximum allowed items for ${key} (max ${max}).`
        });
      }
    }
    if (payload.students && typeof payload.students === "object" && Object.keys(payload.students).length > 2000) {
      return res.status(400).json({
        success: false,
        message: "Academic sync payload exceeds maximum allowed students (max 2000)."
      });
    }

    const supportsTx = academicYearService.isTransactionSupported();
    const outcome = await academicYearService.runWithYearMutationGuard(() =>
      enqueueAcademicSync(async () => {
        if (supportsTx) {
          const session = await mongoose.startSession();
          let txOutcome = null;
          let preparedAttachmentsCommitted = false;
          try {
            await session.withTransaction(async () => {
              txOutcome = null;
              const existingStore = await AcademicStore.findOne({ storeKey: "default_academic_store" }).session(session);
              const validated = await prepareAndValidateAcademicSync(req, payload, existingStore, session);
              if (validated.earlyResponse) {
                txOutcome = { earlyResponse: validated.earlyResponse, existingStoreSnapshot: null };
                return;
              }

              // Fence every touched active academic year against concurrent lifecycle transitions
              for (const yrCode of validated.touchedActiveYears) {
                const yrFence = await validateAcademicYearOperationalForWrite(yrCode, {
                  session,
                  bumpEpoch: true,
                  actionLabel: "Academic sync"
                });
                if (!yrFence.valid) {
                  txOutcome = {
                    earlyResponse: {
                      status: yrFence.status,
                      body: { success: false, code: yrFence.code, message: yrFence.message }
                    },
                    existingStoreSnapshot: null
                  };
                  return;
                }
              }

              // Commit validated attachments ONLY after all validation passes
              if (!preparedAttachmentsCommitted && validated.pendingAttachmentWrites.length > 0) {
                for (const p of validated.pendingAttachmentWrites) {
                  fs.writeFileSync(p.filePath, p.buffer);
                  writtenAttachmentPaths.push(p.filePath);
                }
                preparedAttachmentsCommitted = true;
              }

              const existingSnapshot = existingStore ? existingStore.toObject() : null;
              let storeDoc = existingStore;
              if (!storeDoc) {
                storeDoc = new AcademicStore({
                  storeKey: "default_academic_store",
                  activeAcademicYear: validated.defaultAcademicYear || (await resolveActiveYearCodeWithSession(session)) || "",
                  ...validated.update
                });
              } else {
                Object.assign(storeDoc, validated.update);
              }
              await storeDoc.save({ session });

              await syncCollectionsFromAcademicData(
                {
                  ...(validated.stagedStudents ? { students: validated.stagedStudents } : {}),
                  ...(validated.stagedDailyAttendance ? { dailyAttendance: validated.stagedDailyAttendance } : {}),
                  ...(validated.stagedAssignments ? { assignments: validated.stagedAssignments } : {}),
                  ...(validated.stagedNotes ? { notes: validated.stagedNotes } : {})
                },
                {
                  session,
                  ordered: true,
                  throwOnError: true,
                  deletedAttendanceScoped: validated.deletedAttendanceScoped,
                  deletedAssignmentsScoped: validated.deletedAssignmentsScoped,
                  deletedNotesScoped: validated.deletedNotesScoped
                }
              );

              txOutcome = { earlyResponse: null, validated, existingStoreSnapshot: existingSnapshot };
            });
          } finally {
            await session.endSession();
          }
          return txOutcome;
        }

        // Standalone topology path: validate inputs first so malformed/unauthorized/lifecycle rejections
        // return exact 4xx codes, then fail closed BEFORE any filesystem or DB persistent write
        // because standalone MongoDB cannot guarantee multi-collection ACID atomicity.
        const existingStore = await AcademicStore.findOne({ storeKey: "default_academic_store" });
        const validated = await prepareAndValidateAcademicSync(req, payload, existingStore, null);
        if (validated.earlyResponse) {
          return { earlyResponse: validated.earlyResponse, existingStoreSnapshot: null };
        }

        return {
          earlyResponse: {
            status: 503,
            body: {
              success: false,
              code: "TRANSACTIONS_REQUIRED",
              atomicTransactionsSupported: false,
              message: "Academic synchronization rejected: Multi-collection synchronization requires a transaction-capable MongoDB deployment (replica set or sharded cluster)."
            }
          },
          existingStoreSnapshot: null
        };
      })
    );

    if (outcome?.earlyResponse) {
      cleanupAttachmentFiles(writtenAttachmentPaths);
      return res.status(outcome.earlyResponse.status).json(outcome.earlyResponse.body);
    }

    const { validated, existingStoreSnapshot } = outcome;

    // Prompt 29: Immediate real-time Web Push event delivery for academic operations
    // 1. Attendance notifications for newly marked Present students
    if (Array.isArray(validated.stagedDailyAttendance)) {
      for (const a of validated.stagedDailyAttendance) {
        if (!a || typeof a !== "object") continue;
        const targetId = a.attendanceId || a.id;
        const prevEntry = (existingStoreSnapshot?.dailyAttendance || []).find(d =>
          d && d.academicYear === a.academicYear &&
          (d.attendanceId === targetId || d.id === targetId || (d.subject === a.subject && d.isoDate === a.isoDate && d.division === a.division))
        );
        pushService.notifyAttendance({
          subject: a.subject,
          date: a.date,
          isoDate: a.isoDate,
          attendanceId: targetId,
          records: a.records,
          singleStudent: a.studentUsername,
          singleStatus: a.status,
          prevRecords: prevEntry?.records,
          prevSingleStatus: prevEntry?.status
        }).catch(err => console.warn("[WebPush] Attendance sync push error:", err.message));
      }
    }

    // 2. Marks notifications for added or updated student marks
    if (payload.students && typeof payload.students === "object") {
      for (const [username, sRecord] of Object.entries(payload.students)) {
        if (sRecord && sRecord.marks && typeof sRecord.marks === "object") {
          const prevStudentMarks = existingStoreSnapshot?.students?.[username]?.marks || {};
          for (const [subId, m] of Object.entries(sRecord.marks)) {
            if (m && typeof m === "object") {
              pushService.notifyMarks({
                studentUsername: username,
                subject: subId,
                mark: m,
                prevMark: prevStudentMarks[subId]
              }).catch(err => console.warn("[WebPush] Marks sync push error:", err.message));
            }
          }
        }
      }
    }

    // 3. Assignment notifications for newly published assignments
    if (Array.isArray(validated.stagedAssignments)) {
      const prevAssignIds = new Set((existingStoreSnapshot?.assignments || []).map(a => a && (a.id || a.title)));
      for (const asgn of validated.stagedAssignments) {
        if (asgn && asgn.id && !prevAssignIds.has(asgn.id)) {
          pushService.notifyAssignment(asgn)
            .catch(err => console.warn("[WebPush] Assignment sync push error:", err.message));
        }
      }
    }

    // 4. Study Notes notifications for newly published notes
    if (Array.isArray(validated.stagedNotes)) {
      const prevNoteIds = new Set((existingStoreSnapshot?.notes || []).map(n => n && (n.id || n.title)));
      for (const note of validated.stagedNotes) {
        if (note && note.id && !prevNoteIds.has(note.id)) {
          pushService.notifyNote(note)
            .catch(err => console.warn("[WebPush] Notes sync push error:", err.message));
        }
      }
    }

    invalidateAcademicOverviewCache();
    fileSyncService.triggerSync();
    res.json({ success: true, message: "Academic data permanently saved to MongoDB!" });
  } catch (error) {
    cleanupAttachmentFiles(writtenAttachmentPaths);
    try {
      const safeErr = error !== null && typeof error === "object" ? error : null;
      const supportsTxNow = academicYearService.isTransactionSupported();

      // 1. MongoDB duplicate-key error (409)
      if (safeErr && safeErr.code === 11000) {
        return res.status(409).json({
          success: false,
          code: "SYNC_CONFLICT",
          atomicTransactionsSupported: supportsTxNow,
          message: "Academic synchronization conflict detected. Please refresh and try again."
        });
      }

      // 2. Oversized payload (413)
      if (safeErr && (safeErr.type === "entity.too.large" || safeErr.status === 413 || safeErr.statusCode === 413)) {
        return res.status(413).json({
          success: false,
          code: "PAYLOAD_TOO_LARGE",
          atomicTransactionsSupported: supportsTxNow,
          message: "Academic sync payload exceeds maximum allowed size limit of 5MB."
        });
      }

      // 3. Explicit approved TRANSACTIONS_REQUIRED (503) — fixed safe message
      if (
        safeErr &&
        safeErr.isOperational === true &&
        safeErr.status === 503 &&
        safeErr.code === "TRANSACTIONS_REQUIRED"
      ) {
        return res.status(503).json({
          success: false,
          code: "TRANSACTIONS_REQUIRED",
          atomicTransactionsSupported: false,
          message: "Academic synchronization rejected: Multi-collection synchronization requires a transaction-capable MongoDB deployment (replica set or sharded cluster)."
        });
      }

      // 4. MongoDB connectivity / topology failure (503)
      if (isMongoConnectivityError(safeErr)) {
        return res.status(503).json({
          success: false,
          code: "SERVICE_UNAVAILABLE",
          atomicTransactionsSupported: supportsTxNow,
          message: "Database service is temporarily unavailable. Please try again shortly."
        });
      }

      // 5. All other unexpected / non-operational / runtime errors (500)
      console.error("Sync academic data error:", error);
      return res.status(500).json({
        success: false,
        code: "SYNC_PERSISTENCE_FAILED",
        atomicTransactionsSupported: supportsTxNow,
        message: "Failed to synchronize academic data cleanly across persistent storage."
      });
    } catch (handlerErr) {
      console.error("Sync academic data error handler failure:", handlerErr);
      return res.status(500).json({
        success: false,
        code: "SYNC_PERSISTENCE_FAILED",
        message: "Failed to synchronize academic data cleanly across persistent storage."
      });
    }
  }
});

// Authenticated Academic File Attachment Endpoint with nosniff, magic byte validation, and strict student authorization
app.get("/api/academic/attachments/:filename", requireAuth(), async (req, res) => {
  try {
    const filename = req.params.filename;
    if (!filename || !/^[A-Za-z0-9_.-]+$/.test(filename) || filename.includes("..")) {
      return res.status(400).json({ success: false, message: "Invalid attachment filename." });
    }

    const filePath = path.join(ATTACHMENT_BASE_DIR, filename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: "Attachment not found." });
    }

    const mimeType = verifyAttachmentMagicBytes(filePath) || "application/octet-stream";

    // Authorization check: Admins have full access; faculty & students are strictly scoped (ADI-08)
    const user = req.user;
    if (user.role === "student" || user.role === "faculty") {
      const attachUrl = `/api/academic/attachments/${filename}`;
      const [store, dbNotes, dbAssigns] = await Promise.all([
        AcademicStore.findOne({ storeKey: "default_academic_store" }).lean(),
        Note.find({ fileData: attachUrl }).lean(),
        Assignment.find({ fileData: attachUrl }).lean()
      ]);

      const activeYearCode = (await academicYearService.getActiveYearCode()) || "";
      const matchesFileRef = (rec) => Boolean(
        rec && (rec.attachmentPath === filename || rec.fileData === attachUrl || (typeof rec.fileData === "string" && rec.fileData.endsWith(`/${filename}`)))
      );

      const storeNotes = (store?.notes || []).filter(matchesFileRef);
      const storeAssigns = (store?.assignments || []).filter(matchesFileRef);

      const allNotes = [...storeNotes, ...dbNotes];
      const allAssigns = [...storeAssigns, ...dbAssigns];

      let authorized = false;

      if (user.role === "student") {
        const hasYearQuery = req.query && Object.prototype.hasOwnProperty.call(req.query, "academicYear");
        let requestedAttYear = "";
        if (hasYearQuery) {
          requestedAttYear = stripHtmlTags(String(req.query.academicYear || "")).trim();
          if (!requestedAttYear) {
            return res.status(400).json({ success: false, code: "ACADEMIC_YEAR_REQUIRED", message: "Invalid academicYear query parameter." });
          }
        }
        const stuScope = placementService.resolveAuthoritativeStudentScope(user);
        if (!stuScope.isVerifiedOfficial || !stuScope.division || !stuScope.semester) {
          return res.status(403).json({
            success: false,
            code: "OFFICIAL_PLACEMENT_REQUIRED",
            message: "Access forbidden: Verified official academic placement is required to download attachments."
          });
        }
        const isGraduatedAttStudent = getEffectiveAccountStatus(user) === "graduated";
        const targetStudentYear = requestedAttYear || (isGraduatedAttStudent ? (user.exitAcademicYear || stuScope.academicYear || "") : activeYearCode);
        let historicalEntitled = !requestedAttYear && !isGraduatedAttStudent;
        if (requestedAttYear) {
          if (!isGraduatedAttStudent && activeYearCode && areAcademicYearsEqual(requestedAttYear, activeYearCode)) {
            historicalEntitled = true;
          } else {
            const hist = await hasStudentHistoricalYearEntitlement(user, requestedAttYear);
            historicalEntitled = hist.entitled;
          }
        } else if (isGraduatedAttStudent) {
          historicalEntitled = Boolean(targetStudentYear);
        }

        const userDiv = String(stuScope.division || "").trim().toLowerCase();
        const userSem = String(stuScope.semester || "").trim().toLowerCase();
        const normUser = String(user.username || "").trim().toLowerCase();

        if (targetStudentYear && historicalEntitled) {
          // 1. Validate associated study notes (fail closed on missing year, division, or unresolvable semester)
          if (allNotes.length > 0) {
            const noteYears = new Set(allNotes.map(n => normalizeAcademicYear(String(n.academicYear || "").trim()) || String(n.academicYear || "").trim()));
            const isNoteVisibleToStudent = (n) => {
              const nYear = String(n.academicYear || "").trim();
              if (!nYear || !areAcademicYearsEqual(nYear, targetStudentYear)) return false;
              const nDiv = String(n.division || "").trim().toLowerCase();
              if (!nDiv) return false;
              const divOk = nDiv === "all divisions" || nDiv === "all" || nDiv === "both divisions" || (userDiv && nDiv === userDiv);
              if (!divOk) return false;
              const nSem = String(n.semester || "").trim().toLowerCase() || String(getSubjectSemester(n.subject) || "").trim().toLowerCase();
              if (!nSem) return false;
              if (nSem !== "all" && nSem !== "all semesters" && (!userSem || nSem !== userSem)) return false;
              return true;
            };
            if (noteYears.size === 1 && !noteYears.has("") && allNotes.every(isNoteVisibleToStudent)) {
              authorized = true;
            }
          }

          // 2. Validate associated assignments (fail closed on missing year, unresolvable semester, or cross-division broadcast)
          if (!authorized && allAssigns.length > 0) {
            const assignYears = new Set(allAssigns.map(a => String(a.academicYear || "").trim()));
            const isAssignVisibleToStudent = (a) => {
              const aYear = String(a.academicYear || "").trim();
              if (!aYear || !areAcademicYearsEqual(aYear, targetStudentYear)) return false;
              const assignStudent = String(a.student || "").trim().toLowerCase();
              const isDirectStudent = assignStudent === normUser;
              const assignDiv = String(a.targetDivision || a.division || "").trim().toLowerCase();
              if (!assignDiv && !isDirectStudent) return false;
              const divOk = (!assignDiv && isDirectStudent) || assignDiv === "all" || assignDiv === "all divisions" || assignDiv === "both divisions" || (userDiv && assignDiv === userDiv);
              if (!divOk) return false;
              const aSem = String(a.semester || "").trim().toLowerCase() || String(getSubjectSemester(a.subject) || "").trim().toLowerCase();
              if (!aSem && !isDirectStudent) return false;
              if (aSem && aSem !== "all" && aSem !== "all semesters" && (!userSem || aSem !== userSem)) return false;
              return isDirectStudent || assignStudent === "all";
            };
            if (!assignYears.has("") && allAssigns.some(isAssignVisibleToStudent)) {
              authorized = true;
            }
          }
        }
      } else {
        // Faculty scoping: authorize only owned/in-scope Notes or Assignments (or read-only historical Notice addressed to all/faculty)
        const facUserLower = String(user.username || "").trim().toLowerCase();
        const hasVersionedAllocs = Array.isArray(user.facultyAllocations) && user.facultyAllocations.length > 0;

        for (const n of allNotes) {
          if (!n || typeof n !== "object") continue;
          const owner = String(n.uploadedBy || n.authorUsername || "").trim().toLowerCase();
          if (owner && owner === facUserLower) {
            authorized = true;
            break;
          }
          const nYear = String(n.academicYear || "").trim();
          const nSem = String(n.semester || "").trim() || (!hasVersionedAllocs ? (getSubjectSemester(n.subject) || "") : "");
          if (n.subject && nYear && validateFacultyAttendanceAuthorization(user, n.subject, n.division || "", nSem, nYear).authorized) {
            authorized = true;
            break;
          }
        }
        if (!authorized) {
          for (const a of allAssigns) {
            if (!a || typeof a !== "object") continue;
            const owner = String(a.facultyUsername || a.authorUsername || a.createdBy || "").trim().toLowerCase();
            if (owner && owner === facUserLower) {
              authorized = true;
              break;
            }
            const aYear = String(a.academicYear || "").trim();
            const aDiv = a.targetDivision || a.division || "";
            const aSem = String(a.semester || "").trim() || (!hasVersionedAllocs ? (getSubjectSemester(a.subject) || "") : "");
            if (a.subject && aYear && validateFacultyAttendanceAuthorization(user, a.subject, aDiv, aSem, aYear).authorized) {
              authorized = true;
              break;
            }
          }
        }
        if (!authorized && allNotes.length === 0 && allAssigns.length === 0) {
          const dbNotices = await Notice.find({ fileData: attachUrl }).lean();
          const storeNotices = (store?.notices || []).filter(matchesFileRef);
          const allHistNotices = [...storeNotices, ...dbNotices];
          authorized = allHistNotices.some(nt => {
            if (!nt || typeof nt !== "object") return false;
            const tRole = String(nt.targetRole || nt.target || "").trim().toLowerCase();
            return tRole === "all" || tRole === "faculty";
          });
        }
      }

      if (!authorized) {
        return res.status(403).json({ success: false, message: "Access forbidden: You are not authorized to download this attachment." });
      }
    } else if (user.role !== "admin") {
      return res.status(403).json({ success: false, message: "Forbidden." });
    }

    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.sendFile(filePath);
  } catch (err) {
    console.error("Attachment retrieval error:", err.message);
    res.status(500).json({ success: false, message: "Error downloading attachment." });
  }
});

// --- Student & Faculty Assignment Submission Status Update (Year-Scoped & Lifecycle-Protected) ---
app.post("/api/academic/assignment-status", rateLimitExpensive, requireAuth(["student", "faculty", "admin"]), async (req, res) => {
  try {
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }

    const { studentUsername, title, due, status, assignmentId, id, academicYear } = req.body || {};
    if (typeof academicYear !== "string" || !stripHtmlTags(academicYear).trim()) {
      return res.status(400).json({
        success: false,
        code: "ACADEMIC_YEAR_REQUIRED",
        message: "Assignment status update rejected: Explicit operational 'academicYear' is required."
      });
    }
    const requestedYear = stripHtmlTags(academicYear).trim();

    if (!studentUsername || typeof studentUsername !== "string" || !studentUsername.trim() ||
        !title || typeof title !== "string" || !title.trim() ||
        !status || typeof status !== "string") {
      return res.status(400).json({ success: false, message: "studentUsername, title, academicYear, and status are required." });
    }

    const cleanStudent = stripHtmlTags(studentUsername).trim();
    const cleanTitle = stripHtmlTags(title).trim();
    const cleanDue = due ? stripHtmlTags(String(due)).trim() : "";
    const cleanStatus = stripHtmlTags(status).trim();
    if (!["Pending", "Submitted"].includes(cleanStatus)) {
      return res.status(400).json({ success: false, message: "Status must be 'Pending' or 'Submitted'." });
    }

    const explicitAsgnId = assignmentId ? stripHtmlTags(String(assignmentId)).trim() : "";
    const explicitAltId = id ? stripHtmlTags(String(id)).trim() : "";
    if (explicitAsgnId && explicitAltId && explicitAsgnId !== explicitAltId) {
      return res.status(400).json({
        success: false,
        code: "ASSIGNMENT_ID_MISMATCH",
        message: "Conflicting 'assignmentId' and 'id' values provided."
      });
    }
    const targetAssignId = explicitAsgnId || explicitAltId;

    // Students can strictly only update their own assignments
    if (req.user.role === "student" && req.user.username.toLowerCase() !== cleanStudent.toLowerCase()) {
      return res.status(403).json({ success: false, message: "Forbidden: Students can only update their own assignments." });
    }

    const normUser = cleanStudent.toLowerCase();
    const normTitle = cleanTitle.toLowerCase();
    const todayISO = new Date().toISOString().split("T")[0];

    const executeStatusWrite = async (session = null) => {
      const yearCheck = await validateAcademicYearOperationalForWrite(requestedYear, {
        session,
        bumpEpoch: Boolean(session),
        actionLabel: "Assignment status update"
      });
      if (!yearCheck.valid) {
        return {
          earlyResponse: {
            status: yearCheck.status,
            body: { success: false, code: yearCheck.code, message: yearCheck.message }
          }
        };
      }
      const cleanYear = yearCheck.academicYear;

      const store = await AcademicStore.findOne({ storeKey: "default_academic_store" })
        .setOptions(session ? { session } : {});
      const storeAssignments = Array.isArray(store?.assignments) ? store.assignments : [];

      let dbMatches = [];
      let storeMatches = [];

      if (targetAssignId) {
        dbMatches = await Assignment.find({
          $or: [{ assignmentId: targetAssignId }, { id: targetAssignId }]
        }).setOptions(session ? { session } : {}).lean();

        storeMatches = storeAssignments.filter(a =>
          a && (a.assignmentId === targetAssignId || a.id === targetAssignId)
        );
      } else {
        const dbFilter = {
          student: new RegExp(`^${escapeRegex(cleanStudent)}$`, "i"),
          title: new RegExp(`^${escapeRegex(cleanTitle)}$`, "i")
        };
        if (cleanDue) dbFilter.due = cleanDue;
        dbMatches = await Assignment.find(dbFilter).setOptions(session ? { session } : {}).lean();

        storeMatches = storeAssignments.filter(a =>
          a &&
          String(a.student || "").trim().toLowerCase() === normUser &&
          String(a.title || "").trim().toLowerCase() === normTitle &&
          (!cleanDue || String(a.due || "").trim() === cleanDue)
        );
      }

      const allMatches = [...dbMatches, ...storeMatches];
      const inYearDb = dbMatches.filter(m => areAcademicYearsEqual(m.academicYear, cleanYear));
      const inYearStore = storeMatches.filter(m => areAcademicYearsEqual(m.academicYear, cleanYear));
      const inYearMatches = [...inYearDb, ...inYearStore];
      const nonYearMatches = allMatches.filter(m => !areAcademicYearsEqual(m.academicYear, cleanYear));

      if (targetAssignId && nonYearMatches.length > 0) {
        const otherYear = String(nonYearMatches[0].academicYear || "").trim();
        return {
          earlyResponse: {
            status: 409,
            body: {
              success: false,
              code: "IMMUTABLE_RECORD",
              message: `Assignment status update rejected: Assignment '${targetAssignId}' belongs to ${otherYear || "unversioned historical storage"}, not '${cleanYear}'.`
            }
          }
        };
      }

      if (inYearMatches.length === 0) {
        if (nonYearMatches.length > 0) {
          return {
            earlyResponse: {
              status: 409,
              body: {
                success: false,
                code: "IMMUTABLE_RECORD",
                message: "Assignment status update rejected: Matching records exist only in unversioned or non-matching historical storage."
              }
            }
          };
        }
        return {
          earlyResponse: {
            status: 404,
            body: {
              success: false,
              code: "ASSIGNMENT_NOT_FOUND",
              message: `No matching assignment found in academic year '${cleanYear}'.`
            }
          }
        };
      }

      // Check ambiguity within target academic year
      const distinctDbIds = new Set(inYearDb.map(d => String(d.assignmentId || d._id)));
      const distinctStoreKeys = new Set(
        inYearStore.map(s => String(s.assignmentId || s.id || `${s.subject || ""}_${s.due || ""}_${s.student || ""}`))
      );
      if (distinctDbIds.size > 1 || distinctStoreKeys.size > 1) {
        return {
          earlyResponse: {
            status: 409,
            body: {
              success: false,
              code: "AMBIGUOUS_ASSIGNMENT_RECORD",
              message: "Assignment status update rejected: Multiple ambiguous assignments match target criteria in the specified academic year."
            }
          }
        };
      }

      const primaryMatch = inYearDb[0] || inYearStore[0];
      if (inYearDb.length === 1 && inYearStore.length === 1) {
        const dbIds = new Set([inYearDb[0].assignmentId, inYearDb[0].id].map(x => String(x || "").trim()).filter(Boolean));
        const storeIds = new Set([
          inYearStore[0].assignmentId,
          inYearStore[0].id,
          inYearStore[0].id && inYearStore[0].student ? `${inYearStore[0].id}_${inYearStore[0].student}` : ""
        ].map(x => String(x || "").trim()).filter(Boolean));
        const idsOverlap = Array.from(dbIds).some(val => storeIds.has(val));
        if (!idsOverlap) {
          return {
            earlyResponse: {
              status: 409,
              body: {
                success: false,
                code: "AMBIGUOUS_ASSIGNMENT_RECORD",
                message: "Assignment status update rejected: MongoDB and store assignment records have conflicting identifiers."
              }
            }
          };
        }
      }

      const matchedStudent = String(primaryMatch.student || "").trim().toLowerCase();
      if (matchedStudent && matchedStudent !== "all" && matchedStudent !== normUser) {
        return {
          earlyResponse: {
            status: 409,
            body: {
              success: false,
              code: "IMMUTABLE_RECORD",
              message: "Assignment identifier does not belong to the specified studentUsername."
            }
          }
        };
      }

      if (req.user.role === "faculty") {
        const recSubject = String(primaryMatch.subject || "").trim();
        const recDivision = String(primaryMatch.targetDivision || primaryMatch.division || "").trim();
        const recSemester = String(
          primaryMatch.semester ||
          (inYearStore[0] && inYearStore[0].semester) ||
          (inYearDb[0] && inYearDb[0].semester) ||
          getSubjectSemester(recSubject) ||
          ""
        ).trim();
        if (!recSubject) {
          return {
            earlyResponse: {
              status: 403,
              body: {
                success: false,
                code: "FACULTY_UNAUTHORIZED",
                message: "Forbidden: Assignment lacks required subject metadata for faculty authorization."
              }
            }
          };
        }
        if (!recSemester) {
          return {
            earlyResponse: {
              status: 403,
              body: {
                success: false,
                code: "FACULTY_UNAUTHORIZED",
                message: "Forbidden: Assignment lacks required semester metadata for faculty authorization."
              }
            }
          };
        }
        const facAuth = validateFacultyAttendanceAuthorization(req.user, recSubject, recDivision, recSemester, cleanYear);
        if (!facAuth.authorized) {
          return {
            earlyResponse: {
              status: 403,
              body: { success: false, code: facAuth.code || "FACULTY_UNAUTHORIZED", message: facAuth.reason }
            }
          };
        }
        const owner = String(primaryMatch.facultyUsername || primaryMatch.authorUsername || primaryMatch.createdBy || "").trim().toLowerCase();
        if (!owner || owner !== req.user.username.toLowerCase()) {
          return {
            earlyResponse: {
              status: 403,
              body: {
                success: false,
                code: "FACULTY_UNAUTHORIZED",
                message: "Forbidden: Faculty cannot modify assignment status for assignments owned by other faculty or lacking authorship metadata."
              }
            }
          };
        }
      }

      const dbTarget = inYearDb[0] || null;
      const storeTarget = inYearStore[0] || null;
      const nextSubmittedDate = cleanStatus === "Submitted"
        ? ((storeTarget && storeTarget.submittedDate) || (dbTarget && dbTarget.submittedDate) || todayISO)
        : "";

      const prevDbStatus = dbTarget ? dbTarget.status : null;
      const prevDbSubmittedDate = dbTarget ? dbTarget.submittedDate : null;

      if (dbTarget) {
        await Assignment.updateOne(
          { _id: dbTarget._id, academicYear: cleanYear },
          { $set: { status: cleanStatus, submittedDate: nextSubmittedDate } },
          session ? { session } : {}
        );
      }

      let updatedAssign = null;
      if (storeTarget && store) {
        storeTarget.status = cleanStatus;
        storeTarget.submittedDate = nextSubmittedDate;
        store.markModified("assignments");
        try {
          await store.save(session ? { session } : {});
        } catch (storeErr) {
          if (!session && dbTarget) {
            try {
              await Assignment.updateOne(
                { _id: dbTarget._id, academicYear: cleanYear },
                { $set: { status: prevDbStatus, submittedDate: prevDbSubmittedDate } }
              );
            } catch (rbErr) {
              console.error("[AssignmentStatus] Standalone rollback failed:", rbErr.message);
            }
          }
          throw storeErr;
        }
        updatedAssign = storeTarget;
      } else if (dbTarget) {
        updatedAssign = { ...dbTarget, status: cleanStatus, submittedDate: nextSubmittedDate };
      }

      return { earlyResponse: null, updatedAssign };
    };

    const outcome = await academicYearService.runWithYearMutationGuard(async () => {
      if (academicYearService.isTransactionSupported()) {
        const session = await mongoose.startSession();
        let txResult = null;
        try {
          await session.withTransaction(async () => {
            txResult = null;
            txResult = await executeStatusWrite(session);
          });
        } finally {
          await session.endSession();
        }
        return txResult;
      }
      return executeStatusWrite(null);
    });

    if (outcome?.earlyResponse) {
      return res.status(outcome.earlyResponse.status).json(outcome.earlyResponse.body);
    }

    fileSyncService.triggerSync();

    return res.json({
      success: true,
      message: `Assignment status updated to '${cleanStatus}'.`,
      assignment: outcome.updatedAssign
    });
  } catch (err) {
    console.error("Assignment status update error:", err);
    return res.status(500).json({ success: false, message: "Failed to update assignment status." });
  }
});

// --- Scoped Faculty & Academic REST Write Endpoints (Round FP2: Replaces Monolithic Sync) ---

function rejectUnexpectedKeys(obj, allowedKeys, contextLabel = "request") {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return { valid: false, status: 400, code: "INVALID_PAYLOAD", message: `Malformed ${contextLabel} payload.` };
  }
  const allowedSet = new Set(allowedKeys);
  const extra = Object.keys(obj).filter(k => !allowedSet.has(k));
  if (extra.length > 0) {
    return {
      valid: false,
      status: 400,
      code: "MASS_ASSIGNMENT_REJECTED",
      message: `Disallowed fields in ${contextLabel}: ${extra.join(", ")}.`
    };
  }
  return { valid: true };
}

async function resolveScopedOperationalYear(req, session, actionLabel) {
  const hasBodyYear = Boolean(req.body && Object.prototype.hasOwnProperty.call(req.body, "academicYear"));
  const hasQueryYear = Boolean(req.query && Object.prototype.hasOwnProperty.call(req.query, "academicYear"));
  let targetYear = "";
  if (hasBodyYear) {
    if (typeof req.body.academicYear !== "string" || !stripHtmlTags(req.body.academicYear).trim()) {
      return { valid: false, status: 400, code: "ACADEMIC_YEAR_REQUIRED", message: `${actionLabel} rejected: Explicit 'academicYear' cannot be empty or invalid.` };
    }
    targetYear = stripHtmlTags(req.body.academicYear).trim();
  } else if (hasQueryYear) {
    if (typeof req.query.academicYear !== "string" || !stripHtmlTags(req.query.academicYear).trim()) {
      return { valid: false, status: 400, code: "ACADEMIC_YEAR_REQUIRED", message: `${actionLabel} rejected: Explicit query 'academicYear' cannot be empty or invalid.` };
    }
    targetYear = stripHtmlTags(req.query.academicYear).trim();
  } else {
    targetYear = await resolveActiveYearCodeWithSession(session);
  }

  if (!targetYear) {
    return { valid: false, status: 400, code: "ACADEMIC_YEAR_REQUIRED", message: `${actionLabel} rejected: No active academic year configured.` };
  }

  const yrCheck = await validateAcademicYearOperationalForWrite(targetYear, {
    session,
    bumpEpoch: Boolean(session),
    actionLabel
  });
  if (!yrCheck.valid) {
    return { valid: false, status: yrCheck.status, code: yrCheck.code, message: yrCheck.message };
  }
  return { valid: true, academicYear: yrCheck.academicYear, explicit: hasBodyYear || hasQueryYear };
}

async function runScopedYearWrite(workFn) {
  return academicYearService.runWithYearMutationGuard(async () => {
    if (academicYearService.isTransactionSupported()) {
      const session = await mongoose.startSession();
      let txResult = null;
      try {
        await session.withTransaction(async () => {
          txResult = null;
          txResult = await workFn(session);
        });
      } finally {
        await session.endSession();
      }
      return txResult;
    }
    return workFn(null);
  });
}

function getOrCreateDefaultStore(existingStore, activeYear) {
  if (existingStore) return existingStore;
  return new AcademicStore({
    storeKey: "default_academic_store",
    activeAcademicYear: activeYear || "",
    students: {},
    notices: [],
    assignments: [],
    notes: [],
    dailyAttendance: [],
    subjectMarksConfig: {}
  });
}

function resolveAuthoritativeSubjectMarksCfgFromStore(store, subId) {
  const cfgMap = (store && store.subjectMarksConfig && typeof store.subjectMarksConfig === "object") ? store.subjectMarksConfig : {};
  let matchedCfg = cfgMap[subId];
  if (!matchedCfg) {
    const matchedKey = Object.keys(cfgMap).find(k => isSameSubject(k, subId));
    if (matchedKey) matchedCfg = cfgMap[matchedKey];
  }
  return {
    maxInternal1: Number(matchedCfg?.maxInternal1) === 40 ? 40 : 20,
    maxInternal2: Number(matchedCfg?.maxInternal2) === 40 ? 40 : 20,
    maxAssignment: 10
  };
}

// 1. Scoped Subject CIE Marks Configuration
app.put("/api/academic/marks-config", rateLimitExpensive, requireAuth(["faculty", "admin"]), async (req, res) => {
  try {
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }
    const allowCheck = rejectUnexpectedKeys(req.body, ["subject", "maxInternal1", "maxInternal2", "maxAssignment", "academicYear"], "marks configuration");
    if (!allowCheck.valid) {
      return res.status(allowCheck.status).json({ success: false, code: allowCheck.code, message: allowCheck.message });
    }

    const cleanSub = req.body.subject && typeof req.body.subject === "string" ? stripHtmlTags(req.body.subject).trim() : "";
    if (!cleanSub) {
      return res.status(400).json({ success: false, code: "INVALID_MARKS_CONFIG", message: "Subject is required." });
    }

    const { maxInternal1, maxInternal2, maxAssignment } = req.body;
    if (typeof maxInternal1 !== "number" || !Number.isInteger(maxInternal1) || (maxInternal1 !== 20 && maxInternal1 !== 40)) {
      return res.status(400).json({ success: false, code: "INVALID_MARKS_CONFIG", message: `Invalid maxInternal1 for '${cleanSub}': Permitted values are 20 or 40.` });
    }
    if (typeof maxInternal2 !== "number" || !Number.isInteger(maxInternal2) || (maxInternal2 !== 20 && maxInternal2 !== 40)) {
      return res.status(400).json({ success: false, code: "INVALID_MARKS_CONFIG", message: `Invalid maxInternal2 for '${cleanSub}': Permitted values are 20 or 40.` });
    }
    if (maxAssignment !== undefined && maxAssignment !== null && (typeof maxAssignment !== "number" || maxAssignment !== 10)) {
      return res.status(400).json({ success: false, code: "INVALID_MARKS_CONFIG", message: `Invalid maxAssignment for '${cleanSub}': Assignment maximum is fixed at 10.` });
    }

    const outcome = await runScopedYearWrite(async (session) => {
      const yrRes = await resolveScopedOperationalYear(req, session, "Marks configuration update");
      if (!yrRes.valid) return { earlyResponse: { status: yrRes.status, body: { success: false, code: yrRes.code, message: yrRes.message } } };
      const cleanYear = yrRes.academicYear;

      if (req.user.role === "faculty") {
        const scope = getFacultyAuthorizedScope(req.user, cleanYear);
        if (!scope.isAuthorized || !scope.subjects.some(s => isSameSubject(s, cleanSub))) {
          return { earlyResponse: { status: 403, body: { success: false, code: "FACULTY_UNAUTHORIZED", message: `Forbidden: Faculty cannot modify marks configuration for unassigned subject '${cleanSub}'.` } } };
        }
      }

      const existingStore = await AcademicStore.findOne({ storeKey: "default_academic_store" }).setOptions(session ? { session } : {});
      const store = getOrCreateDefaultStore(existingStore, cleanYear);
      const nextCfg = { maxInternal1, maxInternal2, maxAssignment: 10 };
      store.subjectMarksConfig = { ...(store.subjectMarksConfig || {}), [cleanSub]: nextCfg };
      store.markModified("subjectMarksConfig");
      await store.save(session ? { session } : {});

      return { earlyResponse: null, config: nextCfg, academicYear: cleanYear };
    });

    if (outcome?.earlyResponse) {
      return res.status(outcome.earlyResponse.status).json(outcome.earlyResponse.body);
    }
    fileSyncService.triggerSync();
    return res.json({ success: true, message: "Subject marks configuration saved.", subject: cleanSub, config: outcome.config, academicYear: outcome.academicYear });
  } catch (err) {
    console.error("Save marks config error:", err);
    return res.status(500).json({ success: false, message: "Failed to save marks configuration." });
  }
});

// 2. Scoped CIE Marks Batch Update
app.put("/api/academic/marks", rateLimitExpensive, requireAuth(["faculty", "admin"]), async (req, res) => {
  try {
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }
    const allowCheck = rejectUnexpectedKeys(req.body, ["subject", "division", "semester", "academicYear", "entries"], "marks update");
    if (!allowCheck.valid) {
      return res.status(allowCheck.status).json({ success: false, code: allowCheck.code, message: allowCheck.message });
    }

    const cleanSub = req.body.subject && typeof req.body.subject === "string" ? stripHtmlTags(req.body.subject).trim() : "";
    if (!cleanSub) {
      return res.status(400).json({ success: false, code: "INVALID_MARKS", message: "Subject is required." });
    }
    if (!Array.isArray(req.body.entries) || req.body.entries.length === 0 || req.body.entries.length > 500) {
      return res.status(400).json({ success: false, code: "INVALID_MARKS", message: "Marks entries must be a non-empty array (max 500)." });
    }

    const filterDiv = req.body.division ? stripHtmlTags(String(req.body.division)).trim() : "";
    const filterSem = req.body.semester ? stripHtmlTags(String(req.body.semester)).trim() : "";

    const targetUsernames = [];
    for (const entry of req.body.entries) {
      const entryAllow = rejectUnexpectedKeys(entry, ["studentUsername", "internal1", "internal2", "assignment", "final"], "mark entry");
      if (!entryAllow.valid) {
        return res.status(entryAllow.status).json({ success: false, code: entryAllow.code, message: entryAllow.message });
      }
      const stu = entry.studentUsername && typeof entry.studentUsername === "string" ? stripHtmlTags(entry.studentUsername).trim() : "";
      if (!stu) {
        return res.status(400).json({ success: false, code: "INVALID_MARKS", message: "Each mark entry requires a valid studentUsername." });
      }
      targetUsernames.push(stu);
    }

    const outcome = await runScopedYearWrite(async (session) => {
      const yrRes = await resolveScopedOperationalYear(req, session, "Marks save");
      if (!yrRes.valid) return { earlyResponse: { status: yrRes.status, body: { success: false, code: yrRes.code, message: yrRes.message } } };
      const cleanYear = yrRes.academicYear;

      const existingStore = await AcademicStore.findOne({ storeKey: "default_academic_store" }).setOptions(session ? { session } : {});
      const store = getOrCreateDefaultStore(existingStore, cleanYear);
      const authCfg = resolveAuthoritativeSubjectMarksCfgFromStore(store, cleanSub);

      const dbStudents = await User.find({ role: "student", username: { $in: targetUsernames } }).setOptions(session ? { session } : {}).lean();
      const dbStudentMap = new Map(dbStudents.map(u => [u.username, u]));

      const hasVersionedAllocs = req.user.role === "faculty" && Array.isArray(req.user.facultyAllocations) && req.user.facultyAllocations.length > 0;
      const storeStudents = store.students && typeof store.students === "object" ? { ...store.students } : {};
      const updatedMarks = {};
      const markOps = [];
      const pushItems = [];

      for (const entry of req.body.entries) {
        const stuUsername = stripHtmlTags(entry.studentUsername).trim();
        const dbStudent = dbStudentMap.get(stuUsername) || null;
        if (!dbStudent && req.user.role === "faculty") {
          return { earlyResponse: { status: 404, body: { success: false, code: "STUDENT_NOT_FOUND", message: `Student '${stuUsername}' was not found.` } } };
        }

        const existingStudent = storeStudents[stuUsername] && typeof storeStudents[stuUsername] === "object"
          ? { ...storeStudents[stuUsername], marks: { ...(storeStudents[stuUsername].marks || {}) }, attendance: { ...(storeStudents[stuUsername].attendance || {}) } }
          : { name: dbStudent?.name || stuUsername, division: dbStudent?.division || "", semester: dbStudent?.semester || "", marks: {}, attendance: {} };

        const prevMark = existingStudent.marks && existingStudent.marks[cleanSub] && typeof existingStudent.marks[cleanSub] === "object"
          ? existingStudent.marks[cleanSub]
          : null;

        if (req.user.role === "faculty") {
          const stuScope = dbStudent ? placementService.resolveAuthoritativeStudentScope(dbStudent) : null;
          if (!stuScope || !stuScope.isVerifiedOfficial || !stuScope.division || !stuScope.semester) {
            return { earlyResponse: { status: 403, body: { success: false, code: "OFFICIAL_PLACEMENT_REQUIRED", message: `Student '${stuUsername}' does not have verified official placement.` } } };
          }
          const trustedDiv = stuScope.division;
          if (filterDiv && !isUniversalDivisionValue(filterDiv) && !doesDivisionRuleAllow(filterDiv, trustedDiv)) {
            return { earlyResponse: { status: 403, body: { success: false, code: "UNAUTHORIZED_DIVISION", message: `Student '${stuUsername}' belongs to '${trustedDiv}', not requested division '${filterDiv}'.` } } };
          }
          const trustedSem = stuScope.semester;
          if (filterSem && trustedSem.toLowerCase().replace(/[\s_-]+/g, "") !== filterSem.toLowerCase().replace(/[\s_-]+/g, "")) {
            return { earlyResponse: { status: 403, body: { success: false, code: "UNAUTHORIZED_SEMESTER", message: `Student '${stuUsername}' belongs to '${trustedSem}', not requested semester '${filterSem}'.` } } };
          }
          const subAuth = validateFacultyAttendanceAuthorization(req.user, cleanSub, trustedDiv, trustedSem, cleanYear);
          if (!subAuth.authorized) {
            return { earlyResponse: { status: 403, body: { success: false, code: subAuth.code || "FACULTY_UNAUTHORIZED", message: subAuth.reason } } };
          }
        }

        for (const nf of ["internal1", "internal2", "assignment"]) {
          if (entry[nf] !== undefined && entry[nf] !== null) {
            if (typeof entry[nf] !== "number" || !Number.isFinite(entry[nf]) || entry[nf] < 0) {
              return { earlyResponse: { status: 400, body: { success: false, code: "INVALID_MARKS", message: `Invalid negative or non-numeric score for '${stuUsername}' (${nf}).` } } };
            }
          }
        }
        if (typeof entry.internal1 === "number" && entry.internal1 > authCfg.maxInternal1) {
          return { earlyResponse: { status: 400, body: { success: false, code: "INVALID_MARKS", message: `1st Internal mark (${entry.internal1}) for '${stuUsername}' exceeds maximum (${authCfg.maxInternal1}).` } } };
        }
        if (typeof entry.internal2 === "number" && entry.internal2 > authCfg.maxInternal2) {
          return { earlyResponse: { status: 400, body: { success: false, code: "INVALID_MARKS", message: `2nd Internal mark (${entry.internal2}) for '${stuUsername}' exceeds maximum (${authCfg.maxInternal2}).` } } };
        }
        if (typeof entry.assignment === "number" && entry.assignment > authCfg.maxAssignment) {
          return { earlyResponse: { status: 400, body: { success: false, code: "INVALID_MARKS", message: `Assignment mark (${entry.assignment}) for '${stuUsername}' exceeds maximum (${authCfg.maxAssignment}).` } } };
        }

        if (entry.final !== undefined && entry.final !== null) {
          if (typeof entry.final !== "number" || !Number.isFinite(entry.final) || entry.final < 0) {
            return { earlyResponse: { status: 400, body: { success: false, code: "INVALID_MARKS", message: `Invalid score for '${stuUsername}' (final).` } } };
          }
          const prevFinal = prevMark && typeof prevMark.final === "number" ? prevMark.final : null;
          if (prevFinal === null || entry.final !== prevFinal) {
            return {
              earlyResponse: {
                status: 400,
                body: {
                  success: false,
                  code: "FINAL_MARKS_POLICY_UNDEFINED",
                  message: `Marks rejected for '${cleanSub}': CampusSphere enforces CIE components only; no authoritative final examination maximum policy is defined.`
                }
              }
            };
          }
        }

        const i1 = typeof entry.internal1 === "number" ? entry.internal1 : null;
        const i2 = typeof entry.internal2 === "number" ? entry.internal2 : null;
        const asgn = typeof entry.assignment === "number" ? entry.assignment : null;
        const fin = typeof entry.final === "number" ? entry.final : (prevMark && typeof prevMark.final === "number" ? prevMark.final : null);
        const hasAnyNumeric = i1 !== null || i2 !== null || asgn !== null || fin !== null;
        const totalVal = hasAnyNumeric ? ((i1 ?? 0) + (i2 ?? 0) + (asgn ?? 0) + (fin ?? 0)) : null;

        const sanitizedMark = {
          internal1: i1,
          internal2: i2,
          assignment: asgn,
          ...(fin !== null ? { final: fin } : {}),
          maxInternal1: authCfg.maxInternal1,
          maxInternal2: authCfg.maxInternal2,
          maxAssignment: authCfg.maxAssignment,
          total: totalVal,
          academicYear: cleanYear
        };

        // ADI-01: Preserve prior-year mark in authoritative Mark collection before updating AcademicStore
        const prevMarkYear = prevMark && prevMark.academicYear ? String(prevMark.academicYear).trim() : "";
        const isCrossYearMark = Boolean(prevMark && prevMarkYear && !areAcademicYearsEqual(prevMarkYear, cleanYear));
        if (isCrossYearMark) {
          const normPrevYear = normalizeAcademicYear(prevMarkYear) || prevMarkYear;
          const prevMarkId = `${normPrevYear}_${stuUsername}_${cleanSub}`;
          const prevHasNum = typeof prevMark.internal1 === "number" || typeof prevMark.internal2 === "number" || typeof prevMark.assignment === "number" || typeof prevMark.final === "number";
          const prevTotal = prevHasNum ? (typeof prevMark.total === "number" ? prevMark.total : ((typeof prevMark.internal1 === "number" ? prevMark.internal1 : 0) + (typeof prevMark.internal2 === "number" ? prevMark.internal2 : 0) + (typeof prevMark.assignment === "number" ? prevMark.assignment : 0))) : null;
          markOps.push({
            updateOne: {
              filter: { academicYear: normPrevYear, studentUsername: stuUsername, subject: cleanSub },
              update: {
                $setOnInsert: {
                  markId: prevMarkId,
                  studentUsername: stuUsername,
                  studentName: existingStudent.name || dbStudent?.name || stuUsername,
                  subject: cleanSub,
                  internal1: typeof prevMark.internal1 === "number" ? prevMark.internal1 : null,
                  internal2: typeof prevMark.internal2 === "number" ? prevMark.internal2 : null,
                  assignment: typeof prevMark.assignment === "number" ? prevMark.assignment : null,
                  final: typeof prevMark.final === "number" ? prevMark.final : null,
                  maxInternal1: typeof prevMark.maxInternal1 === "number" ? prevMark.maxInternal1 : 20,
                  maxInternal2: typeof prevMark.maxInternal2 === "number" ? prevMark.maxInternal2 : 20,
                  maxAssignment: typeof prevMark.maxAssignment === "number" ? prevMark.maxAssignment : 10,
                  total: prevTotal,
                  grade: prevMark.grade || "",
                  marksObtained: prevTotal,
                  academicYear: normPrevYear
                }
              },
              upsert: true
            }
          });
        }
        const prevYrDocOrd = isCrossYearMark ? await academicYearService.getAcademicYearByIdOrCode(prevMarkYear, session) : null;
        const curYrDocOrd = isCrossYearMark ? await academicYearService.getAcademicYearByIdOrCode(cleanYear, session) : null;
        const keepPrevInStore = Boolean(
          prevYrDocOrd && curYrDocOrd &&
          new Date(curYrDocOrd.startDate).getTime() < new Date(prevYrDocOrd.startDate).getTime()
        );
        if (!keepPrevInStore) {
          existingStudent.marks[cleanSub] = sanitizedMark;
        }
        storeStudents[stuUsername] = existingStudent;
        updatedMarks[stuUsername] = sanitizedMark;

        const markId = `${cleanYear}_${stuUsername}_${cleanSub}`;
        markOps.push({
          updateOne: {
            filter: { markId, academicYear: cleanYear, studentUsername: stuUsername, subject: cleanSub },
            update: {
              $set: {
                markId,
                studentUsername: stuUsername,
                studentName: existingStudent.name || dbStudent?.name || stuUsername,
                subject: cleanSub,
                internal1: i1,
                internal2: i2,
                assignment: asgn,
                final: fin,
                maxInternal1: authCfg.maxInternal1,
                maxInternal2: authCfg.maxInternal2,
                maxAssignment: authCfg.maxAssignment,
                maxFinal: 70,
                total: totalVal,
                grade: (prevMark && prevMark.grade) || "",
                marksObtained: totalVal,
                academicYear: cleanYear
              }
            },
            upsert: true
          }
        });

        if (hasAnyNumericCieMark(sanitizedMark) && !areNumericMarksEqual(sanitizedMark, prevMark)) {
          pushItems.push({ studentUsername: stuUsername, subject: cleanSub, mark: sanitizedMark, prevMark });
        }
      }

      const prevDbMarks = !session
        ? await Mark.find({ academicYear: cleanYear, subject: cleanSub, studentUsername: { $in: targetUsernames } }).lean()
        : [];
      const prevDbMap = new Map(prevDbMarks.map(d => [d.markId, d]));

      if (markOps.length > 0) {
        await Mark.bulkWrite(markOps, { ordered: true, ...(session ? { session } : {}) });
      }

      store.students = storeStudents;
      store.markModified("students");
      try {
        await store.save(session ? { session } : {});
      } catch (storeErr) {
        if (!session && markOps.length > 0) {
          try {
            const rbOps = [];
            for (const op of markOps) {
              const mId = op.updateOne.filter.markId;
              const prev = prevDbMap.get(mId);
              if (prev) {
                const clone = { ...prev };
                delete clone._id;
                rbOps.push({ replaceOne: { filter: { _id: prev._id }, replacement: clone } });
              } else {
                rbOps.push({ deleteOne: { filter: { markId: mId, academicYear: cleanYear } } });
              }
            }
            if (rbOps.length > 0) await Mark.bulkWrite(rbOps, { ordered: false });
          } catch (rbErr) {
            console.error("[Marks] Standalone rollback failed:", rbErr.message);
          }
        }
        throw storeErr;
      }

      return { earlyResponse: null, updatedMarks, academicYear: cleanYear, pushItems };
    });

    if (outcome?.earlyResponse) {
      return res.status(outcome.earlyResponse.status).json(outcome.earlyResponse.body);
    }

    for (const p of (outcome.pushItems || [])) {
      pushService.notifyMarks(p).catch(err => console.warn("[WebPush] Scoped marks push error:", err.message));
    }

    fileSyncService.triggerSync();
    return res.json({
      success: true,
      message: "Marks saved successfully.",
      subject: cleanSub,
      academicYear: outcome.academicYear,
      updatedMarks: outcome.updatedMarks
    });
  } catch (err) {
    console.error("Save scoped marks error:", err);
    return res.status(500).json({ success: false, message: "Failed to save marks." });
  }
});

// 3. Scoped Assignments Create / Bulk Publish
app.post("/api/academic/assignments", rateLimitExpensive, requireAuth(["faculty", "admin"]), scopedUploadJsonParser, async (req, res) => {
  const writtenAttachmentPaths = [];
  try {
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }
    const allowCheck = rejectUnexpectedKeys(
      req.body,
      ["id", "assignmentId", "title", "description", "subject", "targetDivision", "division", "semester", "due", "fileName", "fileData", "status", "submittedDate", "student", "students", "entries", "academicYear"],
      "assignment"
    );
    if (!allowCheck.valid) {
      return res.status(allowCheck.status).json({ success: false, code: allowCheck.code, message: allowCheck.message });
    }

    const cleanSub = req.body.subject && typeof req.body.subject === "string" ? stripHtmlTags(req.body.subject).trim() : "";
    const cleanTitle = req.body.title && typeof req.body.title === "string" ? stripHtmlTags(req.body.title).trim() : "";
    const cleanDue = req.body.due && typeof req.body.due === "string" ? stripHtmlTags(req.body.due).trim() : "";
    if (!cleanSub || !cleanTitle || !cleanDue) {
      return res.status(400).json({ success: false, code: "INVALID_ASSIGNMENT", message: "Subject, title, and due date are required." });
    }

    const cleanDesc = req.body.description ? stripHtmlTags(String(req.body.description)).trim() : "";
    const cleanFileName = req.body.fileName ? stripHtmlTags(String(req.body.fileName)).trim() : "";
    const targetDivRaw = req.body.targetDivision !== undefined && req.body.targetDivision !== null ? stripHtmlTags(String(req.body.targetDivision)).trim() : "";
    const bodyDivRaw = req.body.division !== undefined && req.body.division !== null ? stripHtmlTags(String(req.body.division)).trim() : "";

    if (targetDivRaw && bodyDivRaw) {
      const nTgt = targetDivRaw.toLowerCase().replace(/^(?:division|div)\.?\s*/i, "").trim();
      const nBody = bodyDivRaw.toLowerCase().replace(/^(?:division|div)\.?\s*/i, "").trim();
      if (nTgt !== nBody) {
        return res.status(403).json({ success: false, code: "UNAUTHORIZED_DIVISION", message: "Conflicting division and targetDivision values in assignment payload." });
      }
    }

    const cleanStatus = req.body.status ? stripHtmlTags(String(req.body.status)).trim() : "Pending";
    if (!["Pending", "Submitted"].includes(cleanStatus)) {
      return res.status(400).json({ success: false, code: "INVALID_ASSIGNMENT", message: "Status must be 'Pending' or 'Submitted'." });
    }

    let targets = [];
    if (Array.isArray(req.body.entries) && req.body.entries.length > 0) {
      if (req.body.entries.length > 500) {
        return res.status(400).json({ success: false, code: "INVALID_ASSIGNMENT", message: "Assignment entries exceed maximum batch limit (500)." });
      }
      for (const item of req.body.entries) {
        const itemAllow = rejectUnexpectedKeys(item, ["id", "assignmentId", "student", "status", "submittedDate"], "assignment target");
        if (!itemAllow.valid) return res.status(itemAllow.status).json({ success: false, code: itemAllow.code, message: itemAllow.message });
        const stu = item.student ? stripHtmlTags(String(item.student)).trim() : "";
        if (!stu) return res.status(400).json({ success: false, code: "INVALID_ASSIGNMENT", message: "Each assignment target requires student username." });
        targets.push({
          id: item.id ? stripHtmlTags(String(item.id)).trim() : "",
          assignmentId: item.assignmentId ? stripHtmlTags(String(item.assignmentId)).trim() : "",
          student: stu,
          status: item.status ? stripHtmlTags(String(item.status)).trim() : cleanStatus,
          submittedDate: item.submittedDate ? stripHtmlTags(String(item.submittedDate)).trim() : ""
        });
      }
    } else if (Array.isArray(req.body.students) && req.body.students.length > 0) {
      if (req.body.students.length > 500) {
        return res.status(400).json({ success: false, code: "INVALID_ASSIGNMENT", message: "Assignment student list exceeds maximum batch limit (500)." });
      }
      const baseId = req.body.id ? stripHtmlTags(String(req.body.id)).trim() : `assign_${Date.now()}`;
      req.body.students.forEach((s, idx) => {
        const stu = stripHtmlTags(String(s || "")).trim();
        if (stu) {
          targets.push({ id: `${baseId}_${encodeURIComponent(stu || idx)}`, assignmentId: "", student: stu, status: cleanStatus, submittedDate: "" });
        }
      });
    } else {
      const singleStu = req.body.student ? stripHtmlTags(String(req.body.student)).trim() : "all";
      targets.push({
        id: req.body.id ? stripHtmlTags(String(req.body.id)).trim() : `assign_${Date.now()}`,
        assignmentId: req.body.assignmentId ? stripHtmlTags(String(req.body.assignmentId)).trim() : "",
        student: singleStu,
        status: cleanStatus,
        submittedDate: req.body.submittedDate ? stripHtmlTags(String(req.body.submittedDate)).trim() : ""
      });
    }

    if (targets.length === 0) {
      return res.status(400).json({ success: false, code: "INVALID_ASSIGNMENT", message: "At least one valid target student or 'all' is required." });
    }

    const outcome = await runScopedYearWrite(async (session) => {
      const yrRes = await resolveScopedOperationalYear(req, session, "Assignment publish");
      if (!yrRes.valid) return { earlyResponse: { status: yrRes.status, body: { success: false, code: yrRes.code, message: yrRes.message } } };
      const cleanYear = yrRes.academicYear;

      const specificStuNames = Array.from(new Set(targets.map(t => t.student).filter(s => s && s.toLowerCase() !== "all")));
      const dbStudents = specificStuNames.length > 0
        ? await User.find({ role: "student", username: { $in: specificStuNames } }).setOptions(session ? { session } : {}).lean()
        : [];
      const dbStudentMap = new Map(dbStudents.map(u => [u.username.toLowerCase(), u]));

      const hasVersionedAllocs = req.user.role === "faculty" && Array.isArray(req.user.facultyAllocations) && req.user.facultyAllocations.length > 0;
      let resolvedDiv = targetDivRaw || bodyDivRaw;
      let resolvedSem = req.body.semester ? stripHtmlTags(String(req.body.semester)).trim() : "";

      if (targets.length === 1 && targets[0].student.toLowerCase() !== "all") {
        const singleStuDoc = dbStudentMap.get(targets[0].student.toLowerCase());
        if (singleStuDoc) {
          const singleScope = placementService.resolveAuthoritativeStudentScope(singleStuDoc);
          if (!resolvedDiv && singleScope.division) resolvedDiv = String(singleScope.division).trim();
          if (!resolvedSem && singleScope.semester) resolvedSem = String(singleScope.semester).trim();
        }
      }
      if (!resolvedSem && !hasVersionedAllocs) {
        resolvedSem = getSubjectSemester(cleanSub) || "";
      }

      if (req.user.role === "faculty") {
        const topAuth = validateFacultyAttendanceAuthorization(req.user, cleanSub, resolvedDiv, resolvedSem, cleanYear);
        if (!topAuth.authorized) {
          return { earlyResponse: { status: 403, body: { success: false, code: topAuth.code || "FACULTY_UNAUTHORIZED", message: topAuth.reason } } };
        }
        for (const t of targets) {
          if (t.student.toLowerCase() === "all") continue;
          const dbStu = dbStudentMap.get(t.student.toLowerCase());
          if (!dbStu) {
            return { earlyResponse: { status: 403, body: { success: false, code: "FACULTY_UNAUTHORIZED", message: `Target student '${t.student}' does not exist.` } } };
          }
          const stuScope = placementService.resolveAuthoritativeStudentScope(dbStu);
          const stuSem = stuScope.semester || resolvedSem;
          const stuAuth = validateFacultyAttendanceAuthorization(req.user, cleanSub, stuScope.division || "", stuSem, cleanYear);
          if (!stuAuth.authorized) {
            return { earlyResponse: { status: 403, body: { success: false, code: stuAuth.code || "FACULTY_UNAUTHORIZED", message: `Target student '${t.student}' (${stuScope.division || "unassigned"}) is outside your authorized scope.` } } };
          }
          if (resolvedDiv && !isUniversalDivisionValue(resolvedDiv) && !doesDivisionRuleAllow(resolvedDiv, stuScope.division || "")) {
            return { earlyResponse: { status: 403, body: { success: false, code: "UNAUTHORIZED_DIVISION", message: `Target student '${t.student}' belongs to '${stuScope.division}', not '${resolvedDiv}'.` } } };
          }
        }
      }

      const attCheck = validateIncomingAttachmentField(req.body.fileData, cleanFileName, { maxBytes: MAX_SCOPED_ATTACHMENT_BYTES });
      if (!attCheck.valid) {
        return { earlyResponse: { status: attCheck.status, body: { success: false, code: attCheck.code, message: attCheck.message } } };
      }
      const preparedAtt = attCheck.prepared;
      const storedFileData = attCheck.fileData;
      const finalFileName = attCheck.fileName;

      const existingStore = await AcademicStore.findOne({ storeKey: "default_academic_store" }).setOptions(session ? { session } : {});
      const store = getOrCreateDefaultStore(existingStore, cleanYear);
      const existingAssignments = Array.isArray(store.assignments) ? [...store.assignments] : [];

      const createdEntries = [];
      const dbOps = [];
      const targetAssignIds = [];
      const delKeysToRemove = new Set();

      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        const candidateObj = { id: t.id, assignmentId: t.assignmentId, subject: cleanSub, title: cleanTitle, due: cleanDue, student: t.student, targetDivision: resolvedDiv };
        const detId = getDeterministicAssignmentId(candidateObj, i);
        targetAssignIds.push(detId);

        const existingDb = await Assignment.findOne({ $or: [{ assignmentId: detId }, { id: t.id || detId }] }).setOptions(session ? { session } : {}).lean();
        const existingStoreIdx = existingAssignments.findIndex(a => a && ((a.assignmentId && a.assignmentId === detId) || (a.id && a.id === t.id && a.student === t.student)));
        const existingMatches = [existingDb, existingStoreIdx >= 0 ? existingAssignments[existingStoreIdx] : null].filter(Boolean);

        for (const ex of existingMatches) {
          const exYear = String(ex.academicYear || "").trim();
          if (!exYear || !areAcademicYearsEqual(exYear, cleanYear)) {
            return { earlyResponse: { status: 409, body: { success: false, code: "IMMUTABLE_RECORD", message: `Assignment '${detId}' cannot overwrite ${exYear || "unversioned"} historical record.` } } };
          }
          if (req.user.role === "faculty") {
            const owner = String(ex.facultyUsername || ex.authorUsername || ex.createdBy || "").trim().toLowerCase();
            if (!owner || owner !== req.user.username.toLowerCase()) {
              return { earlyResponse: { status: 403, body: { success: false, code: "FACULTY_UNAUTHORIZED", message: "Forbidden: Faculty cannot overwrite assignments created by other faculty or lacking authorship metadata." } } };
            }
          }
        }

        const todayISO = new Date().toISOString().slice(0, 10);
        const cleanEntry = {
          id: t.id || detId,
          assignmentId: detId,
          title: cleanTitle,
          description: cleanDesc,
          subject: cleanSub,
          semester: resolvedSem || getSubjectSemester(cleanSub) || "",
          targetDivision: resolvedDiv,
          student: t.student,
          fileName: finalFileName,
          fileData: storedFileData,
          ...(preparedAtt ? { attachmentPath: preparedAtt.filename } : {}),
          due: cleanDue,
          status: t.status,
          submittedDate: t.status === "Submitted" ? (t.submittedDate || todayISO) : "",
          facultyUsername: req.user.username,
          authorUsername: req.user.username,
          createdBy: req.user.username,
          academicYear: cleanYear
        };

        if (existingStoreIdx >= 0) {
          existingAssignments[existingStoreIdx] = cleanEntry;
        } else {
          existingAssignments.push(cleanEntry);
        }
        delKeysToRemove.add(`${t.student.toLowerCase()}___${cleanSub}___${cleanTitle}___${cleanDue}`);
        createdEntries.push(cleanEntry);

        dbOps.push({
          updateOne: {
            filter: { assignmentId: detId, academicYear: cleanYear },
            update: {
              $set: {
                id: cleanEntry.id,
                assignmentId: detId,
                title: cleanEntry.title,
                description: cleanEntry.description,
                subject: cleanEntry.subject,
                semester: cleanEntry.semester,
                student: cleanEntry.student,
                targetDivision: cleanEntry.targetDivision,
                fileName: cleanEntry.fileName,
                fileData: cleanEntry.fileData,
                due: cleanEntry.due,
                status: cleanEntry.status,
                submittedDate: cleanEntry.submittedDate,
                facultyUsername: req.user.username,
                academicYear: cleanYear
              }
            },
            upsert: true
          }
        });
      }

      if (preparedAtt) {
        fs.writeFileSync(preparedAtt.filePath, preparedAtt.buffer);
        writtenAttachmentPaths.push(preparedAtt.filePath);
      }

      const prevDbAsgns = !session ? await Assignment.find({ academicYear: cleanYear, assignmentId: { $in: targetAssignIds } }).lean() : [];
      const prevDbMap = new Map(prevDbAsgns.map(d => [d.assignmentId, d]));

      if (dbOps.length > 0) {
        await Assignment.bulkWrite(dbOps, { ordered: true, ...(session ? { session } : {}) });
      }

      store.assignments = existingAssignments;
      if (Array.isArray(store.deletedAssignments) && delKeysToRemove.size > 0) {
        store.deletedAssignments = store.deletedAssignments.filter(k => !delKeysToRemove.has(String(k || "")));
        store.markModified("deletedAssignments");
      }
      store.markModified("assignments");

      try {
        await store.save(session ? { session } : {});
      } catch (storeErr) {
        if (!session && dbOps.length > 0) {
          try {
            const rbOps = [];
            for (const op of dbOps) {
              const aId = op.updateOne.filter.assignmentId;
              const prev = prevDbMap.get(aId);
              if (prev) {
                const clone = { ...prev };
                delete clone._id;
                rbOps.push({ replaceOne: { filter: { _id: prev._id }, replacement: clone } });
              } else {
                rbOps.push({ deleteOne: { filter: { assignmentId: aId, academicYear: cleanYear } } });
              }
            }
            if (rbOps.length > 0) await Assignment.bulkWrite(rbOps, { ordered: false });
          } catch (rbErr) {
            console.error("[Assignments] Standalone rollback failed:", rbErr.message);
          }
        }
        throw storeErr;
      }

      return { earlyResponse: null, createdEntries, academicYear: cleanYear };
    });

    if (outcome?.earlyResponse) {
      cleanupAttachmentFiles(writtenAttachmentPaths);
      return res.status(outcome.earlyResponse.status).json(outcome.earlyResponse.body);
    }

    for (const asgn of (outcome.createdEntries || [])) {
      pushService.notifyAssignment(asgn).catch(err => console.warn("[WebPush] Assignment push error:", err.message));
    }

    fileSyncService.triggerSync();
    return res.json({ success: true, message: "Assignment published successfully.", assignments: outcome.createdEntries, academicYear: outcome.academicYear });
  } catch (err) {
    cleanupAttachmentFiles(writtenAttachmentPaths);
    console.error("Save assignment error:", err);
    return res.status(500).json({ success: false, message: "Failed to save assignment." });
  }
});

// 4. Bulk Delete Authorized Assignments for Subject (Must appear BEFORE /:id route)
app.delete("/api/academic/assignments/subject/:subject", rateLimitExpensive, requireAuth(["faculty", "admin"]), async (req, res) => {
  try {
    if (hasMongoOperators(req.body) || hasMongoOperators(req.query)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }
    const rawSub = req.params?.subject ? stripHtmlTags(String(req.params.subject)).trim() : "";
    if (!rawSub) {
      return res.status(400).json({ success: false, message: "Subject is required." });
    }
    const filterDiv = req.query?.division ? stripHtmlTags(String(req.query.division)).trim() : (req.body?.division ? stripHtmlTags(String(req.body.division)).trim() : "");

    const outcome = await runScopedYearWrite(async (session) => {
      const yrRes = await resolveScopedOperationalYear(req, session, "Assignment bulk clear");
      if (!yrRes.valid) return { earlyResponse: { status: yrRes.status, body: { success: false, code: yrRes.code, message: yrRes.message } } };
      const cleanYear = yrRes.academicYear;

      if (req.user.role === "faculty") {
        const scope = getFacultyAuthorizedScope(req.user, cleanYear);
        if (!scope.isAuthorized || !scope.subjects.some(s => isSameSubject(s, rawSub))) {
          return { earlyResponse: { status: 403, body: { success: false, code: "UNAUTHORIZED_SUBJECT", message: `Faculty is not authorized for subject '${rawSub}'.` } } };
        }
        if (filterDiv && !isUniversalDivisionValue(filterDiv)) {
          const dCheck = validateFacultyAttendanceAuthorization(req.user, rawSub, filterDiv, "", cleanYear, { allowOmittedSemester: true });
          if (!dCheck.authorized) {
            return { earlyResponse: { status: 403, body: { success: false, code: dCheck.code || "UNAUTHORIZED_DIVISION", message: dCheck.reason } } };
          }
        }
      }

      const [dbStudents, dbAsgns, store] = await Promise.all([
        User.find({ role: "student" }).select("username division semester courseYear academicYear officialPlacement placementState").setOptions(session ? { session } : {}).lean(),
        Assignment.find({ academicYear: cleanYear }).setOptions(session ? { session } : {}).lean(),
        AcademicStore.findOne({ storeKey: "default_academic_store" }).setOptions(session ? { session } : {})
      ]);
      const stuMap = new Map(dbStudents.map(u => [u.username.toLowerCase(), u]));
      const facLower = req.user.username.toLowerCase();

      const matchesClear = (a) => {
        if (!a || !areAcademicYearsEqual(a.academicYear, cleanYear)) return false;
        if (!isSameSubject(a.subject, rawSub)) return false;
        const isSpecificStu = Boolean(a.student && String(a.student).trim().toLowerCase() !== "all");
        const stuDoc = isSpecificStu ? stuMap.get(String(a.student).trim().toLowerCase()) : null;
        const stuScope = stuDoc ? placementService.resolveAuthoritativeStudentScope(stuDoc) : null;
        if (req.user.role === "faculty" && isSpecificStu && (!stuScope || !stuScope.isVerifiedOfficial)) {
          return false;
        }
        const effDiv = (stuScope && stuScope.isVerifiedOfficial ? stuScope.division : "") || a.targetDivision || a.division || "";
        const effSem = (stuScope && stuScope.isVerifiedOfficial ? stuScope.semester : "") || a.semester || getSubjectSemester(a.subject) || "";
        if (filterDiv && !isUniversalDivisionValue(filterDiv) && !doesDivisionRuleAllow(filterDiv, effDiv)) return false;
        if (req.user.role === "faculty") {
          const owner = String(a.facultyUsername || a.authorUsername || a.createdBy || "").trim().toLowerCase();
          if (!owner || owner !== facLower) return false;
          if (!validateFacultyAttendanceAuthorization(req.user, a.subject, effDiv, effSem, cleanYear).authorized) return false;
        }
        return true;
      };

      const dbToDelete = dbAsgns.filter(matchesClear);
      const storeAsgns = Array.isArray(store?.assignments) ? store.assignments : [];
      const storeToDelete = storeAsgns.filter(matchesClear);

      if (dbToDelete.length > 0) {
        await Assignment.deleteMany({ academicYear: cleanYear, _id: { $in: dbToDelete.map(d => d._id) } }, session ? { session } : {});
      }

      if (store && storeToDelete.length > 0) {
        const delSet = new Set(Array.isArray(store.deletedAssignments) ? store.deletedAssignments : []);
        storeToDelete.forEach(a => delSet.add(`${String(a.student || "").toLowerCase()}___${a.subject || ""}___${a.title || ""}___${a.due || ""}`));
        store.deletedAssignments = Array.from(delSet);
        store.assignments = storeAsgns.filter(a => !matchesClear(a));
        store.markModified("deletedAssignments");
        store.markModified("assignments");
        try {
          await store.save(session ? { session } : {});
        } catch (storeErr) {
          if (!session && dbToDelete.length > 0) {
            try { await Assignment.insertMany(dbToDelete, { ordered: false }); } catch (_) {}
          }
          throw storeErr;
        }
      }

      const deletedIds = Array.from(new Set(
        [...dbToDelete, ...storeToDelete]
          .map(d => String(d.assignmentId || d.id || "").trim())
          .filter(Boolean)
      ));
      return { earlyResponse: null, deletedCount: Math.max(dbToDelete.length, storeToDelete.length), deletedIds, academicYear: cleanYear };
    });

    if (outcome?.earlyResponse) {
      return res.status(outcome.earlyResponse.status).json(outcome.earlyResponse.body);
    }
    fileSyncService.triggerSync();
    return res.json({ success: true, message: "Assignments cleared.", deletedCount: outcome.deletedCount, deletedIds: outcome.deletedIds || [], academicYear: outcome.academicYear });
  } catch (err) {
    console.error("Bulk clear assignments error:", err);
    return res.status(500).json({ success: false, message: "Failed to clear assignments." });
  }
});

// 5. Delete Single Scoped Assignment
app.delete("/api/academic/assignments/:id", rateLimitExpensive, requireAuth(["faculty", "admin"]), async (req, res) => {
  try {
    if (hasMongoOperators(req.body) || hasMongoOperators(req.query)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }
    const targetId = req.params?.id ? stripHtmlTags(decodeURIComponent(String(req.params.id))).trim() : "";
    if (!targetId) {
      return res.status(400).json({ success: false, message: "Assignment ID is required." });
    }
    const targetStudent = req.query?.student ? stripHtmlTags(String(req.query.student)).trim().toLowerCase() : "";

    const outcome = await runScopedYearWrite(async (session) => {
      const yrRes = await resolveScopedOperationalYear(req, session, "Assignment deletion");
      if (!yrRes.valid) return { earlyResponse: { status: yrRes.status, body: { success: false, code: yrRes.code, message: yrRes.message } } };
      const cleanYear = yrRes.academicYear;

      const [dbHits, store] = await Promise.all([
        Assignment.find({ $or: [{ assignmentId: targetId }, { id: targetId }] }).setOptions(session ? { session } : {}).lean(),
        AcademicStore.findOne({ storeKey: "default_academic_store" }).setOptions(session ? { session } : {})
      ]);
      const storeAsgns = Array.isArray(store?.assignments) ? store.assignments : [];
      const storeHits = storeAsgns.filter(a => a && ((a.assignmentId === targetId || a.id === targetId) && (!targetStudent || String(a.student || "").toLowerCase() === targetStudent)));

      const allHits = [...dbHits, ...storeHits];
      if (allHits.length === 0) {
        return { earlyResponse: { status: 404, body: { success: false, code: "ASSIGNMENT_NOT_FOUND", message: "Assignment not found." } } };
      }
      if (allHits.some(m => !m.academicYear || !areAcademicYearsEqual(m.academicYear, cleanYear))) {
        return { earlyResponse: { status: 409, body: { success: false, code: "IMMUTABLE_RECORD", message: "Assignment deletion rejected: Unversioned or cross-year assignment is immutable." } } };
      }

      if (req.user.role === "faculty") {
        for (const m of allHits) {
          let effDiv = m.targetDivision || m.division || "";
          let effSem = m.semester || getSubjectSemester(m.subject) || "";
          if (m.student && String(m.student).trim().toLowerCase() !== "all") {
            const stuDoc = await User.findOne({ role: "student", usernameLower: String(m.student).trim().toLowerCase() })
              .select("username division semester courseYear academicYear officialPlacement placementState")
              .setOptions(session ? { session } : {})
              .lean();
            const stuScope = stuDoc ? placementService.resolveAuthoritativeStudentScope(stuDoc) : null;
            if (!stuScope || !stuScope.isVerifiedOfficial) {
              return { earlyResponse: { status: 403, body: { success: false, code: "OFFICIAL_PLACEMENT_REQUIRED", message: `Student '${m.student}' does not have verified official placement.` } } };
            }
            effDiv = stuScope.division;
            effSem = stuScope.semester;
          }
          const authCheck = validateFacultyAttendanceAuthorization(req.user, m.subject, effDiv, effSem, cleanYear);
          if (!authCheck.authorized) {
            return { earlyResponse: { status: 403, body: { success: false, code: authCheck.code || "FACULTY_UNAUTHORIZED", message: authCheck.reason } } };
          }
          const owner = String(m.facultyUsername || m.authorUsername || m.createdBy || "").trim().toLowerCase();
          if (!owner || owner !== req.user.username.toLowerCase()) {
            return { earlyResponse: { status: 403, body: { success: false, code: "FACULTY_UNAUTHORIZED", message: "Forbidden: Faculty cannot delete assignments created by other faculty or lacking authorship metadata." } } };
          }
        }
      }

      if (dbHits.length > 0) {
        await Assignment.deleteMany({ academicYear: cleanYear, _id: { $in: dbHits.map(d => d._id) } }, session ? { session } : {});
      }
      if (store && storeHits.length > 0) {
        const hitSet = new Set(storeHits);
        const delSet = new Set(Array.isArray(store.deletedAssignments) ? store.deletedAssignments : []);
        storeHits.forEach(a => delSet.add(`${String(a.student || "").toLowerCase()}___${a.subject || ""}___${a.title || ""}___${a.due || ""}`));
        store.deletedAssignments = Array.from(delSet);
        store.assignments = storeAsgns.filter(a => !hitSet.has(a));
        store.markModified("deletedAssignments");
        store.markModified("assignments");
        try {
          await store.save(session ? { session } : {});
        } catch (storeErr) {
          if (!session && dbHits.length > 0) {
            try { await Assignment.insertMany(dbHits, { ordered: false }); } catch (_) {}
          }
          throw storeErr;
        }
      }

      return { earlyResponse: null, academicYear: cleanYear };
    });

    if (outcome?.earlyResponse) {
      return res.status(outcome.earlyResponse.status).json(outcome.earlyResponse.body);
    }
    fileSyncService.triggerSync();
    return res.json({ success: true, message: "Assignment deleted.", academicYear: outcome.academicYear });
  } catch (err) {
    console.error("Delete assignment error:", err);
    return res.status(500).json({ success: false, message: "Failed to delete assignment." });
  }
});

// 6. Scoped Study Notes Create / Update & Delete
app.post("/api/academic/notes", rateLimitExpensive, requireAuth(["faculty", "admin"]), scopedUploadJsonParser, async (req, res) => {
  const writtenAttachmentPaths = [];
  try {
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }
    const allowCheck = rejectUnexpectedKeys(
      req.body,
      ["id", "noteId", "subject", "title", "division", "semester", "fileName", "fileData", "date", "academicYear"],
      "study note"
    );
    if (!allowCheck.valid) {
      return res.status(allowCheck.status).json({ success: false, code: allowCheck.code, message: allowCheck.message });
    }

    const cleanSub = req.body.subject && typeof req.body.subject === "string" ? stripHtmlTags(req.body.subject).trim() : "";
    const cleanTitle = req.body.title && typeof req.body.title === "string" ? stripHtmlTags(req.body.title).trim() : "";
    const cleanDiv = req.body.division && typeof req.body.division === "string" ? stripHtmlTags(req.body.division).trim() : "";
    if (!cleanSub || !cleanTitle) {
      return res.status(400).json({ success: false, code: "INVALID_NOTE", message: "Subject and note title are required." });
    }

    const cleanFileName = req.body.fileName ? stripHtmlTags(String(req.body.fileName)).trim() : "";
    const cleanDate = req.body.date ? stripHtmlTags(String(req.body.date)).trim() : new Date().toISOString().slice(0, 10);
    const explicitId = req.body.id ? stripHtmlTags(String(req.body.id)).trim() : (req.body.noteId ? stripHtmlTags(String(req.body.noteId)).trim() : "");

    const outcome = await runScopedYearWrite(async (session) => {
      const yrRes = await resolveScopedOperationalYear(req, session, "Study note save");
      if (!yrRes.valid) return { earlyResponse: { status: yrRes.status, body: { success: false, code: yrRes.code, message: yrRes.message } } };
      const cleanYear = yrRes.academicYear;

      const hasVersionedAllocs = req.user.role === "faculty" && Array.isArray(req.user.facultyAllocations) && req.user.facultyAllocations.length > 0;
      const resolvedSem = req.body.semester ? stripHtmlTags(String(req.body.semester)).trim() : (!hasVersionedAllocs ? (getSubjectSemester(cleanSub) || "") : "");

      if (req.user.role === "faculty") {
        const authCheck = validateFacultyAttendanceAuthorization(req.user, cleanSub, cleanDiv, resolvedSem, cleanYear);
        if (!authCheck.authorized) {
          return { earlyResponse: { status: 403, body: { success: false, code: authCheck.code || "FACULTY_UNAUTHORIZED", message: authCheck.reason } } };
        }
      }

      const rawId = explicitId || `note_${Date.now()}`;
      const detId = getDeterministicNoteId({ id: rawId, noteId: rawId, subject: cleanSub, title: cleanTitle, division: cleanDiv }, 0);
      const [existingDb, existingStore] = await Promise.all([
        Note.findOne({ $or: [{ noteId: detId }, { id: rawId }] }).setOptions(session ? { session } : {}).lean(),
        AcademicStore.findOne({ storeKey: "default_academic_store" }).setOptions(session ? { session } : {})
      ]);
      const store = getOrCreateDefaultStore(existingStore, cleanYear);
      const storeNotes = Array.isArray(store.notes) ? [...store.notes] : [];
      const storeIdx = storeNotes.findIndex(n => n && (n.id === rawId || n.noteId === detId));
      const existingMatches = [existingDb, storeIdx >= 0 ? storeNotes[storeIdx] : null].filter(Boolean);

      for (const ex of existingMatches) {
        const exYear = String(ex.academicYear || "").trim();
        if (!exYear || !areAcademicYearsEqual(exYear, cleanYear)) {
          return { earlyResponse: { status: 409, body: { success: false, code: "IMMUTABLE_RECORD", message: `Study note '${detId}' cannot overwrite ${exYear || "unversioned"} historical record.` } } };
        }
        if (req.user.role === "faculty") {
          const owner = String(ex.uploadedBy || ex.authorUsername || "").trim().toLowerCase();
          if (!owner || owner !== req.user.username.toLowerCase()) {
            return { earlyResponse: { status: 403, body: { success: false, code: "FACULTY_UNAUTHORIZED", message: "Forbidden: Faculty cannot overwrite notes uploaded by other faculty." } } };
          }
        }
      }

      const attCheck = validateIncomingAttachmentField(req.body.fileData, cleanFileName, { maxBytes: MAX_SCOPED_ATTACHMENT_BYTES });
      if (!attCheck.valid) {
        return { earlyResponse: { status: attCheck.status, body: { success: false, code: attCheck.code, message: attCheck.message } } };
      }
      const preparedAtt = attCheck.prepared;
      const storedFileData = attCheck.fileData;
      const finalFileName = attCheck.fileName;

      const cleanNote = {
        id: rawId,
        noteId: detId,
        subject: cleanSub,
        semester: resolvedSem || getSubjectSemester(cleanSub) || "",
        title: cleanTitle,
        division: cleanDiv,
        fileName: finalFileName,
        fileData: storedFileData,
        ...(preparedAtt ? { attachmentPath: preparedAtt.filename } : {}),
        uploadedBy: req.user.username,
        authorUsername: req.user.username,
        uploadedByName: stripHtmlTags(req.user.name || req.user.username),
        date: cleanDate,
        academicYear: cleanYear
      };

      if (preparedAtt) {
        fs.writeFileSync(preparedAtt.filePath, preparedAtt.buffer);
        writtenAttachmentPaths.push(preparedAtt.filePath);
      }

      const dbRes = await Note.findOneAndUpdate(
        { noteId: detId, academicYear: cleanYear },
        { $set: cleanNote },
        { upsert: true, returnDocument: "after", ...(session ? { session } : {}) }
      );

      if (storeIdx >= 0) {
        storeNotes[storeIdx] = cleanNote;
      } else {
        storeNotes.unshift(cleanNote);
      }
      store.notes = storeNotes;
      store.markModified("notes");

      try {
        await store.save(session ? { session } : {});
      } catch (storeErr) {
        if (!session) {
          try {
            if (existingDb) {
              const clone = { ...existingDb };
              delete clone._id;
              await Note.replaceOne({ _id: existingDb._id }, clone);
            } else if (dbRes?._id) {
              await Note.deleteOne({ _id: dbRes._id });
            }
          } catch (_) {}
        }
        throw storeErr;
      }

      return { earlyResponse: null, note: cleanNote, isNew: existingMatches.length === 0, academicYear: cleanYear };
    });

    if (outcome?.earlyResponse) {
      cleanupAttachmentFiles(writtenAttachmentPaths);
      return res.status(outcome.earlyResponse.status).json(outcome.earlyResponse.body);
    }

    if (outcome.isNew) {
      pushService.notifyNote(outcome.note).catch(err => console.warn("[WebPush] Notes push error:", err.message));
    }
    fileSyncService.triggerSync();
    return res.json({ success: true, message: "Study notes saved successfully.", note: outcome.note, academicYear: outcome.academicYear });
  } catch (err) {
    cleanupAttachmentFiles(writtenAttachmentPaths);
    console.error("Save note error:", err);
    return res.status(500).json({ success: false, message: "Failed to save study notes." });
  }
});

app.delete("/api/academic/notes/:id", rateLimitExpensive, requireAuth(["faculty", "admin"]), async (req, res) => {
  try {
    if (hasMongoOperators(req.body) || hasMongoOperators(req.query)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }
    const delId = req.params?.id ? stripHtmlTags(decodeURIComponent(String(req.params.id))).trim() : "";
    if (!delId) return res.status(400).json({ success: false, message: "Note ID is required." });

    const outcome = await runScopedYearWrite(async (session) => {
      const yrRes = await resolveScopedOperationalYear(req, session, "Study note deletion");
      if (!yrRes.valid) return { earlyResponse: { status: yrRes.status, body: { success: false, code: yrRes.code, message: yrRes.message } } };
      const cleanYear = yrRes.academicYear;

      const [dbHits, store] = await Promise.all([
        Note.find({ $or: [{ noteId: delId }, { id: delId }] }).setOptions(session ? { session } : {}).lean(),
        AcademicStore.findOne({ storeKey: "default_academic_store" }).setOptions(session ? { session } : {})
      ]);
      const storeNotes = Array.isArray(store?.notes) ? store.notes : [];
      const storeHits = storeNotes.filter(n => n && (n.id === delId || n.noteId === delId));
      const allHits = [...dbHits, ...storeHits];

      if (allHits.length === 0) {
        return { earlyResponse: { status: 404, body: { success: false, code: "NOTE_NOT_FOUND", message: "Study note not found." } } };
      }
      if (allHits.some(m => !m.academicYear || !areAcademicYearsEqual(m.academicYear, cleanYear))) {
        return { earlyResponse: { status: 409, body: { success: false, code: "IMMUTABLE_RECORD", message: "Note deletion rejected: Unversioned or cross-year note is immutable." } } };
      }
      if (req.user.role === "faculty") {
        for (const m of allHits) {
          const effSem = m.semester || getSubjectSemester(m.subject) || "";
          const authCheck = validateFacultyAttendanceAuthorization(req.user, m.subject, m.division || "", effSem, cleanYear);
          if (!authCheck.authorized) {
            return { earlyResponse: { status: 403, body: { success: false, code: authCheck.code || "FACULTY_UNAUTHORIZED", message: authCheck.reason } } };
          }
          const owner = String(m.uploadedBy || m.authorUsername || "").trim().toLowerCase();
          if (!owner || owner !== req.user.username.toLowerCase()) {
            return { earlyResponse: { status: 403, body: { success: false, code: "FACULTY_UNAUTHORIZED", message: "Forbidden: Faculty cannot delete notes uploaded by other faculty." } } };
          }
        }
      }

      if (dbHits.length > 0) {
        await Note.deleteMany({ academicYear: cleanYear, _id: { $in: dbHits.map(d => d._id) } }, session ? { session } : {});
      }
      if (store && storeHits.length > 0) {
        store.notes = storeNotes.filter(n => !(n && (n.id === delId || n.noteId === delId)));
        store.markModified("notes");
        try {
          await store.save(session ? { session } : {});
        } catch (storeErr) {
          if (!session && dbHits.length > 0) {
            try { await Note.insertMany(dbHits, { ordered: false }); } catch (_) {}
          }
          throw storeErr;
        }
      }
      return { earlyResponse: null, academicYear: cleanYear };
    });

    if (outcome?.earlyResponse) {
      return res.status(outcome.earlyResponse.status).json(outcome.earlyResponse.body);
    }
    fileSyncService.triggerSync();
    return res.json({ success: true, message: "Study note deleted.", academicYear: outcome.academicYear });
  } catch (err) {
    console.error("Delete note error:", err);
    return res.status(500).json({ success: false, message: "Failed to delete study note." });
  }
});

// 7. Notices Feature Retired — Return 410 Gone for all methods without executing old notice logic
const retiredNoticesHandler = (req, res) => {
  return res.status(410).json({
    success: false,
    code: "FEATURE_RETIRED",
    message: "The Notices module has been retired and is no longer available."
  });
};
app.all("/api/academic/notices", retiredNoticesHandler);
app.all("/api/academic/notices/:id", retiredNoticesHandler);

// --- Administrator Academic Divisions Cascade Synchronization (Year-Scoped & Lifecycle-Fenced) ---
app.post("/api/academic/divisions/cascade", rateLimitExpensive, requireAuth(["admin"]), async (req, res) => {
  try {
    if (hasMongoOperators(req.body)) {
      return res.status(400).json({ success: false, message: "MongoDB operators are not permitted." });
    }

    const { action, courseYear, oldDivision, newDivision, fallbackDivision, academicYear } = req.body || {};
    if (typeof academicYear !== "string" || !stripHtmlTags(academicYear).trim()) {
      return res.status(400).json({
        success: false,
        code: "ACADEMIC_YEAR_REQUIRED",
        message: "Division cascade rejected: Explicit operational 'academicYear' is required."
      });
    }
    const requestedYear = stripHtmlTags(academicYear).trim();

    if (!action || !["add", "rename", "delete"].includes(action)) {
      return res.status(400).json({ success: false, message: "Invalid action. Allowed values: 'add', 'rename', 'delete'." });
    }

    const yr = stripHtmlTags(String(courseYear || "1st Year")).trim();
    const validYears = ["1st Year", "2nd Year", "3rd Year", "All Years"];
    if (!validYears.includes(yr)) {
      return res.status(400).json({ success: false, message: "Invalid course year." });
    }

    const targetYears = yr === "All Years" ? ["1st Year", "2nd Year", "3rd Year"] : [yr];
    const yearSemestersMap = {
      "1st Year": ["1st Semester", "2nd Semester"],
      "2nd Year": ["3rd Semester", "4th Semester"],
      "3rd Year": ["5th Semester", "6th Semester"]
    };
    const targetSemesters = targetYears.flatMap(y => yearSemestersMap[y] || []);

    const cleanOldDiv = oldDivision ? stripHtmlTags(String(oldDivision)).trim() : "";
    const cleanNewDiv = newDivision ? stripHtmlTags(String(newDivision)).trim() : "";
    const cleanFallback = fallbackDivision ? stripHtmlTags(String(fallbackDivision)).trim() : "";

    if (action === "add" && !cleanNewDiv) {
      return res.status(400).json({ success: false, message: "New division name is required." });
    }
    if (action === "rename" && (!cleanOldDiv || !cleanNewDiv)) {
      return res.status(400).json({ success: false, message: "Old division and new division names are required." });
    }
    if (action === "delete" && !cleanOldDiv) {
      return res.status(400).json({ success: false, message: "Division to delete is required." });
    }

    const isRecordInCourseYearScope = (rec, { isNotice = false } = {}) => {
      if (!rec || typeof rec !== "object") return false;
      if (yr === "All Years") return true;
      if (isNotice) {
        const sem = String(rec.targetSemester || "").trim().toLowerCase();
        return Boolean(sem && targetSemesters.some(ts => ts.toLowerCase() === sem));
      }
      if (rec.courseYear && typeof rec.courseYear === "string" && rec.courseYear.trim()) {
        return targetYears.some(ty => ty.toLowerCase() === rec.courseYear.trim().toLowerCase());
      }
      if (rec.semester && typeof rec.semester === "string" && rec.semester.trim()) {
        return targetSemesters.some(ts => ts.toLowerCase() === rec.semester.trim().toLowerCase());
      }
      const subSem = getSubjectSemester(rec.subject);
      return Boolean(subSem && targetSemesters.some(ts => ts.toLowerCase() === subSem.toLowerCase()));
    };

    const executeCascade = async (session = null) => {
      const yearCheck = await validateAcademicYearOperationalForWrite(requestedYear, {
        session,
        bumpEpoch: Boolean(session),
        actionLabel: "Division cascade"
      });
      if (!yearCheck.valid) {
        return {
          earlyResponse: {
            status: yearCheck.status,
            body: { success: false, code: yearCheck.code, message: yearCheck.message }
          }
        };
      }
      const cleanYear = yearCheck.academicYear;
      const yearVariants = getAcademicYearQueryVariants(cleanYear);
      const yearFilter = yearVariants.length > 0 ? { $in: yearVariants } : cleanYear;
      const writeOpts = session ? { session } : {};

      // ADI-02: Keep active students' User.division and User.officialPlacement.division synchronized with ledger events inside transaction
      const cascadeActiveStudentsDivision = async (oldDivRegex, targetDiv, actionLabel) => {
        const affectedStudents = await User.find({
          role: "student",
          $and: [
            ACTIVE_STATUS_FILTER,
            {
              $or: [
                { academicYear: yearFilter },
                { "officialPlacement.academicYear": yearFilter }
              ]
            },
            {
              $or: [
                { division: oldDivRegex },
                { "officialPlacement.division": oldDivRegex }
              ]
            },
            {
              $or: [
                { courseYear: { $in: targetYears } },
                { semester: { $in: targetSemesters } },
                { "officialPlacement.courseYear": { $in: targetYears } },
                { "officialPlacement.semester": { $in: targetSemesters } }
              ]
            }
          ]
        }).setOptions(writeOpts);

        const cascadeNow = new Date();
        const actorRole = placementService.isDesignatedHeadAdmin(req.user) ? "head_admin" : "admin";

        for (const stu of affectedStudents) {
          const prevEditableDiv = String(stu.division || "").trim();
          const prevOfficial = placementService.normalizeOfficialPlacement(stu);
          const matchesEditableScope =
            Boolean(stu.academicYear && areAcademicYearsEqual(stu.academicYear, cleanYear)) &&
            oldDivRegex.test(prevEditableDiv) &&
            (yr === "All Years" || targetYears.includes(stu.courseYear) || targetSemesters.includes(stu.semester));
          const matchesOfficialScope =
            Boolean(prevOfficial.academicYear && areAcademicYearsEqual(prevOfficial.academicYear, cleanYear)) &&
            oldDivRegex.test(prevOfficial.division) &&
            (yr === "All Years" || targetYears.includes(prevOfficial.courseYear) || targetSemesters.includes(prevOfficial.semester));

          if (!matchesEditableScope && !matchesOfficialScope) continue;

          const setObj = {};
          let nextOfficial = prevOfficial;
          if (matchesEditableScope) {
            setObj.division = targetDiv;
            stu.division = targetDiv;
          }
          if (matchesOfficialScope) {
            nextOfficial = {
              courseYear: prevOfficial.courseYear,
              semester: prevOfficial.semester,
              division: targetDiv,
              academicYear: prevOfficial.academicYear,
              updatedAt: cascadeNow,
              updatedBy: req.user.username,
              source: prevOfficial.source
            };
            setObj.officialPlacement = nextOfficial;
            stu.officialPlacement = nextOfficial;
          }
          const nextComparison = placementService.compareStudentPlacement(stu);
          setObj.placementState = nextComparison.placementState;

          const expectedV = typeof stu.__v === "number" ? stu.__v : 0;
          const updatedStu = await User.findOneAndUpdate(
            { _id: stu._id, role: "student", __v: expectedV },
            { $set: setObj, $inc: { __v: 1 } },
            { returnDocument: "after", runValidators: true, ...writeOpts }
          );
          if (!updatedStu) {
            const conflictErr = new Error(`Concurrent modification on student '${stu.username}' during division ${actionLabel}. Please retry.`);
            conflictErr.status = 409;
            conflictErr.code = "CONCURRENT_PLACEMENT_CONFLICT";
            throw conflictErr;
          }

          if (matchesOfficialScope) {
            await placementService.recordLifecycleLedgerEvent(
              {
                studentId: updatedStu.id,
                studentUsername: updatedStu.username,
                eventType: "placement_reconciliation",
                previousPlacement: prevOfficial,
                newPlacement: nextOfficial,
                previousStatus: getEffectiveAccountStatus(updatedStu),
                newStatus: getEffectiveAccountStatus(updatedStu),
                actorUsername: req.user.username,
                actorRole,
                eventAt: cascadeNow,
                operationRef: `division_cascade:${actionLabel}:${cleanYear}`,
                reason: `Division ${actionLabel}: ${cleanOldDiv} -> ${targetDiv}`,
                metadata: { action: actionLabel, courseYear: yr, oldDivision: cleanOldDiv, newDivision: targetDiv }
              },
              writeOpts
            );
          }
        }
      };

      let store = await AcademicStore.findOne({ storeKey: "default_academic_store" })
        .setOptions(writeOpts);
      if (!store) {
        store = new AcademicStore({
          storeKey: "default_academic_store",
          activeAcademicYear: cleanYear
        });
      }
      const currentDivs = normalizeStoreDivisions(store.divisions);

      if (action === "add") {
        targetYears.forEach(y => {
          if (!Array.isArray(currentDivs[y])) currentDivs[y] = ["Div A", "Div B"];
          if (!currentDivs[y].some(d => d.toLowerCase() === cleanNewDiv.toLowerCase())) {
            currentDivs[y].push(cleanNewDiv);
          }
        });
        store.divisions = currentDivs;
        store.markModified("divisions");
        await store.save(writeOpts);

        return {
          earlyResponse: null,
          status: 200,
          body: {
            success: true,
            academicYear: cleanYear,
            message: `Division '${cleanNewDiv}' added successfully.`,
            divisions: currentDivs
          }
        };
      }

      if (action === "rename") {
        if (cleanOldDiv.toLowerCase() === cleanNewDiv.toLowerCase()) {
          return {
            earlyResponse: null,
            status: 200,
            body: { success: true, academicYear: cleanYear, message: "Division name unchanged.", divisions: currentDivs }
          };
        }

        // 1. Update AcademicStore divisions
        targetYears.forEach(y => {
          if (Array.isArray(currentDivs[y])) {
            currentDivs[y] = currentDivs[y].map(d => d.toLowerCase() === cleanOldDiv.toLowerCase() ? cleanNewDiv : d);
          }
        });
        store.divisions = currentDivs;

        // 2. Cascade ONLY AcademicStore entries explicitly stamped with cleanYear AND matching target courseYear/semester
        const matchesYear = (entry) => entry && typeof entry.academicYear === "string" && areAcademicYearsEqual(entry.academicYear, cleanYear);

        if (Array.isArray(store.timetable)) {
          store.timetable.forEach(t => {
            if (matchesYear(t) && t.division && t.division.toLowerCase() === cleanOldDiv.toLowerCase() &&
                (yr === "All Years" || !t.semester || targetSemesters.includes(t.semester))) {
              t.division = cleanNewDiv;
            }
          });
          store.markModified("timetable");
        }
        if (Array.isArray(store.assignments)) {
          store.assignments.forEach(a => {
            if (matchesYear(a) && a.targetDivision && a.targetDivision.toLowerCase() === cleanOldDiv.toLowerCase() &&
                isRecordInCourseYearScope(a)) {
              a.targetDivision = cleanNewDiv;
            }
          });
          store.markModified("assignments");
        }
        if (Array.isArray(store.dailyAttendance)) {
          store.dailyAttendance.forEach(att => {
            if (matchesYear(att) && att.division && att.division.toLowerCase() === cleanOldDiv.toLowerCase() &&
                (yr === "All Years" || (att.courseYear && targetYears.includes(att.courseYear)) || (att.semester && targetSemesters.includes(att.semester)))) {
              att.division = cleanNewDiv;
            }
          });
          store.markModified("dailyAttendance");
        }
        if (Array.isArray(store.notes)) {
          store.notes.forEach(n => {
            if (matchesYear(n) && n.division && n.division.toLowerCase() === cleanOldDiv.toLowerCase() &&
                isRecordInCourseYearScope(n)) {
              n.division = cleanNewDiv;
            }
          });
          store.markModified("notes");
        }
        if (Array.isArray(store.notices)) {
          store.notices.forEach(n => {
            if (matchesYear(n) && n.targetDivision && n.targetDivision.toLowerCase() === cleanOldDiv.toLowerCase() &&
                isRecordInCourseYearScope(n, { isNotice: true })) {
              n.targetDivision = cleanNewDiv;
            }
          });
          store.markModified("notices");
        }
        store.markModified("divisions");
        await store.save(writeOpts);

        const oldDivRegex = new RegExp(`^${escapeRegex(cleanOldDiv)}$`, "i");

        // 3. Cascade Active Students belonging strictly to cleanYear (keep officialPlacement in sync + append ledger event)
        await cascadeActiveStudentsDivision(oldDivRegex, cleanNewDiv, "rename");

        // 4. Cascade Faculty allocations scoped to cleanYear (never altering other-year or other-courseYear allocations)
        const facultyUsers = await User.find({ role: "faculty" }).setOptions(writeOpts);
        for (const fac of facultyUsers) {
          let changed = false;
          if (Array.isArray(fac.facultyAllocations) && fac.facultyAllocations.length > 0) {
            fac.facultyAllocations = fac.facultyAllocations.map(alloc => {
              if (!alloc || typeof alloc !== "object") return alloc;
              const allocYr = String(alloc.academicYear || alloc.yearCode || "").trim();
              if (areAcademicYearsEqual(allocYr, cleanYear) && alloc.division && String(alloc.division).toLowerCase() === cleanOldDiv.toLowerCase() &&
                  isRecordInCourseYearScope(alloc)) {
                changed = true;
                return { ...alloc, division: cleanNewDiv };
              }
              return alloc;
            });
            if (changed) fac.markModified("facultyAllocations");
          } else if (areAcademicYearsEqual(fac.academicYear, cleanYear)) {
            if (fac.division && fac.division.toLowerCase() === cleanOldDiv.toLowerCase()) {
              fac.division = cleanNewDiv;
              changed = true;
            }
            let subDivs = fac.subjectDivisions;
            if (subDivs instanceof Map) subDivs = Object.fromEntries(subDivs);
            if (subDivs && typeof subDivs === "object") {
              const updatedSubDivs = { ...subDivs };
              for (const [subKey, divVal] of Object.entries(subDivs)) {
                if (divVal && String(divVal).toLowerCase() === cleanOldDiv.toLowerCase()) {
                  updatedSubDivs[subKey] = cleanNewDiv;
                  changed = true;
                }
              }
              if (changed) {
                fac.subjectDivisions = updatedSubDivs;
                fac.markModified("subjectDivisions");
              }
            }
          }
          if (changed) {
            await fac.save(writeOpts);
          }
        }

        // 5-7. Year-scoped & courseYear-scoped collection updates
        await Timetable.updateMany(
          { academicYear: yearFilter, semester: { $in: targetSemesters }, division: oldDivRegex },
          { $set: { division: cleanNewDiv } },
          writeOpts
        );
        await Attendance.updateMany(
          {
            academicYear: yearFilter,
            division: oldDivRegex,
            $or: [{ courseYear: { $in: targetYears } }, { semester: { $in: targetSemesters } }]
          },
          { $set: { division: cleanNewDiv } },
          writeOpts
        );

        const candidateAsgns = await Assignment.find({ academicYear: yearFilter, targetDivision: oldDivRegex })
          .setOptions(writeOpts).select("_id subject courseYear semester").lean();
        const asgnIdsToRename = candidateAsgns.filter(a => isRecordInCourseYearScope(a)).map(a => a._id);
        if (asgnIdsToRename.length > 0) {
          await Assignment.updateMany({ _id: { $in: asgnIdsToRename }, academicYear: yearFilter }, { $set: { targetDivision: cleanNewDiv } }, writeOpts);
        }

        const candidateNotes = await Note.find({ academicYear: yearFilter, division: oldDivRegex })
          .setOptions(writeOpts).select("_id subject courseYear semester").lean();
        const noteIdsToRename = candidateNotes.filter(n => isRecordInCourseYearScope(n)).map(n => n._id);
        if (noteIdsToRename.length > 0) {
          await Note.updateMany({ _id: { $in: noteIdsToRename }, academicYear: yearFilter }, { $set: { division: cleanNewDiv } }, writeOpts);
        }

        const candidateNotices = await Notice.find({ academicYear: yearFilter, targetDivision: oldDivRegex })
          .setOptions(writeOpts).select("_id targetSemester").lean();
        const noticeIdsToRename = candidateNotices.filter(n => isRecordInCourseYearScope(n, { isNotice: true })).map(n => n._id);
        if (noticeIdsToRename.length > 0) {
          await Notice.updateMany({ _id: { $in: noticeIdsToRename }, academicYear: yearFilter }, { $set: { targetDivision: cleanNewDiv } }, writeOpts);
        }

        return {
          earlyResponse: null,
          status: 200,
          body: {
            success: true,
            academicYear: cleanYear,
            message: `Division '${cleanOldDiv}' renamed to '${cleanNewDiv}' cleanly within academic year '${cleanYear}'.`,
            divisions: currentDivs
          }
        };
      }

      // action === "delete"
      for (const y of targetYears) {
        const remaining = (currentDivs[y] || []).filter(d => d.toLowerCase() !== cleanOldDiv.toLowerCase());
        if (remaining.length === 0) {
          return {
            earlyResponse: {
              status: 400,
              body: {
                success: false,
                message: `Cannot delete division: At least one division must remain configured for ${y}.`
              }
            }
          };
        }
      }

      const effectiveFallback = cleanFallback || targetYears.map(y => currentDivs[y].find(d => d.toLowerCase() !== cleanOldDiv.toLowerCase()))[0] || "Div A";

      // 1. Update AcademicStore divisions
      targetYears.forEach(y => {
        if (Array.isArray(currentDivs[y])) {
          currentDivs[y] = currentDivs[y].filter(d => d.toLowerCase() !== cleanOldDiv.toLowerCase());
        }
      });
      store.divisions = currentDivs;

      // 2. Cascade ONLY AcademicStore entries belonging strictly to cleanYear & matching courseYear/semester
      const matchesYearDel = (entry) => entry && typeof entry.academicYear === "string" && areAcademicYearsEqual(entry.academicYear, cleanYear);

      if (Array.isArray(store.timetable)) {
        store.timetable = store.timetable.map(t => {
          if (matchesYearDel(t) && t.division && t.division.toLowerCase() === cleanOldDiv.toLowerCase() &&
              (yr === "All Years" || !t.semester || targetSemesters.includes(t.semester))) {
            return { ...t, division: effectiveFallback };
          }
          return t;
        });
        store.markModified("timetable");
      }
      if (Array.isArray(store.assignments)) {
        store.assignments.forEach(a => {
          if (matchesYearDel(a) && a.targetDivision && a.targetDivision.toLowerCase() === cleanOldDiv.toLowerCase() &&
              isRecordInCourseYearScope(a)) {
            a.targetDivision = "All Divisions";
          }
        });
        store.markModified("assignments");
      }
      if (Array.isArray(store.dailyAttendance)) {
        store.dailyAttendance.forEach(att => {
          if (matchesYearDel(att) && att.division && att.division.toLowerCase() === cleanOldDiv.toLowerCase() &&
              (yr === "All Years" || (att.courseYear && targetYears.includes(att.courseYear)) || (att.semester && targetSemesters.includes(att.semester)))) {
            att.division = effectiveFallback;
          }
        });
        store.markModified("dailyAttendance");
      }
      if (Array.isArray(store.notes)) {
        store.notes.forEach(n => {
          if (matchesYearDel(n) && n.division && n.division.toLowerCase() === cleanOldDiv.toLowerCase() &&
              isRecordInCourseYearScope(n)) {
            n.division = "All Divisions";
          }
        });
        store.markModified("notes");
      }
      if (Array.isArray(store.notices)) {
        store.notices.forEach(n => {
          if (matchesYearDel(n) && n.targetDivision && n.targetDivision.toLowerCase() === cleanOldDiv.toLowerCase() &&
              isRecordInCourseYearScope(n, { isNotice: true })) {
            n.targetDivision = "all";
          }
        });
        store.markModified("notices");
      }
      store.markModified("divisions");
      await store.save(writeOpts);

      const oldDivRegex = new RegExp(`^${escapeRegex(cleanOldDiv)}$`, "i");

      // 3. Cascade Active Students strictly in cleanYear (keep officialPlacement in sync + append ledger event)
      await cascadeActiveStudentsDivision(oldDivRegex, effectiveFallback, "delete");

      // 4. Cascade Faculty allocations scoped to cleanYear
      const facultyUsers = await User.find({ role: "faculty" }).setOptions(writeOpts);
      for (const fac of facultyUsers) {
        let changed = false;
        if (Array.isArray(fac.facultyAllocations) && fac.facultyAllocations.length > 0) {
          fac.facultyAllocations = fac.facultyAllocations.map(alloc => {
            if (!alloc || typeof alloc !== "object") return alloc;
            const allocYr = String(alloc.academicYear || alloc.yearCode || "").trim();
            if (areAcademicYearsEqual(allocYr, cleanYear) && alloc.division && String(alloc.division).toLowerCase() === cleanOldDiv.toLowerCase() &&
                isRecordInCourseYearScope(alloc)) {
              changed = true;
              return { ...alloc, division: effectiveFallback };
            }
            return alloc;
          });
          if (changed) fac.markModified("facultyAllocations");
        } else if (areAcademicYearsEqual(fac.academicYear, cleanYear)) {
          if (fac.division && fac.division.toLowerCase() === cleanOldDiv.toLowerCase()) {
            fac.division = effectiveFallback;
            changed = true;
          }
          let subDivs = fac.subjectDivisions;
          if (subDivs instanceof Map) subDivs = Object.fromEntries(subDivs);
          if (subDivs && typeof subDivs === "object") {
            const updatedSubDivs = { ...subDivs };
            for (const [subKey, divVal] of Object.entries(subDivs)) {
              if (divVal && String(divVal).toLowerCase() === cleanOldDiv.toLowerCase()) {
                updatedSubDivs[subKey] = effectiveFallback;
                changed = true;
              }
            }
            if (changed) {
              fac.subjectDivisions = updatedSubDivs;
              fac.markModified("subjectDivisions");
            }
          }
        }
        if (changed) {
          await fac.save(writeOpts);
        }
      }

      // 5. Year-scoped Timetable delete/reassign (never deletes or modifies historical years)
      for (const sem of targetSemesters) {
        const fallbackDoc = await Timetable.findOne({ academicYear: yearFilter, semester: sem, division: effectiveFallback })
          .setOptions(writeOpts);
        if (fallbackDoc) {
          await Timetable.deleteMany({ academicYear: yearFilter, semester: sem, division: oldDivRegex }, writeOpts);
        } else {
          await Timetable.updateMany(
            { academicYear: yearFilter, semester: sem, division: oldDivRegex },
            { $set: { division: effectiveFallback } },
            writeOpts
          );
        }
      }

      // 6-7. Year-scoped & courseYear-scoped collection reassignments
      await Attendance.updateMany(
        {
          academicYear: yearFilter,
          division: oldDivRegex,
          $or: [{ courseYear: { $in: targetYears } }, { semester: { $in: targetSemesters } }]
        },
        { $set: { division: effectiveFallback } },
        writeOpts
      );

      const candidateAsgnsDel = await Assignment.find({ academicYear: yearFilter, targetDivision: oldDivRegex })
        .setOptions(writeOpts).select("_id subject courseYear semester").lean();
      const asgnIdsToReassign = candidateAsgnsDel.filter(a => isRecordInCourseYearScope(a)).map(a => a._id);
      if (asgnIdsToReassign.length > 0) {
        await Assignment.updateMany({ _id: { $in: asgnIdsToReassign }, academicYear: yearFilter }, { $set: { targetDivision: "All Divisions" } }, writeOpts);
      }

      const candidateNotesDel = await Note.find({ academicYear: yearFilter, division: oldDivRegex })
        .setOptions(writeOpts).select("_id subject courseYear semester").lean();
      const noteIdsToReassign = candidateNotesDel.filter(n => isRecordInCourseYearScope(n)).map(n => n._id);
      if (noteIdsToReassign.length > 0) {
        await Note.updateMany({ _id: { $in: noteIdsToReassign }, academicYear: yearFilter }, { $set: { division: "All Divisions" } }, writeOpts);
      }

      const candidateNoticesDel = await Notice.find({ academicYear: yearFilter, targetDivision: oldDivRegex })
        .setOptions(writeOpts).select("_id targetSemester").lean();
      const noticeIdsToReassign = candidateNoticesDel.filter(n => isRecordInCourseYearScope(n, { isNotice: true })).map(n => n._id);
      if (noticeIdsToReassign.length > 0) {
        await Notice.updateMany({ _id: { $in: noticeIdsToReassign }, academicYear: yearFilter }, { $set: { targetDivision: "all" } }, writeOpts);
      }

      return {
        earlyResponse: null,
        status: 200,
        body: {
          success: true,
          academicYear: cleanYear,
          message: `Division '${cleanOldDiv}' deleted cleanly for academic year '${cleanYear}'; active-year records reassigned to '${effectiveFallback}'.`,
          divisions: currentDivs
        }
      };
    };

    const outcome = await academicYearService.runWithYearMutationGuard(async () => {
      if (academicYearService.isTransactionSupported()) {
        const session = await mongoose.startSession();
        let txResult = null;
        try {
          await session.withTransaction(async () => {
            txResult = null;
            txResult = await executeCascade(session);
          });
        } finally {
          await session.endSession();
        }
        return txResult;
      }

      // Standalone topology: validate year & inputs read-only first, then fail closed 503 BEFORE any persistent write
      const standaloneYearCheck = await validateAcademicYearOperationalForWrite(requestedYear, {
        session: null,
        bumpEpoch: false,
        actionLabel: "Division cascade"
      });
      if (!standaloneYearCheck.valid) {
        return {
          earlyResponse: {
            status: standaloneYearCheck.status,
            body: { success: false, code: standaloneYearCheck.code, message: standaloneYearCheck.message }
          }
        };
      }
      return {
        earlyResponse: {
          status: 503,
          body: {
            success: false,
            code: "TRANSACTIONS_REQUIRED",
            atomicTransactionsSupported: false,
            message: "Division cascade rejected: Multi-collection cascade requires a transaction-capable MongoDB deployment (replica set or sharded cluster)."
          }
        }
      };
    });

    if (outcome?.earlyResponse) {
      return res.status(outcome.earlyResponse.status).json(outcome.earlyResponse.body);
    }

    invalidateAcademicOverviewCache();
    fileSyncService.triggerSync();
    return res.status(outcome.status || 200).json(outcome.body);
  } catch (err) {
    console.error("Division cascade error:", err);
    res.status(500).json({ success: false, message: "Failed to cascade division change." });
  }
});

// ============================================================================
// COURSES & SYLLABUS MANAGEMENT API (Admin + Student/Faculty + PDF)
// ============================================================================

const COURSE_YEAR_METADATA = [
  {
    yearLevel: 1,
    yearTitle: "First Year BCA",
    semesterLabel: "Semester I & II",
    semesters: [1, 2],
    semester: 1
  },
  {
    yearLevel: 2,
    yearTitle: "Second Year BCA",
    semesterLabel: "Semester III & IV",
    semesters: [3, 4],
    semester: 2
  },
  {
    yearLevel: 3,
    yearTitle: "Third Year BCA",
    semesterLabel: "Semester V & VI",
    semesters: [5, 6],
    semester: 3
  }
];

function resolveYearLevel(param) {
  return extractYearLevel(param);
}

function formatSyllabus(doc) {
  if (!doc) return null;
  const size = Number(doc.fileSize || 0);
  let formattedSize = "0 B";
  if (size >= 1024 * 1024) {
    formattedSize = (size / (1024 * 1024)).toFixed(1) + " MB";
  } else if (size >= 1024) {
    formattedSize = Math.round(size / 1024) + " KB";
  } else {
    formattedSize = size + " B";
  }

  const courseMeta = COURSE_YEAR_METADATA.find(m => m.yearLevel === doc.yearLevel) || {};

  return {
    yearLevel: doc.yearLevel,
    yearTitle: doc.yearTitle || courseMeta.yearTitle || `Year ${doc.yearLevel} BCA`,
    academicYear: doc.academicYear || "",
    semesterLabel: doc.semesterLabel || courseMeta.semesterLabel || "",
    semesters: courseMeta.semesters || [],
    semester: doc.semester || doc.yearLevel,
    isUploaded: true,
    originalFilename: doc.originalFilename,
    fileSize: doc.fileSize,
    formattedSize,
    mimeType: doc.mimeType || "application/pdf",
    uploadedBy: doc.uploadedBy || "admin",
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt
  };
}

function unlinkSafeSyllabusFile(targetPath) {
  if (!targetPath) return;
  try {
    const resolved = path.resolve(targetPath);
    const baseDirWithSep = SYLLABUS_BASE_DIR.endsWith(path.sep) ? SYLLABUS_BASE_DIR : SYLLABUS_BASE_DIR + path.sep;
    if ((resolved === SYLLABUS_BASE_DIR || resolved.startsWith(baseDirWithSep)) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  } catch (err) {
    console.warn("Could not unlink syllabus file:", err.message);
  }
}

async function isSyllabusStoragePathReferenced(targetPath, excludeDocId = null) {
  if (!targetPath) return false;
  const resolved = path.resolve(targetPath);
  const query = excludeDocId ? { _id: { $ne: excludeDocId } } : {};
  const docs = await Syllabus.find(query).select("storagePath").lean();
  return docs.some(d => d && d.storagePath && path.resolve(d.storagePath) === resolved);
}

const SYLLABUS_FILE_CLEANUP_WARNING = "Previous syllabus file cleanup could not be completed and was logged for review.";

async function safelyUnlinkSyllabusIfUnreferenced(targetPath, excludeDocId = null) {
  if (!targetPath) return { removed: false, skippedReferenced: false, error: null };
  try {
    const resolved = path.resolve(targetPath);
    const baseDirWithSep = SYLLABUS_BASE_DIR.endsWith(path.sep) ? SYLLABUS_BASE_DIR : SYLLABUS_BASE_DIR + path.sep;
    if (resolved !== SYLLABUS_BASE_DIR && !resolved.startsWith(baseDirWithSep)) {
      console.warn("Skipped syllabus unlink: path outside syllabus storage directory.");
      return { removed: false, skippedReferenced: false, error: SYLLABUS_FILE_CLEANUP_WARNING };
    }
    if (await isSyllabusStoragePathReferenced(resolved, excludeDocId)) {
      return { removed: false, skippedReferenced: true, error: null };
    }
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
      return { removed: true, skippedReferenced: false, error: null };
    }
    return { removed: false, skippedReferenced: false, error: null };
  } catch (err) {
    console.warn("Could not unlink syllabus file:", err);
    return { removed: false, skippedReferenced: false, error: SYLLABUS_FILE_CLEANUP_WARNING };
  }
}

/**
 * Shared atomic persistence, rollback, and reference-checked cleanup for POST and PUT /api/syllabus.
 */
async function saveOrReplaceSyllabusDoc({ req, res, yearLevel, courseMeta, yrRes, uploadedFilePath, successVerb }) {
  const targetAcademicYear = yrRes.academicYear;
  const existing = await Syllabus.findOne({ yearLevel, academicYear: targetAcademicYear });
  const prevSnapshot = existing ? existing.toObject() : null;
  const wasNewDoc = !existing;
  let oldPathToDelete = null;
  let savedDoc = null;

  try {
    const payloadFields = {
      yearLevel,
      semester: yearLevel,
      yearTitle: courseMeta.yearTitle,
      academicYear: targetAcademicYear,
      academicYearId: yrRes.academicYearId,
      semesterLabel: courseMeta.semesterLabel,
      originalFilename: req.file.originalname,
      storedFilename: req.file.filename,
      storagePath: req.file.path,
      fileSize: req.file.size,
      mimeType: "application/pdf",
      uploadedBy: req.user.username || "admin",
      updatedAt: new Date()
    };

    if (existing) {
      oldPathToDelete = existing.storagePath;
      savedDoc = await Syllabus.findOneAndUpdate(
        {
          _id: existing._id,
          yearLevel,
          academicYear: targetAcademicYear,
          storedFilename: prevSnapshot.storedFilename
        },
        { $set: payloadFields },
        { returnDocument: "after", runValidators: true }
      );
      if (!savedDoc) {
        await safelyUnlinkSyllabusIfUnreferenced(uploadedFilePath);
        return res.status(409).json({
          success: false,
          code: "CONCURRENT_SYLLABUS_CONFLICT",
          message: "Syllabus record was modified or deleted concurrently. Please refresh and retry."
        });
      }
    } else {
      savedDoc = await Syllabus.create(payloadFields);
    }

    const formattedSyllabus = formatSyllabus(savedDoc);

    // Post-commit cleanup: only remove the displaced file if no other Syllabus document references it.
    // Disk unlink errors are logged without altering committed DB state or claiming rollback.
    let cleanupWarning = null;
    if (oldPathToDelete && path.resolve(oldPathToDelete) !== path.resolve(req.file.path)) {
      const cleanupRes = await safelyUnlinkSyllabusIfUnreferenced(oldPathToDelete, savedDoc._id);
      if (cleanupRes.error) cleanupWarning = cleanupRes.error;
    }

    fileSyncService.triggerSync();
    return res.status(200).json({
      success: true,
      message: `${courseMeta.yearTitle} syllabus ${successVerb} successfully.`,
      syllabus: formattedSyllabus,
      ...(cleanupWarning ? { fileCleanupWarning: cleanupWarning } : {})
    });
  } catch (dbWriteErr) {
    if (!savedDoc && dbWriteErr && dbWriteErr.code === 11000) {
      await safelyUnlinkSyllabusIfUnreferenced(uploadedFilePath);
      return res.status(409).json({
        success: false,
        code: "CONCURRENT_SYLLABUS_CONFLICT",
        message: "Syllabus record was created concurrently. Please refresh and retry."
      });
    }
    if (savedDoc) {
      try {
        if (wasNewDoc) {
          await Syllabus.deleteOne({ _id: savedDoc._id });
        } else if (prevSnapshot) {
          await Syllabus.replaceOne({ _id: prevSnapshot._id }, prevSnapshot);
        }
      } catch (rbErr) {
        console.error("Syllabus DB rollback error:", rbErr.message);
      }
    }
    throw dbWriteErr;
  }
}

async function resolveSyllabusAcademicYear(rawInput, hasExplicit, { rejectArchived = false } = {}) {
  if (hasExplicit) {
    if (typeof rawInput !== "string" || !stripHtmlTags(rawInput).trim()) {
      return { valid: false, status: 400, code: "ACADEMIC_YEAR_REQUIRED", message: "Academic year query or field cannot be empty." };
    }
    const cleanInput = stripHtmlTags(rawInput).trim();
    const yrDoc = await academicYearService.getAcademicYearByIdOrCode(cleanInput);
    if (!yrDoc) {
      return { valid: false, status: 400, code: "INVALID_ACADEMIC_YEAR", message: `Academic year '${cleanInput}' is not configured.` };
    }
    if (rejectArchived && yrDoc.status === "archived") {
      return { valid: false, status: 409, code: "ARCHIVED_ACADEMIC_YEAR", message: `Academic year '${yrDoc.yearCode}' is archived and read-only.` };
    }
    return { valid: true, academicYear: yrDoc.yearCode, academicYearId: yrDoc._id || null, yearDoc: yrDoc };
  }

  const activeDoc = await academicYearService.getActiveAcademicYear();
  if (!activeDoc || !activeDoc.yearCode) {
    return {
      valid: false,
      status: 400,
      code: "ACADEMIC_YEAR_REQUIRED",
      message: "An academic year must be specified or an active academic year must be configured."
    };
  }
  return { valid: true, academicYear: activeDoc.yearCode, academicYearId: activeDoc._id || null, yearDoc: activeDoc };
}

// GET /api/syllabus - Returns 3 year cards syllabus metadata dynamically scoped by academicYear
app.get("/api/syllabus", async (req, res) => {
  try {
    const hasYearQuery = Boolean(req.query && Object.prototype.hasOwnProperty.call(req.query, "academicYear"));
    let requestedYear = "";
    if (hasYearQuery) {
      if (typeof req.query.academicYear !== "string" || !stripHtmlTags(req.query.academicYear).trim()) {
        return res.status(400).json({ success: false, code: "ACADEMIC_YEAR_REQUIRED", message: "Invalid or empty academicYear query parameter." });
      }
      requestedYear = stripHtmlTags(req.query.academicYear).trim();
      const yrDoc = await academicYearService.getAcademicYearByIdOrCode(requestedYear);
      if (!yrDoc) {
        return res.status(400).json({ success: false, code: "INVALID_ACADEMIC_YEAR", message: `Academic year '${requestedYear}' is not configured.` });
      }
      requestedYear = yrDoc.yearCode;
    }
    const activeCode = await academicYearService.getActiveYearCode();
    const targetAcademicYear = requestedYear || activeCode || "";

    const query = {};
    if (targetAcademicYear) {
      query.academicYear = targetAcademicYear;
    }
    const docs = targetAcademicYear ? await Syllabus.find(query).lean() : [];
    const docMap = new Map();
    for (const d of docs) {
      docMap.set(d.yearLevel, d);
    }

    const syllabi = COURSE_YEAR_METADATA.map(meta => {
      const existing = docMap.get(meta.yearLevel);
      if (existing) {
        return {
          ...meta,
          academicYear: existing.academicYear || targetAcademicYear,
          ...formatSyllabus(existing)
        };
      }
      return {
        ...meta,
        academicYear: targetAcademicYear,
        isUploaded: false,
        originalFilename: null,
        fileSize: null,
        formattedSize: null,
        uploadedBy: null,
        createdAt: null,
        updatedAt: null
      };
    });

    res.json({
      success: true,
      maxFileSizeMb: SYLLABUS_MAX_FILE_SIZE_MB,
      syllabi,
      activeAcademicYear: activeCode,
      selectedAcademicYear: targetAcademicYear
    });
  } catch (error) {
    console.error("Fetch syllabi error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch syllabus data." });
  }
});

// GET /api/syllabus/:yearLevel - Returns single year syllabus metadata scoped by academicYear
app.get("/api/syllabus/:yearLevel", requireAuth(), async (req, res) => {
  try {
    const yearLevel = resolveYearLevel(req.params.yearLevel);
    if (!yearLevel) {
      return res.status(400).json({ success: false, message: "Invalid year level. Must be 1 (First Year), 2 (Second Year), or 3 (Third Year)." });
    }

    const hasYearQuery = Boolean(req.query && Object.prototype.hasOwnProperty.call(req.query, "academicYear"));
    const yrRes = await resolveSyllabusAcademicYear(req.query ? req.query.academicYear : undefined, hasYearQuery);
    if (!yrRes.valid) {
      return res.status(yrRes.status).json({ success: false, code: yrRes.code, message: yrRes.message });
    }

    const doc = await Syllabus.findOne({ yearLevel, academicYear: yrRes.academicYear }).lean();
    if (!doc) {
      return res.status(404).json({ success: false, message: `Syllabus not found for Year ${yearLevel} in academic year ${yrRes.academicYear}.` });
    }

    res.json({
      success: true,
      syllabus: formatSyllabus(doc)
    });
  } catch (error) {
    console.error("Fetch single syllabus error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch syllabus." });
  }
});

// GET /api/syllabus/:yearLevel/download - Authenticated safe streaming of syllabus PDF scoped by academicYear
app.get("/api/syllabus/:yearLevel/download", requireAuth(), async (req, res) => {
  try {
    const yearLevel = resolveYearLevel(req.params.yearLevel);
    if (!yearLevel) {
      return res.status(400).json({ success: false, message: "Invalid year level. Must be 1 (First Year), 2 (Second Year), or 3 (Third Year)." });
    }

    const hasYearQuery = Boolean(req.query && Object.prototype.hasOwnProperty.call(req.query, "academicYear"));
    const yrRes = await resolveSyllabusAcademicYear(req.query ? req.query.academicYear : undefined, hasYearQuery);
    if (!yrRes.valid) {
      return res.status(yrRes.status).json({ success: false, code: yrRes.code, message: yrRes.message });
    }

    const doc = await Syllabus.findOne({ yearLevel, academicYear: yrRes.academicYear }).lean();
    if (!doc) {
      return res.status(404).json({ success: false, message: `Syllabus not found for Year ${yearLevel} in academic year ${yrRes.academicYear}.` });
    }

    const resolved = path.resolve(doc.storagePath);
    const baseDirWithSep = SYLLABUS_BASE_DIR.endsWith(path.sep) ? SYLLABUS_BASE_DIR : SYLLABUS_BASE_DIR + path.sep;
    if (resolved !== SYLLABUS_BASE_DIR && !resolved.startsWith(baseDirWithSep)) {
      return res.status(403).json({ success: false, message: "Access forbidden: Invalid storage path." });
    }

    if (!fs.existsSync(resolved)) {
      return res.status(404).json({ success: false, message: "Syllabus file is missing from server storage." });
    }

    const stat = await fs.promises.stat(resolved);

    const safeFilename = (doc.originalFilename || `BCA_Year_${yearLevel}_Syllabus.pdf`)
      .replace(/[\r\n\x00-\x1f"\\/]/g, "_")
      .trim();

    const isInline = req.query.inline === "1" || req.query.view === "1";
    res.setHeader("Content-Type", doc.mimeType || "application/pdf");
    res.setHeader("Content-Disposition", `${isInline ? "inline" : "attachment"}; filename="${safeFilename}"`);
    res.setHeader("Content-Length", stat.size);
    res.setHeader("X-Content-Type-Options", "nosniff");

    const stream = fs.createReadStream(resolved);
    stream.on("error", (err) => {
      console.error("Stream error downloading syllabus:", err);
      if (!res.headersSent) {
        res.status(500).json({ success: false, message: "Error streaming syllabus file." });
      }
    });
    stream.pipe(res);
  } catch (error) {
    console.error("Download syllabus error:", error);
    res.status(500).json({ success: false, message: "Failed to download syllabus." });
  }
});

// Exact malformed-multipart messages emitted by installed busboy@1.6.0 (never substring-matched)
const BUSBOY_MALFORMED_MULTIPART_MESSAGES = new Set([
  "Multipart: Boundary not found",
  "Malformed part header",
  "Malformed content type",
  "Missing Content-Type",
  "Unexpected end of form",
  "Unexpected end of file"
]);

function handleSyllabusUploadError(res, err) {
  try {
    const safeErr = err !== null && typeof err === "object" ? err : null;

    // 1. File size limit (413)
    if (safeErr && safeErr.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        success: false,
        message: `The selected PDF exceeds the maximum allowed size of ${SYLLABUS_MAX_FILE_SIZE_MB} MB.`
      });
    }

    // 2. Disallowed file extension / MIME type from fileFilter (415)
    if (safeErr && safeErr.code === "INVALID_FILE_TYPE") {
      return res.status(415).json({
        success: false,
        message: "Only PDF files are allowed."
      });
    }

    // 3. Recognized Multer errors (400 with fixed safe messages)
    if (safeErr instanceof multer.MulterError) {
      if (safeErr.code === "LIMIT_FILE_COUNT") {
        return res.status(400).json({
          success: false,
          message: "Only one PDF file may be uploaded at a time."
        });
      }
      if (safeErr.code === "LIMIT_UNEXPECTED_FILE") {
        return res.status(400).json({
          success: false,
          message: "Unexpected upload field. Please submit the PDF using the file field."
        });
      }
      return res.status(400).json({
        success: false,
        message: "Invalid file upload request."
      });
    }

    // 4. Recognized malformed-multipart client parser errors from busboy@1.6.0 (exact match, no error code, plain Error)
    if (
      safeErr instanceof Error &&
      safeErr.constructor === Error &&
      safeErr.code === undefined &&
      BUSBOY_MALFORMED_MULTIPART_MESSAGES.has(safeErr.message)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid multipart upload request."
      });
    }

    // 5. Filesystem/OS errors (EACCES, EPERM, ENOSPC, EROFS, ENOENT, EMFILE, ENOTDIR, EEXIST, etc.) & all unexpected errors (500)
    console.error("Syllabus upload error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to process uploaded file."
    });
  } catch (handlerErr) {
    console.error("Syllabus upload error handler failure:", handlerErr);
    return res.status(500).json({
      success: false,
      message: "Failed to process uploaded file."
    });
  }
}

// POST /api/syllabus - Admin-only upload of syllabus PDF (One PDF per Year Card)
app.post("/api/syllabus", requireAuth(["admin"]), (req, res) => {
  uploadSyllabus.single("file")(req, res, async (err) => {
    if (err) {
      return handleSyllabusUploadError(res, err);
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: "PDF file is required." });
    }

    const uploadedFilePath = req.file.path;

    try {
      const yearLevelInput = req.body.yearLevel || req.body.year || req.body.semester;
      const yearLevel = resolveYearLevel(yearLevelInput);

      if (!yearLevel) {
        if (fs.existsSync(uploadedFilePath)) fs.unlinkSync(uploadedFilePath);
        return res.status(400).json({ success: false, message: "Invalid year level. Must be 1 (First Year), 2 (Second Year), or 3 (Third Year)." });
      }

      const courseMeta = COURSE_YEAR_METADATA.find(m => m.yearLevel === yearLevel);
      if (!courseMeta) {
        if (fs.existsSync(uploadedFilePath)) fs.unlinkSync(uploadedFilePath);
        return res.status(400).json({ success: false, message: "Invalid year configuration." });
      }

      // Verify PDF magic bytes
      if (!verifyPdfMagicBytes(uploadedFilePath)) {
        if (fs.existsSync(uploadedFilePath)) fs.unlinkSync(uploadedFilePath);
        return res.status(415).json({
          success: false,
          message: "Invalid file signature: Only genuine PDF files starting with %PDF- are accepted."
        });
      }

      const hasBodyYear = Boolean(req.body && Object.prototype.hasOwnProperty.call(req.body, "academicYear") && req.body.academicYear !== "");
      const yrRes = await resolveSyllabusAcademicYear(req.body ? req.body.academicYear : undefined, hasBodyYear, { rejectArchived: true });
      if (!yrRes.valid) {
        await safelyUnlinkSyllabusIfUnreferenced(uploadedFilePath);
        return res.status(yrRes.status).json({ success: false, code: yrRes.code, message: yrRes.message });
      }
      return await saveOrReplaceSyllabusDoc({
        req,
        res,
        yearLevel,
        courseMeta,
        yrRes,
        uploadedFilePath,
        successVerb: "uploaded"
      });
    } catch (saveErr) {
      await safelyUnlinkSyllabusIfUnreferenced(uploadedFilePath);
      console.error("Save syllabus error:", saveErr);
      return res.status(500).json({ success: false, message: "Failed to save syllabus." });
    }
  });
});

// PUT /api/syllabus/:yearLevel - Admin-only replacement of syllabus PDF
app.put("/api/syllabus/:yearLevel", requireAuth(["admin"]), (req, res) => {
  uploadSyllabus.single("file")(req, res, async (err) => {
    if (err) {
      return handleSyllabusUploadError(res, err);
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: "Replacement PDF file is required." });
    }

    const uploadedFilePath = req.file.path;

    try {
      const yearLevel = resolveYearLevel(req.params.yearLevel);
      if (!yearLevel) {
        if (fs.existsSync(uploadedFilePath)) fs.unlinkSync(uploadedFilePath);
        return res.status(400).json({ success: false, message: "Invalid year level: Must be 1, 2, or 3." });
      }

      const courseMeta = COURSE_YEAR_METADATA.find(m => m.yearLevel === yearLevel);
      if (!courseMeta) {
        if (fs.existsSync(uploadedFilePath)) fs.unlinkSync(uploadedFilePath);
        return res.status(400).json({ success: false, message: "Invalid year configuration." });
      }

      // Verify PDF magic bytes
      if (!verifyPdfMagicBytes(uploadedFilePath)) {
        if (fs.existsSync(uploadedFilePath)) fs.unlinkSync(uploadedFilePath);
        return res.status(415).json({
          success: false,
          message: "Invalid file signature: Only genuine PDF files starting with %PDF- are accepted."
        });
      }

      const hasBodyYear = Boolean(req.body && Object.prototype.hasOwnProperty.call(req.body, "academicYear") && req.body.academicYear !== "");
      const yrRes = await resolveSyllabusAcademicYear(req.body ? req.body.academicYear : undefined, hasBodyYear, { rejectArchived: true });
      if (!yrRes.valid) {
        await safelyUnlinkSyllabusIfUnreferenced(uploadedFilePath);
        return res.status(yrRes.status).json({ success: false, code: yrRes.code, message: yrRes.message });
      }
      return await saveOrReplaceSyllabusDoc({
        req,
        res,
        yearLevel,
        courseMeta,
        yrRes,
        uploadedFilePath,
        successVerb: "replaced"
      });
    } catch (saveErr) {
      await safelyUnlinkSyllabusIfUnreferenced(uploadedFilePath);
      console.error("Replace syllabus error:", saveErr);
      return res.status(500).json({ success: false, message: "Failed to replace syllabus." });
    }
  });
});

// DELETE /api/syllabus/:yearLevel - Admin-only deletion of syllabus PDF
app.delete("/api/syllabus/:yearLevel", requireAuth(["admin"]), async (req, res) => {
  try {
    const yearLevel = resolveYearLevel(req.params.yearLevel);
    if (!yearLevel) {
      return res.status(400).json({ success: false, message: "Invalid year level: Must be 1, 2, or 3." });
    }

    const hasYearQuery = Boolean(req.query && Object.prototype.hasOwnProperty.call(req.query, "academicYear"));
    const yrRes = await resolveSyllabusAcademicYear(req.query ? req.query.academicYear : undefined, hasYearQuery, { rejectArchived: true });
    if (!yrRes.valid) {
      return res.status(yrRes.status).json({ success: false, code: yrRes.code, message: yrRes.message });
    }
    const targetAcademicYear = yrRes.academicYear;

    const doc = await Syllabus.findOne({ yearLevel, academicYear: targetAcademicYear });
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: `Syllabus not found for Year ${yearLevel} in academic year ${targetAcademicYear}.`
      });
    }

    const delRes = await Syllabus.deleteOne({
      _id: doc._id,
      yearLevel,
      academicYear: targetAcademicYear,
      storedFilename: doc.storedFilename
    });
    if (!delRes || delRes.deletedCount !== 1) {
      return res.status(409).json({
        success: false,
        code: "CONCURRENT_SYLLABUS_CONFLICT",
        message: "Syllabus record was modified or deleted concurrently. Please refresh and retry."
      });
    }

    let cleanupWarning = null;
    if (doc.storagePath) {
      const cleanupRes = await safelyUnlinkSyllabusIfUnreferenced(doc.storagePath, doc._id);
      if (cleanupRes.error) cleanupWarning = cleanupRes.error;
    }
    fileSyncService.triggerSync();

    return res.status(200).json({
      success: true,
      message: `${doc.yearTitle || `Year ${yearLevel}`} syllabus deleted successfully.`,
      ...(cleanupWarning ? { fileCleanupWarning: cleanupWarning } : {})
    });
  } catch (error) {
    console.error("Delete syllabus error:", error);
    res.status(500).json({ success: false, message: "Failed to delete syllabus." });
  }
});

// Catch-all for unhandled API routes across all HTTP methods
app.use("/api", (req, res) => {
  res.status(404).json({ success: false, message: "API endpoint not found." });
});

// ============================================================================
// HAP-3: PROTECTED HEAD ADMIN PORTAL SHELL (Stored Outside public/)
// Never mounted via express.static(); every HTML/CSS/JS resource independently
// enforces persistent session + active designated Head Admin authorization.
// ============================================================================
const HEAD_ADMIN_PROTECTED_DIR = path.join(__dirname, "protected", "head-admin");

function setHeadAdminNoStoreHeaders(res) {
  res.set({
    "Cache-Control": "no-store, private",
    "Pragma": "no-cache",
    "Expires": "0",
    "X-Content-Type-Options": "nosniff",
    "Vary": "Cookie, Authorization"
  });
}

function renderHeadAdminStatusHtml({ title, heading, message, linkHref, linkLabel }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light">
  <title>${title}</title>
  <style>
    :root { color-scheme: light !important; }
    body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px 16px; background: #f1f6fd; color: #172b4d; font-family: "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    .card { width: 100%; max-width: 460px; background: #ffffff; border: 1px solid #dbe5f2; border-radius: 16px; padding: 32px 26px; text-align: center; box-shadow: 0 18px 40px rgba(16, 42, 86, 0.08); }
    h1 { margin: 0 0 10px; font-size: 21px; color: #102a56; }
    p { margin: 0 0 22px; font-size: 14px; line-height: 1.55; color: #526685; }
    a { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 10px 20px; border-radius: 10px; background: #102a56; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 700; }
    a:hover, a:focus-visible { background: #1d4ed8; outline: none; }
  </style>
</head>
<body>
  <main class="card" role="alert">
    <h1>${heading}</h1>
    <p>${message}</p>
    <a href="${linkHref}">${linkLabel}</a>
  </main>
</body>
</html>`;
}

function sendHeadAdminAccessDenied(res, isHtml, message) {
  setHeadAdminNoStoreHeaders(res);
  if (isHtml) {
    return res.status(403).type("html").send(
      renderHeadAdminStatusHtml({
        title: "Access Denied | CampusSphere",
        heading: "Head Admin Access Required",
        message: message || "Your current account is not authorized to access the CampusSphere Head Admin Portal.",
        linkHref: "/head-admin/login",
        linkLabel: "Go to Head Admin Login"
      })
    );
  }
  return res.status(403).json({
    success: false,
    code: "HEAD_ADMIN_REQUIRED",
    message: message || "Forbidden: Only a designated Head Admin is authorized to access this resource."
  });
}

function sendHeadAdminServiceUnavailable(res, isHtml) {
  setHeadAdminNoStoreHeaders(res);
  if (isHtml) {
    return res.status(503).type("html").send(
      renderHeadAdminStatusHtml({
        title: "Service Unavailable | CampusSphere",
        heading: "Service Temporarily Unavailable",
        message: "The authentication or database service is temporarily unavailable. Your session has not been cleared. Please try again shortly.",
        linkHref: "/head-admin",
        linkLabel: "Retry"
      })
    );
  }
  return sendAuthServiceUnavailable(res);
}

function protectHeadAdminResource(filename, contentType, { isHtml = false } = {}) {
  const filePath = path.join(HEAD_ADMIN_PROTECTED_DIR, filename);
  return async (req, res) => {
    setHeadAdminNoStoreHeaders(res);

    // Fail closed with safe HTTP 503 (never clear session cookie) when MongoDB is disconnected
    if (mongoose.connection.readyState !== 1) {
      return sendHeadAdminServiceUnavailable(res, isHtml);
    }

    const authHeader = req.headers["authorization"] || req.headers["x-auth-token"];
    const cookies = parseCookies(req.headers?.cookie);
    const hasCredential = Boolean(authHeader || cookies[SESSION_COOKIE_NAME]);
    if (!hasCredential) {
      if (isHtml) {
        return res.redirect(302, "/head-admin/login");
      }
      return res.status(401).json({
        success: false,
        message: "Authentication required to access this resource."
      });
    }

    // Reuse existing session/Bearer authentication middleware (handles expiry, revocation, status, 503)
    return authenticateRequest(req, res, () => {
      if (!req.user) {
        if (isHtml) {
          return res.redirect(302, "/head-admin/login");
        }
        return res.status(401).json({
          success: false,
          message: "Authentication required to access this resource."
        });
      }
      if (String(req.user.role || "").trim().toLowerCase() !== "admin") {
        return sendHeadAdminAccessDenied(res, isHtml, "Access forbidden: Requires Head Admin authorization.");
      }
      if (getEffectiveAccountStatus(req.user) !== "active") {
        return sendHeadAdminAccessDenied(res, isHtml, "Access forbidden: Active Head Admin account required.");
      }
      const allowlist = placementService.getConfiguredHeadAdminUsernames();
      if (allowlist.size === 0 || !placementService.isDesignatedHeadAdmin(req.user)) {
        return sendHeadAdminAccessDenied(res, isHtml, "Forbidden: Only a designated Head Admin is authorized to access this resource.");
      }

      setHeadAdminNoStoreHeaders(res);
      res.set("Content-Type", contentType);
      return res.sendFile(filePath);
    });
  };
}

app.get(["/head-admin", "/head-admin/"], protectHeadAdminResource("index.html", "text/html; charset=utf-8", { isHtml: true }));
app.get("/head-admin/head-admin.css", protectHeadAdminResource("head-admin.css", "text/css; charset=utf-8"));
app.get("/head-admin/head-admin.js", protectHeadAdminResource("head-admin.js", "application/javascript; charset=utf-8"));

// Block any other /head-admin/* path from falling through to the public SPA index.html
app.use("/head-admin", (req, res) => {
  setHeadAdminNoStoreHeaders(res);
  return res.status(404).json({ success: false, message: "Not found." });
});

// SPA fallback: any non-API GET request serves index.html for navigation routes.
// File requests (containing extensions or dotfiles) that do not exist in public/ return 404.
app.get(/.*/, (req, res) => {
  const reqPath = req.path || "";
  const base = path.basename(reqPath);
  if (base.includes(".") || reqPath.startsWith("/.")) {
    return res.status(404).send("Not Found");
  }
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

// Centralized error handling middleware
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  // Handle payload too large (413)
  if (err.type === "entity.too.large" || err.status === 413 || err.code === "LIMIT_FILE_SIZE") {
    const isSyllabus = req.path && req.path.includes("/syllabus");
    const isScopedUpload = isScopedUploadPostRequest(req);
    const isAcademicSync = isAcademicSyncPostRequest(req);
    return res.status(413).json({
      success: false,
      message: isSyllabus
        ? `The selected PDF exceeds the maximum allowed size of ${SYLLABUS_MAX_FILE_SIZE_MB} MB.`
        : isScopedUpload
          ? "Payload too large. Maximum allowed request size is 4MB (2MB decoded attachment limit)."
          : isAcademicSync
            ? "Payload too large. Maximum allowed request size is 6MB (5MB academic sync payload limit)."
            : "Payload too large. Maximum allowed size is 1MB."
    });
  }

  // Handle unsupported file type (415)
  if (err.code === "INVALID_FILE_TYPE" || err.status === 415) {
    return res.status(415).json({
      success: false,
      message: err.code === "INVALID_FILE_TYPE"
        ? "Only PDF files are allowed."
        : "Unsupported media type."
    });
  }

  // Handle malformed JSON body (400)
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON format in request body."
    });
  }

  // Handle CORS blocked origin (403)
  if (err.message === "Not allowed by CORS") {
    return res.status(403).json({
      success: false,
      message: "CORS request blocked: origin not allowed."
    });
  }

  // Generic internal server error (500) — never expose raw error details in any environment
  console.error("Unhandled server error:", err);
  return res.status(500).json({
    success: false,
    message: "Internal server error."
  });
});

const server = NO_RUNTIME_SIDE_EFFECTS
  ? null
  : app.listen(PORT, "0.0.0.0", () => {
      console.log(`CampusSphere backend running on port ${PORT}`);
      const maskedUri = MONGODB_URI.replace(/\/\/([^:]+):([^@]+)@/, "//***:***@");
      console.log(`Database Mode: MongoDB (${maskedUri})`);
    });

const gracefulShutdown = (signal, exitCode = 0, options = {}) => {
  if (shutdownPromise) {
    return shutdownPromise;
  }

  isShuttingDown = true;
  isDatabaseInitialized = false;
  databaseInitStatus = "failed";
  databaseInitError = `Process shutting down (${signal})`;

  const exitFn = typeof options.exit === "function" ? options.exit : (code) => process.exit(code);
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : 10000;
  const syncTimeoutMs = Number.isFinite(options.syncTimeoutMs) && options.syncTimeoutMs > 0 ? options.syncTimeoutMs : 3000;
  const httpServer = options.server !== undefined ? options.server : server;
  const disconnectFn = typeof options.disconnect === "function"
    ? options.disconnect
    : async () => {
        if (mongoose.connection.readyState !== 0) {
          await mongoose.disconnect();
        }
      };

  console.log(`Received ${signal}. Closing server gracefully...`);

  shutdownPromise = new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(forceTimer);
      try {
        exitFn(exitCode);
      } finally {
        resolve({ signal, exitCode });
      }
    };

    const forceTimer = setTimeout(() => {
      console.error(`[SHUTDOWN] Bounded timeout (${timeoutMs}ms) reached during ${signal}; forcing termination.`);
      finish();
    }, timeoutMs);
    if (typeof forceTimer.unref === "function") forceTimer.unref();

    const drainResources = async () => {
      try {
        if (fileSyncService && typeof fileSyncService.flushAndWait === "function") {
          await fileSyncService.flushAndWait(syncTimeoutMs);
        } else if (fileSyncService && typeof fileSyncService.waitForSync === "function") {
          await fileSyncService.waitForSync(syncTimeoutMs);
        }
      } catch (_) {}
      try {
        await disconnectFn();
      } catch (_) {}
      finish();
    };

    if (httpServer && typeof httpServer.close === "function" && httpServer.listening !== false) {
      try {
        httpServer.close(() => {
          drainResources();
        });
        if (typeof httpServer.closeIdleConnections === "function") {
          httpServer.closeIdleConnections();
        }
      } catch (_) {
        drainResources();
      }
    } else {
      drainResources();
    }
  });

  return shutdownPromise;
};

if (!NO_RUNTIME_SIDE_EFFECTS) {
  process.on("SIGTERM", () => gracefulShutdown("SIGTERM", 0));
  process.on("SIGINT", () => gracefulShutdown("SIGINT", 0));

  process.on("unhandledRejection", (reason) => {
    console.error("[FATAL] Unhandled Rejection:", reason);
    gracefulShutdown("unhandledRejection", 1);
  });

  process.on("uncaughtException", (error) => {
    console.error("[FATAL] Uncaught Exception:", error);
    gracefulShutdown("uncaughtException", 1);
  });
}

app.validateAuthConfig = validateAuthConfig;
app.validateMongoConfig = validateMongoConfig;
app.validateCorsConfig = validateCorsConfig;
app.validateStartupConfig = validateStartupConfig;
app.getFacultyAuthorizedScope = getFacultyAuthorizedScope;
app.isFacultyAuthorizedForTimetable = isFacultyAuthorizedForTimetable;
app.canFacultySetSubject = canFacultySetSubject;
app.validateFacultyAttendanceAuthorization = validateFacultyAttendanceAuthorization;
app.isRecordStrictAcademicYearMatch = isRecordStrictAcademicYearMatch;
app.filterDailyAttendanceFallback = filterDailyAttendanceFallback;
app.resolveAttendanceQueryYear = resolveAttendanceQueryYear;
app.resolveExpectedAcademicYearId = resolveExpectedAcademicYearId;
app.parseTrustProxy = parseTrustProxy;
app.shouldUseSecureCookie = shouldUseSecureCookie;
app.validatePasswordStrength = validatePasswordStrength;
app.MAX_PASSWORD_LENGTH = MAX_PASSWORD_LENGTH;
app.isValidImageUrl = isValidImageUrl;
app.detectImageMimeFromBuffer = detectImageMimeFromBuffer;
app.isValidPdfBuffer = isValidPdfBuffer;
app.verifyPdfMagicBytes = verifyPdfMagicBytes;
app.verifyAttachmentMagicBytes = verifyAttachmentMagicBytes;
app.prepareAttachmentDataUrl = prepareAttachmentDataUrl;
app.inspectAttachmentBuffer = inspectAttachmentBuffer;
app.MAX_PROFILE_IMAGE_BYTES = MAX_PROFILE_IMAGE_BYTES;
app.MAX_ATTACHMENT_BYTES = MAX_ATTACHMENT_BYTES;
app.MAX_SCOPED_ATTACHMENT_BYTES = MAX_SCOPED_ATTACHMENT_BYTES;
app.getReadinessSnapshot = getReadinessSnapshot;
app.verifyDatabaseIndexesReadOnly = verifyDatabaseIndexesReadOnly;
app.initDatabase = () => ensureDatabaseInitialized({ explicit: true });
app.gracefulShutdown = gracefulShutdown;
app._resetLifecycleStateForTest = () => {
  isDatabaseInitialized = false;
  databaseInitStatus = "pending";
  databaseInitError = null;
  databaseIndexReady = false;
  databaseIndexStatus = "unverified";
  databaseIndexErrors = [];
  databaseIndexWarnings = [];
  isShuttingDown = false;
  initInFlightPromise = null;
  shutdownPromise = null;
};

module.exports = app;

