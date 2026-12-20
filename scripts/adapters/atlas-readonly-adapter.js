// scripts/adapters/atlas-readonly-adapter.js
// Isolated, Read-Only MongoDB Adapter for the AcademicStore Consistency Scanner
// CampusSphere — Bharatesh College of Computer Applications, Belagavi
// Phase 8 Section 3.3.3.20 (Round 3.28 -> Round 3.30 Hardening)
//
// SECURITY GUARANTEES:
// - Never imports server.js, models/*, scripts/migrate-academic-years.js, or dotenv.
// - Never reads .env or process.env.MONGODB_URI; never connects during require().
// - Never uses mongoose.connect() or mongoose.connection; owns only an isolated createConnection().
// - Leaves scripts/audit-academic-store-consistency.js live-DB rejection contract untouched.
// - In Round 3.30, live MongoDB Atlas / non-loopback production connections remain strictly disabled.

const dns = require("dns");
const net = require("net");
const tls = require("tls");
const mongoose = require("mongoose");
const {
  PRIMARY_PROJECTIONS,
  DEFAULT_SCAN_LIMITS,
  resolveScannerLimits,
  classifyKeysetId,
  auditAcademicStoreConsistency
} = require("../audit-academic-store-consistency");

// Non-serializable capability token strictly authorizing unauthenticated disposable local test harness behavior
const LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN = Symbol.for("CampusSphere.Round3_30.LocalTestHarnessToken");

// Authoritative mapping from scanner logical keys -> MongoDB pluralized collection names
const APPROVED_COLLECTION_MAP = Object.freeze(
  Object.assign(Object.create(null), {
    academicYears: "academicyears",
    users: "users",
    attendance: "attendances",
    marks: "marks",
    assignments: "assignments",
    notes: "notes",
    notices: "notices",
    timetables: "timetables",
    academicStores: "academicstores"
  })
);

const APPROVED_REAL_COLLECTION_NAMES = Object.freeze(Object.values(APPROVED_COLLECTION_MAP));

const DEFAULT_ADAPTER_TIMEOUTS = Object.freeze({
  serverSelectionTimeoutMS: 5000,
  connectTimeoutMS: 5000,
  socketTimeoutMS: 15000,
  queryTimeoutMS: 5000,
  minQueryTimeoutMS: 200,
  maxQueryTimeoutMS: 15000,
  shutdownTimeoutMS: 5000
});

const ALLOWED_URI_QUERY_PARAMS = Object.freeze(new Set([
  "authsource",
  "replicaset",
  "appname",
  "tls",
  "ssl"
]));

const FORBIDDEN_PRIVILEGE_ACTIONS = Object.freeze(new Set([
  "insert",
  "update",
  "remove",
  "createindex",
  "dropindex",
  "createcollection",
  "dropcollection",
  "collmod",
  "renamecollection",
  "applyops",
  "killanycursor",
  "killop",
  "bypassdocumentvalidation",
  "eval",
  "anyaction",
  "inprog",
  "unlock"
]));

const FORBIDDEN_BUILT_IN_ROLES = Object.freeze(new Set([
  "readwrite",
  "readwriteanydatabase",
  "readanydatabase",
  "dbadmin",
  "dbadminanydatabase",
  "dbowner",
  "useradmin",
  "useradminanydatabase",
  "clusteradmin",
  "clustermonitor",
  "hostmanager",
  "atlasadmin",
  "root",
  "backup",
  "restore"
]));

const ALLOWED_SRV_TXT_KEYS = Object.freeze(new Set(["authsource", "replicaset", "loadbalanced"]));
const SYSTEM_DATABASES = Object.freeze(new Set(["admin", "local", "config"]));
const APPROVED_ATLAS_HOST_REGEX = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.mongodb\.net$/i;

function scrubSensitiveMessage(msg) {
  return String(msg || "Unknown error")
    .replace(/mongodb(\+srv)?:\/\/[^/\s@]+@/gi, "mongodb$1://***:***@")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted-email]");
}

function createScrubbedMongoError(rawErr, fallbackCode) {
  const errObj = rawErr && typeof rawErr === "object" ? rawErr : { message: String(rawErr || "Unknown error") };
  const safeMsg = scrubSensitiveMessage(errObj.message || String(rawErr || "Unknown error"));
  const wrapped = new Error(safeMsg);
  if (typeof errObj.code === "number" || typeof errObj.code === "string") {
    wrapped.code = errObj.code;
  } else if (fallbackCode) {
    wrapped.code = fallbackCode;
  }
  if (typeof errObj.codeName === "string" && /^[A-Za-z0-9_]+$/.test(errObj.codeName)) {
    wrapped.codeName = errObj.codeName;
  }
  return wrapped;
}

function isPlainObject(val) {
  if (!val || typeof val !== "object" || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function hasOwn(obj, prop) {
  return Boolean(obj) && Object.prototype.hasOwnProperty.call(obj, prop);
}

function ipv4ToUint32(ip) {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some(p => !Number.isInteger(p) || p < 0 || p > 255)) return null;
  return (((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0);
}

function isForbiddenIpv4(ip) {
  const num = ipv4ToUint32(ip);
  if (num === null) return true;
  const b0 = (num >>> 24) & 0xff;
  const b1 = (num >>> 16) & 0xff;
  if (b0 === 0) return true;
  if (b0 === 10) return true;
  if (b0 === 100 && b1 >= 64 && b1 <= 127) return true;
  if (b0 === 127) return true;
  if (b0 === 169 && b1 === 254) return true;
  if (b0 === 172 && b1 >= 16 && b1 <= 31) return true;
  if (b0 === 192 && b1 === 168) return true;
  if (b0 >= 224) return true;
  return false;
}

function isForbiddenIpAddress(rawIp) {
  if (typeof rawIp !== "string") return true;
  const cleaned = rawIp.trim().split("%")[0].toLowerCase();
  const ver = net.isIP(cleaned);
  if (ver === 4) return isForbiddenIpv4(cleaned);
  if (ver !== 6) return true;

  if (cleaned === "::" || cleaned === "::1") return true;
  if (cleaned.startsWith("::ffff:")) {
    const tail = cleaned.slice(7);
    if (net.isIP(tail) === 4) return isForbiddenIpv4(tail);
    const hexParts = tail.split(":");
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (Number.isInteger(hi) && Number.isInteger(lo)) {
        const ipv4 = `${(hi >>> 8) & 0xff}.${hi & 0xff}.${(lo >>> 8) & 0xff}.${lo & 0xff}`;
        return isForbiddenIpv4(ipv4);
      }
    }
    return true;
  }
  if (/^(fc|fd)[0-9a-f]{2}:/i.test(cleaned)) return true;
  if (/^fe[89ab][0-9a-f]:/i.test(cleaned)) return true;
  return false;
}

function isLoopbackHost(host) {
  const clean = String(host || "").trim().toLowerCase().replace(/^\[|\]$/g, "");
  return clean === "127.0.0.1" || clean === "localhost" || clean === "::1";
}

function stripPortFromServerAddress(serverAddress) {
  const raw = String(serverAddress || "").trim().toLowerCase();
  if (!raw) return "";
  if (raw.startsWith("[")) {
    const end = raw.indexOf("]");
    return end > 0 ? raw.slice(1, end) : raw;
  }
  const idx = raw.lastIndexOf(":");
  return idx > 0 ? raw.slice(0, idx) : raw;
}

function isHostWithinClusterDomain(host, expectedHost, parentDomain) {
  const h = String(host || "").trim().toLowerCase();
  const exp = String(expectedHost || "").trim().toLowerCase();
  if (!h || !exp) return false;
  if (h === exp) return true;
  if (parentDomain && h.endsWith(`.${parentDomain.toLowerCase()}`)) return true;
  return false;
}

function getAtlasParentDomain(expectedHost) {
  const parts = String(expectedHost || "").trim().toLowerCase().split(".").filter(Boolean);
  if (parts.length < 3) return null;
  return parts.slice(1).join(".");
}

function parseMongoUriComponents(rawUri) {
  if (typeof rawUri !== "string" || !rawUri.trim()) {
    return { ok: false, code: "MISSING_ADAPTER_CONFIG", error: "Connection URI must be a non-empty string." };
  }
  const trimmed = rawUri.trim();
  if (!trimmed.startsWith("mongodb://") && !trimmed.startsWith("mongodb+srv://")) {
    return { ok: false, code: "INVALID_URI_SCHEME", error: "Only mongodb:// or mongodb+srv:// schemes are supported." };
  }

  const scheme = trimmed.startsWith("mongodb+srv://") ? "mongodb+srv" : "mongodb";
  const withoutScheme = trimmed.slice(scheme.length + 3);
  const queryIdx = withoutScheme.indexOf("?");
  const authorityAndPath = queryIdx >= 0 ? withoutScheme.slice(0, queryIdx) : withoutScheme;
  const queryStr = queryIdx >= 0 ? withoutScheme.slice(queryIdx + 1) : "";
  const slashIdx = authorityAndPath.indexOf("/");
  const authority = slashIdx >= 0 ? authorityAndPath.slice(0, slashIdx) : authorityAndPath;
  const pathPart = slashIdx >= 0 ? authorityAndPath.slice(slashIdx + 1) : "";

  const atIdx = authority.lastIndexOf("@");
  const hasEmbeddedCredentials = atIdx >= 0;
  const hostsSegment = atIdx >= 0 ? authority.slice(atIdx + 1) : authority;
  if (!hostsSegment) {
    return { ok: false, code: "MISSING_URI_HOST", error: "URI must specify an explicit target host." };
  }

  const rawHosts = hostsSegment.split(",").map(h => h.trim()).filter(Boolean);
  if (rawHosts.length === 0) {
    return { ok: false, code: "MISSING_URI_HOST", error: "URI contains no valid hosts." };
  }
  if (scheme === "mongodb+srv" && rawHosts.length > 1) {
    return { ok: false, code: "INVALID_SRV_MULTIHOST", error: "mongodb+srv URI cannot contain multiple comma-separated hosts." };
  }

  const parsedHosts = [];
  for (const hp of rawHosts) {
    if (hp.startsWith("[")) {
      const endBracket = hp.indexOf("]");
      if (endBracket < 0) return { ok: false, code: "INVALID_URI_HOST", error: "Malformed IPv6 host literal in URI." };
      const host = hp.slice(1, endBracket).toLowerCase();
      const portSeg = hp.slice(endBracket + 1);
      if (scheme === "mongodb+srv" && portSeg) {
        return { ok: false, code: "INVALID_SRV_PORT", error: "mongodb+srv URI must not contain explicit ports." };
      }
      parsedHosts.push({ host, port: portSeg ? Number(portSeg.slice(1)) : null });
    } else {
      const colonIdx = hp.indexOf(":");
      const host = (colonIdx >= 0 ? hp.slice(0, colonIdx) : hp).toLowerCase();
      const portStr = colonIdx >= 0 ? hp.slice(colonIdx + 1) : "";
      if (!host) return { ok: false, code: "INVALID_URI_HOST", error: "Empty hostname in URI." };
      if (scheme === "mongodb+srv" && portStr) {
        return { ok: false, code: "INVALID_SRV_PORT", error: "mongodb+srv URI must not contain explicit ports." };
      }
      const port = portStr ? Number(portStr) : null;
      if (portStr && (!Number.isInteger(port) || port < 1 || port > 65535)) {
        return { ok: false, code: "INVALID_URI_PORT", error: "Invalid port number in URI." };
      }
      parsedHosts.push({ host, port });
    }
  }

  const dbName = pathPart.trim();
  if (!dbName || dbName.includes("/") || dbName.includes(";") || /%2f/i.test(dbName)) {
    return { ok: false, code: "INVALID_TARGET_DB", error: "URI must explicitly specify a clean single target database name." };
  }

  const queryParams = Object.create(null);
  if (queryStr) {
    for (const pair of queryStr.split("&")) {
      if (!pair) continue;
      const eq = pair.indexOf("=");
      let k;
      let v;
      try {
        k = decodeURIComponent(eq >= 0 ? pair.slice(0, eq) : pair).trim().toLowerCase();
        v = decodeURIComponent(eq >= 0 ? pair.slice(eq + 1) : "").trim().toLowerCase();
      } catch (_decodeErr) {
        return { ok: false, code: "MALFORMED_URI_QUERY", error: "URI contains malformed percent-encoded query parameter." };
      }
      if (!k) {
        return { ok: false, code: "MALFORMED_URI_QUERY", error: "URI contains empty query parameter key." };
      }
      if (hasOwn(queryParams, k)) {
        return { ok: false, code: "DUPLICATE_URI_QUERY_PARAMETER", error: `Duplicate URI query parameter '${k}' rejected.` };
      }
      queryParams[k] = v;
    }
  }

  return { ok: true, scheme, hasEmbeddedCredentials, parsedHosts, dbName, queryParams };
}

/**
 * Validates connection parameters and strict URI query allowlist BEFORE any socket connect.
 */
function validateConnectionTarget(config) {
  if (!isPlainObject(config)) {
    return { ok: false, code: "MISSING_ADAPTER_CONFIG", error: "Adapter requires an explicit configuration object." };
  }
  const mode = config.mode || "local_test";
  if (mode !== "local_test" && mode !== "atlas" && mode !== "atlas_policy_check") {
    return { ok: false, code: "INVALID_ADAPTER_MODE", error: `Unsupported adapter mode '${String(mode)}'.` };
  }

  const expectedHost = typeof config.expectedHost === "string" ? config.expectedHost.trim().toLowerCase() : "";
  const expectedDb = typeof config.expectedDb === "string" ? config.expectedDb.trim() : "";
  if (!expectedHost) {
    return { ok: false, code: "INVALID_TARGET_HOST", error: "Explicit expectedHost is required." };
  }
  if (!expectedDb || SYSTEM_DATABASES.has(expectedDb.toLowerCase())) {
    return { ok: false, code: "INVALID_TARGET_DB", error: "Explicit non-system expectedDb is required." };
  }

  const parsed = parseMongoUriComponents(config.uri);
  if (!parsed.ok) return parsed;

  if (parsed.dbName !== expectedDb) {
    return { ok: false, code: "TARGET_DB_MISMATCH", error: `URI database '${parsed.dbName}' does not match expectedDb '${expectedDb}'.` };
  }

  // Strictly block TLS downgrades and unapproved query parameters
  const qp = parsed.queryParams;
  if (
    qp.tls === "false" ||
    qp.ssl === "false" ||
    qp.tlsinsecure === "true" ||
    qp.tlsallowinvalidcertificates === "true" ||
    qp.tlsallowinvalidhostnames === "true" ||
    (parsed.scheme === "mongodb+srv" && qp.directconnection === "true")
  ) {
    return { ok: false, code: "TLS_DOWNGRADE_FORBIDDEN", error: "TLS-weakening or unsafe directConnection flags are prohibited." };
  }
  for (const paramKey of Object.keys(qp)) {
    if (!ALLOWED_URI_QUERY_PARAMS.has(paramKey)) {
      return {
        ok: false,
        code: "FORBIDDEN_URI_QUERY_PARAMETER",
        error: `Unapproved MongoDB URI parameter '${paramKey}' is rejected; only ${Array.from(ALLOWED_URI_QUERY_PARAMS).join(", ")} are permitted.`
      };
    }
  }
  if (hasOwn(qp, "authsource") && qp.authsource !== "admin" && qp.authsource !== expectedDb.toLowerCase()) {
    return {
      ok: false,
      code: "FORBIDDEN_URI_QUERY_PARAMETER",
      error: `authSource '${qp.authsource}' is restricted to 'admin' or '${expectedDb}'.`
    };
  }
  if (hasOwn(qp, "tls") && qp.tls !== "true") {
    return { ok: false, code: "TLS_DOWNGRADE_FORBIDDEN", error: "Query parameter 'tls' must equal 'true' when specified." };
  }
  if (hasOwn(qp, "ssl") && qp.ssl !== "true") {
    return { ok: false, code: "TLS_DOWNGRADE_FORBIDDEN", error: "Query parameter 'ssl' must equal 'true' when specified." };
  }
  if (
    config.tlsAllowInvalidCertificates ||
    config.tlsAllowInvalidHostnames ||
    config.tlsInsecure ||
    config.rejectUnauthorized === false
  ) {
    return { ok: false, code: "TLS_DOWNGRADE_FORBIDDEN", error: "TLS certificate or hostname verification cannot be disabled." };
  }

  if (mode === "local_test") {
    if (parsed.scheme !== "mongodb") {
      return { ok: false, code: "ATLAS_CONNECTION_BLOCKED_IN_LOCAL_MODE", error: "mongodb+srv:// Atlas URIs are blocked in local_test mode." };
    }
    if (!isLoopbackHost(expectedHost) || parsed.parsedHosts.some(h => !isLoopbackHost(h.host))) {
      return { ok: false, code: "ATLAS_CONNECTION_BLOCKED_IN_LOCAL_MODE", error: "Non-loopback / remote / Atlas hosts are prohibited in local_test mode." };
    }
    if (parsed.parsedHosts.some(h => h.host !== expectedHost)) {
      return { ok: false, code: "TARGET_HOST_MISMATCH", error: `URI host does not match expectedHost '${expectedHost}'.` };
    }
    if (config.allowUnauthenticatedLocalTest === true) {
      const authorizedByEnv = process.env.CAMPUSSPHERE_AUTHORIZED_LOCAL_ADAPTER_TEST === "1";
      const authorizedByToken = config.localTestBypassToken === LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN;
      if (!authorizedByEnv || !authorizedByToken) {
        return {
          ok: false,
          code: "UNAUTHENTICATED_BYPASS_NOT_AUTHORIZED",
          error: "allowUnauthenticatedLocalTest requires explicit test-harness capability authorization and CAMPUSSPHERE_AUTHORIZED_LOCAL_ADAPTER_TEST=1."
        };
      }
    }
    return {
      ok: true,
      mode,
      scheme: parsed.scheme,
      expectedHost,
      expectedDb,
      parentDomain: null,
      requireTls: false,
      requireSrvCheck: false,
      expectedDbUser: typeof config.expectedDbUser === "string" && config.expectedDbUser.trim() ? config.expectedDbUser.trim() : null,
      allowUnauthenticatedLocalTest: Boolean(config.allowUnauthenticatedLocalTest)
    };
  }

  // Atlas policy rules ("atlas" or "atlas_policy_check")
  if (config.allowUnauthenticatedLocalTest) {
    return { ok: false, code: "UNAUTHENTICATED_BYPASS_FORBIDDEN_IN_ATLAS", error: "Unauthenticated mode is strictly prohibited outside local_test." };
  }
  if (parsed.scheme !== "mongodb+srv" && qp.tls !== "true" && qp.ssl !== "true") {
    return { ok: false, code: "TLS_REQUIRED", error: "Atlas connections require mongodb+srv:// or explicit tls=true." };
  }
  if (net.isIP(expectedHost.replace(/^\[|\]$/g, "")) !== 0 || isLoopbackHost(expectedHost)) {
    return { ok: false, code: "UNAPPROVED_ATLAS_HOST", error: "Atlas expectedHost must be a valid DNS hostname, not an IP or loopback address." };
  }
  if (!APPROVED_ATLAS_HOST_REGEX.test(expectedHost) && !config.approvedCustomAtlasHost) {
    return { ok: false, code: "UNAPPROVED_ATLAS_HOST", error: `Hostname '${expectedHost}' does not match approved Atlas DNS suffix (*.mongodb.net).` };
  }
  const parentDomain = getAtlasParentDomain(expectedHost);
  if (!parentDomain || parsed.parsedHosts.some(h => !isHostWithinClusterDomain(h.host, expectedHost, parentDomain))) {
    return { ok: false, code: "TARGET_HOST_MISMATCH", error: `URI host(s) do not match expectedHost '${expectedHost}'.` };
  }
  if (parsed.scheme === "mongodb+srv" && parsed.parsedHosts[0].host !== expectedHost) {
    return { ok: false, code: "TARGET_HOST_MISMATCH", error: `SRV URI host '${parsed.parsedHosts[0].host}' does not match expectedHost '${expectedHost}'.` };
  }

  return {
    ok: true,
    mode,
    scheme: parsed.scheme,
    expectedHost,
    expectedDb,
    parentDomain,
    requireTls: true,
    requireSrvCheck: parsed.scheme === "mongodb+srv",
    expectedDbUser: typeof config.expectedDbUser === "string" && config.expectedDbUser.trim() ? config.expectedDbUser.trim() : null,
    allowUnauthenticatedLocalTest: false
  };
}

async function verifySrvAndTxtRecords(expectedHost, options = {}) {
  const resolver = options.dnsResolver || dns.promises;
  const parentDomain = getAtlasParentDomain(expectedHost);
  if (!parentDomain) {
    return { ok: false, code: "UNAPPROVED_ATLAS_HOST", error: "Cannot determine parent domain for SRV validation." };
  }

  let srvRecords;
  try {
    srvRecords = await resolver.resolveSrv(`_mongodb._tcp.${expectedHost}`);
  } catch (err) {
    return { ok: false, code: "SRV_RESOLUTION_FAILED", error: scrubSensitiveMessage(err.message) };
  }

  if (!Array.isArray(srvRecords) || srvRecords.length === 0) {
    return { ok: false, code: "EMPTY_SRV_RECORDS", error: "SRV lookup returned zero target records." };
  }
  for (const rec of srvRecords) {
    const tgt = rec && typeof rec.name === "string" ? rec.name.trim().toLowerCase().replace(/\.$/, "") : "";
    if (!tgt || !isHostWithinClusterDomain(tgt, expectedHost, parentDomain)) {
      return { ok: false, code: "UNAPPROVED_SRV_TARGET", error: `SRV target '${tgt || "(empty)"}' is outside approved parent domain '${parentDomain}'.` };
    }
    if (!Number.isInteger(rec.port) || rec.port < 1 || rec.port > 65535) {
      return { ok: false, code: "INVALID_SRV_PORT", error: "SRV record contains invalid port." };
    }
  }

  let txtRecords = [];
  try {
    txtRecords = await resolver.resolveTxt(expectedHost);
  } catch (err) {
    if (err && err.code !== "ENODATA" && err.code !== "ENOTFOUND") {
      return { ok: false, code: "TXT_RESOLUTION_FAILED", error: scrubSensitiveMessage(err.message) };
    }
  }
  if (Array.isArray(txtRecords) && txtRecords.length > 1) {
    return { ok: false, code: "MULTIPLE_TXT_RECORDS", error: "DNS TXT lookup returned more than one record for mongodb+srv host." };
  }
  if (Array.isArray(txtRecords) && txtRecords.length === 1) {
    const joined = Array.isArray(txtRecords[0]) ? txtRecords[0].join("") : String(txtRecords[0] || "");
    for (const param of joined.split("&")) {
      if (!param.trim()) continue;
      const key = param.split("=")[0].trim().toLowerCase();
      if (!ALLOWED_SRV_TXT_KEYS.has(key)) {
        return { ok: false, code: "UNAPPROVED_SRV_TXT_OPTION", error: `Disallowed TXT option '${key}' returned by DNS.` };
      }
    }
  }

  return { ok: true, srvTargets: srvRecords.map(r => r.name) };
}

function createSafeDnsLookup(options = {}) {
  const baseLookup = options.dnsLookup || dns.lookup;
  const expectedHost = options.expectedHost;
  const parentDomain = options.parentDomain;
  const allowPrivateEndpoints = Boolean(options.allowPrivateEndpoints);

  return function safeAtlasLookup(hostname, lookupOpts, callback) {
    let opts = lookupOpts;
    let cb = callback;
    if (typeof opts === "function") {
      cb = opts;
      opts = {};
    }
    if (!isHostWithinClusterDomain(hostname, expectedHost, parentDomain)) {
      return cb(new Error(`UNAPPROVED_SOCKET_HOST: '${String(hostname)}' is outside approved cluster domain.`));
    }

    return baseLookup(hostname, opts, (err, addressOrList, family) => {
      if (err) return cb(err);
      if (!allowPrivateEndpoints) {
        if (Array.isArray(addressOrList)) {
          for (const entry of addressOrList) {
            const addr = entry && typeof entry === "object" ? entry.address : entry;
            if (isForbiddenIpAddress(addr)) {
              return cb(new Error(`FORBIDDEN_PRIVATE_IP_RESOLUTION: Resolved private/loopback IP rejected for '${String(hostname)}'.`));
            }
          }
        } else if (isForbiddenIpAddress(addressOrList)) {
          return cb(new Error(`FORBIDDEN_PRIVATE_IP_RESOLUTION: Resolved private/loopback IP rejected for '${String(hostname)}'.`));
        }
      }
      return cb(null, addressOrList, family);
    });
  };
}

function createSafeCheckServerIdentity(options = {}) {
  const expectedHost = options.expectedHost;
  const parentDomain = options.parentDomain;
  const baseCheck = options.checkServerIdentity || tls.checkServerIdentity;

  return function safeCheckServerIdentity(hostname, cert) {
    if (!isHostWithinClusterDomain(hostname, expectedHost, parentDomain)) {
      return new Error(`UNAPPROVED_TLS_HOST: Peer certificate host '${String(hostname)}' is outside approved domain.`);
    }
    return baseCheck(hostname, cert);
  };
}

function evaluateEffectivePrivileges(connectionStatusDoc, options = {}) {
  const targetDb = options.targetDb;
  const expectedDbUser = options.expectedDbUser || null;
  const approvedRealCollections = new Set(options.approvedCollections || APPROVED_REAL_COLLECTION_NAMES);

  if (!connectionStatusDoc || connectionStatusDoc.ok !== 1 || !isPlainObject(connectionStatusDoc.authInfo)) {
    return { ok: false, code: "PRIVILEGE_VERIFICATION_UNAVAILABLE", error: "connectionStatus did not return authInfo." };
  }

  const authInfo = connectionStatusDoc.authInfo;
  const users = Array.isArray(authInfo.authenticatedUsers) ? authInfo.authenticatedUsers : [];
  if (users.length !== 1 || !users[0] || typeof users[0].user !== "string" || !users[0].user.trim()) {
    return { ok: false, code: "AUTHENTICATED_USER_REQUIRED", error: `Expected 1 valid authenticated user, found ${users.length}.` };
  }
  if (expectedDbUser && users[0].user !== expectedDbUser) {
    return {
      ok: false,
      code: "UNEXPECTED_AUTHENTICATED_USER",
      error: `Authenticated database user '${users[0].user}' does not match expected user '${expectedDbUser}'.`
    };
  }

  const roles = Array.isArray(authInfo.authenticatedUserRoles) ? authInfo.authenticatedUserRoles : [];
  for (const r of roles) {
    const rName = r && typeof r.role === "string" ? r.role.trim().toLowerCase() : "";
    if (FORBIDDEN_BUILT_IN_ROLES.has(rName)) {
      return { ok: false, code: "FORBIDDEN_BUILT_IN_ROLE", error: `Account carries forbidden broad/write role '${r.role}'.` };
    }
  }

  const privs = authInfo.authenticatedUserPrivileges;
  if (!Array.isArray(privs) || privs.length === 0) {
    return { ok: false, code: "PRIVILEGE_VERIFICATION_UNAVAILABLE", error: "effective authenticatedUserPrivileges list is missing or empty." };
  }

  const collectionActions = Object.create(null);
  let dbListCollectionsGranted = false;

  for (const p of privs) {
    if (!p || !isPlainObject(p.resource) || !Array.isArray(p.actions)) {
      return { ok: false, code: "MALFORMED_PRIVILEGE_ENTRY", error: "Malformed entry in authenticatedUserPrivileges." };
    }
    const res = p.resource;
    if (res.cluster === true || res.anyResource === true) {
      return { ok: false, code: "WILDCARD_OR_CLUSTER_PRIVILEGE_REJECTED", error: "Cluster-wide or anyResource privileges are prohibited." };
    }
    if (typeof res.db !== "string" || res.db === "") {
      return { ok: false, code: "GLOBAL_DB_PRIVILEGE_REJECTED", error: "All-database wildcard (db === '') privilege is prohibited." };
    }
    if (res.db !== targetDb) {
      return { ok: false, code: "UNAPPROVED_DATABASE_PRIVILEGE", error: `Account holds privilege on unapproved database '${res.db}'.` };
    }

    const col = typeof res.collection === "string" ? res.collection : null;
    if (col === null) {
      return { ok: false, code: "MALFORMED_PRIVILEGE_RESOURCE", error: "Privilege resource missing collection string." };
    }

    const normActions = p.actions.map(a => String(a || "").trim());
    for (const act of normActions) {
      if (!act || FORBIDDEN_PRIVILEGE_ACTIONS.has(act.toLowerCase())) {
        return { ok: false, code: "EXCESSIVE_PRIVILEGES_REJECTED", error: `Forbidden action '${act}' granted on ${res.db}.${col || "*"}.` };
      }
    }

    if (col === "") {
      for (const act of normActions) {
        if (act !== "listCollections") {
          return { ok: false, code: "WILDCARD_COLLECTION_PRIVILEGE_REJECTED", error: `Database-wide action '${act}' on '${targetDb}.*' is forbidden; scope actions per approved collection.` };
        }
        dbListCollectionsGranted = true;
      }
      continue;
    }

    if (!approvedRealCollections.has(col)) {
      return { ok: false, code: "UNAPPROVED_COLLECTION_PRIVILEGE", error: `Privilege granted on unapproved collection '${targetDb}.${col}'.` };
    }

    if (!collectionActions[col]) collectionActions[col] = new Set();
    for (const act of normActions) {
      if (act !== "find" && act !== "killCursors") {
        return { ok: false, code: "EXCESSIVE_PRIVILEGES_REJECTED", error: `Unsupported action '${act}' on '${targetDb}.${col}'.` };
      }
      collectionActions[col].add(act);
    }
  }

  if (!dbListCollectionsGranted) {
    return { ok: false, code: "MISSING_REQUIRED_LIST_COLLECTIONS", error: `Missing listCollections permission on '${targetDb}'.` };
  }

  const missingFindCollections = [];
  const killCursorsCollections = [];
  for (const colName of approvedRealCollections) {
    const acts = collectionActions[colName];
    if (!acts || !acts.has("find")) {
      missingFindCollections.push(colName);
    }
    if (acts && acts.has("killCursors")) {
      killCursorsCollections.push(colName);
    }
  }

  if (missingFindCollections.length > 0) {
    return {
      ok: false,
      code: "MISSING_REQUIRED_READ_PRIVILEGE",
      error: `Missing collection-scoped 'find' privilege on: ${missingFindCollections.join(", ")}.`
    };
  }

  return {
    ok: true,
    authenticatedUser: users[0].user,
    dbListCollectionsGranted,
    scopedKillCursorsCollections: killCursorsCollections
  };
}

function buildSafeArrayProjectionExpression(fieldName, projectedSubFields, maxArrayLimit) {
  const fieldDocProjection = Object.create(null);
  fieldDocProjection.__malformedElement = false;
  for (const sub of projectedSubFields) {
    if (sub === "cells") {
      fieldDocProjection.cells = {
        $cond: {
          if: { $eq: [{ $type: "$$el.cells" }, "array"] },
          then: {
            $map: {
              input: "$$el.cells",
              as: "c",
              in: {
                $cond: {
                  if: { $eq: [{ $type: "$$c" }, "object"] },
                  then: { dayIndex: "$$c.dayIndex", slotIndex: "$$c.slotIndex", subject: "$$c.subject" },
                  else: { __malformedCell: true }
                }
              }
            }
          },
          else: "$$el.cells"
        }
      };
    } else {
      fieldDocProjection[sub] = `$$el.${sub}`;
    }
  }

  return {
    $let: {
      vars: { arrType: { $type: `$${fieldName}` } },
      in: {
        $switch: {
          branches: [
            {
              case: { $eq: ["$$arrType", "missing"] },
              then: { state: "ABSENT", items: [] }
            },
            {
              case: { $eq: ["$$arrType", "null"] },
              then: { state: "NULL", items: [] }
            },
            {
              case: { $eq: ["$$arrType", "array"] },
              then: {
                $let: {
                  vars: { arrCount: { $size: `$${fieldName}` } },
                  in: {
                    $cond: {
                      if: { $gt: ["$$arrCount", maxArrayLimit] },
                      then: { state: "LIMIT_EXCEEDED", count: "$$arrCount", items: [] },
                      else: {
                        state: "ARRAY",
                        count: "$$arrCount",
                        items: {
                          $map: {
                            input: `$${fieldName}`,
                            as: "el",
                            in: {
                              $cond: {
                                if: { $eq: [{ $type: "$$el" }, "object"] },
                                then: fieldDocProjection,
                                else: { __malformedElement: true }
                              }
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          ],
          default: { state: "MALFORMED_TYPE", items: [] }
        }
      }
    }
  };
}

function reconstructSafeArrayField(payload, fieldName) {
  if (!payload || typeof payload !== "object") {
    throw createScrubbedMongoError({ code: "MALFORMED_ARRAY_AGG_PAYLOAD", message: `Missing guarded payload for '${fieldName}'.` });
  }
  if (payload.state === "LIMIT_EXCEEDED") {
    throw createScrubbedMongoError({ code: "EMBEDDED_ARRAY_LIMIT_EXCEEDED", message: `'${fieldName}' length (${payload.count}) exceeds max limit.` });
  }
  if (payload.state === "MALFORMED_TYPE") {
    return "malformed_non_array";
  }
  if (payload.state === "ABSENT") {
    return undefined;
  }
  if (payload.state === "NULL") {
    return null;
  }
  if (payload.state !== "ARRAY" || !Array.isArray(payload.items)) {
    throw createScrubbedMongoError({ code: "MALFORMED_ARRAY_AGG_PAYLOAD", message: `Invalid ARRAY payload for '${fieldName}'.` });
  }
  return payload.items.map(item => {
    if (!item || typeof item !== "object" || item.__malformedElement === true) {
      // Non-null scalar sentinel (never converted silently into {}) so scanner classifies AMBIGUOUS_IDENTIFIER
      return "__corrupt_array_element__";
    }
    const clean = Object.assign(Object.create(null), item);
    delete clean.__malformedElement;
    if (Array.isArray(clean.cells)) {
      clean.cells = clean.cells.map(c => (c && c.__malformedCell ? null : c));
    }
    return clean;
  });
}

function reconstructAcademicStoreDocFromAggregation(aggDoc) {
  if (!aggDoc || typeof aggDoc !== "object" || Array.isArray(aggDoc)) return aggDoc;

  const payload = aggDoc.studentsAuditPayload;
  if (!payload || typeof payload !== "object") {
    throw createScrubbedMongoError({ code: "MALFORMED_STUDENTS_AGG_PAYLOAD", message: "Missing studentsAuditPayload." });
  }
  if (payload.state === "LIMIT_EXCEEDED" || payload.limitExceeded === true) {
    throw createScrubbedMongoError({ code: "STUDENT_MAP_LIMIT_EXCEEDED", message: `STUDENT_MAP_LIMIT_EXCEEDED: ${payload.entryCount} student map entries exceed limit.` });
  }
  if (payload.state === "MALFORMED_TYPE") {
    throw createScrubbedMongoError({ code: "MALFORMED_STUDENTS_MAP", message: "MALFORMED_STUDENTS_MAP: AcademicStore.students is neither absent, null, nor plain object." });
  }

  const out = Object.assign(Object.create(null), aggDoc);
  delete out.studentsAuditPayload;

  for (const arrField of ["dailyAttendance", "assignments", "notes", "notices", "timetable"]) {
    const payKey = `__guarded_${arrField}`;
    if (hasOwn(out, payKey)) {
      const reconstructed = reconstructSafeArrayField(out[payKey], arrField);
      delete out[payKey];
      if (reconstructed !== undefined) {
        out[arrField] = reconstructed;
      }
    }
  }

  if (payload.state === "ABSENT") {
    return out;
  }
  if (payload.state === "NULL") {
    out.students = null;
    return out;
  }
  if (payload.state !== "OBJECT" || !Array.isArray(payload.entries)) {
    throw createScrubbedMongoError({ code: "MALFORMED_STUDENTS_AGG_PAYLOAD", message: "Invalid OBJECT payload." });
  }

  const studentsMap = Object.create(null);
  for (const entry of payload.entries) {
    if (!entry || typeof entry.k !== "string") continue;
    if (entry.corrupt) {
      Object.defineProperty(studentsMap, entry.k, { value: null, enumerable: true, configurable: true, writable: true });
      continue;
    }
    const cleanStu = Object.create(null);
    if (entry.academicYear !== undefined) cleanStu.academicYear = entry.academicYear;
    if (entry.academicYearId !== undefined) cleanStu.academicYearId = entry.academicYearId;

    if (entry.marksState && entry.marksState.kind === "object" && Array.isArray(entry.marksState.entries)) {
      const cleanMarks = Object.create(null);
      for (const mk of entry.marksState.entries) {
        if (!mk || typeof mk.k !== "string") continue;
        if (mk.corrupt) {
          Object.defineProperty(cleanMarks, mk.k, { value: null, enumerable: true, configurable: true, writable: true });
          continue;
        }
        const cleanMark = Object.create(null);
        if (mk.academicYear !== undefined) cleanMark.academicYear = mk.academicYear;
        if (mk.academicYearId !== undefined) cleanMark.academicYearId = mk.academicYearId;
        Object.defineProperty(cleanMarks, mk.k, { value: cleanMark, enumerable: true, configurable: true, writable: true });
      }
      cleanStu.marks = cleanMarks;
    } else if (entry.marksState && entry.marksState.kind === "malformed") {
      cleanStu.marks = "malformed";
    }

    Object.defineProperty(studentsMap, entry.k, { value: cleanStu, enumerable: true, configurable: true, writable: true });
  }

  out.students = studentsMap;
  return out;
}

function buildAcademicStoreMinimizationPipeline(filter, batchSize, maxStudentMapEntries, maxEmbeddedArrayLength = DEFAULT_SCAN_LIMITS.defaultEmbeddedArrayLimit) {
  return [
    { $match: filter },
    { $sort: { _id: 1 } },
    { $limit: batchSize },
    {
      $project: {
        _id: 1,
        storeKey: 1,
        activeAcademicYear: 1,
        academicYears: 1,
        deletedAssignments: 1,
        deletedDailyAttendance: 1,

        __guarded_dailyAttendance: buildSafeArrayProjectionExpression(
          "dailyAttendance",
          ["id", "attendanceId", "academicYear", "academicYearId", "subject", "division", "semester", "date", "isoDate"],
          maxEmbeddedArrayLength
        ),
        __guarded_assignments: buildSafeArrayProjectionExpression(
          "assignments",
          ["id", "assignmentId", "title", "academicYear", "academicYearId", "subject", "semester", "targetDivision", "due", "student"],
          maxEmbeddedArrayLength
        ),
        __guarded_notes: buildSafeArrayProjectionExpression(
          "notes",
          ["id", "noteId", "academicYear", "academicYearId", "subject", "division", "date"],
          maxEmbeddedArrayLength
        ),
        __guarded_notices: buildSafeArrayProjectionExpression(
          "notices",
          ["id", "noticeId", "academicYear", "academicYearId", "targetDivision", "targetSemester", "date"],
          maxEmbeddedArrayLength
        ),
        __guarded_timetable: buildSafeArrayProjectionExpression(
          "timetable",
          ["id", "semester", "division", "days", "timeSlots", "cells", "day", "time", "subject", "academicYear", "academicYearId"],
          maxEmbeddedArrayLength
        ),

        studentsAuditPayload: {
          $let: {
            vars: { stuType: { $type: "$students" } },
            in: {
              $switch: {
                branches: [
                  {
                    case: { $eq: ["$$stuType", "missing"] },
                    then: { state: "ABSENT", entryCount: 0, limitExceeded: false, entries: [] }
                  },
                  {
                    case: { $eq: ["$$stuType", "null"] },
                    then: { state: "NULL", entryCount: 0, limitExceeded: false, entries: [] }
                  },
                  {
                    case: { $eq: ["$$stuType", "object"] },
                    then: {
                      $let: {
                        vars: { stuPairs: { $objectToArray: "$students" } },
                        in: {
                          $let: {
                            vars: { count: { $size: "$$stuPairs" } },
                            in: {
                              $cond: {
                                if: { $gt: ["$$count", maxStudentMapEntries] },
                                then: { state: "LIMIT_EXCEEDED", entryCount: "$$count", limitExceeded: true, entries: [] },
                                else: {
                                  state: "OBJECT",
                                  entryCount: "$$count",
                                  limitExceeded: false,
                                  entries: {
                                    $map: {
                                      input: "$$stuPairs",
                                      as: "s",
                                      in: {
                                        $let: {
                                          vars: { svType: { $type: "$$s.v" } },
                                          in: {
                                            $cond: {
                                              if: { $ne: ["$$svType", "object"] },
                                              then: { k: "$$s.k", corrupt: true },
                                              else: {
                                                k: "$$s.k",
                                                corrupt: false,
                                                academicYear: "$$s.v.academicYear",
                                                academicYearId: "$$s.v.academicYearId",
                                                marksState: {
                                                  $let: {
                                                    vars: { mkType: { $type: "$$s.v.marks" } },
                                                    in: {
                                                      $cond: {
                                                        if: { $eq: ["$$mkType", "missing"] },
                                                        then: { kind: "missing", entries: [] },
                                                        else: {
                                                          $cond: {
                                                            if: { $eq: ["$$mkType", "object"] },
                                                            then: {
                                                              kind: "object",
                                                              entries: {
                                                                $map: {
                                                                  input: { $objectToArray: "$$s.v.marks" },
                                                                  as: "m",
                                                                  in: {
                                                                    $cond: {
                                                                      if: { $eq: [{ $type: "$$m.v" }, "object"] },
                                                                      then: {
                                                                        k: "$$m.k",
                                                                        corrupt: false,
                                                                        academicYear: "$$m.v.academicYear",
                                                                        academicYearId: "$$m.v.academicYearId"
                                                                      },
                                                                      else: { k: "$$m.k", corrupt: true }
                                                                    }
                                                                  }
                                                                }
                                                              }
                                                            },
                                                            else: { kind: "malformed", entries: [] }
                                                          }
                                                        }
                                                      }
                                                    }
                                                  }
                                                }
                                              }
                                            }
                                          }
                                        }
                                      }
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                      }
                    }
                  }
                ],
                default: { state: "MALFORMED_TYPE", entryCount: null, limitExceeded: false, entries: [] }
              }
            }
          }
        }
      }
    }
  ];
}

function validateAllowedFilter(filter) {
  if (!isPlainObject(filter)) {
    throw createScrubbedMongoError({ code: "FORBIDDEN_QUERY_FILTER", message: "FORBIDDEN_QUERY_FILTER: Filter must be a plain object." });
  }
  const keys = Object.keys(filter);
  if (keys.length === 0) return {};
  if (keys.length !== 1 || keys[0] !== "_id") {
    throw createScrubbedMongoError({ code: "FORBIDDEN_QUERY_FILTER", message: `FORBIDDEN_QUERY_FILTER: Unsupported filter key(s): ${keys.join(",")}.` });
  }
  const idCond = filter._id;
  if (!isPlainObject(idCond)) {
    throw createScrubbedMongoError({ code: "FORBIDDEN_QUERY_FILTER", message: "FORBIDDEN_QUERY_FILTER: _id filter condition must be a plain { $gt: key } object." });
  }
  const opKeys = Object.keys(idCond);
  if (opKeys.length !== 1 || opKeys[0] !== "$gt") {
    throw createScrubbedMongoError({ code: "FORBIDDEN_QUERY_FILTER", message: "FORBIDDEN_QUERY_FILTER: Only keyset _id.$gt operator is permitted." });
  }
  const keyCheck = classifyKeysetId(idCond.$gt);
  if (!keyCheck.ok) {
    throw createScrubbedMongoError({ code: "FORBIDDEN_QUERY_FILTER", message: `FORBIDDEN_QUERY_FILTER: ${keyCheck.code}: ${keyCheck.error}` });
  }
  return { _id: { $gt: idCond.$gt } };
}

function validateAllowedProjection(logicalCol, requestedProj) {
  const allowlisted = PRIMARY_PROJECTIONS[logicalCol];
  if (!allowlisted) {
    throw createScrubbedMongoError({ code: "FORBIDDEN_COLLECTION", message: `FORBIDDEN_COLLECTION: '${logicalCol}' has no approved PRIMARY_PROJECTIONS definition.` });
  }
  if (!isPlainObject(requestedProj)) {
    throw createScrubbedMongoError({ code: "FORBIDDEN_PROJECTION_FIELD", message: "FORBIDDEN_PROJECTION_FIELD: Projection must be a plain object." });
  }
  for (const field of Object.keys(requestedProj)) {
    if (field.startsWith("$") || !hasOwn(allowlisted, field) || requestedProj[field] !== 1) {
      throw createScrubbedMongoError({ code: "FORBIDDEN_PROJECTION_FIELD", message: `FORBIDDEN_PROJECTION_FIELD: Unapproved projection field '${field}' on '${logicalCol}'.` });
    }
  }
  return Object.assign({}, allowlisted);
}

function validateAllowedSort(sortSpec) {
  if (!isPlainObject(sortSpec)) {
    throw createScrubbedMongoError({ code: "FORBIDDEN_SORT_SPEC", message: "FORBIDDEN_SORT_SPEC: Sort specification must be a plain object." });
  }
  const keys = Object.keys(sortSpec);
  if (keys.length !== 1 || keys[0] !== "_id" || sortSpec._id !== 1) {
    throw createScrubbedMongoError({ code: "FORBIDDEN_SORT_SPEC", message: "FORBIDDEN_SORT_SPEC: Only ascending keyset sort { _id: 1 } is permitted." });
  }
  return { _id: 1 };
}

function createReadOnlyCollectionFacade(logicalCol, nativeCollection, options = {}) {
  if (!hasOwn(APPROVED_COLLECTION_MAP, logicalCol)) {
    throw createScrubbedMongoError({ code: "FORBIDDEN_COLLECTION", message: `FORBIDDEN_COLLECTION: Unapproved collection '${String(logicalCol)}'.` });
  }
  const hasRequiredHandle = logicalCol === "academicStores"
    ? typeof nativeCollection.aggregate === "function"
    : typeof nativeCollection.find === "function";
  if (!nativeCollection || !hasRequiredHandle) {
    throw createScrubbedMongoError({ code: "MISSING_COLLECTION_HANDLE", message: `MISSING_COLLECTION_HANDLE: Collection '${logicalCol}' handle lacks required query method.` });
  }

  const maxBatchSize = logicalCol === "academicStores"
    ? 2
    : (options.maxBatchSize || DEFAULT_SCAN_LIMITS.maxPrimaryBatchSize);
  const queryTimeoutMS = options.queryTimeoutMS || DEFAULT_ADAPTER_TIMEOUTS.queryTimeoutMS;
  const maxStudentMapEntries = options.maxStudentMapEntries || DEFAULT_SCAN_LIMITS.defaultStudentMapLimit;
  const maxEmbeddedArrayLength = options.maxEmbeddedArrayLength || DEFAULT_SCAN_LIMITS.defaultEmbeddedArrayLimit;
  const activeCursors = options.activeCursors || new Set();
  const abortState = options.abortState || { aborted: false, signal: null, topologyViolation: null };
  const stats = options.stats || { cursorCloses: 0, queriesExecuted: 0, writeAttemptsBlocked: 0, cleanupErrors: [] };

  const facade = Object.create(null);

  facade.find = (rawFilter = {}) => {
    const validatedFilter = validateAllowedFilter(rawFilter);
    let selectedProjection = null;
    let validatedSort = null;
    let validatedLimit = null;

    const queryApi = Object.create(null);
    queryApi.select = (proj) => {
      selectedProjection = validateAllowedProjection(logicalCol, proj);
      return queryApi;
    };
    queryApi.sort = (sortSpec) => {
      validatedSort = validateAllowedSort(sortSpec);
      return queryApi;
    };
    queryApi.limit = (n) => {
      if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > maxBatchSize) {
        throw createScrubbedMongoError({ code: "UNBOUNDED_LIMIT_REJECTED", message: `UNBOUNDED_LIMIT_REJECTED: Batch limit (${String(n)}) on '${logicalCol}' must be integer 1..${maxBatchSize}.` });
      }
      validatedLimit = n;
      return queryApi;
    };
    queryApi.lean = async () => {
      if (abortState.aborted) {
        throw createScrubbedMongoError({
          code: "SCAN_ABORTED_BY_SIGNAL",
          message: `Scan aborted by signal '${abortState.signal || "ABORT"}'; refusing new batch.`
        });
      }
      if (abortState.topologyViolation) {
        throw createScrubbedMongoError({
          code: "UNAPPROVED_TOPOLOGY_HOST",
          message: abortState.topologyViolation
        });
      }
      if (!selectedProjection) {
        throw createScrubbedMongoError({ code: "FORBIDDEN_UNPROJECTED_QUERY", message: `FORBIDDEN_UNPROJECTED_QUERY: Projection via .select() is required on '${logicalCol}'.` });
      }
      if (!validatedSort) {
        throw createScrubbedMongoError({ code: "FORBIDDEN_SORT_SPEC", message: `FORBIDDEN_SORT_SPEC: Sort { _id: 1 } via .sort() is required on '${logicalCol}'.` });
      }
      if (validatedLimit === null) {
        throw createScrubbedMongoError({ code: "UNBOUNDED_LIMIT_REJECTED", message: `UNBOUNDED_LIMIT_REJECTED: Explicit bounded .limit() is required on '${logicalCol}'.` });
      }

      stats.queriesExecuted++;
      let cursor = null;
      try {
        if (logicalCol === "academicStores") {
          const pipeline = buildAcademicStoreMinimizationPipeline(
            validatedFilter,
            validatedLimit,
            maxStudentMapEntries,
            maxEmbeddedArrayLength
          );
          cursor = nativeCollection.aggregate(pipeline, {
            allowDiskUse: false,
            maxTimeMS: queryTimeoutMS,
            readPreference: "primary",
            readConcern: { level: "majority" },
            cursor: { batchSize: validatedLimit }
          });
          activeCursors.add(cursor);
          const rawDocs = await cursor.toArray();
          if (abortState.aborted) {
            throw createScrubbedMongoError({ code: "SCAN_ABORTED_BY_SIGNAL", message: `Scan aborted mid-batch by '${abortState.signal || "ABORT"}'.` });
          }
          if (abortState.topologyViolation) {
            throw createScrubbedMongoError({ code: "UNAPPROVED_TOPOLOGY_HOST", message: abortState.topologyViolation });
          }
          return rawDocs.map(reconstructAcademicStoreDocFromAggregation);
        }

        cursor = nativeCollection.find(validatedFilter, {
          projection: selectedProjection,
          sort: validatedSort,
          limit: validatedLimit,
          batchSize: validatedLimit,
          maxTimeMS: queryTimeoutMS,
          readPreference: "primary",
          readConcern: { level: "majority" }
        });
        activeCursors.add(cursor);
        const rows = await cursor.toArray();
        if (abortState.aborted) {
          throw createScrubbedMongoError({ code: "SCAN_ABORTED_BY_SIGNAL", message: `Scan aborted mid-batch by '${abortState.signal || "ABORT"}'.` });
        }
        if (abortState.topologyViolation) {
          throw createScrubbedMongoError({ code: "UNAPPROVED_TOPOLOGY_HOST", message: abortState.topologyViolation });
        }
        return rows;
      } catch (err) {
        throw createScrubbedMongoError(err);
      } finally {
        if (cursor) {
          activeCursors.delete(cursor);
          if (typeof cursor.close === "function") {
            try {
              await cursor.close();
              stats.cursorCloses++;
            } catch (closeErr) {
              stats.cleanupErrors.push({
                scope: "cursor",
                collection: logicalCol,
                code: closeErr && closeErr.code ? closeErr.code : "CURSOR_CLOSE_FAILED",
                message: scrubSensitiveMessage(closeErr && closeErr.message ? closeErr.message : String(closeErr))
              });
            }
          }
        }
      }
    };

    return Object.freeze(queryApi);
  };

  for (const forbiddenMethod of [
    "save", "create", "insertOne", "insertMany", "updateOne", "updateMany",
    "replaceOne", "deleteOne", "deleteMany", "bulkWrite", "findOneAndUpdate",
    "findOneAndReplace", "findOneAndDelete", "createIndex", "createIndexes",
    "dropIndex", "syncIndexes", "drop", "aggregate"
  ]) {
    Object.defineProperty(facade, forbiddenMethod, {
      enumerable: false,
      value: () => {
        stats.writeAttemptsBlocked++;
        throw createScrubbedMongoError({
          code: "FORBIDDEN_WRITE_OPERATION",
          message: `FORBIDDEN_WRITE_OPERATION: Method '${forbiddenMethod}' is prohibited on read-only facade '${logicalCol}'.`
        });
      }
    });
  }

  return Object.freeze(facade);
}

async function inspectApprovedCollections(db, options = {}) {
  const maxTimeMS = options.queryTimeoutMS || DEFAULT_ADAPTER_TIMEOUTS.queryTimeoutMS;
  const listed = await db.listCollections({}, {
    nameOnly: true,
    readPreference: "primary",
    maxTimeMS
  }).toArray();
  const presentNames = new Set((listed || []).map(c => c && typeof c.name === "string" ? c.name : "").filter(Boolean));
  const missingReal = [];
  const presentMap = Object.create(null);

  for (const [logicalName, realName] of Object.entries(APPROVED_COLLECTION_MAP)) {
    if (presentNames.has(realName)) {
      presentMap[logicalName] = realName;
    } else {
      missingReal.push(realName);
    }
  }

  return { ok: missingReal.length === 0, presentMap, missingReal };
}

function resolveAdapterTimeouts(input = {}) {
  const src = isPlainObject(input) ? input : {};
  const qTimeoutRaw = src.queryTimeoutMS !== undefined ? src.queryTimeoutMS : DEFAULT_ADAPTER_TIMEOUTS.queryTimeoutMS;
  if (typeof qTimeoutRaw !== "number" || !Number.isFinite(qTimeoutRaw) || qTimeoutRaw < DEFAULT_ADAPTER_TIMEOUTS.minQueryTimeoutMS || qTimeoutRaw > DEFAULT_ADAPTER_TIMEOUTS.maxQueryTimeoutMS) {
    return {
      ok: false,
      code: "INVALID_QUERY_TIMEOUT",
      error: `queryTimeoutMS must be ${DEFAULT_ADAPTER_TIMEOUTS.minQueryTimeoutMS}..${DEFAULT_ADAPTER_TIMEOUTS.maxQueryTimeoutMS}.`
    };
  }
  return {
    ok: true,
    serverSelectionTimeoutMS: DEFAULT_ADAPTER_TIMEOUTS.serverSelectionTimeoutMS,
    connectTimeoutMS: DEFAULT_ADAPTER_TIMEOUTS.connectTimeoutMS,
    socketTimeoutMS: DEFAULT_ADAPTER_TIMEOUTS.socketTimeoutMS,
    queryTimeoutMS: Math.floor(qTimeoutRaw),
    shutdownTimeoutMS: DEFAULT_ADAPTER_TIMEOUTS.shutdownTimeoutMS
  };
}

function createInitialAdapterMeta() {
  return {
    isolatedConnectionUsed: false,
    ownedConnectionClosed: false,
    consistencyLevel: "NON_SNAPSHOT_MAJORITY_PRIMARY",
    privilegeMode: "unverified",
    securityHooksVerified: false,
    missingRealCollections: [],
    abortedBySignal: null,
    cleanupErrors: [],
    stats: { cursorCloses: 0, queriesExecuted: 0, writeAttemptsBlocked: 0, cleanupErrors: [] }
  };
}

function buildAdapterFailureReport(errors, adapterMeta) {
  return {
    success: false,
    scanCompletedCompletely: false,
    isReadOnly: true,
    writesPerformed: 0,
    migrationAuthorized: false,
    durableReportPersisted: false,
    consistencyLevel: "NON_SNAPSHOT_MAJORITY_PRIMARY",
    abortedBySignal: adapterMeta.abortedBySignal || null,
    errors,
    summary: { totalFindingsByStatus: {}, domains: {} },
    restrictedDetails: [],
    restrictedDiagnosticEvidence: [],
    adapterMetadata: adapterMeta
  };
}

function verifyTopologyHosts(topologyDesc, expectedHost, parentDomain) {
  if (!topologyDesc || !topologyDesc.servers) return null;
  const entries = typeof topologyDesc.servers.keys === "function"
    ? Array.from(topologyDesc.servers.keys())
    : Object.keys(topologyDesc.servers);
  for (const addr of entries) {
    const cleanHost = stripPortFromServerAddress(addr);
    if (cleanHost && !isHostWithinClusterDomain(cleanHost, expectedHost, parentDomain)) {
      return `UNAPPROVED_TOPOLOGY_HOST: Server member '${cleanHost}' is outside approved cluster domain.`;
    }
  }
  return null;
}

/**
 * Isolated read-only audit runner using an adapter-owned mongoose.createConnection().
 * Wires SRV/TXT, lookup, checkServerIdentity, and SDAM monitors directly into the connection path.
 * Round 3.30 prohibits live Atlas production dials unless running with an authorized non-network test double.
 */
async function runReadOnlyAcademicStoreAudit(config = {}) {
  const adapterMeta = createInitialAdapterMeta();
  const targetCheck = validateConnectionTarget(config);
  if (!targetCheck.ok) {
    return buildAdapterFailureReport([{ scope: "connection", code: targetCheck.code, message: targetCheck.error }], adapterMeta);
  }

  const limitsCheck = resolveScannerLimits(config.limits);
  if (!limitsCheck.ok) {
    return buildAdapterFailureReport([{ scope: "configuration", code: "INVALID_LIMITS", message: limitsCheck.error }], adapterMeta);
  }

  const timeoutCheck = resolveAdapterTimeouts(config);
  if (!timeoutCheck.ok) {
    return buildAdapterFailureReport([{ scope: "configuration", code: timeoutCheck.code, message: timeoutCheck.error }], adapterMeta);
  }

  const isAuthorizedSimulation = (
    typeof config._internalCreateConnectionFn === "function" &&
    config.simulationHarnessToken === LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN &&
    process.env.CAMPUSSPHERE_AUTHORIZED_LOCAL_ADAPTER_TEST === "1"
  );

  if (targetCheck.mode !== "local_test" && !isAuthorizedSimulation) {
    return buildAdapterFailureReport([{
      scope: "connection",
      code: "PRODUCTION_ATLAS_PROHIBITED_IN_ROUND_3_30",
      message: "Live MongoDB Atlas connections are strictly prohibited in Round 3.30; use mode:'local_test' with local fixtures only."
    }], adapterMeta);
  }

  if (targetCheck.requireSrvCheck) {
    const srvRes = await verifySrvAndTxtRecords(targetCheck.expectedHost, { dnsResolver: config.dnsResolver });
    if (!srvRes.ok) {
      return buildAdapterFailureReport([{ scope: "connection", code: srvRes.code, message: srvRes.error }], adapterMeta);
    }
  }

  let safeLookup = null;
  let safeCheckIdentity = null;
  const connOptions = {
    autoIndex: false,
    autoCreate: false,
    maxPoolSize: 2,
    minPoolSize: 0,
    serverSelectionTimeoutMS: timeoutCheck.serverSelectionTimeoutMS,
    connectTimeoutMS: timeoutCheck.connectTimeoutMS,
    socketTimeoutMS: timeoutCheck.socketTimeoutMS,
    readPreference: "primary",
    readConcern: { level: "majority" },
    retryWrites: false
  };

  if (targetCheck.requireTls) {
    safeLookup = createSafeDnsLookup({
      expectedHost: targetCheck.expectedHost,
      parentDomain: targetCheck.parentDomain,
      dnsLookup: config.dnsLookup,
      allowPrivateEndpoints: false
    });
    safeCheckIdentity = createSafeCheckServerIdentity({
      expectedHost: targetCheck.expectedHost,
      parentDomain: targetCheck.parentDomain,
      checkServerIdentity: config.checkServerIdentity
    });
    connOptions.tls = true;
    connOptions.rejectUnauthorized = true;
    connOptions.lookup = safeLookup;
    connOptions.checkServerIdentity = safeCheckIdentity;
  }

  const activeCursors = new Set();
  const abortState = { aborted: false, signal: null, topologyViolation: null };
  const stats = adapterMeta.stats;
  let ownedConn = null;
  let client = null;

  const abortCursorsAndCloseOwnedConn = async (reasonLabel) => {
    for (const c of Array.from(activeCursors)) {
      activeCursors.delete(c);
      if (c && typeof c.close === "function") {
        try {
          await c.close();
          stats.cursorCloses++;
        } catch (closeErr) {
          adapterMeta.cleanupErrors.push({
            scope: "cursor",
            reason: reasonLabel,
            code: closeErr && closeErr.code ? closeErr.code : "CURSOR_CLOSE_FAILED",
            message: scrubSensitiveMessage(closeErr && closeErr.message ? closeErr.message : String(closeErr))
          });
        }
      }
    }
  };

  const onSigInt = () => {
    abortState.aborted = true;
    abortState.signal = "SIGINT";
    adapterMeta.abortedBySignal = "SIGINT";
    void abortCursorsAndCloseOwnedConn("SIGINT");
  };
  const onSigTerm = () => {
    abortState.aborted = true;
    abortState.signal = "SIGTERM";
    adapterMeta.abortedBySignal = "SIGTERM";
    void abortCursorsAndCloseOwnedConn("SIGTERM");
  };

  const signalTarget = config._signalTarget || process;
  signalTarget.once("SIGINT", onSigInt);
  signalTarget.once("SIGTERM", onSigTerm);

  const onServerChanged = (evt) => {
    const addr = evt && (evt.address || (evt.newDescription && evt.newDescription.address));
    const host = stripPortFromServerAddress(addr);
    if (host && targetCheck.requireTls && !isHostWithinClusterDomain(host, targetCheck.expectedHost, targetCheck.parentDomain)) {
      abortState.topologyViolation = `UNAPPROVED_TOPOLOGY_HOST: Disallowed replica member '${host}' observed during serverDescriptionChanged.`;
      void abortCursorsAndCloseOwnedConn("SDAM_VIOLATION");
    }
  };
  const onTopologyChanged = (evt) => {
    if (targetCheck.requireTls && evt && evt.newDescription) {
      const msg = verifyTopologyHosts(evt.newDescription, targetCheck.expectedHost, targetCheck.parentDomain);
      if (msg) {
        abortState.topologyViolation = msg;
        void abortCursorsAndCloseOwnedConn("SDAM_VIOLATION");
      }
    }
  };
  const onReconnected = () => {
    if (targetCheck.requireTls && client && client.topology && client.topology.description) {
      const msg = verifyTopologyHosts(client.topology.description, targetCheck.expectedHost, targetCheck.parentDomain);
      if (msg) {
        abortState.topologyViolation = msg;
        void abortCursorsAndCloseOwnedConn("RECONNECT_VIOLATION");
      }
    }
  };

  try {
    const createConnFn = isAuthorizedSimulation ? config._internalCreateConnectionFn : mongoose.createConnection.bind(mongoose);
    ownedConn = createConnFn(config.uri, connOptions);
    adapterMeta.isolatedConnectionUsed = true;

    client = ownedConn && typeof ownedConn.getClient === "function" ? ownedConn.getClient() : null;
    if (targetCheck.requireTls) {
      const cOpts = client && client.options ? client.options : null;
      if (
        !cOpts ||
        cOpts.tls !== true ||
        cOpts.rejectUnauthorized !== true ||
        cOpts.lookup !== safeLookup ||
        cOpts.checkServerIdentity !== safeCheckIdentity
      ) {
        return buildAdapterFailureReport([{
          scope: "security",
          code: "DRIVER_SECURITY_HOOK_NOT_FORWARDED",
          message: "Mongoose/MongoClient did not preserve required tls, rejectUnauthorized, lookup, or checkServerIdentity security hooks."
        }], adapterMeta);
      }
      adapterMeta.securityHooksVerified = true;
      if (typeof client.on === "function") {
        client.on("serverDescriptionChanged", onServerChanged);
        client.on("topologyDescriptionChanged", onTopologyChanged);
      }
      if (typeof ownedConn.on === "function") {
        ownedConn.on("reconnected", onReconnected);
      }
    }

    await ownedConn.asPromise();

    if (abortState.aborted) {
      return buildAdapterFailureReport([{ scope: "signal", code: "SCAN_ABORTED_BY_SIGNAL", message: `Audit aborted by '${abortState.signal}'.` }], adapterMeta);
    }
    if (targetCheck.requireTls && client && client.topology && client.topology.description) {
      const msg = verifyTopologyHosts(client.topology.description, targetCheck.expectedHost, targetCheck.parentDomain);
      if (msg || abortState.topologyViolation) {
        return buildAdapterFailureReport([{ scope: "security", code: "UNAPPROVED_TOPOLOGY_HOST", message: abortState.topologyViolation || msg }], adapterMeta);
      }
    }

    const db = ownedConn.db;
    if (!db) {
      throw createScrubbedMongoError({ code: "ADAPTER_NO_DB_HANDLE", message: "Isolated connection missing native db handle." });
    }

    let privilegeSummary = { mode: "unauthenticated_local_test" };
    if (!targetCheck.allowUnauthenticatedLocalTest) {
      const connStatus = await db.command(
        { connectionStatus: 1, showPrivileges: true },
        { readPreference: "primary", readConcern: { level: "majority" }, maxTimeMS: timeoutCheck.queryTimeoutMS }
      );
      const privEval = evaluateEffectivePrivileges(connStatus, {
        targetDb: targetCheck.expectedDb,
        expectedDbUser: targetCheck.expectedDbUser
      });
      if (!privEval.ok) {
        return buildAdapterFailureReport([{ scope: "permissions", code: privEval.code, message: privEval.error }], adapterMeta);
      }
      privilegeSummary = privEval;
    }

    const colInspect = await inspectApprovedCollections(db, { queryTimeoutMS: timeoutCheck.queryTimeoutMS });
    const facadeModels = Object.create(null);

    for (const [logicalName, realName] of Object.entries(colInspect.presentMap)) {
      const colHandle = db.collection(realName);
      const wrapCol = typeof config.wrapCollectionHandle === "function"
        ? config.wrapCollectionHandle(logicalName, colHandle)
        : colHandle;
      facadeModels[logicalName] = createReadOnlyCollectionFacade(logicalName, wrapCol, {
        maxBatchSize: limitsCheck.primaryBatchSize,
        queryTimeoutMS: timeoutCheck.queryTimeoutMS,
        maxStudentMapEntries: limitsCheck.maxStudentMapEntries,
        maxEmbeddedArrayLength: limitsCheck.maxEmbeddedArrayLength,
        activeCursors,
        abortState,
        stats
      });
    }

    adapterMeta.privilegeMode = privilegeSummary.mode || "verified";
    adapterMeta.missingRealCollections = colInspect.missingReal;

    const report = await auditAcademicStoreConsistency({
      models: facadeModels,
      limits: config.limits,
      requireBoundedQueryInterface: true
    });

    if (stats.cleanupErrors.length > 0) {
      adapterMeta.cleanupErrors.push(...stats.cleanupErrors);
    }

    const finalErrors = [...(report.errors || []), ...adapterMeta.cleanupErrors];
    if (abortState.topologyViolation) {
      finalErrors.push({ scope: "security", code: "UNAPPROVED_TOPOLOGY_HOST", message: abortState.topologyViolation });
    }
    if (abortState.aborted) {
      finalErrors.push({ scope: "signal", code: "SCAN_ABORTED_BY_SIGNAL", message: `Audit aborted by '${abortState.signal}'.` });
    }

    const cleanSuccess = Boolean(report.success) && finalErrors.length === 0 && !abortState.aborted && !abortState.topologyViolation;

    return {
      ...report,
      success: cleanSuccess,
      scanCompletedCompletely: cleanSuccess && Boolean(report.scanCompletedCompletely),
      abortedBySignal: abortState.aborted ? abortState.signal : null,
      errors: finalErrors,
      adapterMetadata: adapterMeta
    };
  } catch (err) {
    const scrubbed = createScrubbedMongoError(err, "ADAPTER_EXECUTION_FAILED");
    const errEntry = {
      scope: "adapter",
      code: scrubbed.code || "ADAPTER_EXECUTION_FAILED",
      ...(scrubbed.codeName ? { codeName: scrubbed.codeName } : {}),
      message: scrubbed.message
    };
    return buildAdapterFailureReport([errEntry, ...adapterMeta.cleanupErrors], adapterMeta);
  } finally {
    signalTarget.removeListener("SIGINT", onSigInt);
    signalTarget.removeListener("SIGTERM", onSigTerm);
    if (client && typeof client.removeListener === "function") {
      client.removeListener("serverDescriptionChanged", onServerChanged);
      client.removeListener("topologyDescriptionChanged", onTopologyChanged);
    }
    if (ownedConn && typeof ownedConn.removeListener === "function") {
      ownedConn.removeListener("reconnected", onReconnected);
    }
    await abortCursorsAndCloseOwnedConn("FINALLY_CLEANUP");
    if (stats.cleanupErrors.length > 0 && adapterMeta.cleanupErrors.length === 0) {
      adapterMeta.cleanupErrors.push(...stats.cleanupErrors);
    }
    if (ownedConn) {
      try {
        await Promise.race([
          ownedConn.close(true),
          new Promise((_, reject) => setTimeout(() => reject(new Error("ADAPTER_SHUTDOWN_TIMEOUT")), timeoutCheck.shutdownTimeoutMS))
        ]);
        adapterMeta.ownedConnectionClosed = true;
      } catch (discErr) {
        adapterMeta.cleanupErrors.push({
          scope: "connection_close",
          code: "OWNED_CONNECTION_CLOSE_FAILED",
          message: scrubSensitiveMessage(discErr && discErr.message ? discErr.message : String(discErr))
        });
        try {
          if (typeof ownedConn.destroy === "function") await ownedConn.destroy(true);
          adapterMeta.ownedConnectionClosed = true;
        } catch (destErr) {
          adapterMeta.cleanupErrors.push({
            scope: "connection_destroy",
            code: "OWNED_CONNECTION_DESTROY_FAILED",
            message: scrubSensitiveMessage(destErr && destErr.message ? destErr.message : String(destErr))
          });
        }
      }
    }
    if (!adapterMeta.ownedConnectionClosed && ownedConn && ownedConn.readyState === 0) {
      adapterMeta.ownedConnectionClosed = true;
    }
  }
}

module.exports = {
  LOCAL_TEST_PRIVILEGE_BYPASS_TOKEN,
  APPROVED_COLLECTION_MAP,
  APPROVED_REAL_COLLECTION_NAMES,
  ALLOWED_URI_QUERY_PARAMS,
  DEFAULT_ADAPTER_TIMEOUTS,
  FORBIDDEN_PRIVILEGE_ACTIONS,
  FORBIDDEN_BUILT_IN_ROLES,
  scrubSensitiveMessage,
  createScrubbedMongoError,
  isForbiddenIpAddress,
  parseMongoUriComponents,
  validateConnectionTarget,
  verifySrvAndTxtRecords,
  createSafeDnsLookup,
  createSafeCheckServerIdentity,
  evaluateEffectivePrivileges,
  buildAcademicStoreMinimizationPipeline,
  reconstructAcademicStoreDocFromAggregation,
  createReadOnlyCollectionFacade,
  inspectApprovedCollections,
  runReadOnlyAcademicStoreAudit
};
