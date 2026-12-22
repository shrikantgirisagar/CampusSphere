const webpush = require("web-push");
const mongoose = require("mongoose");
const PushSubscription = require("../models/PushSubscription");
const User = require("../models/User");
const placementService = require("./placementService");
const { areAcademicYearsEqual } = require("../public/js/utils");

// Operational in-memory idempotency cache (expires after 24 hours, strictly operational, no inbox)
const recentDispatchedEvents = new Map();
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

function cleanupIdempotencyCache() {
  const now = Date.now();
  for (const [key, timestamp] of recentDispatchedEvents.entries()) {
    if (now - timestamp > IDEMPOTENCY_TTL_MS) {
      recentDispatchedEvents.delete(key);
    }
  }
}
const cleanupTimer = setInterval(cleanupIdempotencyCache, 60 * 60 * 1000);
if (cleanupTimer.unref) cleanupTimer.unref();

function isEventAlreadyDispatched(eventId) {
  if (!eventId) return false;
  return recentDispatchedEvents.has(eventId);
}

function recordDispatchedEvent(eventId) {
  if (!eventId) return;
  recentDispatchedEvents.set(eventId, Date.now());
}

// Subject display name mapping for professional notifications
const SUBJECT_DISPLAY_NAMES = {
  kannada: "Kannada",
  hindi: "Hindi",
  english: "English",
  maths: "Mathematics",
  accountancy: "Accountancy",
  cprog: "C Programming",
  dbms: "DBMS",
  ic: "Indian Constitution",
  clab: "C Lab",
  dbmslab: "DBMS Lab",
  oalab: "OA Lab",
  nsm: "Numerical & Statistical Methods",
  ds: "Data Structure",
  java: "Java",
  nsmlab: "NSM Lab",
  dslab: "DS Lab",
  javalab: "Java Lab",
  python: "Python",
  os: "Operating System",
  advjava: "Advance Java",
  ost: "Open Source Tool",
  evs: "Environmental Studies",
  oslab: "OS Lab",
  pythonlab: "Python Lab",
  advjavalab: "Adv.Java Lab",
  cn: "Computer Networks",
  se: "Software Engineering",
  webtech: "Web Technology",
  cnlab: "CN Lab",
  weblab: "Web Lab",
  ai: "Artificial Intelligence",
  cloud: "Cloud Computing",
  cyber: "Cyber Security",
  ailab: "AI Lab",
  cloudlab: "Cloud Lab"
};

function getSubjectDisplayName(subjectId) {
  if (!subjectId) return "Academic Course";
  const clean = String(subjectId).trim().toLowerCase();
  return SUBJECT_DISPLAY_NAMES[clean] || String(subjectId).trim();
}

function initWebPush(env = process.env) {
  const publicKey = env.VAPID_PUBLIC_KEY || "";
  const privateKey = env.VAPID_PRIVATE_KEY || "";
  const subject = env.VAPID_SUBJECT || "mailto:admin@campussphere.edu";

  if (publicKey && privateKey) {
    try {
      webpush.setVapidDetails(subject, publicKey, privateKey);
      return true;
    } catch (err) {
      console.warn("[WebPush] Failed to initialize VAPID details:", err.message);
      return false;
    }
  }
  return false;
}

function getVapidPublicKey() {
  return process.env.VAPID_PUBLIC_KEY || "";
}

function isPushConfigured() {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

function escapeRegexPush(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function makePushError(message, statusCode = 400, code = "INVALID_PUSH_SUBSCRIPTION") {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

function isLocalhostHost(hostname) {
  const h = String(hostname || "").toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "[::1]";
}

/**
 * Validates a Web Push subscription object strictly before persisting.
 * Enforces HTTPS in production (localhost allowed only in non-production/test),
 * rejects embedded URL credentials, enforces length caps, and checks key formats.
 */
function validatePushSubscriptionPayload(subscription) {
  if (!subscription || typeof subscription !== "object" || Array.isArray(subscription)) {
    throw makePushError("Missing or invalid push subscription payload.", 400, "INVALID_PUSH_SUBSCRIPTION");
  }
  const endpoint = String(subscription.endpoint || "").trim();
  const p256dh = String(subscription.keys?.p256dh || "").trim();
  const auth = String(subscription.keys?.auth || "").trim();

  if (!endpoint || endpoint.length > 2048) {
    throw makePushError("A valid push subscription endpoint URL is required.", 400, "INVALID_PUSH_ENDPOINT");
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(endpoint);
  } catch (_) {
    throw makePushError("Push subscription endpoint must be a valid URL.", 400, "INVALID_PUSH_ENDPOINT");
  }
  if (parsedUrl.username || parsedUrl.password) {
    throw makePushError("Push subscription endpoint must not contain credentials.", 400, "INVALID_PUSH_ENDPOINT");
  }
  const isProd = String(process.env.NODE_ENV || "").trim().toLowerCase() === "production";
  if (parsedUrl.protocol !== "https:") {
    if (isProd || parsedUrl.protocol !== "http:" || !isLocalhostHost(parsedUrl.hostname)) {
      throw makePushError(
        isProd
          ? "Push subscription endpoint must use HTTPS in production."
          : "Push subscription endpoint must use HTTPS (or localhost HTTP in development).",
        400,
        "INVALID_PUSH_ENDPOINT"
      );
    }
  }
  const b64UrlPattern = /^[A-Za-z0-9\-_+=]+$/;
  if (!p256dh || p256dh.length < 16 || p256dh.length > 256 || !b64UrlPattern.test(p256dh)) {
    throw makePushError("Invalid or missing p256dh subscription key.", 400, "INVALID_PUSH_KEYS");
  }
  if (!auth || auth.length < 8 || auth.length > 128 || !b64UrlPattern.test(auth)) {
    throw makePushError("Invalid or missing auth subscription key.", 400, "INVALID_PUSH_KEYS");
  }

  return {
    endpoint,
    keys: { p256dh, auth },
    endpointHost: parsedUrl.host
  };
}

function extractDeviceLabel(userAgent = "") {
  const ua = String(userAgent || "");
  let browser = "Browser";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/Firefox\//i.test(ua) || /FxiOS\//i.test(ua)) browser = "Firefox";
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = "Opera";
  else if (/Chrome\//i.test(ua) || /CriOS\//i.test(ua)) browser = "Chrome";
  else if (/Safari\//i.test(ua)) browser = "Safari";

  let os = "Device";
  if (/Android/i.test(ua)) os = "Android";
  else if (/iPhone/i.test(ua)) os = "iPhone";
  else if (/iPad/i.test(ua)) os = "iPad";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  return `${browser} on ${os}`;
}

/**
 * Saves or updates a PushSubscription for an authenticated user or verified pending faculty registration.
 * Strictly derives identity server-side and blocks cross-account endpoint takeover.
 */
async function saveSubscription(user, subscription, userAgent = "") {
  if (!user || !user.username) {
    throw makePushError("Authentication required to save push subscription.", 401, "AUTH_REQUIRED");
  }
  const cleanSub = validatePushSubscriptionPayload(subscription);
  const existing = await PushSubscription.findOne({ endpoint: cleanSub.endpoint }).select("username userId role").lean();
  if (existing && String(existing.username || "").toLowerCase() !== String(user.username || "").toLowerCase()) {
    throw makePushError(
      "This push subscription endpoint is already registered to another account.",
      409,
      "ENDPOINT_OWNED_BY_OTHER_USER"
    );
  }

  const resolvedUserId = user.id || (user._id ? String(user._id) : "") || `user_${user.username}`;
  const doc = await PushSubscription.findOneAndUpdate(
    { endpoint: cleanSub.endpoint },
    {
      $set: {
        userId: resolvedUserId,
        username: user.username,
        role: user.role || "student",
        endpoint: cleanSub.endpoint,
        keys: { p256dh: cleanSub.keys.p256dh, auth: cleanSub.keys.auth },
        userAgent: String(userAgent || "").slice(0, 255)
      }
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );

  return doc;
}

/**
 * Lists safe metadata for the authenticated user's own subscribed devices.
 * Never exposes cryptographic keys (p256dh, auth) or full endpoint tokens.
 */
async function listUserSubscriptions(user) {
  if (!user || !user.username) return [];
  const exactUser = new RegExp(`^${escapeRegexPush(user.username)}$`, "i");
  const orConds = [{ username: exactUser }];
  if (user.id) orConds.push({ userId: String(user.id) });
  const docs = await PushSubscription.find({ $or: orConds })
    .select("_id endpoint userAgent createdAt updatedAt")
    .sort({ updatedAt: -1 })
    .lean();

  return docs.map(d => {
    let endpointHost = "";
    try {
      endpointHost = new URL(d.endpoint).host;
    } catch (_) {}
    return {
      id: String(d._id),
      deviceLabel: extractDeviceLabel(d.userAgent),
      endpointHost,
      createdAt: d.createdAt || null,
      updatedAt: d.updatedAt || null
    };
  });
}

/**
 * Removes a subscription by endpoint strictly owned by the authenticated user.
 */
async function removeSubscription(user, endpoint) {
  if (!user || !user.username || !endpoint) return false;
  const exactUser = new RegExp(`^${escapeRegexPush(user.username)}$`, "i");
  const orConds = [{ username: exactUser }];
  if (user.id) orConds.push({ userId: String(user.id) });
  const res = await PushSubscription.findOneAndDelete({
    endpoint: String(endpoint).trim(),
    $or: orConds
  });
  return Boolean(res);
}

/**
 * Removes a subscription by MongoDB _id strictly owned by the authenticated user.
 */
async function removeSubscriptionById(user, subscriptionId) {
  if (!user || !user.username || !subscriptionId || !mongoose.Types.ObjectId.isValid(subscriptionId)) {
    return false;
  }
  const exactUser = new RegExp(`^${escapeRegexPush(user.username)}$`, "i");
  const orConds = [{ username: exactUser }];
  if (user.id) orConds.push({ userId: String(user.id) });
  const res = await PushSubscription.findOneAndDelete({
    _id: subscriptionId,
    $or: orConds
  });
  return Boolean(res);
}

/**
 * Sends Web Push to an array of subscription records using bounded concurrency.
 * Expired / invalid subscriptions (HTTP 404 or 410 Gone) are automatically pruned.
 */
async function sendPushToSubscriptions(subscriptions, payload, options = {}) {
  if (!isPushConfigured()) {
    return { total: 0, sent: 0, failed: 0, removed: 0, skipped: true };
  }
  if (!Array.isArray(subscriptions) || subscriptions.length === 0) {
    return { total: 0, sent: 0, failed: 0, removed: 0 };
  }

  const CONCURRENCY_LIMIT = 10;
  let sentCount = 0;
  let failedCount = 0;
  let removedCount = 0;

  const chunks = [];
  for (let i = 0; i < subscriptions.length; i += CONCURRENCY_LIMIT) {
    chunks.push(subscriptions.slice(i, i + CONCURRENCY_LIMIT));
  }

  const payloadString = JSON.stringify(payload);
  const pushOptions = {
    TTL: options.TTL || 86400, // 24 hours default
    urgency: options.urgency || "high"
  };

  for (const chunk of chunks) {
    await Promise.all(
      chunk.map(async (sub) => {
        try {
          const pushConfig = {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.keys?.p256dh,
              auth: sub.keys?.auth
            }
          };
          await webpush.sendNotification(pushConfig, payloadString, pushOptions);
          sentCount++;
        } catch (err) {
          failedCount++;
          // HTTP 404 Not Found or 410 Gone indicates subscription has expired or revoked
          if (err.statusCode === 404 || err.statusCode === 410) {
            try {
              await PushSubscription.deleteOne({ endpoint: sub.endpoint });
              removedCount++;
            } catch (_) {}
          }
        }
      })
    );
  }

  return { total: subscriptions.length, sent: sentCount, failed: failedCount, removed: removedCount };
}

/**
 * ATTENDANCE EVENT:
 * When faculty records attendance:
 * IF student status is PRESENT: send push notification ONLY to that particular student.
 * If status is ABSENT: do NOT send a Present notification.
 * Idempotent: repeated identical save of the same session does not re-send.
 */
async function notifyAttendance({ subject, division, semester, academicYear, date, isoDate, attendanceId, records, singleStudent, singleStatus, prevRecords, prevSingleStatus }) {
  try {
    const presentStudents = new Set();

    // Check multiple-records map
    if (records && typeof records === "object") {
      for (const [username, status] of Object.entries(records)) {
        const norm = String(status || "").trim().toLowerCase();
        if (norm === "present" || norm === "p") {
          // Verify if state meaningfully changed from previous record
          const prevStatus = prevRecords ? String(prevRecords[username] || "").trim().toLowerCase() : "";
          const wasPresent = prevStatus === "present" || prevStatus === "p";
          if (!wasPresent) {
            presentStudents.add(username);
          }
        }
      }
    }

    // Check single-student attendance payload
    if (singleStudent && singleStatus) {
      const norm = String(singleStatus || "").trim().toLowerCase();
      if (norm === "present" || norm === "p") {
        const prevNorm = String(prevSingleStatus || "").trim().toLowerCase();
        const wasPresent = prevNorm === "present" || prevNorm === "p";
        if (!wasPresent) {
          presentStudents.add(singleStudent);
        }
      }
    }

    if (presentStudents.size === 0) {
      return { sent: 0 };
    }

    const cleanTargetUsernames = Array.from(presentStudents).map(u => String(u || "").trim().toLowerCase()).filter(Boolean);
    const activeStudentDocs = cleanTargetUsernames.length > 0
      ? await User.find({
          role: "student",
          ...User.ACTIVE_STATUS_FILTER,
          usernameLower: { $in: cleanTargetUsernames }
        }).select("username usernameLower status officialPlacement placementState courseYear semester division academicYear").lean()
      : [];
    const studentByLower = new Map(activeStudentDocs.map(d => [String(d.usernameLower || d.username || "").trim().toLowerCase(), d]));

    const subjectName = getSubjectDisplayName(subject);
    const dateLabel = date || isoDate || "today";
    const attDiv = String(division || "").trim();
    const attSem = String(semester || "").trim();
    const attYear = String(academicYear || "").trim();

    for (const studentUsername of presentStudents) {
      const stuDoc = studentByLower.get(String(studentUsername || "").trim().toLowerCase());
      if (!stuDoc || User.getEffectiveAccountStatus(stuDoc) !== "active") continue;
      const stuScope = placementService.resolveAuthoritativeStudentScope(stuDoc);
      if (!stuScope.isVerifiedOfficial) continue;
      if (attYear && !areAcademicYearsEqual(stuScope.academicYear, attYear)) continue;
      if (attSem && normSemPush(stuScope.semester) !== normSemPush(attSem)) continue;
      if (attDiv && !isUniversalDivPush(attDiv) && !doesNormalizedDivisionMatch(attDiv, stuScope.division)) continue;

      const eventId = `attendance:${attendanceId || (isoDate + "_" + subject)}:${studentUsername}:present`;
      if (isEventAlreadyDispatched(eventId)) continue;
      recordDispatchedEvent(eventId);

      const subscriptions = await PushSubscription.find({
        username: new RegExp(`^${studentUsername}$`, "i"),
        role: "student"
      }).lean();

      if (subscriptions.length > 0) {
        const payload = {
          type: "attendance",
          title: "Attendance Marked",
          body: `Your attendance for ${subjectName} has been marked Present.`,
          url: "/#attendance",
          tag: `attendance-${subject}`,
          eventId
        };
        await sendPushToSubscriptions(subscriptions, payload, { urgency: "high", TTL: 43200 });
      }
    }
  } catch (err) {
    console.error("[WebPush] notifyAttendance error:", err.message);
  }
}

function hasNumericMarkComponent(mark) {
  if (!mark || typeof mark !== "object") return false;
  return [mark.internal1, mark.internal2, mark.assignment, mark.final].some(
    v => typeof v === "number" && Number.isFinite(v)
  );
}

function normMarkComponentValue(val) {
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function normalizeDivTokens(val) {
  if (Array.isArray(val)) return val.flatMap(normalizeDivTokens);
  return String(val || "").split(/[,&+/]/).map(s => s.trim()).filter(Boolean);
}

function isUniversalDivPush(val) {
  const norm = String(val || "").trim().toLowerCase();
  return norm === "all" || norm === "all divisions" || norm === "both divisions" || norm === "both" || norm === "div a & b" || norm === "a & b";
}

function doesNormalizedDivisionMatch(targetDiv, studentDiv) {
  const cleanTarget = String(targetDiv || "").trim();
  const cleanStudent = String(studentDiv || "").trim();
  if (!cleanTarget) return true;
  if (isUniversalDivPush(cleanTarget)) return true;
  if (!cleanStudent) return false;

  const shortNorm = v => String(v || "").trim().toLowerCase().replace(/^(?:division|div)\.?\s*/i, "").trim();
  const stuShort = shortNorm(cleanStudent);
  const stuFull = cleanStudent.toLowerCase();
  if (!stuShort) return false;

  return normalizeDivTokens(cleanTarget).some(token => {
    const tokFull = token.toLowerCase();
    const tokShort = shortNorm(token);
    return tokFull === stuFull || (tokShort && tokShort === stuShort);
  });
}

function normSemPush(val) {
  return String(val || "").trim().toLowerCase().replace(/[\s_-]+/g, "");
}

/**
 * MARKS EVENT:
 * When faculty adds or meaningfully updates marks for a student:
 * Send push notification ONLY to that particular student.
 */
async function notifyMarks({ studentUsername, subject, mark, prevMark }) {
  try {
    if (!studentUsername || !subject || !mark || typeof mark !== "object") return;

    // Never publish "New Marks Available" when every component is null/missing
    if (!hasNumericMarkComponent(mark)) return;

    const prevHadNumeric = Boolean(prevMark && hasNumericMarkComponent(prevMark));
    const isChanged = prevHadNumeric && (
      normMarkComponentValue(mark.internal1) !== normMarkComponentValue(prevMark.internal1) ||
      normMarkComponentValue(mark.internal2) !== normMarkComponentValue(prevMark.internal2) ||
      normMarkComponentValue(mark.assignment) !== normMarkComponentValue(prevMark.assignment) ||
      normMarkComponentValue(mark.final) !== normMarkComponentValue(prevMark.final)
    );

    if (prevHadNumeric && !isChanged) return;

    const yearKey = mark.academicYear ? String(mark.academicYear).trim() : "";
    const markSig = `${normMarkComponentValue(mark.internal1) ?? ""}_${normMarkComponentValue(mark.internal2) ?? ""}_${normMarkComponentValue(mark.assignment) ?? ""}_${normMarkComponentValue(mark.final) ?? ""}_${normMarkComponentValue(mark.total) ?? ""}`;
    const eventId = `marks:${yearKey}:${studentUsername}:${subject}:${markSig}`;
    if (isEventAlreadyDispatched(eventId)) return;
    recordDispatchedEvent(eventId);

    const subscriptions = await PushSubscription.find({
      username: new RegExp(`^${studentUsername}$`, "i"),
      role: "student"
    }).lean();

    if (subscriptions.length > 0) {
      const subjectName = getSubjectDisplayName(subject);
      const payload = {
        type: "marks",
        title: "New Marks Available",
        body: `New marks have been added for ${subjectName}.`,
        url: "/#marks",
        tag: `marks-${subject}`,
        eventId
      };
      await sendPushToSubscriptions(subscriptions, payload, { urgency: "high", TTL: 86400 });
    }
  } catch (err) {
    console.error("[WebPush] notifyMarks error:", err.message);
  }
}

/**
 * ASSIGNMENT EVENT:
 * When faculty publishes an assignment:
 * Calculates eligible students SERVER-SIDE using semester, division, and subject rules.
 * Sends push to all eligible students' subscriptions.
 */
async function notifyAssignment(assignment) {
  try {
    if (!assignment || !assignment.id || !assignment.subject) return;

    const eventId = `assignment:${assignment.id}`;
    if (isEventAlreadyDispatched(eventId)) return;
    recordDispatchedEvent(eventId);

    const subject = String(assignment.subject || "").trim();
    const targetDivision = String(assignment.targetDivision || assignment.division || "").trim();
    const semester = String(assignment.semester || "").trim();

    // Query active students from MongoDB to calculate eligibility server-side
    const students = await User.find({ role: "student", ...User.ACTIVE_STATUS_FILTER }).lean();
    const eligibleUsernames = [];

    for (const s of students) {
      const stuScope = placementService.resolveAuthoritativeStudentScope(s);
      if (!stuScope.isVerifiedOfficial) continue;
      if (assignment.academicYear && !areAcademicYearsEqual(stuScope.academicYear, assignment.academicYear)) continue;
      // Semester filter if specified
      if (semester && normSemPush(stuScope.semester) !== normSemPush(semester)) continue;

      // Division filter
      if (targetDivision && !isUniversalDivPush(targetDivision)) {
        if (!doesNormalizedDivisionMatch(targetDivision, stuScope.division)) continue;
      }

      // Language / Math choice scoping
      const subLower = subject.toLowerCase();
      if (subLower.includes("kannada") && s.languageChoice && s.languageChoice !== "Kannada") continue;
      if (subLower.includes("hindi") && s.languageChoice && s.languageChoice !== "Hindi") continue;
      if (subLower.includes("math") && s.mathChoice && s.mathChoice !== "Mathematics") continue;
      if (subLower.includes("account") && s.mathChoice && s.mathChoice !== "Accountancy") continue;

      eligibleUsernames.push(s.username);
    }

    if (eligibleUsernames.length === 0) return;

    const subscriptions = await PushSubscription.find({
      username: { $in: eligibleUsernames },
      role: "student"
    }).lean();

    if (subscriptions.length > 0) {
      const subjectName = getSubjectDisplayName(subject);
      const payload = {
        type: "assignment",
        title: "New Assignment",
        body: `A new ${subjectName} assignment has been posted: ${assignment.title || "Check details in portal"}`,
        url: "/#assignments",
        tag: `assignment-${assignment.id}`,
        eventId
      };
      await sendPushToSubscriptions(subscriptions, payload, { urgency: "high", TTL: 86400 });
    }
  } catch (err) {
    console.error("[WebPush] notifyAssignment error:", err.message);
  }
}

/**
 * STUDY NOTES EVENT:
 * When faculty publishes study notes:
 * Calculates eligible students server-side using semester and division scoping.
 */
async function notifyNote(note) {
  try {
    if (!note || !note.id || !note.subject) return;

    const eventId = `note:${note.id}`;
    if (isEventAlreadyDispatched(eventId)) return;
    recordDispatchedEvent(eventId);

    const subject = String(note.subject || "").trim();
    const division = String(note.division || "").trim();
    const semester = String(note.semester || "").trim();

    const students = await User.find({ role: "student", ...User.ACTIVE_STATUS_FILTER }).lean();
    const eligibleUsernames = [];

    for (const s of students) {
      const stuScope = placementService.resolveAuthoritativeStudentScope(s);
      if (!stuScope.isVerifiedOfficial) continue;
      if (note.academicYear && !areAcademicYearsEqual(stuScope.academicYear, note.academicYear)) continue;
      if (semester && normSemPush(stuScope.semester) !== normSemPush(semester)) continue;

      if (division && !isUniversalDivPush(division)) {
        if (!doesNormalizedDivisionMatch(division, stuScope.division)) continue;
      }

      const subLower = subject.toLowerCase();
      if (subLower.includes("kannada") && s.languageChoice && s.languageChoice !== "Kannada") continue;
      if (subLower.includes("hindi") && s.languageChoice && s.languageChoice !== "Hindi") continue;
      if (subLower.includes("math") && s.mathChoice && s.mathChoice !== "Mathematics") continue;
      if (subLower.includes("account") && s.mathChoice && s.mathChoice !== "Accountancy") continue;

      eligibleUsernames.push(s.username);
    }

    if (eligibleUsernames.length === 0) return;

    const subscriptions = await PushSubscription.find({
      username: { $in: eligibleUsernames },
      role: "student"
    }).lean();

    if (subscriptions.length > 0) {
      const subjectName = getSubjectDisplayName(subject);
      const payload = {
        type: "notes",
        title: "New Study Note",
        body: `New study notes for ${subjectName} are available: ${note.title || "View in notes section"}`,
        url: "/#notes",
        tag: `notes-${note.id}`,
        eventId
      };
      await sendPushToSubscriptions(subscriptions, payload, { urgency: "high", TTL: 86400 });
    }
  } catch (err) {
    console.error("[WebPush] notifyNote error:", err.message);
  }
}

/**
 * NOTICE EVENT:
 * Faculty Notices: Target students within faculty scope (never faculty).
 * Admin Notices: Strictly enforce 3 target audience options:
 *   1. "Faculty & Students" ("all") -> sends to faculty and students
 *   2. "Faculty Only" ("faculty") -> sends ONLY to faculty (never students)
 *   3. "Students Only" ("student") -> sends ONLY to students (never faculty)
 */
async function notifyNotice(notice, authorUser) {
  try {
    if (!notice || (!notice.id && !notice.noticeId)) return;

    const noticeId = notice.id || notice.noticeId;
    const eventId = `notice:${noticeId}`;
    if (isEventAlreadyDispatched(eventId)) return;
    recordDispatchedEvent(eventId);

    const isAuthorAdmin = authorUser
      ? authorUser.role === "admin"
      : String(notice.authorRole || "").toLowerCase() === "admin";
    let targetRoles = [];

    if (isAuthorAdmin) {
      const targetAudience = String(notice.target || notice.targetRole || "all").toLowerCase();
      if (targetAudience === "faculty") {
        targetRoles = ["faculty"]; // Faculty Only
      } else if (targetAudience === "student" || targetAudience === "students") {
        targetRoles = ["student"]; // Students Only
      } else {
        targetRoles = ["student", "faculty"]; // Faculty & Students
      }
    } else {
      // Faculty notice: strictly student recipients only
      targetRoles = ["student"];
    }

    const rawTargetDiv = String(notice.targetDivision || "").trim();
    const rawTargetSem = String(notice.targetSemester || "").trim();
    const isFacultyNotice = !isAuthorAdmin;

    // Fail closed for faculty-authored notices lacking valid semester/division targeting
    if (isFacultyNotice) {
      const semNorm = normSemPush(rawTargetSem);
      if (!rawTargetDiv || !rawTargetSem || semNorm === "all" || semNorm === "allsemesters") {
        return { sent: 0, skippedReason: "missing_faculty_notice_target" };
      }
    }

    const activeUsersRaw = await User.find({
      role: { $in: targetRoles },
      ...User.ACTIVE_STATUS_FILTER
    }).select("id username role division semester courseYear academicYear officialPlacement placementState languageChoice mathChoice").lean();

    const activeUsers = activeUsersRaw.filter(u => {
      if (u.role !== "student") return true;

      const stuScope = placementService.resolveAuthoritativeStudentScope(u);
      if (!stuScope.isVerifiedOfficial) return false;

      if (notice.academicYear && !areAcademicYearsEqual(stuScope.academicYear, notice.academicYear)) {
        return false;
      }

      if (rawTargetSem && normSemPush(rawTargetSem) !== "all" && normSemPush(rawTargetSem) !== "allsemesters") {
        if (!stuScope.semester || normSemPush(stuScope.semester) !== normSemPush(rawTargetSem)) {
          return false;
        }
      }

      if (rawTargetDiv && !isUniversalDivPush(rawTargetDiv)) {
        if (!doesNormalizedDivisionMatch(rawTargetDiv, stuScope.division)) {
          return false;
        }
      } else if (isFacultyNotice && !rawTargetDiv) {
        return false;
      }

      if (notice.subject) {
        const subLower = String(notice.subject).trim().toLowerCase();
        if (subLower.includes("kannada") && u.languageChoice && u.languageChoice !== "Kannada") return false;
        if (subLower.includes("hindi") && u.languageChoice && u.languageChoice !== "Hindi") return false;
        if (subLower.includes("math") && u.mathChoice && u.mathChoice !== "Mathematics") return false;
        if (subLower.includes("account") && u.mathChoice && u.mathChoice !== "Accountancy") return false;
      }

      return true;
    });

    if (!activeUsers.length) return { sent: 0 };

    const activeUserIds = activeUsers.map(u => u.id).filter(Boolean);
    const activeUsernames = activeUsers.map(u => u.username).filter(Boolean);

    const subscriptions = await PushSubscription.find({
      role: { $in: targetRoles },
      $or: [
        { userId: { $in: activeUserIds } },
        { username: { $in: activeUsernames } }
      ]
    }).lean();

    if (subscriptions.length > 0) {
      const authorLabel = isAuthorAdmin ? "Administration" : "Faculty";
      const payload = {
        type: "notice",
        title: "New Notice",
        body: notice.title ? String(notice.title).slice(0, 100) : `You have a new notice from ${authorLabel}.`,
        url: "/#notices",
        tag: `notice-${noticeId}`,
        eventId
      };
      await sendPushToSubscriptions(subscriptions, payload, { urgency: "high", TTL: 86400 });
    }
  } catch (err) {
    console.error("[WebPush] notifyNotice error:", err.message);
  }
}

/**
 * FACULTY APPROVAL EVENT:
 * Sends a real Web Push notification ONLY to the approved faculty member's subscribed devices.
 * Never throws or rolls back approval; prevents duplicate delivery unless forceRetry is explicit.
 */
async function notifyFacultyApproved(facultyUser, options = {}) {
  const { forceRetry = false } = options || {};
  const summary = {
    total: 0,
    sent: 0,
    failed: 0,
    removed: 0,
    skipped: false,
    reason: "",
    status: ""
  };

  try {
    if (!facultyUser || facultyUser.role !== "faculty" || !facultyUser.username) {
      return { ...summary, skipped: true, reason: "invalid_faculty_user", status: "skipped" };
    }
    if (User.getEffectiveAccountStatus(facultyUser) !== "active") {
      return { ...summary, skipped: true, reason: "account_not_active", status: "skipped" };
    }

    const userKey = facultyUser.id || (facultyUser._id ? String(facultyUser._id) : facultyUser.username);
    const eventId = `faculty-approval:${userKey}`;
    const alreadySentPersistently = facultyUser.approvalPush && facultyUser.approvalPush.status === "sent";

    if (!forceRetry && (alreadySentPersistently || isEventAlreadyDispatched(eventId))) {
      return { ...summary, skipped: true, reason: "already_sent", status: "sent" };
    }

    const exactUser = new RegExp(`^${escapeRegexPush(facultyUser.username)}$`, "i");
    const orConds = [{ username: exactUser }];
    if (facultyUser.id) orConds.push({ userId: String(facultyUser.id) });
    if (facultyUser._id) orConds.push({ userId: String(facultyUser._id) });

    const subscriptions = await PushSubscription.find({
      role: "faculty",
      $or: orConds
    }).lean();

    const now = new Date();
    if (!subscriptions.length) {
      summary.skipped = true;
      summary.reason = "no_subscriptions";
      summary.status = "no_subscriptions";
      await User.updateOne(
        { _id: facultyUser._id },
        {
          $set: {
            "approvalPush.lastAttemptAt": now,
            "approvalPush.status": "no_subscriptions",
            "approvalPush.lastError": "",
            "approvalPush.sentCount": 0,
            "approvalPush.failedCount": 0,
            "approvalPush.removedCount": 0
          },
          $inc: { "approvalPush.attempts": 1 }
        }
      ).catch(() => {});
      return summary;
    }

    if (!isPushConfigured()) {
      summary.total = subscriptions.length;
      summary.skipped = true;
      summary.reason = "push_not_configured";
      summary.status = "skipped";
      await User.updateOne(
        { _id: facultyUser._id },
        {
          $set: {
            "approvalPush.lastAttemptAt": now,
            "approvalPush.status": "skipped",
            "approvalPush.lastError": "Web Push VAPID keys are not configured."
          },
          $inc: { "approvalPush.attempts": 1 }
        }
      ).catch(() => {});
      return summary;
    }

    const payload = {
      type: "faculty_approval",
      title: "Faculty Registration Approved!",
      body: "Your faculty account has been approved by the Admin. You can now log in to CampusSphere.",
      url: "/#faculty-login",
      tag: `faculty-approved-${String(facultyUser.username).toLowerCase()}`,
      eventId
    };

    const result = await sendPushToSubscriptions(subscriptions, payload, {
      urgency: "high",
      TTL: 86400
    });

    summary.total = result.total || 0;
    summary.sent = result.sent || 0;
    summary.failed = result.failed || 0;
    summary.removed = result.removed || 0;
    summary.skipped = Boolean(result.skipped);

    if (summary.sent > 0 && summary.failed === 0) {
      summary.status = "sent";
      recordDispatchedEvent(eventId);
    } else if (summary.sent > 0 && summary.failed > 0) {
      summary.status = "partial";
      recordDispatchedEvent(eventId);
    } else if (summary.failed > 0) {
      summary.status = "failed";
      summary.reason = "delivery_failed";
    } else {
      summary.status = "skipped";
    }

    const setFields = {
      "approvalPush.lastAttemptAt": now,
      "approvalPush.status": summary.status,
      "approvalPush.lastError": summary.failed > 0 && summary.sent === 0 ? "Push delivery failed for subscribed device(s)." : "",
      "approvalPush.sentCount": summary.sent,
      "approvalPush.failedCount": summary.failed,
      "approvalPush.removedCount": summary.removed
    };
    if (summary.sent > 0) {
      setFields["approvalPush.sentAt"] = now;
    }

    await User.updateOne(
      { _id: facultyUser._id },
      {
        $set: setFields,
        $inc: { "approvalPush.attempts": 1 }
      }
    ).catch(() => {});

    return summary;
  } catch (err) {
    console.error("[WebPush] notifyFacultyApproved error:", err.message);
    if (facultyUser && facultyUser._id) {
      await User.updateOne(
        { _id: facultyUser._id },
        {
          $set: {
            "approvalPush.lastAttemptAt": new Date(),
            "approvalPush.status": "failed",
            "approvalPush.lastError": String(err.message || "Push delivery error").slice(0, 200)
          },
          $inc: { "approvalPush.attempts": 1 }
        }
      ).catch(() => {});
    }
    return { ...summary, status: "failed", reason: "delivery_error" };
  }
}

module.exports = {
  initWebPush,
  getVapidPublicKey,
  getPublicKey: getVapidPublicKey,
  isPushConfigured,
  validatePushSubscriptionPayload,
  extractDeviceLabel,
  saveSubscription,
  listUserSubscriptions,
  removeSubscription,
  removeSubscriptionById,
  sendPushToSubscriptions,
  notifyAttendance,
  notifyMarks,
  notifyAssignment,
  notifyNote,
  notifyNotice,
  notifyFacultyApproved,
  isEventAlreadyDispatched,
  recordDispatchedEvent
};
