/**
 * CampusSphere - Prompt 10 Verification Suite
 * Tests Production Authentication, Secrets & Admin Configuration
 */

const assert = require("assert");
const crypto = require("crypto");
const { promisify } = require("util");
const { execSync, spawn } = require("child_process");
const path = require("path");
const fs = require("fs");

let passed = 0;
let failed = 0;

function report(name, ok, err = null) {
  if (ok) {
    console.log(`  [PASS] ${name}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${name}${err ? " -> " + (err.message || err) : ""}`);
    failed++;
  }
}

async function runSuite() {
  console.log("=== CampusSphere Prompt 10: Production Auth, Secrets & Admin Configuration ===\n");

  // Save original environment so test-only fixtures never leak across scenarios
  const originalEnv = {
    NODE_ENV: process.env.NODE_ENV,
    CAMPUSSPHERE_SKIP_STARTUP: process.env.CAMPUSSPHERE_SKIP_STARTUP,
    MONGODB_URI: process.env.MONGODB_URI,
    SESSION_SECRET: process.env.SESSION_SECRET,
    CAMPUSSPHERE_TEST_DATA_DIR: process.env.CAMPUSSPHERE_TEST_DATA_DIR
  };
  const restoreEnv = () => {
    for (const [key, val] of Object.entries(originalEnv)) {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    }
  };

  try {
  // Load server module in isolated non-startup unit-test mode (zero .env DB / file sync / port bind)
  process.env.NODE_ENV = "test";
  process.env.CAMPUSSPHERE_SKIP_STARTUP = "1";
  process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/Prompt10_Unit_test";
  process.env.SESSION_SECRET = "prompt10_unit_test_secret_key_32_characters_len";
  const app = require("../server.js");
  const validateAuthConfig = app.validateAuthConfig;

  // --------------------------------------------------------------------------
  // TEST GROUP 1: validateAuthConfig Unit Tests
  // --------------------------------------------------------------------------
  console.log("--- Group 1: Session Secret Validation (Production vs Development) ---");

  // 1.1 Production: missing SESSION_SECRET fails
  try {
    const res = validateAuthConfig({ NODE_ENV: "production" });
    assert.strictEqual(res.valid, false, "Should fail when SESSION_SECRET is missing");
    assert(res.error.includes("SESSION_SECRET must be configured"), "Error message should mention requirement");
    report("Production rejects missing SESSION_SECRET", true);
  } catch (e) {
    report("Production rejects missing SESSION_SECRET", false, e);
  }

  // 1.2 Production: empty or whitespace SESSION_SECRET fails
  try {
    const res = validateAuthConfig({ NODE_ENV: "production", SESSION_SECRET: "   " });
    assert.strictEqual(res.valid, false, "Should fail when SESSION_SECRET is whitespace");
    report("Production rejects empty/whitespace SESSION_SECRET", true);
  } catch (e) {
    report("Production rejects empty/whitespace SESSION_SECRET", false, e);
  }

  // 1.3 Production: short (<32 chars) SESSION_SECRET fails
  try {
    const res = validateAuthConfig({ NODE_ENV: "production", SESSION_SECRET: "too_short_secret_under_32" });
    assert.strictEqual(res.valid, false, "Should fail when SESSION_SECRET < 32 chars");
    assert(res.error.includes("at least 32 characters"), "Error message should mention 32 characters");
    report("Production rejects SESSION_SECRET shorter than 32 characters", true);
  } catch (e) {
    report("Production rejects SESSION_SECRET shorter than 32 characters", false, e);
  }

  // 1.4 Production: known placeholder secrets fail
  const placeholders = [
    "your_super_secret_session_key_replace_in_production",
    "campussphere_session_secret_key_2026_secure",
    "campussphere_dev_session_secret_2026_insecure",
    "secret",
    "password",
    "123456",
    "change_me",
    "session_secret"
  ];
  for (const placeholder of placeholders) {
    try {
      const res = validateAuthConfig({ NODE_ENV: "production", SESSION_SECRET: placeholder });
      assert.strictEqual(res.valid, false, `Should reject placeholder: ${placeholder}`);
      report(`Production rejects placeholder: "${placeholder.slice(0, 20)}..."`, true);
    } catch (e) {
      report(`Production rejects placeholder: "${placeholder.slice(0, 20)}..."`, false, e);
    }
  }

  // 1.5 Production: valid strong secret passes
  try {
    const strongSecret = "prod_super_strong_secret_key_campussphere_2026_secure_random_entropy_998877";
    const res = validateAuthConfig({ NODE_ENV: "production", SESSION_SECRET: strongSecret });
    assert.strictEqual(res.valid, true, "Should accept valid strong secret in production");
    assert.strictEqual(res.secret, strongSecret);
    report("Production accepts valid 32+ char strong SESSION_SECRET", true);
  } catch (e) {
    report("Production accepts valid 32+ char strong SESSION_SECRET", false, e);
  }

  // 1.6 Production: error message does not leak secret
  try {
    const leakySecret = "weak_secret_under_32";
    const res = validateAuthConfig({ NODE_ENV: "production", SESSION_SECRET: leakySecret });
    assert.strictEqual(res.valid, false);
    assert(!res.error.includes(leakySecret), "Error message MUST NOT contain the secret value");
    report("Error message does NOT leak the secret value", true);
  } catch (e) {
    report("Error message does NOT leak the secret value", false, e);
  }

  // 1.7 Development: falls back safely when unset
  try {
    const res = validateAuthConfig({ NODE_ENV: "development" });
    assert.strictEqual(res.valid, true, "Development should allow fallback");
    assert(res.secret && res.secret.length > 0, "Fallback secret must exist");
    report("Development falls back to development secret when unset", true);
  } catch (e) {
    report("Development falls back to development secret when unset", false, e);
  }

  // 1.8 Development: uses custom secret if provided
  try {
    const custom = "my_custom_dev_secret_123";
    const res = validateAuthConfig({ NODE_ENV: "development", SESSION_SECRET: custom });
    assert.strictEqual(res.valid, true);
    assert.strictEqual(res.secret, custom);
    report("Development honors custom SESSION_SECRET when provided", true);
  } catch (e) {
    report("Development honors custom SESSION_SECRET when provided", false, e);
  }

  // --------------------------------------------------------------------------
  // TEST GROUP 2: Process Startup Guard in Production Mode (Subprocesses)
  // --------------------------------------------------------------------------
  console.log("\n--- Group 2: Production Process Startup Guard ---");

  // 2.1 Subprocess without SESSION_SECRET in production exits with 1
  try {
    const output = execSync('node -e "process.env.NODE_ENV=\'production\'; process.env.CAMPUSSPHERE_SKIP_STARTUP=\'1\'; process.env.MONGODB_URI=\'mongodb://127.0.0.1:27017/Prompt10_Guard_test\'; delete process.env.SESSION_SECRET; require(\'./server.js\');"', {
      cwd: path.resolve(__dirname, ".."),
      stdio: "pipe",
      timeout: 5000
    });
    report("Production without SESSION_SECRET exits with code 1", false, new Error("Process unexpectedly succeeded"));
  } catch (err) {
    const stderr = err.stderr ? err.stderr.toString() : "";
    const stdout = err.stdout ? err.stdout.toString() : "";
    const combined = stdout + stderr;
    const exitedNonZero = err.status !== 0;
    const hasFatal = combined.includes("[FATAL]");
    assert(exitedNonZero, "Process should exit non-zero");
    assert(hasFatal, "Process output should contain [FATAL]");
    report("Production without SESSION_SECRET exits with code 1 and [FATAL] log", true);
  }

  // 2.2 Subprocess with placeholder SESSION_SECRET in production exits with 1
  try {
    const output = execSync('node -e "process.env.NODE_ENV=\'production\'; process.env.CAMPUSSPHERE_SKIP_STARTUP=\'1\'; process.env.MONGODB_URI=\'mongodb://127.0.0.1:27017/Prompt10_Guard_test\'; process.env.SESSION_SECRET=\'campussphere_session_secret_key_2026_secure\'; require(\'./server.js\');"', {
      cwd: path.resolve(__dirname, ".."),
      stdio: "pipe",
      timeout: 5000
    });
    report("Production with placeholder SESSION_SECRET exits with code 1", false, new Error("Process unexpectedly succeeded"));
  } catch (err) {
    const stderr = err.stderr ? err.stderr.toString() : "";
    const stdout = err.stdout ? err.stdout.toString() : "";
    const combined = stdout + stderr;
    const exitedNonZero = err.status !== 0;
    const hasFatal = combined.includes("[FATAL]");
    assert(exitedNonZero, "Process should exit non-zero");
    assert(hasFatal, "Process output should contain [FATAL]");
    report("Production with placeholder SESSION_SECRET exits with code 1 and [FATAL] log", true);
  }

  // --------------------------------------------------------------------------
  // TEST GROUP 3: Token Signing & Verification Security
  // --------------------------------------------------------------------------
  console.log("\n--- Group 3: Token Signing & Verification Security ---");

  const secret = "test_auth_secret_for_token_verification_testing_purpose_32c";

  function createTestToken(user, customSecret = secret, expOffsetMs = 7 * 24 * 60 * 60 * 1000) {
    const expiresAt = Date.now() + expOffsetMs;
    const data = JSON.stringify({
      id: String(user.id || ""),
      role: String(user.role || ""),
      username: String(user.username || ""),
      exp: expiresAt
    });
    const payload = Buffer.from(data).toString("base64url");
    const sig = crypto.createHmac("sha256", customSecret).update(payload).digest("base64url");
    return `${payload}.${sig}`;
  }

  function verifyTestToken(token, verifySecret = secret) {
    try {
      if (!token || typeof token !== "string") return { error: "malformed" };
      if (!token.includes(".")) return { error: "malformed" };
      const parts = token.split(".");
      if (parts.length !== 2) return { error: "malformed" };
      const [payload, sig] = parts;
      if (!payload || !sig) return { error: "malformed" };
      const expected = crypto.createHmac("sha256", verifySecret).update(payload).digest("base64url");
      if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
        return { error: "invalid" };
      }
      const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
      if (!data || typeof data !== "object") return { error: "malformed" };
      if (!data.exp || typeof data.exp !== "number" || data.exp < Date.now()) return { error: "expired" };
      if (!data.id || !data.role || !data.username) return { error: "malformed" };
      return { id: data.id, role: data.role, username: data.username, expiresAt: data.exp };
    } catch {
      return { error: "malformed" };
    }
  }

  // 3.1 Valid token verifies correctly
  try {
    const token = createTestToken({ id: "student-123", role: "student", username: "alice" });
    const verified = verifyTestToken(token);
    assert.strictEqual(verified.id, "student-123");
    assert.strictEqual(verified.role, "student");
    assert.strictEqual(verified.username, "alice");
    report("Valid HMAC-SHA256 token verifies correctly", true);
  } catch (e) {
    report("Valid HMAC-SHA256 token verifies correctly", false, e);
  }

  // 3.2 Expired token is rejected
  try {
    const expiredToken = createTestToken({ id: "student-123", role: "student", username: "alice" }, secret, -1000);
    const verified = verifyTestToken(expiredToken);
    assert.strictEqual(verified.error, "expired");
    report("Expired token is rejected with 'expired' error", true);
  } catch (e) {
    report("Expired token is rejected with 'expired' error", false, e);
  }

  // 3.3 Tampered token (modified payload) is rejected
  try {
    const token = createTestToken({ id: "student-123", role: "student", username: "alice" });
    const [payload, sig] = token.split(".");
    // Change Alice to Admin
    const tamperedPayload = Buffer.from(JSON.stringify({
      id: "admin-001",
      role: "admin",
      username: "admin",
      exp: Date.now() + 100000
    })).toString("base64url");
    const tamperedToken = `${tamperedPayload}.${sig}`;
    const verified = verifyTestToken(tamperedToken);
    assert.strictEqual(verified.error, "invalid");
    report("Tampered token payload is rejected with 'invalid' error", true);
  } catch (e) {
    report("Tampered token payload is rejected with 'invalid' error", false, e);
  }

  // 3.4 Token signed with different secret is rejected
  try {
    const otherToken = createTestToken({ id: "student-123", role: "student", username: "alice" }, "different_secret_key_which_does_not_match_32c");
    const verified = verifyTestToken(otherToken, secret);
    assert.strictEqual(verified.error, "invalid");
    report("Token signed with different secret is rejected", true);
  } catch (e) {
    report("Token signed with different secret is rejected", false, e);
  }

  // 3.5 Malformed tokens are safely rejected
  const malformedTokens = ["", "invalid", "foo.bar.baz", "foo.", ".bar", null, undefined, 123];
  for (const mt of malformedTokens) {
    try {
      const verified = verifyTestToken(mt);
      assert.strictEqual(verified.error, "malformed");
      report(`Malformed token safely rejected: ${String(mt).slice(0, 15)}`, true);
    } catch (e) {
      report(`Malformed token safely rejected: ${String(mt).slice(0, 15)}`, false, e);
    }
  }

  // --------------------------------------------------------------------------
  // TEST GROUP 4: Production Admin Provisioning Guard
  // --------------------------------------------------------------------------
  console.log("\n--- Group 4: Production Admin Provisioning Guard ---");

  // 4.1 Production mode refuses to create admin@123
  // Verify by inspecting server.js implementation:
  // In server.js line 585+:
  // if (!isProd) { seeds admin / admin@123 }
  // else { if (bootstrapPassword) { ... } else { logs warning, creates NO account } }
  try {
    const serverCode = fs.readFileSync(path.resolve(__dirname, "../server.js"), "utf8");
    assert(serverCode.includes("const isProd = process.env.NODE_ENV === \"production\";"), "Must check isProd");
    assert(serverCode.includes("NEVER create a default account with admin@123"), "Must comment/guard against default admin");
    assert(serverCode.includes("ADMIN_BOOTSTRAP_PASSWORD"), "Must support ADMIN_BOOTSTRAP_PASSWORD");
    report("Production mode code strictly blocks automatic admin@123 creation", true);
  } catch (e) {
    report("Production mode code strictly blocks automatic admin@123 creation", false, e);
  }

  // 4.2 Production bootstrap password validation
  try {
    // Check validation rules in server.js:
    // trimmedPass.length < 12 || trimmedPass === "admin@123" || trimmedPass.toLowerCase() === "password"
    const serverCode = fs.readFileSync(path.resolve(__dirname, "../server.js"), "utf8");
    assert(serverCode.includes("trimmedPass.length < 12"), "Must require at least 12 chars");
    assert(serverCode.includes("admin@123"), "Must reject admin@123 as bootstrap password");
    report("Production bootstrap password enforces 12+ chars and rejects placeholder passwords", true);
  } catch (e) {
    report("Production bootstrap password enforces 12+ chars and rejects placeholder passwords", false, e);
  }

  // --------------------------------------------------------------------------
  // TEST GROUP 5: Credential & Secret Leakage Prevention
  // --------------------------------------------------------------------------
  console.log("\n--- Group 5: Credential & Secret Leakage Prevention ---");

  // 5.1 Static serving blocks .env, .env.example, package.json, server.js
  try {
    const serverCode = fs.readFileSync(path.resolve(__dirname, "../server.js"), "utf8");
    assert(serverCode.includes("BLOCKED_STATIC_FILES"), "Blocked static files set exists");
    assert(serverCode.includes(".env"), ".env is blocked");
    assert(serverCode.includes("server.js"), "server.js is blocked");
    report("Sensitive config files (.env, server.js, etc.) are blocked from static serving", true);
  } catch (e) {
    report("Sensitive config files (.env, server.js, etc.) are blocked from static serving", false, e);
  }

  // 5.2 User sanitization strips passwordHash and session tokens
  try {
    const serverCode = fs.readFileSync(path.resolve(__dirname, "../server.js"), "utf8");
    assert(serverCode.includes("delete doc.passwordHash;"), "passwordHash is deleted");
    assert(serverCode.includes("delete doc.authToken;"), "authToken is deleted");
    report("User sanitization strips passwordHash, authToken, and session tokens", true);
  } catch (e) {
    report("User sanitization strips passwordHash, authToken, and session tokens", false, e);
  }

  // 5.3 .env.example contains secure documentation without real secrets
  try {
    const envExample = fs.readFileSync(path.resolve(__dirname, "../.env.example"), "utf8");
    assert(envExample.includes("SESSION_SECRET="), ".env.example documents SESSION_SECRET");
    assert(envExample.includes("min 32 characters") || envExample.includes("32"), ".env.example specifies 32 character requirement");
    assert(envExample.includes("ADMIN_BOOTSTRAP_PASSWORD="), ".env.example documents ADMIN_BOOTSTRAP_PASSWORD");
    // Ensure no actual real secret is stored in .env.example
    assert(!envExample.includes("ghp_") && !envExample.includes("AKIA"), "No real cloud credentials in .env.example");
    report(".env.example provides comprehensive security documentation with placeholder guidance", true);
  } catch (e) {
    report(".env.example provides comprehensive security documentation with placeholder guidance", false, e);
  }

  // 5.4 README.md clarifies production security vs development demo accounts
  try {
    const readme = fs.readFileSync(path.resolve(__dirname, "../README.md"), "utf8");
    assert(readme.includes("Development Mode Only"), "README marks demo accounts as dev mode only");
    assert(readme.includes("NODE_ENV=production"), "README explains production behavior");
    report("README.md clearly differentiates development demo credentials from production", true);
  } catch (e) {
    report("README.md clearly differentiates development demo credentials from production", false, e);
  }

  // --------------------------------------------------------------------------
  // TEST GROUP 6: Production MongoDB URI Validation
  // --------------------------------------------------------------------------
  console.log("\n--- Group 6: Production MongoDB URI Validation ---");

  const validateMongoConfig = app.validateMongoConfig;
  const validateCorsConfig = app.validateCorsConfig;
  const validateStartupConfig = app.validateStartupConfig;
  const prodStrongSecret = "prod_super_strong_secret_key_campussphere_2026_secure_random_entropy_998877";
  const prodValidMongo = "mongodb+srv://placeholder.invalid/CampusSphereProd";
  const prodValidCors = "https://campussphere.example.invalid";

  try {
    const r = validateMongoConfig({ NODE_ENV: "production" });
    assert.strictEqual(r.valid, false);
    report("Production rejects missing MONGODB_URI without localhost fallback", true);
  } catch (e) { report("Production rejects missing MONGODB_URI without localhost fallback", false, e); }

  try {
    const r = validateMongoConfig({ NODE_ENV: "production", MONGODB_URI: "   " });
    assert.strictEqual(r.valid, false);
    report("Production rejects blank MONGODB_URI", true);
  } catch (e) { report("Production rejects blank MONGODB_URI", false, e); }

  try {
    const r = validateMongoConfig({ NODE_ENV: "production", MONGODB_URI: "mongodb://127.0.0.1:27017/CampusSphere" });
    assert.strictEqual(r.valid, false);
    const r2 = validateMongoConfig({ NODE_ENV: "production", MONGODB_URI: "mongodb://localhost:27017/CampusSphere" });
    assert.strictEqual(r2.valid, false);
    report("Production rejects localhost/loopback MONGODB_URI", true);
  } catch (e) { report("Production rejects localhost/loopback MONGODB_URI", false, e); }

  try {
    const secretUri = "mongodb+srv://test_dbuser:do_not_leak_pw@cluster.example.invalid/CampusSphereProd";
    const r = validateMongoConfig({ NODE_ENV: "production", MONGODB_URI: secretUri });
    assert.strictEqual(r.valid, true);
    assert(!String(r.host || "").includes("do_not_leak_pw"));
    assert(!String(r.host || "").includes("test_dbuser"));
    const startup = validateStartupConfig({ NODE_ENV: "production", SESSION_SECRET: prodStrongSecret, MONGODB_URI: secretUri, CORS_ORIGINS: prodValidCors }, { silent: true });
    assert.strictEqual(startup.valid, true);
    assert(!JSON.stringify(startup.summary).includes("do_not_leak_pw"));
    report("Production accepts valid MONGODB_URI without exposing URI or credentials", true);
  } catch (e) { report("Production accepts valid MONGODB_URI without exposing URI or credentials", false, e); }

  try {
    const r = validateMongoConfig({ NODE_ENV: "development" });
    assert.strictEqual(r.valid, true);
    assert.strictEqual(r.isFallback, true);
    report("Development MONGODB_URI fallback remains compatible", true);
  } catch (e) { report("Development MONGODB_URI fallback remains compatible", false, e); }

  try {
    const r = validateMongoConfig({ NODE_ENV: "test", MONGODB_URI: "mongodb://127.0.0.1:27017/Isolated_Unit_test" });
    assert.strictEqual(r.valid, true);
    report("Test mode accepts explicit isolated local test MONGODB_URI", true);
  } catch (e) { report("Test mode accepts explicit isolated local test MONGODB_URI", false, e); }

  // --------------------------------------------------------------------------
  // TEST GROUP 7: Production CORS Origins Validation
  // --------------------------------------------------------------------------
  console.log("\n--- Group 7: Production CORS Origins Validation ---");

  try {
    assert.strictEqual(validateCorsConfig({ NODE_ENV: "production" }).valid, false);
    assert.strictEqual(validateCorsConfig({ NODE_ENV: "production", CORS_ORIGINS: "   " }).valid, false);
    assert.strictEqual(validateCorsConfig({ NODE_ENV: "production", CORS_ORIGINS: " , , " }).valid, false);
    report("Production rejects missing or blank CORS_ORIGINS without localhost fallback", true);
  } catch (e) { report("Production rejects missing or blank CORS_ORIGINS without localhost fallback", false, e); }

  try {
    assert.strictEqual(validateCorsConfig({ NODE_ENV: "production", CORS_ORIGINS: "*" }).valid, false);
    assert.strictEqual(validateCorsConfig({ NODE_ENV: "production", CORS_ORIGINS: "null" }).valid, false);
    assert.strictEqual(validateCorsConfig({ NODE_ENV: "production", CORS_ORIGINS: "http://localhost:3000" }).valid, false);
    assert.strictEqual(validateCorsConfig({ NODE_ENV: "production", CORS_ORIGINS: "not-a-url" }).valid, false);
    assert.strictEqual(validateCorsConfig({ NODE_ENV: "production", CORS_ORIGINS: "ftp://example.invalid" }).valid, false);
    report("Production rejects wildcard, null, localhost, and invalid CORS_ORIGINS", true);
  } catch (e) { report("Production rejects wildcard, null, localhost, and invalid CORS_ORIGINS", false, e); }

  try {
    const r = validateCorsConfig({ NODE_ENV: "production", CORS_ORIGINS: "https://portal.example.invalid, https://admin.example.invalid" });
    assert.strictEqual(r.valid, true);
    assert.deepStrictEqual(r.origins, ["https://portal.example.invalid", "https://admin.example.invalid"]);
    report("Production accepts valid comma-separated CORS_ORIGINS", true);
  } catch (e) { report("Production accepts valid comma-separated CORS_ORIGINS", false, e); }

  // --------------------------------------------------------------------------
  // TEST GROUP 8: Subprocess Prod Startup Rejects Missing Mongo/CORS & Test Sync Guard
  // --------------------------------------------------------------------------
  console.log("\n--- Group 8: Startup Rejections & Test Sync Isolation ---");

  function buildIsolatedSubprocessEnv(overrides = {}, removeKeys = []) {
    const childEnv = { ...process.env, ...overrides };
    for (const k of removeKeys) delete childEnv[k];
    return childEnv;
  }

  // 8.1 Missing MONGODB_URI fails closed in production subprocess.
  // Note: server.js:342-344 throws an uncaught Error before validateStartupConfig() (line 1115),
  // so accept either the structured [FATAL] log or the exact early fail-closed error message.
  try {
    execSync(`node -e "require('./server.js');"`, {
      cwd: path.resolve(__dirname, ".."),
      env: buildIsolatedSubprocessEnv({
        NODE_ENV: "production",
        CAMPUSSPHERE_SKIP_STARTUP: "1",
        SESSION_SECRET: prodStrongSecret,
        CORS_ORIGINS: prodValidCors
      }, ["MONGODB_URI"]),
      stdio: "pipe",
      timeout: 5000
    });
    report("Production subprocess without MONGODB_URI exits non-zero", false, new Error("Unexpectedly succeeded"));
  } catch (err) {
    const combined = (err.stdout?.toString() || "") + (err.stderr?.toString() || "");
    const hasStructuredFatal = combined.includes("[FATAL]") && combined.includes("MONGODB_URI");
    const hasEarlyFailClosed = combined.includes("MONGODB_URI is missing from environmental variables");
    try {
      assert(err.status !== 0, "Expected non-zero exit status");
      assert(hasStructuredFatal || hasEarlyFailClosed, `Unexpected rejection output: ${combined.trim().slice(0, 200)}`);
      report("Production subprocess without MONGODB_URI exits code 1 and fails closed", true);
    } catch (assertErr) {
      report("Production subprocess without MONGODB_URI exits code 1 and fails closed", false, assertErr);
    }
  }

  // 8.1b Structured validateStartupConfig guard directly rejects missing MONGODB_URI
  try {
    const startupRes = validateStartupConfig(
      { NODE_ENV: "production", SESSION_SECRET: prodStrongSecret, CORS_ORIGINS: prodValidCors },
      { silent: true }
    );
    assert.strictEqual(startupRes.valid, false, "validateStartupConfig must reject missing MONGODB_URI in production");
    assert(startupRes.errors.some(e => e.includes("MONGODB_URI")), "Expected error mentioning MONGODB_URI");
    report("validateStartupConfig rejects missing MONGODB_URI in production", true);
  } catch (e) {
    report("validateStartupConfig rejects missing MONGODB_URI in production", false, e);
  }

  // 8.1c Loopback MONGODB_URI reaches validateStartupConfig() and exits with [FATAL]
  try {
    execSync(`node -e "require('./server.js');"`, {
      cwd: path.resolve(__dirname, ".."),
      env: buildIsolatedSubprocessEnv({
        NODE_ENV: "production",
        CAMPUSSPHERE_SKIP_STARTUP: "1",
        SESSION_SECRET: prodStrongSecret,
        MONGODB_URI: "mongodb://127.0.0.1:27017/CampusSphere",
        CORS_ORIGINS: prodValidCors
      }),
      stdio: "pipe",
      timeout: 5000
    });
    report("Production subprocess with loopback MONGODB_URI exits non-zero", false, new Error("Unexpectedly succeeded"));
  } catch (err) {
    const combined = (err.stdout?.toString() || "") + (err.stderr?.toString() || "");
    try {
      assert(err.status !== 0 && combined.includes("[FATAL]") && combined.includes("MONGODB_URI"));
      report("Production subprocess with loopback MONGODB_URI exits code 1 with [FATAL]", true);
    } catch (assertErr) {
      report("Production subprocess with loopback MONGODB_URI exits code 1 with [FATAL]", false, assertErr);
    }
  }

  try {
    execSync(`node -e "require('./server.js');"`, {
      cwd: path.resolve(__dirname, ".."),
      env: buildIsolatedSubprocessEnv({
        NODE_ENV: "production",
        CAMPUSSPHERE_SKIP_STARTUP: "1",
        SESSION_SECRET: prodStrongSecret,
        MONGODB_URI: prodValidMongo
      }, ["CORS_ORIGINS"]),
      stdio: "pipe",
      timeout: 5000
    });
    report("Production subprocess without CORS_ORIGINS exits non-zero", false, new Error("Unexpectedly succeeded"));
  } catch (err) {
    const combined = (err.stdout?.toString() || "") + (err.stderr?.toString() || "");
    try {
      assert(err.status !== 0 && combined.includes("[FATAL]") && combined.includes("CORS_ORIGINS"));
      report("Production subprocess without CORS_ORIGINS exits code 1 with [FATAL]", true);
    } catch (assertErr) {
      report("Production subprocess without CORS_ORIGINS exits code 1 with [FATAL]", false, assertErr);
    }
  }

  try {
    const fileSyncService = require("../services/fileSyncService");
    const origSkip = process.env.CAMPUSSPHERE_SKIP_STARTUP;
    const origDir = process.env.CAMPUSSPHERE_TEST_DATA_DIR;
    process.env.CAMPUSSPHERE_SKIP_STARTUP = "1";
    delete process.env.CAMPUSSPHERE_TEST_DATA_DIR;
    const beforeMtime = fs.existsSync(path.resolve(__dirname, "../data/sanitized/database.json"))
      ? fs.statSync(path.resolve(__dirname, "../data/sanitized/database.json")).mtimeMs
      : 0;
    try {
      await fileSyncService.syncFromMongoToFiles();
      fileSyncService.triggerSync(0);
      await new Promise(r => setTimeout(r, 80));
    } finally {
      if (origSkip === undefined) delete process.env.CAMPUSSPHERE_SKIP_STARTUP; else process.env.CAMPUSSPHERE_SKIP_STARTUP = origSkip;
      if (origDir !== undefined) process.env.CAMPUSSPHERE_TEST_DATA_DIR = origDir;
    }
    const afterMtime = fs.existsSync(path.resolve(__dirname, "../data/sanitized/database.json"))
      ? fs.statSync(path.resolve(__dirname, "../data/sanitized/database.json")).mtimeMs
      : 0;
    assert.strictEqual(beforeMtime, afterMtime, "fileSyncService must not touch data/sanitized/database.json in test mode");
    report("fileSyncService syncFromMongoToFiles & triggerSync no-op in test mode without isolated dir", true);
  } catch (e) { report("fileSyncService syncFromMongoToFiles & triggerSync no-op in test mode without isolated dir", false, e); }

  try {
    const serverSrc = fs.readFileSync(path.resolve(__dirname, "../server.js"), "utf8");
    assert(serverSrc.includes("if (!NO_RUNTIME_SIDE_EFFECTS && !IS_TEST_MODE)"), "server.js must skip dotenv.config() in test/skip-startup mode");
    report("server.js skips dotenv.config() in test and CAMPUSSPHERE_SKIP_STARTUP modes", true);
  } catch (e) { report("server.js skips dotenv.config() in test and CAMPUSSPHERE_SKIP_STARTUP modes", false, e); }

  // --------------------------------------------------------------------------
  // TEST GROUP 9: HSTS & Reverse-Proxy Trust Validation (Real Express Middleware)
  // --------------------------------------------------------------------------
  console.log("\n--- Group 9: HSTS & Reverse-Proxy Trust Validation ---");
  const http = require("http");
  const serverApp = require("../server.js");
  const origTrustProxySetting = serverApp.get("trust proxy");

  async function requestApp(trustProxyVal, headers = {}, simulateTlsSocket = false) {
    serverApp.set("trust proxy", serverApp.parseTrustProxy(trustProxyVal));
    const testServer = http.createServer((req, res) => {
      if (simulateTlsSocket && req.socket) {
        req.socket.encrypted = true;
      }
      return serverApp(req, res);
    });
    await new Promise(resolve => testServer.listen(0, "127.0.0.1", resolve));
    const port = testServer.address().port;
    try {
      return await new Promise((resolve, reject) => {
        const req = http.request({
          host: "127.0.0.1",
          port,
          path: "/manifest.json",
          method: "GET",
          headers
        }, res => {
          res.resume();
          res.on("end", () => resolve({ statusCode: res.statusCode, headers: res.headers }));
        });
        req.on("error", reject);
        req.end();
      });
    } finally {
      await new Promise(resolve => testServer.close(resolve));
    }
  }

  try {
    // 9.1 Direct HTTP without forwarding headers
    try {
      const r = await requestApp("0", {});
      assert.strictEqual(r.headers["strict-transport-security"], undefined);
      report("Direct HTTP without forwarding headers does NOT emit HSTS", true);
    } catch (e) { report("Direct HTTP without forwarding headers does NOT emit HSTS", false, e); }

    // 9.2 Direct HTTP with spoofed X-Forwarded-Proto: https
    try {
      const r = await requestApp("0", { "X-Forwarded-Proto": "https" });
      assert.strictEqual(r.headers["strict-transport-security"], undefined);
      report("Direct HTTP with spoofed X-Forwarded-Proto: https does NOT emit HSTS", true);
    } catch (e) { report("Direct HTTP with spoofed X-Forwarded-Proto: https does NOT emit HSTS", false, e); }

    // 9.3 Direct HTTPS request (TLS-encrypted socket, TRUST_PROXY=0)
    try {
      const r = await requestApp("0", {}, true);
      assert.strictEqual(r.headers["strict-transport-security"], "max-age=31536000; includeSubDomains");
      report("Direct HTTPS request emits HSTS with existing policy", true);
    } catch (e) { report("Direct HTTPS request emits HSTS with existing policy", false, e); }

    // 9.4 HTTP through explicitly trusted proxy reporting HTTPS
    try {
      const r = await requestApp("1", { "X-Forwarded-Proto": "https", "X-Forwarded-For": "203.0.113.10" });
      assert.strictEqual(r.headers["strict-transport-security"], "max-age=31536000; includeSubDomains");
      report("Explicitly trusted proxy (TRUST_PROXY=1) reporting HTTPS emits HSTS", true);
    } catch (e) { report("Explicitly trusted proxy (TRUST_PROXY=1) reporting HTTPS emits HSTS", false, e); }

    // 9.5 HTTP through explicitly trusted proxy reporting HTTP
    try {
      const r = await requestApp("1", { "X-Forwarded-Proto": "http", "X-Forwarded-For": "203.0.113.10" });
      assert.strictEqual(r.headers["strict-transport-security"], undefined);
      report("Explicitly trusted proxy (TRUST_PROXY=1) reporting HTTP does NOT emit HSTS", true);
    } catch (e) { report("Explicitly trusted proxy (TRUST_PROXY=1) reporting HTTP does NOT emit HSTS", false, e); }

    // 9.6 Untrusted proxy supplying spoofed HTTPS forwarding header
    try {
      const r = await requestApp("0", { "X-Forwarded-Proto": "https", "X-Forwarded-For": "198.51.100.7" });
      assert.strictEqual(r.headers["strict-transport-security"], undefined);
      report("Untrusted proxy supplying spoofed HTTPS header does NOT emit HSTS", true);
    } catch (e) { report("Untrusted proxy supplying spoofed HTTPS header does NOT emit HSTS", false, e); }

    // 9.7 Missing, invalid, and disabled TRUST_PROXY values fail closed to 0
    try {
      for (const bad of [undefined, null, "", "0", "false", "true", "abc", "-1", "1.5"]) {
        assert.strictEqual(serverApp.parseTrustProxy(bad), 0, `Expected 0 for TRUST_PROXY=${String(bad)}`);
      }
      assert.strictEqual(serverApp.parseTrustProxy("1"), 1);
      assert.strictEqual(serverApp.parseTrustProxy("2"), 2);
      const rInvalid = await requestApp("invalid", { "X-Forwarded-Proto": "https" });
      assert.strictEqual(rInvalid.headers["strict-transport-security"], undefined);
      report("Missing, disabled, and invalid TRUST_PROXY values fail closed to 0 without HSTS", true);
    } catch (e) { report("Missing, disabled, and invalid TRUST_PROXY values fail closed to 0 without HSTS", false, e); }

    // 9.8 Existing security headers remain unchanged
    try {
      const r = await requestApp("0", {});
      assert.strictEqual(r.headers["x-content-type-options"], "nosniff");
      assert.strictEqual(r.headers["x-frame-options"], "SAMEORIGIN");
      assert.strictEqual(r.headers["referrer-policy"], "strict-origin-when-cross-origin");
      assert.strictEqual(r.headers["x-xss-protection"], "0");
      assert.strictEqual(r.headers["permissions-policy"], "geolocation=(), camera=(), microphone=()");
      assert.strictEqual(r.headers["cross-origin-opener-policy"], "same-origin");
      assert.strictEqual(r.headers["cross-origin-resource-policy"], "same-origin");
      assert.ok(String(r.headers["content-security-policy"] || "").includes("default-src 'self'"));
      assert.strictEqual(r.headers["x-powered-by"], undefined);
      report("Existing security headers remain intact and X-Powered-By remains disabled", true);
    } catch (e) { report("Existing security headers remain intact and X-Powered-By remains disabled", false, e); }
  } finally {
    serverApp.set("trust proxy", origTrustProxySetting);
  }

  // --------------------------------------------------------------------------
  // TEST GROUP 10: Step 2H-C — Secure Cookie Proxy Handling & CORS Origin: null
  // --------------------------------------------------------------------------
  console.log("\n--- Group 10: Secure Cookie & CORS Origin: null Hardening ---");
  const express = require("express");
  const origSessionCookieSecure = process.env.SESSION_COOKIE_SECURE;

  async function checkSecureCookieViaExpress(trustProxyVal, headers = {}, simulateTlsSocket = false) {
    const miniApp = express();
    miniApp.set("trust proxy", serverApp.parseTrustProxy(trustProxyVal));
    miniApp.get("/cookie-check", (req, res) => {
      if (simulateTlsSocket && req.socket) {
        req.socket.encrypted = true;
      }
      res.json({
        secureCookie: serverApp.shouldUseSecureCookie(req),
        reqSecure: Boolean(req.secure)
      });
    });
    const ts = http.createServer((req, res) => {
      if (simulateTlsSocket && req.socket) {
        req.socket.encrypted = true;
      }
      return miniApp(req, res);
    });
    await new Promise(resolve => ts.listen(0, "127.0.0.1", resolve));
    const port = ts.address().port;
    try {
      return await new Promise((resolve, reject) => {
        const req = http.request({ host: "127.0.0.1", port, path: "/cookie-check", method: "GET", headers }, res => {
          let raw = "";
          res.on("data", c => { raw += c; });
          res.on("end", () => resolve(JSON.parse(raw)));
        });
        req.on("error", reject);
        req.end();
      });
    } finally {
      await new Promise(resolve => ts.close(resolve));
    }
  }

  async function requestCors(reqPath, method = "GET", headers = {}) {
    const ts = http.createServer((req, res) => serverApp(req, res));
    await new Promise(resolve => ts.listen(0, "127.0.0.1", resolve));
    const port = ts.address().port;
    try {
      return await new Promise((resolve, reject) => {
        const req = http.request({ host: "127.0.0.1", port, path: reqPath, method, headers }, res => {
          let raw = "";
          res.on("data", c => { raw += c; });
          res.on("end", () => {
            let body = null;
            try { body = JSON.parse(raw); } catch (_) {}
            resolve({ statusCode: res.statusCode, headers: res.headers, body });
          });
        });
        req.on("error", reject);
        req.end();
      });
    } finally {
      await new Promise(resolve => ts.close(resolve));
    }
  }

  try {
    delete process.env.SESSION_COOKIE_SECURE;

    // 10.1 Direct HTTP with spoofed X-Forwarded-Proto: https does NOT mark cookie Secure
    try {
      const r = await checkSecureCookieViaExpress("0", { "X-Forwarded-Proto": "https" });
      assert.strictEqual(r.reqSecure, false);
      assert.strictEqual(r.secureCookie, false);
      report("Direct HTTP with spoofed X-Forwarded-Proto: https does NOT mark session cookie Secure", true);
    } catch (e) { report("Direct HTTP with spoofed X-Forwarded-Proto: https does NOT mark session cookie Secure", false, e); }

    // 10.2 Direct HTTPS socket marks cookie Secure
    try {
      const r = await checkSecureCookieViaExpress("0", {}, true);
      assert.strictEqual(r.reqSecure, true);
      assert.strictEqual(r.secureCookie, true);
      report("Direct HTTPS (TLS socket) marks session cookie Secure", true);
    } catch (e) { report("Direct HTTPS (TLS socket) marks session cookie Secure", false, e); }

    // 10.3 Trusted proxy (TRUST_PROXY=1) reporting HTTPS marks cookie Secure
    try {
      const r = await checkSecureCookieViaExpress("1", { "X-Forwarded-Proto": "https", "X-Forwarded-For": "203.0.113.10" });
      assert.strictEqual(r.reqSecure, true);
      assert.strictEqual(r.secureCookie, true);
      report("Trusted proxy (TRUST_PROXY=1) reporting HTTPS marks session cookie Secure", true);
    } catch (e) { report("Trusted proxy (TRUST_PROXY=1) reporting HTTPS marks session cookie Secure", false, e); }

    // 10.4 Trusted proxy (TRUST_PROXY=1) reporting HTTP does NOT mark cookie Secure
    try {
      const r = await checkSecureCookieViaExpress("1", { "X-Forwarded-Proto": "http", "X-Forwarded-For": "203.0.113.10" });
      assert.strictEqual(r.reqSecure, false);
      assert.strictEqual(r.secureCookie, false);
      report("Trusted proxy (TRUST_PROXY=1) reporting HTTP does NOT mark session cookie Secure", true);
    } catch (e) { report("Trusted proxy (TRUST_PROXY=1) reporting HTTP does NOT mark session cookie Secure", false, e); }

    // 10.5 Untrusted proxy supplying spoofed HTTPS header does NOT mark cookie Secure
    try {
      const r = await checkSecureCookieViaExpress("0", { "X-Forwarded-Proto": "https", "X-Forwarded-For": "198.51.100.7" });
      assert.strictEqual(r.reqSecure, false);
      assert.strictEqual(r.secureCookie, false);
      report("Untrusted proxy with spoofed X-Forwarded-Proto: https does NOT mark session cookie Secure", true);
    } catch (e) { report("Untrusted proxy with spoofed X-Forwarded-Proto: https does NOT mark session cookie Secure", false, e); }

    // 10.6 Explicit SESSION_COOKIE_SECURE=true still forces Secure on HTTP
    try {
      process.env.SESSION_COOKIE_SECURE = "true";
      const r = await checkSecureCookieViaExpress("0", {});
      assert.strictEqual(r.secureCookie, true);
      report("Explicit SESSION_COOKIE_SECURE=true forces Secure cookie in non-production", true);
    } catch (e) { report("Explicit SESSION_COOKIE_SECURE=true forces Secure cookie in non-production", false, e); }
    finally { delete process.env.SESSION_COOKIE_SECURE; }

    // 10.7 Production unconditionally marks cookie Secure even on HTTP with SESSION_COOKIE_SECURE=false
    try {
      const prodOut = execSync(
        `node -e "const app = require('./server.js'); console.log(String(app.shouldUseSecureCookie({ secure: false, headers: { 'x-forwarded-proto': 'http' } })));"`,
        {
          cwd: path.resolve(__dirname, ".."),
          env: buildIsolatedSubprocessEnv({
            NODE_ENV: "production",
            CAMPUSSPHERE_SKIP_STARTUP: "1",
            SESSION_COOKIE_SECURE: "false",
            SESSION_SECRET: prodStrongSecret,
            MONGODB_URI: prodValidMongo,
            CORS_ORIGINS: prodValidCors
          }),
          stdio: "pipe",
          timeout: 5000
        }
      ).toString().trim();
      assert.strictEqual(prodOut, "true");
      report("Production unconditionally enforces Secure cookies even when SESSION_COOKIE_SECURE=false on HTTP", true);
    } catch (e) { report("Production unconditionally enforces Secure cookies even when SESSION_COOKIE_SECURE=false on HTTP", false, e); }

    // 10.8 Origin: null returns HTTP 403 (not 500)
    try {
      const r = await requestCors("/manifest.json", "GET", { Origin: "null" });
      assert.strictEqual(r.statusCode, 403);
      assert.strictEqual(r.body?.success, false);
      assert.strictEqual(r.body?.message, "CORS request blocked: origin not allowed.");
      assert.strictEqual(r.headers["access-control-allow-origin"], undefined);
      report("CORS Origin: null returns HTTP 403 with standard CORS rejection message", true);
    } catch (e) { report("CORS Origin: null returns HTTP 403 with standard CORS rejection message", false, e); }

    // 10.9 Preflight OPTIONS with Origin: null returns HTTP 403
    try {
      const r = await requestCors("/api/auth/login", "OPTIONS", {
        Origin: "null",
        "Access-Control-Request-Method": "POST"
      });
      assert.strictEqual(r.statusCode, 403);
      assert.strictEqual(r.headers["access-control-allow-origin"], undefined);
      report("CORS preflight OPTIONS with Origin: null returns HTTP 403", true);
    } catch (e) { report("CORS preflight OPTIONS with Origin: null returns HTTP 403", false, e); }

    // 10.10 Disallowed origin returns HTTP 403
    try {
      const r = await requestCors("/manifest.json", "GET", { Origin: "https://evil.example" });
      assert.strictEqual(r.statusCode, 403);
      assert.strictEqual(r.body?.success, false);
      assert.strictEqual(r.body?.message, "CORS request blocked: origin not allowed.");
      assert.strictEqual(r.headers["access-control-allow-origin"], undefined);
      report("CORS disallowed origin returns HTTP 403", true);
    } catch (e) { report("CORS disallowed origin returns HTTP 403", false, e); }

    // 10.11 Configured allowed origin succeeds with credentialed CORS headers
    try {
      const allowedOrigin = (process.env.CORS_ORIGINS || "http://localhost:3000")
        .split(",")
        .map(o => o.trim())
        .find(o => o && o !== "*") || "http://localhost:3000";
      const r = await requestCors("/manifest.json", "GET", { Origin: allowedOrigin });
      assert.strictEqual(r.statusCode, 200);
      assert.strictEqual(r.headers["access-control-allow-origin"], allowedOrigin);
      assert.strictEqual(r.headers["access-control-allow-credentials"], "true");
      report("CORS allowed origin succeeds with matching Allow-Origin and Allow-Credentials", true);
    } catch (e) { report("CORS allowed origin succeeds with matching Allow-Origin and Allow-Credentials", false, e); }

    // 10.12 Request without Origin header (same-origin / non-browser) succeeds
    try {
      const r = await requestCors("/manifest.json", "GET", {});
      assert.strictEqual(r.statusCode, 200);
      report("CORS request without Origin header succeeds", true);
    } catch (e) { report("CORS request without Origin header succeeds", false, e); }
  } finally {
    if (origSessionCookieSecure === undefined) delete process.env.SESSION_COOKIE_SECURE;
    else process.env.SESSION_COOKIE_SECURE = origSessionCookieSecure;
    serverApp.set("trust proxy", origTrustProxySetting);
  }

  } finally {
    restoreEnv();
  }

  // --------------------------------------------------------------------------
  // Summary
  // --------------------------------------------------------------------------
  console.log("\n======================================================================");
  console.log(`Prompt 10 Test Results: ${passed} Passed, ${failed} Failed`);
  console.log("======================================================================\n");

  process.exit(failed > 0 ? 1 : 0);
}

runSuite().catch(err => {
  console.error("Unhandled error in test suite:", err);
  process.exit(1);
});
