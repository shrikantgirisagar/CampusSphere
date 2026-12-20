// scripts/audit-academic-store-atlas.js
// Operator CLI Wrapper for Read-Only AcademicStore Consistency Audits
// CampusSphere — Bharatesh College of Computer Applications, Belagavi
// Phase 8 Section 3.3.3.20 (Round 3.28 -> Round 3.30 Hardening)
//
// HARD PRODUCTION PROHIBITION (ROUND 3.30):
// Live MongoDB Atlas / production database access is DISABLED.
// - Never loads .env or reads process.env.MONGODB_URI.
// - Rejects embedded credentials in --uri CLI argv (requires --uri-stdin).
// - Rejects unknown, duplicate, conflicting flags and invalid --batch-size values.
// - Never forces allowUnauthenticatedLocalTest in CLI execution.
// - Never automatically persists reports or initiates migration/repair.

const fs = require("fs");
const { DEFAULT_SCAN_LIMITS } = require("./audit-academic-store-consistency");
const {
  validateConnectionTarget,
  parseMongoUriComponents,
  runReadOnlyAcademicStoreAudit,
  scrubSensitiveMessage
} = require("./adapters/atlas-readonly-adapter");

function parseCliArgs(argv) {
  const args = Object.create(null);
  const seenFlags = new Set();

  const recordOnce = (key) => {
    if (seenFlags.has(key)) {
      throw new Error(`DUPLICATE_CLI_ARGUMENT: Flag '--${key}' specified multiple times.`);
    }
    seenFlags.add(key);
  };

  for (const token of argv) {
    if (token === "--uri-stdin") {
      recordOnce("uri-stdin");
      args.uriStdin = true;
    } else if (token === "--local-test-only") {
      recordOnce("local-test-only");
      args.localTestOnly = true;
    } else if (token === "--show-restricted-diagnostics") {
      recordOnce("show-restricted-diagnostics");
      args.showRestrictedDiagnostics = true;
    } else if (token === "--help" || token === "-h") {
      recordOnce("help");
      args.help = true;
    } else if (token.startsWith("--target-host=")) {
      recordOnce("target-host");
      args.expectedHost = token.slice("--target-host=".length);
    } else if (token.startsWith("--target-db=")) {
      recordOnce("target-db");
      args.expectedDb = token.slice("--target-db=".length);
    } else if (token.startsWith("--uri=")) {
      recordOnce("uri");
      args.uri = token.slice("--uri=".length);
    } else if (token.startsWith("--expected-db-user=")) {
      recordOnce("expected-db-user");
      args.expectedDbUser = token.slice("--expected-db-user=".length);
    } else if (token.startsWith("--batch-size=")) {
      recordOnce("batch-size");
      args.rawBatchSize = token.slice("--batch-size=".length);
    } else {
      throw new Error(`UNKNOWN_CLI_ARGUMENT: Unsupported flag '${token}'.`);
    }
  }

  if (args.uri !== undefined && args.uriStdin) {
    throw new Error("CONFLICTING_CLI_URI_OPTIONS: Cannot combine --uri=... with --uri-stdin.");
  }

  if (args.rawBatchSize !== undefined) {
    if (!/^\d+$/.test(args.rawBatchSize)) {
      throw new Error(`INVALID_CLI_BATCH_SIZE: --batch-size='${args.rawBatchSize}' must be a positive integer 1..${DEFAULT_SCAN_LIMITS.maxPrimaryBatchSize}.`);
    }
    const parsedNum = Number(args.rawBatchSize);
    if (!Number.isSafeInteger(parsedNum) || parsedNum < 1 || parsedNum > DEFAULT_SCAN_LIMITS.maxPrimaryBatchSize) {
      throw new Error(`INVALID_CLI_BATCH_SIZE: --batch-size=${parsedNum} exceeds allowed bounds 1..${DEFAULT_SCAN_LIMITS.maxPrimaryBatchSize}.`);
    }
    args.batchSize = parsedNum;
  }

  if (args.uri !== undefined) {
    const uriCheck = parseMongoUriComponents(args.uri);
    if (uriCheck.ok && uriCheck.hasEmbeddedCredentials) {
      throw new Error("CLI_CREDENTIALS_IN_ARGV_FORBIDDEN: Embedded credentials in --uri command-line argument expose secrets to process listings; use --uri-stdin instead.");
    }
    if (/@/.test(args.uri)) {
      throw new Error("CLI_CREDENTIALS_IN_ARGV_FORBIDDEN: Embedded credentials in --uri command-line argument are prohibited; use --uri-stdin instead.");
    }
  }

  return args;
}

function readUriFromStdinIfRequested(args, stdinReader = null) {
  if (!args.uriStdin) return args.uri || "";
  if (!stdinReader && process.stdin.isTTY) {
    throw new Error("CLI_URI_INPUT_ERROR: --uri-stdin requires piped stdin input.");
  }
  const raw = typeof stdinReader === "function" ? stdinReader() : fs.readFileSync(0, "utf8");
  const clean = String(raw || "").trim();
  if (!clean) {
    throw new Error("CLI_URI_INPUT_ERROR: Empty URI provided on stdin.");
  }
  return clean;
}

function printBannerAndUsage() {
  console.log("====================================================================");
  console.log("CAMPUSSPHERE ACADEMICSTORE READ-ONLY AUDIT CLI [ROUND 3.30]");
  console.log("NOTICE: Local/synthetic verification ONLY. Production Atlas disabled.");
  console.log("====================================================================");
  console.log("Usage:");
  console.log("  echo <local-uri> | node scripts/audit-academic-store-atlas.js \\");
  console.log("    --target-host=127.0.0.1 --target-db=<db> --local-test-only --uri-stdin");
  console.log("Flags:");
  console.log("  --target-host=<host>          Explicit approved target hostname (required)");
  console.log("  --target-db=<db>              Explicit target database name (required)");
  console.log("  --uri=<uri> | --uri-stdin     Explicit credential-free CLI URI or piped --uri-stdin");
  console.log("  --expected-db-user=<user>     Verify authenticated DB username matches expectation");
  console.log("  --batch-size=<1..500>         Bounded batch size (default 100)");
  console.log("  --local-test-only             Acknowledge local disposable execution mode");
  console.log("  --show-restricted-diagnostics Print restricted diagnostic array separately");
}

async function main(argv = process.argv.slice(2), ioHooks = {}) {
  let args;
  try {
    args = parseCliArgs(argv);
  } catch (argErr) {
    console.error("Argument error:", scrubSensitiveMessage(argErr.message));
    process.exitCode = 1;
    return { executed: false, reason: "INVALID_CLI_ARGUMENTS", error: scrubSensitiveMessage(argErr.message) };
  }

  if (args.help) {
    printBannerAndUsage();
    process.exitCode = 0;
    return { executed: false, reason: "HELP_REQUESTED" };
  }

  if (!args.expectedHost || !args.expectedDb || (!args.uri && !args.uriStdin)) {
    printBannerAndUsage();
    process.exitCode = 1;
    return { executed: false, reason: "MISSING_EXPLICIT_AUTHORIZATION_INPUTS" };
  }

  let uri;
  try {
    uri = readUriFromStdinIfRequested(args, ioHooks.readStdin);
  } catch (err) {
    console.error("Input error:", scrubSensitiveMessage(err.message));
    process.exitCode = 1;
    return { executed: false, reason: "INVALID_URI_INPUT" };
  }

  // Hard production Atlas prohibition in Round 3.30 BEFORE attempting any connect
  const atlasPolicyProbe = validateConnectionTarget({
    uri,
    expectedHost: args.expectedHost,
    expectedDb: args.expectedDb,
    expectedDbUser: args.expectedDbUser,
    mode: "local_test"
  });

  if (!atlasPolicyProbe.ok || !args.localTestOnly) {
    console.error("====================================================================");
    console.error("PRODUCTION ATLAS ACCESS PROHIBITED IN ROUND 3.30");
    console.error("Reason:", scrubSensitiveMessage(atlasPolicyProbe.ok ? "--local-test-only flag is required for local runs." : atlasPolicyProbe.error));
    console.error("No network connection, migration, or report persistence occurred.");
    console.error("====================================================================");
    process.exitCode = 1;
    return {
      executed: false,
      blocked: true,
      code: atlasPolicyProbe.ok ? "LOCAL_TEST_ACKNOWLEDGEMENT_REQUIRED" : atlasPolicyProbe.code
    };
  }

  const auditRunner = typeof ioHooks.runAudit === "function" ? ioHooks.runAudit : runReadOnlyAcademicStoreAudit;
  const report = await auditRunner({
    uri,
    expectedHost: args.expectedHost,
    expectedDb: args.expectedDb,
    expectedDbUser: args.expectedDbUser,
    mode: "local_test",
    limits: args.batchSize !== undefined ? { primaryBatchSize: args.batchSize } : undefined
  });

  console.log("====================================================================");
  console.log("ACADEMICSTORE READ-ONLY AUDIT SUMMARY [AGGREGATE ONLY]");
  console.log("====================================================================");
  console.log(JSON.stringify({
    success: report.success,
    scanCompletedCompletely: report.scanCompletedCompletely,
    isReadOnly: report.isReadOnly,
    writesPerformed: report.writesPerformed,
    migrationAuthorized: report.migrationAuthorized,
    durableReportPersisted: report.durableReportPersisted,
    abortedBySignal: report.abortedBySignal || null,
    consistencyLevel: (report.adapterMetadata && report.adapterMetadata.consistencyLevel) || "NON_SNAPSHOT_MAJORITY_PRIMARY",
    errors: report.errors,
    summary: report.summary
  }, null, 2));

  if (args.showRestrictedDiagnostics) {
    console.log("\n--- RESTRICTED DIAGNOSTIC FINDINGS (EPHEMERAL STDOUT ONLY) ---");
    console.log(JSON.stringify({
      restrictedDetails: report.restrictedDetails,
      restrictedDiagnosticEvidence: report.restrictedDiagnosticEvidence
    }, null, 2));
  }

  if (report.abortedBySignal === "SIGINT") process.exitCode = 130;
  else if (report.abortedBySignal === "SIGTERM") process.exitCode = 143;
  else if (!report.success) process.exitCode = 1;

  return { executed: true, report };
}

if (require.main === module) {
  main().catch(err => {
    console.error("Audit CLI halted:", scrubSensitiveMessage(err && err.message ? err.message : String(err)));
    process.exit(1);
  });
}

module.exports = {
  parseCliArgs,
  readUriFromStdinIfRequested,
  main
};
