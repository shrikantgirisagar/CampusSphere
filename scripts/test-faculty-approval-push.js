/**
 * ============================================================================
 * CAMPUSSPHERE PHASE 1: FACULTY APPROVAL WEB PUSH NOTIFICATION TEST SUITE
 * Covers VAPID config, pre-approval & authenticated subscription lifecycle,
 * ownership isolation, multi-device delivery, failure isolation, 404/410
 * cleanup, retry, Service Worker push/click handling & client states.
 * All push deliveries are mocked (zero real notifications sent).
 * ============================================================================
 */

process.env.NODE_ENV = "test";
process.env.CAMPUSSPHERE_SKIP_STARTUP = "1";
process.env.SESSION_SECRET = "faculty_approval_push_test_secret_32chars_minimum!";

const fs = require("fs");
const path = require("path");
const http = require("http");
const vm = require("vm");
const crypto = require("crypto");
const webpush = require("web-push");

// Generate ephemeral test VAPID keys (never hardcoded or real production keys)
const testVapidKeys = webpush.generateVAPIDKeys();
process.env.VAPID_PUBLIC_KEY = testVapidKeys.publicKey;
process.env.VAPID_PRIVATE_KEY = testVapidKeys.privateKey;
process.env.VAPID_SUBJECT = "mailto:test-push@campussphere.edu";

const User = require("../models/User");
const PushSubscription = require("../models/PushSubscription");
const AcademicStore = require("../models/AcademicStore");
const pushService = require("../services/pushNotificationService");
const { setupTestDb, stopTestDb } = require("./lib/test-db");

let passed = 0;
let failed = 0;

function check(name, ok, detail = "") {
  if (ok) {
    passed++;
    console.log(`  [PASS] ${name}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${name}${detail ? " — " + detail : ""}`);
  }
}

function hashPassword(pwd) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16);
    crypto.scrypt(pwd, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`scrypt$16384$8$1$${salt.toString("base64url")}$${derivedKey.toString("base64url")}`);
    });
  });
}

function buildToken(u) {
  const payload = Buffer.from(JSON.stringify({
    id: String(u.id || u._id || ""),
    role: String(u.role || ""),
    username: String(u.username || ""),
    tokenVersion: typeof u.tokenVersion === "number" ? u.tokenVersion : 0,
    exp: Date.now() + 3600000
  })).toString("base64url");
  const sig = crypto.createHmac("sha256", process.env.SESSION_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

async function reqJson(baseUrl, method, route, body = null, token = "") {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

function makeSub(suffix) {
  return {
    endpoint: `https://fcm.googleapis.com/fcm/send/fac_push_test_${suffix}`,
    keys: {
      p256dh: crypto.randomBytes(65).toString("base64url"),
      auth: crypto.randomBytes(16).toString("base64url")
    }
  };
}

async function run() {
  console.log("======================================================================");
  console.log("CAMPUSSPHERE: FACULTY APPROVAL WEB PUSH NOTIFICATION TEST SUITE");
  console.log("======================================================================\n");

  const origSendNotification = webpush.sendNotification;
  let server = null;
  let mockHandler = async () => ({ statusCode: 201 });
  const dispatched = [];

  webpush.sendNotification = async (pushConfig, payloadString, pushOptions) => {
    const parsed = JSON.parse(payloadString);
    dispatched.push({ endpoint: pushConfig.endpoint, payload: parsed, options: pushOptions });
    return mockHandler(pushConfig, parsed, pushOptions);
  };

  try {
    await setupTestDb("FacultyApprovalPush_test");
    await Promise.all([User.init(), PushSubscription.init(), AcademicStore.init()]);

    // Seed authoritative subject catalog
    await AcademicStore.create({
      storeKey: "default_academic_store",
      subjects: [
        { id: "java", name: "Java", short: "Java", semester: "2nd Semester", courseYear: "1st Year" },
        { id: "dbms", name: "DBMS", short: "DBMS", semester: "1st Semester", courseYear: "1st Year" }
      ],
      divisions: { "1st Year": ["Div A", "Div B"], "2nd Year": ["Div A", "Div B"], "3rd Year": ["Div A", "Div B"] }
    });

    const app = require("../server");
    pushService.initWebPush(process.env);
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    // Wait: server.js skips requiring pushNotificationService when CAMPUSSPHERE_SKIP_STARTUP=1.
    // Test VAPID/public-key + service methods directly AND test real HTTP routes via child? No,
    // let's check both direct service + real server HTTP routes by checking /api/push/public-key!
    const keyResp = await reqJson(baseUrl, "GET", "/api/push/public-key");
    const vapidOk = pushService.isPushConfigured() &&
      pushService.getVapidPublicKey() === testVapidKeys.publicKey &&
      !JSON.stringify(keyResp).includes(testVapidKeys.privateKey);
    check("1. VAPID configuration initializes cleanly and never leaks private key", vapidOk);

    // Seed Admin, Other Faculty (active), Student
    const admin = await User.create({
      id: "admin_push_01", role: "admin", status: "active", name: "Push Admin",
      username: "push_admin", email: "push_admin@test.edu",
      passwordHash: await hashPassword("AdminPush@123!")
    });
    const otherFac = await User.create({
      id: "fac_other_01", role: "faculty", status: "active", name: "Other Faculty",
      username: "fac_other_01", email: "fac_other_01@test.edu", subject: "dbms", subjects: ["dbms"],
      passwordHash: await hashPassword("FacultyPush@123!")
    });
    const student = await User.create({
      id: "stu_push_01", role: "student", status: "active", name: "Push Student",
      username: "stu_push_01", email: "stu_push_01@test.edu",
      courseYear: "1st Year", semester: "1st Semester", division: "Div A",
      passwordHash: await hashPassword("StudentPush@123!")
    });

    const adminToken = buildToken(admin);
    const otherFacToken = buildToken(otherFac);
    const studentToken = buildToken(student);

    // 2. Test direct service + model subscription creation for pending faculty, multi-device, other users
    const rawEnrollToken = crypto.randomBytes(32).toString("hex");
    const enrollHash = crypto.createHash("sha256").update(rawEnrollToken).digest("hex");
    const pendingFac = await User.create({
      id: "fac_pend_01", role: "faculty", status: "pending", registrationSource: "self_registration",
      name: "Pending Faculty", username: "fac_pend_01", email: "fac_pend_01@test.edu",
      subject: "java", subjects: ["java"],
      pendingPushTokenHash: enrollHash,
      pendingPushTokenExpiresAt: new Date(Date.now() + 48 * 3600 * 1000),
      passwordHash: await hashPassword("PendingFac@123!")
    });

    // Verify pendingPushTokenHash is hidden from toPublicJSON & default queries
    const defaultFetched = await User.findOne({ username: "fac_pend_01" }).lean();
    const pubJson = pendingFac.toPublicJSON();
    check("1b. pendingPushTokenHash/ExpiresAt excluded from default queries and toPublicJSON",
      defaultFetched.pendingPushTokenHash === undefined &&
      pubJson.pendingPushTokenHash === undefined &&
      pubJson.pendingPushTokenExpiresAt === undefined);

    // Test invalid subscription rejections via validatePushSubscriptionPayload
    let rejectedBadUrl = false, rejectedCreds = false, rejectedKeys = false, rejectedHttpInProd = false;
    try { pushService.validatePushSubscriptionPayload({ endpoint: "javascript:alert(1)", keys: { p256dh: "a".repeat(32), auth: "b".repeat(16) } }); } catch (e) { rejectedBadUrl = e.statusCode === 400; }
    try { pushService.validatePushSubscriptionPayload({ endpoint: "https://user:pass@fcm.googleapis.com/x", keys: { p256dh: "a".repeat(32), auth: "b".repeat(16) } }); } catch (e) { rejectedCreds = e.statusCode === 400; }
    try { pushService.validatePushSubscriptionPayload({ endpoint: "https://fcm.googleapis.com/x", keys: { p256dh: "short", auth: "x" } }); } catch (e) { rejectedKeys = e.statusCode === 400; }
    process.env.NODE_ENV = "production";
    try { pushService.validatePushSubscriptionPayload({ endpoint: "http://127.0.0.1:3000/push", keys: { p256dh: "a".repeat(32), auth: "b".repeat(16) } }); } catch (e) { rejectedHttpInProd = e.statusCode === 400; }
    process.env.NODE_ENV = "test";
    check("6. Invalid subscription payloads rejected (scheme, credentials, weak keys, HTTP in prod)",
      rejectedBadUrl && rejectedCreds && rejectedKeys && rejectedHttpInProd);

    // Save 2 devices for pendingFac + 1 for otherFac + 1 for admin
    const facDev1 = makeSub("fac_android");
    const facDev2 = makeSub("fac_win_edge");
    const otherFacSub = makeSub("other_fac");
    const adminSub = makeSub("admin_dev");

    await pushService.saveSubscription(pendingFac, facDev1, "Mozilla/5.0 (Linux; Android 14) Chrome/126.0 Mobile");
    await pushService.saveSubscription(pendingFac, facDev2, "Mozilla/5.0 (Windows NT 10.0; Win64) Edg/126.0");
    await pushService.saveSubscription(otherFac, otherFacSub, "Mozilla/5.0 Chrome/126.0");
    await pushService.saveSubscription(admin, adminSub, "Mozilla/5.0 Chrome/126.0");

    const facSubs = await pushService.listUserSubscriptions(pendingFac);
    check("2 & 4. Multiple devices saved per faculty account with safe metadata (no keys leaked)",
      facSubs.length === 2 &&
      facSubs.every(s => !s.keys && !s.endpoint && s.endpointHost === "fcm.googleapis.com") &&
      facSubs.some(s => s.deviceLabel.includes("Android")) &&
      facSubs.some(s => s.deviceLabel.includes("Windows")));

    // 3. Ownership isolation: otherFac cannot steal pendingFac's endpoint or delete it
    let hijackBlocked = false;
    try {
      await pushService.saveSubscription(otherFac, facDev1, "Attacker");
    } catch (e) {
      hijackBlocked = e.statusCode === 409 && e.code === "ENDPOINT_OWNED_BY_OTHER_USER";
    }
    const crossDeleteById = await pushService.removeSubscriptionById(otherFac, facSubs[0].id);
    const crossDeleteByEp = await pushService.removeSubscription(otherFac, facDev1.endpoint);
    const otherList = await pushService.listUserSubscriptions(otherFac);
    check("3. Subscription ownership isolation blocks hijack (409), cross-user list & delete",
      hijackBlocked && !crossDeleteById && !crossDeleteByEp && otherList.length === 1);

    // 5. Removal of own subscription works cleanly (temp device 3)
    const facDev3 = makeSub("fac_temp_remove");
    const saved3 = await pushService.saveSubscription(pendingFac, facDev3, "Safari on iPhone");
    const removed3 = await pushService.removeSubscriptionById(pendingFac, String(saved3._id));
    const afterRemCount = (await pushService.listUserSubscriptions(pendingFac)).length;
    check("5. Subscription removal deletes only target device", removed3 && afterRemCount === 2);

    // 7. Pending faculty cannot log in or access protected APIs via server
    const pendLogin = await reqJson(baseUrl, "POST", "/api/auth/login", { username: "fac_pend_01", password: "PendingFac@123!", role: "faculty" });
    const pendToken = buildToken(pendingFac);
    const pendSubs = await reqJson(baseUrl, "GET", "/api/push/subscriptions", null, pendToken);
    const pendAcad = await reqJson(baseUrl, "GET", "/api/academic/data", null, pendToken);
    check("7. Pending faculty blocked from login (403) and protected APIs (401)",
      pendLogin.status === 403 && !pendLogin.data?.token && pendSubs.status === 401 && pendAcad.status === 401);

    // 8. Admin approval route atomically approves AND clears pendingPushTokenHash
    const badApprove = await reqJson(baseUrl, "POST", "/api/admin/faculty-registrations/fac_pend_01/approve", {}, studentToken);
    const okApprove = await reqJson(baseUrl, "POST", "/api/admin/faculty-registrations/fac_pend_01/approve", { reason: "Verified" }, adminToken);
    const approvedDoc = await User.findOne({ username: "fac_pend_01" }).select("+pendingPushTokenHash +pendingPushTokenExpiresAt");
    check("8a. Approve endpoint requires admin (403 student), activates faculty (200), clears enrollment token",
      badApprove.status === 403 &&
      okApprove.status === 200 &&
      approvedDoc.status === "active" &&
      approvedDoc.pendingPushTokenHash === "" &&
      approvedDoc.pendingPushTokenExpiresAt === null);

    // 8b. Exact push notification targeting & payload verification
    dispatched.length = 0;
    mockHandler = async () => ({ statusCode: 201 });
    const sendRes = await pushService.notifyFacultyApproved(approvedDoc, { initiatedBy: "push_admin" });
    const targetEndpoints = dispatched.map(d => d.endpoint);
    const p0 = dispatched[0]?.payload;
    check("8b. Approval push sent ONLY to both approved faculty devices with exact title/body/url (never other faculty/admin)",
      sendRes.sent === 2 &&
      sendRes.failed === 0 &&
      targetEndpoints.includes(facDev1.endpoint) &&
      targetEndpoints.includes(facDev2.endpoint) &&
      !targetEndpoints.includes(otherFacSub.endpoint) &&
      !targetEndpoints.includes(adminSub.endpoint) &&
      p0?.title === "Faculty Registration Approved!" &&
      p0?.body === "Your faculty account has been approved by the Admin. You can now log in to CampusSphere." &&
      p0?.url === "/#faculty-login" &&
      !JSON.stringify(p0).includes("password") &&
      !JSON.stringify(p0).includes("token"));

    // Duplicate approval push is skipped cleanly
    const dupDoc = await User.findOne({ username: "fac_pend_01" });
    dispatched.length = 0;
    const dupRes = await pushService.notifyFacultyApproved(dupDoc);
    check("8c. Duplicate approval notification prevented persistently when already sent",
      dupRes.skipped === true && dupRes.reason === "already_sent" && dispatched.length === 0);

    // 9. Delivery failure does NOT undo approval
    const failFac = await User.create({
      id: "fac_fail_01", role: "faculty", status: "active", registrationSource: "self_registration",
      name: "Fail Delivery Faculty", username: "fac_fail_01", email: "fac_fail_01@test.edu",
      subject: "java", subjects: ["java"],
      passwordHash: await hashPassword("FailFac@123!")
    });
    const failSub = makeSub("fac_fail_500");
    await pushService.saveSubscription(failFac, failSub, "Mozilla/5.0 Chrome/126.0");
    mockHandler = async () => { const e = new Error("Push service unavailable"); e.statusCode = 500; throw e; };
    const failRes = await pushService.notifyFacultyApproved(failFac, { forceRetry: true });
    const failDocAfter = await User.findOne({ username: "fac_fail_01" }).lean();
    check("9. Push delivery failure records 'failed' without affecting active faculty approval",
      failRes.status === "failed" && failRes.failed === 1 && failDocAfter.status === "active" && failDocAfter.approvalPush.status === "failed");

    // 10. Expired subscription cleanup (404 & 410)
    const expFac = await User.create({
      id: "fac_exp_01", role: "faculty", status: "active", registrationSource: "self_registration",
      name: "Expired Sub Faculty", username: "fac_exp_01", email: "fac_exp_01@test.edu",
      subject: "java", subjects: ["java"],
      passwordHash: await hashPassword("ExpFac@123!")
    });
    const exp404 = makeSub("fac_exp_404");
    const exp410 = makeSub("fac_exp_410");
    await pushService.saveSubscription(expFac, exp404, "Chrome");
    await pushService.saveSubscription(expFac, exp410, "Firefox");
    mockHandler = async (cfg) => {
      const err = new Error("Gone");
      err.statusCode = cfg.endpoint === exp404.endpoint ? 404 : 410;
      throw err;
    };
    const expRes = await pushService.notifyFacultyApproved(expFac, { forceRetry: true });
    const leftCount = await PushSubscription.countDocuments({ username: "fac_exp_01" });
    check("10. Expired subscriptions returning HTTP 404/410 are automatically deleted",
      expRes.removed === 2 && leftCount === 0);

    // 11. Notification retry succeeds without changing account status or tokenVersion
    const preTokenVer = failDocAfter.tokenVersion;
    mockHandler = async () => ({ statusCode: 201 });
    dispatched.length = 0;
    const retryRes = await pushService.notifyFacultyApproved(failDocAfter, { forceRetry: true });
    const postRetryDoc = await User.findOne({ username: "fac_fail_01" }).lean();
    // Test HTTP retry endpoint rejects ALREADY_SENT with 409
    const httpRetryAgain = await reqJson(baseUrl, "POST", "/api/admin/faculty-registrations/fac_fail_01/retry-approval-push", {}, adminToken);
    check("11. Retry delivers notification without altering tokenVersion; repeated retry blocked (409)",
      retryRes.sent === 1 && postRetryDoc.approvalPush.status === "sent" && postRetryDoc.tokenVersion === preTokenVer && httpRetryAgain.status === 409);

    // Test invalid enrollment token rejected (401)
    const badEnroll = await reqJson(baseUrl, "POST", "/api/push/faculty-registration/subscribe", {
      enrollmentToken: "a".repeat(64),
      subscription: makeSub("unauth_enroll")
    });
    const usedEnroll = await reqJson(baseUrl, "POST", "/api/push/faculty-registration/subscribe", {
      enrollmentToken: rawEnrollToken,
      subscription: makeSub("reused_enroll")
    });
    check("11b. Invalid or already-cleared enrollment tokens rejected (401)",
      badEnroll.status === 401 && usedEnroll.status === 401);

    // 12 & 13. Service Worker push & notificationclick runtime execution in sandbox VM
    const swCode = fs.readFileSync(path.resolve(__dirname, "../public/service-worker.js"), "utf-8");
    const swListeners = {};
    let shownTitle = null, shownOptions = null, navigatedTo = null, focused = false, openedUrl = null;
    const swSandbox = {
      URL,
      Date,
      location: { origin: "https://campussphere.edu" },
      caches: { open: async () => ({ addAll: async () => {}, put: async () => {} }), keys: async () => [], delete: async () => {}, match: async () => null },
      fetch: async () => ({ status: 200, clone: () => ({}) }),
      clients: {
        claim: async () => {},
        matchAll: async () => [{ url: "https://campussphere.edu/#publicHome", navigate: async (u) => { navigatedTo = u; return { focus: async () => { focused = true; } }; }, focus: async () => { focused = true; } }],
        openWindow: async (u) => { openedUrl = u; }
      },
      registration: {
        showNotification: async (t, o) => { shownTitle = t; shownOptions = o; }
      },
      skipWaiting: () => {},
      addEventListener: (name, fn) => { swListeners[name] = fn; }
    };
    swSandbox.self = swSandbox;
    vm.runInNewContext(swCode, swSandbox);

    let waitPromise = null;
    swListeners.push({
      data: {
        json: () => ({
          type: "faculty_approval",
          title: "Faculty Registration Approved!",
          body: "Your faculty account has been approved by the Admin. You can now log in to CampusSphere.",
          url: "/#faculty-login",
          tag: "faculty-approved-test"
        })
      },
      waitUntil: (p) => { waitPromise = p; }
    });
    await waitPromise;
    check("12. Service Worker push listener displays exact approval notification with icon & requireInteraction",
      shownTitle === "Faculty Registration Approved!" &&
      shownOptions?.body === "Your faculty account has been approved by the Admin. You can now log in to CampusSphere." &&
      shownOptions?.icon === "/CampusSpheree.png" &&
      shownOptions?.requireInteraction === true &&
      shownOptions?.data?.url === "/#faculty-login");

    // Open-redirect defense inside SW push
    swListeners.push({
      data: { json: () => ({ title: "Test", body: "Test", url: "https://evil.example/phish" }) },
      waitUntil: (p) => { waitPromise = p; }
    });
    await waitPromise;
    check("12b. Service Worker blocks external redirect URLs in push payloads",
      shownOptions?.data?.url === "/");

    // notificationclick reuses same-origin tab and navigates to /#faculty-login
    let closedNotif = false;
    swListeners.notificationclick({
      notification: { data: { url: "/#faculty-login" }, close: () => { closedNotif = true; } },
      waitUntil: (p) => { waitPromise = p; }
    });
    await waitPromise;
    check("13. Service Worker notificationclick reuses CampusSphere tab and navigates to /#faculty-login",
      closedNotif && navigatedTo === "/#faculty-login" && focused && !openedUrl);

    // 14. Client enrollment UX checks (permission-denied, unsupported, iOS guidance, explicit click-only)
    const scriptJs = fs.readFileSync(path.resolve(__dirname, "../public/script.js"), "utf-8");
    const indexHtml = fs.readFileSync(path.resolve(__dirname, "../public/index.html"), "utf-8");
    check("14. Client UI includes explicit-click enrollment, denied/unsupported/iOS states & #faculty-login route",
      indexHtml.includes('id="facultyApprovalPushCard"') &&
      indexHtml.includes('id="btnEnableFacultyApprovalPush"') &&
      scriptJs.includes("isIosNonStandalone") &&
      scriptJs.includes("Share → Add to Home Screen") &&
      scriptJs.includes("/api/push/faculty-registration/subscribe") &&
      scriptJs.includes('h === "#faculty-login"') &&
      scriptJs.includes("setLoginRole"));

    // 15. Public faculty registration route returns pushEnrollmentToken and no session token
    const regRes = await reqJson(baseUrl, "POST", "/api/auth/register-faculty", {
      name: "New Push Applicant",
      username: "fac_new_push_01",
      email: "fac_new_push_01@test.edu",
      password: "StrongPassword123!",
      department: "Department of Computer Science & Applications",
      subjects: ["java"],
      subjectDivisions: { java: "Div A" }
    });
    check("15. POST /api/auth/register-faculty returns 201, pendingApproval=true, 64-hex pushEnrollmentToken, NO auth token",
      regRes.status === 201 &&
      regRes.data?.pendingApproval === true &&
      !regRes.data?.token &&
      typeof regRes.data?.pushEnrollmentToken === "string" &&
      /^[a-f0-9]{64}$/i.test(regRes.data.pushEnrollmentToken) &&
      regRes.data?.user?.pendingPushTokenHash === undefined);

    // 16. Step 2G-C HTTP error-sanitization tests against real pushService-wired Express routes
    const os = require("os");
    const express = require("express");
    const liveTmpUploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "campussphere-push-2gc-"));
    const prevSkip = process.env.CAMPUSSPHERE_SKIP_STARTUP;
    const prevUploadDir = process.env.UPLOAD_DIR;
    const origAppListen = express.application.listen;
    const origSaveSub = pushService.saveSubscription;
    const origUserFindOne = User.findOne;
    let livePushServer = null;

    try {
      const liveEnrollToken = regRes.data.pushEnrollmentToken;
      process.env.CAMPUSSPHERE_SKIP_STARTUP = "0";
      process.env.UPLOAD_DIR = liveTmpUploadDir;
      express.application.listen = function () {
        return { close: (cb) => { if (typeof cb === "function") cb(); } };
      };
      delete require.cache[require.resolve("../server")];
      const livePushApp = require("../server");
      express.application.listen = origAppListen;
      if (typeof livePushApp.initDatabase === "function") {
        await livePushApp.initDatabase().catch(() => {});
      }
      livePushServer = http.createServer(livePushApp);
      await new Promise((resolve) => livePushServer.listen(0, "127.0.0.1", resolve));
      const liveBaseUrl = `http://127.0.0.1:${livePushServer.address().port}`;

      const pushRoutes = [
        {
          label: "POST /api/push/faculty-registration/subscribe",
          route: "/api/push/faculty-registration/subscribe",
          body: (sub) => ({ enrollmentToken: liveEnrollToken, subscription: sub }),
          token: ""
        },
        {
          label: "POST /api/push/subscribe",
          route: "/api/push/subscribe",
          body: (sub) => ({ subscription: sub }),
          token: studentToken
        }
      ];
      const leakTerms = [
        "pushsubscriptions",
        "endpoint_1",
        "mongo-internal-01",
        "27017",
        "keys.p256dh",
        "path \"_id\"",
        "secretInternalProp",
        "untrusted_forged_reason",
        "synthetic_secret_endpoint",
        "raw_error_secret_text"
      ];
      const hasLeak = (data) => leakTerms.some((t) => JSON.stringify(data || {}).includes(t));
      const validTestSub = makeSub("step2gc_valid");

      // 16a-f & 16i: Stubbed failure scenarios on BOTH push-subscribe routes
      for (const target of pushRoutes) {
        // 1. Unexpected ordinary Error -> 500
        pushService.saveSubscription = async () => { throw new Error("raw_error_secret_text ordinary crash"); };
        const rErr = await reqJson(liveBaseUrl, "POST", target.route, target.body(validTestSub), target.token);
        check(`16. [${target.label}] Unexpected Error sanitized to 500 PUSH_SUBSCRIBE_ERROR`,
          rErr.status === 500 && rErr.data?.code === "PUSH_SUBSCRIBE_ERROR" &&
          rErr.data?.message === "Failed to register push subscription." && !hasLeak(rErr.data),
          `got ${rErr.status} ${JSON.stringify(rErr.data)}`);

        // 2. Unexpected TypeError -> 500
        pushService.saveSubscription = async () => { throw new TypeError("Cannot read properties of undefined (reading 'secretInternalProp')"); };
        const rType = await reqJson(liveBaseUrl, "POST", target.route, target.body(validTestSub), target.token);
        check(`16. [${target.label}] Unexpected TypeError sanitized to 500 PUSH_SUBSCRIBE_ERROR`,
          rType.status === 500 && rType.data?.code === "PUSH_SUBSCRIBE_ERROR" &&
          rType.data?.message === "Failed to register push subscription." && !hasLeak(rType.data),
          `got ${rType.status} ${JSON.stringify(rType.data)}`);

        // 3. Untrusted non-operational error with forged 4xx statusCode/code -> MUST NOT be trusted (500)
        pushService.saveSubscription = async () => {
          const e = new Error("untrusted_forged_reason");
          e.statusCode = 403;
          e.code = "FORGED_CODE";
          throw e;
        };
        const rForged = await reqJson(liveBaseUrl, "POST", target.route, target.body(validTestSub), target.token);
        check(`16. [${target.label}] Non-operational error with forged statusCode/code sanitized to 500`,
          rForged.status === 500 && rForged.data?.code === "PUSH_SUBSCRIBE_ERROR" &&
          rForged.data?.message === "Failed to register push subscription." && !hasLeak(rForged.data),
          `got ${rForged.status} ${JSON.stringify(rForged.data)}`);

        // 4. Duplicate-key E11000 -> 409 ENDPOINT_CONFLICT
        pushService.saveSubscription = async () => {
          const e = new Error('E11000 duplicate key error collection: CampusSphere.pushsubscriptions index: endpoint_1 dup key: { endpoint: "synthetic_secret_endpoint" }');
          e.code = 11000;
          throw e;
        };
        const rDup = await reqJson(liveBaseUrl, "POST", target.route, target.body(validTestSub), target.token);
        check(`16. [${target.label}] MongoDB E11000 sanitized to 409 ENDPOINT_CONFLICT`,
          rDup.status === 409 && rDup.data?.code === "ENDPOINT_CONFLICT" &&
          typeof rDup.data?.message === "string" && rDup.data.message.length > 0 && !hasLeak(rDup.data),
          `got ${rDup.status} ${JSON.stringify(rDup.data)}`);

        // 5. MongoDB connectivity error -> 503 SERVICE_UNAVAILABLE
        pushService.saveSubscription = async () => {
          const e = new Error("failed to connect to server mongo-internal-01.local:27017");
          e.name = "MongoNetworkError";
          throw e;
        };
        const rNet = await reqJson(liveBaseUrl, "POST", target.route, target.body(validTestSub), target.token);
        check(`16. [${target.label}] MongoNetworkError sanitized to 503 SERVICE_UNAVAILABLE`,
          rNet.status === 503 && rNet.data?.code === "SERVICE_UNAVAILABLE" &&
          typeof rNet.data?.message === "string" && !hasLeak(rNet.data),
          `got ${rNet.status} ${JSON.stringify(rNet.data)}`);

        // 6. Mongoose ValidationError -> 400 INVALID_PUSH_SUBSCRIPTION
        pushService.saveSubscription = async () => {
          const e = new Error("PushSubscription validation failed: keys.p256dh: Path `keys.p256dh` is required.");
          e.name = "ValidationError";
          throw e;
        };
        const rVal = await reqJson(liveBaseUrl, "POST", target.route, target.body(validTestSub), target.token);
        check(`16. [${target.label}] Mongoose ValidationError sanitized to 400 INVALID_PUSH_SUBSCRIPTION`,
          rVal.status === 400 && rVal.data?.code === "INVALID_PUSH_SUBSCRIPTION" &&
          rVal.data?.message === "Invalid push subscription data." && !hasLeak(rVal.data),
          `got ${rVal.status} ${JSON.stringify(rVal.data)}`);

        // 7. Mongoose CastError -> 400 INVALID_PUSH_SUBSCRIPTION
        pushService.saveSubscription = async () => {
          const e = new Error('Cast to ObjectId failed for value "bad" at path "_id"');
          e.name = "CastError";
          throw e;
        };
        const rCast = await reqJson(liveBaseUrl, "POST", target.route, target.body(validTestSub), target.token);
        check(`16. [${target.label}] Mongoose CastError sanitized to 400 INVALID_PUSH_SUBSCRIPTION`,
          rCast.status === 400 && rCast.data?.code === "INVALID_PUSH_SUBSCRIPTION" &&
          rCast.data?.message === "Invalid push subscription data." && !hasLeak(rCast.data),
          `got ${rCast.status} ${JSON.stringify(rCast.data)}`);

        // 8. Null / undefined / string / number / boolean thrown values do not crash catch handler
        let allPrimSafe = true;
        for (const prim of [null, undefined, "raw_error_secret_text", 42, false]) {
          pushService.saveSubscription = async () => { throw prim; };
          const rPrim = await reqJson(liveBaseUrl, "POST", target.route, target.body(validTestSub), target.token);
          if (rPrim.status !== 500 || rPrim.data?.code !== "PUSH_SUBSCRIBE_ERROR" || hasLeak(rPrim.data)) {
            allPrimSafe = false;
          }
        }
        check(`16. [${target.label}] Null/undefined/primitive throws handled safely as 500 PUSH_SUBSCRIBE_ERROR`, allPrimSafe);
      }

      // Restore real saveSubscription for operational & positive HTTP workflow verification
      pushService.saveSubscription = origSaveSub;

      // 9. Operational push validation errors preserve exact status/code/message on both routes
      for (const target of pushRoutes) {
        const rBadUrl = await reqJson(liveBaseUrl, "POST", target.route, target.body({
          endpoint: "javascript:alert(1)",
          keys: { p256dh: crypto.randomBytes(32).toString("base64url"), auth: crypto.randomBytes(16).toString("base64url") }
        }), target.token);
        const rBadKeys = await reqJson(liveBaseUrl, "POST", target.route, target.body({
          endpoint: "https://fcm.googleapis.com/fcm/send/valid_ep_bad_keys",
          keys: { p256dh: "short", auth: "x" }
        }), target.token);
        check(`16. [${target.label}] Operational INVALID_PUSH_ENDPOINT & INVALID_PUSH_KEYS preserved`,
          rBadUrl.status === 400 && rBadUrl.data?.code === "INVALID_PUSH_ENDPOINT" &&
          rBadUrl.data?.message === "Push subscription endpoint must use HTTPS (or localhost HTTP in development)." &&
          rBadKeys.status === 400 && rBadKeys.data?.code === "INVALID_PUSH_KEYS" &&
          rBadKeys.data?.message === "Invalid or missing p256dh subscription key.",
          `badUrl=${rBadUrl.status}/${rBadUrl.data?.code} badKeys=${rBadKeys.status}/${rBadKeys.data?.code}`);
      }

      // 10. Ownership conflict ENDPOINT_OWNED_BY_OTHER_USER remains 409 via HTTP on both routes
      const rOwnStu = await reqJson(liveBaseUrl, "POST", "/api/push/subscribe", { subscription: otherFacSub }, studentToken);
      const rOwnFac = await reqJson(liveBaseUrl, "POST", "/api/push/faculty-registration/subscribe", {
        enrollmentToken: liveEnrollToken,
        subscription: otherFacSub
      });
      check("16. ENDPOINT_OWNED_BY_OTHER_USER remains 409 via HTTP on both push-subscribe routes",
        rOwnStu.status === 409 && rOwnStu.data?.code === "ENDPOINT_OWNED_BY_OTHER_USER" &&
        rOwnFac.status === 409 && rOwnFac.data?.code === "ENDPOINT_OWNED_BY_OTHER_USER",
        `stu=${rOwnStu.status}/${rOwnStu.data?.code} fac=${rOwnFac.status}/${rOwnFac.data?.code}`);

      // 11. Invalid enrollment token continues returning 401 INVALID_ENROLLMENT_TOKEN on live route
      const rBadTok = await reqJson(liveBaseUrl, "POST", "/api/push/faculty-registration/subscribe", {
        enrollmentToken: "b".repeat(64),
        subscription: makeSub("bad_tok_live")
      });
      check("16. Invalid enrollment token continues returning 401 INVALID_ENROLLMENT_TOKEN",
        rBadTok.status === 401 && rBadTok.data?.code === "INVALID_ENROLLMENT_TOKEN");

      // 12. Valid pre-approval & authenticated HTTP subscriptions still succeed (200) and persist
      const liveFacSub = makeSub("step2gc_live_fac");
      const liveStuSub = makeSub("step2gc_live_stu");
      const rOkFac = await reqJson(liveBaseUrl, "POST", "/api/push/faculty-registration/subscribe", {
        enrollmentToken: liveEnrollToken,
        subscription: liveFacSub
      });
      const rOkStu = await reqJson(liveBaseUrl, "POST", "/api/push/subscribe", { subscription: liveStuSub }, studentToken);
      const savedLiveFac = await PushSubscription.findOne({ endpoint: liveFacSub.endpoint }).lean();
      const savedLiveStu = await PushSubscription.findOne({ endpoint: liveStuSub.endpoint }).lean();
      check("16. Valid pre-approval & authenticated HTTP subscriptions succeed (200) and persist",
        rOkFac.status === 200 && rOkFac.data?.success === true && Boolean(savedLiveFac) &&
        rOkStu.status === 200 && rOkStu.data?.success === true && Boolean(savedLiveStu),
        `fac=${rOkFac.status} stu=${rOkStu.status}`);
    } finally {
      express.application.listen = origAppListen;
      pushService.saveSubscription = origSaveSub;
      User.findOne = origUserFindOne;
      if (prevSkip === undefined) delete process.env.CAMPUSSPHERE_SKIP_STARTUP; else process.env.CAMPUSSPHERE_SKIP_STARTUP = prevSkip;
      if (prevUploadDir === undefined) delete process.env.UPLOAD_DIR; else process.env.UPLOAD_DIR = prevUploadDir;
      if (livePushServer) await new Promise((r) => livePushServer.close(r));
      try { fs.rmSync(liveTmpUploadDir, { recursive: true, force: true }); } catch (_) {}
    }

    console.log(`\nSummary: ${passed} passed, ${failed} failed`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    webpush.sendNotification = origSendNotification;
    if (server) await new Promise((r) => server.close(r));
    await stopTestDb();
  }
}

run().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
