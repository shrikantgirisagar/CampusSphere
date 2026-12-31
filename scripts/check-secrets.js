// scripts/check-secrets.js
// Pre-commit verification script to audit tracked Git files for credential/secret leakage.
// Fails if tracked files contain unredacted scrypt hashes, MongoDB credentials, VAPID private keys,
// provider API keys, JWT-like tokens, or PEM-encoded private keys. Never prints matched secret values.

const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const BINARY_EXTENSIONS = new Set([".png", ".ico", ".jpg", ".jpeg", ".webp", ".pdf", ".zip"]);

function isPlaceholderValue(raw) {
  const s = String(raw || "").trim();
  if (!s) return true;
  if (/^\*+$/.test(s) || /^x+$/i.test(s) || /^\.+$/.test(s)) return true;
  if (s.includes("<") || s.includes(">") || s.includes("${")) return true;
  if (/^(?:your_|replace_with|change_?me|placeholder|redacted|example|dummy|sample|test_|mock_|synthetic_)/i.test(s)) {
    return true;
  }
  return false;
}

const SECRET_PATTERNS = [
  {
    name: "Scrypt Password Hash Exposure",
    regex: /scrypt\$\d+\$\d+\$\d+\$[A-Za-z0-9_+=/\-]{16,}\$[A-Za-z0-9_+=/\-]{32,}/g,
    allowedIn: [
      "scripts/test-sensitive-data-audit.js",
      "scripts/test-api-hardening.js",
      "server.js",
      "scripts/lib/test-db.js"
    ],
    shouldIgnoreMatch: ({ line }) => (
      line.includes("${salt") ||
      line.includes("DUMMY_HASH") ||
      line.includes("DUMMY_SCRYPT") ||
      line.includes("dummy-hash") ||
      line.includes("hashhash") ||
      line.includes("c2FsdHNhbHQ")
    )
  },
  {
    name: "MongoDB Connection Credentials Exposure",
    regex: /mongodb(?:\+srv)?:\/\/([^:\s/'"`]+):([^@\s/'"`]+)@([^\s/'"`?#]+)/gi,
    allowedIn: [],
    shouldIgnoreMatch: ({ match }) => {
      const user = match[1] || "";
      const pass = match[2] || "";
      return isPlaceholderValue(user) || isPlaceholderValue(pass);
    }
  },
  {
    name: "Unredacted VAPID Private Key Assignment",
    regex: /VAPID_PRIVATE_KEY["']?\s*[:=]\s*["']?([A-Za-z0-9_-]{32,})["']?/gi,
    allowedIn: [],
    shouldIgnoreMatch: ({ match }) => isPlaceholderValue(match[1] || "")
  },
  {
    name: "API Key / Provider Token Exposure",
    regex: /\b(?:sk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{35}|(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,}|(?:AKIA|ASIA)[0-9A-Z]{16}|xox[baprs]-[0-9A-Za-z-]{10,}|SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43})\b/g,
    allowedIn: [],
    shouldIgnoreMatch: ({ match }) => {
      const token = String(match[0] || "");
      return /replace_with|your_|placeholder|redacted|example|xxxx+/i.test(token);
    }
  },
  {
    name: "JWT-like Credential Exposure",
    regex: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    allowedIn: [],
    shouldIgnoreMatch: ({ match }) => {
      const parts = String(match[0] || "").split(".");
      const sig = parts[2] || "";
      return isPlaceholderValue(sig) || /^x+$/i.test(sig);
    }
  },
  {
    name: "PEM Private Key Block Exposure",
    regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/g,
    allowedIn: [],
    shouldIgnoreMatch: () => false
  }
];

function scanText(content, filePath = "<input>") {
  const normalizedFile = String(filePath || "").replace(/\\/g, "/");
  const lines = String(content || "").split(/\r?\n/);
  const violations = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    for (const rule of SECRET_PATTERNS) {
      if (Array.isArray(rule.allowedIn) && rule.allowedIn.includes(normalizedFile)) {
        continue;
      }

      const flags = rule.regex.flags.includes("g") ? rule.regex.flags : `${rule.regex.flags}g`;
      const re = new RegExp(rule.regex.source, flags);
      let match;
      while ((match = re.exec(line)) !== null) {
        if (typeof rule.shouldIgnoreMatch === "function" && rule.shouldIgnoreMatch({ match, line, file: normalizedFile })) {
          continue;
        }
        // Record only metadata — never expose matched secret text or raw line contents
        violations.push({
          file: normalizedFile,
          line: i + 1,
          rule: rule.name
        });
        break; // Report once per rule per line to avoid duplicate noise
      }
    }
  }

  return violations;
}

function getTrackedFiles() {
  try {
    const output = execSync("git ls-files", { encoding: "utf8" });
    return output.split(/\r?\n/).map(f => f.trim()).filter(Boolean);
  } catch (_) {
    console.warn("[WARN] Not a Git repo or Git command failed. Scanning workspace files...");
    function walk(dir) {
      let res = [];
      for (const f of fs.readdirSync(dir)) {
        if (f === "node_modules" || f === ".git" || f === "data" || f === "backups" || f === "scratch" || f === "uploads") continue;
        const p = path.join(dir, f);
        if (fs.statSync(p).isDirectory()) res = res.concat(walk(p));
        else res.push(path.relative(process.cwd(), p));
      }
      return res;
    }
    return walk(".");
  }
}

function scanFiles(files) {
  const violations = [];
  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    if (BINARY_EXTENSIONS.has(ext)) continue;
    if (!fs.existsSync(file)) continue;
    const content = fs.readFileSync(file, "utf8");
    violations.push(...scanText(content, file));
  }
  return violations;
}

if (require.main === module) {
  console.log("==================================================");
  console.log("CAMPUSSPHERE — SECURITY AUDIT: SECRET LEAK CHECK");
  console.log("==================================================\n");

  const trackedFiles = getTrackedFiles();
  const violations = scanFiles(trackedFiles);

  if (violations.length > 0) {
    console.error(`[FAIL] Detected ${violations.length} potential secret/credential violation(s) in tracked files:\n`);
    for (const v of violations) {
      console.error(`  - ${v.file}:${v.line} [${v.rule}] -> <REDACTED>`);
    }
    console.error("\nPlease remove or sanitize these secrets before committing.\n");
    process.exit(1);
  } else {
    console.log(`✓ All ${trackedFiles.length} tracked files audited: Zero secret or credential exposures detected!\n`);
    process.exit(0);
  }
}

module.exports = {
  SECRET_PATTERNS,
  isPlaceholderValue,
  scanText,
  scanFiles
};
