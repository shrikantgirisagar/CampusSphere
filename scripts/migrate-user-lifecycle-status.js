// scripts/migrate-user-lifecycle-status.js
// Idempotent lifecycle status migration & diagnostic script for existing User documents.
// Default mode is strictly --dry-run (read-only). Pass --apply (with --confirm or non-production DB) to commit.

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const User = require("../models/User");

const VALID_ROLES = new Set(["student", "faculty", "admin"]);

function hasExplicitMissingStatus(doc) {
  return !doc || doc.status === undefined || doc.status === null || String(doc.status).trim() === "";
}

function classifyUsers(users) {
  const summary = {
    totalUsers: users.length,
    validStatusCount: 0,
    missingStatusCount: 0,
    invalidRoleOrStatusCount: 0,
    roleBreakdown: { student: 0, faculty: 0, admin: 0, unknown: 0 },
    statusBreakdown: {},
    proposedUpdates: [],
    invalidRecords: []
  };

  for (const u of users) {
    const role = String(u?.role || "").trim().toLowerCase();
    if (VALID_ROLES.has(role)) {
      summary.roleBreakdown[role] += 1;
    } else {
      summary.roleBreakdown.unknown += 1;
    }

    if (hasExplicitMissingStatus(u)) {
      summary.missingStatusCount += 1;
      summary.proposedUpdates.push({
        id: u?.id || String(u?._id || ""),
        username: u?.username || "(unknown)",
        role: role || "(missing)",
        currentStatus: u?.status === undefined ? "(missing)" : String(u.status),
        proposedStatus: "active"
      });
      summary.statusBreakdown.active = (summary.statusBreakdown.active || 0) + 1;
      continue;
    }

    const normalizedStatus = String(u.status).trim().toLowerCase();
    if (!VALID_ROLES.has(role) || !User.isValidStatusForRole(role, normalizedStatus)) {
      summary.invalidRoleOrStatusCount += 1;
      summary.invalidRecords.push({
        id: u?.id || String(u?._id || ""),
        username: u?.username || "(unknown)",
        role: role || "(missing)",
        status: normalizedStatus
      });
      summary.statusBreakdown[normalizedStatus] = (summary.statusBreakdown[normalizedStatus] || 0) + 1;
      continue;
    }

    summary.validStatusCount += 1;
    summary.statusBreakdown[normalizedStatus] = (summary.statusBreakdown[normalizedStatus] || 0) + 1;
  }

  summary.expectedPostMigrationValidCount = summary.validStatusCount + summary.missingStatusCount;
  summary.expectedPostMigrationMissingCount = 0;
  return summary;
}

async function runLifecycleMigration(options = {}) {
  const argv = Array.isArray(options.argv) ? options.argv : process.argv.slice(2);
  const isApply = options.apply !== undefined ? Boolean(options.apply) : argv.includes("--apply");
  const isConfirm = options.confirm !== undefined ? Boolean(options.confirm) : argv.includes("--confirm");
  const fileArgIdx = argv.indexOf("--file");
  const filePath = options.filePath || (fileArgIdx !== -1 ? argv[fileArgIdx + 1] : null);
  const log = options.silent ? () => {} : console.log;
  const warn = options.silent ? () => {} : console.warn;

  log("==================================================================");
  log("CAMPUSSPHERE — USER LIFECYCLE STATUS MIGRATION");
  log(`MODE: ${isApply ? "COMMITTED EXECUTION (--apply)" : "DRY-RUN (default, read-only)"}`);
  log("==================================================================\n");

  let users = [];
  let openedOwnConnection = false;

  if (filePath) {
    const resolved = path.resolve(filePath);
    if (!fs.existsSync(resolved)) {
      throw new Error(`Snapshot file not found: ${resolved}`);
    }
    const raw = JSON.parse(fs.readFileSync(resolved, "utf8"));
    users = Array.isArray(raw) ? raw : (Array.isArray(raw.users) ? raw.users : []);
    log(`Loaded ${users.length} user record(s) from snapshot file: ${resolved}\n`);
  } else {
    const mongoUri = options.uri || process.env.TEST_MONGODB_URI || process.env.MONGODB_URI;
    if (mongoose.connection.readyState === 1) {
      users = await User.find({}).lean();
    } else if (mongoUri) {
      try {
        await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 4000, connectTimeoutMS: 4000 });
        openedOwnConnection = true;
        users = await User.find({}).lean();
        log("Connected to MongoDB for lifecycle status inspection.\n");
      } catch (err) {
        warn(`[INFO] MongoDB unavailable (${err.message}). Falling back to local file snapshot inspection if present.`);
        const dbFile = path.resolve(__dirname, "../data/database.json");
        if (fs.existsSync(dbFile)) {
          const raw = JSON.parse(fs.readFileSync(dbFile, "utf8"));
          users = Array.isArray(raw.users) ? raw.users : [];
        }
      }
    } else {
      const dbFile = path.resolve(__dirname, "../data/database.json");
      if (fs.existsSync(dbFile)) {
        const raw = JSON.parse(fs.readFileSync(dbFile, "utf8"));
        users = Array.isArray(raw.users) ? raw.users : [];
        log(`Loaded ${users.length} user record(s) from local snapshot: ${dbFile}\n`);
      }
    }
  }

  try {
    const summary = classifyUsers(users);

    log(`Total users inspected          : ${summary.totalUsers}`);
    log(`Valid lifecycle status present : ${summary.validStatusCount}`);
    log(`Missing / blank status fields  : ${summary.missingStatusCount}`);
    log(`Invalid role/status anomalies  : ${summary.invalidRoleOrStatusCount}`);
    log(`Role distribution              : student=${summary.roleBreakdown.student}, faculty=${summary.roleBreakdown.faculty}, admin=${summary.roleBreakdown.admin}, unknown=${summary.roleBreakdown.unknown}`);

    if (summary.invalidRecords.length > 0) {
      log("\n[WARNING] Invalid role/status combinations detected (manual review required):");
      summary.invalidRecords.forEach((rec, i) => {
        log(`  ${i + 1}. ${rec.username} (id=${rec.id}, role=${rec.role}, status=${rec.status})`);
      });
    }

    if (summary.proposedUpdates.length > 0) {
      log(`\nProposed status backfills (${summary.proposedUpdates.length}):`);
      summary.proposedUpdates.slice(0, 25).forEach((item, i) => {
        log(`  ${i + 1}. ${item.username} [${item.role}] : ${item.currentStatus} -> ${item.proposedStatus}`);
      });
      if (summary.proposedUpdates.length > 25) {
        log(`  ... and ${summary.proposedUpdates.length - 25} more record(s).`);
      }
    } else {
      log("\nNo records require status backfill.");
    }

    log(`\nExpected post-migration state  : valid=${summary.expectedPostMigrationValidCount}, missing=${summary.expectedPostMigrationMissingCount}, invalid=${summary.invalidRoleOrStatusCount}`);

    if (!isApply) {
      log("\n[DRY-RUN COMPLETE] Zero database documents were modified.");
      return {
        mode: "dry-run",
        applied: false,
        modifiedCount: 0,
        summary
      };
    }

    if (filePath || mongoose.connection.readyState !== 1) {
      throw new Error("--apply requires an active MongoDB connection.");
    }

    if (process.env.NODE_ENV === "production" && !isConfirm) {
      throw new Error("Refusing --apply in production without explicit --confirm flag.");
    }

    if (summary.invalidRoleOrStatusCount > 0 && !isConfirm) {
      throw new Error("Refusing --apply while invalid role/status combinations exist unless --confirm is provided.");
    }

    const backfillFilter = {
      role: { $in: ["student", "faculty", "admin"] },
      $or: [
        { status: { $exists: false } },
        { status: null },
        { status: "" }
      ]
    };

    const result = await User.updateMany(backfillFilter, { $set: { status: "active" } });
    const modifiedCount = result?.modifiedCount ?? result?.nModified ?? 0;

    // Verify post-migration state
    const postUsers = await User.find({}).lean();
    const postSummary = classifyUsers(postUsers);

    log(`\n[APPLY COMPLETE] Backfilled ${modifiedCount} document(s) to status: 'active'.`);
    log(`Post-migration check           : total=${postSummary.totalUsers}, valid=${postSummary.validStatusCount}, missing=${postSummary.missingStatusCount}, invalid=${postSummary.invalidRoleOrStatusCount}`);

    return {
      mode: "apply",
      applied: true,
      modifiedCount,
      summary,
      postSummary
    };
  } finally {
    if (openedOwnConnection && mongoose.connection.readyState === 1) {
      await mongoose.disconnect();
    }
  }
}

if (require.main === module) {
  runLifecycleMigration()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[MIGRATION ERROR]", err.message || err);
      process.exit(1);
    });
}

module.exports = {
  runLifecycleMigration,
  classifyUsers,
  hasExplicitMissingStatus
};
