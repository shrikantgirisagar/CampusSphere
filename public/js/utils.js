/* ============================================================================
   CampusSphere Pure Utility Module
   Pure, side-effect-free helpers for sanitization, security, formatting, and validation.
   Loaded before application scripts.
   ============================================================================ */

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    const utils = factory();
    root.CampusSphereUtils = utils;
    // Export aliases to global scope if in browser
    if (typeof window !== "undefined") {
      window.escapeHtml = window.escapeHtml || utils.escapeHtml;
      window.escapeAttr = window.escapeAttr || utils.escapeAttr;
      window.stripHtmlTags = window.stripHtmlTags || utils.stripHtmlTags;
      window.sanitizeDownloadUrl = window.sanitizeDownloadUrl || utils.sanitizeDownloadUrl;
      window.sanitizeImageUrl = window.sanitizeImageUrl || utils.sanitizeImageUrl;
      window.validatePasswordStrength = window.validatePasswordStrength || utils.validatePasswordStrength;
      window.isValidEmailAddress = window.isValidEmailAddress || utils.isValidEmailAddress;
      window.getCourseYearForSemester = window.getCourseYearForSemester || utils.getCourseYearForSemester;
      window.validateStudentBcaPlacement = window.validateStudentBcaPlacement || utils.validateStudentBcaPlacement;
      window.getAcademicYearForSemester = window.getAcademicYearForSemester || utils.getAcademicYearForSemester;
      window.getAcademicYearForCourseYear = window.getAcademicYearForCourseYear || utils.getAcademicYearForCourseYear;
      window.normalizeAcademicYear = window.normalizeAcademicYear || utils.normalizeAcademicYear;
      window.areAcademicYearsEqual = window.areAcademicYearsEqual || utils.areAcademicYearsEqual;
      window.getAcademicYearQueryVariants = window.getAcademicYearQueryVariants || utils.getAcademicYearQueryVariants;
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeAttr(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function stripHtmlTags(str) {
    if (!str || typeof str !== "string") return "";
    return str.replace(/<[^>]*>/g, "").trim();
  }

  function sanitizeDownloadUrl(url) {
    if (!url) return "#";
    const str = String(url).trim().replace(/[\x00-\x1F\x7F]/g, "");
    const lower = str.toLowerCase();
    if (
      lower.startsWith("javascript:") ||
      lower.startsWith("vbscript:") ||
      lower.startsWith("data:text/html") ||
      lower.startsWith("data:text/xhtml") ||
      lower.startsWith("data:text/xml") ||
      lower.startsWith("data:image/svg+xml")
    ) {
      return "#";
    }
    if (
      lower.startsWith("http://") ||
      lower.startsWith("https://") ||
      lower.startsWith("blob:") ||
      lower.startsWith("/") ||
      lower.startsWith("./")
    ) {
      return str;
    }
    if (
      lower.startsWith("data:image/png") ||
      lower.startsWith("data:image/jpeg") ||
      lower.startsWith("data:image/jpg") ||
      lower.startsWith("data:image/webp") ||
      lower.startsWith("data:image/gif") ||
      lower.startsWith("data:image/bmp") ||
      lower.startsWith("data:application/pdf") ||
      lower.startsWith("data:application/zip") ||
      lower.startsWith("data:application/msword") ||
      lower.startsWith("data:application/vnd.") ||
      lower.startsWith("data:application/octet-stream") ||
      lower.startsWith("data:text/plain") ||
      lower.startsWith("data:text/csv")
    ) {
      return str;
    }
    return "#";
  }

  function sanitizeImageUrl(url) {
    if (!url) return "";
    const str = String(url).trim().replace(/[\x00-\x1F\x7F]/g, "");
    const lower = str.toLowerCase();
    if (
      lower.startsWith("javascript:") ||
      lower.startsWith("vbscript:") ||
      lower.startsWith("data:text/html") ||
      lower.startsWith("data:text/xhtml") ||
      lower.startsWith("data:text/xml")
    ) {
      return "";
    }
    if (
      lower.startsWith("http://") ||
      lower.startsWith("https://") ||
      lower.startsWith("blob:") ||
      lower.startsWith("/") ||
      lower.startsWith("./")
    ) {
      return str;
    }
    if (
      lower.startsWith("data:image/png") ||
      lower.startsWith("data:image/jpeg") ||
      lower.startsWith("data:image/jpg") ||
      lower.startsWith("data:image/webp") ||
      lower.startsWith("data:image/gif") ||
      lower.startsWith("data:image/bmp")
    ) {
      return str;
    }
    if (lower.startsWith("data:image/svg+xml")) {
      if (/<\s*script/i.test(str) || /\bon\w+\s*=/i.test(str) || /javascript:/i.test(str)) {
        return "";
      }
      return str;
    }
    return "";
  }

  const MIN_PASSWORD_LENGTH = 6;
  const MAX_PASSWORD_LENGTH = 128;

  function validatePasswordStrength(password) {
    if (!password || typeof password !== "string") {
      return "Password is required and must be a string.";
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      return `Password must contain at least ${MIN_PASSWORD_LENGTH} characters.`;
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      return `Password cannot exceed ${MAX_PASSWORD_LENGTH} characters.`;
    }
    return null;
  }

  function validateUsername(username) {
    if (!username || typeof username !== "string") {
      return "Username is required.";
    }
    const clean = username.trim();
    if (!/^[A-Za-z0-9_.-]{4,30}$/.test(clean)) {
      return "Username must be 4–30 letters, numbers, dot, dash or underscore.";
    }
    return null;
  }

  function isValidEmailAddress(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ""));
  }

  function getCourseYearForSemester(sem) {
    if (!sem) return "1st Year";
    const s = String(sem).toLowerCase();
    if (s.includes("1") || s.includes("2")) return "1st Year";
    if (s.includes("3") || s.includes("4")) return "2nd Year";
    if (s.includes("5") || s.includes("6")) return "3rd Year";
    return "1st Year";
  }

  function validateStudentBcaPlacement(courseYear, semester) {
    const cleanYear = String(courseYear || "").trim();
    const cleanSem = String(semester || "").trim();
    const validPairs = {
      "1st Year": ["1st Semester", "2nd Semester"],
      "2nd Year": ["3rd Semester", "4th Semester"],
      "3rd Year": ["5th Semester", "6th Semester"]
    };
    const allowedSems = validPairs[cleanYear];
    if (!allowedSems) {
      return "Please select a valid BCA Course Year (1st Year, 2nd Year, or 3rd Year).";
    }
    if (!allowedSems.includes(cleanSem)) {
      return `Invalid placement combination: ${cleanYear} only permits ${allowedSems.join(" or ")}.`;
    }
    return null;
  }

  const ACADEMIC_YEAR_UNICODE_DASHES_RE = /[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g;
  const ACADEMIC_YEAR_STRUCTURE_RE = /^(\d{4})\s*-\s*(\d{2}|\d{4})$/;

  function normalizeAcademicYear(rawYear) {
    if (typeof rawYear !== "string") return null;
    const compat = rawYear.normalize("NFKC").trim();
    if (!compat || /[<>$]/.test(compat)) return null;
    const asciiDashed = compat.replace(ACADEMIC_YEAR_UNICODE_DASHES_RE, "-");
    const match = asciiDashed.match(ACADEMIC_YEAR_STRUCTURE_RE);
    if (!match) return null;

    const startYear = parseInt(match[1], 10);
    if (startYear < 1900 || startYear > 2200) return null;

    const endPart = match[2];
    const endYear = endPart.length === 4
      ? parseInt(endPart, 10)
      : ((startYear % 100 === 99 && parseInt(endPart, 10) === 0)
        ? (Math.floor(startYear / 100) + 1) * 100
        : Math.floor(startYear / 100) * 100 + parseInt(endPart, 10));

    if (endYear !== startYear + 1) return null;

    const endShort = String(endYear % 100).padStart(2, "0");
    return `${startYear}-${endShort}`;
  }

  function areAcademicYearsEqual(yearA, yearB) {
    const normA = normalizeAcademicYear(yearA);
    const normB = normalizeAcademicYear(yearB);
    return Boolean(normA && normB && normA === normB);
  }

  function getAcademicYearQueryVariants(rawYear) {
    const canonical = normalizeAcademicYear(rawYear);
    if (!canonical) return [];
    const enDash = canonical.replace("-", "\u2013");
    return canonical === enDash ? [canonical] : [canonical, enDash];
  }

  function getAcademicYearForSemester(sem) {
    // A semester number alone does not determine an academic year (Phase 8 Section 3.3.3.3)
    return (typeof window !== "undefined" && window.activeInstitutionalAcademicYear) ? window.activeInstitutionalAcademicYear : null;
  }

  function getAcademicYearForCourseYear(courseYear) {
    return (typeof window !== "undefined" && window.activeInstitutionalAcademicYear) ? window.activeInstitutionalAcademicYear : null;
  }

  return {
    escapeHtml,
    escapeAttr,
    stripHtmlTags,
    sanitizeDownloadUrl,
    sanitizeImageUrl,
    MIN_PASSWORD_LENGTH,
    MAX_PASSWORD_LENGTH,
    validatePasswordStrength,
    validateUsername,
    isValidEmailAddress,
    getCourseYearForSemester,
    validateStudentBcaPlacement,
    normalizeAcademicYear,
    areAcademicYearsEqual,
    getAcademicYearQueryVariants,
    getAcademicYearForSemester,
    getAcademicYearForCourseYear
  };
});
