const API_BASE_URL = window.location.protocol.startsWith("http") ? window.location.origin : "http://127.0.0.1:3000";

// Fallback catalog aligned to authoritative AcademicStore.subjects (36 active subjects; academic years are dynamic)
const SUBJECTS = [
  // 1st Sem Core, Languages & Labs
  { id: "kannada", name: "Kannada", short: "Kannada", icon: "", semester: "1st Semester", courseYear: "1st Year", credits: 3 },
  { id: "hindi", name: "Hindi", short: "Hindi", icon: "", semester: "1st Semester", courseYear: "1st Year", credits: 3 },
  { id: "english", name: "English", short: "English", icon: "", semester: "1st Semester", courseYear: "1st Year", credits: 3 },
  { id: "maths", name: "Mathematics", short: "Maths", icon: "", semester: "1st Semester", courseYear: "1st Year", credits: 3 },
  { id: "accountancy", name: "Accountancy", short: "Acc", icon: "", semester: "1st Semester", courseYear: "1st Year", credits: 3 },
  { id: "cprog", name: "C Programming", short: "C Prog", icon: "", semester: "1st Semester", courseYear: "1st Year", credits: 3 },
  { id: "dbms", name: "DBMS", short: "DBMS", icon: "", semester: "1st Semester", courseYear: "1st Year", credits: 3 },
  { id: "ic", name: "Indian Constitution", short: "IC", icon: "", semester: "1st Semester", courseYear: "1st Year", credits: 2 },
  { id: "clab", name: "C Lab", short: "C Lab", icon: "", semester: "1st Semester", courseYear: "1st Year", credits: 2 },
  { id: "dbmslab", name: "DBMS Lab", short: "DBMS Lab", icon: "", semester: "1st Semester", courseYear: "1st Year", credits: 2 },
  { id: "oalab", name: "OA Lab", short: "OA Lab", icon: "", semester: "1st Semester", courseYear: "1st Year", credits: 2 },

  // 2nd Sem Core, Languages & Labs
  { id: "kannada_sem2", name: "Kannada", short: "Kannada", icon: "", semester: "2nd Semester", courseYear: "1st Year", credits: 3 },
  { id: "hindi_sem2", name: "Hindi", short: "Hindi", icon: "", semester: "2nd Semester", courseYear: "1st Year", credits: 3 },
  { id: "english_sem2", name: "English", short: "English", icon: "", semester: "2nd Semester", courseYear: "1st Year", credits: 3 },
  { id: "nsm", name: "Numerical & Statistical Methods", short: "NSM", icon: "", semester: "2nd Semester", courseYear: "1st Year", credits: 3 },
  { id: "ds", name: "Data Structure", short: "DS", icon: "", semester: "2nd Semester", courseYear: "1st Year", credits: 3 },
  { id: "java", name: "Java", short: "Java", icon: "", semester: "2nd Semester", courseYear: "1st Year", credits: 3 },
  { id: "nsmlab", name: "NSM Lab", short: "NSM Lab", icon: "", semester: "2nd Semester", courseYear: "1st Year", credits: 2 },
  { id: "dslab", name: "DS Lab", short: "DS Lab", icon: "", semester: "2nd Semester", courseYear: "1st Year", credits: 2 },
  { id: "javalab", name: "Java Lab", short: "Java Lab", icon: "", semester: "2nd Semester", courseYear: "1st Year", credits: 2 },

  // 3rd Sem Core, Languages & Labs
  { id: "kannada_sem3", name: "Kannada", short: "Kannada", icon: "", semester: "3rd Semester", courseYear: "2nd Year", credits: 3 },
  { id: "hindi_sem3", name: "Hindi", short: "Hindi", icon: "", semester: "3rd Semester", courseYear: "2nd Year", credits: 3 },
  { id: "english_sem3", name: "English", short: "English", icon: "", semester: "3rd Semester", courseYear: "2nd Year", credits: 3 },
  { id: "python", name: "Python", short: "Python", icon: "", semester: "3rd Semester", courseYear: "2nd Year", credits: 3 },
  { id: "os", name: "Operating System", short: "OS", icon: "", semester: "3rd Semester", courseYear: "2nd Year", credits: 3 },
  { id: "advjava", name: "Advance Java", short: "Adv.Java", icon: "", semester: "3rd Semester", courseYear: "2nd Year", credits: 3 },
  { id: "ost", name: "Open Source Tool", short: "OST", icon: "", semester: "3rd Semester", courseYear: "2nd Year", credits: 2 },
  { id: "evs", name: "Environmental Studies", short: "EVS", icon: "", semester: "3rd Semester", courseYear: "2nd Year", credits: 2 },
  { id: "oslab", name: "OS Lab", short: "OS Lab", icon: "", semester: "3rd Semester", courseYear: "2nd Year", credits: 2 },
  { id: "pythonlab", name: "Python Lab", short: "Python Lab", icon: "", semester: "3rd Semester", courseYear: "2nd Year", credits: 2 },
  { id: "advjavalab", name: "Adv.Java Lab", short: "Adv.Java Lab", icon: "", semester: "3rd Semester", courseYear: "2nd Year", credits: 2 },

  // 4th Sem Configured Languages
  { id: "kannada_sem4", name: "Kannada", short: "Kannada", icon: "", semester: "4th Semester", courseYear: "2nd Year", credits: 3 },
  { id: "hindi_sem4", name: "Hindi", short: "Hindi", icon: "", semester: "4th Semester", courseYear: "2nd Year", credits: 3 },
  { id: "english_sem4", name: "English", short: "English", icon: "", semester: "4th Semester", courseYear: "2nd Year", credits: 3 },

  // 5th Sem Configured Language
  { id: "english_sem5", name: "English", short: "English", icon: "", semester: "5th Semester", courseYear: "3rd Year", credits: 3 },

  // 6th Sem Configured Language
  { id: "english_sem6", name: "English", short: "English", icon: "", semester: "6th Semester", courseYear: "3rd Year", credits: 3 }
];

const subjectById = id => (ACADEMIC && ACADEMIC.subjects && ACADEMIC.subjects.length ? ACADEMIC.subjects : SUBJECTS).find(s => s.id === id);

function getSemesterForSubject(subjectId) {
  const s = subjectById(subjectId);
  if (s && s.semester) return s.semester;
  if (["cprog", "dbms", "ic", "clab", "dbmslab", "oalab", "maths", "accountancy", "kannada", "english", "hindi"].includes(subjectId)) return "1st Semester";
  if (["nsm", "ds", "java", "nsmlab", "dslab", "javalab", "kannada_sem2", "english_sem2", "hindi_sem2"].includes(subjectId)) return "2nd Semester";
  if (["python", "os", "advjava", "ost", "evs", "oslab", "pythonlab", "advjavalab", "kannada_sem3", "english_sem3", "hindi_sem3"].includes(subjectId)) return "3rd Semester";
  if (["cn", "se", "webtech", "cnlab", "weblab", "kannada_sem4", "english_sem4", "hindi_sem4"].includes(subjectId)) return "4th Semester";
  if (["ai", "cloud", "cyber", "ailab", "cloudlab", "kannada_sem5", "english_sem5", "hindi_sem5"].includes(subjectId)) return "5th Semester";
  if (["ml", "iot", "majorproject", "mllab", "iotlab", "kannada_sem6", "english_sem6", "hindi_sem6"].includes(subjectId)) return "6th Semester";
  return "1st Semester";
}

function getCourseYearForSemester(sem) {
  if (sem === "1st Semester" || sem === "2nd Semester") return "1st Year";
  if (sem === "3rd Semester" || sem === "4th Semester") return "2nd Year";
  if (sem === "5th Semester" || sem === "6th Semester") return "3rd Year";
  return "1st Year";
}

function getAcademicYearForSemester(sem) {
  // A semester number alone does not determine an academic year (Phase 8 Section 3.3.3.3)
  return window.activeInstitutionalAcademicYear || null;
}

function getAcademicYearForCourseYear(courseYear) {
  return window.activeInstitutionalAcademicYear || null;
}

function getSemestersForCourseYear(courseYear) {
  if (courseYear === "1st Year") {
    return ["1st Semester", "2nd Semester"];
  } else if (courseYear === "2nd Year") {
    return ["3rd Semester", "4th Semester"];
  } else if (courseYear === "3rd Year") {
    return ["5th Semester", "6th Semester"];
  }
  return ["1st Semester", "2nd Semester", "3rd Semester", "4th Semester", "5th Semester", "6th Semester"];
}

function updateEditProfileSemesterOptions(courseYear, selectedSem) {
  const semSelect = $("editProfileSemester");
  if (!semSelect) return;

  const validSemesters = getSemestersForCourseYear(courseYear);
  semSelect.innerHTML = `<option value="">Select Semester</option>` +
    validSemesters.map(sem => `<option value="${sem}">${sem}</option>`).join("");

  if (selectedSem && validSemesters.includes(selectedSem)) {
    semSelect.value = selectedSem;
  } else if (validSemesters.length) {
    semSelect.value = validSemesters[0];
  } else {
    semSelect.value = "";
  }

  const is1stSem = semSelect.value === "1st Semester";
  if ($("editProfileMathWrap")) {
    $("editProfileMathWrap").style.display = is1stSem ? "block" : "none";
  }
}

const VERIFIED_OFFICIAL_PLACEMENT_SOURCES = new Set([
  "admin_verified",
  "admin_approved_student_change",
  "legacy_backfill_verified",
  "registration_verified"
]);

function getAuthoritativeStudentPlacement(student) {
  if (!student || typeof student !== "object") return null;
  const pState = String(student.placementState || "").trim().toLowerCase();
  if (pState === "legacy_verification_required") return null;
  const op = student.officialPlacement && typeof student.officialPlacement === "object" ? student.officialPlacement : null;
  if (!op || !op.source || !VERIFIED_OFFICIAL_PLACEMENT_SOURCES.has(String(op.source).trim())) {
    return null;
  }
  if (!op.semester || !op.division) return null;
  return {
    courseYear: op.courseYear || "",
    semester: op.semester,
    division: op.division,
    academicYear: op.academicYear || "",
    source: op.source
  };
}

function getEffectiveStudentDisplayPlacement(student) {
  const authPlacement = getAuthoritativeStudentPlacement(student);
  if (authPlacement) {
    return {
      isOfficial: true,
      placementState: String(student?.placementState || "aligned").trim().toLowerCase(),
      courseYear: authPlacement.courseYear || student?.courseYear || "",
      semester: authPlacement.semester,
      division: authPlacement.division,
      academicYear: authPlacement.academicYear || student?.academicYear || ""
    };
  }
  const pState = String(student?.placementState || "legacy_verification_required").trim().toLowerCase();
  const op = student?.officialPlacement && typeof student.officialPlacement === "object" ? student.officialPlacement : {};
  if (pState === "student_modified_pending_review") {
    return {
      isOfficial: false,
      placementState: pState,
      courseYear: op.courseYear || "",
      semester: op.semester || "",
      division: op.division || "",
      academicYear: op.academicYear || ""
    };
  }
  return {
    isOfficial: false,
    placementState: pState,
    courseYear: student?.courseYear || "",
    semester: student?.semester || "1st Semester",
    division: student?.division || "Div A",
    academicYear: student?.academicYear || ""
  };
}

function getStudentPlacementPendingBannerMarkup(student) {
  if (!student || student.role !== "student") return "";
  if (String(student.placementState || "").trim().toLowerCase() !== "student_modified_pending_review") return "";
  const op = getEffectiveStudentDisplayPlacement(student);
  const officialLabel = [op.courseYear, op.semester, op.division].filter(Boolean).join(" • ") || "Verified Placement";
  return `
    <div class="profile-notice-banner" role="status" style="background:#fffbeb; border:1px solid #fcd34d; color:#92400e; padding:12px 16px; border-radius:14px; margin-bottom:16px; font-size:13.5px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
      <div><strong>${renderIcon("alert-triangle", 17)} Pending Placement Reconciliation:</strong> Your self-edited profile placement is awaiting Head Admin review. Academic views remain governed by your verified official placement (<b>${escapeHtml(officialLabel)}</b>).</div>
      <button type="button" class="secondary-btn" data-navigate="advancement" style="margin:0; padding:6px 12px; font-size:12.5px; font-weight:700;">Review Placement Status</button>
    </div>`;
}

function getSubjectsForStudent(student, options = {}) {
  const subjectsSource = (ACADEMIC && ACADEMIC.subjects && ACADEMIC.subjects.length) ? ACADEMIC.subjects : SUBJECTS;
  if (!student) return subjectsSource;
  let sem = getEffectiveStudentDisplayPlacement(student).semester || "1st Semester";
  if (options && options.useOfficial) {
    const authPlacement = getAuthoritativeStudentPlacement(student);
    if (!authPlacement) return [];
    sem = authPlacement.semester;
  }
  const lang = student.languageChoice || "Kannada";
  const mathOpt = student.mathChoice || "Mathematics";

  return subjectsSource.filter(s => {
    if (s.semester !== sem) return false;

    // Language filtering
    const isKannada = s.name.toLowerCase().includes("kannada") || s.id.toLowerCase().includes("kannada");
    const isHindi = s.name.toLowerCase().includes("hindi") || s.id.toLowerCase().includes("hindi");
    if (isKannada && lang !== "Kannada") return false;
    if (isHindi && lang !== "Hindi") return false;

    // Math/Accountancy filtering (only applies to 1st Semester math options)
    if (sem === "1st Semester") {
      const isMath = s.name.toLowerCase().includes("math") || s.id.toLowerCase().includes("math");
      const isAcc = s.name.toLowerCase().includes("account") || s.id.toLowerCase().includes("account");
      if (isMath && mathOpt !== "Mathematics") return false;
      if (isAcc && mathOpt !== "Accountancy") return false;
    }

    return true;
  });
}

function getStudentsForSubject(subjectId, division = null) {
  if (!subjectId) return [];
  const facultySem = getSemesterForSubject(subjectId);

  return (USERS.student || []).filter(s => {
    if (!s || (String(s.status || "active").trim().toLowerCase() || "active") !== "active") return false;
    const authPlacement = getAuthoritativeStudentPlacement(s);
    if (!authPlacement) return false;
    if (authPlacement.semester !== facultySem) return false;
    if (division && division !== "All Divisions" && division !== "Both Divisions" && authPlacement.division !== division) return false;
    const studentSubjects = getSubjectsForStudent(s, { useOfficial: true });
    return studentSubjects.some(sub => sub && sub.id === subjectId);
  });
}

const CLIENT_SUPPORTED_ATTACHMENT_ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp";

function validateClientAttachmentFile(file) {
  if (!file) return { valid: true };
  if (file.size > 2 * 1024 * 1024) {
    return { valid: false, message: "Attachment size exceeds 2 MB limit. Please upload a smaller file." };
  }
  const allowedMimes = ["application/pdf", "image/png", "image/jpeg", "image/jpg", "image/webp"];
  const allowedExts = [".pdf", ".png", ".jpg", ".jpeg", ".webp"];
  const mime = String(file.type || "").trim().toLowerCase();
  const nameLower = String(file.name || "").trim().toLowerCase();
  const hasAllowedExt = allowedExts.some(ext => nameLower.endsWith(ext));
  const hasAllowedMime = mime ? allowedMimes.includes(mime) : false;

  if (!hasAllowedExt || (mime && !hasAllowedMime)) {
    return {
      valid: false,
      message: "Unsupported file type. Only PDF, PNG, JPG, JPEG, and WEBP files (up to 2 MB) are accepted."
    };
  }
  return { valid: true };
}

function getActiveFacultyAllocationsForYear(faculty, academicYear = "") {
  if (!faculty || faculty.role !== "faculty") return null;
  if (!Array.isArray(faculty.facultyAllocations) || faculty.facultyAllocations.length === 0) {
    return null;
  }
  const resolvedYear = String(
    academicYear ||
    (typeof getActiveOperationalAcademicYear === "function" ? getActiveOperationalAcademicYear() : "") ||
    window.activeInstitutionalAcademicYear ||
    ""
  ).trim().toLowerCase();

  return faculty.facultyAllocations.filter(alloc => {
    if (!alloc || typeof alloc !== "object") return false;
    if (alloc.status === "inactive" || alloc.status === "revoked") return false;
    if (alloc.isActive === false) return false;
    if (resolvedYear) {
      const aYear = String(alloc.academicYear || alloc.yearCode || "").trim().toLowerCase();
      if (aYear !== resolvedYear) return false;
    }
    return true;
  });
}

function isUniversalClientDivision(divRule) {
  const norm = String(divRule || "").trim().toLowerCase();
  return !norm || norm === "all" || norm === "both" || norm === "both divisions" || norm === "all divisions" || norm === "div a & b" || norm === "a & b";
}

function combineAllocationDivisions(divs = [], courseYear = null) {
  const cleanList = divs.map(d => String(d || "").trim()).filter(Boolean);
  if (!cleanList.length) return "";
  if (cleanList.some(d => isUniversalClientDivision(d))) return "Both Divisions";

  const tokens = Array.from(new Set(
    cleanList.flatMap(d => d.split(/[,&+/]/).map(p => p.trim()).filter(Boolean))
  ));
  if (tokens.length <= 1) return tokens[0] || "";

  const available = typeof getAvailableDivisions === "function" ? getAvailableDivisions(courseYear) : ["Div A", "Div B"];
  const normShort = v => String(v || "").trim().toLowerCase().replace(/^(?:division|div)\.?\s*/i, "").trim();
  if (available.length > 0 && available.every(av => tokens.some(t => normShort(t) === normShort(av)))) {
    return "Both Divisions";
  }
  return tokens.join(", ");
}

function getFacultySubjectDivision(faculty, subjectId) {
  if (!faculty) return "Both Divisions";
  const sid = subjectId || faculty.subject;
  const activeAllocs = getActiveFacultyAllocationsForYear(faculty);

  if (Array.isArray(activeAllocs)) {
    const matching = activeAllocs.filter(a =>
      a && a.subject && (a.subject === sid || (typeof isSameClientSubject === "function" && isSameClientSubject(a.subject, sid)))
    );
    if (matching.length > 0) {
      const sem = matching[0].semester || (typeof getSemesterForSubject === "function" ? getSemesterForSubject(sid) : "");
      const yr = sem && typeof getCourseYearForSemester === "function" ? getCourseYearForSemester(sem) : null;
      const combined = combineAllocationDivisions(
        matching.map(a => a.division || faculty.division || "Both Divisions"),
        yr
      );
      if (combined) return combined;
    }
    if (sid && activeAllocs.length > 0) {
      return "";
    }
  }

  if (faculty.subjectDivisions && sid) {
    const d = (typeof faculty.subjectDivisions.get === "function")
      ? faculty.subjectDivisions.get(sid)
      : faculty.subjectDivisions[sid];
    if (d) return d;
  }
  return faculty.division || "Both Divisions";
}

function getFacultyAllowedDivisionsForSubject(faculty, subjectId, courseYear = null) {
  const sem = subjectId && typeof getSemesterForSubject === "function" ? getSemesterForSubject(subjectId) : "";
  const resolvedYear = courseYear || (sem && typeof getCourseYearForSemester === "function" ? getCourseYearForSemester(sem) : null);
  const available = typeof getAvailableDivisions === "function" ? getAvailableDivisions(resolvedYear) : ["Div A", "Div B"];
  const divRule = getFacultySubjectDivision(faculty, subjectId);

  if (!divRule && Array.isArray(getActiveFacultyAllocationsForYear(faculty))) {
    return { divRule: "", isUniversal: false, divisions: [] };
  }
  if (isUniversalClientDivision(divRule)) {
    return { divRule: "Both Divisions", isUniversal: true, divisions: available };
  }

  const tokens = String(divRule).split(/[,&+/]/).map(t => t.trim()).filter(Boolean);
  const normShort = v => String(v || "").trim().toLowerCase().replace(/^(?:division|div)\.?\s*/i, "").trim();
  const matchedConfigured = available.filter(av => tokens.some(t => av.toLowerCase() === t.toLowerCase() || normShort(av) === normShort(t)));
  const extraCustom = tokens.filter(t => !available.some(av => av.toLowerCase() === t.toLowerCase() || normShort(av) === normShort(t)));
  const divisions = Array.from(new Set([...matchedConfigured, ...extraCustom]));
  const isUniversal = divisions.length > 1;
  return { divRule, isUniversal, divisions };
}

function countDistinctAssignments(assignmentsList = [], subjectIds = null, academicYear = "") {
  if (!Array.isArray(assignmentsList)) return 0;
  const targetYear = String(academicYear || "").trim();
  const subSet = Array.isArray(subjectIds) ? new Set(subjectIds) : null;
  const seen = new Set();

  assignmentsList.forEach(a => {
    if (!a || typeof a !== "object") return;
    if (subSet && !subSet.has(a.subject)) return;
    const aYear = String(a.academicYear || "").trim();
    if (targetYear && aYear && aYear !== targetYear) return;
    const titleKey = String(a.title || a.id || a.assignmentId || "").trim().toLowerCase();
    const dueKey = String(a.due || "").trim();
    const key = `${aYear || targetYear || "any"}__${a.subject || ""}__${titleKey}__${dueKey}`;
    seen.add(key);
  });
  return seen.size;
}

function getFacultyForSubject(subjectId, division = null) {
  if (!subjectId) return [];
  const facultyList = (USERS && Array.isArray(USERS.faculty)) ? USERS.faculty : [];
  return facultyList.filter(f => {
    const facSubs = Array.isArray(f.subjects) && f.subjects.length ? f.subjects : (f.subject ? [f.subject] : []);
    if (!facSubs.includes(subjectId)) return false;
    const facDiv = getFacultySubjectDivision(f, subjectId);
    const isBoth = facDiv === "Both Divisions" || facDiv === "All Divisions" || !facDiv;
    if (isBoth) return true; // Faculty teaches both Div A & Div B for this subject
    if (!division || division === "All Divisions" || division === "Both Divisions") return true;
    return facDiv === division;
  });
}

const DEFAULT_USERS = typeof DB_USERS !== "undefined" ? DB_USERS : {
  student: [],
  faculty: [],
  admin: []
};

let USERS = loadUsers();

function normalizeClientUsers(data) {
  return {
    student: Array.isArray(data?.student) ? data.student.map(sanitizeClientUser) : [],
    faculty: Array.isArray(data?.faculty) ? data.faculty.map(sanitizeClientUser) : [],
    admin: Array.isArray(data?.admin) ? data.admin.map(sanitizeClientUser) : []
  };
}

function isActiveFaculty(faculty) {
  if (!faculty || faculty.role !== "faculty") return false;
  const status = String(faculty.status || "active").trim().toLowerCase() || "active";
  return status === "active";
}

function sanitizeClientUser(user) {
  const { password, passwordHash, ...safe } = user || {};
  if (safe && typeof safe === "object") {
    safe.status = String(safe.status || "active").trim().toLowerCase() || "active";
    safe.exitAcademicYear = safe.exitAcademicYear || "";
  }
  if (safe && safe.role === "student") {
    safe.course = safe.course || "Bachelor of Computer Applications (BCA)";
    safe.courseYear = safe.courseYear || "";
    safe.semester = safe.semester || "";
    safe.division = safe.division ? (safe.division === "Section A" || safe.division === "Division A" ? "Div A" : (safe.division === "Section B" || safe.division === "Division B" ? "Div B" : safe.division)) : "";
    safe.languageChoice = safe.languageChoice || "";
    safe.mathChoice = safe.mathChoice || "";
    safe.profilePic = safe.profilePic || "";
    safe.placementState = safe.placementState || "legacy_verification_required";
    if (safe.officialPlacement && typeof safe.officialPlacement === "object") {
      safe.officialPlacement = {
        courseYear: safe.officialPlacement.courseYear || "",
        semester: safe.officialPlacement.semester || "",
        division: safe.officialPlacement.division || "",
        academicYear: safe.officialPlacement.academicYear || "",
        updatedAt: safe.officialPlacement.updatedAt || null,
        updatedBy: safe.officialPlacement.updatedBy || "",
        source: safe.officialPlacement.source || ""
      };
    } else {
      safe.officialPlacement = { courseYear: "", semester: "", division: "", academicYear: "", updatedAt: null, updatedBy: "", source: "" };
    }
  }
  if (safe && safe.role === "faculty") {
    safe.department = safe.department || "Department of Computer Science & Applications";
    if (Array.isArray(safe.subjects)) {
      safe.subjects = safe.subjects.map(s => String(s).trim()).filter(Boolean);
    } else if (safe.subject) {
      safe.subjects = [String(safe.subject).trim()];
    } else {
      safe.subjects = [];
    }
    if (!safe.subject && safe.subjects.length > 0) {
      safe.subject = safe.subjects[0];
    } else if (safe.subject && !safe.subjects.includes(safe.subject)) {
      safe.subjects.unshift(safe.subject);
    }
    if (!safe.subjectDivisions || typeof safe.subjectDivisions !== "object") {
      safe.subjectDivisions = {};
    }
    safe.division = safe.division || "Both Divisions";
    safe.email = safe.email || (safe.username ? `${safe.username}@campussphere.edu` : "faculty@campussphere.edu");
    safe.profilePic = safe.profilePic || "";
  }
  if (safe && safe.role === "admin") {
    safe.email = safe.email || "";
    safe.profilePic = safe.profilePic || "";
    safe.isHeadAdmin = Boolean(safe.isHeadAdmin);
  }
  return safe;
}

let pendingProfilePic = "";

function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeDownloadUrl(url) {
  if (!url) return "#";
  const str = String(url).trim().replace(/[\x00-\x1F\x7F]/g, "");
  const lower = str.toLowerCase();
  if (lower.startsWith("javascript:") || lower.startsWith("vbscript:") || lower.startsWith("data:text/html") || lower.startsWith("data:text/xhtml") || lower.startsWith("data:text/xml") || lower.startsWith("data:image/svg+xml")) {
    return "#";
  }
  if (lower.startsWith("http://") || lower.startsWith("https://") || lower.startsWith("blob:") || lower.startsWith("/") || lower.startsWith("./")) {
    return str;
  }
  if (lower.startsWith("data:image/png") || lower.startsWith("data:image/jpeg") || lower.startsWith("data:image/jpg") || lower.startsWith("data:image/webp") || lower.startsWith("data:image/gif") || lower.startsWith("data:image/bmp") || lower.startsWith("data:application/pdf") || lower.startsWith("data:application/zip") || lower.startsWith("data:application/msword") || lower.startsWith("data:application/vnd.") || lower.startsWith("data:application/octet-stream") || lower.startsWith("data:text/plain") || lower.startsWith("data:text/csv")) {
    return str;
  }
  return "#";
}

function sanitizeImageUrl(url) {
  if (!url) return "";
  const str = String(url).trim().replace(/[\x00-\x1F\x7F]/g, "");
  const lower = str.toLowerCase();
  if (lower.startsWith("javascript:") || lower.startsWith("vbscript:") || lower.startsWith("data:text/html") || lower.startsWith("data:text/xhtml") || lower.startsWith("data:text/xml")) {
    return "";
  }
  if (lower.startsWith("http://") || lower.startsWith("https://") || lower.startsWith("blob:") || lower.startsWith("/") || lower.startsWith("./")) {
    return str;
  }
  if (lower.startsWith("data:image/png") || lower.startsWith("data:image/jpeg") || lower.startsWith("data:image/jpg") || lower.startsWith("data:image/webp") || lower.startsWith("data:image/gif") || lower.startsWith("data:image/bmp")) {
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

function getStudentPresetAvatars(nameStr = "S") {
  const initial = (nameStr || "S").replace(/[^a-zA-Z0-9]/g, "").charAt(0).toUpperCase() || "S";
  const createSvg = (c1, c2, accent) => `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
      <defs>
        <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${c1}" />
          <stop offset="100%" stop-color="${c2}" />
        </linearGradient>
      </defs>
      <rect width="120" height="120" rx="60" fill="url(#g)" />
      <circle cx="60" cy="46" r="22" fill="#ffffff" opacity="0.92" />
      <path d="M 24 104 C 24 76, 38 68, 60 68 C 82 68, 96 76, 96 104 Z" fill="#ffffff" opacity="0.92" />
      <text x="60" y="53" font-family="'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="20" font-weight="800" fill="${accent}" text-anchor="middle">${initial}</text>
    </svg>
  `)}`;

  return [
    { id: "indigo", name: "Navy Scholar", url: createSvg("#102A56", "#2563EB", "#102A56") },
    { id: "emerald", name: "Emerald Tech", url: createSvg("#059669", "#0d9488", "#059669") },
    { id: "rose", name: "Sky Academic", url: createSvg("#0284C7", "#60A5FA", "#0284C7") },
    { id: "amber", name: "Amber Scholar", url: createSvg("#d97706", "#ea580c", "#d97706") }
  ];
}

function getProfilePicUrl(user) {
  if (user && user.profilePic) {
    const sanitized = sanitizeImageUrl(user.profilePic);
    if (sanitized) return sanitized;
  }
  const presets = getStudentPresetAvatars(user ? user.name : "U");
  return presets[0].url;
}

function updateUserAvatarUI() {
  const avatarEl = $("userAvatar");
  if (!avatarEl || !currentUser) return;
  const picUrl = sanitizeImageUrl(getProfilePicUrl(currentUser));
  const existingImg = avatarEl.querySelector("img");
  if (existingImg && existingImg.getAttribute("src") === picUrl) {
    return;
  }
  if (existingImg) {
    existingImg.src = picUrl;
    return;
  }
  avatarEl.innerHTML = "";
  const img = document.createElement("img");
  img.src = picUrl;
  img.alt = "User Avatar";
  img.style.width = "34px";
  img.style.height = "34px";
  img.style.objectFit = "cover";
  img.style.borderRadius = "50%";
  img.style.display = "block";
  avatarEl.appendChild(img);
  avatarEl.style.padding = "0";
  avatarEl.style.background = "none";
}

function setPendingProfilePic(dataUrl) {
  pendingProfilePic = sanitizeImageUrl(dataUrl) || "";
  const previewImgs = document.querySelectorAll("#credentialsPreviewImg, .credentials-preview-img");
  const fallbackUrl = getProfilePicUrl(currentUser || { name: "User" });
  previewImgs.forEach(img => {
    img.src = pendingProfilePic || fallbackUrl;
  });
}

function bindCredentialsPhotoEvents() {
  const picInput = $("credentialsPicInput");
  const avatarTrigger = $("credentialsAvatarTrigger");
  const photoSection = $("credentialsPhotoSection") || document.querySelector(".credentials-photo-section");

  const processImageFile = (file) => {
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      alert("File size should be less than 20MB");
      if (picInput) picInput.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = evt => {
      const fileData = evt.target.result;
      const testImg = new Image();
      testImg.onload = () => {
        openCropModal(fileData);
        if (picInput) picInput.value = "";
      };
      testImg.onerror = () => {
        alert("The selected file could not be previewed as an image. Please choose an image file (such as PNG, JPG, JPEG, WebP, GIF, SVG, BMP, AVIF, TIFF, ICO, etc.).");
        if (picInput) picInput.value = "";
      };
      testImg.src = fileData;
    };
    reader.onerror = () => {
      alert("Failed to read the selected file. Please try again.");
      if (picInput) picInput.value = "";
    };
    reader.readAsDataURL(file);
  };

  if (picInput) {
    picInput.addEventListener("change", e => {
      const file = e.target.files[0];
      if (file) processImageFile(file);
    });
  }

  if (avatarTrigger && picInput) {
    avatarTrigger.addEventListener("click", () => {
      picInput.click();
    });
  }

  if (photoSection) {
    const highlight = (e) => {
      e.preventDefault();
      e.stopPropagation();
      photoSection.classList.add("drag-over");
    };
    const unhighlight = (e) => {
      e.preventDefault();
      e.stopPropagation();
      photoSection.classList.remove("drag-over");
    };
    const handleDrop = (e) => {
      e.preventDefault();
      e.stopPropagation();
      photoSection.classList.remove("drag-over");
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        processImageFile(e.dataTransfer.files[0]);
      }
    };

    photoSection.addEventListener("dragenter", highlight, false);
    photoSection.addEventListener("dragover", highlight, false);
    photoSection.addEventListener("dragleave", unhighlight, false);
    photoSection.addEventListener("drop", handleDrop, false);
  }

  const adjustCropBtn = $("credentialsAdjustCropBtn");
  if (adjustCropBtn) {
    adjustCropBtn.addEventListener("click", () => {
      const currentPic = pendingProfilePic || getProfilePicUrl(currentUser);
      openCropModal(currentPic);
    });
  }

  const removePicBtn = $("credentialsRemovePicBtn");
  if (removePicBtn) {
    removePicBtn.addEventListener("click", () => {
      setPendingProfilePic("");
    });
  }
}


function getStoredAuthToken() {
  // Persistent browser sessions use HttpOnly server-managed cookies (zero secrets in Web Storage)
  return "";
}

function setStoredAuthToken(_token) {
  try {
    sessionStorage.removeItem("portalAuthToken");
    localStorage.removeItem("portalAuthToken");
  } catch (_) {}
}

function getAuthHeaders(extraHeaders = {}) {
  const headers = { ...extraHeaders };
  const token = getStoredAuthToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

function loadUsers() {
  return normalizeClientUsers(DEFAULT_USERS);
}

function saveUsers() {
  USERS = normalizeClientUsers(USERS);
}

let isSessionExpiring = false;

function handleSessionExpired(customMessage) {
  if (isSessionExpiring) return;
  isSessionExpiring = true;

  const wasAuthenticated = !!currentUser || !!sessionStorage.getItem("portalUser");

  // 1. Stop treating the user as authenticated
  currentUser = null;
  if (typeof resetAcademicHydrationState === "function") resetAcademicHydrationState();
  sessionStorage.removeItem("portalUser");
  setStoredAuthToken("");

  try {
    resetAttendanceFilters();
  } catch (_) {}

  try {
    if (typeof cleanupClassNotifications === "function") cleanupClassNotifications();
  } catch (_) {}

  try {
    const notifContainer = document.getElementById("classNotificationContainer");
    if (notifContainer) notifContainer.remove();
  } catch (_) {}

  try {
    document.querySelectorAll(".modal-backdrop, .schedule-modal-backdrop, #aiAnalysisModal").forEach(m => m.classList.add("hidden"));
    if (typeof closeSignupModal === "function") closeSignupModal();
  } catch (_) {}

  const appEl = $("app");
  if (appEl) appEl.classList.add("hidden");

  // 2. Redirect to the existing login page/screen
  if (typeof window.CampusSpherePublic?.showLogin === "function") {
    window.CampusSpherePublic.showLogin(true);
  } else {
    const homeEl = $("publicHome");
    const loginEl = $("loginPage");
    const signupEl = $("signupPage");
    if (homeEl) {
      homeEl.classList.add("hidden");
      homeEl.style.setProperty("display", "none", "important");
    }
    if (signupEl) {
      signupEl.classList.add("hidden");
      signupEl.style.setProperty("display", "none", "important");
    }
    if (loginEl) {
      loginEl.classList.remove("hidden");
      loginEl.style.removeProperty("display");
      try { resetLoginForm(); } catch (_) {}
    }
  }

  // 3. Display session expired notice
  if (wasAuthenticated && $("loginMessage")) {
    $("loginMessage").textContent = customMessage || "Your session has expired. Please log in again.";
    $("loginMessage").className = "message error";
  }

  setTimeout(() => {
    isSessionExpiring = false;
  }, 1000);
}

function getStatusErrorMessage(status, defaultMsg) {
  switch (Number(status)) {
    case 400:
      return defaultMsg || "Validation error: Please verify your input details.";
    case 401:
      return "Your session has expired. Please log in again.";
    case 403:
      return defaultMsg || "Access forbidden: You do not have permission to perform this action.";
    case 404:
      return defaultMsg || "The requested resource could not be found.";
    case 409:
      return defaultMsg || "Conflict: A record with these details already exists.";
    case 413:
      return defaultMsg || "Payload too large: The attached file or request data exceeds the allowed limit.";
    case 429:
      return "Too many requests. Please wait a moment and try again later.";
    case 500:
      return "A server error occurred. Please try again later.";
    case 502:
    case 503:
    case 504:
      return "The service is temporarily unavailable. Please retry in a few moments.";
    default:
      return defaultMsg || `Request failed with status ${status}`;
  }
}

if (typeof window !== "undefined") {
  window.getStatusErrorMessage = getStatusErrorMessage;
}

async function authenticatedFetch(url, options = {}) {
  const optionsCopy = { ...options };
  optionsCopy.credentials = optionsCopy.credentials || "include";
  optionsCopy.headers = getAuthHeaders(optionsCopy.headers || {});

  let response;
  try {
    response = await fetch(url, optionsCopy);
  } catch (netErr) {
    throw new Error("Unable to connect to the server. Please check your connection and try again.");
  }

  if (response.status === 503) {
    // Temporary database/service outage: keep the user's persistent session intact and never redirect to login
    return response;
  }

  if (response.status === 401) {
    if (currentUser) {
      handleSessionExpired("Your session has expired. Please log in again.");
    }
  }

  return response;
}

async function apiRequest(endpoint, options = {}) {
  const url = endpoint.startsWith("http") ? endpoint : `${API_BASE_URL}${endpoint.startsWith("/") ? "" : "/"}${endpoint}`;
  let response;
  try {
    response = await authenticatedFetch(url, options);
  } catch (netErr) {
    return {
      success: false,
      status: 0,
      networkError: true,
      message: netErr.message || "Unable to connect to the server. Please check your connection and try again."
    };
  }

  let data = null;
  try {
    data = await response.json();
  } catch (_) {
    data = null;
  }

  if (!data) {
    data = {
      success: response.ok,
      status: response.status,
      message: response.ok ? "Success" : getStatusErrorMessage(response.status)
    };
  } else {
    data.status = response.status;
    if (!response.ok) {
      data.success = false;
      if (!data.message) {
        data.message = getStatusErrorMessage(response.status);
      }
    }
  }
  return data;
}

/**
 * Prompt 28: Production-grade Action Lock, Double-Click Protection & Loading Indicator
 */
async function withActionLock(buttonOrSelector, asyncFn, options = {}) {
  const btn = typeof buttonOrSelector === "string" ? document.querySelector(buttonOrSelector) : buttonOrSelector;
  if (!btn) {
    return await asyncFn();
  }

  // Prevent duplicate submissions / rapid multi-clicks
  if (btn.dataset.actionLocked === "true" || btn.disabled) {
    return;
  }

  btn.dataset.actionLocked = "true";
  btn.disabled = true;
  btn.classList.add("btn-loading");

  const originalHtml = btn.innerHTML;
  const loadingText = options.loadingText || null;

  if (loadingText) {
    btn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>${escapeHtml(loadingText)}</span>`;
  } else {
    const spinner = document.createElement("span");
    spinner.className = "btn-spinner";
    spinner.setAttribute("aria-hidden", "true");
    btn.prepend(spinner);
  }

  try {
    return await asyncFn();
  } finally {
    btn.dataset.actionLocked = "false";
    btn.disabled = false;
    btn.classList.remove("btn-loading");
    btn.innerHTML = originalHtml;
  }
}

if (typeof window !== "undefined") {
  window.withActionLock = withActionLock;
}

function showToast(message, type = "info") {
  let container = $("notifToastContainer");
  if (!container) {
    container = document.createElement("div");
    container.id = "notifToastContainer";
    container.className = "notif-toast-container";
    container.setAttribute("aria-live", "polite");
    container.setAttribute("aria-atomic", "false");
    document.body.appendChild(container);
  }
  const toast = document.createElement("div");
  toast.className = `notif-toast notif-toast-floating notif-toast-${type}`;
  toast.setAttribute("role", type === "error" ? "alert" : "status");
  const icon = type === "success" ? "check-circle-2" : type === "error" ? "alert-triangle" : type === "warning" ? "zap" : "info";
  toast.innerHTML = `
    <span style="flex-shrink:0; display:inline-flex; align-items:center;" aria-hidden="true">${renderIcon(icon, { size: 20 })}</span>
    <div class="notif-toast-body" style="flex:1;">
      <div class="notif-toast-text" style="font-weight:600; color:#0f172a; margin:0; font-size:13px;">${escapeHtml(String(message || ""))}</div>
    </div>
    <button type="button" class="notif-toast-close" title="Dismiss" aria-label="Dismiss notification" style="background:none; border:none; font-size:18px; color:#94a3b8; cursor:pointer; padding:0 4px;">&times;</button>
  `;
  const closeBtn = toast.querySelector(".notif-toast-close");
  if (closeBtn) {
    closeBtn.onclick = () => toast.remove();
  }
  container.appendChild(toast);
  setTimeout(() => {
    try { toast.remove(); } catch (_) {}
  }, 3500);
}


function syncUsersToServer() {
  // Disabled intentionally (PRA-2-A): client state never triggers POST /api/users/migrate or default admin creation.
}

let _hydrateUsersInFlight = null;
let _lastHydratedUsersSig = "";

function isUserInteractingInsideContent() {
  const active = document.activeElement;
  if (!active || active === document.body) return false;
  const contentEl = $("content");
  if (!contentEl || !contentEl.contains(active)) return false;
  const tag = String(active.tagName || "").toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || active.isContentEditable;
}

async function hydrateUsersFromServer(optionsOrForce = false) {
  const opts = (optionsOrForce && typeof optionsOrForce === "object")
    ? optionsOrForce
    : { force: optionsOrForce === true };
  const force = Boolean(opts.force);
  const skipRender = Boolean(opts.skipRender);

  if (_hydrateUsersInFlight && !force) {
    return _hydrateUsersInFlight;
  }

  const run = (async () => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/users/public`);
      const data = await response.json();
      if (!response.ok || !data.success) {
        if (response.status === 403) {
          console.warn("Access forbidden when loading users.");
        }
        throw new Error(data.message || "Unable to load database users.");
      }

      const rawUsers = Array.isArray(data.users) ? data.users : [];
      const nextSig = JSON.stringify(rawUsers);
      const usersChanged = nextSig !== _lastHydratedUsersSig;
      _lastHydratedUsersSig = nextSig;

      const prevUserSnap = currentUser ? JSON.stringify(currentUser) : "";

      USERS = normalizeClientUsers({
        student: rawUsers.filter(u => u.role === "student"),
        faculty: rawUsers.filter(u => u.role === "faculty"),
        admin: rawUsers.filter(u => u.role === "admin")
      });
      USERS.student.forEach(s => ensureStudentRecord(s.username));

      // If currentUser is logged in, sync currentUser with latest database user state
      if (currentUser && currentUser.role) {
        const allUsers = [...(USERS.student || []), ...(USERS.faculty || []), ...(USERS.admin || [])];
        const matched = allUsers.find(u => (currentUser.id && u.id && u.id === currentUser.id) || u.username.toLowerCase() === currentUser.username.toLowerCase());
        if (matched) {
          const prevRole = currentUser.role;
          const prevUiSubject = prevRole === "faculty"
            ? (getStoredFacultyUiSubject(matched.username) || currentUser.subject || "")
            : "";
          currentUser = { ...currentUser, ...matched };
          if (currentUser.role === "faculty" && prevUiSubject) {
            const eligibleSubs = getFacultyEligibleSubjects(currentUser);
            if (eligibleSubs.some(s => s.id === prevUiSubject)) {
              currentUser.subject = prevUiSubject;
            } else {
              clearStoredFacultyUiSubject(currentUser.username);
            }
          }
          const nextUserSnap = JSON.stringify(currentUser);
          if (nextUserSnap !== prevUserSnap) {
            try { sessionStorage.removeItem("portalUser"); } catch (_) {}
          }
          if ($("userName") && $("userName").textContent !== currentUser.name) {
            $("userName").textContent = currentUser.name;
          }
          if (typeof updateUserAvatarUI === "function") updateUserAvatarUI();
        }
      }

      const currentUserChanged = (currentUser ? JSON.stringify(currentUser) : "") !== prevUserSnap;
      const didChange = usersChanged || currentUserChanged;

      if (didChange && typeof syncAssignmentsForStudents === "function") {
        syncAssignmentsForStudents();
      }
      if (!skipRender && (didChange || force) && typeof render === "function") {
        if (force || !isUserInteractingInsideContent()) {
          render({ skipBackgroundHydrate: true, preserveMotion: true });
        }
      }
      return { success: true, changed: didChange };
    } catch (error) {
      console.warn("Database sync unavailable:", error.message);
      return { success: false, changed: false, error };
    } finally {
      if (_hydrateUsersInFlight === run) {
        _hydrateUsersInFlight = null;
      }
    }
  })();

  if (!force) {
    _hydrateUsersInFlight = run;
  }
  return run;
}

async function refreshSignupAcademicYearInfo(bannerEl, courseYear = "") {
  if (!bannerEl) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/academic-years/active`, { cache: "no-store" });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || !data.success || !data.academicYear || !data.academicYear.yearCode) {
      bannerEl.style.background = "#fef2f2";
      bannerEl.style.borderColor = "#fecaca";
      bannerEl.style.color = "#991b1b";
      bannerEl.textContent = (data && data.message)
        ? `Registration Unavailable: ${data.message}`
        : "Registration Unavailable: No active institutional academic year is currently configured.";
      window.activeInstitutionalAcademicYear = null;
      return null;
    }

    const activeYear = data.academicYear;
    const yearCode = String(activeYear.yearCode).trim();
    window.activeInstitutionalAcademicYear = yearCode;

    let cohortHint = "Assigned automatically by the server upon registration.";
    if (courseYear === "1st Year") {
      cohortHint = `1st Year intake assigns Admission Cohort and Operational Academic Year to ${yearCode}.`;
    } else if (courseYear === "2nd Year" || courseYear === "3rd Year") {
      cohortHint = `${courseYear} admission assigns Operational Academic Year to ${yearCode}; Admission Cohort is verified separately without auto-fabrication.`;
    }

    bannerEl.style.background = "#eff6ff";
    bannerEl.style.borderColor = "#bfdbfe";
    bannerEl.style.color = "#1e3a8a";
    bannerEl.innerHTML = `<strong>Active Academic Year: ${escapeHtml(yearCode)}</strong><div style="font-size:11.5px; margin-top:2px; color:#334155;">${escapeHtml(cohortHint)}</div>`;
    return activeYear;
  } catch (_) {
    bannerEl.style.background = "#fffbeb";
    bannerEl.style.borderColor = "#fde68a";
    bannerEl.style.color = "#92400e";
    bannerEl.textContent = "Unable to verify active institutional academic year right now.";
    return null;
  }
}

async function createUserOnServer(userData, options = {}) {
  const { establishSession = false } = options || {};
  let response;
  try {
    response = await authenticatedFetch(`${API_BASE_URL}/api/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(userData)
    });
  } catch (netErr) {
    throw new Error(netErr.message || "Unable to connect to the server. Please check your connection and try again.");
  }

  let data = null;
  try {
    data = await response.json();
  } catch (_) {
    data = null;
  }

  if (!response.ok || !data || !data.success) {
    if (response.status === 403) {
      throw new Error((data && data.message) || "Forbidden: Only administrators can create privileged accounts.");
    }
    if (response.status === 409) {
      throw new Error((data && data.message) || "Username or email is already registered.");
    }
    if (response.status === 413) {
      throw new Error((data && data.message) || "Payload too large: The submitted data exceeds the allowed limit.");
    }
    if (response.status === 429) {
      throw new Error((data && data.message) || "Too many registration attempts. Please wait a moment and try again.");
    }
    if (response.status >= 500) {
      throw new Error("A server error occurred while creating the account. Please try again later.");
    }
    throw new Error((data && data.message) || getStatusErrorMessage(response.status, "Unable to save account to MongoDB."));
  }

  if (establishSession && data.token && data.user) {
    setStoredAuthToken(data.token);
    const cleanUser = sanitizeClientUser(data.user);
    currentUser = cleanUser;
    try {
      sessionStorage.removeItem("portalUser");
    } catch (_) {}
  }

  try {
    localStorage.setItem("campussphere_stats_trigger", String(Date.now()));
    if (typeof window.CampusSphereSyncCounts === "function") window.CampusSphereSyncCounts(true);
    if (typeof window.loadHomeStatsCount === "function") window.loadHomeStatsCount(true);
  } catch (_) {}
  return data.user;
}

async function registerFacultyOnServer(userData) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/auth/register-faculty`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(userData)
    });
  } catch (netErr) {
    throw new Error(netErr.message || "Unable to connect to the server. Please check your connection and try again.");
  }

  let data = null;
  try {
    data = await response.json();
  } catch (_) {
    data = null;
  }

  if (!response.ok || !data || !data.success) {
    if (response.status === 409) {
      throw new Error((data && data.message) || "Username or email is already registered.");
    }
    if (response.status === 413) {
      throw new Error((data && data.message) || "Payload too large: The submitted data exceeds the allowed limit.");
    }
    if (response.status === 429) {
      throw new Error((data && data.message) || "Too many registration attempts. Please wait a moment and try again.");
    }
    if (response.status >= 500) {
      throw new Error("A server error occurred while submitting your faculty registration. Please try again later.");
    }
    throw new Error((data && data.message) || getStatusErrorMessage(response.status, "Unable to submit faculty registration."));
  }

  // Strictly do not establish a session token for pending faculty registrations
  return data;
}

async function updateUserOnServer(role, oldUsername, userData) {
  let response;
  try {
    response = await authenticatedFetch(`${API_BASE_URL}/api/users/${encodeURIComponent(role)}/${encodeURIComponent(oldUsername)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(userData)
    });
  } catch (netErr) {
    throw new Error(netErr.message || "Unable to connect to the server. Please check your connection and try again.");
  }

  let data = null;
  try {
    data = await response.json();
  } catch (_) {
    data = null;
  }

  if (!response.ok || !data || !data.success) {
    if (response.status === 403) {
      throw new Error((data && data.message) || "Forbidden: You are not authorized to modify this account.");
    }
    if (response.status === 404) {
      throw new Error((data && data.message) || "The specified user account could not be found.");
    }
    if (response.status === 409) {
      throw new Error((data && data.message) || "Username or email is already taken by another account.");
    }
    if (response.status === 413) {
      throw new Error((data && data.message) || "Payload too large: The submitted profile data exceeds the allowed limit.");
    }
    if (response.status === 429) {
      throw new Error((data && data.message) || "Too many update requests. Please wait a moment and try again.");
    }
    if (response.status >= 500) {
      throw new Error("A server error occurred while updating the account. Please try again later.");
    }
    throw new Error((data && data.message) || getStatusErrorMessage(response.status, "Unable to update account in MongoDB."));
  }
  return data.user;
}

async function deleteUserOnServer(role, username) {
  let response;
  try {
    response = await authenticatedFetch(`${API_BASE_URL}/api/users/${encodeURIComponent(role)}/${encodeURIComponent(username)}`, {
      method: "DELETE"
    });
  } catch (netErr) {
    throw new Error(netErr.message || "Unable to connect to the server. Please check your connection and try again.");
  }

  let data = null;
  try {
    data = await response.json();
  } catch (_) {
    data = null;
  }

  if (!response.ok || !data || !data.success) {
    if (response.status === 403) {
      throw new Error((data && data.message) || "Forbidden: Only administrators can delete user accounts.");
    }
    if (response.status === 404) {
      throw new Error((data && data.message) || "The user account to delete was not found.");
    }
    if (response.status >= 500) {
      throw new Error("A server error occurred while deleting the account. Please try again later.");
    }
    throw new Error((data && data.message) || getStatusErrorMessage(response.status, "Unable to delete account from MongoDB."));
  }

  try {
    localStorage.setItem("campussphere_stats_trigger", String(Date.now()));
    if (typeof window.CampusSphereSyncCounts === "function") window.CampusSphereSyncCounts(true);
    if (typeof window.loadHomeStatsCount === "function") window.loadHomeStatsCount(true);
  } catch (_) {}
  return data;
}

async function loginOnServer(role, username, password, options = {}) {
  const payload = { role, username, password };
  if (options && typeof options.portal === "string" && options.portal.trim()) {
    payload.portal = options.portal.trim();
  }
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
  } catch (netErr) {
    throw new Error("Unable to connect to the server. Please check your connection and try again.");
  }

  let data = null;
  try {
    data = await response.json();
  } catch (_) {
    data = null;
  }

  if (!response.ok || !data || !data.success) {
    if (response.status === 429) {
      const retryAfterHeader = response.headers ? response.headers.get("Retry-After") : null;
      const retrySec = (data && data.retryAfter) || (retryAfterHeader ? parseInt(retryAfterHeader, 10) : null);
      let errMsg = (data && data.message) || "";
      if (!errMsg) {
        if (retrySec) {
          errMsg = `Too many login attempts. Please try again after ${retrySec} seconds.`;
        } else {
          errMsg = "Too many login attempts. Please wait a moment and try again later.";
        }
      }
      const err = new Error(errMsg);
      err.status = 429;
      if (retrySec) err.retryAfter = retrySec;
      throw err;
    }
    if (response.status === 400 || response.status === 401) {
      const err = new Error((data && data.message) || "Invalid username or password.");
      err.status = response.status;
      throw err;
    }
    if (response.status === 503) {
      const err = new Error("The authentication service is temporarily unavailable. Your session has not been cleared. Please try again shortly.");
      err.status = 503;
      throw err;
    }
    if (response.status >= 500) {
      const err = new Error("The authentication service is temporarily unavailable. Please try again later.");
      err.status = response.status;
      throw err;
    }
    const err = new Error((data && data.message) || getStatusErrorMessage(response.status, "Unable to log in."));
    err.status = response.status;
    throw err;
  }

  // Persistent session is managed via HttpOnly cookie; purge any legacy tokens in Web Storage
  setStoredAuthToken("");
  return data.user;
}

if (typeof window !== "undefined") {
  window.loginOnServer = loginOnServer;
}

async function removeUserAccount(role, username) {
  const target = role === "student" ? "student" : "faculty";
  const normUser = String(username || "").trim().toLowerCase();
  const user = USERS[target].find(item => item.username.toLowerCase() === normUser);
  if (!user) return false;

  await deleteUserOnServer(role, username);

  USERS[target] = USERS[target].filter(item => item.username.toLowerCase() !== normUser);

  if (target === "student") {
    if (ACADEMIC.students[username]) delete ACADEMIC.students[username];
    if (ACADEMIC.students) {
      Object.keys(ACADEMIC.students).forEach(key => {
        if (key.toLowerCase() === normUser) delete ACADEMIC.students[key];
      });
    }

    if (Array.isArray(ACADEMIC.assignments)) {
      ACADEMIC.assignments = ACADEMIC.assignments.filter(entry => (entry.student || "").toLowerCase() !== normUser);
    }

    if (Array.isArray(ACADEMIC.deletedAssignments)) {
      ACADEMIC.deletedAssignments = ACADEMIC.deletedAssignments.filter(key => !String(key || "").toLowerCase().startsWith(`${normUser}___`));
    }

    if (Array.isArray(ACADEMIC.dailyAttendance)) {
      ACADEMIC.dailyAttendance.forEach(log => {
        if (log && log.records) {
          Object.keys(log.records).forEach(key => {
            if (key.toLowerCase() === normUser) {
              delete log.records[key];
            }
          });
        }
      });
    }
  }

  saveUsers();
  saveAcademicData();

  if (currentUser && currentUser.role === target && (currentUser.username || "").toLowerCase() === normUser) {
    logout();
  }

  return true;
}


function validateUserInput({ username, password, email, role, subject, courseYear, semester, currentUsername }) {
  if (role !== "admin" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || "")) {
    return "Enter a valid email address.";
  }
  if (!/^[A-Za-z0-9_.-]{4,30}$/.test(username)) {
    const field = "Username";
    return `${field} must be 4–30 letters, numbers, dot, dash or underscore.`;
  }
  if (password) {
    const pwdErr = typeof validatePasswordStrength === "function" ? validatePasswordStrength(password) : null;
    if (pwdErr) return pwdErr;
  }
  if (role === "student" && (courseYear || semester)) {
    const placementErr = typeof validateStudentBcaPlacement === "function"
      ? validateStudentBcaPlacement(courseYear, semester)
      : null;
    if (placementErr) return placementErr;
  }
  if (role === "faculty" && !subject) {
    return "Please select a subject for the faculty member.";
  }

  const duplicateCheck = USERS[role].some(u => {
    if (currentUsername && u.username.toLowerCase() === currentUsername.toLowerCase()) return false;
    return u.username.toLowerCase() === username.toLowerCase();
  });

  if (duplicateCheck ||
    USERS[(role === "student" ? "faculty" : "student")].some(u => u.username.toLowerCase() === username.toLowerCase()) ||
    USERS.admin.some(u => u.username.toLowerCase() === username.toLowerCase())) {
    return "That username is already in use.";
  }

  if (email) {
    const normEmail = email.trim().toLowerCase();
    const emailCheck = ["student", "faculty", "admin"].some(r =>
      USERS[r].some(u => {
        if (currentUsername && u.username.toLowerCase() === currentUsername.toLowerCase()) return false;
        return (u.email || "").trim().toLowerCase() === normEmail;
      })
    );
    if (emailCheck) return "That email address is already registered.";
  }
  return "";
}

let adminNotice = { text: "", type: "success" };
let adminNoticeTimer = null;

function getAdminNoticeMarkup() {
  if (!adminNotice.text) return "";
  return `<div class="admin-feedback ${escapeAttr(adminNotice.type)}">${escapeHtml(adminNotice.text)}</div>`;
}

function setAdminNotice(text, type = "success") {
  adminNotice = { text, type };
  if (adminNoticeTimer) clearTimeout(adminNoticeTimer);
  adminNoticeTimer = setTimeout(() => {
    resetAdminNotice();
    const feedbackEl = document.querySelector(".admin-feedback");
    if (feedbackEl) {
      feedbackEl.style.transition = "opacity 0.4s ease, max-height 0.4s ease, margin 0.4s ease, padding 0.4s ease";
      feedbackEl.style.opacity = "0";
      feedbackEl.style.maxHeight = "0";
      feedbackEl.style.margin = "0";
      feedbackEl.style.padding = "0";
      setTimeout(() => {
        if (feedbackEl && feedbackEl.parentNode) {
          feedbackEl.remove();
        }
      }, 400);
    }
  }, 1000);
}

function resetAdminNotice() {
  adminNotice = { text: "", type: "success" };
}

const DEFAULT_COURSE_YEAR_DIVISIONS = {
  "1st Year": ["Div A", "Div B"],
  "2nd Year": ["Div A", "Div B"],
  "3rd Year": ["Div A", "Div B"]
};

const DEFAULT_ACADEMIC = {
  students: {},
  notices: [],
  timetable: [],
  timetableHeader: {},
  customBreakRows: {},
  assignments: [],
  notes: [],
  deletedAssignments: [],
  deletedNotices: [],
  deletedNotes: [],
  deletedDailyAttendance: [],
  dailyAttendance: [],
  subjectMarksConfig: {},
  subjects: [],
  divisions: JSON.parse(JSON.stringify(DEFAULT_COURSE_YEAR_DIVISIONS))
};

function normalizeAcademicDivisions(divisions) {
  const def = JSON.parse(JSON.stringify(DEFAULT_COURSE_YEAR_DIVISIONS));
  if (!divisions) return def;
  if (Array.isArray(divisions)) {
    const list = divisions.length ? divisions : ["Div A", "Div B"];
    return {
      "1st Year": [...list],
      "2nd Year": [...list],
      "3rd Year": [...list]
    };
  }
  if (typeof divisions === "object") {
    return {
      "1st Year": Array.isArray(divisions["1st Year"]) && divisions["1st Year"].length ? divisions["1st Year"] : ["Div A", "Div B"],
      "2nd Year": Array.isArray(divisions["2nd Year"]) && divisions["2nd Year"].length ? divisions["2nd Year"] : ["Div A", "Div B"],
      "3rd Year": Array.isArray(divisions["3rd Year"]) && divisions["3rd Year"].length ? divisions["3rd Year"] : ["Div A", "Div B"]
    };
  }
  return def;
}

function normalizeAcademicData(parsed) {
  if (!parsed || typeof parsed !== "object") return JSON.parse(JSON.stringify(DEFAULT_ACADEMIC));
  return {
    students: parsed.students && typeof parsed.students === "object" ? parsed.students : {},
    notices: Array.isArray(parsed.notices) ? parsed.notices : [],
    timetable: Array.isArray(parsed.timetable) ? parsed.timetable : [],
    timetableHeader: parsed.timetableHeader && typeof parsed.timetableHeader === "object" ? parsed.timetableHeader : {},
    customBreakRows: parsed.customBreakRows && typeof parsed.customBreakRows === "object" ? parsed.customBreakRows : {},
    assignments: Array.isArray(parsed.assignments) ? parsed.assignments : [],
    notes: Array.isArray(parsed.notes) ? parsed.notes : [],
    deletedAssignments: Array.isArray(parsed.deletedAssignments) ? parsed.deletedAssignments : [],
    deletedNotices: Array.isArray(parsed.deletedNotices) ? parsed.deletedNotices : [],
    deletedNotes: Array.isArray(parsed.deletedNotes) ? parsed.deletedNotes : [],
    deletedDailyAttendance: Array.isArray(parsed.deletedDailyAttendance) ? parsed.deletedDailyAttendance : [],
    dailyAttendance: Array.isArray(parsed.dailyAttendance) ? parsed.dailyAttendance : [],
    subjectMarksConfig: parsed.subjectMarksConfig && typeof parsed.subjectMarksConfig === "object" ? parsed.subjectMarksConfig : {},
    subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
    divisions: normalizeAcademicDivisions(parsed.divisions)
  };
}

let ACADEMIC = loadAcademicData();

function loadAcademicData() {
  const def = JSON.parse(JSON.stringify(DEFAULT_ACADEMIC));
  def.subjects = JSON.parse(JSON.stringify(SUBJECTS));
  def.divisions = JSON.parse(JSON.stringify(DEFAULT_COURSE_YEAR_DIVISIONS));
  return def;
}

function getAvailableDivisions(courseYear = null) {
  const divsObj = (ACADEMIC && ACADEMIC.divisions) ? normalizeAcademicDivisions(ACADEMIC.divisions) : DEFAULT_COURSE_YEAR_DIVISIONS;
  if (courseYear && divsObj[courseYear] && Array.isArray(divsObj[courseYear])) {
    return divsObj[courseYear];
  }
  const allDivs = Object.values(divsObj).flat();
  return [...new Set(allDivs.length ? allDivs : ["Div A", "Div B"])];
}

function renderDivisionSelectOptions(selectedDiv = "", includeAllOption = false, allLabel = "All Divisions", courseYear = null) {
  const divs = getAvailableDivisions(courseYear);
  let html = "";
  if (includeAllOption) {
    html += `<option value="" ${!selectedDiv ? "selected" : ""}>${escapeHtml(allLabel)}</option>`;
  }
  divs.forEach(div => {
    html += `<option value="${escapeHtml(div)}" ${selectedDiv === div ? "selected" : ""}>${escapeHtml(div)}</option>`;
  });
  return html;
}

function renderFacultyDivisionSelectOptions(currentDiv = "Both Divisions", courseYear = null, compact = false) {
  const divs = getAvailableDivisions(courseYear);
  const allLabel = divs.length === 2
    ? (compact ? "Both Divisions" : `Both ${divs.join(" & ")}`)
    : "All Divisions";
  let html = `<option value="Both Divisions" ${currentDiv === "Both Divisions" || !currentDiv ? "selected" : ""}>${escapeHtml(allLabel)}</option>`;
  divs.forEach(div => {
    html += `<option value="${escapeHtml(div)}" ${currentDiv === div ? "selected" : ""}>${escapeHtml(div)}</option>`;
  });
  return html;
}

function populateSignupDivisionSelect(selectedDiv = "", courseYear = null) {
  const el = $("signupDivision");
  if (!el) return;
  const currentVal = (selectedDiv !== undefined && selectedDiv !== null && selectedDiv !== "") ? selectedDiv : el.value;
  const yr = courseYear || ($("signupCourseYear") ? $("signupCourseYear").value : null);
  const divs = getAvailableDivisions(yr);
  let html = `<option value="">-- Select Division --</option>`;
  divs.forEach(d => {
    html += `<option value="${escapeHtml(d)}" ${currentVal === d ? "selected" : ""}>${escapeHtml(d)}</option>`;
  });
  el.innerHTML = html;
  if (currentVal && divs.includes(currentVal)) {
    el.value = currentVal;
  }
}

function getSubjectMarksConfig(subjectId) {
  if (!ACADEMIC.subjectMarksConfig) ACADEMIC.subjectMarksConfig = {};
  if (!ACADEMIC.subjectMarksConfig[subjectId]) {
    ACADEMIC.subjectMarksConfig[subjectId] = { maxInternal1: 20, maxInternal2: 20 };
  }
  return ACADEMIC.subjectMarksConfig[subjectId];
}

let attendanceFilterDivision = "";
let attendanceFilterSemester = "";
let attendanceFilterCourseYear = "";
let attendanceFilterDate = getTodayISODate();
let isAttendanceDetailsEntered = false;
let activeAttendanceMap = {};
let isAttendanceReadOnly = false;
let attendanceSaveSuccessMessage = "";
let currentPage = "dashboard";
let assignmentFilterDivision = "All Divisions";
let assignmentSearchQuery = "";
let editingTimetableIndex = -1;
let activeTimetableDivision = "";
let activeTimetableSemester = "";
let isTimetableEditMode = false;
let currentTimetableDoc = null;
let selectedTimetableCells = [];
let timetableActiveViewMode = "grid"; // "grid" | "faculty-subject"
let facultySubjectViewData = [];
let isTimetableLoading = false;
let isTimetableSaving = false;
let timetableLoadError = "";
let activeTimetableDayFilter = "all";

function resetAttendanceFilters() {
  if (currentUser && currentUser.role === "faculty") {
    if (currentUser.subject) {
      const facultySem = getSemesterForSubject(currentUser.subject);
      const facultyYear = getCourseYearForSemester(facultySem);
      attendanceFilterSemester = facultySem;
      attendanceFilterCourseYear = facultyYear;
    }
    const activeSubDiv = getFacultySubjectDivision(currentUser, currentUser.subject);
    const isBoth = !activeSubDiv || activeSubDiv === "Both Divisions" || activeSubDiv === "All Divisions";
    attendanceFilterDivision = !isBoth ? activeSubDiv : "";
  } else {
    attendanceFilterSemester = "";
    attendanceFilterCourseYear = "";
    attendanceFilterDivision = "";
  }
  attendanceFilterDate = getTodayISODate();
  isAttendanceDetailsEntered = false;
  isAttendanceReadOnly = false;
  activeAttendanceMap = {};
  attendanceSaveSuccessMessage = "";
}

function formatDateDDMMYY(dateStr) {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    const [yyyy, mm, dd] = parts;
    const yy = yyyy.length === 4 ? yyyy.slice(-2) : yyyy;
    return `${dd}-${mm}-${yy}`;
  }
  return dateStr;
}

function formatTime12h(time24) {
  if (!time24) return "";
  const parts = String(time24).split(":");
  if (parts.length < 2) return time24;
  let hours = parseInt(parts[0], 10);
  const minutes = parts[1];
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${ampm}`;
}

function getOrdinalSuffix(day) {
  const d = parseInt(day, 10);
  if (d > 3 && d < 21) return "th";
  switch (d % 10) {
    case 1: return "st";
    case 2: return "nd";
    case 3: return "rd";
    default: return "th";
  }
}

function formatDateDDOrdinalMonth(dateStr) {
  if (!dateStr) return "";
  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const str = String(dateStr).trim();
  const parts = str.split(/[-/.]/);

  if (parts.length === 3) {
    let yyyy, mm, dd;
    if (parts[0].length === 4) {
      // YYYY-MM-DD
      [yyyy, mm, dd] = parts;
    } else if (parts[2].length === 4) {
      // DD-MM-YYYY
      [dd, mm, yyyy] = parts;
    } else {
      const p0 = parseInt(parts[0], 10);
      if (p0 > 12) {
        [dd, mm, yyyy] = parts;
      } else {
        [yyyy, mm, dd] = parts;
      }
    }
    const dayNum = parseInt(dd, 10);
    const monthIdx = parseInt(mm, 10) - 1;
    if (!isNaN(dayNum) && dayNum >= 1 && dayNum <= 31 && monthIdx >= 0 && monthIdx < 12) {
      return `${dayNum}${getOrdinalSuffix(dayNum)} ${monthNames[monthIdx]}`;
    }
  }

  const cleanStr = str.includes("T") ? str : str.replace(/(\d{2})-(\d{2})-(\d{4})/, "$3-$2-$1");
  const d = new Date(cleanStr);
  if (!isNaN(d.getTime())) {
    const dayNum = d.getDate();
    const monthName = monthNames[d.getMonth()];
    return `${dayNum}${getOrdinalSuffix(dayNum)} ${monthName}`;
  }

  return dateStr;
}

function getTodayISODate() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getActiveOperationalAcademicYear() {
  return String(
    window.activeInstitutionalAcademicYear ||
    (typeof activeAcademicYearCache !== "undefined" && activeAcademicYearCache && activeAcademicYearCache.yearCode) ||
    (ACADEMIC && ACADEMIC.activeAcademicYear) ||
    ""
  ).trim();
}

function formatScopedApiError(res, fallbackMsg = "Operation failed. Please try again.") {
  if (!res) return fallbackMsg;
  if (res.networkError || res.status === 0) {
    return res.message || "Network error: Unable to reach the server. Your unsaved changes have been preserved; please check your connection and try again.";
  }
  return res.message || getStatusErrorMessage(res.status, fallbackMsg);
}

async function syncSubjectAttendanceFromServer(subjectId, filters = {}) {
  if (!subjectId || !currentUser) return { success: false, message: "Subject is required." };
  const activeYear = filters.academicYear || getActiveOperationalAcademicYear();
  const params = new URLSearchParams();
  params.set("subject", subjectId);
  if (filters.division) params.set("division", filters.division);
  if (filters.semester) params.set("semester", filters.semester);
  if (filters.isoDate) params.set("isoDate", filters.isoDate);
  if (activeYear) params.set("academicYear", activeYear);

  const res = await apiRequest(`/api/attendance?${params.toString()}`);
  if (!res || !res.success || !Array.isArray(res.attendance)) {
    return res || { success: false, message: "Failed to load attendance records." };
  }

  if (!Array.isArray(ACADEMIC.dailyAttendance)) ACADEMIC.dailyAttendance = [];
  const serverDocs = res.attendance;

  if (!filters.division && !filters.isoDate) {
    ACADEMIC.dailyAttendance = [
      ...ACADEMIC.dailyAttendance.filter(d => !d || d.subject !== subjectId),
      ...serverDocs
    ];
  } else {
    for (const sDoc of serverDocs) {
      if (!sDoc) continue;
      const idx = ACADEMIC.dailyAttendance.findIndex(d =>
        d &&
        ((sDoc.attendanceId && (d.attendanceId === sDoc.attendanceId || d.id === sDoc.attendanceId)) ||
         (d.subject === sDoc.subject && d.division === sDoc.division && d.semester === sDoc.semester && d.isoDate === sDoc.isoDate && (!sDoc.academicYear || !d.academicYear || (typeof areAcademicYearsEqual === "function" ? areAcademicYearsEqual(d.academicYear, sDoc.academicYear) : d.academicYear === sDoc.academicYear))))
      );
      if (idx >= 0) {
        ACADEMIC.dailyAttendance[idx] = sDoc;
      } else {
        ACADEMIC.dailyAttendance.push(sDoc);
      }
    }
  }

  updateStudentOverallAttendance(subjectId, { skipBackendSync: true });
  return { success: true, attendance: serverDocs };
}

function updateStudentOverallAttendance(subjectId, options = {}) {
  if (!subjectId) return;
  const activeYear = String(options.academicYear || (typeof getActiveOperationalAcademicYear === "function" ? getActiveOperationalAcademicYear() : "") || "").trim();
  const dailyLogs = ACADEMIC.dailyAttendance || [];
  const subjectLogs = dailyLogs.filter(log => {
    if (!log || log.subject !== subjectId) return false;
    if (activeYear && log.academicYear && !(typeof areAcademicYearsEqual === "function" ? areAcademicYearsEqual(log.academicYear, activeYear) : String(log.academicYear).trim() === activeYear)) return false;
    return true;
  });

  USERS.student.forEach(student => {
    if (!student) return;
    const stuYear = String(student.academicYear || "").trim();
    if (activeYear && stuYear && !(typeof areAcademicYearsEqual === "function" ? areAcademicYearsEqual(stuYear, activeYear) : stuYear === activeYear)) return;

    let totalClasses = 0;
    let presentClasses = 0;

    subjectLogs.forEach(log => {
      if (log.records && typeof log.records[student.username] === "string") {
        totalClasses++;
        if (log.records[student.username] === "P") {
          presentClasses++;
        }
      }
    });

    const record = ensureStudentRecord(student.username);
    if (totalClasses > 0) {
      record.attendance[subjectId] = Math.round((presentClasses / totalClasses) * 100);
    } else if (record.attendance && Object.prototype.hasOwnProperty.call(record.attendance, subjectId)) {
      delete record.attendance[subjectId];
    }
  });

  saveAcademicData({ skipBackendSync: Boolean(options.skipBackendSync) });
}

function saveAcademicData(options = {}) {
  window.dispatchEvent(new CustomEvent("academicDataUpdated"));
  updateNotesBadges();
  const isFaculty = currentUser && currentUser.role === "faculty";
  if (!options.skipBackendSync && !isFaculty && typeof syncAcademicDataToBackend === "function") {
    syncAcademicDataToBackend();
  }
}

function renameStudentAcademicData(oldUsername, newUsername) {
  if (!oldUsername || !newUsername || oldUsername.toLowerCase() === newUsername.toLowerCase()) return;
  const existing = ACADEMIC.students[oldUsername];
  if (existing) {
    ACADEMIC.students[newUsername] = existing;
    delete ACADEMIC.students[oldUsername];
  }
  ACADEMIC.assignments = ACADEMIC.assignments.map(entry => entry.student.toLowerCase() === oldUsername.toLowerCase() ? { ...entry, student: newUsername } : entry);
  saveAcademicData();
}

function getStudentRecord(username) {
  if (!ACADEMIC || !ACADEMIC.students || !ACADEMIC.students[username]) {
    return { attendance: {}, marks: {}, assignments: [] };
  }
  const s = ACADEMIC.students[username];
  if (!s.marks || typeof s.marks !== "object") s.marks = {};
  if (!s.attendance || typeof s.attendance !== "object") s.attendance = {};
  if (!Array.isArray(s.assignments)) s.assignments = [];
  return s;
}

function computeCieMarkSummary(markEntry, subjectId) {
  const cfg = getSubjectMarksConfig(subjectId);
  const m1Max = (markEntry && typeof markEntry.maxInternal1 === "number") ? markEntry.maxInternal1 : (cfg.maxInternal1 || 20);
  const m2Max = (markEntry && typeof markEntry.maxInternal2 === "number") ? markEntry.maxInternal2 : (cfg.maxInternal2 || 20);
  const assignMax = 10;
  const totMax = m1Max + m2Max + assignMax;

  let i1Val = null;
  let i2Val = null;
  let assignVal = null;
  let hasMarks = false;

  if (markEntry && typeof markEntry === "object") {
    if (typeof markEntry.internal1 === "number" && Number.isFinite(markEntry.internal1)) { i1Val = markEntry.internal1; hasMarks = true; }
    if (typeof markEntry.internal2 === "number" && Number.isFinite(markEntry.internal2)) { i2Val = markEntry.internal2; hasMarks = true; }
    if (typeof markEntry.assignment === "number" && Number.isFinite(markEntry.assignment)) { assignVal = markEntry.assignment; hasMarks = true; }
  } else if (typeof markEntry === "number" && Number.isFinite(markEntry)) {
    i1Val = markEntry;
    hasMarks = true;
  }

  if (!hasMarks) {
    return { i1Val, i2Val, assignVal, m1Max, m2Max, assignMax, totMax, total: null, pct: null, hasMarks: false, display: "Awaiting Marks" };
  }
  const tot = (i1Val || 0) + (i2Val || 0) + (assignVal || 0);
  const pct = totMax > 0 ? Math.round((tot / totMax) * 100) : 0;
  return { i1Val, i2Val, assignVal, m1Max, m2Max, assignMax, totMax, total: tot, pct, hasMarks: true, display: `${tot}/${totMax}` };
}

function getSubjectClassesSummary(username, subjectId) {
  const dailyLogs = ACADEMIC.dailyAttendance || [];
  const activeYear = typeof getActiveOperationalAcademicYear === "function" ? getActiveOperationalAcademicYear() : "";
  const stuObj = (USERS && Array.isArray(USERS.student))
    ? USERS.student.find(u => u && String(u.username || "").toLowerCase() === String(username || "").toLowerCase())
    : (currentUser && String(currentUser.username || "").toLowerCase() === String(username || "").toLowerCase() ? currentUser : null);
  const stuPlacement = stuObj ? getEffectiveStudentDisplayPlacement(stuObj) : null;
  const targetYear = activeYear || (stuPlacement && stuPlacement.academicYear) || "";
  const targetSemNorm = (stuPlacement && stuPlacement.semester)
    ? String(stuPlacement.semester).trim().toLowerCase().replace(/[\s_-]+/g, "")
    : "";

  const subjectLogs = dailyLogs.filter(log => {
    if (!log || typeof log !== "object") return false;
    if (typeof isSameClientSubject === "function" ? !isSameClientSubject(log.subject, subjectId) : log.subject !== subjectId) return false;
    const logYear = String(log.academicYear || "").trim();
    if (targetYear && logYear && logYear !== targetYear) return false;
    if (targetSemNorm && log.semester) {
      const lSemNorm = String(log.semester).trim().toLowerCase().replace(/[\s_-]+/g, "");
      if (lSemNorm !== targetSemNorm) return false;
    }
    return true;
  });

  let classesTaken = 0;
  let classesAttended = 0;

  subjectLogs.forEach(log => {
    if (log.records && typeof log.records === "object") {
      const recKey = Object.keys(log.records).find(k => String(k).toLowerCase() === String(username || "").toLowerCase());
      const statusVal = recKey ? log.records[recKey] : undefined;
      if (typeof statusVal === "string" && (statusVal === "P" || statusVal === "A")) {
        classesTaken++;
        if (statusVal === "P") {
          classesAttended++;
        }
      }
    }
  });

  const record = getStudentRecord(username);
  let overallPct = 0;
  let hasData = false;
  let hasSessionCount = true;

  if (classesTaken > 0) {
    hasData = true;
    overallPct = Math.round((classesAttended / classesTaken) * 100);
  } else if (record && typeof record.attendance[subjectId] === "number") {
    hasData = true;
    overallPct = record.attendance[subjectId];
    classesTaken = null;
    classesAttended = null;
    hasSessionCount = false;
  }

  let neededFor75 = 0;
  let canMiss = 0;
  if (hasData && hasSessionCount && typeof classesTaken === "number" && classesTaken > 0) {
    if (overallPct < 75) {
      neededFor75 = Math.max(0, Math.ceil(3 * classesTaken - 4 * classesAttended));
    } else {
      canMiss = Math.max(0, Math.floor((4 * classesAttended - 3 * classesTaken) / 3));
    }
  }

  return { classesTaken, classesAttended, overallPct, hasData, hasSessionCount, neededFor75, canMiss };
}

function ensureStudentRecord(username) {
  if (!ACADEMIC) ACADEMIC = {};
  if (!ACADEMIC.students) ACADEMIC.students = {};
  if (!ACADEMIC.students[username]) {
    ACADEMIC.students[username] = { attendance: {}, marks: {}, assignments: [] };
  }
  const s = ACADEMIC.students[username];
  if (!s.marks || typeof s.marks !== "object") s.marks = {};
  if (!s.attendance || typeof s.attendance !== "object") s.attendance = {};
  if (!Array.isArray(s.assignments)) s.assignments = [];
  return s;
}

function buildStudentOptions() {
  if (!USERS.student.length) return "";
  return USERS.student.map(s => `<option value="${escapeAttr(s.username)}">${escapeHtml(s.name)} (${escapeHtml(s.username)})</option>`).join("");
}

let currentUser = null;
let currentRole = "student";



const $ = id => document.getElementById(id);

function updateLoginUsernameLabel(role) {
  const label = $("loginUsernameLabel");
  const input = $("username");
  if (label && input) {
    label.textContent = "Username";
    input.placeholder = "Enter your username";
    input.setAttribute("autocomplete", "username");
  }
}

const eyeOpenSVG = `<svg class="eye-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
const eyeClosedSVG = `<svg class="eye-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"></path><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"></path><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"></path><line x1="2" x2="22" y1="2" y2="22"></line></svg>`;
const eyeCloseSVG = eyeClosedSVG;

let isLoginSubmitting = false;

function resetLoginForm() {
  isLoginSubmitting = false;
  if ($("username")) {
    $("username").value = "";
    $("username").disabled = false;
  }
  if ($("password")) {
    $("password").value = "";
    $("password").disabled = false;
    if ($("password").type === "text") {
      $("password").type = "password";
      const toggleBtn = $("togglePassword");
      if (toggleBtn) {
        toggleBtn.classList.remove("is-visible");
        toggleBtn.innerHTML = eyeOpenSVG;
        toggleBtn.setAttribute("aria-label", "Show password");
        toggleBtn.setAttribute("title", "Show password");
      }
    }
  }
  if ($("loginMessage")) {
    $("loginMessage").innerHTML = "";
    $("loginMessage").className = "message auth-error-summary";
  }
  const loginUserErr = $("loginUsernameError");
  if (loginUserErr) { loginUserErr.textContent = ""; loginUserErr.classList.remove("visible"); }
  const loginPassErr = $("loginPasswordError");
  if (loginPassErr) { loginPassErr.textContent = ""; loginPassErr.classList.remove("visible"); }
  if ($("username")) $("username").classList.remove("input-error");
  if ($("password")) $("password").classList.remove("input-error");
  const submitButton = $("loginForm") ? $("loginForm").querySelector('button[type="submit"]') : null;
  if (submitButton) {
    submitButton.disabled = false;
    submitButton.classList.remove("btn-loading");
    submitButton.dataset.actionLocked = "false";
  }
}

if (typeof window !== "undefined") {
  window.resetLoginForm = resetLoginForm;
  window.isLoginSubmitting = () => isLoginSubmitting;
}

function setLoginRole(role = "student") {
  const cleanRole = (role === "faculty" || role === "admin" || role === "head_admin") ? role : "student";
  document.querySelectorAll("#loginPage .role-tab").forEach(b => {
    const match = b.dataset.role === cleanRole;
    b.classList.toggle("active", match);
    b.setAttribute("aria-selected", match ? "true" : "false");
  });
  currentRole = cleanRole;
  const authSwitchBar = document.querySelector("#loginPage .auth-switch-bar");
  if (authSwitchBar) {
    authSwitchBar.hidden = cleanRole === "head_admin";
  }
  resetLoginForm();
  updateLoginUsernameLabel(currentRole);
}
window.setLoginRole = setLoginRole;

document.querySelectorAll("#loginPage .role-tab").forEach(btn => {
  btn.addEventListener("click", () => {
    setLoginRole(btn.dataset.role);
  });
});
updateLoginUsernameLabel(currentRole);

const togglePasswordBtn = $("togglePassword");
if (togglePasswordBtn) {
  togglePasswordBtn.addEventListener("click", () => {
    const p = $("password");
    if (!p) return;
    const visible = p.type === "password";
    p.type = visible ? "text" : "password";
    togglePasswordBtn.classList.toggle("is-visible", visible);
    togglePasswordBtn.innerHTML = visible ? eyeClosedSVG : eyeOpenSVG;
    togglePasswordBtn.setAttribute("aria-label", visible ? "Hide password" : "Show password");
    togglePasswordBtn.setAttribute("title", visible ? "Hide password" : "Show password");
    togglePasswordBtn.setAttribute("aria-pressed", visible ? "true" : "false");
  });
}

document.addEventListener("click", e => {
  const toggleBtn = e.target.closest("#toggleSignupPassword");
  if (toggleBtn) {
    const p = $("signupPassword");
    if (!p) return;
    const visible = p.type === "password";
    p.type = visible ? "text" : "password";
    toggleBtn.classList.toggle("is-visible", visible);
    toggleBtn.innerHTML = visible ? eyeClosedSVG : eyeOpenSVG;
    toggleBtn.setAttribute("aria-label", visible ? "Hide password" : "Show password");
    toggleBtn.setAttribute("title", visible ? "Hide password" : "Show password");
    toggleBtn.setAttribute("aria-pressed", visible ? "true" : "false");
  }
});


function getAllSubjectsGroupedByYear() {
  const subjectsSource = (ACADEMIC && ACADEMIC.subjects && ACADEMIC.subjects.length) ? ACADEMIC.subjects : SUBJECTS;
  const groups = [
    { label: "1st Year (1st & 2nd Semesters)", semesters: ["1st Semester", "2nd Semester"] },
    { label: "2nd Year (3rd & 4th Semesters)", semesters: ["3rd Semester", "4th Semester"] },
    { label: "3rd Year (5th & 6th Semesters)", semesters: ["5th Semester", "6th Semester"] }
  ];

  return groups.map(g => ({
    label: g.label,
    subjects: subjectsSource.filter(s => {
      const sem = s.semester || getSemesterForSubject(s.id);
      return g.semesters.includes(sem);
    })
  }));
}

function getGroupedSubjectOptionsHTML(selectedIds = [], query = "") {
  const q = (query || "").toLowerCase().trim();
  const groups = getAllSubjectsGroupedByYear();
  let html = `<option value="">-- Choose Subject / Lab to Add --</option>`;

  groups.forEach(g => {
    const filtered = g.subjects.filter(s => {
      if (selectedIds.includes(s.id)) return false;
      if (!q) return true;
      return (s.name && s.name.toLowerCase().includes(q)) ||
             (s.short && s.short.toLowerCase().includes(q)) ||
             (s.id && s.id.toLowerCase().includes(q));
    });

    if (filtered.length) {
      html += `<optgroup label="${escapeAttr(g.label)}">`;
      filtered.forEach(s => {
        const sem = s.semester || getSemesterForSubject(s.id);
        const yr = getCourseYearForSemester(sem);
        html += `<option value="${escapeAttr(s.id)}">${escapeHtml(s.name)} — ${escapeHtml(sem)} (${escapeHtml(yr)})</option>`;
      });
      html += `</optgroup>`;
    }
  });

  return html;
}

function renderDirectSubjectSearchResults({ containerId, query, selectedIds, onAddFnName, subjectsOverride = null, showAllWhenEmpty = false, excludeSelected = false }) {
  const container = $(containerId);
  if (!container) return;

  const q = (query || "").trim().toLowerCase();
  if (!q && !showAllWhenEmpty) {
    container.innerHTML = "";
    return;
  }

  const rawSource = Array.isArray(subjectsOverride)
    ? subjectsOverride
    : ((ACADEMIC && ACADEMIC.subjects && ACADEMIC.subjects.length) ? ACADEMIC.subjects : SUBJECTS);

  // Deduplicate by lowercased id so duplicate subject entries can never render
  const seenIds = new Set();
  const subjectsSource = [];
  rawSource.forEach(s => {
    if (!s || !s.id) return;
    const key = String(s.id).trim().toLowerCase();
    if (!key || seenIds.has(key)) return;
    seenIds.add(key);
    subjectsSource.push(s);
  });

  const semOrder = sem => {
    const m = String(sem || "").match(/(\d+)/);
    return m ? Number(m[1]) : 99;
  };

  const matches = subjectsSource
    .filter(s => {
      if (!q) return true;
      const name = (s.name || "").toLowerCase();
      const short = (s.short || "").toLowerCase();
      const id = (s.id || "").toLowerCase();
      const sem = (s.semester || getSemesterForSubject(s.id) || "").toLowerCase();
      const yr = (s.courseYear || getCourseYearForSemester(s.semester || getSemesterForSubject(s.id)) || "").toLowerCase();
      return name.includes(q) || short.includes(q) || id.includes(q) || sem.includes(q) || yr.includes(q);
    })
    .sort((a, b) => {
      const sd = semOrder(a.semester || getSemesterForSubject(a.id)) - semOrder(b.semester || getSemesterForSubject(b.id));
      if (sd !== 0) return sd;
      return String(a.name || a.id).localeCompare(String(b.name || b.id));
    });

  if (!matches.length) {
    const emptyMsg = q
      ? `No subjects match "<strong>${escapeHtml(String(query || "").trim())}</strong>". Try a subject name, code, or semester.`
      : "No institutional subjects are currently configured. Please contact the administrator.";
    container.innerHTML = `
      <div class="subject-search-empty" style="padding: 10px 12px; border-radius: 8px; background: #f8fafc; border: 1px dashed #cbd5e1; text-align: center; color: #64748b; font-size: 12px;">
        ${emptyMsg}
      </div>`;
    return;
  }

  const selectedLower = new Set((selectedIds || []).map(x => String(x || "").toLowerCase()));
  const visibleMatches = excludeSelected
    ? matches.filter(s => !selectedLower.has(String(s.id || "").toLowerCase()))
    : matches;

  if (excludeSelected && !visibleMatches.length) {
    container.innerHTML = `
      <div class="subject-search-empty" style="padding: 10px 12px; border-radius: 8px; background: #f8fafc; border: 1px dashed #cbd5e1; text-align: center; color: #64748b; font-size: 12px;">
        All subjects matching "<strong>${escapeHtml(String(query || "").trim())}</strong>" are already selected.
      </div>`;
    return;
  }

  container.innerHTML = visibleMatches.map(s => {
    const sem = s.semester || getSemesterForSubject(s.id);
    const yr = s.courseYear || getCourseYearForSemester(sem);
    const isAdded = selectedLower.has(String(s.id || "").toLowerCase());

    return `
      <div class="direct-subject-card ${isAdded ? 'is-added' : ''}">
        <div style="min-width: 0;">
          <div style="font-size: 13px; font-weight: 700; color: #1e293b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${escapeHtml(s.name)}">
            ${escapeHtml(s.name)}
          </div>
          <div style="font-size: 11px; color: #64748b; display: flex; gap: 6px; align-items: center; margin-top: 2px;">
            <span style="background: #f1f5f9; color: #475569; padding: 1px 6px; border-radius: 4px; font-weight: 700; font-size: 10.5px;">${escapeHtml(s.short || s.id)}</span>
            <span>•</span>
            <span>${escapeHtml(sem)}</span>
            <span>•</span>
            <span style="color: #6366f1; font-weight: 600;">${escapeHtml(yr)}</span>
          </div>
        </div>
        <div style="flex-shrink: 0;">
          ${isAdded ? `
            <button type="button" disabled style="padding: 5px 12px; font-size: 11.5px; font-weight: 700; border-radius: 6px; background: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; cursor: default; white-space: nowrap;">
              ✓ Added
            </button>
          ` : `
            <button type="button" data-action="add-faculty-subject-direct" data-fn="${escapeHtml(onAddFnName)}" data-subject-id="${encodeURIComponent(s.id)}" class="primary-btn" style="padding: 5px 14px; font-size: 12px; font-weight: 700; border-radius: 6px; white-space: nowrap; margin: 0; cursor: pointer;">
              + Add
            </button>
          `}
        </div>
      </div>
    `;
  }).join("");
}

let signupFacultySelectedSubjects = [];
let signupFacultySubjectDivisions = {};
let currentFacultySubjectSearchQuery = "";

function renderSignupDirectSubjectsList(query = currentFacultySubjectSearchQuery) {
  currentFacultySubjectSearchQuery = query;
  renderDirectSubjectSearchResults({
    containerId: "signupDirectSubjectsList",
    query,
    selectedIds: signupFacultySelectedSubjects,
    onAddFnName: "addSignupFacultySubject"
  });
}

function renderSignupFacultySubjectChips() {
  const container = $("signupSelectedSubjectsWrap");
  if (!container) return;
  if (!signupFacultySelectedSubjects.length) {
    container.innerHTML = "";
    container.style.display = "none";
    if ($("signupSubject")) $("signupSubject").value = "";
    return;
  }
  container.style.display = "flex";
  if ($("signupSubject")) $("signupSubject").value = signupFacultySelectedSubjects[0];
  container.innerHTML = signupFacultySelectedSubjects.map((id, idx) => {
    const s = subjectById(id) || { name: id, short: id };
    const sem = s.semester || getSemesterForSubject(id);
    const yr = getCourseYearForSemester(sem);
    const currentDiv = signupFacultySubjectDivisions[id] || "Both Divisions";
    return `
      <div class="assigned-subject-config-item" style="display:flex; align-items:center; justify-content:space-between; gap:8px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; padding:6px 10px; margin:3px 0; width:100%;">
        <div style="min-width:0; flex:1; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <span style="font-weight:700; color:#1e40af; font-size:12.5px;">${escapeHtml(s.short || s.name)}</span>
          <small style="color:#3b82f6; font-size:11px; font-weight:600;">(${escapeHtml(sem)})</small>
          ${idx === 0 ? `<span style="font-size:9.5px; background:#dbeafe; color:#1d4ed8; padding:1px 5px; border-radius:4px; font-weight:700;">Primary</span>` : ''}
        </div>
        <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
          <select data-onchange="update-signup-faculty-division" data-subject-id="${escapeHtml(id)}" title="Assigned division for this subject" style="padding:3px 6px; font-size:11px; font-weight:700; border-radius:6px; border:1px solid #93c5fd; background:#ffffff; color:#1e293b; cursor:pointer;">
            ${renderFacultyDivisionSelectOptions(currentDiv, yr)}
          </select>
          <button type="button" data-action="remove-signup-faculty-subject" data-subject-id="${escapeHtml(id)}" style="border:none; background:transparent; color:#ef4444; font-size:14px; cursor:pointer; padding:0 3px; line-height:1; font-weight:bold;" title="Remove">✕</button>
        </div>
      </div>
    `;
  }).join("");
}

function updateSignupFacultySubjectDivision(id, val) {
  if (id) {
    signupFacultySubjectDivisions[id] = val || "Both Divisions";
    renderSignupFacultySubjectChips();
  }
}

function addSignupFacultySubject(subId) {
  const id = subId || "";
  if (!id) return;
  if (!signupFacultySelectedSubjects.includes(id)) {
    signupFacultySelectedSubjects.push(id);
  }
  if (!signupFacultySubjectDivisions[id]) {
    signupFacultySubjectDivisions[id] = "Both Divisions";
  }
  renderSignupFacultySubjectChips();
  renderSignupDirectSubjectsList();
  if ($("signupMessage")) $("signupMessage").textContent = "";
}

function removeSignupFacultySubject(id) {
  signupFacultySelectedSubjects = signupFacultySelectedSubjects.filter(item => item !== id);
  delete signupFacultySubjectDivisions[id];
  renderSignupFacultySubjectChips();
  renderSignupDirectSubjectsList();
}

function populateSignupSubjectSelect(query = "") {
  renderSignupDirectSubjectsList(query);
}

function populateFacultySubjectOptions(query = "") {
  renderSignupDirectSubjectsList(query);
}

const signupModal = document.createElement("div");
signupModal.id = "signupModal";
signupModal.className = "modal-backdrop hidden";
signupModal.innerHTML = `
  <div class="signup-modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
    <button type="button" id="closeSignup" class="close-modal" aria-label="Close Signup Modal">×</button>
    <div class="modal-icon" id="modalIcon">${renderIcon("graduation-cap", 25)}</div>
    <div class="modal-title">
      <span id="modalRoleLabel">STUDENT ACCOUNT</span>
      <h2 id="modalTitle">Student Signup</h2>
      <p>Create your own username and password to login.</p>
    </div>
    <form id="signupForm" autocomplete="off">
      <input type="hidden" id="signupRole">
      <input type="hidden" id="signupCurrentUsername">
      <label for="signupName">Full Name</label>
      <div class="input-wrap"><span class="input-icon">${renderIcon("user", 17)}</span><input id="signupName" required placeholder="Enter full name"></div>
      <label for="signupUsername" id="signupUsernameLabel">Username</label>
      <div class="input-wrap"><span class="input-icon">${renderIcon("badge-check", 17)}</span><input id="signupUsername" required placeholder="Choose a username"></div>
      <label for="signupPassword">Password</label>
      <div class="password-wrap">
        <span class="input-icon">${renderIcon("lock", 17)}</span>
        <input id="signupPassword" type="password" required minlength="6" maxlength="128" placeholder="6–128 characters" autocomplete="new-password">
        <button type="button" id="toggleSignupPassword" class="eye-btn" aria-label="Show password" title="Show password" aria-pressed="false">
          <svg class="eye-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2.2 12 C5.7 6 8.5 6 12 6 C15.5 6 18.3 6 21.8 12 C18.3 18 15.5 18 12 18 C8.5 18 5.7 18 2.2 12 Z"></path>
            <circle cx="12" cy="12" r="2.7"></circle>
          </svg>
        </button>
      </div>
      <label for="signupEmail">Email Address</label>
      <div class="input-wrap"><span class="input-icon">${renderIcon("mail", 17)}</span><input id="signupEmail" type="email" required placeholder="Enter your email address" autocomplete="email"></div>
      
      <div id="studentDetailsFields">
        <div id="modalSignupAcademicYearBanner" style="font-size:12px; padding:8px 10px; border-radius:8px; border:1px solid #cbd5e1; background:#f8fafc; color:#334155; margin-bottom:10px;"></div>
        <label for="signupCourse">Course</label>
        <div class="input-wrap"><span class="input-icon">${renderIcon("graduation-cap", 18)}</span><input id="signupCourse" readonly value="Bachelor of Computer Applications (BCA)" style="color: #0A2540; font-weight: 700;"></div>
        <label for="signupCourseYear">Course Year</label>
        <div class="input-wrap">
          <select id="signupCourseYear" required>
            <option value="">-- Select Course Year --</option>
            <option value="1st Year">1st Year</option>
            <option value="2nd Year">2nd Year</option>
            <option value="3rd Year">3rd Year</option>
          </select>
        </div>
        <label for="signupSemester">Semester</label>
        <div class="input-wrap">
          <select id="signupSemester" required>
            <option value="">Select Semester</option>
            <option value="1st Semester">1st Semester</option>
            <option value="2nd Semester">2nd Semester</option>
          </select>
        </div>
        <label for="signupDivision">Division</label>
        <div class="input-wrap">
          <select id="signupDivision" required>
            <option value="">-- Select Division --</option>
            ${renderDivisionSelectOptions()}
          </select>
        </div>
        <label for="signupLanguage">Language Subject Choice</label>
        <div class="input-wrap">
          <select id="signupLanguage" required>
            <option value="">-- Select Language Subject --</option>
            <option value="Kannada">Kannada</option>
            <option value="Hindi">Hindi</option>
          </select>
        </div>
        <div id="signupMathWrap">
          <label for="signupMathChoice">Mathematics / Accountancy Choice (1st Semester)</label>
          <div class="input-wrap">
            <select id="signupMathChoice">
              <option value="">-- Select Subject Choice --</option>
              <option value="Mathematics">Mathematics</option>
              <option value="Accountancy">Accountancy</option>
            </select>
          </div>
        </div>
      </div>

      <div id="facultyDeptField" class="hidden">
        <label for="signupDepartment">Faculty Department</label>
        <div class="input-wrap"><span class="input-icon">${renderIcon("landmark", 18)}</span><input id="signupDepartment" value="Department of Computer Science & Applications" placeholder="Enter department"></div>
      </div>

      <div id="facultySubjectField" class="hidden">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
          <label style="margin: 0; font-weight: 700; color: #334155;">Assigned Subjects / Classes <span style="color:#e11d48;">*</span></label>
        </div>
        <div id="signupSelectedSubjectsWrap" style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:10px; padding:6px 10px; margin-bottom:8px; display:none; flex-wrap:wrap; align-items:center; gap:4px;">
        </div>
        <div class="subject-search-wrap" style="margin-bottom:6px;">
          <input type="text" id="facultySubjectSearch" placeholder="Filter subjects by name or code..." class="search-input" aria-label="Filter subjects by name or code">
          <button type="button" id="btnSearchFacultySubject" class="search-btn"><span>Filter</span></button>
        </div>
        <div id="signupDirectSubjectsList" class="direct-subjects-list"></div>
        <input type="hidden" id="signupSubject" name="signupSubject">
      </div>

      <button class="primary-btn" type="submit"><span class="submit-label">Create Account</span><span class="arrow">→</span></button>
      <p id="signupMessage" class="message"></p>
      </form>
  </div>`;
document.body.appendChild(signupModal);

function updateSignupSemesterOptions(courseYear, selectedSem) {
  const semSelect = $("signupSemester");
  if (!semSelect) return;
  if (!courseYear) {
    semSelect.innerHTML = `<option value="">Select Semester</option>`;
    semSelect.value = "";
    if ($("signupMathWrap")) $("signupMathWrap").style.display = "none";
    return;
  }
  const validSemesters = getSemestersForCourseYear(courseYear);
  let html = `<option value="">Select Semester</option>`;
  validSemesters.forEach(sem => {
    html += `<option value="${escapeHtml(sem)}" ${selectedSem === sem ? "selected" : ""}>${escapeHtml(sem)}</option>`;
  });
  semSelect.innerHTML = html;
  if (selectedSem && validSemesters.includes(selectedSem)) {
    semSelect.value = selectedSem;
  } else {
    semSelect.value = "";
  }
  const is1stSem = semSelect.value === "1st Semester";
  if ($("signupMathWrap")) {
    $("signupMathWrap").style.display = is1stSem ? "block" : "none";
  }
}

if ($("signupCourseYear")) {
  $("signupCourseYear").addEventListener("change", () => {
    const yr = $("signupCourseYear").value;
    updateSignupSemesterOptions(yr);
    populateSignupDivisionSelect("", yr);
    refreshSignupAcademicYearInfo($("modalSignupAcademicYearBanner"), yr);
  });
}
if ($("signupSemester")) {
  $("signupSemester").addEventListener("change", () => {
    const is1stSem = $("signupSemester").value === "1st Semester";
    if ($("signupMathWrap")) {
      $("signupMathWrap").style.display = is1stSem ? "block" : "none";
    }
  });
}

const editProfileModal = document.createElement("div");
editProfileModal.id = "editProfileModal";
editProfileModal.className = "modal-backdrop hidden";
editProfileModal.innerHTML = `
  <div class="signup-modal edit-profile-modal-card" role="dialog" aria-modal="true" aria-labelledby="editProfileTitle">
    <button type="button" id="closeEditProfile" class="close-modal" aria-label="Close Academic Setup Modal">×</button>
    <div class="modal-icon">${renderIcon("settings", 25)}</div>
    <div class="modal-title">
      <span>ACADEMIC SETUP</span>
      <h2 id="editProfileTitle">Edit Academic Setup</h2>
      <p>Configure your division, year, semester, and language choices below.</p>
    </div>
    <form id="editProfileForm">
      <label for="editProfileDivision">1. Division</label>
      <div class="input-wrap">
        <select id="editProfileDivision" required>
          <option value="">Select Division</option>
          ${renderDivisionSelectOptions()}
        </select>
      </div>

      <label for="editProfileCourseYear">2. Course Year</label>
      <div class="input-wrap">
        <select id="editProfileCourseYear" required>
          <option value="">Select Course Year</option>
          <option value="1st Year">1st Year</option>
          <option value="2nd Year">2nd Year</option>
          <option value="3rd Year">3rd Year</option>
        </select>
      </div>

      <label for="editProfileSemester">3. Semester</label>
      <div class="input-wrap">
        <select id="editProfileSemester" required>
          <option value="">Select Semester</option>
          <option value="1st Semester">1st Semester</option>
          <option value="2nd Semester">2nd Semester</option>
          <option value="3rd Semester">3rd Semester</option>
          <option value="4th Semester">4th Semester</option>
          <option value="5th Semester">5th Semester</option>
          <option value="6th Semester">6th Semester</option>
        </select>
      </div>

      <label for="editProfileCourse">4. Course / Degree Program</label>
      <div class="input-wrap"><span class="input-icon">${renderIcon("graduation-cap", 18)}</span><input id="editProfileCourse" disabled readonly placeholder="Bachelor of Computer Applications (BCA)"></div>

      <label for="editProfileLanguage">5. Language Subject Choice</label>
      <div class="input-wrap">
        <select id="editProfileLanguage" required>
          <option value="">Select Language Subject</option>
          <option value="Kannada">Kannada</option>
          <option value="Hindi">Hindi</option>
        </select>
      </div>

      <div id="editProfileMathWrap">
        <label for="editProfileMathChoice">6. Mathematics / Accountancy Choice (1st Semester Only)</label>
        <div class="input-wrap">
          <select id="editProfileMathChoice">
            <option value="Mathematics">Mathematics</option>
            <option value="Accountancy">Accountancy</option>
          </select>
        </div>
      </div>

      <button class="primary-btn" type="submit"><span>Save Academic Setup</span><span class="arrow">→</span></button>
      <p id="editProfileMessage" class="message"></p>
    </form>
  </div>`;
document.body.appendChild(editProfileModal);

// User-Friendly Profile Picture Cropper Modal
const cropImageModal = document.createElement("div");
cropImageModal.id = "cropImageModal";
cropImageModal.className = "modal-backdrop hidden";
cropImageModal.innerHTML = `
  <div class="signup-modal crop-modal-card" role="dialog" aria-modal="true" aria-labelledby="cropModalTitle">
    <button type="button" id="closeCropModal" class="close-modal" aria-label="Close Photo Crop Modal">×</button>
    <div class="modal-icon">${renderIcon("scissors", 25)}</div>
    <div class="modal-title">
      <span>PROFILE PICTURE</span>
      <h2 id="cropModalTitle">Crop & Adjust Photo</h2>
      <p>Drag to reposition your photo and use the zoom controls for the perfect fit.</p>
    </div>

    <div class="crop-canvas-container" id="cropCanvasContainer">
      <canvas id="cropCanvas" width="320" height="320"></canvas>
      <div class="crop-hud-hint">${renderIcon("grip-vertical", 18)} Drag to reposition • ${renderIcon("search", 16)} Scroll to zoom</div>
    </div>

    <div class="crop-controls-wrap">
      <div class="crop-zoom-bar">
        <button type="button" id="cropZoomOutBtn" class="crop-zoom-step-btn" title="Zoom Out" aria-label="Zoom Out">${renderIcon("minus", 18)}</button>
        <input type="range" id="cropZoomRange" class="crop-zoom-slider" min="0.5" max="3" step="0.02" value="1" aria-label="Zoom photo">
        <button type="button" id="cropZoomInBtn" class="crop-zoom-step-btn" title="Zoom In" aria-label="Zoom In">${renderIcon("plus", 18)}</button>
        <span id="cropZoomVal" class="crop-zoom-val">100%</span>
      </div>
      <div class="crop-btn-row">
        <button type="button" id="cropRotateBtn" class="crop-action-btn">${renderIcon("rotate-cw", 18)} Rotate 90°</button>
        <button type="button" id="cropResetBtn" class="crop-action-btn">↺ Reset View</button>
      </div>
    </div>

    <div style="display:flex; gap:12px; justify-content:flex-end;">
      <button type="button" id="cancelCropBtn" class="secondary-btn" style="padding:10px 18px; font-size:13px;">Cancel</button>
      <button type="button" id="applyCropBtn" class="primary-btn" style="padding:10px 22px; font-size:13px;">
        <span>${renderIcon("sparkles", 18)} Apply & Save Photo</span>
      </button>
    </div>
  </div>`;
document.body.appendChild(cropImageModal);

let cropImg = null;
let cropScale = 1;
let cropOffsetX = 0;
let cropOffsetY = 0;
let cropRotation = 0;
let isDraggingCrop = false;
let dragStartX = 0;
let dragStartY = 0;

function drawCropCanvas() {
  const canvas = $("cropCanvas");
  if (!canvas || !cropImg || !cropImg.width) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  const cx = w / 2;
  const cy = h / 2;
  const radius = 120;

  ctx.clearRect(0, 0, w, h);

  // 1. Render Transformed Image
  ctx.save();
  ctx.translate(cx + cropOffsetX, cy + cropOffsetY);
  ctx.rotate((cropRotation * Math.PI) / 180);

  const minDim = Math.min(cropImg.width, cropImg.height);
  const baseScale = (radius * 2) / minDim;
  const currentScale = baseScale * cropScale;

  const drawW = cropImg.width * currentScale;
  const drawH = cropImg.height * currentScale;

  ctx.drawImage(cropImg, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  // 2. Render Semi-transparent LinkedIn Dark Mask
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.arc(cx, cy, radius, 0, Math.PI * 2, true);
  ctx.fillStyle = "rgba(15, 23, 42, 0.65)";
  ctx.fill();
  ctx.restore();

  // 3. Render Circular Cutout Guide Ring
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#ffffff";
  ctx.shadowColor = "rgba(99, 102, 241, 0.8)";
  ctx.shadowBlur = 10;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, radius + 1, 0, Math.PI * 2);
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(99, 102, 241, 0.8)";
  ctx.stroke();
  ctx.restore();
}

function getCroppedResultDataUrl() {
  if (!cropImg || !cropImg.width) return "";

  const outCanvas = document.createElement("canvas");
  outCanvas.width = 250;
  outCanvas.height = 250;
  const outCtx = outCanvas.getContext("2d");

  const radius = 120;
  const outCx = 125;
  const outCy = 125;
  const scaleRatio = 250 / (radius * 2);

  const minDim = Math.min(cropImg.width, cropImg.height);
  const baseScale = (radius * 2) / minDim;
  const currentScale = baseScale * cropScale * scaleRatio;

  const drawW = cropImg.width * currentScale;
  const drawH = cropImg.height * currentScale;

  outCtx.beginPath();
  outCtx.arc(outCx, outCy, 125, 0, Math.PI * 2);
  outCtx.clip();

  outCtx.save();
  outCtx.translate(outCx + cropOffsetX * scaleRatio, outCy + cropOffsetY * scaleRatio);
  outCtx.rotate((cropRotation * Math.PI) / 180);
  outCtx.drawImage(cropImg, -drawW / 2, -drawH / 2, drawW, drawH);
  outCtx.restore();

  return outCanvas.toDataURL("image/jpeg", 0.90);
}

function openCropModal(imageSource) {
  const setupImage = (loadedImg) => {
    cropImg = loadedImg;
    cropScale = 1;
    cropOffsetX = 0;
    cropOffsetY = 0;
    cropRotation = 0;
    if ($("cropZoomRange")) $("cropZoomRange").value = 1;
    cropImageModal.classList.remove("hidden");
    setTimeout(drawCropCanvas, 50);
  };

  if (typeof imageSource === "string") {
    const tempImg = new Image();
    tempImg.crossOrigin = "Anonymous";
    tempImg.onload = () => setupImage(tempImg);
    tempImg.src = imageSource;
  } else if (imageSource instanceof HTMLImageElement) {
    setupImage(imageSource);
  }
}

function closeCropModal() {
  cropImageModal.classList.add("hidden");
}

function bindCropModalEvents() {
  const closeBtn = $("closeCropModal");
  const cancelBtn = $("cancelCropBtn");
  const applyBtn = $("applyCropBtn");
  const zoomRange = $("cropZoomRange");
  const zoomOutBtn = $("cropZoomOutBtn");
  const zoomInBtn = $("cropZoomInBtn");
  const zoomVal = $("cropZoomVal");
  const rotateBtn = $("cropRotateBtn");
  const resetBtn = $("cropResetBtn");
  const container = $("cropCanvasContainer");

  const updateZoomDisplay = () => {
    if (zoomVal) zoomVal.textContent = `${Math.round(cropScale * 100)}%`;
    if (zoomRange) zoomRange.value = cropScale;
  };

  if (closeBtn) closeBtn.addEventListener("click", closeCropModal);
  if (cancelBtn) cancelBtn.addEventListener("click", closeCropModal);
  cropImageModal.addEventListener("click", e => { if (e.target === cropImageModal) closeCropModal(); });

  if (zoomRange) {
    zoomRange.addEventListener("input", e => {
      cropScale = parseFloat(e.target.value) || 1;
      updateZoomDisplay();
      drawCropCanvas();
    });
  }

  if (zoomOutBtn) {
    zoomOutBtn.addEventListener("click", () => {
      cropScale = Math.max(0.5, parseFloat((cropScale - 0.1).toFixed(2)));
      updateZoomDisplay();
      drawCropCanvas();
    });
  }

  if (zoomInBtn) {
    zoomInBtn.addEventListener("click", () => {
      cropScale = Math.min(3.0, parseFloat((cropScale + 0.1).toFixed(2)));
      updateZoomDisplay();
      drawCropCanvas();
    });
  }

  if (rotateBtn) {
    rotateBtn.addEventListener("click", () => {
      cropRotation = (cropRotation + 90) % 360;
      drawCropCanvas();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      cropScale = 1;
      cropOffsetX = 0;
      cropOffsetY = 0;
      cropRotation = 0;
      updateZoomDisplay();
      drawCropCanvas();
    });
  }

  if (container) {
    const handleStart = (clientX, clientY) => {
      isDraggingCrop = true;
      dragStartX = clientX - cropOffsetX;
      dragStartY = clientY - cropOffsetY;
    };

    const handleMove = (clientX, clientY) => {
      if (!isDraggingCrop) return;
      cropOffsetX = clientX - dragStartX;
      cropOffsetY = clientY - dragStartY;
      drawCropCanvas();
    };

    const handleEnd = () => {
      isDraggingCrop = false;
    };

    container.addEventListener("mousedown", e => handleStart(e.clientX, e.clientY));
    window.addEventListener("mousemove", e => { if (isDraggingCrop) handleMove(e.clientX, e.clientY); });
    window.addEventListener("mouseup", () => handleEnd());

    container.addEventListener("touchstart", e => {
      if (e.touches.length === 1) {
        handleStart(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });

    window.addEventListener("touchmove", e => {
      if (isDraggingCrop && e.touches.length === 1) {
        handleMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });

    window.addEventListener("touchend", () => handleEnd());

    container.addEventListener("wheel", e => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.08 : -0.08;
      cropScale = Math.min(Math.max(0.5, parseFloat((cropScale + delta).toFixed(2))), 3);
      updateZoomDisplay();
      drawCropCanvas();
    }, { passive: false });
  }

  if (applyBtn) {
    applyBtn.addEventListener("click", () => {
      const croppedDataUrl = getCroppedResultDataUrl();
      if (croppedDataUrl) {
        setPendingProfilePic(croppedDataUrl);
      }
      closeCropModal();
    });
  }
}

bindCropModalEvents();

const facultyEditProfileModal = document.createElement("div");
facultyEditProfileModal.id = "facultyEditProfileModal";
facultyEditProfileModal.className = "modal-backdrop hidden";
facultyEditProfileModal.innerHTML = `
  <div class="signup-modal edit-profile-modal-card" role="dialog" aria-modal="true" aria-labelledby="facultyEditProfileTitle">
    <button type="button" id="closeFacultyEditProfile" class="close-modal" aria-label="Close Faculty Profile Modal">×</button>
    <div class="modal-icon">${renderIcon("graduation-cap", 25)}</div>
    <div class="modal-title">
      <span>FACULTY PROFILE</span>
      <h2 id="facultyEditProfileTitle">Edit Profile Details</h2>
      <p>Update your personal details below. Division and subject allocations are managed by the Administrator.</p>
    </div>
    <form id="facultyEditProfileForm">
      <label for="facultyEditName">1. Full Name</label>
      <div class="input-wrap"><span class="input-icon">${renderIcon("user", 17)}</span><input id="facultyEditName" type="text" required placeholder="Full Name"></div>

      <label for="facultyEditUsername">2. Username</label>
      <div class="input-wrap"><span class="input-icon">${renderIcon("badge-check", 17)}</span><input id="facultyEditUsername" disabled readonly placeholder="Username"></div>

      <label for="facultyEditEmail">3. Email Address</label>
      <div class="input-wrap"><span class="input-icon">${renderIcon("mail", 17)}</span><input id="facultyEditEmail" type="email" required placeholder="Email address"></div>

      <label for="facultyEditDivision">4. Assigned Division <small style="color:#64748b; font-weight:600;">(Admin Managed)</small></label>
      <div class="input-wrap">
        <span class="input-icon">${renderIcon("layers", 17)}</span>
        <input id="facultyEditDivision" type="text" disabled readonly aria-readonly="true" style="background:#f8fafc; color:#475569; cursor:not-allowed;">
      </div>

      <div style="margin-top:12px; margin-bottom:14px;">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; flex-wrap: wrap; gap: 4px;">
          <span id="facultyEditClassesLabel" style="margin: 0; font-size: 13px; font-weight: 700; color: #334155;">5. Assigned Classes & Subjects</span>
          <span style="font-size: 11px; color: #64748b; font-weight: 600;">(Read-only • Assigned by Admin)</span>
        </div>
        <div id="facultyEditSelectedSubjectsWrap" role="region" aria-labelledby="facultyEditClassesLabel" style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:10px; padding:8px 10px; min-height:40px; display:flex; flex-wrap:wrap; align-items:center; gap:6px;">
        </div>
      </div>

      <button class="primary-btn" type="submit"><span>Save Faculty Profile</span><span class="arrow">→</span></button>
      <p id="facultyEditMessage" class="message"></p>
    </form>
  </div>`;
document.body.appendChild(facultyEditProfileModal);
// API_BASE_URL hoisted to top of file


function closeSignupModal() {
  signupModal.classList.add("hidden");
  signupModal.querySelectorAll(".signup-modal").forEach(m => m.classList.remove("hidden"));
  if ($("signupForm")) $("signupForm").reset();
  if ($("signupName")) $("signupName").value = "";
  if ($("signupUsername")) $("signupUsername").value = "";
  if ($("signupPassword")) {
    $("signupPassword").value = "";
    $("signupPassword").type = "password";
  }
  const signupToggleBtn = $("toggleSignupPassword");
  if (signupToggleBtn) {
    signupToggleBtn.classList.remove("is-visible");
    signupToggleBtn.innerHTML = eyeOpenSVG;
  }
  if ($("signupEmail")) $("signupEmail").value = "";
  if ($("signupRole")) $("signupRole").value = "";
  if ($("signupCurrentUsername")) $("signupCurrentUsername").value = "";
  if ($("signupMessage")) {
    $("signupMessage").textContent = "";
    $("signupMessage").className = "message";
  }
  if ($("signupCourseYear")) $("signupCourseYear").value = "";
  if ($("signupSemester")) {
    $("signupSemester").innerHTML = `<option value="">Select Semester</option>`;
    $("signupSemester").value = "";
  }
  if ($("signupDivision")) $("signupDivision").value = "";
  if ($("signupLanguage")) $("signupLanguage").value = "";
  if ($("signupMathChoice")) $("signupMathChoice").value = "";
  if ($("signupMathWrap")) $("signupMathWrap").style.display = "none";
  if ($("signupDepartment")) $("signupDepartment").value = "Department of Computer Science & Applications";
  if ($("facultySubjectSearch")) $("facultySubjectSearch").value = "";
  currentFacultySubjectSearchQuery = "";
  renderSignupDirectSubjectsList("");
  signupFacultySelectedSubjects = [];
  signupFacultySubjectDivisions = {};
  if ($("signupSelectedSubjectsWrap")) {
    $("signupSelectedSubjectsWrap").innerHTML = "";
    $("signupSelectedSubjectsWrap").style.display = "none";
  }
  if ($("signupSubject")) $("signupSubject").value = "";
}

function openSignup(role, user = null) {
  if ($("signupForm")) $("signupForm").reset();
  if ($("facultySubjectSearch")) $("facultySubjectSearch").value = "";
  currentFacultySubjectSearchQuery = "";
  renderSignupDirectSubjectsList("");
  $("signupRole").value = role;
  $("signupCurrentUsername").value = user ? user.username : "";
  $("modalIcon").innerHTML = role === "student" ? renderIcon("graduation-cap", 25) : renderIcon("presentation", 25);
  $("modalRoleLabel").textContent = role === "student" ? "STUDENT ACCOUNT" : "FACULTY ACCOUNT";
  $("modalTitle").textContent = user ? (role === "student" ? "Edit Student" : "Edit Faculty") : (role === "student" ? "Student Signup" : "Faculty Signup");

  const isStudent = role === "student";
  if ($("studentDetailsFields")) $("studentDetailsFields").classList.toggle("hidden", !isStudent);
  if ($("facultyDeptField")) $("facultyDeptField").classList.toggle("hidden", isStudent);
  if ($("facultySubjectField")) $("facultySubjectField").classList.toggle("hidden", isStudent);

  if ($("signupCourseYear")) $("signupCourseYear").required = isStudent;
  if ($("signupSemester")) $("signupSemester").required = isStudent;
  if ($("signupDivision")) $("signupDivision").required = isStudent;
  if ($("signupLanguage")) $("signupLanguage").required = isStudent;

  $("signupMessage").textContent = "";
  $("signupMessage").className = "message";
  const usernameLabel = $("signupUsernameLabel");
  const usernameInput = $("signupUsername");
  if (usernameLabel && usernameInput) {
    usernameLabel.textContent = "Username";
    usernameInput.placeholder = "Choose a username";
  }
  const signupIntro = signupModal.querySelector('.modal-title p');
  if (signupIntro) {
    signupIntro.textContent = "Create your own username and password to login.";
  }
  $("signupName").value = user ? user.name : "";
  $("signupUsername").value = user ? user.username : "";
  $("signupPassword").value = "";
  $("signupPassword").type = "password";
  $("signupPassword").required = !user;
  $("signupPassword").placeholder = user ? "Leave blank to keep current password" : "6–128 characters";
  const signupToggleBtn = $("toggleSignupPassword");
  if (signupToggleBtn) {
    signupToggleBtn.classList.remove("is-visible");
    signupToggleBtn.innerHTML = eyeOpenSVG;
    signupToggleBtn.setAttribute("aria-label", "Show password");
    signupToggleBtn.setAttribute("title", "Show password");
  }
  $("signupEmail").value = user ? (user.email || "") : "";

  if (isStudent) {
    const courseYear = user ? (user.courseYear || "") : "";
    const sem = user ? (user.semester || "") : "";
    if ($("signupCourseYear")) $("signupCourseYear").value = courseYear;
    updateSignupSemesterOptions(courseYear, sem);
    populateSignupDivisionSelect(user ? (user.division || "") : "", courseYear);
    if ($("signupLanguage")) $("signupLanguage").value = user ? (user.languageChoice || "") : "";
    if ($("signupMathChoice")) $("signupMathChoice").value = user ? (user.mathChoice || "") : "";
    if ($("signupCourse")) $("signupCourse").value = user ? (user.course || "Bachelor of Computer Applications (BCA)") : "Bachelor of Computer Applications (BCA)";
    refreshSignupAcademicYearInfo($("modalSignupAcademicYearBanner"), courseYear);
    signupFacultySelectedSubjects = [];
  } else {
    if ($("signupDepartment")) $("signupDepartment").value = user ? (user.department || "Department of Computer Science & Applications") : "Department of Computer Science & Applications";
    signupFacultySelectedSubjects = user ? (Array.isArray(user.subjects) && user.subjects.length ? [...user.subjects] : (user.subject ? [user.subject] : [])) : [];
    signupFacultySubjectDivisions = user ? { ...(user.subjectDivisions || {}) } : {};
    signupFacultySelectedSubjects.forEach(id => {
      if (!signupFacultySubjectDivisions[id]) {
        signupFacultySubjectDivisions[id] = user ? getFacultySubjectDivision(user, id) : "Both Divisions";
      }
    });
    renderSignupFacultySubjectChips();
    currentFacultySubjectSearchQuery = "";
    if ($("facultySubjectSearch")) $("facultySubjectSearch").value = "";
    renderSignupDirectSubjectsList("");
  }

  signupModal.querySelectorAll(".signup-modal").forEach(m => m.classList.remove("hidden"));
  signupModal.classList.remove("hidden");
  const submitLabel = signupModal.querySelector(".submit-label");
  if (submitLabel) {
    submitLabel.textContent = user ? "Save Changes" : "Create Account";
  }
  setTimeout(() => $("signupName").focus(), 50);
}

if ($("studentSignupBtn")) $("studentSignupBtn").addEventListener("click", () => openSignup("student"));
if ($("facultySignupBtn")) $("facultySignupBtn").addEventListener("click", () => openSignup("faculty"));
if ($("closeSignup")) $("closeSignup").addEventListener("click", closeSignupModal);
if (signupModal) signupModal.addEventListener("click", e => { if (e.target === signupModal) closeSignupModal(); });

const facultySearchInput = $("facultySubjectSearch");
const facultySearchBtn = $("btnSearchFacultySubject");
if (facultySearchInput && facultySearchBtn) {
  const runFacultySubjectSearch = () => {
    renderSignupDirectSubjectsList(facultySearchInput.value);
  };
  facultySearchBtn.addEventListener("click", runFacultySubjectSearch);
  facultySearchInput.addEventListener("keyup", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      runFacultySubjectSearch();
    }
  });
}

$("signupForm").addEventListener("submit", async e => {
  e.preventDefault();
  const role = $("signupRole").value;
  const name = $("signupName").value.trim();
  const username = $("signupUsername").value.trim();
  const password = $("signupPassword").value;
  const email = $("signupEmail").value.trim().toLowerCase();
  const department = role === "faculty" ? ($("signupDepartment") ? $("signupDepartment").value.trim() : "Department of Computer Science & Applications") : null;

  const subjects = role === "faculty" ? (signupFacultySelectedSubjects.length ? signupFacultySelectedSubjects : ($("signupSubject").value ? [$("signupSubject").value] : [])) : null;
  const subject = role === "faculty" ? (subjects && subjects.length ? subjects[0] : null) : null;
  const primarySubjectDivision = (role === "faculty" && subject && signupFacultySubjectDivisions[subject]) ? signupFacultySubjectDivisions[subject] : "Both Divisions";
  const facultyDivision = role === "faculty" ? primarySubjectDivision : null;
  const subjectDivisions = role === "faculty" ? signupFacultySubjectDivisions : null;

  const course = role === "student" ? ($("signupCourse") ? $("signupCourse").value.trim() : "Bachelor of Computer Applications (BCA)") : null;
  const courseYear = role === "student" ? ($("signupCourseYear") ? $("signupCourseYear").value : "") : null;
  const semester = role === "student" ? ($("signupSemester") ? $("signupSemester").value : "") : null;
  const division = role === "student" ? ($("signupDivision") ? $("signupDivision").value : "") : facultyDivision;
  const languageChoice = role === "student" ? ($("signupLanguage") ? $("signupLanguage").value : "") : null;
  const mathChoice = role === "student" ? ($("signupMathChoice") ? $("signupMathChoice").value : "") : null;

  const currentUsername = $("signupCurrentUsername").value || null;

  if (role === "faculty" && (!subjects || !subjects.length)) {
    $("signupMessage").textContent = "Please select and add at least one subject/class for the faculty member.";
    $("signupMessage").className = "message error";
    return;
  }

  if (role === "student" && !currentUsername) {
    if (!courseYear || !semester || !division || !languageChoice) {
      $("signupMessage").textContent = "Please select all required academic details (Course Year, Semester, Division, Language Choice).";
      $("signupMessage").className = "message error";
      return;
    }
  }

  if (!currentUsername && !password) {
    $("signupMessage").textContent = "Password is required.";
    $("signupMessage").className = "message error";
    return;
  }

  const error = validateUserInput({ username, password, email, role, subject, courseYear, semester, currentUsername });
  if (error) {
    $("signupMessage").textContent = error;
    $("signupMessage").className = "message error";
    return;
  }

  const submitButton = signupModal.querySelector('button[type="submit"]');
  await withActionLock(submitButton, async () => {
    try {
      if (currentUsername) {
        const existing = USERS[role].find(u => u.username.toLowerCase() === currentUsername.toLowerCase());
        if (!existing) throw new Error("Could not find the user to update.");

        const updated = await updateUserOnServer(role, currentUsername, {
          name, newUsername: username, email, subject, subjects, subjectDivisions, department, password,
          division, semester, courseYear, course, languageChoice, mathChoice
        });

        if (role === "student") {
          if (currentUsername.toLowerCase() !== username.toLowerCase()) {
            renameStudentAcademicData(currentUsername, username);
          }
          ensureStudentRecord(username);
          saveAcademicData();
        }
        USERS[role] = USERS[role].map(u => u.id === existing.id || u.username.toLowerCase() === currentUsername.toLowerCase() ? updated : u);
        saveUsers();
        await hydrateUsersFromServer();
        await hydrateAcademicDataFromServer();
        if (typeof render === "function") render();
        $("signupMessage").textContent = "Account updated successfully.";
        $("signupMessage").className = "message success";
      } else {
        const created = await createUserOnServer({
          name, username, password, email, role, subject, subjects, subjectDivisions, department,
          division, semester, courseYear, course, languageChoice, mathChoice
        });
        USERS[role].push(created);
        if (role === "student") {
          ensureStudentRecord(username);
          saveAcademicData();
        }
        saveUsers();
        await hydrateUsersFromServer();
        await hydrateAcademicDataFromServer();
        if (typeof render === "function") render();
        $("username").value = username;
        $("password").value = "";
        document.querySelectorAll(".role-tab").forEach(b => b.classList.toggle("active", b.dataset.role === role));
        currentRole = role;
        $("signupMessage").textContent = "Account created successfully. You can now log in.";
        $("signupMessage").className = "message success";
      }

      setTimeout(() => {
        closeSignupModal();
      }, 900);
    } catch (error) {
      console.error("Account save error:", error);
      $("signupMessage").textContent = error.message || "Unable to save account.";
      $("signupMessage").className = "message error";
    }
  }, { loadingText: "Saving..." });
});

if ($("loginForm")) $("loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (isLoginSubmitting) return;

  const usernameInput = $("username");
  const passwordInput = $("password");
  const username = usernameInput ? usernameInput.value.trim() : "";
  const password = passwordInput ? passwordInput.value : "";
  const submitButton = $("loginForm").querySelector('button[type="submit"]');

  const loginUserErr = $("loginUsernameError");
  const loginPassErr = $("loginPasswordError");
  let hasClientError = false;

  if (!username) {
    if (loginUserErr) { loginUserErr.textContent = "Username is required."; loginUserErr.classList.add("visible"); }
    if (usernameInput) usernameInput.classList.add("input-error");
    hasClientError = true;
  } else {
    if (loginUserErr) { loginUserErr.textContent = ""; loginUserErr.classList.remove("visible"); }
    if (usernameInput) usernameInput.classList.remove("input-error");
  }

  if (!password) {
    if (loginPassErr) { loginPassErr.textContent = "Password is required."; loginPassErr.classList.add("visible"); }
    if (passwordInput) passwordInput.classList.add("input-error");
    hasClientError = true;
  } else {
    if (loginPassErr) { loginPassErr.textContent = ""; loginPassErr.classList.remove("visible"); }
    if (passwordInput) passwordInput.classList.remove("input-error");
  }

  if (hasClientError) {
    if ($("loginMessage")) {
      $("loginMessage").textContent = "Please enter both username and password.";
      $("loginMessage").className = "message error auth-error-summary";
    }
    if (!username && usernameInput) usernameInput.focus();
    else if (!password && passwordInput) passwordInput.focus();
    return;
  }

  isLoginSubmitting = true;
  if (usernameInput) usernameInput.disabled = true;
  if (passwordInput) passwordInput.disabled = true;

  try {
    await withActionLock(submitButton, async () => {
      try {
        if (currentRole === "head_admin") {
          const user = await loginOnServer("admin", username, password, { portal: "head_admin" });
          if (!user || user.role !== "admin" || user.isHeadAdmin !== true) {
            if (passwordInput) passwordInput.value = "";
            if ($("loginMessage")) {
              $("loginMessage").textContent = "Access denied: This login is restricted to authorized Head Admin accounts.";
              $("loginMessage").className = "message error auth-error-summary";
            }
            return;
          }
          try {
            sessionStorage.removeItem("portalUser");
            sessionStorage.removeItem("portalAuthToken");
            localStorage.removeItem("portalAuthToken");
          } catch (_) {}
          if (passwordInput) passwordInput.value = "";
          window.location.replace("/head-admin");
          return;
        }

        const user = await loginOnServer(currentRole, username, password);
        currentUser = user;
        if (typeof resetAcademicHydrationState === "function") resetAcademicHydrationState();
        const roleList = USERS[currentRole] || [];
        const knownIndex = roleList.findIndex(u => u.username.toLowerCase() === user.username.toLowerCase());
        if (knownIndex >= 0) roleList[knownIndex] = user;
        else roleList.push(user);
        try {
          sessionStorage.removeItem("portalUser");
          sessionStorage.removeItem("portalAuthToken");
          localStorage.removeItem("portalAuthToken");
        } catch (_) {}

        try {
          await hydrateUsersFromServer();
          await hydrateAcademicDataFromServer();
        } catch (hErr) {
          console.warn("Pre-portal hydration warning:", hErr);
        }

        openPortal();
      } catch (error) {
        if (currentRole === "head_admin" && passwordInput && error.status !== 503) {
          passwordInput.value = "";
        }
        if ($("loginMessage")) {
          const errMsg = error.message || "Unable to log in.";
          $("loginMessage").textContent = errMsg;
          $("loginMessage").className = "message error auth-error-summary";
        }
      }
    }, { loadingText: "Logging in..." });
  } finally {
    isLoginSubmitting = false;
    if (usernameInput) usernameInput.disabled = false;
    if (passwordInput) passwordInput.disabled = false;
  }
});

if ($("logoutBtn")) $("logoutBtn").addEventListener("click", logout);

// ====================================================
// AI MARKS & ATTENDANCE ANALYTICS ENGINE & MODAL LOGIC
// ====================================================

let aiBarChartInstance = null;
let aiPieChartInstance = null;
let currentAiAnalysisUsername = null;
let currentAiAnalysisMode = "marks";

function calculateStudentAnalytics(username) {
  const normUser = String(username || "").trim();
  const studentObj = (USERS.student || []).find(s => s.username.toLowerCase() === normUser.toLowerCase()) || currentUser;
  const targetUser = studentObj ? studentObj.username : normUser;
  const record = getStudentRecord(targetUser);

  let enrolledSubjects = getSubjectsForStudent(studentObj);
  if (!enrolledSubjects || !enrolledSubjects.length) {
    const targetSem = (studentObj && studentObj.semester) ? studentObj.semester : "1st Semester";
    const subjectsSource = (ACADEMIC && ACADEMIC.subjects && ACADEMIC.subjects.length) ? ACADEMIC.subjects : SUBJECTS;
    enrolledSubjects = subjectsSource.filter(s => s.semester === targetSem);
    if (!enrolledSubjects.length) enrolledSubjects = subjectsSource.slice(0, 8);
  }

  let totalMarksPct = 0;
  let totalObtainedMarks = 0;
  let totalMaxMarks = 0;
  let totalI1Obtained = 0;
  let totalI1Max = 0;
  let totalI1Pct = 0;
  let validI1Count = 0;
  let validMarksCount = 0;
  let totalAttPct = 0;
  let validAttCount = 0;

  let hasAnyI1 = false;
  let hasAnyI2 = false;

  const subjectData = enrolledSubjects.map(s => {
    const isLab = s.name.toLowerCase().includes("lab") || s.id.toLowerCase().includes("lab");

    // Calculate marks
    const m = record.marks ? record.marks[s.id] : null;
    let markPct = 0;
    let markObtained = 0;
    let markMax = 100;
    let isMarkSet = false;

    let i1Val = null;
    let i1Max = 20;
    let i1Pct = null;

    let i2Val = null;
    let i2Max = 20;
    let i2Pct = null;

    let assignVal = null;

    if (m && typeof m === "object") {
      if (typeof m.internal1 === "number") {
        i1Val = m.internal1;
        i1Max = m.maxInternal1 || 20;
        i1Pct = i1Max > 0 ? Math.min(100, Math.max(0, Math.round((i1Val / i1Max) * 100))) : 0;
        totalI1Obtained += i1Val;
        totalI1Max += i1Max;
        totalI1Pct += i1Pct;
        validI1Count++;
        hasAnyI1 = true;
      }
      if (typeof m.internal2 === "number") {
        i2Val = m.internal2;
        i2Max = m.maxInternal2 || 20;
        i2Pct = i2Max > 0 ? Math.min(100, Math.max(0, Math.round((i2Val / i2Max) * 100))) : 0;
        hasAnyI2 = true;
      }
      if (typeof m.assignment === "number") {
        assignVal = m.assignment;
      }

      markObtained = (i1Val || 0) + (i2Val || 0) + (assignVal || 0);
      markMax = (i1Val !== null ? i1Max : 0) + (i2Val !== null ? i2Max : 0) + (assignVal !== null ? 10 : 0);
      if (markMax === 0) markMax = i1Max + i2Max + 10;
      if (i1Val !== null || i2Val !== null || assignVal !== null) {
        isMarkSet = true;
      }
    } else if (typeof m === "number") {
      markObtained = m;
      markMax = 100;
      isMarkSet = true;
    }

    if (isMarkSet && markMax > 0) {
      markPct = Math.min(100, Math.max(0, Math.round((markObtained / markMax) * 100)));
      totalMarksPct += markPct;
      totalObtainedMarks += markObtained;
      totalMaxMarks += markMax;
      validMarksCount++;
    }

    // Calculate attendance
    const attVal = (record.attendance && typeof record.attendance[s.id] === "number") ? record.attendance[s.id] : 0;
    totalAttPct += attVal;
    validAttCount++;

    return {
      id: s.id,
      name: s.name,
      short: s.short || s.name,
      icon: s.icon || (isLab ? "flask-conical" : "book-open"),
      isLab: isLab,
      markObtained: markObtained,
      markMax: markMax,
      markPct: markPct,
      isMarkSet: isMarkSet,
      i1Val: i1Val,
      i1Max: i1Max,
      i1Pct: i1Pct,
      i2Val: i2Val,
      i2Max: i2Max,
      i2Pct: i2Pct,
      assignVal: assignVal,
      attPct: attVal
    };
  });

  let internalsMode = "none";
  if (hasAnyI2) internalsMode = "both";
  else if (hasAnyI1) internalsMode = "i1_only";

  const avgMarksPct = validMarksCount > 0 ? Math.round(totalMarksPct / validMarksCount) : 0;
  const avgI1Pct = validI1Count > 0 ? Math.round(totalI1Pct / validI1Count) : 0;
  const avgAttPct = validAttCount > 0 ? Math.round(totalAttPct / validAttCount) : 0;

  // Separate Theory vs Labs
  const theorySubjects = subjectData.filter(s => !s.isLab);
  const labSubjects = subjectData.filter(s => s.isLab);

  // Theory Marks Top/Low
  const sortedTheoryByMarks = [...theorySubjects].sort((a, b) => {
    if (internalsMode === "i1_only") return (b.i1Pct || 0) - (a.i1Pct || 0);
    return b.markPct - a.markPct;
  });
  const topTheoryMarks = sortedTheoryByMarks.length ? sortedTheoryByMarks[0] : null;
  const lowTheoryMarks = sortedTheoryByMarks.length ? sortedTheoryByMarks[sortedTheoryByMarks.length - 1] : null;

  // Lab Marks Top/Low
  const sortedLabByMarks = [...labSubjects].sort((a, b) => {
    if (internalsMode === "i1_only") return (b.i1Pct || 0) - (a.i1Pct || 0);
    return b.markPct - a.markPct;
  });
  const topLabMarks = sortedLabByMarks.length ? sortedLabByMarks[0] : null;
  const lowLabMarks = sortedLabByMarks.length ? sortedLabByMarks[sortedLabByMarks.length - 1] : null;

  // Theory Attendance Top/Low
  const sortedTheoryByAtt = [...theorySubjects].sort((a, b) => b.attPct - a.attPct);
  const topTheoryAtt = sortedTheoryByAtt.length ? sortedTheoryByAtt[0] : null;
  const lowTheoryAtt = sortedTheoryByAtt.length ? sortedTheoryByAtt[sortedTheoryByAtt.length - 1] : null;

  // Lab Attendance Top/Low
  const sortedLabByAtt = [...labSubjects].sort((a, b) => b.attPct - a.attPct);
  const topLabAtt = sortedLabByAtt.length ? sortedLabByAtt[0] : null;
  const lowLabAtt = sortedLabByAtt.length ? sortedLabByAtt[sortedLabByAtt.length - 1] : null;

  const lowAttendanceSubjects = subjectData.filter(s => s.attPct < 75);
  const highAttendanceSubjects = subjectData.filter(s => s.attPct >= 85);

  return {
    student: studentObj,
    subjectData: subjectData,
    theorySubjects: theorySubjects,
    labSubjects: labSubjects,
    internalsMode: internalsMode,
    avgMarksPct: avgMarksPct,
    avgI1Pct: avgI1Pct,
    avgAttPct: avgAttPct,
    totalObtainedMarks: totalObtainedMarks,
    totalMaxMarks: totalMaxMarks,
    totalI1Obtained: totalI1Obtained,
    totalI1Max: totalI1Max,
    topTheoryMarks: topTheoryMarks,
    lowTheoryMarks: lowTheoryMarks,
    topLabMarks: topLabMarks,
    lowLabMarks: lowLabMarks,
    topTheoryAtt: topTheoryAtt,
    lowTheoryAtt: lowTheoryAtt,
    topLabAtt: topLabAtt,
    lowLabAtt: lowLabAtt,
    lowAttendanceSubjects: lowAttendanceSubjects,
    highAttendanceSubjects: highAttendanceSubjects
  };
}

function getGradeStatus(marksPct) {
  if (typeof marksPct !== "number" || isNaN(marksPct)) return "Pending";
  if (marksPct >= 85) return "Distinction";
  if (marksPct >= 70) return "First Class";
  if (marksPct >= 50) return "Second Class";
  if (marksPct >= 35) return "Third Class";
  if (marksPct > 0) return "Needs Improvement";
  return "Evaluation Pending";
}

function generateAiInsights(analytics, mode = "marks") {
  const { student, avgMarksPct, avgAttPct, topTheoryMarks, lowTheoryMarks, topLabMarks, lowLabMarks, topTheoryAtt, lowTheoryAtt, topLabAtt, lowLabAtt, lowAttendanceSubjects } = analytics;
  const studentName = escapeHtml(student ? student.name : "Student");

  if (mode === "marks") {
    const isI1Only = analytics.internalsMode === "i1_only";
    const isBoth = analytics.internalsMode === "both";
    const evalTarget = isI1Only ? "(1st Internal Test Evaluation)" : (isBoth ? "(1st & 2nd Internals Evaluation)" : "");
    const totalScoreText = isI1Only
      ? `${analytics.totalI1Obtained} / ${analytics.totalI1Max} Marks (${analytics.avgI1Pct}% Aggregate)`
      : `${analytics.totalObtainedMarks} / ${analytics.totalMaxMarks} Marks (${analytics.avgMarksPct}% Aggregate)`;

    let html = `
      <div style="background: rgba(255,255,255,0.75); border:1px solid #c7d2fe; padding:14px 18px; border-radius:14px; margin-bottom:14px; box-shadow:0 2px 6px rgba(0,0,0,0.02);">
        <p style="margin:0; font-size:14px; font-weight:600; color:#1e1b4b; line-height:1.5;">
          ${renderIcon("bot", 18)} <strong>AI Marks Diagnosis for ${studentName} ${evalTarget}:</strong>
          Based on internal test & assignment evaluation across theory & practical lab courses, ${studentName} has scored total real marks of <strong>${totalScoreText}</strong>.
        </p>
      </div>

      <div class="insights-section-title">${renderIcon("pin", 18)} Marks Performance Breakdown & Strategy</div>
      <ul class="ai-recommendation-list">
    `;

    if (topTheoryMarks) {
      const topScoreStr = isI1Only ? `${topTheoryMarks.i1Val} / ${topTheoryMarks.i1Max} Marks` : `${topTheoryMarks.markObtained} / ${topTheoryMarks.markMax} Marks`;
      html += `
        <li class="ai-recommendation-item good-item">
          <span style="font-size:18px;">${renderIcon("trophy", 18)}</span>
          <div>
            <strong>Top Performing Subject (Theory):</strong> <b>${escapeHtml(topTheoryMarks.name)} (${escapeHtml(topTheoryMarks.short)})</b> is your highest-scoring theory course at <strong>${topScoreStr}</strong>. Great academic mastery!
          </div>
        </li>
      `;
    }

    if (lowTheoryMarks) {
      const lowScoreStr = isI1Only ? `${lowTheoryMarks.i1Val} / ${lowTheoryMarks.i1Max} Marks` : `${lowTheoryMarks.markObtained} / ${lowTheoryMarks.markMax} Marks`;
      html += `
        <li class="ai-recommendation-item ${(isI1Only ? lowTheoryMarks.i1Pct : lowTheoryMarks.markPct) < 50 ? 'alert-item' : ''}">
          <span style="font-size:18px;">${renderIcon("target", 18)}</span>
          <div>
            <strong>Low Performing Subject (Theory):</strong> <b>${escapeHtml(lowTheoryMarks.name)} (${escapeHtml(lowTheoryMarks.short)})</b> currently stands at <strong>${lowScoreStr}</strong>. Focus on previous internal test blueprints to boost your score.
          </div>
        </li>
      `;
    }

    if (topLabMarks) {
      const topLabStr = isI1Only ? `${topLabMarks.i1Val} / ${topLabMarks.i1Max} Marks` : `${topLabMarks.markObtained} / ${topLabMarks.markMax} Marks`;
      html += `
        <li class="ai-recommendation-item good-item">
          <span style="font-size:18px;">${renderIcon("test-tube-2", 18)}</span>
          <div>
            <strong>Top Performing Practical Lab:</strong> <b>${escapeHtml(topLabMarks.name)} (${escapeHtml(topLabMarks.short)})</b> leads practical performance at <strong>${topLabStr}</strong>.
          </div>
        </li>
      `;
    }

    if (lowLabMarks) {
      const lowLabStr = isI1Only ? `${lowLabMarks.i1Val} / ${lowLabMarks.i1Max} Marks` : `${lowLabMarks.markObtained} / ${lowLabMarks.markMax} Marks`;
      html += `
        <li class="ai-recommendation-item">
          <span style="font-size:18px;">${renderIcon("flask-conical", 18)}</span>
          <div>
            <strong>Low Performing Practical Lab:</strong> <b>${escapeHtml(lowLabMarks.name)} (${escapeHtml(lowLabMarks.short)})</b> stands at <strong>${lowLabStr}</strong>. Complete all pending lab manual submissions.
          </div>
        </li>
      `;
    }

    html += `
      </ul>
      <div style="margin-top:14px; font-size:12px; color:#475569; font-weight:600; display:flex; align-items:center; gap:6px;">
        <span>${renderIcon("lightbulb", 18)} Pro Tip:</span> Scoring above 75% in internal assessments strengthens your overall internal academic performance.
      </div>
    `;
    return html;

  } else {
    // Attendance mode
    let attStatusText = "Satisfactory";
    if (avgAttPct >= 85) attStatusText = "Excellent Attendance";
    else if (avgAttPct >= 75) attStatusText = "Good Standing";
    else attStatusText = "At-Risk (< 75%)";

    let html = `
      <div style="background: rgba(255,255,255,0.75); border:1px solid #c7d2fe; padding:14px 18px; border-radius:14px; margin-bottom:14px; box-shadow:0 2px 6px rgba(0,0,0,0.02);">
        <p style="margin:0; font-size:14px; font-weight:600; color:#1e1b4b; line-height:1.5;">
          ${renderIcon("bot", 18)} <strong>AI Attendance Diagnosis for ${studentName}:</strong>
          Your overall attendance rate is <strong>${avgAttPct}% (${attStatusText})</strong> across all theory lectures and practical lab sessions.
        </p>
      </div>

      <div class="insights-section-title">${renderIcon("pin", 18)} Attendance Tracking & Mandatory Cutoff</div>
      <ul class="ai-recommendation-list">
    `;

    if (topTheoryAtt) {
      html += `
        <li class="ai-recommendation-item good-item">
          <span style="font-size:18px;">${renderIcon("sparkles", 18)}</span>
          <div>
            <strong>Top Attendance Subject (Theory):</strong> <b>${escapeHtml(topTheoryAtt.name)} (${escapeHtml(topTheoryAtt.short)})</b> has your highest theory attendance at <strong>${topTheoryAtt.attPct}%</strong>.
          </div>
        </li>
      `;
    }

    if (lowTheoryAtt) {
      const isRisk = lowTheoryAtt.attPct < 75;
      html += `
        <li class="ai-recommendation-item ${isRisk ? 'alert-item' : ''}">
          <span style="font-size:18px;">${renderIcon("alert-triangle", 18)}</span>
          <div>
            <strong>Low Attendance Subject (Theory):</strong> <b>${escapeHtml(lowTheoryAtt.name)} (${escapeHtml(lowTheoryAtt.short)})</b> is at <strong>${lowTheoryAtt.attPct}%</strong>${isRisk ? ' — <strong style="color:#ef4444;">Below mandatory 75% cutoff!</strong>' : ''}.
          </div>
        </li>
      `;
    }

    if (topLabAtt) {
      html += `
        <li class="ai-recommendation-item good-item">
          <span style="font-size:18px;">${renderIcon("test-tube-2", 18)}</span>
          <div>
            <strong>Top Attendance Lab:</strong> <b>${escapeHtml(topLabAtt.name)} (${escapeHtml(topLabAtt.short)})</b> leads lab attendance at <strong>${topLabAtt.attPct}%</strong>.
          </div>
        </li>
      `;
    }

    if (lowLabAtt) {
      const isRisk = lowLabAtt.attPct < 75;
      html += `
        <li class="ai-recommendation-item ${isRisk ? 'alert-item' : ''}">
          <span style="font-size:18px;">${renderIcon("flask-conical", 18)}</span>
          <div>
            <strong>Low Attendance Lab:</strong> <b>${escapeHtml(lowLabAtt.name)} (${escapeHtml(lowLabAtt.short)})</b> stands at <strong>${lowLabAtt.attPct}%</strong>${isRisk ? ' — <strong style="color:#ef4444;">Below mandatory 75% cutoff!</strong>' : ''}.
          </div>
        </li>
      `;
    }

    if (lowAttendanceSubjects.length > 0) {
      const names = lowAttendanceSubjects.map(s => `${escapeHtml(s.name)} (${s.attPct}%)`).join(", ");
      html += `
        <li class="ai-recommendation-item alert-item">
          <span style="font-size:18px;">${renderIcon("alert-octagon", 18)}</span>
          <div>
            <strong>Action Required (${lowAttendanceSubjects.length} Subject/Lab${lowAttendanceSubjects.length > 1 ? 's' : ''} < 75%):</strong>
            <strong>${names}</strong> require immediate lecture/practical attendance to avoid hall ticket locks.
          </div>
        </li>
      `;
    }

    html += `
      </ul>
      <div style="margin-top:14px; font-size:12px; color:#475569; font-weight:600; display:flex; align-items:center; gap:6px;">
        <span>${renderIcon("lightbulb", 18)} Pro Tip:</span> Mandatory attendance of 75% is required by the university to sit for semester end examinations.
      </div>
    `;
    return html;
  }
}

function renderAiCharts(analytics, mode = "marks") {
  const { subjectData } = analytics;
  const labels = subjectData.map(s => s.short || s.name);
  const marksValues = subjectData.map(s => s.markPct);
  const attValues = subjectData.map(s => s.attPct);

  const canvasMarks = document.getElementById("aiMarksBarChart");
  const canvasAtt = document.getElementById("aiAttendancePieChart");

  if (!canvasMarks || !canvasAtt) return;

  if (aiBarChartInstance) {
    aiBarChartInstance.destroy();
    aiBarChartInstance = null;
  }
  if (aiPieChartInstance) {
    aiPieChartInstance.destroy();
    aiPieChartInstance = null;
  }

  if (mode === "marks") {
    const isI1Only = analytics.internalsMode === "i1_only";
    const isBoth = analytics.internalsMode === "both";

    if (isI1Only) {
      const i1Values = subjectData.map(s => s.i1Val !== null ? s.i1Val : 0);
      const i1Maxes = subjectData.map(s => s.i1Max || 20);
      const maxScale = Math.max(20, ...i1Maxes);

      const barColors = subjectData.map(s => (s.i1Pct || 0) >= 75 ? 'rgba(34, 197, 94, 0.85)' : ((s.i1Pct || 0) >= 50 ? 'rgba(59, 130, 246, 0.85)' : ((s.i1Pct || 0) >= 35 ? 'rgba(245, 158, 11, 0.85)' : 'rgba(239, 68, 68, 0.85)')));
      const barBorderColors = subjectData.map(s => (s.i1Pct || 0) >= 75 ? '#16a34a' : ((s.i1Pct || 0) >= 50 ? '#2563eb' : ((s.i1Pct || 0) >= 35 ? '#d97706' : '#dc2626')));

      const distinctionCount = subjectData.filter(s => (s.i1Pct || 0) >= 85).length;
      const firstClassCount = subjectData.filter(s => (s.i1Pct || 0) >= 70 && (s.i1Pct || 0) < 85).length;
      const secondClassCount = subjectData.filter(s => (s.i1Pct || 0) >= 50 && (s.i1Pct || 0) < 70).length;
      const thirdClassCount = subjectData.filter(s => (s.i1Pct || 0) >= 35 && (s.i1Pct || 0) < 50).length;
      const failCount = subjectData.filter(s => (s.i1Pct || 0) < 35).length;

      if (typeof Chart !== "undefined") {
        const ctxBar = canvasMarks.getContext("2d");
        aiBarChartInstance = new Chart(ctxBar, {
          type: "bar",
          data: {
            labels: labels,
            datasets: [{
              label: "1st Internal Marks",
              data: i1Values,
              backgroundColor: barColors,
              borderColor: barBorderColors,
              borderWidth: 1.5,
              borderRadius: 8
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: (ctx) => {
                    const s = subjectData[ctx.dataIndex];
                    return `${s.short || s.name}: ${s.i1Val || 0} / ${s.i1Max || 20} Marks (${s.i1Pct || 0}%)`;
                  }
                }
              }
            },
            scales: {
              y: { beginAtZero: true, max: maxScale, ticks: { callback: (val) => val + " Marks" }, grid: { color: "#f1f5f9" } },
              x: { grid: { display: false } }
            }
          }
        });

        const ctxPie = canvasAtt.getContext("2d");
        aiPieChartInstance = new Chart(ctxPie, {
          type: "doughnut",
          data: {
            labels: ["Distinction (≥85%)", "First Class (70-84%)", "Second Class (50-69%)", "Third Class (35-49%)", "Fail (<35%)"],
            datasets: [{
              data: [distinctionCount, firstClassCount, secondClassCount, thirdClassCount, failCount],
              backgroundColor: [
                "rgba(21, 128, 61, 0.85)",
                "rgba(37, 99, 235, 0.88)",
                "rgba(96, 165, 250, 0.88)",
                "rgba(217, 119, 6, 0.85)",
                "rgba(220, 38, 38, 0.85)"
              ],
              borderColor: ["#15803d", "#102A56", "#0284C7", "#b45309", "#b91c1c"],
              borderWidth: 1.5
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: "bottom", labels: { font: { size: 11, weight: '600' } } } }
          }
        });
      } else {
        renderCanvasFallbackBar(canvasMarks, labels, i1Values);
        renderCanvasFallbackPie(canvasAtt, [distinctionCount, firstClassCount, secondClassCount, thirdClassCount, failCount]);
      }
    } else if (isBoth) {
      const i1Values = subjectData.map(s => s.i1Val !== null ? s.i1Val : 0);
      const i2Values = subjectData.map(s => s.i2Val !== null ? s.i2Val : 0);
      const maxScale = Math.max(20, ...subjectData.map(s => Math.max(s.i1Max || 20, s.i2Max || 20)));

      const distinctionCount = subjectData.filter(s => s.markPct >= 85).length;
      const firstClassCount = subjectData.filter(s => s.markPct >= 70 && s.markPct < 85).length;
      const secondClassCount = subjectData.filter(s => s.markPct >= 50 && s.markPct < 70).length;
      const thirdClassCount = subjectData.filter(s => s.markPct >= 35 && s.markPct < 50).length;
      const failCount = subjectData.filter(s => s.markPct < 35).length;

      if (typeof Chart !== "undefined") {
        const ctxBar = canvasMarks.getContext("2d");
        aiBarChartInstance = new Chart(ctxBar, {
          type: "bar",
          data: {
            labels: labels,
            datasets: [
              {
                label: "1st Internal Marks",
                data: i1Values,
                backgroundColor: "rgba(16, 42, 86, 0.88)",
                borderColor: "#102A56",
                borderWidth: 1.5,
                borderRadius: 6
              },
              {
                label: "2nd Internal Marks",
                data: i2Values,
                backgroundColor: "rgba(59, 130, 246, 0.86)",
                borderColor: "#2563EB",
                borderWidth: 1.5,
                borderRadius: 6
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: true, position: "top", labels: { font: { size: 11, weight: '700' } } },
              tooltip: {
                callbacks: {
                  label: (ctx) => {
                    const s = subjectData[ctx.dataIndex];
                    const label = ctx.dataset.label || "";
                    const val = ctx.raw;
                    const max = label.includes("1st") ? (s.i1Max || 20) : (s.i2Max || 20);
                    return `${s.short || s.name} (${label}): ${val} / ${max} Marks`;
                  }
                }
              }
            },
            scales: {
              y: { beginAtZero: true, max: maxScale, ticks: { callback: (val) => val + " Marks" }, grid: { color: "#f1f5f9" } },
              x: { grid: { display: false } }
            }
          }
        });

        const ctxPie = canvasAtt.getContext("2d");
        aiPieChartInstance = new Chart(ctxPie, {
          type: "doughnut",
          data: {
            labels: ["Distinction (≥85%)", "First Class (70-84%)", "Second Class (50-69%)", "Third Class (35-49%)", "Fail (<35%)"],
            datasets: [{
              data: [distinctionCount, firstClassCount, secondClassCount, thirdClassCount, failCount],
              backgroundColor: [
                "rgba(21, 128, 61, 0.85)",
                "rgba(37, 99, 235, 0.88)",
                "rgba(96, 165, 250, 0.88)",
                "rgba(217, 119, 6, 0.85)",
                "rgba(220, 38, 38, 0.85)"
              ],
              borderColor: ["#15803d", "#102A56", "#0284C7", "#b45309", "#b91c1c"],
              borderWidth: 1.5
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: "bottom", labels: { font: { size: 11, weight: '600' } } } }
          }
        });
      } else {
        renderCanvasFallbackBar(canvasMarks, labels, i1Values);
        renderCanvasFallbackPie(canvasAtt, [distinctionCount, firstClassCount, secondClassCount, thirdClassCount, failCount]);
      }
    } else {
      const realMarksValues = subjectData.map(s => s.markObtained);
      const maxMarksValues = subjectData.map(s => s.markMax);
      const maxScale = Math.max(50, ...maxMarksValues);

      const barColors = subjectData.map(s => s.markPct >= 75 ? 'rgba(34, 197, 94, 0.85)' : (s.markPct >= 50 ? 'rgba(59, 130, 246, 0.85)' : (s.markPct >= 35 ? 'rgba(245, 158, 11, 0.85)' : 'rgba(239, 68, 68, 0.85)')));
      const barBorderColors = subjectData.map(s => s.markPct >= 75 ? '#16a34a' : (s.markPct >= 50 ? '#2563eb' : (s.markPct >= 35 ? '#d97706' : '#dc2626')));

      const distinctionCount = subjectData.filter(s => s.markPct >= 85).length;
      const firstClassCount = subjectData.filter(s => s.markPct >= 70 && s.markPct < 85).length;
      const secondClassCount = subjectData.filter(s => s.markPct >= 50 && s.markPct < 70).length;
      const thirdClassCount = subjectData.filter(s => s.markPct >= 35 && s.markPct < 50).length;
      const failCount = subjectData.filter(s => s.markPct < 35).length;

      if (typeof Chart !== "undefined") {
        const ctxBar = canvasMarks.getContext("2d");
        aiBarChartInstance = new Chart(ctxBar, {
          type: "bar",
          data: {
            labels: labels,
            datasets: [{
              label: "Subject & Lab Real Marks",
              data: realMarksValues,
              backgroundColor: barColors,
              borderColor: barBorderColors,
              borderWidth: 1.5,
              borderRadius: 8
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: (ctx) => {
                    const s = subjectData[ctx.dataIndex];
                    return `${s.short || s.name}: ${s.markObtained} / ${s.markMax} Marks (${s.markPct}%)`;
                  }
                }
              }
            },
            scales: {
              y: { beginAtZero: true, max: maxScale, ticks: { callback: (val) => val + " Marks" }, grid: { color: "#f1f5f9" } },
              x: { grid: { display: false } }
            }
          }
        });

        const ctxPie = canvasAtt.getContext("2d");
        aiPieChartInstance = new Chart(ctxPie, {
          type: "doughnut",
          data: {
            labels: ["Distinction (≥85%)", "First Class (70-84%)", "Second Class (50-69%)", "Third Class (35-49%)", "Fail (<35%)"],
            datasets: [{
              data: [distinctionCount, firstClassCount, secondClassCount, thirdClassCount, failCount],
              backgroundColor: [
                "rgba(21, 128, 61, 0.85)",
                "rgba(37, 99, 235, 0.88)",
                "rgba(96, 165, 250, 0.88)",
                "rgba(217, 119, 6, 0.85)",
                "rgba(220, 38, 38, 0.85)"
              ],
              borderColor: ["#15803d", "#102A56", "#0284C7", "#b45309", "#b91c1c"],
              borderWidth: 1.5
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: "bottom", labels: { font: { size: 11, weight: '600' } } } }
          }
        });
      } else {
        renderCanvasFallbackBar(canvasMarks, labels, realMarksValues);
        renderCanvasFallbackPie(canvasAtt, [distinctionCount, firstClassCount, secondClassCount, thirdClassCount, failCount]);
      }
    }
  } else {
    // Attendance mode
    const barColors = attValues.map(v => v >= 85 ? 'rgba(16, 185, 129, 0.85)' : (v >= 75 ? 'rgba(59, 130, 246, 0.85)' : 'rgba(239, 68, 68, 0.85)'));
    const barBorderColors = attValues.map(v => v >= 85 ? '#059669' : (v >= 75 ? '#2563eb' : '#dc2626'));

    const highCount = attValues.filter(v => v >= 85).length;
    const goodCount = attValues.filter(v => v >= 75 && v < 85).length;
    const riskCount = attValues.filter(v => v < 75).length;

    if (typeof Chart !== "undefined") {
      const ctxBar = canvasMarks.getContext("2d");
      aiBarChartInstance = new Chart(ctxBar, {
        type: "bar",
        data: {
          labels: labels,
          datasets: [{
            label: "Subject & Lab Attendance %",
            data: attValues,
            backgroundColor: barColors,
            borderColor: barBorderColors,
            borderWidth: 1.5,
            borderRadius: 8
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, max: 100, ticks: { callback: (val) => val + "%" }, grid: { color: "#f1f5f9" } },
            x: { grid: { display: false } }
          }
        }
      });

      const ctxPie = canvasAtt.getContext("2d");
      aiPieChartInstance = new Chart(ctxPie, {
        type: "doughnut",
        data: {
          labels: ["Excellent (≥85%)", "Good (75-84%)", "At Risk (<75%)"],
          datasets: [{
            data: [highCount, goodCount, riskCount],
            backgroundColor: ["rgba(16, 185, 129, 0.85)", "rgba(59, 130, 246, 0.85)", "rgba(239, 68, 68, 0.85)"],
            borderColor: ["#059669", "#2563eb", "#dc2626"],
            borderWidth: 1.5
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: "bottom", labels: { font: { size: 11, weight: '600' } } } }
        }
      });
    } else {
      renderCanvasFallbackBar(canvasMarks, labels, attValues);
      renderCanvasFallbackPie(canvasAtt, [highCount, goodCount, riskCount]);
    }
  }
}

function renderCanvasFallbackBar(canvas, labels, values) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width = canvas.parentElement.clientWidth || 400;
  const h = canvas.height = 220;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#64748b";
  ctx.font = "12px sans-serif";

  const padding = 35;
  const chartW = w - padding * 2;
  const chartH = h - padding * 2;
  const barW = Math.max(10, (chartW / (values.length || 1)) - 10);

  values.forEach((val, i) => {
    const barH = (val / 100) * chartH;
    const x = padding + i * (barW + 10);
    const y = h - padding - barH;

    ctx.fillStyle = val >= 75 ? "#22c55e" : (val >= 50 ? "#3b82f6" : "#f59e0b");
    ctx.fillRect(x, y, barW, barH);

    ctx.fillStyle = "#334155";
    ctx.fillText(labels[i] || "", x, h - 10);
    ctx.fillText(`${val}%`, x, y - 5);
  });
}

function renderCanvasFallbackPie(canvas, counts) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width = canvas.parentElement.clientWidth || 400;
  const h = canvas.height = 220;
  const total = counts.reduce((a, b) => a + b, 0) || 1;

  ctx.clearRect(0, 0, w, h);
  const colors = ["#10b981", "#3b82f6", "#ef4444"];
  let startAngle = 0;

  counts.forEach((cnt, i) => {
    const sliceAngle = (cnt / total) * 2 * Math.PI;
    ctx.beginPath();
    ctx.moveTo(w / 2, h / 2);
    ctx.arc(w / 2, h / 2, 70, startAngle, startAngle + sliceAngle);
    ctx.closePath();
    ctx.fillStyle = colors[i];
    ctx.fill();
    startAngle += sliceAngle;
  });
}

function openAiAnalysisModal(targetUsername, mode = "marks") {
  const username = targetUsername || (currentUser ? currentUser.username : "");
  if (!username) return;

  currentAiAnalysisUsername = username;
  currentAiAnalysisMode = mode;
  const analytics = calculateStudentAnalytics(username);

  const modal = $("aiAnalysisModal");
  if (!modal) return;

  const studentName = analytics.student ? analytics.student.name : username;
  const card6 = $("aiMetricCard6");

  if (mode === "marks") {
    const isI1Only = analytics.internalsMode === "i1_only";
    const isBoth = analytics.internalsMode === "both";
    const modeLabel = isI1Only ? "1st Int" : (isBoth ? "Both Int" : "Marks");

    if ($("aiModalHeaderIcon")) $("aiModalHeaderIcon").innerHTML = renderIcon("trending-up", 18);
    $("aiModalTitle").textContent = `Academic Performance Diagnostics: ${studentName}`;
    $("aiModalSubtitle").textContent = isI1Only
      ? `1st Internal Test Real Marks Evaluation (${analytics.student ? (analytics.student.semester || 'Current Semester') : 'Student Portal'})`
      : (isBoth ? `1st & 2nd Internal Exams Real Marks Evaluation (${analytics.student ? (analytics.student.semester || 'Current Semester') : 'Student Portal'})` : `Academic Real Marks Evaluation`);

    // Card 1: Top Performing Subject (Theory)
    $("aiMetricIcon1").innerHTML = renderIcon("trophy", 21);
    $("aiMetricLabel1").textContent = `Top Subject (${modeLabel})`;
    $("aiMetricVal1").textContent = analytics.topTheoryMarks ? (analytics.topTheoryMarks.short || analytics.topTheoryMarks.name) : "--";
    if (analytics.topTheoryMarks) {
      if (isI1Only) $("aiMetricBadge1").textContent = `${analytics.topTheoryMarks.i1Val} / ${analytics.topTheoryMarks.i1Max} Marks`;
      else $("aiMetricBadge1").textContent = `${analytics.topTheoryMarks.markObtained} / ${analytics.topTheoryMarks.markMax} Marks`;
    } else {
      $("aiMetricBadge1").textContent = "--";
    }
    $("aiMetricBadge1").className = "metric-badge good";

    // Card 2: Low Performing Subject (Theory)
    $("aiMetricIcon2").innerHTML = renderIcon("target", 21);
    $("aiMetricLabel2").textContent = `Low Subject (${modeLabel})`;
    $("aiMetricVal2").textContent = analytics.lowTheoryMarks ? (analytics.lowTheoryMarks.short || analytics.lowTheoryMarks.name) : "--";
    if (analytics.lowTheoryMarks) {
      if (isI1Only) $("aiMetricBadge2").textContent = `${analytics.lowTheoryMarks.i1Val} / ${analytics.lowTheoryMarks.i1Max} Marks`;
      else $("aiMetricBadge2").textContent = `${analytics.lowTheoryMarks.markObtained} / ${analytics.lowTheoryMarks.markMax} Marks`;
    } else {
      $("aiMetricBadge2").textContent = "--";
    }
    $("aiMetricBadge2").className = "metric-badge warn";

    // Card 3: Top Performing Lab (Practical)
    $("aiMetricIcon3").innerHTML = renderIcon("test-tube-2", 21);
    $("aiMetricLabel3").textContent = `Top Lab (${modeLabel})`;
    $("aiMetricVal3").textContent = analytics.topLabMarks ? (analytics.topLabMarks.short || analytics.topLabMarks.name) : "No Labs";
    if (analytics.topLabMarks) {
      if (isI1Only) $("aiMetricBadge3").textContent = `${analytics.topLabMarks.i1Val} / ${analytics.topLabMarks.i1Max} Marks`;
      else $("aiMetricBadge3").textContent = `${analytics.topLabMarks.markObtained} / ${analytics.topLabMarks.markMax} Marks`;
    } else {
      $("aiMetricBadge3").textContent = "--";
    }
    $("aiMetricBadge3").className = "metric-badge good";

    // Card 4: Low Performing Lab (Practical)
    $("aiMetricIcon4").innerHTML = renderIcon("flask-conical", 21);
    $("aiMetricLabel4").textContent = `Low Lab (${modeLabel})`;
    $("aiMetricVal4").textContent = analytics.lowLabMarks ? (analytics.lowLabMarks.short || analytics.lowLabMarks.name) : "No Labs";
    if (analytics.lowLabMarks) {
      if (isI1Only) $("aiMetricBadge4").textContent = `${analytics.lowLabMarks.i1Val} / ${analytics.lowLabMarks.i1Max} Marks`;
      else $("aiMetricBadge4").textContent = `${analytics.lowLabMarks.markObtained} / ${analytics.lowLabMarks.markMax} Marks`;
    } else {
      $("aiMetricBadge4").textContent = "--";
    }
    $("aiMetricBadge4").className = "metric-badge warn";

    // Card 5: Total Real Marks (Replaced Grade Status)
    $("aiMetricIcon5").innerHTML = renderIcon("bar-chart-3", 21);
    $("aiMetricLabel5").textContent = `Total Marks (${modeLabel})`;
    if (isI1Only) {
      $("aiMetricVal5").textContent = analytics.totalI1Max > 0 ? `${analytics.totalI1Obtained} / ${analytics.totalI1Max}` : "--";
      $("aiMetricBadge5").textContent = `${analytics.avgI1Pct}% Aggregate`;
    } else {
      $("aiMetricVal5").textContent = analytics.totalMaxMarks > 0 ? `${analytics.totalObtainedMarks} / ${analytics.totalMaxMarks}` : "--";
      $("aiMetricBadge5").textContent = `${analytics.avgMarksPct}% Aggregate`;
    }
    $("aiMetricBadge5").className = (isI1Only ? analytics.avgI1Pct : analytics.avgMarksPct) >= 70 ? "metric-badge good" : ((isI1Only ? analytics.avgI1Pct : analytics.avgMarksPct) >= 35 ? "metric-badge warn" : "metric-badge danger");

    // Card 6: Hide for Marks Mode
    if (card6) card6.style.display = "none";

    // Chart titles
    if (isI1Only) {
      if ($("aiBarChartTitle")) $("aiBarChartTitle").textContent = "1st Internal Real Marks Comparison (Bar Graph)";
      if ($("aiBarChartChip")) $("aiBarChartChip").textContent = "1st Internal";
      if ($("aiPieChartTitle")) $("aiPieChartTitle").textContent = "1st Internal Grade Tier Breakdown (Pie Chart)";
      if ($("aiPieChartChip")) $("aiPieChartChip").textContent = "1st Internal Tiers";
    } else if (isBoth) {
      if ($("aiBarChartTitle")) $("aiBarChartTitle").textContent = "Both Internals Real Marks Comparison (1st vs 2nd Internal Bar Graph)";
      if ($("aiBarChartChip")) $("aiBarChartChip").textContent = "Both Internals";
      if ($("aiPieChartTitle")) $("aiPieChartTitle").textContent = "Both Internals Overall Grade Breakdown (Pie Chart)";
      if ($("aiPieChartChip")) $("aiPieChartChip").textContent = "Combined Tiers";
    } else {
      if ($("aiBarChartTitle")) $("aiBarChartTitle").textContent = "Theory & Lab Real Marks Comparison (Bar Graph)";
      if ($("aiBarChartChip")) $("aiBarChartChip").textContent = "Real Marks";
      if ($("aiPieChartTitle")) $("aiPieChartTitle").textContent = "Marks Grade Tier Breakdown (Pie Chart)";
      if ($("aiPieChartChip")) $("aiPieChartChip").textContent = "Score Tiers";
    }

  } else {
    // Attendance mode
    if ($("aiModalHeaderIcon")) $("aiModalHeaderIcon").innerHTML = renderIcon("bar-chart-3", 18);
    $("aiModalTitle").textContent = `Attendance Diagnostics: ${studentName}`;
    $("aiModalSubtitle").textContent = `Theory Subject & Practical Lab Attendance Diagnostics (${analytics.student ? (analytics.student.semester || 'Current Semester') : 'Student Portal'})`;

    // Card 1: Top Attendance Subject (Theory)
    $("aiMetricIcon1").innerHTML = renderIcon("sparkles", 21);
    $("aiMetricLabel1").textContent = "Top Subject (Theory)";
    $("aiMetricVal1").textContent = analytics.topTheoryAtt ? (analytics.topTheoryAtt.short || analytics.topTheoryAtt.name) : "--";
    $("aiMetricBadge1").textContent = analytics.topTheoryAtt ? `${analytics.topTheoryAtt.attPct}% Att` : "--";
    $("aiMetricBadge1").className = "metric-badge good";

    // Card 2: Low Attendance Subject (Theory)
    $("aiMetricIcon2").innerHTML = renderIcon("alert-triangle", 21);
    $("aiMetricLabel2").textContent = "Low Subject (Theory)";
    $("aiMetricVal2").textContent = analytics.lowTheoryAtt ? (analytics.lowTheoryAtt.short || analytics.lowTheoryAtt.name) : "--";
    $("aiMetricBadge2").textContent = analytics.lowTheoryAtt ? `${analytics.lowTheoryAtt.attPct}% Att` : "--";
    $("aiMetricBadge2").className = analytics.lowTheoryAtt && analytics.lowTheoryAtt.attPct < 75 ? "metric-badge danger" : "metric-badge warn";

    // Card 3: Top Attendance Lab (Practical)
    $("aiMetricIcon3").innerHTML = renderIcon("test-tube-2", 21);
    $("aiMetricLabel3").textContent = "Top Lab (Practical)";
    $("aiMetricVal3").textContent = analytics.topLabAtt ? (analytics.topLabAtt.short || analytics.topLabAtt.name) : "No Labs";
    $("aiMetricBadge3").textContent = analytics.topLabAtt ? `${analytics.topLabAtt.attPct}% Att` : "--";
    $("aiMetricBadge3").className = "metric-badge good";

    // Card 4: Low Attendance Lab (Practical)
    $("aiMetricIcon4").innerHTML = renderIcon("flask-conical", 21);
    $("aiMetricLabel4").textContent = "Low Lab (Practical)";
    $("aiMetricVal4").textContent = analytics.lowLabAtt ? (analytics.lowLabAtt.short || analytics.lowLabAtt.name) : "No Labs";
    $("aiMetricBadge4").textContent = analytics.lowLabAtt ? `${analytics.lowLabAtt.attPct}% Att` : "--";
    $("aiMetricBadge4").className = analytics.lowLabAtt && analytics.lowLabAtt.attPct < 75 ? "metric-badge danger" : "metric-badge warn";

    // Card 5: Overall Attendance (%)
    $("aiMetricIcon5").innerHTML = renderIcon("bar-chart-3", 21);
    $("aiMetricLabel5").textContent = "Overall Attendance (%)";
    $("aiMetricVal5").textContent = `${analytics.avgAttPct}% Overall`;
    $("aiMetricBadge5").textContent = analytics.avgAttPct >= 75 ? "Eligible" : "At-Risk (<75%)";
    $("aiMetricBadge5").className = analytics.avgAttPct >= 75 ? "metric-badge good" : "metric-badge danger";

    // Card 6: Subjects < 75%
    if (card6) card6.style.display = "flex";
    $("aiMetricIcon6").innerHTML = renderIcon("alert-octagon", 21);
    $("aiMetricLabel6").textContent = "Subjects < 75%";
    $("aiMetricVal6").textContent = `${analytics.lowAttendanceSubjects.length} Subject(s)`;
    $("aiMetricBadge6").textContent = analytics.lowAttendanceSubjects.length === 0 ? "Compliant" : "Low Att Warning";
    $("aiMetricBadge6").className = analytics.lowAttendanceSubjects.length === 0 ? "metric-badge good" : "metric-badge danger";

    // Chart titles
    if ($("aiBarChartTitle")) $("aiBarChartTitle").textContent = "Theory & Lab Attendance Comparison (Bar Graph)";
    if ($("aiBarChartChip")) $("aiBarChartChip").textContent = "Attendance %";
    if ($("aiPieChartTitle")) $("aiPieChartTitle").textContent = "Attendance Status Ratio (Pie Chart)";
    if ($("aiPieChartChip")) $("aiPieChartChip").textContent = "Attendance Ratio";
  }

  $("aiInsightsContent").innerHTML = generateAiInsights(analytics, mode);

  setTimeout(() => {
    renderAiCharts(analytics, mode);
  }, 50);

  modal.classList.remove("hidden");
}

function closeAiAnalysisModal() {
  const modal = $("aiAnalysisModal");
  if (modal) modal.classList.add("hidden");
}

function bindAiAnalysisEvents() {
  const closeBtn = $("closeAiModalBtn");
  const closeFooterBtn = $("closeAiModalFooterBtn");
  const overlay = $("aiModalOverlay");
  const refreshBtn = $("refreshAiInsightsBtn");
  const topbarBtn = $("topbarAiBtn");

  if (closeBtn) closeBtn.onclick = closeAiAnalysisModal;
  if (closeFooterBtn) closeFooterBtn.onclick = closeAiAnalysisModal;
  if (overlay) overlay.onclick = closeAiAnalysisModal;

  if (topbarBtn) {
    topbarBtn.onclick = () => {
      if (currentUser && currentUser.role === "student") {
        openAiAnalysisModal(currentUser.username);
      }
    };
  }

  if (refreshBtn) {
    refreshBtn.onclick = () => {
      refreshBtn.disabled = true;
      refreshBtn.innerHTML = `<span>${renderIcon("hourglass", 18)} Analyzing...</span>`;
      setTimeout(() => {
        if (currentAiAnalysisUsername) {
          const analytics = calculateStudentAnalytics(currentAiAnalysisUsername);
          $("aiInsightsContent").innerHTML = generateAiInsights(analytics, currentAiAnalysisMode);
          renderAiCharts(analytics, currentAiAnalysisMode);
        }
        refreshBtn.disabled = false;
        refreshBtn.innerHTML = `<span>${renderIcon("rotate-cw", 18)} Refresh Insights</span>`;
      }, 400);
    };
  }
}

function openPortal() {
  // Defense-in-depth client gate: pending, rejected, or inactive faculty accounts cannot enter the dashboard
  if (currentUser && currentUser.role === "faculty" && !isActiveFaculty(currentUser)) {
    const blockedStatus = String(currentUser.status || "").trim().toLowerCase();
    try {
      sessionStorage.removeItem("portalAuthToken");
      sessionStorage.removeItem("portalUser");
    } catch (_) {}
    currentUser = null;
    if (typeof window.CampusSpherePublic?.showLogin === "function") {
      window.CampusSpherePublic.showLogin(true);
    }
    if ($("loginMessage")) {
      $("loginMessage").textContent = blockedStatus === "pending"
        ? "Your faculty account is pending administrator approval. Please wait for an administrator to approve your registration before logging in."
        : (blockedStatus === "rejected"
          ? "Your faculty registration was rejected by the administrator. Please contact the college office for assistance."
          : "Your faculty account is currently inactive. Please contact the administrator.");
      $("loginMessage").className = "message error auth-error-summary";
    }
    return;
  }
  if (currentUser && currentUser.role === "faculty") {
    try { resetAttendanceFilters(); } catch (e) { console.warn("resetAttendanceFilters error:", e); }
  }
  if ($("loginPage")) {
    $("loginPage").classList.add("hidden");
    $("loginPage").style.setProperty("display", "none", "important");
  }
  if ($("signupPage")) {
    $("signupPage").classList.add("hidden");
    $("signupPage").style.setProperty("display", "none", "important");
  }
  if ($("publicHome")) {
    $("publicHome").classList.add("hidden");
    $("publicHome").style.setProperty("display", "none", "important");
  }
  if ($("app")) {
    $("app").classList.remove("hidden");
    if (currentUser && currentUser.role) {
      $("app").setAttribute("data-portal-role", currentUser.role);
    }
    const nextOwnerKey = currentUser ? `${currentUser.role || ""}:${String(currentUser.username || "").toLowerCase()}` : "";
    if (_academicHydrationState && _academicHydrationState.ownerKey && _academicHydrationState.ownerKey !== nextOwnerKey) {
      resetAcademicHydrationState();
    }
    if (_academicHydrationState && !_academicHydrationState.ownerKey && nextOwnerKey) {
      _academicHydrationState.ownerKey = nextOwnerKey;
    }
    const isStudentRole = Boolean(currentUser && currentUser.role === "student");
    let savedCollapsed = false;
    try {
      savedCollapsed = isStudentRole && localStorage.getItem("cs_student_sidebar_collapsed") === "1";
    } catch (_) {}
    $("app").classList.toggle("stu-sidebar-collapsed", savedCollapsed);
  }
  document.body.classList.remove("stu-drawer-open");
  window.scrollTo(0, 0);
  const sidebarEl = document.querySelector(".sidebar");
  if (sidebarEl) sidebarEl.scrollTop = 0;
  if ($("userName")) $("userName").textContent = currentUser ? currentUser.name : "";
  if ($("userRole")) $("userRole").textContent = roleLabel(currentUser ? currentUser.role : "", currentUser ? currentUser.subject : "");
  try { updateUserAvatarUI(); } catch (e) { console.warn("updateUserAvatarUI error:", e); }

  try { bindAiAnalysisEvents(); } catch (e) { console.warn("bindAiAnalysisEvents error:", e); }
  try { bindSubjectEvents(); } catch (e) { console.warn("bindSubjectEvents error:", e); }
  try { bindDivisionEvents(); } catch (e) { console.warn("bindDivisionEvents error:", e); }


  buildNav();

  try { updateDesktopNotificationUI(); } catch (e) { console.warn("updateDesktopNotificationUI error:", e); }
  try { checkPromptDesktopNotifications(); } catch (e) { console.warn("checkPromptDesktopNotifications error:", e); }
  try { syncPushSubscriptionIfGranted(); } catch (e) { console.warn("syncPushSubscriptionIfGranted error:", e); }
  const initialRoute = getRouteFromHash();
  navigate(initialRoute, false);
}

function roleLabel(role, subject) {
  if (role === "admin") return "Portal Admin";
  if (role === "faculty") {
    const s = subjectById(subject);
    return `${s ? (s.short || s.name) : "BCA"} Faculty`;
  }
  return "Student";
}

function getRelevantNotesForUser(user) {
  if (!user || !ACADEMIC || !Array.isArray(ACADEMIC.notes)) return [];
  if (user.role === "admin" || user.role === "faculty") {
    return ACADEMIC.notes;
  }
  if (user.role === "student") {
    const studentSubjects = getSubjectsForStudent(user).map(s => s.id);
    const effPlacement = getEffectiveStudentDisplayPlacement(user);
    const studentDiv = effPlacement.division || "Div A";
    const activeYear = typeof getActiveOperationalAcademicYear === "function" ? getActiveOperationalAcademicYear() : "";
    return ACADEMIC.notes.filter(n => {
      if (activeYear && n.academicYear && !(typeof areAcademicYearsEqual === "function" ? areAcademicYearsEqual(n.academicYear, activeYear) : String(n.academicYear).trim() === activeYear)) return false;
      const matchSubject = !n.subject || studentSubjects.includes(n.subject) || n.subject === "general";
      const matchDiv = !n.division || n.division === "All Divisions" || n.division === "Both Divisions" || n.division === studentDiv;
      return matchSubject && matchDiv;
    });
  }
  return [];
}

function getUnreadNotesCount() {
  if (!currentUser || currentUser.role !== "student") return 0;
  const relevantNotes = getRelevantNotesForUser(currentUser);
  const totalCount = relevantNotes.length;
  const key = `seenNotesCount_${currentUser.username}`;
  const seenCount = parseInt(localStorage.getItem(key) || "0", 10);
  return Math.max(0, totalCount - seenCount);
}

function markNotesAsSeen() {
  if (!currentUser || currentUser.role !== "student") return;
  const relevantNotes = getRelevantNotesForUser(currentUser);
  const totalCount = relevantNotes.length;
  const key = `seenNotesCount_${currentUser.username}`;
  localStorage.setItem(key, totalCount.toString());
  updateNotesBadges();
}

function updateNotesBadges() {
  const unreadCount = getUnreadNotesCount();
  const sidebarNotesBtn = document.querySelector('.nav-item[data-page="notes"]');
  if (sidebarNotesBtn) {
    let badge = sidebarNotesBtn.querySelector(".nav-badge");
    if (unreadCount > 0) {
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "nav-badge notes-badge";
        sidebarNotesBtn.appendChild(badge);
      }
      badge.textContent = unreadCount;
    } else if (badge) {
      badge.remove();
    }
  }
}

// ============================================================================
// PROMPT 29: REAL SYSTEM-LEVEL WEB PUSH NOTIFICATIONS ENGINE
// Web Push API, Service Worker, PushManager, VAPID delivery
// ============================================================================

function isDesktopNotificationSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

function isWebPushSupported() {
  return typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window;
}

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/\-/g, "+")
    .replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

let _swRegisterPromise = null;

async function registerCampusSphereServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  if (_swRegisterPromise) {
    return _swRegisterPromise;
  }
  _swRegisterPromise = (async () => {
    try {
      const reg = await navigator.serviceWorker.register("/service-worker.js", { scope: "/" });
      return reg;
    } catch (err) {
      console.warn("[WebPush] Service Worker registration failed:", err.message);
      return null;
    } finally {
      _swRegisterPromise = null;
    }
  })();
  return _swRegisterPromise;
}

async function waitForServiceWorkerActive(registration, timeoutMs = 30000) {
  if (!registration) {
    throw new Error("Service Worker registration is unavailable.");
  }
  if (registration.active && registration.active.state === "activated") {
    return registration;
  }

  const candidate = registration.installing || registration.waiting || registration.active;
  if (!candidate) {
    const readyReg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, reject) => setTimeout(() => reject(new Error("Service Worker activation timed out. Please check your connection and try again.")), timeoutMs))
    ]);
    if (readyReg && readyReg.active && readyReg.active.state === "activated") {
      return readyReg;
    }
    throw new Error("No active Service Worker is available for this site.");
  }

  await new Promise((resolve, reject) => {
    let settled = false;
    const finish = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      candidate.removeEventListener("statechange", onStateChange);
      if (err) reject(err);
      else resolve();
    };
    const onStateChange = () => {
      if (candidate.state === "activated" || (registration.active && registration.active.state === "activated")) {
        finish(null);
      } else if (candidate.state === "redundant") {
        if (registration.active && registration.active.state === "activated") {
          finish(null);
        } else {
          finish(new Error("Service Worker failed to activate. Please refresh the page and try again."));
        }
      }
    };
    const timer = setTimeout(() => {
      if (registration.active && registration.active.state === "activated") {
        finish(null);
      } else {
        finish(new Error("Service Worker activation timed out. Please check your connection and try again."));
      }
    }, timeoutMs);

    if (candidate.state === "activated") {
      finish(null);
      return;
    }
    if (candidate.state === "redundant") {
      finish(new Error("Service Worker failed to activate. Please refresh the page and try again."));
      return;
    }
    candidate.addEventListener("statechange", onStateChange);
  });

  return registration;
}

async function ensureActiveCampusSphereServiceWorker(timeoutMs = 30000) {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    throw new Error("Service Workers are not supported by this browser.");
  }
  if (!window.isSecureContext && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
    throw new Error("Push notifications require a secure HTTPS connection.");
  }

  const expectedScope = new URL("/", window.location.origin).href;
  let reg = await registerCampusSphereServiceWorker();
  if (!reg) {
    throw new Error("Service Worker could not be registered. Please refresh the page and try again.");
  }

  // Strictly require the root-scoped CampusSphere Service Worker
  if (reg.scope !== expectedScope) {
    reg = await navigator.serviceWorker.register("/service-worker.js", { scope: "/" });
  }

  if (!reg.active || reg.active.state !== "activated") {
    reg = await waitForServiceWorkerActive(reg, timeoutMs);
  }

  const readyReg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) => setTimeout(() => reject(new Error("Service Worker did not become ready in time. Please try again.")), timeoutMs))
  ]);

  const activeReg = (readyReg && readyReg.scope === expectedScope && readyReg.active) ? readyReg : reg;
  if (!activeReg || !activeReg.active || activeReg.active.state !== "activated") {
    throw new Error("Service Worker is not active yet. Please refresh the page and try again.");
  }

  return activeReg;
}

function getDesktopNotificationPermission() {
  if (!isDesktopNotificationSupported()) return "unsupported";
  return Notification.permission; // "default", "granted", "denied"
}

async function updateDesktopNotificationUI() {
  const dot = $("desktopNotifDot");
  const btn = $("topbarDesktopNotifBtn");
  if (!btn) return;

  const perm = getDesktopNotificationPermission();

  let isSubscribed = false;
  if ("serviceWorker" in navigator && perm === "granted") {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        const sub = await reg.pushManager.getSubscription();
        isSubscribed = Boolean(sub);
      }
    } catch (_) {}
  }

  if (dot) {
    dot.className = "desktop-notif-dot " + (isSubscribed ? "granted" : perm);
  }

  if (perm === "granted") {
    btn.title = isSubscribed
      ? "Web Push Notifications Active (Click to manage)"
      : "Enable Real-Time Web Push Alerts";
    btn.setAttribute("aria-label", isSubscribed ? "Push Notifications Active" : "Enable Push Notifications");
  } else if (perm === "denied") {
    btn.title = "Push Notifications Blocked in Browser Settings (Click for help)";
    btn.setAttribute("aria-label", "Push Notifications Blocked");
  } else if (perm === "unsupported") {
    btn.title = "Push Notifications Not Supported by this Browser";
    btn.style.display = "none";
  } else {
    btn.title = "Click to Enable Real-Time Operating System Push Notifications";
    btn.setAttribute("aria-label", "Enable Real-Time Push Notifications");
  }
}

async function subscribeToPushNotifications(interactive = false) {
  if (!isDesktopNotificationSupported()) {
    if (interactive) showToast("Push notifications are not supported by this browser.", "warning");
    updateDesktopNotificationUI();
    return false;
  }

  const hasPush = "serviceWorker" in navigator && "PushManager" in window;
  if (!hasPush) {
    if (interactive) showToast("Your browser does not support Web Push Service Workers.", "warning");
    updateDesktopNotificationUI();
    return false;
  }

  let perm = Notification.permission;
  if (perm === "default") {
    try {
      perm = await Notification.requestPermission();
    } catch (err) {
      console.warn("Permission request error:", err);
    }
  }

  updateDesktopNotificationUI();

  if (perm === "denied") {
    if (interactive) {
      alert("Push notifications are currently blocked in your browser settings.\n\nTo enable them:\n1. Click the site settings or lock icon in your address bar.\n2. Set 'Notifications' to 'Allow'.\n3. Refresh this page.");
    }
    return false;
  }

  if (perm !== "granted") {
    return false;
  }

  try {
    const reg = await ensureActiveCampusSphereServiceWorker();

    const keyRes = await apiRequest("/api/push/public-key");
    if (!keyRes || !keyRes.success || !keyRes.publicKey) {
      console.warn("VAPID public key unavailable:", keyRes?.message);
      if (interactive) showToast("Push notifications are not configured on the server.", "warning");
      return false;
    }

    const appServerKey = urlBase64ToUint8Array(keyRes.publicKey);
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey
      });
    }

    if (sub && currentUser) {
      await authenticatedFetch(`${API_BASE_URL}/api/push/subscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON() })
      });
    }

    updateDesktopNotificationUI();
    if (interactive) {
      showToast("Real-time push notifications enabled! Alerts will appear even when CampusSphere is closed.", "success");
      sendDesktopNotification({
        title: "CampusSphere • System Alerts Active",
        body: "Real-time push notifications are now active on this device.",
        tag: "campussphere-active"
      });
    }
    return true;
  } catch (err) {
    console.error("subscribeToPushNotifications error:", err);
    if (interactive) showToast("Could not subscribe to push notifications: " + err.message, "error");
    return false;
  }
}

async function unsubscribeFromPushNotifications(interactive = false) {
  if (!("serviceWorker" in navigator)) return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      if (currentUser) {
        await authenticatedFetch(`${API_BASE_URL}/api/push/subscribe`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint })
        }).catch(() => {});
      }
      await sub.unsubscribe();
    }
    updateDesktopNotificationUI();
    if (interactive) {
      showToast("Push notifications have been disabled on this device.", "info");
    }
    return true;
  } catch (err) {
    console.warn("unsubscribeFromPushNotifications error:", err);
    return false;
  }
}

async function syncPushSubscriptionIfGranted() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("Notification" in window)) {
    return;
  }
  if (Notification.permission !== "granted" || !currentUser) {
    return;
  }
  try {
    const reg = await ensureActiveCampusSphereServiceWorker();
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await authenticatedFetch(`${API_BASE_URL}/api/push/subscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON() })
      }).catch(() => {});
    }
  } catch (_) {}
}

async function handleDesktopNotifButtonClick() {
  const perm = getDesktopNotificationPermission();
  if (perm === "unsupported") {
    showToast("Push notifications are not supported by this browser.", "warning");
    return;
  }
  if (perm === "denied") {
    alert("Notifications are currently blocked for this site in your browser settings.\n\nTo allow notifications:\n1. Click the site settings or lock icon in your address bar.\n2. Change 'Notifications' to 'Allow'.\n3. Reload the page.");
    return;
  }

  let isSubscribed = false;
  if ("serviceWorker" in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        const sub = await reg.pushManager.getSubscription();
        isSubscribed = Boolean(sub);
      }
    } catch (_) {}
  }

  if (perm === "granted" && isSubscribed) {
    const action = confirm("Push notifications are currently active on this device.\n\nClick 'OK' to send a test notification.\nClick 'Cancel' if you want to disable notifications.");
    if (action) {
      sendDesktopNotification({
        title: "CampusSphere • System Alert Test",
        body: "Real-time push delivery is fully functional! Notifications will appear when minimized or closed.",
        tag: "test-alert"
      });
      showToast("Test notification sent!", "info");
    } else {
      const confirmDisable = confirm("Do you want to disable push notifications on this device?");
      if (confirmDisable) {
        await unsubscribeFromPushNotifications(true);
      }
    }
  } else {
    await subscribeToPushNotifications(true);
  }
}

function sendDesktopNotification({ title, body, icon, tag, onClick }) {
  if (!isDesktopNotificationSupported() || Notification.permission !== "granted") {
    return null;
  }

  try {
    if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then(reg => {
        if (reg && reg.showNotification) {
          reg.showNotification(title || "CampusSphere Alert", {
            body: body || "",
            icon: icon || "/CampusSphere-logo.png?v=20261027_opt",
            badge: "/CampusSphere-logo.png?v=20261027_opt",
            tag: tag || "campussphere-notification",
            renotify: true
          });
        }
      }).catch(() => {});
      return true;
    }

    const notif = new Notification(title || "CampusSphere Alert", {
      body: body || "",
      icon: icon || "/CampusSphere-logo.png?v=20261027_opt",
      tag: tag || "campussphere-notification",
      badge: "/CampusSphere-logo.png?v=20261027_opt",
      renotify: true,
      silent: false
    });

    notif.onclick = function(event) {
      event.preventDefault();
      try {
        window.focus();
      } catch (e) {}
      if (typeof onClick === "function") {
        onClick();
      }
      notif.close();
    };

    return notif;
  } catch (err) {
    console.warn("sendDesktopNotification error:", err);
    return null;
  }
}

let notifPromptTimer = null;

function clearPendingNotificationPrompt() {
  if (notifPromptTimer) {
    clearTimeout(notifPromptTimer);
    notifPromptTimer = null;
  }
  document.querySelectorAll(".notif-permission-toast").forEach(el => el.remove());
}

function checkPromptDesktopNotifications() {
  if (!isDesktopNotificationSupported()) return;
  if (Notification.permission === "default") {
    if (document.querySelector(".notif-permission-toast")) return;
    if (sessionStorage.getItem("notifPromptShown")) return;
    sessionStorage.setItem("notifPromptShown", "1");

    if (notifPromptTimer) {
      clearTimeout(notifPromptTimer);
      notifPromptTimer = null;
    }

    notifPromptTimer = setTimeout(() => {
      notifPromptTimer = null;
      if (!currentUser || !isDesktopNotificationSupported() || Notification.permission !== "default") return;

      let toastContainer = $("notifToastContainer");
      if (!toastContainer) {
        toastContainer = document.createElement("div");
        toastContainer.id = "notifToastContainer";
        toastContainer.className = "notif-toast-container";
        document.body.appendChild(toastContainer);
      }

      if (toastContainer.querySelector(".notif-permission-toast")) return;

      const promptToast = document.createElement("div");
      promptToast.className = "notif-toast notif-permission-toast";
      promptToast.innerHTML = `
        <span style="font-size:24px; flex-shrink:0;">${renderIcon("monitor", 18)}</span>
        <div class="notif-toast-body">
          <div class="notif-toast-header">
            <b>Enable Real-Time Notifications?</b>
          </div>
          <p class="notif-toast-text" style="font-size:12px; margin-top:2px;">Get immediate alerts for attendance, marks &amp; assignments even when closed.</p>
          <div style="margin-top:6px; display:flex; gap:6px;">
            <button type="button" id="enableNotifPromptBtn" class="primary-btn" style="padding:4px 10px; font-size:11px; border-radius:8px;">Enable</button>
            <button type="button" class="notif-toast-close-btn secondary-btn" style="padding:4px 8px; font-size:11px; border-radius:8px;">Not Now</button>
          </div>
        </div>
        <button type="button" class="notif-toast-close" title="Dismiss">&times;</button>
      `;

      const enableBtn = promptToast.querySelector("#enableNotifPromptBtn");
      if (enableBtn) {
        enableBtn.onclick = (e) => {
          e.stopPropagation();
          promptToast.remove();
          subscribeToPushNotifications(true);
        };
      }

      promptToast.querySelectorAll(".notif-toast-close, .notif-toast-close-btn").forEach(b => {
        b.onclick = (e) => {
          e.stopPropagation();
          promptToast.remove();
        };
      });

      toastContainer.appendChild(promptToast);
    }, 1500);
  }
}

function setStudentSidebarCollapsedState(collapsed) {
  const appEl = $("app");
  const collapseBtn = $("sidebarCollapseBtn");
  const isStudent = Boolean(currentUser && currentUser.role === "student");
  const nextCollapsed = Boolean(isStudent && collapsed);
  if (appEl) {
    appEl.classList.toggle("stu-sidebar-collapsed", nextCollapsed);
  }
  if (collapseBtn) {
    collapseBtn.setAttribute("aria-expanded", nextCollapsed ? "false" : "true");
    collapseBtn.setAttribute("aria-label", nextCollapsed ? "Expand sidebar navigation" : "Collapse sidebar navigation");
    collapseBtn.setAttribute("title", nextCollapsed ? "Expand sidebar" : "Collapse sidebar");
    collapseBtn.innerHTML = renderIcon(nextCollapsed ? "panel-left-open" : "panel-left-close", { size: 18 });
  }
  if (isStudent) {
    try {
      localStorage.setItem("cs_student_sidebar_collapsed", nextCollapsed ? "1" : "0");
    } catch (_) {}
  }
}

function setMobileSidebarDrawerOpen(open, options = {}) {
  const sidebar = document.querySelector(".sidebar");
  const sidebarBackdrop = $("sidebarBackdrop");
  const mobileToggle = $("sidebarMobileToggle");
  const nextOpen = Boolean(open);
  if (sidebar) sidebar.classList.toggle("open", nextOpen);
  if (sidebarBackdrop) {
    sidebarBackdrop.classList.toggle("active", nextOpen);
    sidebarBackdrop.setAttribute("aria-hidden", nextOpen ? "false" : "true");
  }
  if (mobileToggle) {
    mobileToggle.setAttribute("aria-expanded", nextOpen ? "true" : "false");
    mobileToggle.setAttribute("aria-label", nextOpen ? "Close navigation menu" : "Open navigation menu");
  }
  const isStudent = Boolean(currentUser && currentUser.role === "student");
  document.body.classList.toggle("stu-drawer-open", nextOpen && isStudent);
  if (!nextOpen && options.restoreFocus && mobileToggle && typeof mobileToggle.focus === "function") {
    mobileToggle.focus();
  }
}

function buildNav() {
  const isStudentRole = Boolean(currentUser && currentUser.role === "student");
  const unreadNotesCount = getUnreadNotesCount();
  const sidebarNav = $("sidebarNav");
  if (!sidebarNav) return;

  if (isStudentRole) {
    const studentNavGroups = [
      {
        label: "OVERVIEW",
        items: [["dashboard", "home", "Dashboard"]]
      },
      {
        label: "ACADEMICS",
        items: [
          ["attendance", "bar-chart-3", "Attendance"],
          ["marks", "trending-up", "Marks"],
          ["assignments", "file-edit", "Assignments"],
          ["notes", "book-open", "Study Notes"]
        ]
      },
      {
        label: "SCHEDULE & CURRICULUM",
        items: [
          ["timetable", "calendar-days", "Timetable"],
          ["syllabus", "book", "Course Syllabus"]
        ]
      },
      {
        label: "ACCOUNT & PROGRESSION",
        items: [
          ["advancement", "award", "Advancement"],
          ["profile", "user", "My Profile"]
        ]
      }
    ];

    sidebarNav.innerHTML = studentNavGroups.map(group => {
      const groupHtml = group.items.map(([id, icon, label]) => {
        const safeId = escapeAttr(id);
        const safeLabel = escapeHtml(label);
        const safeAttrLabel = escapeAttr(label);
        const badgeMarkup = (id === "notes" && unreadNotesCount > 0)
          ? `<span class="nav-badge notes-badge">${unreadNotesCount}</span>`
          : "";
        return `<button type="button" class="nav-item" data-page="${safeId}" title="${safeAttrLabel}" aria-label="${safeAttrLabel}" data-tooltip="${safeAttrLabel}"><span class="stu-nav-icon" aria-hidden="true">${renderIcon(icon, { size: 19 })}</span><span class="stu-nav-label">${safeLabel}</span>${badgeMarkup}</button>`;
      }).join("");
      return `<div class="stu-nav-group" role="group" aria-label="${escapeAttr(group.label)}"><div class="stu-nav-group-label" aria-hidden="true">${escapeHtml(group.label)}</div>${groupHtml}</div>`;
    }).join("");
  } else {
    let items;
    if (currentUser && currentUser.role === "faculty") {
      items = [["dashboard", "home", "Dashboard"], ["profile", "user", "Profile"], ["attendance", "bar-chart-3", "Attendance"], ["marks", "trending-up", "Marks"], ["assignments", "file-edit", "Assignments"], ["notes", "book-open", "Notes"], ["timetable", "calendar-days", "Timetable"]];
    } else {
      const progLabel = currentUser && currentUser.isHeadAdmin ? "Progression & Graduation" : "Lifecycle & Graduation";
      items = [["dashboard", "home", "Dashboard"], ["profile", "user", "Admin Profile"], ["divisions", "school", "Divisions"], ["subjects", "book-open", "Semester Subjects"], ["academicYears", "calendar-range", "Academic Years & Cycles"], ["progression", "trending-up", progLabel], ["students", "users", "Students"], ["faculty", "graduation-cap", "Faculty"], ["timetable", "calendar-days", "Timetable"], ["syllabus", "book-open", "Courses & Syllabus"]];
    }

    sidebarNav.innerHTML = items.map(([id, icon, label]) => {
      let badgeMarkup = "";
      if (id === "notes" && unreadNotesCount > 0) {
        badgeMarkup = `<span class="nav-badge notes-badge">${unreadNotesCount}</span>`;
      }
      return `<button class="nav-item" data-page="${id}"><span>${renderIcon(icon, { size: 20 })}</span><span>${label}</span>${badgeMarkup}</button>`;
    }).join("");
  }

  document.querySelectorAll(".nav-item").forEach(b => b.addEventListener("click", () => navigate(b.dataset.page)));

  const desktopNotifBtn = $("topbarDesktopNotifBtn");
  if (desktopNotifBtn) {
    desktopNotifBtn.onclick = () => handleDesktopNotifButtonClick();
  }
  updateDesktopNotificationUI();

  const topbarAiBtn = $("topbarAiBtn");
  if (topbarAiBtn) {
    topbarAiBtn.classList.toggle("hidden", !isStudentRole);
  }

  const userChip = document.querySelector(".user-chip");
  if (userChip) {
    userChip.style.cursor = "pointer";
    userChip.title = "View Profile";
    userChip.onclick = () => navigate("profile");
  }

  const logoutBtn = $("logoutBtn");
  if (logoutBtn) {
    if (isStudentRole) {
      logoutBtn.innerHTML = `<span class="stu-nav-icon" aria-hidden="true">${renderIcon("log-out", { size: 18 })}</span><span class="stu-logout-label">Logout</span>`;
      logoutBtn.setAttribute("title", "Logout");
      logoutBtn.setAttribute("aria-label", "Logout");
      logoutBtn.setAttribute("data-tooltip", "Logout");
    } else {
      logoutBtn.textContent = "↪ Logout";
      logoutBtn.removeAttribute("title");
      logoutBtn.removeAttribute("aria-label");
      logoutBtn.removeAttribute("data-tooltip");
    }
    logoutBtn.onclick = logout;
  }

  const collapseBtn = $("sidebarCollapseBtn");
  if (collapseBtn) {
    if (isStudentRole) {
      const appEl = $("app");
      setStudentSidebarCollapsedState(Boolean(appEl && appEl.classList.contains("stu-sidebar-collapsed")));
    }
    if (!collapseBtn.dataset.bound) {
      collapseBtn.dataset.bound = "1";
      collapseBtn.onclick = () => {
        const appEl = $("app");
        const currentlyCollapsed = Boolean(appEl && appEl.classList.contains("stu-sidebar-collapsed"));
        setStudentSidebarCollapsedState(!currentlyCollapsed);
      };
    }
  }

  const mobileToggle = $("sidebarMobileToggle");
  const sidebar = document.querySelector(".sidebar");
  const sidebarBackdrop = $("sidebarBackdrop");

  if (mobileToggle && !mobileToggle.dataset.bound) {
    mobileToggle.dataset.bound = "1";
    mobileToggle.onclick = () => {
      const isOpen = Boolean(sidebar && sidebar.classList.contains("open"));
      setMobileSidebarDrawerOpen(!isOpen);
    };
  }

  if (sidebarBackdrop && !sidebarBackdrop.dataset.bound) {
    sidebarBackdrop.dataset.bound = "1";
    sidebarBackdrop.onclick = () => {
      setMobileSidebarDrawerOpen(false);
    };
  }

  if (typeof window !== "undefined" && !window.__csDrawerEventsBound) {
    window.__csDrawerEventsBound = true;
    document.addEventListener("keydown", e => {
      if (e.key !== "Escape") return;
      const activeSidebar = document.querySelector(".sidebar.open");
      if (!activeSidebar) return;
      const openModal = document.querySelector(".ai-modal:not(.hidden), .modal-backdrop:not(.hidden), #signupModal:not(.hidden), .schedule-modal-backdrop:not(.hidden)");
      if (openModal) return;
      setMobileSidebarDrawerOpen(false, { restoreFocus: true });
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 900 && document.querySelector(".sidebar.open")) {
        setMobileSidebarDrawerOpen(false);
      }
    });
  }

  updateNotesBadges();
}

function getRouteFromHash() {
  const hash = window.location.hash.replace(/^#\/?/, "").trim().toLowerCase();
  if (hash === "chat" || hash === "notices") return "dashboard";
  if (hash) {
    const matchedKey = Object.keys(pages).find(k => k.toLowerCase() === hash);
    if (matchedKey) return matchedKey;
  }
  return "dashboard";
}

function navigate(page, updateHash = true) {
  if (!pages[page]) page = "dashboard";
  currentPage = page;
  if (updateHash && window.location.hash.replace(/^#\/?/, "") !== page) {
    window.location.hash = page;
  }

  // Close mobile sidebar if open
  const sidebar = document.querySelector(".sidebar");
  const sidebarBackdrop = $("sidebarBackdrop");
  const mobileToggle = $("sidebarMobileToggle");
  if (sidebar) sidebar.classList.remove("open");
  if (sidebarBackdrop) {
    sidebarBackdrop.classList.remove("active");
    sidebarBackdrop.setAttribute("aria-hidden", "true");
  }
  if (mobileToggle) {
    mobileToggle.setAttribute("aria-expanded", "false");
    mobileToggle.setAttribute("aria-label", "Open navigation menu");
  }
  document.body.classList.remove("stu-drawer-open");

  // Self-healing check: guarantee sidebar buttons exist in all portals
  const sidebarNav = $("sidebarNav");
  if (sidebarNav && sidebarNav.children.length === 0 && currentUser) {
    buildNav();
  }

  document.querySelectorAll(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.page === page));
  const isStudentNav = Boolean(currentUser && currentUser.role === "student");
  const titles = {
    dashboard: "Dashboard",
    profile: (currentUser && currentUser.role === "admin") ? "Admin Profile & Credentials" : "My Profile",
    advancement: isStudentNav ? "Advancement" : "Semester Advancement & History",
    attendance: "Attendance",
    marks: "Marks",
    assignments: "Assignments",
    notes: isStudentNav ? "Study Notes" : "Subject Notes",
    timetable: "Timetable",
    students: "Students",
    progression: (currentUser && currentUser.isHeadAdmin) ? "Semester Advancement & Graduation" : "Student Lifecycle & Graduation",
    faculty: "Faculty",
    subjects: "Semester-wise Subjects",
    divisions: "Class Divisions Management",
    academicYears: "Academic Years & Institutional Cycles",
    syllabus: isStudentNav ? "Course Syllabus" : ((currentUser && currentUser.role === "admin") ? "Courses & Syllabus Management" : "Courses & Syllabus")
  };
  const contentEl = $("content");
  if (contentEl) contentEl.classList.remove("cs-stable-update");
  $("pageEyebrow").textContent = roleLabel(currentUser ? currentUser.role : "", currentUser ? currentUser.subject : "");
  $("pageTitle").textContent = titles[page] || "Dashboard";
  $("content").innerHTML = pages[page] ? pages[page]() : pages.dashboard();
  updateFacultySubjectSwitcher();
  initPage(page);

  window.scrollTo({ top: 0, behavior: "smooth" });
}

window.addEventListener("hashchange", () => {
  if (currentUser && $("app") && !$("app").classList.contains("hidden")) {
    const targetRoute = getRouteFromHash();
    if (targetRoute !== currentPage) {
      navigate(targetRoute, false);
    }
  }
});

function render(options = {}) {
  const opts = (options && typeof options === "object") ? options : {};
  const skipBackgroundHydrate = Boolean(opts.skipBackgroundHydrate);
  const preserveMotion = Boolean(opts.preserveMotion);
  if (currentUser && currentPage && pages[currentPage]) {
    if (typeof isUniversalSyncInProgress !== "undefined" && isUniversalSyncInProgress && (currentPage === "progression" || currentPage === "advancement")) {
      return;
    }
    const sidebarNav = $("sidebarNav");
    if (sidebarNav && sidebarNav.children.length === 0) {
      buildNav();
    }
    const nextEyebrow = roleLabel(currentUser ? currentUser.role : "", currentUser ? currentUser.subject : "");
    const eyebrowEl = $("pageEyebrow");
    if (eyebrowEl && eyebrowEl.textContent !== nextEyebrow) {
      eyebrowEl.textContent = nextEyebrow;
    }
    const contentEl = $("content");
    if (contentEl) {
      contentEl.classList.toggle("cs-stable-update", preserveMotion);
      contentEl.innerHTML = pages[currentPage]();
    }
    updateFacultySubjectSwitcher();
    initPage(currentPage, { skipBackgroundHydrate });
  }
}

function initPage(page, options = {}) {
  const opts = (options && typeof options === "object") ? options : {};
  const skipBackgroundHydrate = Boolean(opts.skipBackgroundHydrate);
  if (page === "dashboard" && currentUser && currentUser.role === "student") {
    initStudentDashboardPage();
  }
  if (page === "dashboard" && currentUser && currentUser.role === "admin") {
    initAdminDashboardPage();
  }
  if (page === "dashboard" && currentUser && currentUser.role === "faculty") {
    initFacultyDashboardPage({ skipScheduleSync: skipBackgroundHydrate });
    if (!skipBackgroundHydrate) {
      hydrateUsersFromServer({ skipRender: true }).then((result) => {
        if (result && result.changed && currentPage === "dashboard" && currentUser && currentUser.role === "faculty") {
          render({ skipBackgroundHydrate: true, preserveMotion: true });
        }
      }).catch(e => console.warn("Background faculty dashboard hydration failed:", e));
    }
  }
  if (page === "profile") initProfilePage();
  if (page === "attendance") initAttendancePage();
  if (page === "marks") initMarksPage();
  if (page === "assignments") initAssignmentsPage();
  if (page === "notes") initNotesPage();
  if (page === "timetable") initTimetablePage();
  if (page === "subjects") initAdminSubjectsPage();
  if (page === "divisions") initAdminDivisionsPage();
  if (page === "academicYears") initAcademicYearsPage();
  if (page === "advancement") initStudentAdvancementPage();
  if (page === "progression") initAdminProgressionPage();
  if (page === "students") {
    initAdminUserManagement("student");
    if (!skipBackgroundHydrate) {
      hydrateUsersFromServer({ skipRender: true }).then((result) => {
        if (result && result.changed && currentPage === "students" && !isUserInteractingInsideContent()) {
          render({ skipBackgroundHydrate: true, preserveMotion: true });
        }
      }).catch(e => console.warn("Background student list hydration failed:", e));
    }
  }
  if (page === "faculty") {
    initAdminUserManagement("faculty");
    if (currentUser && currentUser.role === "admin" && !skipBackgroundHydrate) {
      loadAdminFacultyRegistrations();
      hydrateUsersFromServer({ skipRender: true }).then((result) => {
        if (result && result.changed && currentPage === "faculty" && !isUserInteractingInsideContent()) {
          render({ skipBackgroundHydrate: true, preserveMotion: true });
        }
      }).catch(e => console.warn("Background faculty list hydration failed:", e));
    }
  }
  if (page === "syllabus") {
    initSyllabusPage();
  }
}

const CLIENT_CANONICAL_SUBJECT_ALIASES = {
  java: ["java", "core java"],
  javalab: ["javalab", "java lab"],
  python: ["python", "python programming"],
  pythonlab: ["pythonlab", "python lab"],
  cloud: ["cloud", "cloud computing"],
  cloudlab: ["cloudlab", "cloud lab"],
  os: ["os", "operating system", "operating systems"],
  oslab: ["oslab", "os lab"],
  ost: ["ost", "open source tool", "open source tools"],
  ds: ["ds", "data structure", "data structures"],
  dslab: ["dslab", "ds lab"],
  advjava: ["advjava", "advance java", "advanced java", "adv java", "adv.java"],
  advjavalab: ["advjavalab", "advance java lab", "adv java lab", "adv.java lab"],
  cn: ["cn", "computer networks", "computer network"],
  cnlab: ["cnlab", "cn lab"],
  webtech: ["webtech", "web technology", "web technologies"],
  weblab: ["weblab", "web lab"],
  ai: ["ai", "artificial intelligence"],
  ailab: ["ailab", "ai lab"],
  ml: ["ml", "machine learning"],
  mllab: ["mllab", "ml lab"],
  iot: ["iot", "internet of things"],
  iotlab: ["iotlab", "iot lab"],
  cprog: ["cprog", "c programming", "programming in c"],
  clab: ["clab", "c lab"],
  dbms: ["dbms", "database management system", "database management systems"],
  dbmslab: ["dbmslab", "dbms lab"],
  nsm: ["nsm", "numerical & statistical methods", "numerical and statistical methods"],
  nsmlab: ["nsmlab", "nsm lab"]
};

function resolveClientSubjectCanonicalKey(value) {
  const clean = String(value || "").trim().toLowerCase().replace(/[\s_.-]+/g, "");
  if (!clean) return "";

  for (const [key, aliases] of Object.entries(CLIENT_CANONICAL_SUBJECT_ALIASES)) {
    if (clean === key || aliases.some(a => a.replace(/[\s_.-]+/g, "") === clean)) {
      return key;
    }
  }

  const catalogMatch = (typeof SUBJECTS !== "undefined" ? SUBJECTS : []).find(s => {
    const idClean = String(s.id || "").trim().toLowerCase().replace(/[\s_.-]+/g, "");
    const nameClean = String(s.name || "").trim().toLowerCase().replace(/[\s_.-]+/g, "");
    const shortClean = String(s.short || "").trim().toLowerCase().replace(/[\s_.-]+/g, "");
    return clean === idClean || clean === nameClean || clean === shortClean;
  });
  return catalogMatch ? String(catalogMatch.id || "").trim().toLowerCase().replace(/[\s_.-]+/g, "") : clean;
}

function isSameClientSubject(subA, subB) {
  if (!subA || !subB) return false;
  return resolveClientSubjectCanonicalKey(subA) === resolveClientSubjectCanonicalKey(subB);
}

function resolveClientTimetableDefaultDivision(semester, preferredSubjectId = "") {
  const semYr = typeof getCourseYearForSemester === "function" ? getCourseYearForSemester(semester) : "2025-2026";
  const available = typeof getAvailableDivisions === "function" ? getAvailableDivisions(semYr) : ["Div A", "Div B"];
  if (!currentUser || currentUser.role !== "faculty") {
    return available[0] || "Div A";
  }

  const semSubjects = getFacultyEligibleSubjects(currentUser).filter(s => (s.semester || getSemesterForSubject(s.id)) === semester);
  const targetSubId = preferredSubjectId || (semSubjects[0] && semSubjects[0].id) || currentUser.subject || "";
  const rawRule = targetSubId ? getFacultySubjectDivision(currentUser, targetSubId) : (currentUser.division || "");
  if (!rawRule || /^(all|both|all divisions|both divisions)$/i.test(String(rawRule).trim())) {
    return available[0] || "Div A";
  }
  const tokens = String(rawRule).split(/[,&+/]/).map(t => t.trim()).filter(Boolean);
  const matched = available.find(d => tokens.some(t => d.toLowerCase() === t.toLowerCase()));
  return matched || available[0] || "Div A";
}

function invalidateFacultyDashboardScheduleCache() {
  window._facultyDashboardSchedule = {
    academicYear: "",
    entries: [],
    loading: false,
    loaded: false,
    error: "",
    message: ""
  };
}

async function syncFacultyDashboardTimetableFromServer(forceReload = false) {
  if (!currentUser || currentUser.role !== "faculty") return;
  const state = window._facultyDashboardSchedule || { academicYear: "", entries: [], loading: false, loaded: false, error: "", message: "" };
  let activeYear = typeof getActiveOperationalAcademicYear === "function" ? getActiveOperationalAcademicYear() : "";

  if (!forceReload && state.loading) return;
  if (!forceReload && state.loaded && (typeof areAcademicYearsEqual === "function" ? areAcademicYearsEqual(state.academicYear, activeYear) : state.academicYear === activeYear)) return;

  const prevSig = JSON.stringify({
    academicYear: state.academicYear || "",
    entries: Array.isArray(state.entries) ? state.entries : [],
    loaded: Boolean(state.loaded),
    error: state.error || "",
    message: state.message || ""
  });

  window._facultyDashboardSchedule = { ...state, loading: true, error: "" };

  try {
    if (!activeYear && typeof fetchAcademicYearsData === "function") {
      await fetchAcademicYearsData();
      activeYear = typeof getActiveOperationalAcademicYear === "function" ? getActiveOperationalAcademicYear() : "";
    }

    if (!activeYear) {
      window._facultyDashboardSchedule = {
        academicYear: "",
        entries: [],
        loading: false,
        loaded: true,
        error: "",
        message: "No active academic year is configured."
      };
      return;
    }

    const res = await apiRequest(`/api/timetable/faculty-view?academicYear=${encodeURIComponent(activeYear)}`);
    if (!res || !res.success) {
      const errMsg = typeof formatScopedApiError === "function"
        ? formatScopedApiError(res, "Unable to load authoritative teaching schedule.")
        : ((res && res.message) || "Unable to load authoritative teaching schedule.");
      window._facultyDashboardSchedule = {
        academicYear: activeYear,
        entries: [],
        loading: false,
        loaded: true,
        error: errMsg,
        message: ""
      };
      return;
    }

    const entries = (Array.isArray(res.facultyView) ? res.facultyView : []).map(item => {
      const divList = Array.isArray(item.divisions) ? item.divisions.filter(Boolean) : [];
      return {
        subject: item.assignedSubject || item.subject,
        subjectLabel: item.subject,
        semester: item.semester || "",
        academicYear: item.academicYear || res.academicYear || activeYear,
        day: item.day || "",
        time: item.time || "",
        divisions: divList,
        division: item.divisionLabel || (divList.length ? divList.join(" + ") : "Div A")
      };
    });

    window._facultyDashboardSchedule = {
      academicYear: res.academicYear || activeYear,
      entries,
      loading: false,
      loaded: true,
      error: "",
      message: res.message || ""
    };
  } catch (err) {
    console.error("Failed to sync faculty dashboard timetable:", err);
    window._facultyDashboardSchedule = {
      academicYear: activeYear,
      entries: [],
      loading: false,
      loaded: true,
      error: (err && err.message) || "Unable to load authoritative teaching schedule.",
      message: ""
    };
  } finally {
    const nextState = window._facultyDashboardSchedule || {};
    const nextSig = JSON.stringify({
      academicYear: nextState.academicYear || "",
      entries: Array.isArray(nextState.entries) ? nextState.entries : [],
      loaded: Boolean(nextState.loaded),
      error: nextState.error || "",
      message: nextState.message || ""
    });
    if (nextSig !== prevSig && currentPage === "dashboard" && currentUser && currentUser.role === "faculty") {
      render({ skipBackgroundHydrate: true, preserveMotion: true });
    }
  }
}

function initStudentDashboardPage() {
  if (!currentUser || currentUser.role !== "student" || !window.CampusSphereCharts) return;
  const visibleSubjects = getSubjectsForStudent(currentUser);
  const record = getStudentRecord(currentUser.username);
  const attRows = visibleSubjects
    .map(s => {
      const sum = getSubjectClassesSummary(currentUser.username, s.id);
      return sum && sum.hasData
        ? {
            short: s.short || s.name,
            name: s.name,
            pct: Math.round(sum.overallPct),
            attended: typeof sum.classesAttended === "number" ? sum.classesAttended : undefined,
            taken: typeof sum.classesTaken === "number" ? sum.classesTaken : undefined
          }
        : null;
    })
    .filter(Boolean);
  const marksRows = visibleSubjects
    .map(s => {
      const cie = computeCieMarkSummary(record.marks[s.id], s.id);
      if (!cie || !cie.hasMarks) return null;
      return {
        short: s.short || s.name,
        name: s.name,
        tot: Number(cie.total || 0),
        max: Number(cie.totMax || 50),
        pct: typeof cie.pct === "number" ? cie.pct : undefined,
        display: cie.display
      };
    })
    .filter(Boolean);

  if (attRows.length && document.getElementById("studentDashboardAttChart")) {
    window.CampusSphereCharts.renderAttendanceChart("studentDashboardAttChart", attRows);
  }
  if (marksRows.length && document.getElementById("studentDashboardMarksChart")) {
    window.CampusSphereCharts.renderMarksChart("studentDashboardMarksChart", marksRows);
  }
}

function initAdminDashboardPage() {
  if (!currentUser || currentUser.role !== "admin" || !window.CampusSphereCharts) return;
  const semesters = ["1st Semester", "2nd Semester", "3rd Semester", "4th Semester", "5th Semester", "6th Semester"];
  const subjectsSource = (ACADEMIC && ACADEMIC.subjects && ACADEMIC.subjects.length) ? ACADEMIC.subjects : SUBJECTS;
  const studentList = (USERS && Array.isArray(USERS.student)) ? USERS.student : [];

  const semStudentRows = semesters.map((sem, idx) => ({
    label: `Sem ${idx + 1}`,
    count: studentList.filter(stu => {
      if (!stu) return false;
      const pl = getEffectiveStudentDisplayPlacement(stu);
      return pl && pl.semester === sem;
    }).length
  }));

  const semSubjectRows = semesters.map((sem, idx) => {
    const subs = subjectsSource.filter(s => s.semester === sem);
    const theory = subs.filter(s => !isLabSubject(s)).length;
    const labs = subs.filter(s => isLabSubject(s)).length;
    return { label: `Sem ${idx + 1}`, theory, labs };
  });

  const divCountsMap = new Map();
  getAvailableDivisions().forEach(d => divCountsMap.set(d, 0));
  studentList.forEach(stu => {
    if (!stu) return;
    const pl = getEffectiveStudentDisplayPlacement(stu);
    const divName = (pl && pl.division) ? pl.division : "Unassigned";
    divCountsMap.set(divName, (divCountsMap.get(divName) || 0) + 1);
  });
  const divisionRows = Array.from(divCountsMap.entries())
    .map(([label, count]) => ({ label, count }))
    .filter(r => r.count > 0);

  if (studentList.length && document.getElementById("adminDashboardStudentsChart")) {
    window.CampusSphereCharts.renderAdminStudentsChart("adminDashboardStudentsChart", semStudentRows);
  }
  if (subjectsSource.length && document.getElementById("adminDashboardSubjectsChart")) {
    window.CampusSphereCharts.renderAdminSubjectsChart("adminDashboardSubjectsChart", semSubjectRows);
  }
  if (divisionRows.length && document.getElementById("adminDashboardDivisionChart")) {
    window.CampusSphereCharts.renderAdminDivisionChart("adminDashboardDivisionChart", divisionRows);
  }
}

function initFacultyDashboardCharts() {
  if (!currentUser || currentUser.role !== "faculty" || !window.CampusSphereCharts) return;
  const allFacultySubjects = getFacultyEligibleSubjects(currentUser);
  if (!allFacultySubjects.length) return;
  const activeDashYear = getActiveOperationalAcademicYear();
  const classRows = allFacultySubjects.map(s => {
    const sDiv = getFacultySubjectDivision(currentUser, s.id);
    const students = getStudentsForSubject(s.id, sDiv).length;
    const assignments = (ACADEMIC && Array.isArray(ACADEMIC.assignments)) ? countDistinctAssignments(ACADEMIC.assignments, [s.id], activeDashYear) : 0;
    const notes = (ACADEMIC && Array.isArray(ACADEMIC.notes)) ? ACADEMIC.notes.filter(n => n && n.subject === s.id && (!activeDashYear || !n.academicYear || (typeof areAcademicYearsEqual === "function" ? areAcademicYearsEqual(n.academicYear, activeDashYear) : n.academicYear === activeDashYear))).length : 0;
    return { label: s.short || s.name, students, assignments, notes };
  });

  if (document.getElementById("facultyDashboardEnrollChart")) {
    window.CampusSphereCharts.renderFacultyEnrollmentChart("facultyDashboardEnrollChart", classRows);
  }
  if (document.getElementById("facultyDashboardResourcesChart")) {
    window.CampusSphereCharts.renderFacultyResourcesChart("facultyDashboardResourcesChart", classRows);
  }
}

function initFacultyDashboardPage(options = {}) {
  const opts = (options && typeof options === "object") ? options : {};
  const btn = $("openFacultyEditProfileBtn");
  if (btn) {
    btn.onclick = () => {
      openFacultyEditProfileModal();
    };
  }
  document.querySelectorAll(".nav-action-btn").forEach(b => {
    if (b.dataset.navBound === "true") return;
    b.dataset.navBound = "true";
    b.addEventListener("click", () => {
      const target = b.dataset.navTarget;
      if (target) navigate(target);
    });
  });
  initFacultyDashboardCharts();
  if (!opts.skipScheduleSync) {
    syncFacultyDashboardTimetableFromServer();
  }
}


function initProfilePage() {
  if (currentUser && currentUser.role === "admin") {
    initAdminProfilePage();
    return;
  }
  if (currentUser && currentUser.role === "student") {
    initStudentProfilePage();
    return;
  }
  if (currentUser && currentUser.role === "faculty") {
    initFacultyProfilePage();
    return;
  }
}

function initStudentProfilePage() {
  const form = $("studentProfileForm");
  const credentialsCard = $("studentCredentialsCard");
  const openBtn = $("openStudentCredentialsBtn");
  const closeBtn = $("closeStudentCredentialsBtn");
  const cancelBtn = $("studentCancelBtn");

  if (!form) return;

  bindCredentialsPhotoEvents();

  let feedbackTimer = null;
  const feedbackEl = $("studentProfileFeedback");
  const showFeedback = (msg, type = "success", autoHideMs = null) => {
    if (!feedbackEl) return;
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackEl.textContent = msg;
    feedbackEl.className = `message ${type}`;
    feedbackEl.style.display = "block";
    feedbackEl.scrollIntoView({ behavior: "smooth", block: "nearest" });

    if (autoHideMs) {
      feedbackTimer = setTimeout(() => {
        feedbackEl.style.display = "none";
        feedbackEl.textContent = "";
      }, autoHideMs);
    }
  };
  const hideFeedback = () => {
    if (feedbackTimer) clearTimeout(feedbackTimer);
    if (feedbackEl) feedbackEl.style.display = "none";
  };

  // Bind password eye toggles in Student Profile form
  document.querySelectorAll(".student-eye-toggle").forEach(btn => {
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.target;
      const targetInput = $(targetId);
      if (!targetInput) return;
      const visible = targetInput.type === "password";
      targetInput.type = visible ? "text" : "password";
      btn.classList.toggle("is-visible", visible);
      btn.innerHTML = visible ? eyeClosedSVG : eyeOpenSVG;
      btn.setAttribute("aria-label", visible ? "Hide password" : "Show password");
      btn.setAttribute("title", visible ? "Hide password" : "Show password");
    });
  });

  const studentBtn = $("openEditProfileBtn");
  if (studentBtn) {
    studentBtn.addEventListener("click", openEditProfileModal);
  }

  const resetStudentFormValues = () => {
    if ($("studentProfileName")) $("studentProfileName").value = currentUser.name || "";
    if ($("studentProfileUsername")) $("studentProfileUsername").value = currentUser.username || "";
    if ($("studentProfileEmail")) $("studentProfileEmail").value = currentUser.email || "";
    if ($("studentCurrentPassword")) $("studentCurrentPassword").value = "";
    if ($("studentNewPassword")) $("studentNewPassword").value = "";
    if ($("studentConfirmPassword")) $("studentConfirmPassword").value = "";
    setPendingProfilePic(currentUser.profilePic || "");
  };

  const openStudentCredentials = () => {
    if (credentialsCard) {
      setPendingProfilePic(currentUser.profilePic || "");
      credentialsCard.classList.remove("hidden");
      credentialsCard.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => {
        if ($("studentProfileName")) $("studentProfileName").focus();
      }, 150);
    }
  };

  const closeStudentCredentials = () => {
    resetStudentFormValues();
    hideFeedback();
    if (credentialsCard) {
      credentialsCard.classList.add("hidden");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  if (openBtn) openBtn.addEventListener("click", openStudentCredentials);
  if (closeBtn) closeBtn.addEventListener("click", closeStudentCredentials);
  if (cancelBtn) cancelBtn.addEventListener("click", closeStudentCredentials);

  const statusEl = document.getElementById("profileStatusMessage");
  if (statusEl) {
    setTimeout(() => {
      statusEl.remove();
      clearProfileStatusMessage();
    }, 1500);
  }

  form.addEventListener("submit", async e => {
    e.preventDefault();
    hideFeedback();

    const name = $("studentProfileName").value.trim();
    const username = $("studentProfileUsername").value.trim();
    const email = $("studentProfileEmail").value.trim().toLowerCase();
    const currentPassword = $("studentCurrentPassword") ? $("studentCurrentPassword").value : "";
    const newPassword = $("studentNewPassword") ? $("studentNewPassword").value : "";
    const confirmPassword = $("studentConfirmPassword") ? $("studentConfirmPassword").value : "";
    const submitBtn = $("studentSaveProfileBtn");

    if (!name) {
      showFeedback("Full Name is required.", "error");
      $("studentProfileName").focus();
      return;
    }

    if (!/^[A-Za-z0-9_.-]{4,30}$/.test(username)) {
      showFeedback("Username must be 4–30 letters, numbers, dot, dash or underscore.", "error");
      $("studentProfileUsername").focus();
      return;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showFeedback("Please enter a valid email address.", "error");
      $("studentProfileEmail").focus();
      return;
    }

    if (newPassword || confirmPassword || currentPassword) {
      if (!currentPassword) {
        showFeedback("Please enter your current password to change password.", "error");
        if ($("studentCurrentPassword")) $("studentCurrentPassword").focus();
        return;
      }
      if (!newPassword) {
        showFeedback("Please enter your new password.", "error");
        if ($("studentNewPassword")) $("studentNewPassword").focus();
        return;
      }
      const pwdCheck = validatePasswordStrength(newPassword);
      if (pwdCheck) {
        showFeedback(pwdCheck, "error");
        if ($("studentNewPassword")) $("studentNewPassword").focus();
        return;
      }
      if (newPassword !== confirmPassword) {
        showFeedback("New password and confirm password do not match.", "error");
        if ($("studentConfirmPassword")) $("studentConfirmPassword").focus();
        return;
      }
    }

    const oldUsername = currentUser.username;
    const isUsernameChanged = username.toLowerCase() !== oldUsername.toLowerCase();

    // Check duplicate username conflicts across all user roles
    if (isUsernameChanged) {
      const usernameConflict = (USERS.student || []).some(u => (u.id !== currentUser.id && u.username.toLowerCase() !== oldUsername.toLowerCase()) && u.username.toLowerCase() === username.toLowerCase()) ||
        (USERS.faculty || []).some(u => u.username.toLowerCase() === username.toLowerCase()) ||
        (USERS.admin || []).some(u => u.username.toLowerCase() === username.toLowerCase());

      if (usernameConflict) {
        showFeedback("That username is already taken by another account.", "error");
        $("studentProfileUsername").focus();
        return;
      }
    }

    // Check duplicate email conflicts
    if (email) {
      const emailConflict = (USERS.student || []).some(u => (u.id !== currentUser.id && u.username.toLowerCase() !== oldUsername.toLowerCase()) && (u.email || "").toLowerCase() === email) ||
        (USERS.faculty || []).some(u => (u.email || "").toLowerCase() === email) ||
        (USERS.admin || []).some(u => (u.email || "").toLowerCase() === email);

      if (emailConflict) {
        showFeedback("That email address is already in use by another account.", "error");
        $("studentProfileEmail").focus();
        return;
      }
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<span>${renderIcon("hourglass", 18)} Saving Changes...</span>`;
    }

    try {
      const payload = {
        id: currentUser.id,
        name,
        newUsername: username,
        email,
        profilePic: pendingProfilePic
      };
      if (newPassword) {
        payload.password = newPassword;
        payload.currentPassword = currentPassword;
      }

      const updated = await updateUserOnServer("student", oldUsername, payload);

      if (isUsernameChanged) {
        renameStudentAcademicData(oldUsername, username);
      }

      // Update current user session state
      currentUser.id = updated?.id || currentUser.id;
      currentUser.name = updated?.name || name;
      currentUser.username = updated?.username || username;
      currentUser.email = updated?.email !== undefined ? updated.email : email;
      currentUser.profilePic = updated?.profilePic !== undefined ? updated.profilePic : pendingProfilePic;

      // Update USERS.student in local storage state
      if (!Array.isArray(USERS.student)) USERS.student = [];
      const studentIndex = USERS.student.findIndex(u => (u.id && currentUser.id && u.id === currentUser.id) || u.username.toLowerCase() === oldUsername.toLowerCase());
      if (studentIndex >= 0) {
        USERS.student[studentIndex] = {
          ...USERS.student[studentIndex],
          name: currentUser.name,
          username: currentUser.username,
          email: currentUser.email,
          profilePic: currentUser.profilePic
        };
      }

      saveUsers();
      saveAcademicData();

      // Update topbar UI and profile avatar
      if ($("userName")) $("userName").textContent = currentUser.name;
      updateUserAvatarUI();
      document.querySelectorAll(".profile-picture-img, #credentialsPreviewImg").forEach(img => {
        img.src = getProfilePicUrl(currentUser);
      });

      // Clear password inputs
      if ($("studentCurrentPassword")) $("studentCurrentPassword").value = "";
      if ($("studentNewPassword")) $("studentNewPassword").value = "";
      if ($("studentConfirmPassword")) $("studentConfirmPassword").value = "";

      setProfileStatusMessage(
        `Profile, photo & username (@${currentUser.username}) updated successfully!`,
        "success"
      );
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      showFeedback(err.message || "Failed to update profile.", "error");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = `<span>${renderIcon("save", 18)} Update Profile & Credentials</span>`;
      }
    }
  });
}

function initFacultyProfilePage() {
  const form = $("facultyProfileForm");
  const credentialsCard = $("facultyCredentialsCard");
  const openBtn = $("openFacultyCredentialsBtn");
  const closeBtn = $("closeFacultyCredentialsBtn");
  const cancelBtn = $("facultyCancelBtn");

  if (!form) return;

  bindCredentialsPhotoEvents();

  const statusEl = document.getElementById("profileStatusMessage");
  if (statusEl) {
    setTimeout(() => {
      statusEl.remove();
      clearProfileStatusMessage();
    }, 2500);
  }

  let feedbackTimer = null;
  const feedbackEl = $("facultyProfileFeedback");
  const showFeedback = (msg, type = "success", autoHideMs = null) => {
    if (!feedbackEl) return;
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackEl.textContent = msg;
    feedbackEl.className = `message ${type}`;
    feedbackEl.style.display = "block";
    feedbackEl.scrollIntoView({ behavior: "smooth", block: "nearest" });

    if (autoHideMs) {
      feedbackTimer = setTimeout(() => {
        feedbackEl.style.display = "none";
        feedbackEl.textContent = "";
      }, autoHideMs);
    }
  };
  const hideFeedback = () => {
    if (feedbackTimer) clearTimeout(feedbackTimer);
    if (feedbackEl) feedbackEl.style.display = "none";
  };

  // Bind password eye toggles in Faculty Profile form
  document.querySelectorAll(".faculty-eye-toggle").forEach(btn => {
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.target;
      const targetInput = $(targetId);
      if (!targetInput) return;
      const visible = targetInput.type === "password";
      targetInput.type = visible ? "text" : "password";
      btn.classList.toggle("is-visible", visible);
      btn.innerHTML = visible ? eyeClosedSVG : eyeOpenSVG;
      btn.setAttribute("aria-label", visible ? "Hide password" : "Show password");
      btn.setAttribute("title", visible ? "Hide password" : "Show password");
    });
  });

  const resetFacultyFormValues = () => {
    if ($("facultyProfileName")) $("facultyProfileName").value = currentUser.name || "";
    if ($("facultyProfileUsername")) $("facultyProfileUsername").value = currentUser.username || "";
    if ($("facultyProfileEmail")) $("facultyProfileEmail").value = currentUser.email || "";
    if ($("facultyProfileDepartment")) $("facultyProfileDepartment").value = currentUser.department || "Department of Computer Science & Applications";
    if ($("facultyProfileDivision")) {
      const currentDiv = currentUser.division || "Both Divisions";
      $("facultyProfileDivision").value = (currentDiv === "All Divisions") ? "Both Divisions" : currentDiv;
    }
    if ($("facultyCurrentPassword")) $("facultyCurrentPassword").value = "";
    if ($("facultyAuthUsername")) $("facultyAuthUsername").value = "";
    if ($("facultyNewPassword")) $("facultyNewPassword").value = "";
    if ($("facultyConfirmPassword")) $("facultyConfirmPassword").value = "";
    setPendingProfilePic(currentUser.profilePic || "");
  };

  const openCredentialsSection = () => {
    if (credentialsCard) {
      resetFacultyFormValues();
      setPendingProfilePic(currentUser.profilePic || "");
      credentialsCard.classList.remove("hidden");
      credentialsCard.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => {
        if ($("facultyProfileName")) $("facultyProfileName").focus();
      }, 150);
    }
  };

  const closeCredentialsSection = () => {
    resetFacultyFormValues();
    hideFeedback();
    if (credentialsCard) {
      credentialsCard.classList.add("hidden");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  if (openBtn) openBtn.addEventListener("click", openCredentialsSection);
  if (closeBtn) closeBtn.addEventListener("click", closeCredentialsSection);
  if (cancelBtn) cancelBtn.addEventListener("click", closeCredentialsSection);

  form.addEventListener("submit", async e => {
    e.preventDefault();
    hideFeedback();

    const name = $("facultyProfileName").value.trim();
    const username = $("facultyProfileUsername").value.trim();
    const email = $("facultyProfileEmail").value.trim().toLowerCase();
    const department = $("facultyProfileDepartment") ? $("facultyProfileDepartment").value.trim() : "";
    const currentPassword = $("facultyCurrentPassword") ? $("facultyCurrentPassword").value : ($("facultyAuthUsername") ? $("facultyAuthUsername").value.trim() : "");
    const newPassword = $("facultyNewPassword") ? $("facultyNewPassword").value : "";
    const confirmPassword = $("facultyConfirmPassword") ? $("facultyConfirmPassword").value : "";
    const submitBtn = $("facultySaveProfileBtn");

    if (!name) {
      showFeedback("Full Name is required.", "error");
      $("facultyProfileName").focus();
      return;
    }

    if (!/^[A-Za-z0-9_.-]{4,30}$/.test(username)) {
      showFeedback("Username must be 4–30 letters, numbers, dot, dash or underscore.", "error");
      $("facultyProfileUsername").focus();
      return;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showFeedback("Please enter a valid email address.", "error");
      $("facultyProfileEmail").focus();
      return;
    }

    if (newPassword || confirmPassword || currentPassword) {
      if (!currentPassword) {
        showFeedback("Please enter your current password to change password.", "error");
        if ($("facultyCurrentPassword")) $("facultyCurrentPassword").focus();
        else if ($("facultyAuthUsername")) $("facultyAuthUsername").focus();
        return;
      }
      if (!newPassword) {
        showFeedback("Please enter your new password.", "error");
        if ($("facultyNewPassword")) $("facultyNewPassword").focus();
        return;
      }
      const pwdCheck = validatePasswordStrength(newPassword);
      if (pwdCheck) {
        showFeedback(pwdCheck, "error");
        if ($("facultyNewPassword")) $("facultyNewPassword").focus();
        return;
      }
      if (newPassword !== confirmPassword) {
        showFeedback("New password and confirm password do not match.", "error");
        if ($("facultyConfirmPassword")) $("facultyConfirmPassword").focus();
        return;
      }
    }

    const oldUsername = currentUser.username;
    const isUsernameChanged = username.toLowerCase() !== oldUsername.toLowerCase();

    // Check duplicate username conflicts across all user roles
    if (isUsernameChanged) {
      const usernameConflict = (USERS.student || []).some(u => u.username.toLowerCase() === username.toLowerCase()) ||
        (USERS.faculty || []).some(u => (u.id !== currentUser.id && u.username.toLowerCase() !== oldUsername.toLowerCase()) && u.username.toLowerCase() === username.toLowerCase()) ||
        (USERS.admin || []).some(u => u.username.toLowerCase() === username.toLowerCase());

      if (usernameConflict) {
        showFeedback("That username is already taken by another account.", "error");
        $("facultyProfileUsername").focus();
        return;
      }
    }

    // Check duplicate email conflicts
    if (email) {
      const emailConflict = (USERS.student || []).some(u => (u.email || "").toLowerCase() === email) ||
        (USERS.faculty || []).some(u => (u.id !== currentUser.id && u.username.toLowerCase() !== oldUsername.toLowerCase()) && (u.email || "").toLowerCase() === email) ||
        (USERS.admin || []).some(u => (u.email || "").toLowerCase() === email);

      if (emailConflict) {
        showFeedback("That email address is already in use by another account.", "error");
        $("facultyProfileEmail").focus();
        return;
      }
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<span>${renderIcon("hourglass", 18)} Saving Changes...</span>`;
    }

    try {
      const payload = {
        id: currentUser.id,
        name,
        newUsername: username,
        email,
        department,
        profilePic: pendingProfilePic
      };
      if (newPassword) {
        payload.password = newPassword;
        payload.currentPassword = currentPassword;
      }

      const updated = await updateUserOnServer("faculty", oldUsername, payload);

      // Update current user session state (preserve server-authoritative division/allocations)
      currentUser.id = updated?.id || currentUser.id;
      currentUser.name = updated?.name || name;
      currentUser.username = updated?.username || username;
      currentUser.email = updated?.email !== undefined ? updated.email : email;
      if (updated?.department !== undefined) currentUser.department = updated.department;
      if (updated?.division !== undefined) currentUser.division = updated.division;
      currentUser.profilePic = updated?.profilePic !== undefined ? updated.profilePic : pendingProfilePic;

      // Update USERS.faculty in local storage state
      if (!Array.isArray(USERS.faculty)) USERS.faculty = [];
      const facultyIndex = USERS.faculty.findIndex(u => (u.id && currentUser.id && u.id === currentUser.id) || u.username.toLowerCase() === oldUsername.toLowerCase());
      if (facultyIndex >= 0) {
        USERS.faculty[facultyIndex] = {
          ...USERS.faculty[facultyIndex],
          name: currentUser.name,
          username: currentUser.username,
          email: currentUser.email,
          department: currentUser.department,
          division: currentUser.division,
          profilePic: currentUser.profilePic
        };
      }

      saveUsers();

      // Update topbar UI and profile avatar
      if ($("userName")) $("userName").textContent = currentUser.name;
      updateUserAvatarUI();
      document.querySelectorAll(".profile-picture-img, #credentialsPreviewImg").forEach(img => {
        img.src = getProfilePicUrl(currentUser);
      });

      // Clear password inputs
      if ($("facultyAuthUsername")) $("facultyAuthUsername").value = "";
      if ($("facultyNewPassword")) $("facultyNewPassword").value = "";
      if ($("facultyConfirmPassword")) $("facultyConfirmPassword").value = "";

      setProfileStatusMessage(
        `Faculty profile, photo & username (@${currentUser.username}) updated successfully!`,
        "success"
      );
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      showFeedback(err.message || "Failed to update faculty profile.", "error");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = `<span>${renderIcon("save", 18)} Update Profile & Credentials</span>`;
      }
    }
  });
}

function initAdminProfilePage() {
  const form = $("adminProfileForm");
  const credentialsCard = $("adminCredentialsCard");
  const openBtn = $("openAdminCredentialsBtn");
  const closeBtn = $("closeAdminCredentialsBtn");
  const cancelBtn = $("adminCancelBtn");

  if (!form) return;

  bindCredentialsPhotoEvents();

  const statusEl = document.getElementById("profileStatusMessage");
  if (statusEl) {
    setTimeout(() => {
      statusEl.remove();
      clearProfileStatusMessage();
    }, 2500);
  }

  let feedbackTimer = null;
  const feedbackEl = $("adminProfileFeedback");
  const showFeedback = (msg, type = "success", autoHideMs = null) => {
    if (!feedbackEl) return;
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackEl.textContent = msg;
    feedbackEl.className = `message ${type}`;
    feedbackEl.style.display = "block";
    feedbackEl.scrollIntoView({ behavior: "smooth", block: "nearest" });

    if (autoHideMs) {
      feedbackTimer = setTimeout(() => {
        feedbackEl.style.display = "none";
        feedbackEl.textContent = "";
      }, autoHideMs);
    }
  };
  const hideFeedback = () => {
    if (feedbackTimer) clearTimeout(feedbackTimer);
    if (feedbackEl) feedbackEl.style.display = "none";
  };

  // Bind password eye toggles in Admin Profile form
  document.querySelectorAll(".admin-eye-toggle").forEach(btn => {
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.target;
      const targetInput = $(targetId);
      if (!targetInput) return;
      const visible = targetInput.type === "password";
      targetInput.type = visible ? "text" : "password";
      btn.classList.toggle("is-visible", visible);
      btn.innerHTML = visible ? eyeClosedSVG : eyeOpenSVG;
      btn.setAttribute("aria-label", visible ? "Hide password" : "Show password");
      btn.setAttribute("title", visible ? "Hide password" : "Show password");
    });
  });

  const resetAdminFormValues = () => {
    if ($("adminProfileName")) $("adminProfileName").value = currentUser.name || "";
    if ($("adminProfileUsername")) $("adminProfileUsername").value = currentUser.username || "";
    if ($("adminProfileEmail")) $("adminProfileEmail").value = currentUser.email || "";
    if ($("adminAuthUsername")) $("adminAuthUsername").value = "";
    if ($("adminNewPassword")) $("adminNewPassword").value = "";
    if ($("adminConfirmPassword")) $("adminConfirmPassword").value = "";
    setPendingProfilePic(currentUser.profilePic || "");
  };

  const openAdminCredentials = () => {
    if (credentialsCard) {
      setPendingProfilePic(currentUser.profilePic || "");
      credentialsCard.classList.remove("hidden");
      credentialsCard.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => {
        if ($("adminProfileName")) $("adminProfileName").focus();
      }, 150);
    }
  };

  const closeAdminCredentials = () => {
    resetAdminFormValues();
    hideFeedback();
    if (credentialsCard) {
      credentialsCard.classList.add("hidden");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  if (openBtn) openBtn.addEventListener("click", openAdminCredentials);
  if (closeBtn) closeBtn.addEventListener("click", closeAdminCredentials);
  if (cancelBtn) cancelBtn.addEventListener("click", closeAdminCredentials);

  form.addEventListener("submit", async e => {
    e.preventDefault();
    hideFeedback();

    const name = $("adminProfileName").value.trim();
    const username = $("adminProfileUsername").value.trim();
    const email = $("adminProfileEmail").value.trim().toLowerCase();
    const authUsername = $("adminAuthUsername") ? $("adminAuthUsername").value.trim() : "";
    const newPassword = $("adminNewPassword") ? $("adminNewPassword").value : "";
    const confirmPassword = $("adminConfirmPassword") ? $("adminConfirmPassword").value : "";
    const submitBtn = $("adminSaveProfileBtn");

    if (!name) {
      showFeedback("Full Name is required.", "error");
      $("adminProfileName").focus();
      return;
    }

    if (!/^[A-Za-z0-9_.-]{4,30}$/.test(username)) {
      showFeedback("Username must be 4–30 letters, numbers, dot, dash or underscore.", "error");
      $("adminProfileUsername").focus();
      return;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showFeedback("Please enter a valid email address.", "error");
      $("adminProfileEmail").focus();
      return;
    }

    if (newPassword || confirmPassword || authUsername) {
      if (!authUsername) {
        showFeedback("Please enter your Username to change password.", "error");
        if ($("adminAuthUsername")) $("adminAuthUsername").focus();
        return;
      }
      if (authUsername.toLowerCase() !== currentUser.username.toLowerCase()) {
        showFeedback("Username does not match your current admin account username.", "error");
        if ($("adminAuthUsername")) $("adminAuthUsername").focus();
        return;
      }
      if (!newPassword) {
        showFeedback("Please enter your new password.", "error");
        if ($("adminNewPassword")) $("adminNewPassword").focus();
        return;
      }
      const pwdCheck = validatePasswordStrength(newPassword);
      if (pwdCheck) {
        showFeedback(pwdCheck, "error");
        if ($("adminNewPassword")) $("adminNewPassword").focus();
        return;
      }
      if (newPassword !== confirmPassword) {
        showFeedback("New password and confirm password do not match.", "error");
        if ($("adminConfirmPassword")) $("adminConfirmPassword").focus();
        return;
      }
    }

    const oldUsername = currentUser.username;
    const isUsernameChanged = username.toLowerCase() !== oldUsername.toLowerCase();

    // Check duplicate username conflicts across all user roles
    if (isUsernameChanged) {
      const usernameConflict = (USERS.student || []).some(u => u.username.toLowerCase() === username.toLowerCase()) ||
        (USERS.faculty || []).some(u => u.username.toLowerCase() === username.toLowerCase()) ||
        (USERS.admin || []).some(u => (u.id !== currentUser.id && u.username.toLowerCase() !== oldUsername.toLowerCase()) && u.username.toLowerCase() === username.toLowerCase());

      if (usernameConflict) {
        showFeedback("That username is already taken by another account.", "error");
        $("adminProfileUsername").focus();
        return;
      }
    }

    // Check duplicate email conflicts
    if (email) {
      const emailConflict = (USERS.student || []).some(u => (u.email || "").toLowerCase() === email) ||
        (USERS.faculty || []).some(u => (u.email || "").toLowerCase() === email) ||
        (USERS.admin || []).some(u => (u.id !== currentUser.id && u.username.toLowerCase() !== oldUsername.toLowerCase()) && (u.email || "").toLowerCase() === email);

      if (emailConflict) {
        showFeedback("That email address is already in use by another account.", "error");
        $("adminProfileEmail").focus();
        return;
      }
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<span>${renderIcon("hourglass", 18)} Saving Changes...</span>`;
    }

    try {
      const payload = {
        id: currentUser.id,
        name,
        newUsername: username,
        email,
        profilePic: pendingProfilePic
      };
      if (newPassword) {
        payload.password = newPassword;
      }

      const updated = await updateUserOnServer("admin", oldUsername, payload);

      // Update current user session state
      currentUser.id = updated?.id || currentUser.id;
      currentUser.name = updated?.name || name;
      currentUser.username = updated?.username || username;
      currentUser.email = updated?.email !== undefined ? updated.email : email;
      currentUser.profilePic = updated?.profilePic !== undefined ? updated.profilePic : pendingProfilePic;

      // Update USERS.admin in local storage state
      if (!Array.isArray(USERS.admin)) USERS.admin = [];
      const adminIndex = USERS.admin.findIndex(u => (u.id && currentUser.id && u.id === currentUser.id) || u.username.toLowerCase() === oldUsername.toLowerCase());
      if (adminIndex >= 0) {
        USERS.admin[adminIndex] = {
          ...USERS.admin[adminIndex],
          name: currentUser.name,
          username: currentUser.username,
          email: currentUser.email,
          profilePic: currentUser.profilePic
        };
      } else {
        USERS.admin.push({
          id: currentUser.id || "admin-001",
          role: "admin",
          name: currentUser.name,
          username: currentUser.username,
          email: currentUser.email,
          profilePic: currentUser.profilePic
        });
      }

      saveUsers();

      // Update topbar UI and profile avatar
      if ($("userName")) $("userName").textContent = currentUser.name;
      updateUserAvatarUI();
      document.querySelectorAll(".profile-picture-img, #credentialsPreviewImg").forEach(img => {
        img.src = getProfilePicUrl(currentUser);
      });

      // Clear password inputs
      if ($("adminAuthUsername")) $("adminAuthUsername").value = "";
      if ($("adminNewPassword")) $("adminNewPassword").value = "";
      if ($("adminConfirmPassword")) $("adminConfirmPassword").value = "";

      setProfileStatusMessage(
        `Admin profile, photo & username (@${currentUser.username}) updated successfully!`,
        "success"
      );
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      showFeedback(err.message || "Failed to update admin profile.", "error");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = `<span>${renderIcon("save", 18)} Update Profile & Credentials</span>`;
      }
    }
  });
}

function getProfileStatusMessage() {
  try {
    const raw = sessionStorage.getItem("profileStatusMessage");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    sessionStorage.removeItem("profileStatusMessage");
    return parsed;
  } catch {
    sessionStorage.removeItem("profileStatusMessage");
    return null;
  }
}

function setProfileStatusMessage(message, type = "success") {
  sessionStorage.setItem("profileStatusMessage", JSON.stringify({ message, type }));
}

function clearProfileStatusMessage() {
  sessionStorage.removeItem("profileStatusMessage");
}

function openEditProfileModal() {
  if (!currentUser || currentUser.role !== "student") return;
  clearProfileStatusMessage();

  const userYr = currentUser.courseYear || "";
  $("editProfileCourseYear").value = userYr;

  if ($("editProfileDivision")) {
    $("editProfileDivision").innerHTML = `<option value="">Select Division</option>` + renderDivisionSelectOptions(currentUser.division || "", false, "All Divisions", userYr);
    $("editProfileDivision").value = currentUser.division || "";
  }

  updateEditProfileSemesterOptions($("editProfileCourseYear").value, currentUser.semester || "");

  if ($("editProfileCourse")) $("editProfileCourse").value = currentUser.course || "Bachelor of Computer Applications (BCA)";
  $("editProfileLanguage").value = currentUser.languageChoice || "";
  $("editProfileMathChoice").value = currentUser.mathChoice || "";

  $("editProfileMessage").textContent = "";
  $("editProfileMessage").className = "message";
  editProfileModal.querySelectorAll(".signup-modal").forEach(m => m.classList.remove("hidden"));
  editProfileModal.classList.remove("hidden");
  setTimeout(() => $("editProfileDivision").focus(), 50);
}

function closeEditProfileModal() {
  editProfileModal.classList.add("hidden");
}

function bindEditProfileEvents() {
  $("closeEditProfile").addEventListener("click", closeEditProfileModal);
  editProfileModal.addEventListener("click", e => { if (e.target === editProfileModal) closeEditProfileModal(); });

  const yearSelect = $("editProfileCourseYear");
  if (yearSelect) {
    yearSelect.addEventListener("change", e => {
      const yr = e.target.value;
      updateEditProfileSemesterOptions(yr, "");
      if ($("editProfileDivision")) {
        const curDiv = $("editProfileDivision").value;
        const available = getAvailableDivisions(yr);
        $("editProfileDivision").innerHTML = `<option value="">Select Division</option>` + renderDivisionSelectOptions(curDiv, false, "All Divisions", yr);
        if (available.includes(curDiv)) {
          $("editProfileDivision").value = curDiv;
        }
      }
    });
  }

  const semSelect = $("editProfileSemester");
  if (semSelect) {
    semSelect.addEventListener("change", e => {
      const is1st = e.target.value === "1st Semester";
      if ($("editProfileMathWrap")) {
        $("editProfileMathWrap").style.display = is1st ? "block" : "none";
      }
    });
  }

  $("editProfileForm").addEventListener("submit", async e => {
    e.preventDefault();
    const name = currentUser.name || "Student";
    const username = currentUser.username;
    const course = currentUser.course || "Bachelor of Computer Applications (BCA)";
    const email = currentUser.email || "";
    const division = $("editProfileDivision").value.trim();
    const semester = $("editProfileSemester").value.trim();
    const courseYear = $("editProfileCourseYear").value.trim();
    const languageChoice = $("editProfileLanguage").value || "";
    const mathChoice = $("editProfileMathChoice").value || "Mathematics";

    if (!division || !semester || !courseYear || !languageChoice) {
      $("editProfileMessage").textContent = "Please select Division, Semester, Course Year, and Language Subject Choice.";
      $("editProfileMessage").className = "message error";
      return;
    }

    const placementErr = typeof validateStudentBcaPlacement === "function"
      ? validateStudentBcaPlacement(courseYear, semester)
      : null;
    if (placementErr) {
      $("editProfileMessage").textContent = placementErr;
      $("editProfileMessage").className = "message error";
      return;
    }

    const submitButton = editProfileModal.querySelector('button[type="submit"]');
    await withActionLock(submitButton, async () => {
      try {
        const updated = await updateUserOnServer("student", username, {
          name,
          newUsername: username,
          email,
          course,
          courseYear,
          academicYear: currentUser.academicYear || "",
          semester,
          division,
          languageChoice,
          mathChoice,
          profilePic: currentUser.profilePic || ""
        });

        // Explicitly guarantee language & math choices & profilePic on updated user object
        updated.languageChoice = languageChoice;
        updated.mathChoice = mathChoice;
        updated.profilePic = currentUser.profilePic || "";

        const index = USERS.student.findIndex(u => u.username.toLowerCase() === username.toLowerCase() || u.id === currentUser.id);
        if (index >= 0) USERS.student[index] = updated;
        else USERS.student.push(updated);

        saveUsers();
        currentUser = sanitizeClientUser(updated);

        $("userName").textContent = currentUser.name;
        updateUserAvatarUI();

        setProfileStatusMessage("Academic setup updated successfully!", "success");
        $("editProfileMessage").textContent = "Academic setup updated successfully!";
        $("editProfileMessage").className = "message success";

        setTimeout(() => {
          closeEditProfileModal();
          navigate("profile");
        }, 500);
      } catch (error) {
        console.error("Profile update error:", error);
        $("editProfileMessage").textContent = error.message || "Unable to update academic setup.";
        $("editProfileMessage").className = "message error";
      }
    }, { loadingText: "Saving..." });
  });
}

bindEditProfileEvents();

function openFacultyEditProfileModal() {
  if (!currentUser || currentUser.role !== "faculty") return;
  $("facultyEditName").value = currentUser.name || "";
  $("facultyEditUsername").value = currentUser.username || "";
  $("facultyEditEmail").value = currentUser.email || `${currentUser.username}@campussphere.edu`;
  if ($("facultyEditDivision")) {
    $("facultyEditDivision").value = currentUser.division || "Assigned by Administrator";
  }

  const eligibleSubjects = getFacultyEligibleSubjects(currentUser);
  const chipsWrap = $("facultyEditSelectedSubjectsWrap");
  if (chipsWrap) {
    if (eligibleSubjects.length === 0) {
      chipsWrap.innerHTML = `<span style="color:#64748b; font-size:12.5px;">No classes assigned yet. Contact your Administrator.</span>`;
    } else {
      chipsWrap.innerHTML = eligibleSubjects.map(s => {
        const subDiv = getFacultySubjectDivision(currentUser, s.id);
        return `<span class="chip-sm" style="background:#e2e8f0; color:#1e293b; font-weight:700; font-size:11.5px; padding:4px 8px; border-radius:6px;">${escapeHtml(s.short || s.name)} (${escapeHtml(subDiv)})</span>`;
      }).join("");
    }
  }

  $("facultyEditMessage").textContent = "";
  $("facultyEditMessage").className = "message";
  const modal = $("facultyEditProfileModal");
  if (modal) {
    modal.querySelectorAll(".signup-modal").forEach(m => m.classList.remove("hidden"));
    modal.classList.remove("hidden");
  }
  setTimeout(() => $("facultyEditName").focus(), 50);
}

function closeFacultyEditProfileModal() {
  const modal = $("facultyEditProfileModal");
  if (modal) modal.classList.add("hidden");
}

function bindFacultyEditProfileEvents() {
  const closeBtn = $("closeFacultyEditProfile");
  const modal = $("facultyEditProfileModal");
  if (closeBtn) closeBtn.addEventListener("click", closeFacultyEditProfileModal);
  if (modal) modal.addEventListener("click", e => { if (e.target === modal) closeFacultyEditProfileModal(); });

  const form = $("facultyEditProfileForm");
  if (form) {
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const name = $("facultyEditName").value.trim();
      const email = $("facultyEditEmail").value.trim().toLowerCase();
      const submitBtn = form.querySelector("button[type='submit']");

      if (!name || !email) {
        $("facultyEditMessage").textContent = "Please fill in all profile fields.";
        $("facultyEditMessage").className = "message error";
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        $("facultyEditMessage").textContent = "Please enter a valid email address.";
        $("facultyEditMessage").className = "message error";
        return;
      }

      await withActionLock(submitBtn, async () => {
        try {
          const updated = await updateUserOnServer("faculty", currentUser.username, {
            name,
            email,
            department: currentUser.department || "Department of Computer Science & Applications"
          });

          currentUser = sanitizeClientUser(updated);

          const targetFacultyIndex = (USERS.faculty || []).findIndex(f => f.username.toLowerCase() === currentUser.username.toLowerCase());
          if (targetFacultyIndex >= 0) {
            USERS.faculty[targetFacultyIndex] = currentUser;
          } else {
            USERS.faculty.push(currentUser);
          }

          saveUsers();

          closeFacultyEditProfileModal();
          $("userName").textContent = currentUser.name;
          $("userAvatar").textContent = currentUser.name.charAt(0).toUpperCase();

          updateFacultySubjectSwitcher();
          const activeItem = document.querySelector(".nav-item.active");
          const activePage = activeItem ? activeItem.dataset.page : "dashboard";
          navigate(activePage);
        } catch (err) {
          $("facultyEditMessage").textContent = err.message || "Failed to update faculty profile.";
          $("facultyEditMessage").className = "message error";
        }
      }, { loadingText: "Saving..." });
    });
  }
}

bindFacultyEditProfileEvents();

// ============================================================================
// ADMIN FACULTY SUBJECT & CLASS MANAGEMENT MODAL
// ============================================================================

const adminFacultyEditModal = document.createElement("div");
adminFacultyEditModal.id = "adminFacultyEditModal";
adminFacultyEditModal.className = "modal-backdrop hidden";
adminFacultyEditModal.innerHTML = `
  <div class="modal" style="max-width: 540px;" role="dialog" aria-modal="true" aria-labelledby="adminFacultyEditModalTitle">
    <button class="close-btn" id="closeAdminFacultyEditModal" type="button" aria-label="Close Faculty Classes Manager Modal">&times;</button>
    <div class="modal-header">
      <span class="modal-icon">${renderIcon("graduation-cap", 18)}</span>
      <div>
        <span class="modal-role" style="color: #6366f1;">ADMIN FACULTY MANAGER</span>
        <h2 id="adminFacultyEditModalTitle" style="margin: 0; font-size: 19px; color: #1e293b;">Manage Faculty Classes</h2>
      </div>
    </div>
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 16px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: center;">
      <div>
        <strong id="adminEditFacultyName" style="font-size: 15px; color: #1e293b;">Faculty Name</strong>
        <span id="adminEditFacultyUsername" style="font-size: 12px; color: #64748b; margin-left: 6px;">@username</span>
      </div>
      <span class="badge" style="background: #e0e7ff; color: #3730a3; font-weight: 700;">Faculty Member</span>
    </div>
    <form id="adminFacultyEditForm" class="modal-form">
      <div style="margin-bottom: 14px;">
        <label for="adminEditFacultyDivision" style="display: block; font-weight: 700; color: #334155; font-size: 12.5px; margin-bottom: 6px;">Assigned Division</label>
        <div class="input-wrap">
          <select id="adminEditFacultyDivision" style="width: 100%; padding: 8px 12px; border-radius: 8px; border: 1px solid #cbd5e1; font-weight: 600;">
            <option value="All Divisions">Both Divisions (Div A & Div B)</option>
            <option value="Div A">Div A Only</option>
            <option value="Div B">Div B Only</option>
          </select>
        </div>
      </div>

      <div style="margin-bottom: 14px;">
        <label style="display: block; font-weight: 700; color: #334155; font-size: 12.5px; margin-bottom: 6px;">Assigned Subjects & Classes (All Semesters / Years)</label>
        <div id="adminEditFacultySubjectsChips" style="display: flex; flex-wrap: wrap; gap: 6px; min-height: 44px; padding: 10px; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 10px; margin-bottom: 10px;"></div>
        <div class="subject-search-wrap" style="margin-bottom:6px;">
          <input type="text" id="adminEditFacultySubjectSearch" placeholder="Filter subjects by name or code..." class="search-input" aria-label="Filter subjects by name or code">
          <button type="button" id="btnSearchAdminEditFacultySubject" class="search-btn"><span>Filter</span></button>
        </div>
        <div id="adminEditDirectSubjectsList" class="direct-subjects-list"></div>
      </div>

      <button class="primary-btn" type="submit" style="margin-top: 10px;"><span>Save Faculty Classes</span><span class="arrow">→</span></button>
      <p id="adminFacultyEditMessage" class="message"></p>
    </form>
  </div>
`;
document.body.appendChild(adminFacultyEditModal);

let adminEditingFacultyUsername = "";
let adminEditingFacultySubjects = [];
let adminEditingFacultySubjectDivisions = {};
let currentAdminEditSubjectSearchQuery = "";

function renderAdminEditDirectSubjectsList(query = currentAdminEditSubjectSearchQuery) {
  currentAdminEditSubjectSearchQuery = query;
  renderDirectSubjectSearchResults({
    containerId: "adminEditDirectSubjectsList",
    query,
    selectedIds: adminEditingFacultySubjects,
    onAddFnName: "addAdminEditFacultySubject"
  });
}

function renderAdminEditFacultySubjectChips() {
  const container = $("adminEditFacultySubjectsChips");
  if (!container) return;
  if (!adminEditingFacultySubjects.length) {
    container.innerHTML = `<small style="color:#94a3b8; font-style:italic;">No subjects assigned yet. Filter subjects below and click "+ Add".</small>`;
    return;
  }
  container.innerHTML = adminEditingFacultySubjects.map((id, idx) => {
    const s = subjectById(id) || { name: id, short: id };
    const sem = s.semester || getSemesterForSubject(id);
    const yr = getCourseYearForSemester(sem);
    const currentDiv = adminEditingFacultySubjectDivisions[id] || "Both Divisions";
    return `
      <div class="assigned-subject-config-item" style="display:flex; align-items:center; justify-content:space-between; gap:8px; background:#eff6ff; border:1px solid #c7d2fe; border-radius:8px; padding:6px 10px; margin:3px 0; width:100%;">
        <div style="min-width:0; flex:1; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <strong style="color:#3730a3; font-size:12.5px;">${escapeHtml(s.short || s.name)}</strong>
          <small style="color:#4f46e5; font-size:11px; font-weight:600;">(${escapeHtml(sem)} • ${escapeHtml(yr)})</small>
          ${idx === 0 ? `<span style="font-size:9.5px; background:#dbeafe; color:#1d4ed8; padding:1px 5px; border-radius:4px; font-weight:700;">Primary</span>` : ''}
        </div>
        <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
          <select data-onchange="update-admin-edit-division" data-subject-id="${escapeHtml(id)}" title="Assigned division for this subject" style="padding:3px 6px; font-size:11px; font-weight:700; border-radius:6px; border:1px solid #a5b4fc; background:#ffffff; color:#1e293b; cursor:pointer;">
            ${renderFacultyDivisionSelectOptions(currentDiv, yr)}
          </select>
          <button type="button" data-action="remove-admin-edit-subject" data-subject-id="${escapeHtml(id)}" style="border:none; background:transparent; color:#ef4444; font-size:14px; cursor:pointer; padding:0 3px; line-height:1; font-weight:bold;" title="Remove subject">✕</button>
        </div>
      </div>
    `;
  }).join("");
}

function updateAdminEditFacultySubjectDivision(id, val) {
  if (id) {
    adminEditingFacultySubjectDivisions[id] = val || "Both Divisions";
    renderAdminEditFacultySubjectChips();
  }
}

function addAdminEditFacultySubject(subId) {
  const id = subId || "";
  if (!id || adminEditingFacultySubjects.includes(id)) return;
  adminEditingFacultySubjects.push(id);
  if (!adminEditingFacultySubjectDivisions[id]) {
    adminEditingFacultySubjectDivisions[id] = "Both Divisions";
  }
  renderAdminEditFacultySubjectChips();
  renderAdminEditDirectSubjectsList();
}

function removeAdminEditFacultySubject(id) {
  adminEditingFacultySubjects = adminEditingFacultySubjects.filter(subId => subId !== id);
  delete adminEditingFacultySubjectDivisions[id];
  renderAdminEditFacultySubjectChips();
  renderAdminEditDirectSubjectsList();
}

function populateAdminEditFacultySubjectSelect(query = "") {
  renderAdminEditDirectSubjectsList(query);
}

function openAdminFacultyEditModal(rawUsername) {
  const username = decodeURIComponent(rawUsername || "");
  const f = (USERS.faculty || []).find(u => u.username.toLowerCase() === username.toLowerCase());
  if (!f) return;
  adminEditingFacultyUsername = username;
  adminEditingFacultySubjects = Array.isArray(f.subjects) && f.subjects.length ? [...f.subjects] : (f.subject ? [f.subject] : []);
  adminEditingFacultySubjectDivisions = { ...(f.subjectDivisions || {}) };
  adminEditingFacultySubjects.forEach(id => {
    if (!adminEditingFacultySubjectDivisions[id]) {
      adminEditingFacultySubjectDivisions[id] = getFacultySubjectDivision(f, id);
    }
  });

  if ($("adminEditFacultyName")) $("adminEditFacultyName").textContent = f.name;
  if ($("adminEditFacultyUsername")) $("adminEditFacultyUsername").textContent = `@${f.username}`;
  if ($("adminEditFacultyDivision")) {
    const activeDiv = (!f.division || f.division === "All Divisions") ? "Both Divisions" : f.division;
    $("adminEditFacultyDivision").innerHTML = renderFacultyDivisionSelectOptions(activeDiv);
    $("adminEditFacultyDivision").value = activeDiv;
  }
  if ($("adminFacultyEditMessage")) {
    $("adminFacultyEditMessage").textContent = "";
    $("adminFacultyEditMessage").className = "message";
  }

  renderAdminEditFacultySubjectChips();
  currentAdminEditSubjectSearchQuery = "";
  if ($("adminEditFacultySubjectSearch")) $("adminEditFacultySubjectSearch").value = "";
  renderAdminEditDirectSubjectsList("");

  const modal = $("adminFacultyEditModal");
  if (modal) {
    modal.querySelectorAll(".signup-modal").forEach(m => m.classList.remove("hidden"));
    modal.classList.remove("hidden");
  }
}

function closeAdminFacultyEditModal() {
  const modal = $("adminFacultyEditModal");
  if (modal) modal.classList.add("hidden");
  currentAdminEditSubjectSearchQuery = "";
  if ($("adminEditFacultySubjectSearch")) $("adminEditFacultySubjectSearch").value = "";
  renderAdminEditDirectSubjectsList("");
}

function bindAdminFacultyEditEvents() {
  const closeBtn = $("closeAdminFacultyEditModal");
  const modal = $("adminFacultyEditModal");
  if (closeBtn) closeBtn.addEventListener("click", closeAdminFacultyEditModal);
  if (modal) modal.addEventListener("click", e => { if (e.target === modal) closeAdminFacultyEditModal(); });

  const adminSearchInput = $("adminEditFacultySubjectSearch");
  const adminSearchBtn = $("btnSearchAdminEditFacultySubject");
  if (adminSearchInput && adminSearchBtn) {
    const runAdminSearch = () => {
      renderAdminEditDirectSubjectsList(adminSearchInput.value);
    };
    adminSearchBtn.addEventListener("click", runAdminSearch);
    adminSearchInput.addEventListener("keyup", e => {
      if (e.key === "Enter") {
        e.preventDefault();
        runAdminSearch();
      }
    });
  }

  const form = $("adminFacultyEditForm");
  if (form) {
    form.addEventListener("submit", async e => {
      e.preventDefault();
      if (!adminEditingFacultyUsername) return;
      if (!adminEditingFacultySubjects.length) {
        $("adminFacultyEditMessage").textContent = "Please assign at least one subject/class.";
        $("adminFacultyEditMessage").className = "message error";
        return;
      }
      const division = $("adminEditFacultyDivision") ? $("adminEditFacultyDivision").value : "All Divisions";
      const submitBtn = form.querySelector("button[type='submit']");
      await withActionLock(submitBtn, async () => {
        try {
          const primarySubject = adminEditingFacultySubjects[0];
          const updated = await updateUserOnServer("faculty", adminEditingFacultyUsername, {
            division,
            subject: primarySubject,
            subjects: adminEditingFacultySubjects,
            subjectDivisions: adminEditingFacultySubjectDivisions
          });

          const targetIdx = (USERS.faculty || []).findIndex(f => f.username.toLowerCase() === adminEditingFacultyUsername.toLowerCase());
          if (targetIdx >= 0) {
            USERS.faculty[targetIdx] = sanitizeClientUser(updated);
            USERS.faculty[targetIdx].subjects = adminEditingFacultySubjects;
            USERS.faculty[targetIdx].subject = primarySubject;
            USERS.faculty[targetIdx].division = division;
            USERS.faculty[targetIdx].subjectDivisions = adminEditingFacultySubjectDivisions;
          }

          saveUsers();
          closeAdminFacultyEditModal();
          setAdminNotice(`Updated classes for Prof. ${updated.name || adminEditingFacultyUsername} successfully.`, "success");
          render();
        } catch (err) {
          $("adminFacultyEditMessage").textContent = err.message || "Failed to update faculty classes.";
          $("adminFacultyEditMessage").className = "message error";
        }
      }, { loadingText: "Saving..." });
    });
  }
}

bindAdminFacultyEditEvents();

function recordAverage(values, ids) {
  const numbers = ids.map(id => values[id]).filter(v => typeof v === "number");
  if (!numbers.length) return 0;
  return numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
}

function syncAssignmentsForStudents() {
  if (!ACADEMIC || !Array.isArray(ACADEMIC.assignments) || !ACADEMIC.assignments.length) return;
  if (!Array.isArray(ACADEMIC.deletedAssignments)) ACADEMIC.deletedAssignments = [];

  const groupMap = new Map();
  const assignmentGroups = [];

  ACADEMIC.assignments.forEach(a => {
    const key = `${a.subject}___${a.title}___${a.due}`;
    if (!groupMap.has(key)) {
      groupMap.set(key, a);
      assignmentGroups.push(a);
    }
  });

  let added = false;
  assignmentGroups.forEach(group => {
    let targetStudents = getStudentsForSubject(group.subject);
    const targetDiv = group.targetDivision || "All Divisions";
    if (targetDiv && targetDiv !== "All Divisions" && targetDiv !== "Both Divisions") {
      targetStudents = targetStudents.filter(s => (getEffectiveStudentDisplayPlacement(s).division || "Div A") === targetDiv);
    }
    targetStudents.forEach(st => {
      if (!st || !st.username) return;
      const deleteKey = `${String(st.username).toLowerCase()}___${group.subject}___${group.title}___${group.due}`;
      if (ACADEMIC.deletedAssignments.includes(deleteKey)) return;

      const exists = ACADEMIC.assignments.some(
        a => a.subject === group.subject &&
          a.title === group.title &&
          a.due === group.due &&
          String(a.student).toLowerCase() === String(st.username).toLowerCase()
      );
      if (!exists) {
        ACADEMIC.assignments.push({
          id: group.id || ("assign_" + Date.now()),
          student: st.username,
          subject: group.subject,
          targetDivision: targetDiv,
          title: group.title,
          description: group.description || "",
          fileName: group.fileName || "",
          fileData: group.fileData || "",
          due: group.due,
          status: "Pending",
          submittedDate: ""
        });
        added = true;
      }
    });
  });

  if (added) {
    saveAcademicData();
  }
}

function getStudentAssignments(username) {
  syncAssignmentsForStudents();
  if (!username) return [];
  const normUser = String(username).toLowerCase();
  const st = (USERS.student || []).find(u => String(u.username).toLowerCase() === normUser);
  const effPlacement = st ? getEffectiveStudentDisplayPlacement(st) : null;
  const studentDiv = effPlacement ? (effPlacement.division || "Div A") : "Div A";

  return ACADEMIC.assignments.filter(a => {
    if (String(a.student).toLowerCase() !== normUser) return false;
    const aDiv = a.targetDivision || "All Divisions";
    if (aDiv !== "All Divisions" && aDiv !== "Both Divisions" && aDiv !== studentDiv) return false;
    return true;
  });
}

function getSubjectAssignments(subject) {
  syncAssignmentsForStudents();
  if (!ACADEMIC || !Array.isArray(ACADEMIC.assignments)) return [];
  const normSub = String(subject || "").trim().toLowerCase();

  return ACADEMIC.assignments.filter(a => {
    if (normSub) {
      const aSub = String(a.subject || "").trim().toLowerCase();
      if (aSub !== normSub) return false;
    }
    return true;
  });
}

function parseTimeStartMinutes(timeStr) {
  if (!timeStr) return 0;
  const startPart = timeStr.split("-")[0].trim();
  const parts = startPart.split(":");
  let hours = parseInt(parts[0], 10) || 0;
  let minutes = parseInt(parts[1], 10) || 0;

  if (hours >= 1 && hours <= 7) {
    hours += 12;
  }
  return hours * 60 + minutes;
}

function sortTimingsSerialwise(timesArray) {
  return timesArray.slice().sort((a, b) => parseTimeStartMinutes(a) - parseTimeStartMinutes(b));
}

function isFacultyOwnEntry(entry, facultyUser) {
  if (!facultyUser || facultyUser.role !== "faculty") return true;
  if (!facultyUser.subject) return true;

  const facDiv = facultyUser.division || "Both Divisions";
  const isBoth = facDiv === "Both Divisions" || facDiv === "All Divisions" || !facultyUser.division;

  // Check division compatibility if entry has division and faculty teaches only a single division
  if (!isBoth && entry.division) {
    const entryDiv = (entry.division || "").replace("Section ", "Div ").replace("Division ", "Div ");
    const targetDiv = facDiv.replace("Section ", "Div ").replace("Division ", "Div ");
    if (entryDiv && targetDiv && entryDiv !== targetDiv) return false;
  }

  if (entry.faculty && entry.faculty === facultyUser.username) return true;
  if (entry.subject && entry.subject === facultyUser.subject) return true;

  const fSub = subjectById(facultyUser.subject);
  if (fSub) {
    const text = (entry.subjectText || "").toLowerCase();
    const subName = (fSub.name || "").toLowerCase();
    const subShort = (fSub.short || "").toLowerCase();
    if ((subName && text.includes(subName)) || (subShort && text.includes(subShort))) return true;
  }

  return false;
}

function getTimetableEntries(division = activeTimetableDivision, semester = activeTimetableSemester) {
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const targetDiv = (division || "").replace("Section ", "Div ").replace("Division ", "Div ");
  const targetSem = semester || "";

  if (!targetDiv || !targetSem) return [];

  return ACADEMIC.timetable
    .filter(e => {
      const entryDiv = (e.division || "Div A").replace("Section ", "Div ").replace("Division ", "Div ");
      if (entryDiv !== targetDiv) return false;

      const entrySem = e.semester || (subjectById(e.subject) ? subjectById(e.subject).semester : "") || "";
      if (entrySem && entrySem !== targetSem) return false;

      return true;
    })
    .slice()
    .sort((a, b) => {
      const dayDiff = days.indexOf(a.day) - days.indexOf(b.day);
      if (dayDiff !== 0) return dayDiff;
      return parseTimeStartMinutes(a.time) - parseTimeStartMinutes(b.time);
    });
}

function initAttendancePage() {
  // Student view interactive date toggles
  document.querySelectorAll(".student-date-row").forEach(row => {
    row.addEventListener("click", e => {
      const targetId = row.dataset.target;
      if (!targetId) return;

      const detailRow = document.getElementById(targetId);
      if (!detailRow) return;

      const toggleBtn = row.querySelector(".btn-date-toggle");
      const isExpanded = detailRow.style.display !== "none";

      if (isExpanded) {
        detailRow.style.display = "none";
        row.classList.remove("expanded");
        if (toggleBtn) toggleBtn.setAttribute("aria-expanded", "false");
      } else {
        detailRow.style.display = "table-row";
        row.classList.add("expanded");
        if (toggleBtn) toggleBtn.setAttribute("aria-expanded", "true");
      }
    });
  });

  if (currentUser.role !== "faculty") return;

  const activeYearForLoad = getActiveOperationalAcademicYear();
  const attLoadKey = `${currentUser.username || ""}::${currentUser.subject || ""}::${activeYearForLoad}`;
  if (currentUser.subject && window._attLastFetchedKey !== attLoadKey) {
    window._attLastFetchedKey = attLoadKey;
    syncSubjectAttendanceFromServer(currentUser.subject, { academicYear: activeYearForLoad }).then(loadRes => {
      if (loadRes && loadRes.success && currentPage === "attendance" && !isAttendanceDetailsEntered) {
        navigate("attendance");
      }
    }).catch(() => {});
  }

  const divSelect = $("attDivisionSelect");
  if (divSelect) {
    divSelect.addEventListener("change", e => {
      attendanceFilterDivision = e.target.value;
      isAttendanceDetailsEntered = false;
      activeAttendanceMap = {};
      attendanceSaveSuccessMessage = "";
      navigate("attendance");
    });
  }

  const semSelect = $("attSemesterSelect");
  if (semSelect) {
    semSelect.addEventListener("change", e => {
      attendanceFilterSemester = e.target.value;
      isAttendanceDetailsEntered = false;
      activeAttendanceMap = {};
      attendanceSaveSuccessMessage = "";
      navigate("attendance");
    });
  }

  const yearSelect = $("attCourseYearSelect");
  if (yearSelect) {
    yearSelect.addEventListener("change", e => {
      attendanceFilterCourseYear = e.target.value;
      const validSems = getSemestersForCourseYear(attendanceFilterCourseYear);
      if (!validSems.includes(attendanceFilterSemester)) {
        attendanceFilterSemester = "";
      }
      isAttendanceDetailsEntered = false;
      activeAttendanceMap = {};
      attendanceSaveSuccessMessage = "";
      const sSelect = $("attSemesterSelect");
      if (sSelect) {
        sSelect.innerHTML = `<option value="">-- Select Semester --</option>` +
          validSems.map(s => `<option value="${s}" ${attendanceFilterSemester === s ? "selected" : ""}>${s}</option>`).join("");
      }
      navigate("attendance");
    });
  }

  const dateInput = $("attDateInput");
  if (dateInput) {
    dateInput.addEventListener("change", e => {
      let selectedDate = e.target.value;
      const todayISO = getTodayISODate();
      if (selectedDate && selectedDate > todayISO) {
        selectedDate = todayISO;
      }
      attendanceFilterDate = selectedDate || todayISO;
      isAttendanceDetailsEntered = false;
      activeAttendanceMap = {};
      attendanceSaveSuccessMessage = "";
      navigate("attendance");
    });
  }

  const submitBtn = $("submitAttDetailsBtn");
  if (submitBtn) {
    submitBtn.addEventListener("click", async () => {
      const err = $("attFilterErrorMsg");
      const todayISO = getTodayISODate();
      if (attendanceFilterDate > todayISO) {
        attendanceFilterDate = todayISO;
      }
      if (!attendanceFilterDivision || !attendanceFilterDate) {
        if (err) {
          err.textContent = "Please select Division and Particular Date to view attendance.";
          err.style.display = "block";
        }
        return;
      }
      if (err) err.style.display = "none";

      await withActionLock(submitBtn, async () => {
        const fetchRes = await syncSubjectAttendanceFromServer(currentUser.subject, {
          division: attendanceFilterDivision,
          semester: attendanceFilterSemester,
          isoDate: attendanceFilterDate
        });
        if (fetchRes && fetchRes.success === false && fetchRes.status && fetchRes.status >= 400) {
          const loadErr = formatScopedApiError(fetchRes, "Failed to fetch attendance records.");
          if (err) {
            err.textContent = loadErr;
            err.style.display = "block";
          }
          showToast(loadErr, "error");
          return;
        }
        attendanceSaveSuccessMessage = "";
        isAttendanceReadOnly = false;
        isAttendanceDetailsEntered = true;
        navigate("attendance");
      }, { loadingText: "Fetching..." });
    });
  }

  const resetBtn = $("resetAttDetailsBtn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      resetAttendanceFilters();
      navigate("attendance");
    });
  }

  // Live summary recalculation helper
  const updateLiveAttendanceCounters = () => {
    let p = 0;
    let a = 0;
    let u = 0;
    document.querySelectorAll("tr.att-student-row[data-username]").forEach(row => {
      const uName = row.dataset.username;
      const st = activeAttendanceMap[uName];
      if (st === "P") p++;
      else if (st === "A") a++;
      else u++;
    });
    const pEl = $("attSummaryPresent");
    const aEl = $("attSummaryAbsent");
    const uEl = $("attSummaryUnmarked");
    if (pEl) pEl.textContent = p;
    if (aEl) aEl.textContent = a;
    if (uEl) uEl.textContent = u;
  };

  // Handle 3-state attendance button clicks (Present, Absent, Not Marked)
  document.querySelectorAll(".btn-pa").forEach(btn => {
    btn.addEventListener("click", () => {
      if (isAttendanceReadOnly) return;
      const username = btn.dataset.username;
      const clickedStatus = btn.dataset.status || ""; // "P", "A", or ""
      
      // If clicking the currently active status, toggle back to neutral ""
      let nextStatus = clickedStatus;
      if (activeAttendanceMap[username] === clickedStatus && clickedStatus !== "") {
        nextStatus = "";
      }
      activeAttendanceMap[username] = nextStatus;

      // Update button active classes within this student's toggle group
      const parent = btn.closest(".pa-toggle-group");
      if (parent) {
        parent.querySelectorAll(".btn-pa").forEach(b => {
          b.classList.remove("active");
          const bStatus = b.dataset.status || "";
          if (bStatus === nextStatus) {
            b.classList.add("active");
          }
        });
      }

      // Update row status pill badge
      const statusBadge = document.getElementById(`att-status-badge-${username}`);
      if (statusBadge) {
        statusBadge.className = `att-status-pill ${nextStatus === "P" ? "badge-p" : (nextStatus === "A" ? "badge-a" : "badge-unmarked")}`;
        statusBadge.innerHTML = nextStatus === "P"
          ? `${renderIcon("check", 13)} Present`
          : (nextStatus === "A" ? `${renderIcon("x", 13)} Absent` : "Not Marked");
      }

      // Update student table row styling and clear warning highlight
      const row = document.querySelector(`tr[data-username="${username}"]`);
      if (row) {
        row.classList.remove("att-row-present", "att-row-absent", "att-row-unmarked", "att-row-unmarked-warning");
        row.classList.add(nextStatus === "P" ? "att-row-present" : (nextStatus === "A" ? "att-row-absent" : "att-row-unmarked"));
      }

      // Recalculate live summary counters immediately
      updateLiveAttendanceCounters();

      // Clear any previous incomplete save warning message
      const msg = $("attSaveMessage");
      if (msg && msg.className.includes("error")) {
        msg.textContent = "";
        msg.className = "message";
      }
    });
  });

  // Save Daily Attendance with Incomplete Protection & Live Validation
  const saveBtn = $("saveDailyAttendanceBtn");
  if (saveBtn) {
    saveBtn.addEventListener("click", async () => {
      if (isAttendanceReadOnly) return;

      const facultySem = getSemesterForSubject(currentUser.subject);
      const facultyYear = getCourseYearForSemester(facultySem);

      const activeSubDiv = getFacultySubjectDivision(currentUser, currentUser.subject);
      const allSubStudents = getStudentsForSubject(currentUser.subject, activeSubDiv);
      const currentStudents = allSubStudents.filter(s => {
        const authPlacement = getAuthoritativeStudentPlacement(s);
        const studentDiv = authPlacement ? authPlacement.division : "";
        return studentDiv && (!attendanceFilterDivision || studentDiv === attendanceFilterDivision);
      });

      // Find all students who remain in neutral "Not Marked" state
      const unmarkedStudents = currentStudents.filter(s => {
        const st = activeAttendanceMap[s.username];
        return !st || (st !== "P" && st !== "A");
      });

      const msg = $("attSaveMessage");

      // Incomplete attendance protection: Block saving and show exact unmarked count
      if (unmarkedStudents.length > 0) {
        unmarkedStudents.forEach(s => {
          const row = document.querySelector(`tr[data-username="${s.username}"]`);
          if (row) row.classList.add("att-row-unmarked-warning");
        });

        const firstUnmarked = document.querySelector(".att-row-unmarked-warning");
        if (firstUnmarked) {
          firstUnmarked.scrollIntoView({ behavior: "smooth", block: "center" });
        }

        const warnText = `Attendance Incomplete: ${unmarkedStudents.length} student${unmarkedStudents.length === 1 ? '' : 's'} remain Not Marked. Please mark each student individually as Present or Absent before saving.`;
        if (msg) {
          msg.textContent = warnText;
          msg.className = "message error";
        }
        showToast(warnText, "error");
        return;
      }

      await withActionLock(saveBtn, async () => {
        if (!ACADEMIC.dailyAttendance) ACADEMIC.dailyAttendance = [];
        const isoDate = attendanceFilterDate;
        const formattedDate = formatDateDDMMYY(isoDate);
        const activeYear = getActiveOperationalAcademicYear();

        const existingIndex = ACADEMIC.dailyAttendance.findIndex(entry =>
          entry &&
          entry.subject === currentUser.subject &&
          entry.isoDate === isoDate &&
          entry.division === attendanceFilterDivision &&
          entry.semester === attendanceFilterSemester &&
          (!activeYear || !entry.academicYear || (typeof areAcademicYearsEqual === "function" ? areAcademicYearsEqual(entry.academicYear, activeYear) : entry.academicYear === activeYear))
        );
        const existingLog = existingIndex >= 0 ? ACADEMIC.dailyAttendance[existingIndex] : null;
        const existingAttId = existingLog ? (existingLog.attendanceId || existingLog.id || "") : "";

        const attPayload = {
          subject: currentUser.subject,
          division: attendanceFilterDivision,
          semester: attendanceFilterSemester,
          courseYear: attendanceFilterCourseYear,
          date: formattedDate,
          isoDate: isoDate,
          records: { ...activeAttendanceMap },
          ...(activeYear ? { academicYear: activeYear } : {})
        };
        const endpoint = existingAttId ? `/api/attendance/${encodeURIComponent(existingAttId)}` : "/api/attendance";
        const method = existingAttId ? "PUT" : "POST";

        const syncRes = await apiRequest(endpoint, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(attPayload)
        });

        if (!syncRes || syncRes.success === false) {
          const errMsg = formatScopedApiError(syncRes, "Failed to sync attendance to the server. Your selections have been preserved; please retry.");
          if (msg) {
            msg.textContent = `${errMsg}`;
            msg.className = "message error";
          }
          showToast(errMsg, "error");
          return;
        }

        const savedEntry = syncRes.attendance || {
          ...attPayload,
          id: existingAttId || ("att-" + Date.now()),
          attendanceId: existingAttId || ("att-" + Date.now()),
          updatedAt: new Date().toISOString()
        };

        if (existingIndex >= 0) {
          ACADEMIC.dailyAttendance[existingIndex] = savedEntry;
        } else {
          ACADEMIC.dailyAttendance.push(savedEntry);
        }

        updateStudentOverallAttendance(currentUser.subject, { skipBackendSync: true });

        const successMsg = `Daily attendance for ${formattedDate} (${attendanceFilterDivision}) saved successfully!`;
        showToast("Daily attendance saved successfully!", "success");
        resetAttendanceFilters();
        attendanceSaveSuccessMessage = successMsg;
        navigate("attendance");

        if (window.saveSuccessTimer) clearTimeout(window.saveSuccessTimer);
        window.saveSuccessTimer = setTimeout(() => {
          attendanceSaveSuccessMessage = "";
          const msgEl = document.getElementById("attFilterSuccessMsg");
          if (msgEl) {
            msgEl.style.display = "none";
          }
        }, 1500);
      }, { loadingText: "Saving Attendance..." });
    });
  }

  // Load past log button (Read-Only Mode)
  document.querySelectorAll(".load-log-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      isAttendanceReadOnly = true;
      isAttendanceDetailsEntered = true;
      attendanceFilterDate = btn.dataset.date || getTodayISODate();
      attendanceFilterDivision = btn.dataset.div || "";
      attendanceFilterSemester = btn.dataset.sem || "";
      attendanceFilterCourseYear = btn.dataset.year || "";
      navigate("attendance");
      setTimeout(() => {
        const entryPanel = document.querySelector(".attendance-panel");
        if (entryPanel) entryPanel.scrollIntoView({ behavior: "smooth" });
      }, 50);
    });
  });

  // Edit past log button (Editing Mode)
  document.querySelectorAll(".edit-log-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      isAttendanceReadOnly = false;
      isAttendanceDetailsEntered = true;
      if (btn.dataset.date) attendanceFilterDate = btn.dataset.date;
      if (btn.dataset.div) attendanceFilterDivision = btn.dataset.div;
      if (btn.dataset.sem) attendanceFilterSemester = btn.dataset.sem;
      if (btn.dataset.year) attendanceFilterCourseYear = btn.dataset.year;
      navigate("attendance");
      setTimeout(() => {
        const entryPanel = document.querySelector(".attendance-panel");
        if (entryPanel) entryPanel.scrollIntoView({ behavior: "smooth" });
      }, 50);
    });
  });

  // Delete past log button via dedicated /api/attendance/:id endpoint
  document.querySelectorAll(".delete-log-btn").forEach(btn => {
    btn.addEventListener("click", async (e) => {
      if (e) e.preventDefault();
      const dDate = btn.dataset.date;
      const dDiv = btn.dataset.div;
      const dSem = btn.dataset.sem;
      const dYear = btn.dataset.year;

      if (!confirm("Are you sure you want to delete this attendance record?")) return;

      const activeOpsYear = getActiveOperationalAcademicYear();
      const toDeleteEntries = (ACADEMIC.dailyAttendance || []).filter(entry =>
        entry &&
        entry.subject === currentUser.subject &&
        entry.isoDate === dDate &&
        entry.division === dDiv &&
        entry.semester === dSem &&
        (!dYear || dYear === "undefined" || !entry.courseYear || entry.courseYear === dYear) &&
        (!activeOpsYear || !entry.academicYear || (typeof areAcademicYearsEqual === "function" ? areAcademicYearsEqual(entry.academicYear, activeOpsYear) : entry.academicYear === activeOpsYear))
      );

      await withActionLock(btn, async () => {
        const targetEntry = toDeleteEntries[0];
        const targetId = targetEntry ? (targetEntry.attendanceId || targetEntry.id || "") : "";
        const activeYear = (targetEntry && targetEntry.academicYear) || getActiveOperationalAcademicYear();

        if (targetId) {
          const delUrl = `/api/attendance/${encodeURIComponent(targetId)}${activeYear ? `?academicYear=${encodeURIComponent(activeYear)}` : ""}`;
          const delRes = await apiRequest(delUrl, { method: "DELETE" });
          if (!delRes || delRes.success === false) {
            showToast(formatScopedApiError(delRes, "Failed to delete attendance log."), "error");
            return;
          }
        }

        const logItem = btn.closest(".history-item, tr, .card, .att-log-card");
        if (logItem) logItem.remove();

        const delSet = new Set(toDeleteEntries);
        ACADEMIC.dailyAttendance = (ACADEMIC.dailyAttendance || []).filter(entry => !delSet.has(entry));
        updateStudentOverallAttendance(currentUser.subject, { skipBackendSync: true });
        showToast("Attendance record deleted successfully!", "success");
      }, { loadingText: "Deleting..." });
    });
  });

  // Clear all past logs button via dedicated subject-scoped DELETE endpoint
  const deleteAllBtn = $("deleteAllLogsBtn");
  if (deleteAllBtn) {
    deleteAllBtn.addEventListener("click", async (e) => {
      if (e) e.preventDefault();
      const subjectObj = subjectById(currentUser ? currentUser.subject : "") || { name: "this subject" };
      if (!confirm(`Are you sure you want to delete ALL stored attendance records for ${subjectObj.name}?`)) return;

      await withActionLock(deleteAllBtn, async () => {
        const activeYear = getActiveOperationalAcademicYear();
        const params = new URLSearchParams();
        if (activeYear) params.set("academicYear", activeYear);
        const clearUrl = `/api/attendance/subject/${encodeURIComponent(currentUser.subject)}${params.toString() ? `?${params.toString()}` : ""}`;
        const clearRes = await apiRequest(clearUrl, { method: "DELETE" });
        if (!clearRes || clearRes.success === false) {
          showToast(formatScopedApiError(clearRes, "Failed to clear attendance records."), "error");
          return;
        }

        const deletedIdSet = new Set((clearRes.deletedIds || []).map(String));
        ACADEMIC.dailyAttendance = (ACADEMIC.dailyAttendance || []).filter(entry => {
          if (!entry) return false;
          if (deletedIdSet.size > 0) {
            const eid = String(entry.attendanceId || entry.id || "");
            if (eid && deletedIdSet.has(eid)) return false;
            return true;
          }
          return entry.subject !== currentUser.subject;
        });

        updateStudentOverallAttendance(currentUser.subject, { skipBackendSync: true });
        showToast("Attendance logs cleared successfully!", "success");
        navigate("attendance");
      }, { loadingText: "Clearing..." });
    });
  }
}

function initMarksPage() {
  if (currentUser.role !== "faculty") return;

  const configForm = $("maxMarksConfigForm");
  if (configForm) {
    configForm.addEventListener("submit", async e => {
      e.preventDefault();
      const m1 = parseInt($("maxInternal1Select").value, 10) || 20;
      const m2 = parseInt($("maxInternal2Select").value, 10) || 20;
      const cfgBtn = configForm.querySelector('button[type="submit"]');

      await withActionLock(cfgBtn, async () => {
        const activeYear = getActiveOperationalAcademicYear();
        const res = await apiRequest("/api/academic/marks-config", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject: currentUser.subject,
            maxInternal1: m1,
            maxInternal2: m2,
            ...(activeYear ? { academicYear: activeYear } : {})
          })
        });
        if (!res || res.success === false) {
          showToast(formatScopedApiError(res, "Failed to update subject marks configuration."), "error");
          return;
        }
        if (!ACADEMIC.subjectMarksConfig) ACADEMIC.subjectMarksConfig = {};
        ACADEMIC.subjectMarksConfig[currentUser.subject] = res.config || { maxInternal1: m1, maxInternal2: m2, maxAssignment: 10 };
        saveAcademicData({ skipBackendSync: true });
        showToast("Maximum marks configuration updated!", "success");
        navigate("marks");
      }, { loadingText: "Updating..." });
    });
  }

  // Division Filter change handler
  const divFilter = $("marksDivisionFilter");
  if (divFilter) {
    divFilter.addEventListener("change", e => {
      window.facultyMarksDivisionFilter = e.target.value;
      navigate("marks");
    });
  }

  // Live total calculation, independent component validation and unsaved warning
  document.querySelectorAll(".marks-input-field").forEach(input => {
    input.addEventListener("input", () => {
      const username = input.dataset.username;
      const field = input.dataset.field; // "internal1", "internal2", "assignment"
      if (!username) return;

      const config = getSubjectMarksConfig(currentUser.subject);
      const maxI1 = config.maxInternal1 || 20;
      const maxI2 = config.maxInternal2 || 20;
      const maxVal = field === "internal1" ? maxI1 : (field === "internal2" ? maxI2 : 10);
      const maxTotal = maxI1 + maxI2 + 10;

      const valStr = input.value.trim();
      const valNum = parseFloat(valStr);

      // Validate bounds: non-negative and <= maxVal
      if (valStr !== "" && (isNaN(valNum) || valNum < 0 || valNum > maxVal)) {
        input.classList.add("is-invalid");
        input.title = valNum < 0 ? "Marks cannot be negative" : `Maximum allowed mark is ${maxVal}`;
      } else {
        input.classList.remove("is-invalid");
        input.title = "";
      }

      // Reveal Unsaved Changes Bar
      const unsavedBar = $("marksUnsavedWarning");
      if (unsavedBar) unsavedBar.style.display = "flex";

      // Recalculate row total and status
      const row = document.querySelector(`tr[data-student-row="${username}"]`);
      if (!row) return;

      const i1Inp = row.querySelector(`input[data-field="internal1"]`);
      const i2Inp = row.querySelector(`input[data-field="internal2"]`);
      const assignInp = row.querySelector(`input[data-field="assignment"]`);

      const i1 = i1Inp && i1Inp.value.trim() !== "" ? parseFloat(i1Inp.value) : NaN;
      const i2 = i2Inp && i2Inp.value.trim() !== "" ? parseFloat(i2Inp.value) : NaN;
      const assign = assignInp && assignInp.value.trim() !== "" ? parseFloat(assignInp.value) : NaN;

      const countEntered = (!isNaN(i1) ? 1 : 0) + (!isNaN(i2) ? 1 : 0) + (!isNaN(assign) ? 1 : 0);
      const badge = document.getElementById(`total-badge-${username}`);
      if (badge) {
        if (countEntered === 0) {
          badge.className = "att-status-pill badge-unmarked";
          badge.innerHTML = "Awaiting Marks";
        } else {
          const tot = (isNaN(i1) ? 0 : i1) + (isNaN(i2) ? 0 : i2) + (isNaN(assign) ? 0 : assign);
          if (countEntered === 3) {
            badge.className = "att-status-pill badge-p";
            badge.innerHTML = `<strong>${tot}</strong> / ${maxTotal} (Completed)`;
          } else {
            badge.className = "att-status-pill badge-amber";
            badge.innerHTML = `<strong>${tot}</strong> / ${maxTotal} (Incomplete)`;
          }
        }
      }
    });
  });

  // Batch Form Submit
  const batchForm = $("marksBatchForm");
  if (batchForm) {
    batchForm.addEventListener("submit", async event => {
      event.preventDefault();
      const config = getSubjectMarksConfig(currentUser.subject);
      const maxI1 = config.maxInternal1 || 20;
      const maxI2 = config.maxInternal2 || 20;

      const facultySem = getSemesterForSubject(currentUser.subject);
      const facultyYear = getCourseYearForSemester(facultySem);

      const activeClassDivision = getFacultySubjectDivision(currentUser, currentUser.subject);
      const currentMarksDiv = window.facultyMarksDivisionFilter || activeClassDivision;
      const targetDiv = (currentMarksDiv === "All Divisions" || currentMarksDiv === "Both Divisions") ? activeClassDivision : currentMarksDiv;
      const filteredStudents = getStudentsForSubject(currentUser.subject, targetDiv);

      let hasError = false;
      let firstInvalidEl = null;
      const msg = $("marksBatchMessage");

      filteredStudents.forEach(s => {
        if (hasError) return;
        const row = document.querySelector(`tr[data-student-row="${s.username}"]`);
        if (!row) return;

        const i1Inp = row.querySelector(`input[data-field="internal1"]`);
        const i2Inp = row.querySelector(`input[data-field="internal2"]`);
        const assignInp = row.querySelector(`input[data-field="assignment"]`);

        const i1Val = i1Inp ? i1Inp.value.trim() : "";
        const i2Val = i2Inp ? i2Inp.value.trim() : "";
        const assignVal = assignInp ? assignInp.value.trim() : "";

        const i1 = i1Val !== "" ? parseFloat(i1Val) : null;
        const i2 = i2Val !== "" ? parseFloat(i2Val) : null;
        const assign = assignVal !== "" ? parseFloat(assignVal) : null;

        if (i1 !== null && (isNaN(i1) || i1 < 0 || i1 > maxI1)) {
          if (i1Inp) {
            i1Inp.classList.add("is-invalid");
            if (!firstInvalidEl) firstInvalidEl = i1Inp;
          }
          if (msg) {
            msg.textContent = `1st Internal mark for ${s.name} must be between 0 and ${maxI1}.`;
            msg.className = "message error";
          }
          hasError = true;
          return;
        }

        if (i2 !== null && (isNaN(i2) || i2 < 0 || i2 > maxI2)) {
          if (i2Inp) {
            i2Inp.classList.add("is-invalid");
            if (!firstInvalidEl) firstInvalidEl = i2Inp;
          }
          if (msg) {
            msg.textContent = `2nd Internal mark for ${s.name} must be between 0 and ${maxI2}.`;
            msg.className = "message error";
          }
          hasError = true;
          return;
        }

        if (assign !== null && (isNaN(assign) || assign < 0 || assign > 10)) {
          if (assignInp) {
            assignInp.classList.add("is-invalid");
            if (!firstInvalidEl) firstInvalidEl = assignInp;
          }
          if (msg) {
            msg.textContent = `Assignment mark for ${s.name} must be between 0 and 10.`;
            msg.className = "message error";
          }
          hasError = true;
          return;
        }
      });

      if (hasError) {
        if (firstInvalidEl) {
          firstInvalidEl.scrollIntoView({ behavior: "smooth", block: "center" });
          firstInvalidEl.focus();
        }
        showToast("Please correct invalid marks before saving.", "error");
        return;
      }

      const submitBtn = batchForm.querySelector('button[type="submit"]');
      await withActionLock(submitBtn, async () => {
        const entries = [];
        filteredStudents.forEach(s => {
          const row = document.querySelector(`tr[data-student-row="${s.username}"]`);
          if (!row) return;

          const i1Inp = row.querySelector(`input[data-field="internal1"]`);
          const i2Inp = row.querySelector(`input[data-field="internal2"]`);
          const assignInp = row.querySelector(`input[data-field="assignment"]`);

          const i1Val = i1Inp ? i1Inp.value.trim() : "";
          const i2Val = i2Inp ? i2Inp.value.trim() : "";
          const assignVal = assignInp ? assignInp.value.trim() : "";

          const i1 = i1Val !== "" ? parseFloat(i1Val) : null;
          const i2 = i2Val !== "" ? parseFloat(i2Val) : null;
          const assign = assignVal !== "" ? parseFloat(assignVal) : null;

          entries.push({
            studentUsername: s.username,
            internal1: i1,
            internal2: i2,
            assignment: assign
          });
        });

        if (entries.length === 0) {
          showToast("No students to save marks for.", "error");
          return;
        }

        const activeYear = getActiveOperationalAcademicYear();
        const syncRes = await apiRequest("/api/academic/marks", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject: currentUser.subject,
            division: targetDiv,
            semester: facultySem,
            ...(activeYear ? { academicYear: activeYear } : {}),
            entries
          })
        });

        if (!syncRes || syncRes.success === false) {
          const errMsg = formatScopedApiError(syncRes, "Failed to sync marks to the server. Your entered marks have been preserved; please retry.");
          if (msg) {
            msg.textContent = `${errMsg}`;
            msg.className = "message error";
          }
          showToast(errMsg, "error");
          return;
        }

        const updatedMap = syncRes.updatedMarks || {};
        for (const [stuUsername, savedMark] of Object.entries(updatedMap)) {
          const record = ensureStudentRecord(stuUsername);
          record.marks[currentUser.subject] = savedMark;
        }
        saveAcademicData({ skipBackendSync: true });

        const unsavedBar = $("marksUnsavedWarning");
        if (unsavedBar) unsavedBar.style.display = "none";

        if (msg) {
          msg.textContent = "All student marks saved successfully!";
          msg.className = "message success";
          setTimeout(() => {
            if (msg) msg.textContent = "";
          }, 3000);
        }
        showToast("All student marks saved successfully!", "success");
      }, { loadingText: "Saving Marks..." });
    });
  }
}

function initAssignmentsPage() {
  if (currentUser.role === "faculty") {
    const form = $("assignmentForm");
    if (form) {
      form.addEventListener("submit", async event => {
        event.preventDefault();
        const title = $("assignmentTitle").value.trim();
        const description = $("assignmentDescription") ? $("assignmentDescription").value.trim() : "";
        const due = $("assignmentDue").value;
        const status = "Pending";
        const fileInput = $("assignmentDocFile");

        if (!title || !due) {
          $("assignmentMessage").textContent = "Fill in title and submission date.";
          $("assignmentMessage").className = "message error";
          return;
        }
        const targetSub = (currentUser && currentUser.subject) ? currentUser.subject : ($("assignmentTargetSubject") ? $("assignmentTargetSubject").value : "");
        const facSubDiv = currentUser ? getFacultySubjectDivision(currentUser, targetSub) : "Both Divisions";
        const targetDivInput = $("assignmentTargetDivision");
        const selectedTargetDiv = targetDivInput ? String(targetDivInput.value || "").trim() : "";
        const facultySem = getSemesterForSubject(targetSub);
        const facultyYear = getCourseYearForSemester(facultySem);
        const allowedDivMeta = getFacultyAllowedDivisionsForSubject(currentUser, targetSub, facultyYear);
        const targetDiv = selectedTargetDiv || ((facSubDiv && !isUniversalClientDivision(facSubDiv)) ? facSubDiv : (allowedDivMeta.isUniversal ? "All Divisions" : (allowedDivMeta.divisions[0] || "")));

        if (!targetDiv) {
          $("assignmentMessage").textContent = "Please select a valid authorized division for this assignment.";
          $("assignmentMessage").className = "message error";
          return;
        }

        if (fileInput && fileInput.files && fileInput.files[0]) {
          const attCheck = validateClientAttachmentFile(fileInput.files[0]);
          if (!attCheck.valid) {
            if ($("assignmentMessage")) {
              $("assignmentMessage").textContent = attCheck.message;
              $("assignmentMessage").className = "message error";
            }
            showToast(attCheck.message, "error");
            return;
          }
        }

        let targetStudents = getStudentsForSubject(targetSub, targetDiv);
        if (targetDiv && !isUniversalClientDivision(targetDiv)) {
          const divStudents = targetStudents.filter(s => {
            const p = getAuthoritativeStudentPlacement(s);
            return ((p && p.division) || s.division || "") === targetDiv;
          });
          targetStudents = divStudents;
        }

        if (!targetStudents.length) {
          targetStudents = [{ username: "all", name: "All Students", division: targetDiv }];
        }

        const submitBtn = form.querySelector('button[type="submit"]');
        await withActionLock(submitBtn, async () => {
          const saveAndNavigate = async (fileName, fileData) => {
            const assignBaseId = "assign_" + Date.now();
            const activeYear = getActiveOperationalAcademicYear();

            const res = await apiRequest("/api/academic/assignments", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                id: assignBaseId,
                title,
                description,
                subject: targetSub,
                targetDivision: targetDiv,
                ...(facultySem ? { semester: facultySem } : {}),
                due,
                fileName: fileName || "",
                fileData: fileData || "",
                status,
                students: targetStudents.map(s => s.username),
                ...(activeYear ? { academicYear: activeYear } : {})
              })
            });

            if (!res || res.success === false) {
              const errMsg = formatScopedApiError(res, "Failed to publish assignment. Your entered details have been preserved; please retry.");
              if ($("assignmentMessage")) {
                $("assignmentMessage").textContent = errMsg;
                $("assignmentMessage").className = "message error";
              }
              showToast(errMsg, "error");
              return;
            }

            if (!Array.isArray(ACADEMIC.assignments)) ACADEMIC.assignments = [];
            const createdList = Array.isArray(res.assignments) ? res.assignments : [];
            createdList.forEach(entry => {
              const idx = ACADEMIC.assignments.findIndex(a => a && ((entry.assignmentId && a.assignmentId === entry.assignmentId) || (entry.id && a.id === entry.id && a.student === entry.student)));
              if (idx >= 0) ACADEMIC.assignments[idx] = entry;
              else ACADEMIC.assignments.push(entry);
            });
            saveAcademicData({ skipBackendSync: true });
            showToast("Assignment published successfully!", "success");
            navigate("assignments");
          };

          if (fileInput && fileInput.files && fileInput.files[0]) {
            const file = fileInput.files[0];
            const attCheck = validateClientAttachmentFile(file);
            if (!attCheck.valid) {
              if ($("assignmentMessage")) {
                $("assignmentMessage").textContent = attCheck.message;
                $("assignmentMessage").className = "message error";
              }
              return;
            }
            await new Promise((resolve) => {
              const reader = new FileReader();
              reader.onload = async function (e) {
                await saveAndNavigate(file.name, e.target.result);
                resolve();
              };
              reader.onerror = function () {
                const errMsg = "Failed to read the selected attachment file. Please try another file.";
                if ($("assignmentMessage")) {
                  $("assignmentMessage").textContent = errMsg;
                  $("assignmentMessage").className = "message error";
                }
                showToast(errMsg, "error");
                resolve();
              };
              reader.readAsDataURL(file);
            });
          } else {
            await saveAndNavigate("", "");
          }
        }, { loadingText: "Publishing..." });
      });
    }

    const searchInput = $("assignmentStudentSearch");
    const clearBtn = $("clearAssignmentSearch");
    if (searchInput) {
      const filterTableRows = () => {
        const query = searchInput.value.trim().toLowerCase();
        assignmentSearchQuery = searchInput.value;
        if (clearBtn) {
          clearBtn.style.display = query ? "inline-block" : "none";
        }
        const rows = document.querySelectorAll(".assignment-table-row");
        let visibleCount = 0;
        rows.forEach(row => {
          const name = (row.dataset.studentName || "").toLowerCase();
          const username = (row.dataset.studentUsername || "").toLowerCase();
          const title = (row.dataset.assignmentTitle || "").toLowerCase();
          const matches = !query || name.includes(query) || username.includes(query) || title.includes(query);
          row.style.display = matches ? "" : "none";
          if (matches) visibleCount++;
        });

        const countBadge = $("assignmentRecordCount");
        if (countBadge) {
          countBadge.textContent = `${visibleCount} Records`;
        }

        const noResultsRow = $("assignmentNoResultsRow");
        if (noResultsRow) {
          noResultsRow.style.display = (visibleCount === 0 && rows.length > 0) ? "" : "none";
        }
      };

      searchInput.addEventListener("input", filterTableRows);

      if (clearBtn) {
        clearBtn.addEventListener("click", () => {
          searchInput.value = "";
          assignmentSearchQuery = "";
          filterTableRows();
          searchInput.focus();
        });
      }
    }

    // Status, Delete, and Clear All actions are handled seamlessly with instant 0ms DOM updates by the global delegated click listener.

    const divFilter = $("assignmentDivisionFilter");
    if (divFilter) {
      divFilter.addEventListener("change", () => {
        assignmentFilterDivision = divFilter.value;
        navigate("assignments");
      });
    }
  } else if (currentUser && currentUser.role === "student") {
    let activeAssignStatus = "all";
    const statusTabs = document.querySelectorAll("[data-stu-assign-filter]");
    const subjectSelect = $("stuAssignSubjectFilter");
    const applyStudentAssignFilters = () => {
      const subVal = subjectSelect ? subjectSelect.value : "all";
      let visibleCount = 0;
      document.querySelectorAll("#studentAssignmentList .assignment").forEach(card => {
        const cardStatus = String(card.dataset.assignStatus || "pending").toLowerCase();
        const cardSub = String(card.dataset.assignSubject || "");
        const matchStatus = activeAssignStatus === "all" || cardStatus === activeAssignStatus;
        const matchSub = subVal === "all" || cardSub === subVal;
        const show = matchStatus && matchSub;
        card.style.display = show ? "" : "none";
        if (show) visibleCount++;
      });
      const emptyEl = $("stuAssignFilteredEmpty");
      if (emptyEl) emptyEl.classList.toggle("hidden", visibleCount > 0);
    };
    statusTabs.forEach(tab => {
      tab.addEventListener("click", () => {
        activeAssignStatus = tab.dataset.stuAssignFilter || "all";
        statusTabs.forEach(t => {
          const isAct = t === tab;
          t.classList.toggle("is-active", isAct);
          t.setAttribute("aria-pressed", isAct ? "true" : "false");
        });
        applyStudentAssignFilters();
      });
    });
    if (subjectSelect) {
      subjectSelect.addEventListener("change", applyStudentAssignFilters);
    }
  }
}

function initNotesPage() {
  markNotesAsSeen();
  if (currentUser.role === "faculty") {
    const uploadBtn = $("btnUploadNotes");
    if (uploadBtn) {
      uploadBtn.addEventListener("click", async () => {
        const titleEl = $("notesTitle");
        const subEl = $("notesTargetSubject");
        const divEl = $("notesDivision");
        const fileEl = $("notesFile");
        const msgEl = $("notesMessage");

        const title = titleEl ? titleEl.value.trim() : "";
        const targetSubject = (currentUser && currentUser.subject) ? currentUser.subject : (subEl ? subEl.value : "");
        const facSubDiv = currentUser ? getFacultySubjectDivision(currentUser, targetSubject) : "Both Divisions";
        const facultySem = getSemesterForSubject(targetSubject);
        const facultyYear = getCourseYearForSemester(facultySem);
        const allowedDivMeta = getFacultyAllowedDivisionsForSubject(currentUser, targetSubject, facultyYear);
        const selectedDiv = divEl ? String(divEl.value || "").trim() : "";
        const division = selectedDiv || ((facSubDiv && !isUniversalClientDivision(facSubDiv)) ? facSubDiv : (allowedDivMeta.isUniversal ? "All Divisions" : (allowedDivMeta.divisions[0] || "")));

        if (!title) {
          if (msgEl) {
            msgEl.textContent = "Please enter a title for the study notes.";
            msgEl.className = "message error";
          }
          return;
        }
        if (!division) {
          if (msgEl) {
            msgEl.textContent = "Please select an authorized target division for the study notes.";
            msgEl.className = "message error";
          }
          return;
        }

        if (fileEl && fileEl.files && fileEl.files[0]) {
          const attCheck = validateClientAttachmentFile(fileEl.files[0]);
          if (!attCheck.valid) {
            if (msgEl) {
              msgEl.textContent = attCheck.message;
              msgEl.className = "message error";
            }
            showToast(attCheck.message, "error");
            return;
          }
        }

        await withActionLock(uploadBtn, async () => {
          const saveAndNavigate = async (fileName, fileData) => {
            const activeYear = getActiveOperationalAcademicYear();
            const res = await apiRequest("/api/academic/notes", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                id: "note_" + Date.now(),
                subject: targetSubject,
                ...(facultySem ? { semester: facultySem } : {}),
                title: title,
                division: division,
                fileName: fileName || "",
                fileData: fileData || "",
                date: new Date().toISOString().slice(0, 10),
                ...(activeYear ? { academicYear: activeYear } : {})
              })
            });

            if (!res || res.success === false) {
              const errMsg = formatScopedApiError(res, "Failed to upload study notes. Your entered details have been preserved; please retry.");
              if (msgEl) {
                msgEl.textContent = errMsg;
                msgEl.className = "message error";
              }
              showToast(errMsg, "error");
              return;
            }

            if (!Array.isArray(ACADEMIC.notes)) ACADEMIC.notes = [];
            if (res.note) ACADEMIC.notes.unshift(res.note);
            saveAcademicData({ skipBackendSync: true });
            showToast("Study notes uploaded successfully!", "success");
            navigate("notes");
          };

          if (fileEl && fileEl.files && fileEl.files[0]) {
            const file = fileEl.files[0];
            const attCheck = validateClientAttachmentFile(file);
            if (!attCheck.valid) {
              if (msgEl) {
                msgEl.textContent = attCheck.message;
                msgEl.className = "message error";
              }
              return;
            }
            await new Promise((resolve) => {
              const reader = new FileReader();
              reader.onload = async function (e) {
                await saveAndNavigate(file.name, e.target.result);
                resolve();
              };
              reader.onerror = function () {
                const errMsg = "Failed to read the selected attachment file. Please try another file.";
                if (msgEl) {
                  msgEl.textContent = errMsg;
                  msgEl.className = "message error";
                }
                showToast(errMsg, "error");
                resolve();
              };
              reader.readAsDataURL(file);
            });
          } else {
            await saveAndNavigate("", "");
          }
        }, { loadingText: "Uploading Notes..." });
      });
    }

    document.querySelectorAll(".btn-delete-note").forEach(btn => {
      btn.addEventListener("click", async (e) => {
        if (e) e.preventDefault();
        const noteId = btn.dataset.noteId;
        if (!noteId || !Array.isArray(ACADEMIC.notes)) return;
        if (!confirm("Are you sure you want to delete this study note?")) return;

        await withActionLock(btn, async () => {
          const targetNote = ACADEMIC.notes.find(n => n && (n.id === noteId || n.noteId === noteId));
          const activeYear = (targetNote && targetNote.academicYear) || getActiveOperationalAcademicYear();
          const delUrl = `/api/academic/notes/${encodeURIComponent(noteId)}${activeYear ? `?academicYear=${encodeURIComponent(activeYear)}` : ""}`;
          const res = await apiRequest(delUrl, { method: "DELETE" });
          if (!res || res.success === false) {
            showToast(formatScopedApiError(res, "Failed to delete study note."), "error");
            return;
          }

          const card = btn.closest(".note-card-item, .card, .panel, tr");
          if (card) card.remove();

          ACADEMIC.notes = ACADEMIC.notes.filter(n => n && n.id !== noteId && n.noteId !== noteId);
          saveAcademicData({ skipBackendSync: true });
          updateNotesBadges();
          showToast("Study note deleted successfully!", "success");
        }, { loadingText: "Deleting..." });
      });
    });
  }

  if (currentUser.role === "student") {
    const searchInput = $("notesSearchInput");
    const subjectFilter = $("notesSubjectFilter");

    const filterNotes = () => {
      const q = (searchInput ? searchInput.value : "").trim().toLowerCase();
      const sub = subjectFilter ? subjectFilter.value : "All Subjects";

      document.querySelectorAll(".note-card-item").forEach(card => {
        const cardTitle = (card.dataset.title || "").toLowerCase();
        const cardDesc = (card.dataset.desc || "").toLowerCase();
        const cardSubject = card.dataset.subject || "";

        const matchQ = !q || cardTitle.includes(q) || cardDesc.includes(q);
        const matchSub = (sub === "All Subjects") || (cardSubject === sub);

        card.style.display = (matchQ && matchSub) ? "" : "none";
      });
    };

    if (searchInput) searchInput.addEventListener("input", filterNotes);
    if (subjectFilter) subjectFilter.addEventListener("change", filterNotes);
  }
}

let adminStudentStatusFilter = "all";

function initAdminUserManagement(role = "student") {
  const searchInput = document.querySelector(`[data-user-search="${role}"]`);
  const applyFilters = () => {
    const q = searchInput ? searchInput.value.trim().toLowerCase() : "";
    const statusFilter = role === "student" ? (adminStudentStatusFilter || "all") : "all";
    document.querySelectorAll(`[data-user-row="${role}"]`).forEach(row => {
      const name = (row.dataset.userName || "").toLowerCase();
      const username = (row.dataset.userUsername || "").toLowerCase();
      const div = (row.dataset.userDivision || "").toLowerCase();
      const rowStatus = (row.dataset.userStatus || "active").toLowerCase();
      const rowPlacement = (row.dataset.placementState || "").toLowerCase();

      const textMatch = !q || name.includes(q) || username.includes(q) || div.includes(q);
      let filterMatch = true;
      if (role === "student" && statusFilter !== "all") {
        if (statusFilter === "active") filterMatch = rowStatus === "active";
        else if (statusFilter === "graduated") filterMatch = rowStatus === "graduated";
        else if (statusFilter === "conflict") filterMatch = rowPlacement === "student_modified_pending_review";
        else if (statusFilter === "archived") filterMatch = rowStatus !== "active";
      }
      row.style.display = (textMatch && filterMatch) ? "" : "none";
    });
  };
  if (searchInput) {
    searchInput.addEventListener("input", applyFilters);
  }
  if (role === "student") {
    document.querySelectorAll("[data-student-status-filter]").forEach(btn => {
      btn.addEventListener("click", () => {
        adminStudentStatusFilter = btn.dataset.studentStatusFilter || "all";
        document.querySelectorAll("[data-student-status-filter]").forEach(b => {
          b.classList.toggle("active", (b.dataset.studentStatusFilter || "all") === adminStudentStatusFilter);
        });
        applyFilters();
      });
    });
    document.querySelectorAll("[data-open-lifecycle-username]").forEach(btn => {
      btn.addEventListener("click", () => {
        openStudentLifecycleModal(decodeURIComponent(btn.dataset.openLifecycleUsername || ""));
      });
    });
    applyFilters();
  }

  if (role === "faculty") {
    document.querySelectorAll("[data-admin-faculty-tab]").forEach(btn => {
      btn.addEventListener("click", () => {
        adminFacultyTab = btn.dataset.adminFacultyTab || "active";
        const content = $("content");
        if (content && currentPage === "faculty") {
          content.innerHTML = pages.faculty();
          initAdminUserManagement("faculty");
        }
      });
    });
    document.querySelectorAll("[data-fac-approval-action]").forEach(btn => {
      btn.addEventListener("click", () => {
        const username = decodeURIComponent(btn.dataset.facApprovalUsername || "");
        const action = btn.dataset.facApprovalAction || "";
        if (username && (action === "approve" || action === "reject")) {
          openFacultyApprovalDecisionModal(username, action);
        }
      });
    });
  }

  document.querySelectorAll(`[data-remove-user-role="${role}"]`).forEach(btn => {
    btn.onclick = async (e) => {
      e.preventDefault();
      const userRole = btn.dataset.removeUserRole;
      const username = btn.dataset.removeUserUsername;
      const name = btn.dataset.removeUserName || username;

      if (confirm(`Are you sure you want to remove ${role === "student" ? "student" : "faculty"} "${name}"?`)) {
        await withActionLock(btn, async () => {
          const userRow = btn.closest("tr, [data-user-row], .user-card, .card");
          try {
            const removed = await removeUserAccount(userRole, username);
            if (removed) {
              if (userRow) userRow.remove();
              setAdminNotice(`${role === "student" ? "Student" : "Faculty"} "${name}" was removed successfully.`, "success");
              showToast(`${role === "student" ? "Student" : "Faculty"} "${name}" removed.`, "success");
            }
          } catch (err) {
            console.error("Remove user error:", err);
            setAdminNotice(err.message || "Failed to remove user account.", "error");
            showToast(err.message || "Failed to remove user account.", "error");
          }
        }, { loadingText: "Removing..." });
      }
    };
  });
}

async function refreshAdminUserList(role = "student") {
  const refreshBtns = document.querySelectorAll(`[data-refresh-admin-users="${role}"]`);
  refreshBtns.forEach(b => {
    b.disabled = true;
    b.innerHTML = `<span>${renderIcon("hourglass", 18)} Refreshing...</span>`;
  });
  try {
    await hydrateUsersFromServer();
    await hydrateAcademicDataFromServer();
    if (role === "faculty" && currentUser && currentUser.role === "admin") {
      await loadAdminFacultyRegistrations({ silentRender: true });
    }
    if (currentPage === (role === "student" ? "students" : "faculty")) {
      const content = $("content");
      if (content) {
        content.innerHTML = pages[currentPage]();
        initAdminUserManagement(role);
      }
    }
  } catch (err) {
    console.error("Failed to refresh user list:", err);
  } finally {
    refreshBtns.forEach(b => {
      b.disabled = false;
      b.innerHTML = `<span>${renderIcon("rotate-cw", 18)} Refresh List</span>`;
    });
  }
}

function downloadTimetableCSV(division = activeTimetableDivision) {
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const daysHeader = ["Timing", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const isMasterView = division === "Master View" || division === "All Divisions";
  const displayDivision = isMasterView ? "All Divisions" : division;
  const rows = getTimetableEntries(displayDivision);

  const BASE_TIMES = [
    "9:00-10:00", "10:00-11:00", "11:00-11:15", "11:15-12:15",
    "12:15-1:15", "1:15-2:00", "2:00-3:00", "3:00-4:00", "4:00-5:00"
  ];
  const combinedTimes = Array.from(new Set([...BASE_TIMES, ...rows.map(r => r.time)]));
  const rowTimings = sortTimingsSerialwise(combinedTimes);

  let csvContent = `BHARATESH COLLEGE OF COMPUTER APPLICATIONS 2026\n`;
  csvContent += `Time Table - ${displayDivision}\n\n`;
  csvContent += daysHeader.join(",") + "\n";

  rowTimings.forEach(timeVal => {
    const normT = (timeVal || "").replace(/\s+/g, "").toLowerCase();
    const isBreak = normT.includes("11:00-11:15") || normT.includes("11-11:15");
    const isLunch = normT.includes("1:15-2:00");

    if (isBreak) {
      csvContent += `"${timeVal}",BREAK TIME,BREAK TIME,BREAK TIME,BREAK TIME,BREAK TIME,BREAK TIME\n`;
      return;
    }
    if (isLunch) {
      csvContent += `"${timeVal}",LUNCH BREAK,LUNCH BREAK,LUNCH BREAK,LUNCH BREAK,LUNCH BREAK,LUNCH BREAK\n`;
      return;
    }

    const rowCells = [timeVal];
    days.forEach(dayName => {
      const cellEntries = rows.filter(e =>
        (e.time || "").replace(/\s+/g, "").toLowerCase() === (timeVal || "").replace(/\s+/g, "").toLowerCase() &&
        e.day === dayName
      );
      const text = Array.from(new Set(cellEntries.map(e => e.subjectText || (subjectById(e.subject) ? subjectById(e.subject).short || subjectById(e.subject).name : e.subject)).filter(Boolean))).join(" / ");
      rowCells.push(`"${text || '-'}"`);
    });
    csvContent += rowCells.join(",") + "\n";
  });

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);
  link.setAttribute("download", `Timetable_${displayDivision.replace(/[\s()]+/g, '_')}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function printColorTimetablePDF(division) {
  const isStudent = currentUser && currentUser.role === "student";
  const displayDivision = isStudent ? (currentUser.division || "Div A") : (division || activeTimetableDivision || "Div A");
  const displaySemester = isStudent ? (currentUser.semester || "1st Semester") : (activeTimetableSemester || "1st Semester");

  const printWin = window.open('', '_blank');
  if (!printWin) return;

  const headerTitle = "BHARATESH COLLEGE OF COMPUTER APPLICATIONS 2026";
  const headerSubtitle = `${displaySemester} — ${displayDivision} Timetable`;

  let tableHtml = "";

  if (currentTimetableDoc && Array.isArray(currentTimetableDoc.days) && currentTimetableDoc.days.length && Array.isArray(currentTimetableDoc.timeSlots) && currentTimetableDoc.timeSlots.length) {
    const days = currentTimetableDoc.days;
    const slots = currentTimetableDoc.timeSlots;
    const cells = currentTimetableDoc.cells || [];

    tableHtml = `
      <table>
        <thead>
          <tr>
            <th style="width: 120px;">Timing</th>
            ${days.map(d => `<th>${escapeHtml(d.label)}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${slots.map(slot => {
            return `
              <tr>
                <td class="time-col">${escapeHtml(slot.label)}</td>
                ${days.map(d => {
                  const cell = cells.find(c => c.dayIndex === d.dayIndex && c.slotIndex === slot.slotIndex);
                  if (cell && cell.mergedInto) {
                    return ''; // Hidden because spanned by origin
                  }
                  const rSpan = (cell && cell.rowSpan) || 1;
                  const cSpan = (cell && cell.colSpan) || 1;
                  const isBold = cell && cell.bold;
                  const fFamily = (cell && cell.fontFamily) || "DM Sans";
                  const fSize = (cell && cell.fontSize) || "13px";
                  const tAlign = (cell && cell.textAlign) || "center";
                  const subText = (cell && cell.subject) ? cell.subject : "-";
                  const isFilled = subText && subText !== "-";

                  return `<td rowspan="${rSpan}" colspan="${cSpan}" style="font-weight:${isBold ? 'bold' : 'normal'}; font-family:${escapeHtml(fFamily)}; font-size:${escapeHtml(fSize)}; text-align:${escapeHtml(tAlign)}; padding:8px 6px;">
                    ${isFilled ? `<span class="subject-chip" style="font-weight:${isBold ? 'bold' : 'normal'};">${escapeHtml(subText)}</span>` : '-'}
                  </td>`;
                }).join('')}
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  } else {
    tableHtml = `
      <table>
        <thead><tr><th>Time</th><th>Subject</th></tr></thead>
        <tbody><tr><td colspan="2">No timetable entries available.</td></tr></tbody>
      </table>
    `;
  }

  printWin.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>${escapeHtml(headerTitle)} - ${escapeHtml(displayDivision)}</title>
      <style>
        * {
          box-sizing: border-box;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          color-adjust: exact !important;
        }
        body {
          font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
          padding: 24px;
          margin: 0;
          color: #0A2540;
          background: #ffffff;
        }
        .banner {
          text-align: center;
          margin-bottom: 20px;
          padding-bottom: 12px;
          border-bottom: 3px double #1459d9;
        }
        .banner h1 {
          font-size: 20px;
          font-weight: 800;
          margin: 0 0 6px 0;
          color: #0A2540;
          letter-spacing: 0.5px;
          text-transform: uppercase;
        }
        .banner p {
          font-size: 14px;
          font-weight: 700;
          color: #1459d9;
          margin: 0;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          text-align: center;
          font-size: 13px;
          border: 2px solid #1459d9;
          border-radius: 8px;
          overflow: hidden;
        }
        th {
          background: #1459d9 !important;
          color: #ffffff !important;
          padding: 10px 8px;
          border: 1px solid #0d42a6;
          font-weight: 800;
          font-size: 13px;
          letter-spacing: 0.5px;
          text-transform: uppercase;
        }
        td {
          border: 1px solid #cbd8f0;
          padding: 8px 6px;
          vertical-align: middle;
          background: #ffffff;
        }
        .time-col {
          font-weight: 800;
          background: #f6f8fd !important;
          color: #0A2540 !important;
          white-space: nowrap;
          border-right: 2px solid #1459d9;
        }
        .subject-chip {
          display: inline-block;
          background: #eaf2ff !important;
          color: #1459d9 !important;
          padding: 4px 8px;
          border-radius: 6px;
          border: 1px solid #b8d5fb;
        }
        @media print {
          @page {
            size: landscape;
            margin: 10mm;
          }
          body {
            padding: 0;
          }
        }
      </style>
    </head>
    <body>
      <div class="banner">
        <h1>${escapeHtml(headerTitle)}</h1>
        <p>${escapeHtml(headerSubtitle)}</p>
      </div>
      ${tableHtml}
      <script>
        window.onload = function() {
          setTimeout(function() {
            window.print();
          }, 300);
        };
      <\/script>
    </body>
    </html>
  `);
  printWin.document.close();
}

const TIMETABLE_DEFAULT_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const TIMETABLE_DEFAULT_SLOTS = [
  "9:00 - 10:00", "10:00 - 11:00", "11:00 - 11:15", "11:15 - 12:15",
  "12:15 - 1:15", "1:15 - 2:00", "2:00 - 3:00", "3:00 - 4:00", "4:00 - 5:00"
];

function createDefaultTimetableDoc(semester, division) {
  const days = TIMETABLE_DEFAULT_DAYS.map((d, i) => ({ dayIndex: i, label: d }));
  const timeSlots = TIMETABLE_DEFAULT_SLOTS.map((s, i) => ({ slotIndex: i, label: s }));
  const cells = [];
  for (let s = 0; s < timeSlots.length; s++) {
    for (let d = 0; d < days.length; d++) {
      cells.push({
        dayIndex: d,
        slotIndex: s,
        subject: "",
        bold: false,
        fontFamily: "DM Sans",
        fontSize: "13px",
        textAlign: "center",
        rowSpan: 1,
        colSpan: 1,
        mergedInto: null
      });
    }
  }
  return { semester, division, days, timeSlots, cells };
}

function normalizeTimetableDoc(rawDoc, semester, division) {
  if (!rawDoc || typeof rawDoc !== "object") {
    return createDefaultTimetableDoc(semester, division);
  }
  const rawDays = Array.isArray(rawDoc.days) && rawDoc.days.length ? rawDoc.days : TIMETABLE_DEFAULT_DAYS;
  const rawSlots = Array.isArray(rawDoc.timeSlots) && rawDoc.timeSlots.length ? rawDoc.timeSlots : TIMETABLE_DEFAULT_SLOTS;

  const days = rawDays.map((d, idx) => {
    if (typeof d === "object" && d !== null) {
      return { dayIndex: typeof d.dayIndex === "number" ? d.dayIndex : idx, label: String(d.label || d.name || "Day").trim() };
    }
    return { dayIndex: idx, label: String(d || "").trim() };
  });

  const timeSlots = rawSlots.map((s, idx) => {
    if (typeof s === "object" && s !== null) {
      return { slotIndex: typeof s.slotIndex === "number" ? s.slotIndex : idx, label: String(s.label || s.time || s.name || "Slot").trim() };
    }
    return { slotIndex: idx, label: String(s || "").trim() };
  });

  const cells = Array.isArray(rawDoc.cells) ? rawDoc.cells.map(c => ({
    dayIndex: Number(c.dayIndex),
    slotIndex: Number(c.slotIndex),
    subject: String(c.subject || "").trim(),
    bold: Boolean(c.bold),
    fontFamily: String(c.fontFamily || "DM Sans"),
    fontSize: String(c.fontSize || "13px"),
    textAlign: "center",
    rowSpan: Math.max(1, Number(c.rowSpan) || 1),
    colSpan: Math.max(1, Number(c.colSpan) || 1),
    mergedInto: c.mergedInto ? { dayIndex: Number(c.mergedInto.dayIndex), slotIndex: Number(c.mergedInto.slotIndex) } : null
  })) : [];

  for (let s = 0; s < timeSlots.length; s++) {
    for (let d = 0; d < days.length; d++) {
      const found = cells.some(c => c.dayIndex === d && c.slotIndex === s);
      if (!found) {
        cells.push({
          dayIndex: d,
          slotIndex: s,
          subject: "",
          bold: false,
          fontFamily: "DM Sans",
          fontSize: "13px",
          textAlign: "center",
          rowSpan: 1,
          colSpan: 1,
          mergedInto: null
        });
      }
    }
  }

  return {
    _id: rawDoc._id,
    semester: rawDoc.semester || semester,
    division: rawDoc.division || division,
    days,
    timeSlots,
    cells
  };
}

function getTimetableCell(doc, dayIdx, slotIdx) {
  if (!doc || !Array.isArray(doc.cells)) return null;
  let cell = doc.cells.find(c => c.dayIndex === dayIdx && c.slotIndex === slotIdx);
  if (!cell) {
    cell = {
      dayIndex: dayIdx,
      slotIndex: slotIdx,
      subject: "",
      bold: false,
      fontFamily: "DM Sans",
      fontSize: "13px",
      textAlign: "center",
      rowSpan: 1,
      colSpan: 1,
      mergedInto: null
    };
    doc.cells.push(cell);
  }
  return cell;
}

let loadedTimetableCacheKey = "";

async function loadTimetableDoc(semester, division, forceReload = false) {
  let activeYear = typeof getActiveOperationalAcademicYear === "function" ? getActiveOperationalAcademicYear() : "";
  if (!activeYear && typeof fetchAcademicYearsData === "function") {
    try {
      await fetchAcademicYearsData();
      activeYear = typeof getActiveOperationalAcademicYear === "function" ? getActiveOperationalAcademicYear() : "";
    } catch (_) {}
  }

  const cacheKey = `${activeYear || "none"}__${semester}__${division}`;
  if (!forceReload && currentTimetableDoc && loadedTimetableCacheKey === cacheKey) {
    return;
  }

  if (!activeYear) {
    timetableLoadError = "No active academic year is configured. Please ask an administrator to activate an academic year before viewing or saving timetables.";
    isTimetableEditMode = false;
    currentTimetableDoc = createDefaultTimetableDoc(semester, division);
    loadedTimetableCacheKey = cacheKey;
    render();
    return;
  }

  isTimetableLoading = true;
  timetableLoadError = "";
  try {
    const res = await apiRequest(`/api/timetable?semester=${encodeURIComponent(semester)}&division=${encodeURIComponent(division)}&academicYear=${encodeURIComponent(activeYear)}`);
    if (res && res.success) {
      if (res.timetable && (Array.isArray(res.timetable.days) || Array.isArray(res.timetable.cells))) {
        currentTimetableDoc = normalizeTimetableDoc(res.timetable, semester, division);
      } else {
        currentTimetableDoc = createDefaultTimetableDoc(semester, division);
      }
      timetableLoadError = "";
    } else {
      timetableLoadError = typeof formatScopedApiError === "function"
        ? formatScopedApiError(res, "Failed to load timetable for this semester and division.")
        : ((res && res.message) || "Failed to load timetable for this semester and division.");
      isTimetableEditMode = false;
      currentTimetableDoc = createDefaultTimetableDoc(semester, division);
    }
    loadedTimetableCacheKey = cacheKey;
  } catch (err) {
    console.error("Failed to load timetable:", err);
    timetableLoadError = (err && err.message) || "Failed to load timetable.";
    isTimetableEditMode = false;
    currentTimetableDoc = createDefaultTimetableDoc(semester, division);
    loadedTimetableCacheKey = cacheKey;
  } finally {
    isTimetableLoading = false;
    render();
  }
}

async function loadFacultySubjectView(forceReload = false) {
  try {
    let activeYear = typeof getActiveOperationalAcademicYear === "function" ? getActiveOperationalAcademicYear() : "";
    if (!activeYear && typeof fetchAcademicYearsData === "function") {
      try {
        await fetchAcademicYearsData();
        activeYear = typeof getActiveOperationalAcademicYear === "function" ? getActiveOperationalAcademicYear() : "";
      } catch (_) {}
    }
    if (!activeYear) {
      facultySubjectViewData = [];
      timetableLoadError = "No active academic year is configured.";
      return;
    }
    const res = await apiRequest(`/api/timetable/faculty-view?academicYear=${encodeURIComponent(activeYear)}`);
    if (res && res.success && Array.isArray(res.facultyView)) {
      facultySubjectViewData = res.facultyView;
      timetableLoadError = "";
    } else {
      facultySubjectViewData = [];
      if (res && !res.success) {
        timetableLoadError = typeof formatScopedApiError === "function"
          ? formatScopedApiError(res, "Failed to load faculty subject timetable.")
          : (res.message || "Failed to load faculty subject timetable.");
      }
    }
  } catch (err) {
    console.error("Failed to load faculty view:", err);
    facultySubjectViewData = [];
  } finally {
    render();
  }
}

function handleTimetableCellSelect(dayIdx, slotIdx, isShift, isCtrl) {
  if (!isTimetableEditMode || !currentTimetableDoc) return;

  if (isShift && selectedTimetableCells.length > 0) {
    const anchor = selectedTimetableCells[0];
    const minD = Math.min(anchor.dayIndex, dayIdx);
    const maxD = Math.max(anchor.dayIndex, dayIdx);
    const minS = Math.min(anchor.slotIndex, slotIdx);
    const maxS = Math.max(anchor.slotIndex, slotIdx);

    const newSel = [];
    for (let s = minS; s <= maxS; s++) {
      for (let d = minD; d <= maxD; d++) {
        newSel.push({ dayIndex: d, slotIndex: s });
      }
    }
    selectedTimetableCells = newSel;
  } else if (isCtrl) {
    const existsIdx = selectedTimetableCells.findIndex(c => c.dayIndex === dayIdx && c.slotIndex === slotIdx);
    if (existsIdx >= 0) {
      selectedTimetableCells.splice(existsIdx, 1);
    } else {
      selectedTimetableCells.push({ dayIndex: dayIdx, slotIndex: slotIdx });
    }
  } else {
    selectedTimetableCells = [{ dayIndex: dayIdx, slotIndex: slotIdx }];
  }

  updateTimetableSelectionUI();
}

function updateTimetableSelectionUI() {
  document.querySelectorAll(".timetable-matrix-table td.grid-cell").forEach(el => {
    const dIdx = Number(el.dataset.dayIdx);
    const sIdx = Number(el.dataset.slotIdx);
    const isSelected = selectedTimetableCells.some(c => c.dayIndex === dIdx && c.slotIndex === sIdx);
    if (isSelected) {
      el.classList.add("selected");
    } else {
      el.classList.remove("selected");
    }
  });

  const mergeBtn = $("tbBtnMerge");
  const boldBtn = $("tbBtnBold");
  const fontFamSel = $("tbSelectFontFamily");
  const fontSzSel = $("tbSelectFontSize");

  if (mergeBtn) {
    mergeBtn.disabled = selectedTimetableCells.length < 2;
  }

  if (selectedTimetableCells.length > 0 && currentTimetableDoc) {
    const firstSel = selectedTimetableCells[0];
    const cell = getTimetableCell(currentTimetableDoc, firstSel.dayIndex, firstSel.slotIndex);
    if (cell) {
      if (boldBtn) {
        if (cell.bold) boldBtn.classList.add("active");
        else boldBtn.classList.remove("active");
      }
      if (fontFamSel && cell.fontFamily) {
        fontFamSel.value = cell.fontFamily;
      }
      if (fontSzSel && cell.fontSize) {
        fontSzSel.value = cell.fontSize;
      }
    }
  }
}

function commitTimetableDomInputs() {
  if (!currentTimetableDoc) return;
  document.querySelectorAll(".timetable-matrix-table .direct-cell-input").forEach(input => {
    const dIdx = Number(input.dataset.dayIdx);
    const sIdx = Number(input.dataset.slotIdx);
    const cell = getTimetableCell(currentTimetableDoc, dIdx, sIdx);
    if (cell) {
      cell.subject = input.value.trim();
    }
  });

  document.querySelectorAll(".timetable-time-inline-edit").forEach(input => {
    const sIdx = Number(input.dataset.slotIdx);
    if (currentTimetableDoc && currentTimetableDoc.timeSlots && currentTimetableDoc.timeSlots[sIdx]) {
      currentTimetableDoc.timeSlots[sIdx].label = input.value.trim();
    }
  });
}

function mergeSelectedCells() {
  if (!currentTimetableDoc || selectedTimetableCells.length < 2) return;
  commitTimetableDomInputs();
  const minD = Math.min(...selectedTimetableCells.map(c => c.dayIndex));
  const maxD = Math.max(...selectedTimetableCells.map(c => c.dayIndex));
  const minS = Math.min(...selectedTimetableCells.map(c => c.slotIndex));
  const maxS = Math.max(...selectedTimetableCells.map(c => c.slotIndex));

  const totalCells = (maxD - minD + 1) * (maxS - minS + 1);
  if (selectedTimetableCells.length !== totalCells) {
    if (typeof showToast === "function") {
      showToast("Only contiguous rectangular selections can be merged.", "warning");
    } else {
      alert("Only contiguous rectangular selections can be merged.");
    }
    return;
  }

  const originCell = getTimetableCell(currentTimetableDoc, minD, minS);
  originCell.colSpan = maxD - minD + 1;
  originCell.rowSpan = maxS - minS + 1;
  originCell.mergedInto = null;

  if (!originCell.subject) {
    for (const sel of selectedTimetableCells) {
      const c = getTimetableCell(currentTimetableDoc, sel.dayIndex, sel.slotIndex);
      if (c && c.subject) {
        originCell.subject = c.subject;
        break;
      }
    }
  }

  for (let s = minS; s <= maxS; s++) {
    for (let d = minD; d <= maxD; d++) {
      if (d === minD && s === minS) continue;
      const c = getTimetableCell(currentTimetableDoc, d, s);
      c.mergedInto = { dayIndex: minD, slotIndex: minS };
      c.rowSpan = 1;
      c.colSpan = 1;
    }
  }

  selectedTimetableCells = [{ dayIndex: minD, slotIndex: minS }];
  render();
}

function toggleBoldSelected() {
  if (!currentTimetableDoc || !selectedTimetableCells.length) return;
  const firstCell = getTimetableCell(currentTimetableDoc, selectedTimetableCells[0].dayIndex, selectedTimetableCells[0].slotIndex);
  const targetBold = !firstCell.bold;
  for (const sel of selectedTimetableCells) {
    const c = getTimetableCell(currentTimetableDoc, sel.dayIndex, sel.slotIndex);
    if (c) c.bold = targetBold;
  }
  render();
}

function setFontFamilySelected(fontFamily) {
  if (!currentTimetableDoc || !selectedTimetableCells.length) return;
  const allowed = ["DM Sans", "Sora", "Arial", "Inter", "Roboto", "Times New Roman", "Georgia", "Courier New"];
  if (!allowed.includes(fontFamily)) return;
  for (const sel of selectedTimetableCells) {
    const c = getTimetableCell(currentTimetableDoc, sel.dayIndex, sel.slotIndex);
    if (c) c.fontFamily = fontFamily;
  }
  render();
}

function setFontSizeSelected(fontSize) {
  if (!currentTimetableDoc || !selectedTimetableCells.length) return;
  const allowed = ["11px", "12px", "13px", "14px", "16px", "18px"];
  if (!allowed.includes(fontSize)) return;
  for (const sel of selectedTimetableCells) {
    const c = getTimetableCell(currentTimetableDoc, sel.dayIndex, sel.slotIndex);
    if (c) c.fontSize = fontSize;
  }
  render();
}

function setTextAlignSelected(align) {
  if (!currentTimetableDoc || !selectedTimetableCells.length) return;
  const allowed = ["left", "center", "right"];
  if (!allowed.includes(align)) return;
  for (const sel of selectedTimetableCells) {
    const c = getTimetableCell(currentTimetableDoc, sel.dayIndex, sel.slotIndex);
    if (c) c.textAlign = align;
  }
  render();
}

function addTimetableDay() {
  if (!currentTimetableDoc) return;
  if (currentTimetableDoc.days.length >= 7) {
    alert("Maximum 7 day columns allowed.");
    return;
  }
  const dayName = prompt("Enter Day Name (e.g., Sunday):", "Sunday");
  if (!dayName || !dayName.trim()) return;
  const cleanDay = dayName.trim();
  const newIdx = currentTimetableDoc.days.length;
  currentTimetableDoc.days.push({ dayIndex: newIdx, label: cleanDay });
  for (const slot of currentTimetableDoc.timeSlots) {
    getTimetableCell(currentTimetableDoc, newIdx, slot.slotIndex);
  }
  render();
}

function deleteTimetableDay(dayIdx) {
  if (!currentTimetableDoc) return;
  if (currentTimetableDoc.days.length <= 1) {
    alert("At least 1 day column must be present.");
    return;
  }
  const dayObj = currentTimetableDoc.days.find(d => d.dayIndex === dayIdx);
  const hasSubjects = currentTimetableDoc.cells.some(c => c.dayIndex === dayIdx && c.subject && c.subject.trim());
  if (hasSubjects) {
    const confirmed = confirm(`Day "${dayObj ? dayObj.label : 'Day ' + (dayIdx + 1)}" contains scheduled subjects. Are you sure you want to delete this entire day column?`);
    if (!confirmed) return;
  }

  currentTimetableDoc.days = currentTimetableDoc.days.filter(d => d.dayIndex !== dayIdx);
  currentTimetableDoc.cells = currentTimetableDoc.cells.filter(c => c.dayIndex !== dayIdx);

  currentTimetableDoc.days.forEach((d, i) => { d.dayIndex = i; });
  currentTimetableDoc.cells.forEach(c => {
    if (c.dayIndex > dayIdx) {
      c.dayIndex--;
    }
    if (c.mergedInto) {
      if (c.mergedInto.dayIndex === dayIdx) {
        c.mergedInto = null;
        c.rowSpan = 1;
        c.colSpan = 1;
      } else if (c.mergedInto.dayIndex > dayIdx) {
        c.mergedInto.dayIndex--;
      }
    }
    if (c.colSpan > 1) {
      c.colSpan = Math.max(1, Math.min(c.colSpan, currentTimetableDoc.days.length - c.dayIndex));
    }
  });

  selectedTimetableCells = [];
  render();
}

function addTimetableSlot() {
  if (!currentTimetableDoc) return;
  commitTimetableDomInputs();
  if (currentTimetableDoc.timeSlots.length >= 25) {
    alert("Maximum 25 time slot rows allowed.");
    return;
  }
  const slotName = prompt("Enter Time Slot (e.g., 5:00 - 6:00):", "5:00 - 6:00");
  if (!slotName || !slotName.trim()) return;
  const cleanSlot = slotName.trim();
  const newIdx = currentTimetableDoc.timeSlots.length;
  currentTimetableDoc.timeSlots.push({ slotIndex: newIdx, label: cleanSlot });
  for (const d of currentTimetableDoc.days) {
    getTimetableCell(currentTimetableDoc, d.dayIndex, newIdx);
  }
  render();
}

function deleteTimetableSlot(slotIdx) {
  if (!currentTimetableDoc) return;
  commitTimetableDomInputs();
  if (currentTimetableDoc.timeSlots.length <= 1) {
    alert("At least 1 time slot row must be present.");
    return;
  }
  const slotObj = currentTimetableDoc.timeSlots.find(s => s.slotIndex === slotIdx);
  const hasSubjects = currentTimetableDoc.cells.some(c => c.slotIndex === slotIdx && c.subject && c.subject.trim());
  if (hasSubjects) {
    const confirmed = confirm(`Time slot "${slotObj ? slotObj.label : 'Slot ' + (slotIdx + 1)}" contains scheduled subjects. Are you sure you want to delete this entire time slot row?`);
    if (!confirmed) return;
  }

  currentTimetableDoc.timeSlots = currentTimetableDoc.timeSlots.filter(s => s.slotIndex !== slotIdx);
  currentTimetableDoc.cells = currentTimetableDoc.cells.filter(c => c.slotIndex !== slotIdx);

  currentTimetableDoc.timeSlots.forEach((s, i) => { s.slotIndex = i; });
  currentTimetableDoc.cells.forEach(c => {
    if (c.slotIndex > slotIdx) {
      c.slotIndex--;
    }
    if (c.mergedInto) {
      if (c.mergedInto.slotIndex === slotIdx) {
        c.mergedInto = null;
        c.rowSpan = 1;
        c.colSpan = 1;
      } else if (c.mergedInto.slotIndex > slotIdx) {
        c.mergedInto.slotIndex--;
      }
    }
    if (c.rowSpan > 1) {
      c.rowSpan = Math.max(1, Math.min(c.rowSpan, currentTimetableDoc.timeSlots.length - c.slotIndex));
    }
  });

  selectedTimetableCells = [];
  render();
}

async function saveTimetableDoc(e) {
  if (e && typeof e.preventDefault === "function") e.preventDefault();
  if (!currentTimetableDoc || isTimetableSaving) return;

  isTimetableSaving = true;
  const msgElem = $("timetableSaveMsg");
  const saveBtn = $("btnSaveTimetable");

  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.innerHTML = `<span>${renderIcon("hourglass", 18)} Saving...</span>`;
  }
  if (msgElem) {
    msgElem.className = "message";
    msgElem.textContent = "Saving timetable...";
  }

  try {
    // 1. Commit active inputs from the DOM into memory before creating payload
    commitTimetableDomInputs();

    let activeYear = typeof getActiveOperationalAcademicYear === "function" ? getActiveOperationalAcademicYear() : "";
    if (!activeYear && typeof fetchAcademicYearsData === "function") {
      try {
        await fetchAcademicYearsData();
        activeYear = typeof getActiveOperationalAcademicYear === "function" ? getActiveOperationalAcademicYear() : "";
      } catch (_) {}
    }

    if (!activeYear) {
      const errMsg = "No active academic year is configured. Please activate an academic year before saving.";
      if (msgElem) {
        msgElem.className = "message error";
        msgElem.textContent = errMsg;
      }
      showToast(errMsg, "error");
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.innerHTML = `<span>${renderIcon("save", 18)} Save</span>`;
      }
      return;
    }

    const cleanDays = (currentTimetableDoc.days || TIMETABLE_DEFAULT_DAYS).map((d, idx) => {
      if (typeof d === "object" && d !== null) {
        return String(d.label || d.name || "Day").trim();
      }
      return String(d || "").trim();
    }).filter(Boolean);

    const cleanTimeSlots = (currentTimetableDoc.timeSlots || TIMETABLE_DEFAULT_SLOTS).map((s, idx) => {
      if (typeof s === "object" && s !== null) {
        return String(s.label || s.time || "Time").trim();
      }
      return String(s || "").trim();
    }).filter(Boolean);

    const targetSemester = currentTimetableDoc.semester || activeTimetableSemester || "1st Semester";
    const targetDivision = currentTimetableDoc.division || activeTimetableDivision || "Div A";

    const payload = {
      semester: targetSemester,
      division: targetDivision,
      academicYear: activeYear,
      days: cleanDays,
      timeSlots: cleanTimeSlots,
      cells: (currentTimetableDoc.cells || []).filter(c => {
        const d = Number(c.dayIndex);
        const s = Number(c.slotIndex);
        return !isNaN(d) && !isNaN(s) && d >= 0 && d < cleanDays.length && s >= 0 && s < cleanTimeSlots.length;
      }).map(c => ({
        dayIndex: Number(c.dayIndex),
        slotIndex: Number(c.slotIndex),
        subject: String(c.subject || "").trim(),
        bold: Boolean(c.bold),
        fontFamily: c.fontFamily || "DM Sans",
        fontSize: c.fontSize || "13px",
        textAlign: "center",
        rowSpan: Math.max(1, Math.min(20, Number(c.rowSpan) || 1)),
        colSpan: Math.max(1, Math.min(20, Number(c.colSpan) || 1)),
        mergedInto: (c.mergedInto && typeof c.mergedInto === "object" && !isNaN(Number(c.mergedInto.dayIndex)) && !isNaN(Number(c.mergedInto.slotIndex)))
          ? { dayIndex: Number(c.mergedInto.dayIndex), slotIndex: Number(c.mergedInto.slotIndex) }
          : null
      }))
    };

    const res = await apiRequest("/api/timetable", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (res && res.success) {
      if (msgElem) {
        msgElem.className = "message success";
        msgElem.textContent = "Timetable saved successfully!";
      }
      isTimetableEditMode = false;
      timetableLoadError = "";
      const savedYear = (res.timetable && res.timetable.academicYear) || activeYear;
      if (res.timetable) {
        currentTimetableDoc = normalizeTimetableDoc(res.timetable, targetSemester, targetDivision);
        loadedTimetableCacheKey = `${savedYear}__${targetSemester}__${targetDivision}`;
      }
      if (currentUser && currentUser.role === "faculty") {
        invalidateFacultyDashboardScheduleCache();
        syncFacultyDashboardTimetableFromServer(true);
      }
      showToast("Timetable saved successfully!", "success");
      setTimeout(() => {
        render();
      }, 300);
    } else {
      const errMsg = typeof formatScopedApiError === "function"
        ? formatScopedApiError(res, "Failed to save timetable.")
        : ((res && res.message) || "Failed to save timetable.");
      if (msgElem) {
        msgElem.className = "message error";
        msgElem.textContent = errMsg;
      }
      showToast(errMsg, "error");
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.innerHTML = `<span>${renderIcon("save", 18)} Save</span>`;
      }
    }
  } catch (err) {
    console.error("Save timetable error:", err);
    const errMsg = err.message || "Failed to save timetable.";
    if (msgElem) {
      msgElem.className = "message error";
      msgElem.textContent = errMsg;
    }
    showToast(errMsg, "error");
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.innerHTML = `<span>${renderIcon("save", 18)} Save</span>`;
    }
  } finally {
    isTimetableSaving = false;
  }
}

function initTimetablePage() {
  const isStudent = currentUser && currentUser.role === "student";
  const isFaculty = currentUser && currentUser.role === "faculty";
  const isAdmin = currentUser && currentUser.role === "admin";

  const stuPlacement = isStudent ? getEffectiveStudentDisplayPlacement(currentUser) : null;
  const targetSemester = isStudent ? (stuPlacement.semester || "1st Semester") : (activeTimetableSemester || "1st Semester");
  const targetDivision = isStudent
    ? (stuPlacement.division || "Div A")
    : (activeTimetableDivision || (isFaculty ? resolveClientTimetableDefaultDivision(targetSemester) : "Div A"));
  const activeYear = typeof getActiveOperationalAcademicYear === "function" ? getActiveOperationalAcademicYear() : "";

  // Initial doc fetch if cache key mismatch
  const currentKey = `${activeYear || "none"}__${targetSemester}__${targetDivision}`;
  if (!currentTimetableDoc || loadedTimetableCacheKey !== currentKey) {
    loadTimetableDoc(targetSemester, targetDivision);
  }

  // View switch buttons
  const btnGridView = $("btnSwitchGridView");
  if (btnGridView) {
    btnGridView.addEventListener("click", () => {
      timetableActiveViewMode = "grid";
      render();
    });
  }

  const btnFacultyView = $("btnSwitchFacultyView");
  if (btnFacultyView) {
    btnFacultyView.addEventListener("click", () => {
      timetableActiveViewMode = "faculty-subject";
      loadFacultySubjectView();
    });
  }

  // Division & Semester filter changes
  const divSelect = $("timetableDivisionSelect");
  if (divSelect) {
    divSelect.addEventListener("change", () => {
      activeTimetableDivision = divSelect.value;
      isTimetableEditMode = false;
      selectedTimetableCells = [];
      loadTimetableDoc(activeTimetableSemester || targetSemester, activeTimetableDivision);
    });
  }

  const semSelect = $("timetableSemesterSelect");
  if (semSelect) {
    semSelect.addEventListener("change", () => {
      activeTimetableSemester = semSelect.value;
      const semYr = getCourseYearForSemester(activeTimetableSemester);
      const available = getAvailableDivisions(semYr);
      if (!available.includes(activeTimetableDivision)) {
        activeTimetableDivision = available[0] || "Div A";
      }
      const divSelect = $("timetableDivisionSelect");
      if (divSelect) {
        divSelect.innerHTML = renderDivisionSelectOptions(activeTimetableDivision, false, "All Divisions", semYr);
        divSelect.value = activeTimetableDivision;
      }
      isTimetableEditMode = false;
      selectedTimetableCells = [];
      loadTimetableDoc(activeTimetableSemester, activeTimetableDivision);
    });
  }

  const downloadBtn = $("btnDownloadTimetable");
  if (downloadBtn) {
    downloadBtn.addEventListener("click", () => {
      printColorTimetablePDF(targetDivision);
    });
  }

  // Day filter tabs
  const dayTabButtons = document.querySelectorAll(".btn-day-tab");
  dayTabButtons.forEach(btn => {
    btn.addEventListener("click", () => {
      activeTimetableDayFilter = btn.getAttribute("data-day") || "all";
      render();
    });
  });

  // Edit / Cancel / Save controls
  const editModeBtn = $("btnEditTimetableMode");
  if (editModeBtn) {
    editModeBtn.onclick = (e) => {
      if (e) e.preventDefault();
      isTimetableEditMode = true;
      selectedTimetableCells = [];
      render();
    };
  }

  const cancelEditBtn = $("btnCancelTimetableEdit");
  if (cancelEditBtn) {
    cancelEditBtn.onclick = (e) => {
      if (e) e.preventDefault();
      isTimetableEditMode = false;
      selectedTimetableCells = [];
      loadTimetableDoc(targetSemester, targetDivision, true);
    };
  }

  const saveBtn = $("btnSaveTimetable");
  if (saveBtn) {
    saveBtn.onclick = (e) => {
      if (e) e.preventDefault();
      saveTimetableDoc(e);
    };
  }

  // Toolbar action listeners
  const tbMerge = $("tbBtnMerge");
  if (tbMerge) tbMerge.addEventListener("click", mergeSelectedCells);


  const tbBold = $("tbBtnBold");
  if (tbBold) tbBold.addEventListener("click", toggleBoldSelected);

  const tbFontFamily = $("tbSelectFontFamily");
  if (tbFontFamily) {
    tbFontFamily.addEventListener("change", () => {
      setFontFamilySelected(tbFontFamily.value);
    });
  }

  const tbFontSize = $("tbSelectFontSize");
  if (tbFontSize) {
    tbFontSize.addEventListener("change", () => {
      setFontSizeSelected(tbFontSize.value);
    });
  }

  const btnAddRow = $("btnAddTimeRow");
  if (btnAddRow) btnAddRow.addEventListener("click", addTimetableSlot);

  // Time slot row actions (delete & edit)
  document.querySelectorAll(".btn-delete-row").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const sIdx = Number(btn.dataset.slotIdx);
      deleteTimetableSlot(sIdx);
    });
  });

  document.querySelectorAll(".timetable-time-inline-edit").forEach(input => {
    input.addEventListener("input", () => {
      const sIdx = Number(input.dataset.slotIdx);
      if (currentTimetableDoc && currentTimetableDoc.timeSlots[sIdx]) {
        currentTimetableDoc.timeSlots[sIdx].label = input.value;
      }
    });
  });

  // Cell inputs and clicks
  document.querySelectorAll(".timetable-matrix-table td.grid-cell").forEach(td => {
    td.addEventListener("click", (e) => {
      // If clicking inside input, do not stop cell selection
      const dIdx = Number(td.dataset.dayIdx);
      const sIdx = Number(td.dataset.slotIdx);
      handleTimetableCellSelect(dIdx, sIdx, e.shiftKey, e.ctrlKey || e.metaKey);
    });
  });

  document.querySelectorAll(".timetable-matrix-table .direct-cell-input").forEach(input => {
    input.addEventListener("input", () => {
      const dIdx = Number(input.dataset.dayIdx);
      const sIdx = Number(input.dataset.slotIdx);
      if (currentTimetableDoc) {
        const cell = getTimetableCell(currentTimetableDoc, dIdx, sIdx);
        if (cell) {
          cell.subject = input.value;
        }
      }
    });
  });

  updateTimetableSelectionUI();
}

function subjectCards(type) {
  const record = currentUser && currentUser.role === "student" ? getStudentRecord(currentUser.username) : { attendance: {}, marks: {} };
  const subjectsSource = (ACADEMIC && ACADEMIC.subjects && ACADEMIC.subjects.length) ? ACADEMIC.subjects : SUBJECTS;
  const subjectsToDisplay = currentUser && currentUser.role === "student" ? getSubjectsForStudent(currentUser) : subjectsSource;
  return subjectsToDisplay.map(s => {
    const value = type === "attendance" ? (record.attendance[s.id] ?? 0) + "%" : (record.marks[s.id] !== undefined ? record.marks[s.id] + "/100" : "--");
    return `<div class="subject-card">
      ${s.icon ? `<div class="subject-icon">${escapeHtml(s.icon)}</div>` : ''}<div><b>${escapeHtml(s.short)}</b><small>${escapeHtml(s.name)}</small></div>
      <strong>${escapeHtml(value)}</strong>
    </div>`;
  }).join("");
}

const pages = {
  dashboard() {
    if (currentUser.role === "admin") return adminDashboard();
    if (currentUser.role === "faculty") return facultyDashboard();
    const visibleSubjects = getSubjectsForStudent(currentUser);
    const activeCatalogSubjectCount = ((ACADEMIC && Array.isArray(ACADEMIC.subjects) && ACADEMIC.subjects.length) ? ACADEMIC.subjects : SUBJECTS).length;
    const stuPlacement = getEffectiveStudentDisplayPlacement(currentUser);
    const record = getStudentRecord(currentUser.username);
    const attSummaries = visibleSubjects.map(s => getSubjectClassesSummary(currentUser.username, s.id)).filter(st => st.hasData);
    const attCommenced = attSummaries.length > 0;
    const attendancePct = attCommenced
      ? Math.round(attSummaries.reduce((sum, st) => sum + st.overallPct, 0) / attSummaries.length)
      : null;

    let attValueDisplay = "--";
    let attStatusLabel = "Not Commenced";
    let attToneClass = "is-neutral";
    let attMetaText = "Classes have not begun";
    if (attCommenced && attendancePct !== null) {
      attValueDisplay = `${attendancePct}%`;
      if (attendancePct >= 75) {
        attStatusLabel = "Eligible";
        attToneClass = "is-good";
        attMetaText = "Meets 75% mandatory threshold";
      } else if (attendancePct >= 65) {
        attStatusLabel = "Shortage";
        attToneClass = "is-warn";
        attMetaText = "65–74% attendance band";
      } else {
        attStatusLabel = "Critical";
        attToneClass = "is-critical";
        attMetaText = "Below 65% attendance threshold";
      }
    }

    const studentAssignmentsList = getStudentAssignments(currentUser.username);
    const totalAssignmentsCount = studentAssignmentsList.length;
    const pendingAssignmentsCount = studentAssignmentsList.filter(a => String((a && a.status) || "Pending").trim().toLowerCase() !== "submitted").length;
    const submittedAssignmentsCount = Math.max(0, totalAssignmentsCount - pendingAssignmentsCount);
    const assignToneClass = pendingAssignmentsCount > 0 ? "is-warn" : (totalAssignmentsCount > 0 ? "is-good" : "is-neutral");
    const assignStatusLabel = pendingAssignmentsCount > 0 ? "Pending Action" : (totalAssignmentsCount > 0 ? "All Submitted" : "None Assigned");
    const assignMetaText = totalAssignmentsCount > 0
      ? `${submittedAssignmentsCount} of ${totalAssignmentsCount} submitted`
      : "No assignments posted yet";

    const subjectMarkSummaries = visibleSubjects.map(s => computeCieMarkSummary(record.marks[s.id], s.id));
    const postedMarksList = subjectMarkSummaries.filter(m => m && m.hasMarks);
    const postedMarksCount = postedMarksList.length;
    const totalSubjectsCount = visibleSubjects.length;
    const pctMarksEntries = postedMarksList.filter(m => typeof m.pct === "number");
    const avgMarksPct = pctMarksEntries.length
      ? Math.round(pctMarksEntries.reduce((sum, m) => sum + m.pct, 0) / pctMarksEntries.length)
      : null;
    const marksValueDisplay = postedMarksCount > 0
      ? (avgMarksPct !== null ? `${avgMarksPct}%` : `${postedMarksCount}/${totalSubjectsCount}`)
      : "--";
    const marksToneClass = postedMarksCount > 0 ? "is-info" : "is-neutral";
    const marksStatusLabel = postedMarksCount > 0 ? "Marks Posted" : "Awaiting Marks";
    const marksMetaText = postedMarksCount > 0
      ? `${postedMarksCount} of ${totalSubjectsCount} subjects posted`
      : "Not Posted";

    const hasStudentAttData = attCommenced;
    const hasStudentMarksData = postedMarksCount > 0;
    const isGraduatedArchive = (String(currentUser.status || "active").trim().toLowerCase() || "active") === "graduated";
    const statusBadgeLabel = isGraduatedArchive ? "Alumni Archive (Read-Only)" : "Active Enrollment";
    const statusBadgeTitle = isGraduatedArchive ? "Academic Status: Graduated — Alumni Archive (Read-Only)" : "Academic Status: Active Enrollment";

    return `${getStudentPlacementPendingBannerMarkup(currentUser)}
    <section class="stu-hero-card">
      <div class="stu-hero-main">
        <p class="stu-hero-tagline">The Digital Academic Campus of Bharatesh BCA</p>
        <div class="stu-hero-title-row">
          <div>
            <span class="stu-hero-eyebrow">Academic Overview • Student Portal</span>
            <h1>${escapeHtml(currentUser.name)}</h1>
          </div>
          <div class="student-status-badge stu-status-pill ${isGraduatedArchive ? "is-archive" : ""}" title="${escapeAttr(statusBadgeTitle)}">
            <span class="status-indicator-dot" aria-hidden="true"></span>
            <span class="status-indicator-text">${escapeHtml(statusBadgeLabel)}</span>
          </div>
        </div>
        <div class="stu-hero-placement-row">
          <span class="stu-meta-pill">${renderIcon("graduation-cap", 15)} ${escapeHtml(currentUser.course || "Bachelor of Computer Applications (BCA)")}</span>
          <span class="stu-meta-pill">${renderIcon("layers", 15)} ${escapeHtml(stuPlacement.semester || "1st Semester")}</span>
          ${stuPlacement.division ? `<span class="stu-meta-pill">${renderIcon("users", 15)} ${escapeHtml(stuPlacement.division)}</span>` : ""}
          <span class="stu-meta-pill">${renderIcon("calendar", 15)} AY ${escapeHtml(window.activeInstitutionalAcademicYear || "Not configured")}</span>
        </div>
      </div>
    </section>

    <div class="stu-kpi-grid">
      <button type="button" class="stu-kpi-card" data-navigate="attendance">
        <div class="stu-kpi-head">
          <span class="stu-kpi-icon is-emerald" aria-hidden="true">${renderIcon("bar-chart-3", 19)}</span>
          <span class="stu-kpi-status ${escapeAttr(attToneClass)}">${escapeHtml(attStatusLabel)}</span>
        </div>
        <div class="stu-kpi-value">${escapeHtml(attValueDisplay)}</div>
        <div class="stu-kpi-label">Attendance</div>
        <div class="stu-kpi-meta">${escapeHtml(attMetaText)}</div>
      </button>

      <button type="button" class="stu-kpi-card" data-navigate="assignments">
        <div class="stu-kpi-head">
          <span class="stu-kpi-icon is-amber" aria-hidden="true">${renderIcon("file-edit", 19)}</span>
          <span class="stu-kpi-status ${escapeAttr(assignToneClass)}">${escapeHtml(assignStatusLabel)}</span>
        </div>
        <div class="stu-kpi-value">${pendingAssignmentsCount}</div>
        <div class="stu-kpi-label">Pending Assignments</div>
        <div class="stu-kpi-meta">${escapeHtml(assignMetaText)}</div>
      </button>

      <button type="button" class="stu-kpi-card" data-navigate="marks">
        <div class="stu-kpi-head">
          <span class="stu-kpi-icon is-blue" aria-hidden="true">${renderIcon("trending-up", 19)}</span>
          <span class="stu-kpi-status ${escapeAttr(marksToneClass)}">${escapeHtml(marksStatusLabel)}</span>
        </div>
        <div class="stu-kpi-value">${escapeHtml(marksValueDisplay)}</div>
        <div class="stu-kpi-label">Internal Marks</div>
        <div class="stu-kpi-meta">${escapeHtml(marksMetaText)}</div>
      </button>
    </div>

    <section class="panel cs-analytics-section stu-overview-panel">
      <div class="panel-head">
        <div>
          <h3>Academic Overview</h3>
          <span class="panel-subtitle">Visual summary from your verified attendance and internal marks records</span>
        </div>
        <span class="badge">Live Data</span>
      </div>
      <div class="dashboard-analytics-grid">
        <div class="analytics-chart-card">
          <div class="analytics-chart-head">
            <div>
              <h4>Attendance Overview</h4>
              <p>Subject-wise percentage vs 75% mandatory threshold</p>
            </div>
          </div>
          ${hasStudentAttData ? `
            <div class="analytics-canvas-wrap">
              <canvas id="studentDashboardAttChart" aria-label="Student subject-wise attendance percentage bar chart" role="img"></canvas>
            </div>
          ` : `
            <div class="analytics-empty-state">
              <div class="analytics-empty-icon" aria-hidden="true">${renderIcon("bar-chart-3", 22)}</div>
              <strong>Classes Not Commenced</strong>
              <span>Once faculty record daily lectures, your subject-wise attendance overview will appear here automatically.</span>
            </div>
          `}
        </div>
        <div class="analytics-chart-card">
          <div class="analytics-chart-head">
            <div>
              <h4>Internal Marks Overview</h4>
              <p>Internal assessment marks posted by faculty</p>
            </div>
          </div>
          ${hasStudentMarksData ? `
            <div class="analytics-canvas-wrap">
              <canvas id="studentDashboardMarksChart" aria-label="Student subject-wise internal marks performance bar chart" role="img"></canvas>
            </div>
          ` : `
            <div class="analytics-empty-state">
              <div class="analytics-empty-icon" aria-hidden="true">${renderIcon("trending-up", 22)}</div>
              <strong>Awaiting Marks</strong>
              <span>Internal assessment charts populate automatically once your faculty post verified internal marks.</span>
            </div>
          `}
        </div>
      </div>
    </section>

    <section class="panel academic-services-panel stu-services-panel">
      <div class="panel-head">
        <div>
          <h3>Academic Services</h3>
          <span class="panel-subtitle">Quick access across your courses, assessments, and schedule</span>
        </div>
      </div>
      <div class="academic-services-grid stu-services-grid">
        <div class="service-card service-card-emerald" data-navigate="attendance" role="button" tabindex="0" aria-label="Attendance: Monitor lecture logs and 75% threshold">
          <div class="service-card-body">
            <h4 class="service-card-title">Attendance</h4>
            <p class="service-card-desc">Lecture logs, subject percentages, and consecutive class margin tracking.</p>
            <div class="service-card-action">
              <span>View Attendance</span>
              <span class="service-action-arrow" aria-hidden="true">→</span>
            </div>
          </div>
          <div class="academic-illust-pod" aria-hidden="true">
            ${renderAcademicIllustration("attendance", 52)}
          </div>
        </div>

        <div class="service-card service-card-violet" data-navigate="marks" role="button" tabindex="0" aria-label="Marks: View 1st Internal, 2nd Internal, and Assignment marks">
          <div class="service-card-body">
            <h4 class="service-card-title">Marks</h4>
            <p class="service-card-desc">Review 1st Internal, 2nd Internal, and Assignment marks ledger.</p>
            <div class="service-card-action">
              <span>View Marks Ledger</span>
              <span class="service-action-arrow" aria-hidden="true">→</span>
            </div>
          </div>
          <div class="academic-illust-pod" aria-hidden="true">
            ${renderAcademicIllustration("assignments", 52)}
          </div>
        </div>

        <div class="service-card service-card-indigo" data-navigate="assignments" role="button" tabindex="0" aria-label="Assignments: Check pending tasks and download instructions">
          <div class="service-card-body">
            <h4 class="service-card-title">Assignments</h4>
            <p class="service-card-desc">Track deadlines, submission statuses, and attached course tasks.</p>
            <div class="service-card-action">
              <span>Open Assignments</span>
              <span class="service-action-arrow" aria-hidden="true">→</span>
            </div>
          </div>
          <div class="academic-illust-pod" aria-hidden="true">
            ${renderAcademicIllustration("assignments", 52)}
          </div>
        </div>

        <div class="service-card service-card-teal" data-navigate="notes" role="button" tabindex="0" aria-label="Study Notes: Verified syllabus materials and PDFs">
          <div class="service-card-body">
            <h4 class="service-card-title">Study Notes</h4>
            <p class="service-card-desc">Subject study materials, lab manuals, and faculty notes repository.</p>
            <div class="service-card-action">
              <span>Access Study Notes</span>
              <span class="service-action-arrow" aria-hidden="true">→</span>
            </div>
          </div>
          <div class="academic-illust-pod" aria-hidden="true">
            ${renderAcademicIllustration("notes", 52)}
          </div>
        </div>

        <div class="service-card service-card-rose" data-navigate="timetable" role="button" tabindex="0" aria-label="Timetable: Weekly class schedule and daily lecture slots">
          <div class="service-card-body">
            <h4 class="service-card-title">Timetable</h4>
            <p class="service-card-desc">Weekly lecture timetable, practical lab slots, and classroom timings.</p>
            <div class="service-card-action">
              <span>Open Timetable</span>
              <span class="service-action-arrow" aria-hidden="true">→</span>
            </div>
          </div>
          <div class="academic-illust-pod" aria-hidden="true">
            ${renderAcademicIllustration("calendar", 52)}
          </div>
        </div>

        <div class="service-card service-card-blue" data-navigate="syllabus" role="button" tabindex="0" aria-label="Course Syllabus: ${activeCatalogSubjectCount} active BCA subjects catalog and units">
          <div class="service-card-body">
            <h4 class="service-card-title">Course Syllabus</h4>
            <p class="service-card-desc">Explore ${activeCatalogSubjectCount} active BCA subjects, institutional syllabus PDFs, and units.</p>
            <div class="service-card-action">
              <span>Explore Syllabus</span>
              <span class="service-action-arrow" aria-hidden="true">→</span>
            </div>
          </div>
          <div class="academic-illust-pod" aria-hidden="true">
            ${renderAcademicIllustration("resources", 52)}
          </div>
        </div>
      </div>
    </section>

    <section class="panel stu-subjects-panel">
      <div class="panel-head">
        <div>
          <h3>Subject Overview</h3>
          <span class="panel-subtitle">Internal marks &amp; attendance standing across ${totalSubjectsCount} semester subjects</span>
        </div>
      </div>
      <div class="subject-grid stu-subject-grid">${visibleSubjects.map(s => {
      const cie = computeCieMarkSummary(record.marks[s.id], s.id);
      const att = getSubjectClassesSummary(currentUser.username, s.id);
      const markValue = cie.hasMarks ? cie.display : "Awaiting Marks";
      const attSubDisplay = att.hasData ? `${att.overallPct}%` : "Not Commenced";
      const attTone = !att.hasData ? "is-neutral" : (att.overallPct >= 75 ? "is-good" : (att.overallPct >= 65 ? "is-warn" : "is-critical"));
      return `<div class="subject-card stu-subject-card">
        <div class="subject-card-lead">
          <span class="subject-code-badge">${escapeHtml(s.short)}</span>
          <div class="subject-meta">
            <b>${escapeHtml(s.short)}</b>
            <small>${escapeHtml(s.name)}</small>
          </div>
        </div>
        <div class="stu-subject-metrics">
          <div class="subject-card-tail">
            <span class="subject-eval-label">Attendance</span>
            <strong class="stu-subject-pill ${escapeAttr(attTone)}">${escapeHtml(attSubDisplay)}</strong>
          </div>
          <div class="subject-card-tail">
            <span class="subject-eval-label">Internal Marks</span>
            <strong class="subject-score-pill">${escapeHtml(markValue)}</strong>
          </div>
        </div>
      </div>`;
    }).join("")}</div>
    </section>`;
  },
  profile() {
    if (currentUser.role === "student") {
      const stuPlacement = getEffectiveStudentDisplayPlacement(currentUser);
      const course = currentUser.course || "Not Selected";
      const year = stuPlacement.courseYear || "Not Selected";
      const sem = stuPlacement.semester || "Not Selected";
      const div = stuPlacement.division || "Not Selected";
      const email = currentUser.email || "Not provided";
      const isConfigured = Boolean(stuPlacement.courseYear && stuPlacement.semester && stuPlacement.division && currentUser.languageChoice);

      const subtitleParts = [course, year, sem, div].filter(p => p !== "Not Selected");
      const subtitleText = subtitleParts.length ? subtitleParts.join(" • ") : "Profile setup pending";
      const profileStatus = getProfileStatusMessage();
      const statusMarkup = profileStatus ? `<p id="profileStatusMessage" class="message ${escapeAttr(profileStatus.type)}">${escapeHtml(profileStatus.message)}</p>` : "";

      const isGraduatedArchive = (String(currentUser.status || "active").trim().toLowerCase() || "active") === "graduated";
      const archiveBanner = isGraduatedArchive ? `
        <div class="profile-notice-banner" style="background:#fefce8; border:1px solid #fde047; color:#854d0e; padding:14px 18px; border-radius:16px; margin-bottom:20px; font-size:14px;">
          <strong>${renderIcon("archive", 18)} Graduated — Alumni Archive (Read-Only):</strong> Your historical attendance, marks, assignments, and syllabi remain accessible in read-only mode. Profile modifications are disabled.
        </div>` : "";

      const setupBanner = (!isConfigured && !isGraduatedArchive) ? `
        <div class="profile-notice-banner" style="background:#eff6ff; border:1px solid #bfdbfe; color:#1e40af; padding:14px 18px; border-radius:16px; margin-bottom:20px; font-size:14px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
          <div><strong>${renderIcon("alert-triangle", 18)} Profile Setup Required:</strong> You haven't selected your academic details yet. Click <b>Edit Profile</b> to choose your Course Year, Semester, Division, and Language.</div>
          <button data-action="open-edit-profile" class="primary-btn" style="padding:6px 14px; font-size:13px;" type="button">Edit Profile Now</button>
        </div>` : "";

      const allEnrolled = getSubjectsForStudent(currentUser);
      const theorySubjects = allEnrolled.filter(s => !s.name.toLowerCase().includes("lab") && !s.id.toLowerCase().includes("lab"));
      const labSubjects = allEnrolled.filter(s => s.name.toLowerCase().includes("lab") || s.id.toLowerCase().includes("lab"));

      const renderStudentSubjectTag = (s, isLab) => {
        const icon = isLab ? "flask-conical" : "book-open";
        const creditsBadge = s.credits ? ` <span class="stu-subchip-credits">${escapeHtml(s.credits)} cr</span>` : "";
        return `<span class="stu-curriculum-chip ${isLab ? 'is-lab' : 'is-theory'}"><span class="stu-chip-ico" aria-hidden="true">${renderIcon(icon, 15)}</span><span>${escapeHtml(s.name)}</span>${creditsBadge}</span>`;
      };

      const theorySubjectsMarkup = theorySubjects.length
        ? `<div class="stu-curriculum-chips">${theorySubjects.map(s => renderStudentSubjectTag(s, false)).join("")}</div>`
        : `<p class="stu-muted-note">${isConfigured ? "No theory subjects listed for this semester." : "Complete academic setup to view enrolled subjects."}</p>`;

      const labSubjectsMarkup = labSubjects.length
        ? `<div class="stu-curriculum-chips">${labSubjects.map(s => renderStudentSubjectTag(s, true)).join("")}</div>`
        : `<p class="stu-muted-note">${isConfigured ? "No practical lab subjects for this semester." : "Complete academic setup to view enrolled labs."}</p>`;

      const pState = String(currentUser.placementState || "aligned");
      const placementVerifiedBadge = pState === "student_modified_pending_review"
        ? "Pending Admin Review"
        : (pState === "legacy_verification_required" ? "Verification Pending" : "Institution Verified");

      return `<section class="panel profile stu-profile-panel">
        ${archiveBanner}
        ${getStudentPlacementPendingBannerMarkup(currentUser)}
        ${setupBanner}
        <div class="stu-prof-banner">
          <div class="stu-prof-identity">
            <div class="profile-avatar-container stu-prof-avatar">
              <img src="${escapeHtml(getProfilePicUrl(currentUser))}" alt="${escapeHtml(currentUser.name)}" class="profile-picture-img">
            </div>
            <div class="stu-prof-title-block">
              <div class="stu-prof-name-row">
                <h2>${escapeHtml(currentUser.name)}</h2>
                <span class="stu-role-pill">${renderIcon("graduation-cap", 15)} Student</span>
              </div>
              <p class="stu-prof-sub">${escapeHtml(subtitleText)}</p>
              <div class="stu-prof-badges">
                <span class="stu-meta-pill">${renderIcon("shield-check", 14)} ${escapeHtml(placementVerifiedBadge)}</span>
                <span class="stu-meta-pill">${renderIcon("calendar", 14)} Cohort ${escapeHtml(currentUser.admissionYear || "Not recorded")}</span>
              </div>
            </div>
          </div>
          ${isGraduatedArchive ? `<span class="status warn" style="padding:8px 14px;">Read-Only Alumni Archive</span>` : `<div class="stu-profile-actions">
            <button id="openStudentCredentialsBtn" class="stu-btn-primary profile-edit-btn" type="button">
              ${renderIcon("pen-square", 16)}<span>Edit Account Details</span>
            </button>
            <button id="openEditProfileBtn" class="stu-btn-secondary profile-edit-btn" type="button">
              ${renderIcon("settings", 16)}<span>Academic Setup</span>
            </button>
          </div>`}
        </div>
        ${statusMarkup}

        <div class="stu-prof-sections">
          <div class="stu-prof-section-card">
            <div class="stu-prof-section-head">
              <div>
                <h3>Personal &amp; Account Details</h3>
                <p>Editable via Edit Account Details</p>
              </div>
              <span class="stu-section-tag is-editable">${renderIcon("pen-square", 13)} Editable</span>
            </div>
            <div class="stu-prof-kv-grid">
              <div class="stu-prof-kv"><small>Full Name</small><b>${escapeHtml(currentUser.name)}</b></div>
              <div class="stu-prof-kv"><small>Username</small><b>${escapeHtml(currentUser.username)}</b></div>
              <div class="stu-prof-kv"><small>Email Address</small><b>${escapeHtml(email)}</b></div>
              <div class="stu-prof-kv"><small>Account Role</small><b>Student</b></div>
            </div>
          </div>

          <div class="stu-prof-section-card is-verified-card">
            <div class="stu-prof-section-head">
              <div>
                <h3>Verified Institutional Placement</h3>
                <p>Official placement managed by Administration</p>
              </div>
              <span class="stu-section-tag is-locked">${renderIcon("lock", 13)} Read-Only</span>
            </div>
            <div class="stu-prof-kv-grid cols-3">
              <div class="stu-prof-kv"><small>Course</small><b>${escapeHtml(course)}</b></div>
              <div class="stu-prof-kv"><small>Course Year</small><b>${escapeHtml(year)}</b></div>
              <div class="stu-prof-kv"><small>Semester</small><b>${escapeHtml(sem)}</b></div>
              <div class="stu-prof-kv"><small>Division</small><b>${escapeHtml(div)}</b></div>
              <div class="stu-prof-kv"><small>Admission Cohort</small><b>${escapeHtml(currentUser.admissionYear || "Not recorded")}</b></div>
              <div class="stu-prof-kv"><small>Academic Year</small><b>${escapeHtml(window.activeInstitutionalAcademicYear || "Not configured")}</b></div>
            </div>
          </div>
        </div>

        <div class="stu-prof-curriculum">
          <div class="stu-prof-curriculum-box is-theory">
            <div class="stu-prof-box-title">${renderIcon("book-open", 16)}<span>Enrolled Theory Subjects (${escapeHtml(sem)})</span></div>
            ${theorySubjectsMarkup}
          </div>
          <div class="stu-prof-curriculum-box is-lab">
            <div class="stu-prof-box-title">${renderIcon("test-tube-2", 16)}<span>Enrolled Practical Labs (${escapeHtml(sem)})</span></div>
            ${labSubjectsMarkup}
          </div>
        </div>
      </section>

      <section class="panel hidden" id="studentCredentialsCard" style="margin-top: 24px;">
        <div class="panel-head" style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;">
          <div>
            <h3 style="display: flex; align-items: center; gap: 8px;">
              <span>${renderIcon("key-round", 18)}</span> Change Username, Password & Profile Info
            </h3>
          </div>
          <button type="button" id="closeStudentCredentialsBtn" class="secondary-btn" style="width: auto !important; margin: 0; padding: 6px 14px; font-size: 13px;">
            <span>✕ Close</span>
          </button>
        </div>

        <form id="studentProfileForm" class="admin-credentials-form" autocomplete="off">
          <div id="studentProfileFeedback" class="message" style="display: none; margin-bottom: 18px;"></div>

          <div class="credentials-photo-section" id="credentialsPhotoSection">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; flex-wrap: wrap; gap: 8px;">
              <label style="font-weight: 700; color: #1e293b; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; display: flex; align-items: center; gap: 6px; margin: 0;">
                <span>${renderIcon("camera", 18)}</span> Profile Picture
              </label>
            </div>

            <div style="display: flex; align-items: center; gap: 20px; flex-wrap: wrap;">
              <div class="credentials-avatar-interactive" id="credentialsAvatarTrigger" title="Click to upload or change profile photo">
                <img id="credentialsPreviewImg" src="${escapeHtml(getProfilePicUrl(currentUser))}" alt="Profile Picture" class="credentials-preview-img">
                <div class="avatar-hover-overlay">
                  <span>${renderIcon("camera", 18)}</span>
                  <small>Change</small>
                </div>
                <div class="avatar-badge-check" title="Active Profile Photo">✓</div>
              </div>

              <div style="display: flex; flex-direction: column; gap: 10px; flex: 1; min-width: 240px;">
                <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
                  <label for="credentialsPicInput" class="primary-btn" style="cursor: pointer; padding: 8px 16px; font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px; width: fit-content; margin: 0; border-radius: 10px;">
                    <span>${renderIcon("folder", 18)} Upload Photo</span>
                    <input type="file" id="credentialsPicInput" accept="image/*, .png, .jpg, .jpeg, .webp, .gif, .svg, .bmp, .ico, .avif, .tif, .tiff, .heic, .heif, *" style="display: none;">
                  </label>
                  <button type="button" id="credentialsAdjustCropBtn" class="secondary-btn" style="padding: 8px 14px; font-size: 12.5px; display: inline-flex; align-items: center; gap: 4px; margin: 0; border-radius: 10px;">
                    <span>${renderIcon("scissors", 18)} Adjust / Zoom</span>
                  </button>
                  <button type="button" id="credentialsRemovePicBtn" class="secondary-btn" style="padding: 8px 14px; font-size: 12.5px; color: #ef4444; border-color: #fecaca; margin: 0; border-radius: 10px;">
                    <span>${renderIcon("trash-2", 18)} Reset Avatar</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div class="admin-form-row" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 18px; margin-bottom: 16px;">
            <div>
              <label for="studentProfileName" style="display: block; font-size: 13px; font-weight: 700; color: #334155; margin-bottom: 6px;">
                Student Full Name <span style="color: #e11d48;">*</span>
              </label>
              <div class="input-wrap">
                <span class="input-icon">${renderIcon("user", 17)}</span>
                <input id="studentProfileName" type="text" value="${escapeHtml(currentUser.name)}" required placeholder="Student Full Name">
              </div>
            </div>

            <div>
              <label for="studentProfileUsername" style="display: block; font-size: 13px; font-weight: 700; color: #334155; margin-bottom: 6px;">
                Username <span style="color: #e11d48;">*</span>
              </label>
              <div class="input-wrap">
                <span class="input-icon">${renderIcon("shield", 18)}</span>
                <input id="studentProfileUsername" type="text" value="${escapeHtml(currentUser.username)}" required placeholder="Enter username (4–30 chars)">
              </div>
              <small style="display: block; margin-top: 4px; color: #64748b; font-size: 12px;">
                4–30 letters, numbers, dot, dash or underscore.
              </small>
            </div>
          </div>

          <div style="margin-bottom: 20px;">
            <label for="studentProfileEmail" style="display: block; font-size: 13px; font-weight: 700; color: #334155; margin-bottom: 6px;">
              Student Email Address
            </label>
            <div class="input-wrap">
              <span class="input-icon">${renderIcon("mail", 17)}</span>
              <input id="studentProfileEmail" type="email" value="${escapeHtml(currentUser.email || "")}" placeholder="student@campussphere.edu">
            </div>
          </div>

          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 18px; margin-bottom: 22px;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; flex-wrap: wrap; gap: 6px;">
              <h4 style="margin: 0; font-size: 14px; font-weight: 800; color: #1e293b; display: flex; align-items: center; gap: 6px;">
                <span>${renderIcon("lock", 17)}</span> Change Student Password
              </h4>
              <span style="font-size: 12px; color: #64748b;">(Optional — Leave blank to keep current password)</span>
            </div>

            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr)); gap: 16px;">
              <div>
                <label for="studentCurrentPassword" style="display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 6px;">
                  Current Password
                </label>
                <div class="password-wrap">
                  <span class="input-icon">${renderIcon("key-round", 18)}</span>
                  <input id="studentCurrentPassword" type="password" placeholder="Enter current password" autocomplete="current-password">
                  <button type="button" class="eye-btn student-eye-toggle" data-target="studentCurrentPassword" aria-label="Show password" title="Show password">
                    ${eyeOpenSVG}
                  </button>
                </div>
              </div>

              <div>
                <label for="studentNewPassword" style="display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 6px;">
                  New Password
                </label>
                <div class="password-wrap">
                  <span class="input-icon">${renderIcon("key", 18)}</span>
                  <input id="studentNewPassword" type="password" minlength="6" maxlength="128" placeholder="6–128 characters" autocomplete="new-password">
                  <button type="button" class="eye-btn student-eye-toggle" data-target="studentNewPassword" aria-label="Show password" title="Show password">
                    ${eyeOpenSVG}
                  </button>
                </div>
              </div>

              <div>
                <label for="studentConfirmPassword" style="display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 6px;">
                  Confirm New Password
                </label>
                <div class="password-wrap">
                  <span class="input-icon">${renderIcon("lock", 17)}</span>
                  <input id="studentConfirmPassword" type="password" placeholder="Re-enter new password" autocomplete="new-password">
                  <button type="button" class="eye-btn student-eye-toggle" data-target="studentConfirmPassword" aria-label="Show password" title="Show password">
                    ${eyeOpenSVG}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div style="display: flex; align-items: center; justify-content: flex-start; gap: 14px; flex-wrap: wrap;">
            <button id="studentSaveProfileBtn" type="submit" class="primary-btn" style="width: auto !important; min-width: 220px; padding: 12px 28px; font-size: 14px; font-weight: 700; margin: 0;">
              <span>${renderIcon("save", 18)} Update Profile & Credentials</span>
            </button>
            <button type="button" class="secondary-btn" id="studentCancelBtn" style="margin: 0; padding: 10px 18px;">
              Cancel
            </button>
          </div>
        </form>
      </section>`;
    }

    if (currentUser.role === "faculty") {
      const email = currentUser.email || `${currentUser.username}@campussphere.edu`;
      const subjectObj = subjectById(currentUser.subject);
      const profileStatus = getProfileStatusMessage();
      const statusMarkup = profileStatus ? `<p id="profileStatusMessage" class="message ${escapeAttr(profileStatus.type)}">${escapeHtml(profileStatus.message)}</p>` : "";

      return `<section class="panel profile">
        <div class="profile-head">
          <div class="profile-avatar-container">
            <img src="${escapeHtml(getProfilePicUrl(currentUser))}" alt="${escapeHtml(currentUser.name)}" class="profile-picture-img">
          </div>
          <div class="profile-main-info">
            <h2>${escapeHtml(currentUser.name)} <span class="role-badge-chip" style="background:#DBEAFE; color:#102A56;">${renderIcon("graduation-cap", 18)} Faculty</span></h2>
            <p>${escapeHtml(roleLabel(currentUser.role, currentUser.subject))}</p>
          </div>
          <button id="openFacultyCredentialsBtn" class="primary-btn profile-edit-btn" type="button" style="width: auto !important; margin: 0; padding: 10px 20px;">
            <span>${renderIcon("pen-square", 18)} Edit Details</span>
          </button>
        </div>
        ${statusMarkup}
        <div class="profile-subhead">
          <h3>Faculty Credentials & Account Information</h3>
        </div>
        <div class="info-grid profile-info-grid">
          <div><small>Full Name</small><b>${escapeHtml(currentUser.name)}</b></div>
          <div><small>Username</small><b>${escapeHtml(currentUser.username)}</b></div>
          <div><small>Email Address</small><b>${escapeHtml(email)}</b></div>
          <div><small>Account Role</small><b>Faculty Member</b></div>
          <div><small>Department</small><b>${escapeHtml(currentUser.department || "Department of Computer Science & Applications")}</b></div>
          <div><small>Assigned Subject</small><b>${escapeHtml(subjectObj ? subjectObj.name : "N/A")}</b></div>
          <div><small>Assigned Division</small><b>${escapeHtml((!currentUser.division || currentUser.division === "Both Divisions" || currentUser.division === "All Divisions") ? "Both Divisions (Div A & Div B)" : currentUser.division)}</b></div>
          <div><small>Academic Cycle</small><b>${escapeHtml(window.activeInstitutionalAcademicYear || "Not active")}</b></div>
        </div>
      </section>

      <section class="panel hidden" id="facultyCredentialsCard" style="margin-top: 24px;">
        <div class="panel-head" style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;">
          <div>
            <h3 style="display: flex; align-items: center; gap: 8px;">
              <span>${renderIcon("key-round", 18)}</span> Change Username, Password & Profile Info
            </h3>
          </div>
          <button type="button" id="closeFacultyCredentialsBtn" class="secondary-btn" style="width: auto !important; margin: 0; padding: 6px 14px; font-size: 13px;">
            <span>✕ Close</span>
          </button>
        </div>

        <form id="facultyProfileForm" class="admin-credentials-form" autocomplete="off">
          <div id="facultyProfileFeedback" class="message" role="alert" aria-live="polite" style="display: none; margin-bottom: 18px;"></div>

          <div class="credentials-photo-section" id="credentialsPhotoSection">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; flex-wrap: wrap; gap: 8px;">
              <span style="font-weight: 700; color: #1e293b; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; display: flex; align-items: center; gap: 6px; margin: 0;">
                <span>${renderIcon("camera", 18)}</span> Profile Picture
              </span>
            </div>

            <div style="display: flex; align-items: center; gap: 20px; flex-wrap: wrap;">
              <div class="credentials-avatar-interactive" id="credentialsAvatarTrigger" title="Click to upload or change profile photo">
                <img id="credentialsPreviewImg" src="${escapeHtml(getProfilePicUrl(currentUser))}" alt="Profile Picture" class="credentials-preview-img" style="border-color: #2563EB;">
                <div class="avatar-hover-overlay">
                  <span>${renderIcon("camera", 18)}</span>
                  <small>Change</small>
                </div>
                <div class="avatar-badge-check" style="background: #2563EB;" title="Active Profile Photo">✓</div>
              </div>

              <div style="display: flex; flex-direction: column; gap: 10px; flex: 1; min-width: min(100%, 220px);">
                <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
                  <label for="credentialsPicInput" class="primary-btn" style="cursor: pointer; padding: 8px 16px; font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px; width: fit-content; margin: 0; border-radius: 10px;">
                    <span>${renderIcon("folder", 18)} Upload Photo</span>
                    <input type="file" id="credentialsPicInput" accept="image/*, .png, .jpg, .jpeg, .webp, .gif, .svg, .bmp, .ico, .avif, .tif, .tiff, .heic, .heif, *" style="display: none;">
                  </label>
                  <button type="button" id="credentialsAdjustCropBtn" class="secondary-btn" style="padding: 8px 14px; font-size: 12.5px; display: inline-flex; align-items: center; gap: 4px; margin: 0; border-radius: 10px;">
                    <span>${renderIcon("scissors", 18)} Adjust / Zoom</span>
                  </button>
                  <button type="button" id="credentialsRemovePicBtn" class="secondary-btn" style="padding: 8px 14px; font-size: 12.5px; color: #ef4444; border-color: #fecaca; margin: 0; border-radius: 10px;">
                    <span>${renderIcon("trash-2", 18)} Reset Avatar</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div class="admin-form-row" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr)); gap: 18px; margin-bottom: 16px;">
            <div>
              <label for="facultyProfileName" style="display: block; font-size: 13px; font-weight: 700; color: #334155; margin-bottom: 6px;">
                Faculty Full Name <span style="color: #e11d48;">*</span>
              </label>
              <div class="input-wrap">
                <span class="input-icon">${renderIcon("graduation-cap", 18)}</span>
                <input id="facultyProfileName" type="text" value="${escapeHtml(currentUser.name)}" required placeholder="Faculty Full Name">
              </div>
            </div>

            <div>
              <label for="facultyProfileUsername" style="display: block; font-size: 13px; font-weight: 700; color: #334155; margin-bottom: 6px;">
                Username <span style="color: #e11d48;">*</span>
              </label>
              <div class="input-wrap">
                <span class="input-icon">${renderIcon("shield", 18)}</span>
                <input id="facultyProfileUsername" type="text" value="${escapeHtml(currentUser.username)}" required placeholder="Enter username (4–30 chars)">
              </div>
              <small style="display: block; margin-top: 4px; color: #64748b; font-size: 12px;">
                4–30 letters, numbers, dot, dash or underscore.
              </small>
            </div>
          </div>

          <div class="admin-form-row" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); gap: 18px; margin-bottom: 20px;">
            <div>
              <label for="facultyProfileEmail" style="display: block; font-size: 13px; font-weight: 700; color: #334155; margin-bottom: 6px;">
                Faculty Email Address
              </label>
              <div class="input-wrap">
                <span class="input-icon">${renderIcon("mail", 17)}</span>
                <input id="facultyProfileEmail" type="email" value="${escapeHtml(currentUser.email || "")}" placeholder="faculty@campussphere.edu">
              </div>
            </div>

            <div>
              <label for="facultyProfileDepartment" style="display: block; font-size: 13px; font-weight: 700; color: #334155; margin-bottom: 6px;">
                Department
              </label>
              <div class="input-wrap">
                <span class="input-icon">${renderIcon("landmark", 18)}</span>
                <input id="facultyProfileDepartment" type="text" value="${escapeHtml(currentUser.department || "Department of Computer Science & Applications")}" placeholder="Department">
              </div>
            </div>

            <div>
              <label for="facultyProfileDivision" style="display: block; font-size: 13px; font-weight: 700; color: #334155; margin-bottom: 6px;">
                Assigned Division <small style="color:#64748b; font-weight:600;">(Admin Managed)</small>
              </label>
              <div class="input-wrap">
                <span class="input-icon">${renderIcon("layers", 18)}</span>
                <input id="facultyProfileDivision" type="text" value="${escapeAttr(currentUser.division || "Both Divisions")}" disabled readonly aria-readonly="true" style="background:#f8fafc; color:#475569; cursor:not-allowed;">
              </div>
              <small style="display:block; margin-top:4px; color:#64748b; font-size:11.5px;">Official division and subject allocations are managed by the Administrator.</small>
            </div>
          </div>

          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 18px; margin-bottom: 22px;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; flex-wrap: wrap; gap: 6px;">
              <h4 style="margin: 0; font-size: 14px; font-weight: 800; color: #1e293b; display: flex; align-items: center; gap: 6px;">
                <span>${renderIcon("lock", 17)}</span> Change Faculty Password
              </h4>
              <span style="font-size: 12px; color: #64748b;">(Optional — Leave blank to keep existing password)</span>
            </div>

            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr)); gap: 16px;">
              <div>
                <label for="facultyCurrentPassword" style="display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 6px; min-height: 18px;">
                  Current Password
                </label>
                <div class="password-wrap">
                  <span class="input-icon">${renderIcon("shield", 18)}</span>
                  <input id="facultyCurrentPassword" type="password" placeholder="Enter current password" autocomplete="current-password">
                  <button type="button" class="eye-btn faculty-eye-toggle" data-target="facultyCurrentPassword" aria-label="Show password" title="Show password">
                    ${eyeOpenSVG}
                  </button>
                </div>
              </div>

              <div>
                <label for="facultyNewPassword" style="display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 6px; min-height: 18px;">
                  New Password
                </label>
                <div class="password-wrap">
                  <span class="input-icon">${renderIcon("key", 18)}</span>
                  <input id="facultyNewPassword" type="password" minlength="6" maxlength="128" placeholder="6–128 characters" autocomplete="new-password">
                  <button type="button" class="eye-btn faculty-eye-toggle" data-target="facultyNewPassword" aria-label="Show password" title="Show password">
                    ${eyeOpenSVG}
                  </button>
                </div>
              </div>

              <div>
                <label for="facultyConfirmPassword" style="display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 6px; min-height: 18px;">
                  Confirm New Password
                </label>
                <div class="password-wrap">
                  <span class="input-icon">${renderIcon("lock", 17)}</span>
                  <input id="facultyConfirmPassword" type="password" placeholder="Re-enter new password" autocomplete="new-password">
                  <button type="button" class="eye-btn faculty-eye-toggle" data-target="facultyConfirmPassword" aria-label="Show password" title="Show password">
                    ${eyeOpenSVG}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div style="display: flex; align-items: center; justify-content: flex-start; gap: 14px; flex-wrap: wrap;">
            <button id="facultySaveProfileBtn" type="submit" class="primary-btn" style="width: auto !important; min-width: min(100%, 220px); padding: 12px 28px; font-size: 14px; font-weight: 700; margin: 0;">
              <span>${renderIcon("save", 18)} Update Profile & Credentials</span>
            </button>
            <button type="button" class="secondary-btn" id="facultyCancelBtn" style="margin: 0; padding: 10px 18px;">
              Cancel
            </button>
          </div>
        </form>
      </section>`;
    }

    const adminName = (currentUser && currentUser.name) ? currentUser.name : "Administrator";
    const adminUsername = (currentUser && currentUser.username) ? currentUser.username : "admin";
    const adminEmail = (currentUser && currentUser.email) ? currentUser.email : "admin@campussphere.edu";
    const adminId = (currentUser && currentUser.id) ? currentUser.id : "admin-001";
    const profileStatus = getProfileStatusMessage();
    const statusMarkup = profileStatus ? `<p id="profileStatusMessage" class="message ${escapeAttr(profileStatus.type)}">${escapeHtml(profileStatus.message)}</p>` : "";

    return `<section class="panel profile admin-profile-panel">
      <div class="profile-head admin-profile-head">
        <div class="profile-avatar-container">
          <img src="${escapeHtml(getProfilePicUrl(currentUser))}" alt="${escapeHtml(adminName)}" class="profile-picture-img">
        </div>
        <div class="profile-main-info">
          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
            <h2 style="font-size: 24px; font-weight: 800; color: #1e293b; margin: 0;">${escapeHtml(adminName)}</h2>
            <span class="badge" style="background: linear-gradient(135deg, #DBEAFE, #EFF6FF); color: #102A56; border: 1px solid #BFDBFE; font-weight: 700; padding: 4px 10px; border-radius: 999px; font-size: 12px;">${renderIcon("shield", 18)} Super Administrator</span>
          </div>
          <p style="margin: 6px 0 0; color: #64748b; font-size: 14px;">
            Account ID: <code style="background: #f1f5f9; padding: 2px 6px; border-radius: 6px; font-weight: 700; color: #334155;">${escapeHtml(adminId)}</code> • Username: <code style="background: #EFF6FF; padding: 2px 6px; border-radius: 6px; font-weight: 700; color: #2563EB;">@${escapeHtml(adminUsername)}</code> • Full Access Level
          </p>
        </div>
        <button id="openAdminCredentialsBtn" class="primary-btn profile-edit-btn" type="button" style="width: auto !important; margin: 0; padding: 10px 20px;">
          <span>${renderIcon("pen-square", 18)} Edit Details</span>
        </button>
      </div>
      ${statusMarkup}

      <div class="profile-subhead">
        <h3>Administrator Details</h3>
      </div>

      <div class="info-grid profile-info-grid admin-info-grid">
        <div class="admin-detail-box">
          <small style="color: #64748b; font-weight: 600;">Full Name</small>
          <b id="adminDisplayFullName" style="font-size: 15px; color: #0f172a;">${escapeHtml(adminName)}</b>
        </div>
        <div class="admin-detail-box">
          <small style="color: #64748b; font-weight: 600;">Username</small>
          <b id="adminDisplayUsername" style="font-size: 15px; color: #2563EB;">@${escapeHtml(adminUsername)}</b>
        </div>
        <div class="admin-detail-box">
          <small style="color: #64748b; font-weight: 600;">Email Address</small>
          <b id="adminDisplayEmail" style="font-size: 15px; color: #0f172a;">${escapeHtml(adminEmail)}</b>
        </div>
        <div class="admin-detail-box">
          <small style="color: #64748b; font-weight: 600;">System Role</small>
          <b style="font-size: 15px; color: #0f172a;">Root Administrator</b>
        </div>
      </div>
    </section>

    <section class="panel hidden" id="adminCredentialsCard" style="margin-top: 24px;">
      <div class="panel-head" style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;">
        <div>
          <h3 style="display: flex; align-items: center; gap: 8px;">
            <span>${renderIcon("key-round", 18)}</span> Change Username, Password & Profile Info
          </h3>
        </div>
        <button type="button" id="closeAdminCredentialsBtn" class="secondary-btn" style="width: auto !important; margin: 0; padding: 6px 14px; font-size: 13px;">
          <span>✕ Close</span>
        </button>
      </div>

      <form id="adminProfileForm" class="admin-credentials-form" autocomplete="off">
        <div id="adminProfileFeedback" class="message" style="display: none; margin-bottom: 18px;"></div>

        <div class="credentials-photo-section" id="credentialsPhotoSection">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; flex-wrap: wrap; gap: 8px;">
            <label style="font-weight: 700; color: #1e293b; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; display: flex; align-items: center; gap: 6px; margin: 0;">
              <span>${renderIcon("camera", 18)}</span> Profile Picture
            </label>
          </div>

          <div style="display: flex; align-items: center; gap: 20px; flex-wrap: wrap;">
            <div class="credentials-avatar-interactive" id="credentialsAvatarTrigger" title="Click to upload or change profile photo">
              <img id="credentialsPreviewImg" src="${escapeHtml(getProfilePicUrl(currentUser))}" alt="Profile Picture" class="credentials-preview-img" style="border-color: #2563EB;">
              <div class="avatar-hover-overlay">
                <span>${renderIcon("camera", 18)}</span>
                <small>Change</small>
              </div>
              <div class="avatar-badge-check" style="background: #2563EB;" title="Active Profile Photo">✓</div>
            </div>

            <div style="display: flex; flex-direction: column; gap: 10px; flex: 1; min-width: 240px;">
              <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
                <label for="credentialsPicInput" class="primary-btn" style="cursor: pointer; padding: 8px 16px; font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px; width: fit-content; margin: 0; border-radius: 10px;">
                  <span>${renderIcon("folder", 18)} Upload Photo</span>
                  <input type="file" id="credentialsPicInput" accept="image/*, .png, .jpg, .jpeg, .webp, .gif, .svg, .bmp, .ico, .avif, .tif, .tiff, .heic, .heif, *" style="display: none;">
                </label>
                <button type="button" id="credentialsAdjustCropBtn" class="secondary-btn" style="padding: 8px 14px; font-size: 12.5px; display: inline-flex; align-items: center; gap: 4px; margin: 0; border-radius: 10px;">
                  <span>${renderIcon("scissors", 18)} Adjust / Zoom</span>
                </button>
                <button type="button" id="credentialsRemovePicBtn" class="secondary-btn" style="padding: 8px 14px; font-size: 12.5px; color: #ef4444; border-color: #fecaca; margin: 0; border-radius: 10px;">
                  <span>${renderIcon("trash-2", 18)} Reset Avatar</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="admin-form-row" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 18px; margin-bottom: 16px;">
          <div>
            <label for="adminProfileName" style="display: block; font-size: 13px; font-weight: 700; color: #334155; margin-bottom: 6px;">
              Administrator Full Name <span style="color: #e11d48;">*</span>
            </label>
            <div class="input-wrap">
              <span class="input-icon">${renderIcon("user", 17)}</span>
              <input id="adminProfileName" type="text" value="${escapeHtml(adminName)}" required placeholder="Administrator Full Name">
            </div>
          </div>

          <div>
            <label for="adminProfileUsername" style="display: block; font-size: 13px; font-weight: 700; color: #334155; margin-bottom: 6px;">
              Username <span style="color: #e11d48;">*</span>
            </label>
            <div class="input-wrap">
              <span class="input-icon">${renderIcon("shield", 18)}</span>
              <input id="adminProfileUsername" type="text" value="${escapeHtml(adminUsername)}" required placeholder="Enter username (4–30 chars)">
            </div>
            <small style="display: block; margin-top: 4px; color: #64748b; font-size: 12px;">
              4–30 letters, numbers, dot, dash or underscore.
            </small>
          </div>
        </div>

        <div style="margin-bottom: 20px;">
          <label for="adminProfileEmail" style="display: block; font-size: 13px; font-weight: 700; color: #334155; margin-bottom: 6px;">
            Administrator Email Address
          </label>
          <div class="input-wrap">
            <span class="input-icon">${renderIcon("mail", 17)}</span>
            <input id="adminProfileEmail" type="email" value="${escapeHtml(adminEmail)}" placeholder="admin@campussphere.edu">
          </div>
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 18px; margin-bottom: 22px;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; flex-wrap: wrap; gap: 6px;">
            <h4 style="margin: 0; font-size: 14px; font-weight: 800; color: #1e293b; display: flex; align-items: center; gap: 6px;">
              <span>${renderIcon("lock", 17)}</span> Change Admin Password
            </h4>
            <span style="font-size: 12px; color: #64748b;">(Optional — Leave blank to keep existing password)</span>
          </div>

          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px;">
            <div>
              <label for="adminAuthUsername" style="display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 6px; min-height: 18px;">
                Admin Username
              </label>
              <div class="input-wrap">
                <span class="input-icon">${renderIcon("shield", 18)}</span>
                <input id="adminAuthUsername" type="text" placeholder="Enter admin username" autocomplete="username">
              </div>
            </div>

            <div>
              <label for="adminNewPassword" style="display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 6px; min-height: 18px;">
                New Password
              </label>
              <div class="password-wrap">
                <span class="input-icon">${renderIcon("key", 18)}</span>
                <input id="adminNewPassword" type="password" minlength="6" maxlength="128" placeholder="6–128 characters" autocomplete="new-password">
                <button type="button" class="eye-btn admin-eye-toggle" data-target="adminNewPassword" aria-label="Show password" title="Show password">
                  ${eyeOpenSVG}
                </button>
              </div>
            </div>

            <div>
              <label for="adminConfirmPassword" style="display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 6px; min-height: 18px;">
                Confirm New Password
              </label>
              <div class="password-wrap">
                <span class="input-icon">${renderIcon("lock", 17)}</span>
                <input id="adminConfirmPassword" type="password" placeholder="Re-enter new password" autocomplete="new-password">
                <button type="button" class="eye-btn admin-eye-toggle" data-target="adminConfirmPassword" aria-label="Show password" title="Show password">
                  ${eyeOpenSVG}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div style="display: flex; align-items: center; justify-content: flex-start; gap: 14px; flex-wrap: wrap;">
          <button id="adminSaveProfileBtn" type="submit" class="primary-btn" style="width: auto !important; min-width: 220px; padding: 12px 28px; font-size: 14px; font-weight: 700; margin: 0;">
            <span>${renderIcon("save", 18)} Update Profile & Credentials</span>
          </button>
          <button type="button" class="secondary-btn" id="adminCancelBtn" style="margin: 0; padding: 10px 18px;">
            Cancel
          </button>
        </div>
      </form>
    </section>`;
  },
  attendance() {
    if (currentUser.role === "admin") {
      return `<section class="panel"><div class="empty-state" style="text-align:center; padding: 40px 20px;"><span style="font-size:42px; display:block; margin-bottom:12px;">${renderIcon("ban", 38)}</span><h4 style="font-size:18px; font-weight:700; color:#334155; margin:0 0 8px;">Access Restricted</h4><p style="font-size:14px; color:#64748b; margin:0;">Attendance management is not available in the Admin Portal.</p></div></section>`;
    }
    if (currentUser.role === "faculty") {
      const allFacultySubjects = getFacultyEligibleSubjects(currentUser);
      const subjectObj = subjectById(currentUser.subject) || { name: currentUser.subject || "Subject", icon: "book" };
      const todayISO = getTodayISODate();
      if (attendanceFilterDate > todayISO) {
        attendanceFilterDate = todayISO;
      }
      const activeClassDivision = getFacultySubjectDivision(currentUser, currentUser.subject);
      const isBothDivisions = !activeClassDivision || activeClassDivision === "Both Divisions" || activeClassDivision === "All Divisions";
      if (!isBothDivisions && !attendanceFilterDivision) {
        attendanceFilterDivision = activeClassDivision;
      }
      const displayDate = formatDateDDMMYY(attendanceFilterDate);

      const facultySem = getSemesterForSubject(currentUser.subject);
      const facultyYear = getCourseYearForSemester(facultySem);
      const activeOpsYear = getActiveOperationalAcademicYear();

      attendanceFilterSemester = facultySem;
      attendanceFilterCourseYear = facultyYear;

      // Filter students matching faculty subject's semester, courseYear and assigned division
      const allSubjectStudents = getStudentsForSubject(currentUser.subject, activeClassDivision);
      const filteredStudents = allSubjectStudents.filter(s => {
        const authPlacement = getAuthoritativeStudentPlacement(s);
        const studentDiv = authPlacement ? authPlacement.division : "";
        return studentDiv && (!attendanceFilterDivision || studentDiv === attendanceFilterDivision);
      });

      // Find existing daily log for date + class + subject + operational academic year
      const existingLog = (ACADEMIC.dailyAttendance || []).find(entry =>
        entry.subject === currentUser.subject &&
        entry.isoDate === attendanceFilterDate &&
        entry.division === attendanceFilterDivision &&
        entry.semester === attendanceFilterSemester &&
        (!entry.courseYear || entry.courseYear === attendanceFilterCourseYear) &&
        (!activeOpsYear || !entry.academicYear || (typeof areAcademicYearsEqual === "function" ? areAcademicYearsEqual(entry.academicYear, activeOpsYear) : entry.academicYear === activeOpsYear))
      );

      // Sync activeAttendanceMap (defaults to unselected "")
      activeAttendanceMap = {};
      let presentCount = 0;
      let absentCount = 0;
      let unmarkedCount = 0;
      filteredStudents.forEach(s => {
        if (existingLog && existingLog.records && existingLog.records[s.username]) {
          activeAttendanceMap[s.username] = existingLog.records[s.username];
        } else {
          activeAttendanceMap[s.username] = "";
        }
        const st = activeAttendanceMap[s.username];
        if (st === "P") presentCount++;
        else if (st === "A") absentCount++;
        else unmarkedCount++;
      });

      // Get stored logs for this subject scoped to active operational academic year & authorized division
      const subjectLogs = (ACADEMIC.dailyAttendance || [])
        .filter(entry => {
          if (!entry || entry.subject !== currentUser.subject) return false;
          if (activeOpsYear && entry.academicYear && !(typeof areAcademicYearsEqual === "function" ? areAcademicYearsEqual(entry.academicYear, activeOpsYear) : entry.academicYear === activeOpsYear)) return false;
          if (!isBothDivisions && entry.division && entry.division !== activeClassDivision) return false;
          if (facultySem && entry.semester && entry.semester !== facultySem) return false;
          return true;
        })
        .sort((a, b) => (b.isoDate || "").localeCompare(a.isoDate || ""));

      const historyRows = subjectLogs.map(log => {
        const total = Object.keys(log.records || {}).length;
        const presents = Object.values(log.records || {}).filter(val => val === "P").length;
        const absents = total - presents;
        const logSem = log.semester || facultySem || getSemesterForSubject(log.subject) || "1st Semester";
        const logCourseYear = log.courseYear || getCourseYearForSemester(logSem) || facultyYear || "1st Year";
        const logDiv = log.division || (!isBothDivisions ? activeClassDivision : "Div A");
        return `
          <tr>
            <td><strong class="date-highlight">${escapeHtml(log.date || formatDateDDMMYY(log.isoDate))}</strong></td>
            <td><span class="chip-sm">${escapeHtml(logCourseYear)} • ${escapeHtml(logSem)} • ${escapeHtml(logDiv)}</span></td>
            <td><span class="badge-p">${presents} P</span> <span class="badge-a">${absents} A</span></td>
            <td>
              <div class="action-buttons-wrap">
                <button type="button" class="btn-sm edit-log-btn" 
                  data-date="${escapeHtml(log.isoDate)}" 
                  data-div="${escapeHtml(logDiv)}" 
                  data-sem="${escapeHtml(logSem)}" 
                  data-year="${escapeHtml(logCourseYear)}">
                  ${renderIcon("pen-square", 18)} Edit
                </button>
                <button type="button" class="btn-sm load-log-btn" 
                  data-date="${escapeHtml(log.isoDate)}" 
                  data-div="${escapeHtml(logDiv)}" 
                  data-sem="${escapeHtml(logSem)}" 
                  data-year="${escapeHtml(logCourseYear)}">
                  ${renderIcon("download", 18)} Load
                </button>
                <button type="button" class="btn-sm delete-log-btn" 
                  data-date="${escapeHtml(log.isoDate)}" 
                  data-div="${escapeHtml(logDiv)}" 
                  data-sem="${escapeHtml(logSem)}" 
                  data-year="${escapeHtml(logCourseYear)}">
                  ${renderIcon("trash-2", 18)} Delete
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join("");

      return `
        <section class="panel attendance-panel">
          <div class="panel-head" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
            <div>
              <h3 style="margin:0;">Daily Attendance Entry</h3>
              <small style="color:#64748b; font-weight:600;">Managing: <strong>${escapeHtml(subjectObj.name)}</strong> • ${escapeHtml(facultySem)} (${escapeHtml(facultyYear)})</small>
            </div>
            <div class="active-class-badge" style="display:inline-flex; align-items:center; gap:6px; background:#e0e7ff; color:#3730a3; padding:6px 14px; border-radius:8px; font-weight:700; font-size:13px;">
              <span>${renderIcon("book-open", 18)}</span> Active Class: ${escapeHtml(subjectObj.name)} — ${escapeHtml(facultySem)} (${escapeHtml(facultyYear)})
            </div>
          </div>
          <div class="attendance-filters-grid">
            <div class="filter-group">
              <label for="attCourseYearSelect">1. Course Year</label>
              <select id="attCourseYearSelect" class="filter-select" disabled style="background:#f1f5f9; cursor:not-allowed; opacity:0.9;">
                <option value="${escapeHtml(facultyYear)}" selected>${escapeHtml(facultyYear)}</option>
              </select>
            </div>

            <div class="filter-group">
              <label for="attSemesterSelect">2. Semester</label>
              <select id="attSemesterSelect" class="filter-select" disabled style="background:#f1f5f9; cursor:not-allowed; opacity:0.9;">
                <option value="${escapeHtml(facultySem)}" selected>${escapeHtml(facultySem)}</option>
              </select>
            </div>

            <div class="filter-group">
              <label for="attDivisionSelect">3. Division ${isBothDivisions ? '(All Divisions)' : `(Assigned: ${escapeHtml(activeClassDivision)})`}</label>
              <select id="attDivisionSelect" class="filter-select" ${isAttendanceDetailsEntered ? 'disabled' : ''}>
                ${isBothDivisions ? '<option value="" ' + (!attendanceFilterDivision ? 'selected' : '') + '>-- Select Division --</option>' : ''}
                ${isBothDivisions
                  ? getAvailableDivisions().map(d => `<option value="${escapeHtml(d)}" ${attendanceFilterDivision === d ? "selected" : ""}>${escapeHtml(d)}</option>`).join("")
                  : `<option value="${escapeHtml(activeClassDivision)}" selected>${escapeHtml(activeClassDivision)}</option>`
                }
              </select>
            </div>

            <div class="filter-group">
              <label for="attDateInput">4. Particular Date (DD-MM-YY)</label>
              <div class="date-input-wrap">
                <input type="date" id="attDateInput" max="${todayISO}" value="${escapeHtml(attendanceFilterDate)}" class="filter-input-date">
                <span class="date-formatted-badge">${renderIcon("calendar", 18)} ${escapeHtml(displayDate)}</span>
              </div>
            </div>

            <div style="grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-top: 6px;">
              <button type="button" id="submitAttDetailsBtn" class="primary-btn" style="padding: 10px 22px; font-size: 14px;">
                <span>${renderIcon("search", 16)} Fetch Attendance</span>
              </button>
              <button type="button" id="resetAttDetailsBtn" class="secondary-btn" style="padding: 10px 22px; font-size: 14px;">
                <span>${renderIcon("rotate-cw", 18)} Reset Details</span>
              </button>
            </div>
            <p id="attFilterErrorMsg" class="message error" role="alert" aria-live="polite" style="display:none; grid-column:1/-1; margin-top:6px;"></p>
            ${attendanceSaveSuccessMessage ? `
              <p id="attFilterSuccessMsg" class="message success" style="grid-column:1/-1; margin-top:6px;">${escapeHtml(attendanceSaveSuccessMessage)}</p>
            ` : ''}
          </div>

          ${isAttendanceDetailsEntered ? `
            <div class="attendance-header-banner">
              <div class="att-title-info">
                <h4>Attendance Sheet: <span>${escapeHtml(attendanceFilterCourseYear)}</span> • <span>${escapeHtml(attendanceFilterSemester)}</span> • <span>${escapeHtml(attendanceFilterDivision)}</span></h4>
                <p>Date: <strong class="date-highlight">${escapeHtml(displayDate)}</strong> | Subject: <strong>${escapeHtml(subjectObj.name)}</strong> ${existingLog ? `<span class="badge-p" style="margin-left:8px;">Saved Record Loaded</span>` : '<span class="badge-slate" style="background:#f1f5f9; color:#475569; margin-left:8px; font-weight:700;">New Session (All Students Not Marked)</span>'}</p>
              </div>
            </div>

            <!-- Real-Time Dynamic Attendance Summary Counters -->
            <div class="att-live-summary-bar" aria-live="polite">
              <div class="att-summary-item enrolled">
                <span class="summary-label">Total Enrolled</span>
                <strong class="summary-count" id="attSummaryEnrolled">${filteredStudents.length}</strong>
              </div>
              <div class="att-summary-item present">
                <span class="summary-label">Present</span>
                <strong class="summary-count" id="attSummaryPresent">${presentCount}</strong>
              </div>
              <div class="att-summary-item absent">
                <span class="summary-label">Absent</span>
                <strong class="summary-count" id="attSummaryAbsent">${absentCount}</strong>
              </div>
              <div class="att-summary-item unmarked">
                <span class="summary-label">Not Marked</span>
                <strong class="summary-count" id="attSummaryUnmarked">${unmarkedCount}</strong>
              </div>
            </div>

            ${filteredStudents.length ? `
              <div class="student-att-list">
                <table class="att-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Student Name</th>
                      <th>Username</th>
                      <th>Course Year, Semester & Division</th>
                      <th style="text-align:center;">Individual Attendance</th>
                      <th style="text-align:center;">Current Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filteredStudents.map((s, idx) => {
        const status = activeAttendanceMap[s.username] || "";
        const rowClass = status === "P" ? "att-row-present" : (status === "A" ? "att-row-absent" : "att-row-unmarked");
        const rowPlacement = getAuthoritativeStudentPlacement(s);
        const stuSem = (rowPlacement && rowPlacement.semester) || s.semester || facultySem || "1st Semester";
        const stuCourseYr = (rowPlacement && rowPlacement.courseYear) || s.courseYear || getCourseYearForSemester(stuSem) || facultyYear || "1st Year";
        const stuDiv = (rowPlacement && rowPlacement.division) || s.division || attendanceFilterDivision || "Div A";
        return `
                        <tr data-username="${escapeHtml(s.username)}" class="att-student-row ${rowClass}">
                          <td>${idx + 1}</td>
                          <td><strong class="student-name">${escapeHtml(s.name)}</strong></td>
                          <td><code class="uucms-code">${escapeHtml(s.username)}</code></td>
                          <td><span class="chip-sm">${escapeHtml(stuCourseYr)} • ${escapeHtml(stuSem)} • ${escapeHtml(stuDiv)}</span></td>
                          <td style="text-align:center;">
                            <div class="pa-toggle-group" role="group" aria-label="Attendance selection for ${escapeHtml(s.name)}">
                              <button type="button" class="btn-pa btn-p ${status === "P" ? "active" : ""}" ${isAttendanceReadOnly ? 'disabled style="pointer-events:none; opacity:0.85;"' : ''} data-username="${escapeHtml(s.username)}" data-status="P" title="Mark Present" aria-label="Mark ${escapeHtml(s.name)} Present">P</button>
                              <button type="button" class="btn-pa btn-a ${status === "A" ? "active" : ""}" ${isAttendanceReadOnly ? 'disabled style="pointer-events:none; opacity:0.85;"' : ''} data-username="${escapeHtml(s.username)}" data-status="A" title="Mark Absent" aria-label="Mark ${escapeHtml(s.name)} Absent">A</button>
                              <button type="button" class="btn-pa btn-unmark ${!status ? 'active' : ''}" ${isAttendanceReadOnly ? 'disabled style="pointer-events:none; opacity:0.85;"' : ''} data-username="${escapeHtml(s.username)}" data-status="" title="Clear / Not Marked" aria-label="Clear attendance for ${escapeHtml(s.name)}">${renderIcon("rotate-ccw", 13)}</button>
                            </div>
                          </td>
                          <td style="text-align:center;">
                            <span id="att-status-badge-${escapeHtml(s.username)}" class="att-status-pill ${status === "P" ? "badge-p" : (status === "A" ? "badge-a" : "badge-unmarked")}">
                              ${status === "P" ? `${renderIcon("check", 13)} Present` : (status === "A" ? `${renderIcon("x", 13)} Absent` : "Not Marked")}
                            </span>
                          </td>
                        </tr>
                      `;
      }).join("")}
                  </tbody>
                </table>
              </div>

              ${!isAttendanceReadOnly ? `
                <div class="att-submit-bar" style="flex-direction:column; align-items:flex-start; gap:10px;">
                  <button type="button" id="saveDailyAttendanceBtn" class="primary-btn save-att-btn">
                    <span>${renderIcon("save", 18)} Save Daily Attendance (${escapeHtml(displayDate)})</span>
                    <span class="arrow">→</span>
                  </button>
                  <p id="attSaveMessage" class="message" role="status" aria-live="polite" style="margin:0;"></p>
                </div>
              ` : ''}
            ` : `
              <div class="empty-state" style="text-align:center; padding: 40px 20px;">
                <span class="empty-icon" style="font-size:36px; display:block; margin-bottom:10px;">${renderIcon("users", 18)}</span>
                <p style="font-size:16px; font-weight:700; color:#475569; margin:0 0 6px;">No students found for ${escapeHtml(attendanceFilterCourseYear)}, ${escapeHtml(attendanceFilterSemester)}, ${escapeHtml(attendanceFilterDivision)}.</p>
                <small style="color:#94a3b8;">Try changing the division dropdown above and click Fetch Attendance.</small>
              </div>
            `}
          ` : `
            <div class="empty-state" style="text-align:center; padding: 40px 20px; background:#f8fafc; border:1px dashed #cbd5e1; border-radius:12px; margin-top:20px;">
              <span style="font-size:42px; display:block; margin-bottom:12px;">${renderIcon("file-edit", 18)}</span>
              <h4 style="font-size:18px; font-weight:700; color:#334155; margin:0 0 8px;">Select Attendance Details</h4>
              <p style="font-size:14px; color:#64748b; margin:0;">Please select <strong>Division</strong>, and <strong>Date</strong> above, then click <strong>Fetch Attendance</strong> to load students list.</p>
            </div>
          `}
        </section>

        <section class="panel attendance-history-panel" style="margin-top:24px;">
          <div class="panel-head">
            <h3>Stored Daily Attendance Records (${escapeHtml(subjectObj ? subjectObj.name : "")})</h3>
            <div style="display:flex; gap:8px; align-items:center;">
              ${historyRows ? `
                <button type="button" id="deleteAllLogsBtn" class="badge badge-clear-all">
                  ${renderIcon("trash-2", 18)} Clear All
                </button>
              ` : ''}
            </div>
          </div>
          ${historyRows ? `
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date (DD-MM-YY)</th>
                    <th>Course Year, Semester & Division</th>
                    <th>Attendance Summary</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${historyRows}
                </tbody>
              </table>
            </div>
          ` : `
            <p style="color:#64748b; font-size:14px; padding:12px 0;">No attendance records stored for ${escapeHtml(subjectObj ? subjectObj.name : "")} yet.</p>
          `}
        </section>
      `;
    }

    // Student view
    const _attHydrationHtml = typeof renderStudentAcademicHydrationBannerHtml === "function"
      ? renderStudentAcademicHydrationBannerHtml("attendance")
      : "";
    if (_attHydrationHtml && shouldBlockEmptyStudentAcademicView()) {
      return `${getStudentPlacementPendingBannerMarkup(currentUser)}${_attHydrationHtml}`;
    }
    const record = getStudentRecord(currentUser.username);
    const studentSubjects = getSubjectsForStudent(currentUser);
    const ids = studentSubjects.map(s => s.id);
    const studentUser = currentUser;
    const stuPlacement = getEffectiveStudentDisplayPlacement(studentUser);
    const activeAttYear = typeof getActiveOperationalAcademicYear === "function" ? getActiveOperationalAcademicYear() : "";
    const targetAttYear = activeAttYear || stuPlacement.academicYear || "";
    const targetAttSemNorm = stuPlacement.semester ? String(stuPlacement.semester).trim().toLowerCase().replace(/[\s_-]+/g, "") : "";

    // Group student's daily attendance records by date scoped to active year & semester
    const dailyLogsByDate = {};
    (ACADEMIC.dailyAttendance || []).forEach(log => {
      if (!log || !log.records || typeof log.records !== "object") return;
      const logYear = String(log.academicYear || "").trim();
      if (targetAttYear && logYear && !(typeof areAcademicYearsEqual === "function" ? areAcademicYearsEqual(logYear, targetAttYear) : logYear === targetAttYear)) return;
      if (targetAttSemNorm && log.semester && String(log.semester).trim().toLowerCase().replace(/[\s_-]+/g, "") !== targetAttSemNorm) return;
      const recKey = Object.keys(log.records).find(k => String(k).toLowerCase() === String(studentUser.username || "").toLowerCase());
      if (recKey && log.records[recKey] !== undefined) {
        const dateKey = log.isoDate || log.date || "unknown";
        if (!dailyLogsByDate[dateKey]) {
          dailyLogsByDate[dateKey] = {
            dateKey: dateKey,
            displayDate: log.date || formatDateDDMMYY(log.isoDate),
            entries: []
          };
        }
        const subj = subjectById(log.subject) || { name: log.subject || "Subject", icon: "" };
        const status = log.records[recKey];
        dailyLogsByDate[dateKey].entries.push({
          subjectId: log.subject,
          subjectName: subj.name,
          subjectIcon: subj.icon,
          status: status
        });
      }
    });

    const sortedDateKeys = Object.keys(dailyLogsByDate).sort((a, b) => b.localeCompare(a));

    const myLogRows = sortedDateKeys.map((dateKey, index) => {
      const dateObj = dailyLogsByDate[dateKey];
      const totalSubjects = dateObj.entries.length;
      const presents = dateObj.entries.filter(e => e.status === "P").length;
      const absents = totalSubjects - presents;

      const subjectItemsMarkup = dateObj.entries.map(e => `
        <div class="daily-subject-item">
          <div class="subj-info">
            ${e.subjectIcon ? `<span class="subj-icon">${escapeHtml(e.subjectIcon)}</span>` : ''}
            <span class="subj-name">${escapeHtml(e.subjectName)}</span>
          </div>
          <div class="subj-status">
            ${e.status === "P"
          ? '<span class="badge-p">P</span>'
          : '<span class="badge-a">A</span>'}
          </div>
        </div>
      `).join("");

      const rowId = `student-date-detail-${index}`;

      return `
        <tr class="student-date-row" data-target="${rowId}">
          <td>
            <button type="button" class="btn-date-toggle" data-target="${rowId}" aria-expanded="false" title="Click/Tap to view subject attendance">
              <span class="date-highlight">${renderIcon("calendar", 18)} ${dateObj.displayDate}</span>
              <span class="toggle-chevron">▼</span>
            </button>
          </td>
          <td>
            <span class="chip-sm">${totalSubjects} ${totalSubjects === 1 ? 'Subject Class' : 'Subject Classes'}</span>
          </td>
          <td>
            <span class="badge-p">${presents} P</span> ${absents > 0 ? `<span class="badge-a">${absents} A</span>` : ''}
          </td>
        </tr>
        <tr id="${rowId}" class="daily-subject-expand-row" style="display: none;">
          <td colspan="3">
            <div class="daily-subject-expand-panel">
              <div class="expand-header">
                <h5>Subjects & Attendance Status for <span>${dateObj.displayDate}</span></h5>
              </div>
              <div class="daily-subject-list">
                ${subjectItemsMarkup}
              </div>
            </div>
          </td>
        </tr>
      `;
    }).join("");

    const attCardsMeta = ids.map(id => {
      const s = subjectById(id);
      const stats = getSubjectClassesSummary(currentUser.username, id);
      const isLegacyPctOnly = stats.hasData && !stats.hasSessionCount;
      return { s, stats, isLegacyPctOnly };
    });
    const attActiveRows = attCardsMeta.filter(r => r.stats.hasData);
    const aggAttPct = attActiveRows.length
      ? Math.round(attActiveRows.reduce((sum, r) => sum + r.stats.overallPct, 0) / attActiveRows.length)
      : null;
    const totalConductedCount = attActiveRows.reduce((sum, r) => sum + (typeof r.stats.classesTaken === "number" ? r.stats.classesTaken : 0), 0);
    const totalAttendedCount = attActiveRows.reduce((sum, r) => sum + (typeof r.stats.classesAttended === "number" ? r.stats.classesAttended : 0), 0);
    const eligibleCount = attActiveRows.filter(r => r.stats.overallPct >= 75).length;
    const shortageCount = attActiveRows.filter(r => r.stats.overallPct >= 65 && r.stats.overallPct < 75).length;
    const criticalCount = attActiveRows.filter(r => r.stats.overallPct < 65).length;
    const notCommencedCount = attCardsMeta.length - attActiveRows.length;
    const attentionCount = shortageCount + criticalCount;
    const aggTone = aggAttPct === null ? "is-neutral" : (aggAttPct >= 75 ? "is-good" : (aggAttPct >= 65 ? "is-warn" : "is-critical"));
    const aggLabel = aggAttPct === null ? "Not Commenced" : (aggAttPct >= 75 ? "Eligible" : (aggAttPct >= 65 ? "Shortage" : "Critical"));

    const subjectAttendanceMarkup = attCardsMeta.map(({ s, stats, isLegacyPctOnly }) => {
      let statusBadge = "";
      let marginText = "";
      let pctBadge = "";
      let cardTone = "is-neutral";

      if (!stats.hasData) {
        pctBadge = `<span class="stu-att-pill is-neutral">--</span>`;
        statusBadge = `<span class="attendance-status-chip status-neutral">Not Commenced</span>`;
        marginText = `<span class="stu-muted-cell">Classes have not begun</span>`;
      } else if (isLegacyPctOnly) {
        cardTone = stats.overallPct >= 75 ? "is-good" : (stats.overallPct >= 65 ? "is-warn" : "is-critical");
        const legChip = stats.overallPct >= 75 ? "status-eligible" : (stats.overallPct >= 65 ? "status-warning" : "status-critical");
        const legLabel = stats.overallPct >= 75 ? "✓ Eligible" : (stats.overallPct >= 65 ? "⚠ Shortage" : "✕ Critical");
        pctBadge = `<div class="att-circle-badge ${stats.overallPct >= 75 ? 'good' : (stats.overallPct >= 65 ? 'shortage' : 'warn')}">${stats.overallPct}%</div>`;
        statusBadge = `<span class="attendance-status-chip ${legChip}">${legLabel}</span>`;
        marginText = `<span class="stu-muted-cell">Session count unavailable</span>`;
      } else if (stats.overallPct >= 75) {
        cardTone = "is-good";
        pctBadge = `<div class="att-circle-badge good">${stats.overallPct}%</div>`;
        statusBadge = `<span class="attendance-status-chip status-eligible">✓ Eligible</span>`;
        marginText = `<span class="stu-margin-pos">+${stats.canMiss} ${stats.canMiss === 1 ? 'class' : 'classes'} buffer</span>`;
      } else if (stats.overallPct >= 65) {
        cardTone = "is-warn";
        pctBadge = `<div class="att-circle-badge shortage">${stats.overallPct}%</div>`;
        statusBadge = `<span class="attendance-status-chip status-warning">⚠ Shortage</span>`;
        marginText = `<span class="stu-margin-warn">Needs ${stats.neededFor75} ${stats.neededFor75 === 1 ? 'class' : 'classes'} for 75%</span>`;
      } else {
        cardTone = "is-critical";
        pctBadge = `<div class="att-circle-badge warn">${stats.overallPct}%</div>`;
        statusBadge = `<span class="attendance-status-chip status-critical">✕ Critical</span>`;
        marginText = `<span class="stu-margin-crit">Needs ${stats.neededFor75} ${stats.neededFor75 === 1 ? 'class' : 'classes'} for 75%</span>`;
      }

      const conductedCell = stats.hasData && stats.classesTaken !== null ? stats.classesTaken : '--';
      const attendedCell = stats.hasData && stats.classesAttended !== null ? stats.classesAttended : '--';

      return {
        rowHtml: `
          <tr>
            <td>
              <div class="stu-subj-cell">
                <strong>${s.icon ? renderIcon(s.icon, 16) + ' ' : ''}${escapeHtml(s.name)}</strong>
                <small>${escapeHtml(s.short)} • ${escapeHtml(s.credits || 3)} Credits</small>
              </div>
            </td>
            <td class="stu-num-cell">${conductedCell}</td>
            <td class="stu-num-cell">${attendedCell}</td>
            <td class="stu-center-cell">${pctBadge}</td>
            <td class="stu-center-cell">${statusBadge}</td>
            <td class="stu-center-cell">${marginText}</td>
          </tr>
        `,
        mobileHtml: `
          <article class="stu-mobile-stat-card ${cardTone}">
            <div class="stu-mobile-card-top">
              <div>
                <strong>${escapeHtml(s.name)}</strong>
                <small>${escapeHtml(s.short)} • ${escapeHtml(s.credits || 3)} Credits</small>
              </div>
              ${pctBadge}
            </div>
            <div class="stu-mobile-card-row">
              <span>Conducted / Attended: <b>${attendedCell} / ${conductedCell}</b></span>
              ${statusBadge}
            </div>
            <div class="stu-mobile-card-foot">${marginText}</div>
          </article>
        `
      };
    });

    return `
      ${getStudentPlacementPendingBannerMarkup(currentUser)}
      <div class="stu-summary-strip cols-4">
        <div class="stu-summary-tile">
          <div class="stu-summary-top">
            <span class="stu-summary-icon is-blue">${renderIcon("bar-chart-3", 18)}</span>
            <span class="stu-kpi-status ${escapeAttr(aggTone)}">${escapeHtml(aggLabel)}</span>
          </div>
          <div class="stu-summary-val">${aggAttPct !== null ? `${aggAttPct}%` : '--'}</div>
          <div class="stu-summary-lbl">Aggregate Attendance</div>
          <small class="stu-summary-sub">${aggAttPct !== null ? '75% eligibility benchmark' : 'Classes have not begun'}</small>
        </div>
        <div class="stu-summary-tile">
          <div class="stu-summary-top">
            <span class="stu-summary-icon is-emerald">${renderIcon("check-circle-2", 18)}</span>
            <span class="stu-kpi-status is-neutral">${attActiveRows.length} Active</span>
          </div>
          <div class="stu-summary-val">${totalConductedCount > 0 ? `${totalAttendedCount}/${totalConductedCount}` : '--'}</div>
          <div class="stu-summary-lbl">Classes Attended</div>
          <small class="stu-summary-sub">${totalConductedCount > 0 ? 'Attended vs conducted' : 'No sessions logged yet'}</small>
        </div>
        <div class="stu-summary-tile">
          <div class="stu-summary-top">
            <span class="stu-summary-icon is-emerald">${renderIcon("award", 18)}</span>
            <span class="stu-kpi-status is-good">&gt;= 75%</span>
          </div>
          <div class="stu-summary-val">${eligibleCount}</div>
          <div class="stu-summary-lbl">Eligible Subjects</div>
          <small class="stu-summary-sub">Of ${attCardsMeta.length} semester subjects</small>
        </div>
        <div class="stu-summary-tile">
          <div class="stu-summary-top">
            <span class="stu-summary-icon ${attentionCount > 0 ? 'is-amber' : 'is-neutral'}">${renderIcon("alert-triangle", 18)}</span>
            <span class="stu-kpi-status ${attentionCount > 0 ? 'is-warn' : 'is-neutral'}">${attentionCount > 0 ? 'Below 75%' : 'On Track'}</span>
          </div>
          <div class="stu-summary-val">${attentionCount}</div>
          <div class="stu-summary-lbl">Needs Attention</div>
          <small class="stu-summary-sub">${notCommencedCount} Not Commenced</small>
        </div>
      </div>

      <section class="panel stu-page-panel">
        <div class="panel-head stu-page-header">
          <div>
            <h3>Subject-Wise Attendance</h3>
            <small class="stu-page-subtitle">Minimum 75% aggregate attendance is mandatory for university examination eligibility • ${escapeHtml(stuPlacement.semester || "1st Semester")}</small>
          </div>
          <div class="stu-header-actions">
            <button type="button" class="ai-analysis-btn ai-analysis-btn-sm" data-action="open-ai-analysis" data-username="${encodeURIComponent(currentUser.username)}" data-analysis-type="attendance">
              ${renderIcon("bar-chart-3", 17)}<span>AI Attendance Analysis</span>
            </button>
          </div>
        </div>

        <div class="stu-legend-bar">
          <span class="attendance-status-chip status-eligible">✓ &gt;= 75% Eligible</span>
          <span class="attendance-status-chip status-warning">⚠ 65–74% Shortage</span>
          <span class="attendance-status-chip status-critical">✕ &lt; 65% Critical</span>
          <span class="attendance-status-chip status-neutral">-- Not Commenced</span>
        </div>

        <div class="table-wrap stu-desktop-table-wrap">
          <table class="stu-data-table">
            <thead>
              <tr>
                <th>Subject Name &amp; Code</th>
                <th style="text-align:center;">Conducted</th>
                <th style="text-align:center;">Attended</th>
                <th style="text-align:center;">Attendance %</th>
                <th style="text-align:center;">Eligibility Status</th>
                <th style="text-align:center;">Criteria Margin</th>
              </tr>
            </thead>
            <tbody>
              ${subjectAttendanceMarkup.map(r => r.rowHtml).join("")}
            </tbody>
          </table>
        </div>

        <div class="stu-att-mobile-cards">
          ${subjectAttendanceMarkup.map(r => r.mobileHtml).join("")}
        </div>
      </section>

      <section class="panel stu-page-panel" style="margin-top:20px;">
        <div class="panel-head stu-page-header">
          <div>
            <h3>Daily Lecture Log</h3>
            <small class="stu-page-subtitle">Select any date row to view individual theory and lab attendance</small>
          </div>
          <span class="badge">${sortedDateKeys.length} ${sortedDateKeys.length === 1 ? "Date" : "Dates"}</span>
        </div>
        ${myLogRows ? `
          <div class="table-wrap">
            <table class="stu-data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Classes Logged</th>
                  <th>Attendance Status</th>
                </tr>
              </thead>
              <tbody>
                ${myLogRows}
              </tbody>
            </table>
          </div>
        ` : `
          <div class="empty-state">No daily attendance sessions recorded yet for ${escapeHtml(stuPlacement.semester || "this semester")}.</div>
        `}
      </section>
    `;
  },
  marks() {
    if (currentUser.role === "admin") {
      return `<section class="panel"><div class="empty-state" style="text-align:center; padding: 40px 20px;"><span style="font-size:42px; display:block; margin-bottom:12px;">${renderIcon("ban", 38)}</span><h4 style="font-size:18px; font-weight:700; color:#334155; margin:0 0 8px;">Access Restricted</h4><p style="font-size:14px; color:#64748b; margin:0;">Marks management is not available in the Admin Portal.</p></div></section>`;
    }
    if (currentUser.role === "faculty") {
      const allFacultySubjects = getFacultyEligibleSubjects(currentUser);
      const subjectObj = subjectById(currentUser.subject) || { name: currentUser.subject || "Subject", icon: "book" };
      const facultySem = getSemesterForSubject(currentUser.subject);
      const facultyYear = getCourseYearForSemester(facultySem);

      const activeClassDivision = getFacultySubjectDivision(currentUser, currentUser.subject);
      const isBothDivisions = !activeClassDivision || activeClassDivision === "Both Divisions" || activeClassDivision === "All Divisions";
      if (!window.facultyMarksDivisionFilter || (!isBothDivisions && window.facultyMarksDivisionFilter !== activeClassDivision)) {
        window.facultyMarksDivisionFilter = isBothDivisions ? "All Divisions" : activeClassDivision;
      }
      const currentMarksDiv = window.facultyMarksDivisionFilter;
      const targetQueryDiv = (currentMarksDiv === "All Divisions" || currentMarksDiv === "Both Divisions") ? activeClassDivision : currentMarksDiv;
      const filteredStudents = getStudentsForSubject(currentUser.subject, targetQueryDiv);

      const config = getSubjectMarksConfig(currentUser.subject);
      const maxI1 = config.maxInternal1 || 20;
      const maxI2 = config.maxInternal2 || 20;
      const maxTotal = maxI1 + maxI2 + 10;

      const rows = filteredStudents.map((s, idx) => {
        const record = getStudentRecord(s.username);
        const marksObj = (record && record.marks && typeof record.marks === "object") ? record.marks : {};
        const m = marksObj[currentUser.subject];
        let i1Val = "";
        let i2Val = "";
        let assignVal = "";

        if (m && typeof m === "object") {
          i1Val = typeof m.internal1 === "number" ? m.internal1 : (m.internal1 ?? "");
          i2Val = typeof m.internal2 === "number" ? m.internal2 : (m.internal2 ?? "");
          assignVal = typeof m.assignment === "number" ? m.assignment : (m.assignment ?? "");
        } else if (typeof m === "number") {
          i1Val = m;
        }

        const i1Num = parseFloat(i1Val);
        const i2Num = parseFloat(i2Val);
        const assignNum = parseFloat(assignVal);

        const countEntered = (!isNaN(i1Num) ? 1 : 0) + (!isNaN(i2Num) ? 1 : 0) + (!isNaN(assignNum) ? 1 : 0);
        let totalPill = `<span id="total-badge-${escapeHtml(s.username)}" class="att-status-pill badge-unmarked">Awaiting Marks</span>`;
        if (countEntered > 0) {
          const tot = (isNaN(i1Num) ? 0 : i1Num) + (isNaN(i2Num) ? 0 : i2Num) + (isNaN(assignNum) ? 0 : assignNum);
          if (countEntered === 3) {
            totalPill = `<span id="total-badge-${escapeHtml(s.username)}" class="att-status-pill badge-p"><strong>${tot}</strong> / ${maxTotal} (Completed)</span>`;
          } else {
            totalPill = `<span id="total-badge-${escapeHtml(s.username)}" class="att-status-pill badge-amber"><strong>${tot}</strong> / ${maxTotal} (Incomplete)</span>`;
          }
        }

        return `
          <tr data-student-row="${escapeHtml(s.username)}">
            <td>${idx + 1}</td>
            <td><strong class="student-name">${escapeHtml(s.name)}</strong></td>
            <td><code class="uucms-code">${escapeHtml(s.username)}</code></td>
            <td><code class="uucms-code">${escapeHtml(s.division || 'Div A')}</code></td>
            <td>
              <input type="number" 
                class="marks-input-field" 
                data-username="${escapeHtml(s.username)}" 
                data-field="internal1" 
                min="0" max="${maxI1}" step="0.5" 
                value="${i1Val}" 
                placeholder="--"
                aria-label="1st Internal Marks for ${escapeHtml(s.name)}"
                style="width: 100px; padding: 6px 10px; border: 1px solid #cbd5e1; border-radius: 6px; font-weight: 600;">
            </td>
            <td>
              <input type="number" 
                class="marks-input-field" 
                data-username="${escapeHtml(s.username)}" 
                data-field="internal2" 
                min="0" max="${maxI2}" step="0.5" 
                value="${i2Val}" 
                placeholder="--"
                aria-label="2nd Internal Marks for ${escapeHtml(s.name)}"
                style="width: 100px; padding: 6px 10px; border: 1px solid #cbd5e1; border-radius: 6px; font-weight: 600;">
            </td>
            <td>
              <input type="number" 
                class="marks-input-field" 
                data-username="${escapeHtml(s.username)}" 
                data-field="assignment" 
                min="0" max="10" step="0.5" 
                value="${assignVal}" 
                placeholder="--"
                aria-label="Assignment Marks for ${escapeHtml(s.name)}"
                style="width: 90px; padding: 6px 10px; border: 1px solid #cbd5e1; border-radius: 6px; font-weight: 600;">
            </td>
            <td>
              ${totalPill}
            </td>
          </tr>
        `;
      }).join("");

      return `
        <section class="panel">
          <div class="panel-head" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
            <div>
              <h3>Subject Internal Exam Max Marks Configuration (${escapeHtml(subjectObj.name)})</h3>
              <small style="color:#64748b; font-weight:600;">Faculty can select whether 1st Internal & 2nd Internal exams are out of 20 or 40 marks for ${escapeHtml(facultySem)} (${escapeHtml(facultyYear)}).</small>
            </div>
            <div class="active-class-badge" style="display:inline-flex; align-items:center; gap:6px; background:#dbeafe; color:#1e40af; padding:6px 14px; border-radius:8px; font-weight:700; font-size:13px;">
              <span>${renderIcon("bar-chart-3", 18)}</span> Active Class: ${escapeHtml(subjectObj.name)} — ${escapeHtml(facultySem)} (${escapeHtml(facultyYear)})
            </div>
          </div>
          <form id="maxMarksConfigForm" style="display:flex; gap:16px; align-items:flex-end; flex-wrap:wrap; background:#f8fafc; padding:14px 18px; border-radius:10px; border:1px solid #e2e8f0; margin-bottom:16px;">
            <div>
              <label for="maxInternal1Select" style="font-size:12px; font-weight:700; color:#475569; display:block; margin-bottom:4px;">1st Internal Max Marks</label>
              <select id="maxInternal1Select" class="filter-select" style="width:140px;">
                <option value="20" ${maxI1 === 20 ? "selected" : ""}>Out of 20</option>
                <option value="40" ${maxI1 === 40 ? "selected" : ""}>Out of 40</option>
              </select>
            </div>
            <div>
              <label for="maxInternal2Select" style="font-size:12px; font-weight:700; color:#475569; display:block; margin-bottom:4px;">2nd Internal Max Marks</label>
              <select id="maxInternal2Select" class="filter-select" style="width:140px;">
                <option value="20" ${maxI2 === 20 ? "selected" : ""}>Out of 20</option>
                <option value="40" ${maxI2 === 40 ? "selected" : ""}>Out of 40</option>
              </select>
            </div>
            <div>
              <label for="maxAssignmentDisplay" style="font-size:12px; font-weight:700; color:#475569; display:block; margin-bottom:4px;">Assignment Max Marks</label>
              <input id="maxAssignmentDisplay" type="text" value="Out of 10 (Fixed)" disabled class="filter-select" style="width:150px; background:#f1f5f9; cursor:not-allowed;">
            </div>
            <div>
              <button type="submit" class="secondary-btn" style="padding:10px 18px; font-size:13px; font-weight:700;">${renderIcon("settings", 18)} Update Max Marks</button>
            </div>
          </form>
        </section>

        <section class="panel" style="margin-top:20px;">
          <div class="panel-head" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
            <div>
              <h3>Student Marks Entry Table (${escapeHtml(subjectObj.name)})</h3>
              <small style="color:#64748b; font-weight:600;">${escapeHtml(facultySem)} (${escapeHtml(facultyYear)}) • Enter marks directly in the table below</small>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
              ${isBothDivisions ? `
                <div style="display:inline-flex; align-items:center; gap:6px;">
                  <label for="marksDivisionFilter" style="font-size:12px; font-weight:700; color:#475569;">Division:</label>
                  <select id="marksDivisionFilter" class="filter-select" style="width:130px; padding:4px 8px; font-size:12px;">
                    <option value="All Divisions" ${currentMarksDiv === "All Divisions" ? "selected" : ""}>All Divisions</option>
                    ${getFacultyAllowedDivisionsForSubject(currentUser, currentUser.subject, facultyYear).divisions.map(d => `<option value="${escapeAttr(d)}" ${currentMarksDiv === d ? "selected" : ""}>${escapeHtml(d)}</option>`).join("")}
                  </select>
                </div>
              ` : `
                <span class="badge" style="background:#e0f2fe; color:#0369a1; font-weight:700;">Division: ${escapeHtml(activeClassDivision)}</span>
              `}
            </div>
          </div>

          <!-- Unsaved Marks Changes Indicator -->
          <div id="marksUnsavedWarning" class="marks-unsaved-bar" style="display:none;" role="alert">
            <span>${renderIcon("alert-triangle", 16)}</span>
            <span><strong>Unsaved Changes:</strong> You have modified marks in this sheet. Click "Save Marks Batch" below to record.</span>
          </div>

          ${filteredStudents.length ? `
            <form id="marksBatchForm">
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Student Name</th>
                      <th>Username</th>
                      <th>Division</th>
                      <th>1st Internal (/${maxI1})</th>
                      <th>2nd Internal (/${maxI2})</th>
                      <th>Assignment (/10)</th>
                      <th>Total Real Marks (/${maxTotal})</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${rows}
                  </tbody>
                </table>
              </div>
              <div style="margin-top:14px; display:flex; gap:12px; align-items:center;">
                <button class="primary-btn" type="submit"><span>${renderIcon("save", 18)} Save Marks Batch</span><span class="arrow">→</span></button>
                <p id="marksBatchMessage" class="message" role="status" aria-live="polite"></p>
              </div>
            </form>
          ` : `
            <div class="empty-state" style="text-align:center; padding: 40px 20px;">
              <p style="font-size:15px; color:#64748b; margin:0;">No students enrolled for ${escapeHtml(subjectObj.name)} in ${escapeHtml(currentMarksDiv)}.</p>
            </div>
          `}
        </section>
      `;
    }

    // Student View
    const _marksHydrationHtml = typeof renderStudentAcademicHydrationBannerHtml === "function"
      ? renderStudentAcademicHydrationBannerHtml("marks")
      : "";
    if (_marksHydrationHtml && shouldBlockEmptyStudentAcademicView()) {
      return `${getStudentPlacementPendingBannerMarkup(currentUser)}${_marksHydrationHtml}`;
    }
    const record = getStudentRecord(currentUser.username);
    const studentSubjects = getSubjectsForStudent(currentUser);
    const stuPlacement = getEffectiveStudentDisplayPlacement(currentUser);

    const marksEntries = studentSubjects.map((s, idx) => {
      const m = record.marks[s.id];
      const cie = computeCieMarkSummary(m, s.id);
      return { s, idx, cie };
    });

    const postedEntries = marksEntries.filter(e => e.cie.hasMarks);
    const postedCount = postedEntries.length;
    const awaitingCount = Math.max(0, studentSubjects.length - postedCount);
    const pctEntries = postedEntries.filter(e => typeof e.cie.pct === "number");
    const avgMarksPct = pctEntries.length
      ? Math.round(pctEntries.reduce((sum, e) => sum + e.cie.pct, 0) / pctEntries.length)
      : null;

    const studentMarkViews = marksEntries.map(({ s, idx, cie }) => {
      const { i1Val, i2Val, assignVal, m1Max, m2Max, assignMax, totMax, hasMarks, total: tot, pct } = cie;

      const renderCompCell = (val, max) => {
        if (val === null || val === undefined) {
          return `<span class="stu-mark-chip is-unposted">Not Posted</span>`;
        }
        return `<span class="stu-mark-chip is-posted"><b>${val}</b> / ${max}</span>`;
      };

      const i1Cell = renderCompCell(i1Val, m1Max);
      const i2Cell = renderCompCell(i2Val, m2Max);
      const assignCell = renderCompCell(assignVal, assignMax);

      let totalCell = `<span class="stu-total-pill is-unposted">--</span>`;
      let statusCell = `<span class="stu-eval-pill is-unposted">Awaiting Marks</span>`;

      if (hasMarks) {
        totalCell = `<span class="stu-total-pill is-posted"><b>${tot}</b> / ${totMax}</span>`;
        if (pct >= 85) {
          statusCell = `<span class="marks-tier-badge tier-excellent">Posted • ${pct}%</span>`;
        } else if (pct >= 70) {
          statusCell = `<span class="marks-tier-badge tier-good">Posted • ${pct}%</span>`;
        } else if (pct >= 50) {
          statusCell = `<span class="marks-tier-badge tier-satisfactory">Posted • ${pct}%</span>`;
        } else {
          statusCell = `<span class="marks-tier-badge tier-warning">Posted • ${pct}%</span>`;
        }
      }

      return {
        rowHtml: `
          <tr>
            <td style="color:#64748b; font-weight:600;">${idx + 1}</td>
            <td>
              <div class="stu-subj-cell">
                <strong>${escapeHtml(s.name)}</strong>
                <small>${escapeHtml(s.short)} • ${escapeHtml(s.credits || 3)} Credits</small>
              </div>
            </td>
            <td class="stu-center-cell">${i1Cell}</td>
            <td class="stu-center-cell">${i2Cell}</td>
            <td class="stu-center-cell">${assignCell}</td>
            <td class="stu-center-cell">${totalCell}</td>
            <td class="stu-center-cell">${statusCell}</td>
          </tr>
        `,
        mobileHtml: `
          <article class="stu-mobile-stat-card ${hasMarks ? 'is-info' : 'is-neutral'}">
            <div class="stu-mobile-card-top">
              <div>
                <strong>${escapeHtml(s.name)}</strong>
                <small>${escapeHtml(s.short)} • ${escapeHtml(s.credits || 3)} Credits</small>
              </div>
              ${totalCell}
            </div>
            <div class="stu-mobile-comp-grid">
              <div><small>1st Internal (/${m1Max})</small><div>${i1Cell}</div></div>
              <div><small>2nd Internal (/${m2Max})</small><div>${i2Cell}</div></div>
              <div><small>Assignment (/${assignMax})</small><div>${assignCell}</div></div>
            </div>
            <div class="stu-mobile-card-foot">${statusCell}</div>
          </article>
        `
      };
    });

    return `
      ${getStudentPlacementPendingBannerMarkup(currentUser)}
      <div class="stu-summary-strip cols-3">
        <div class="stu-summary-tile">
          <div class="stu-summary-top">
            <span class="stu-summary-icon is-blue">${renderIcon("trending-up", 18)}</span>
            <span class="stu-kpi-status ${postedCount > 0 ? 'is-info' : 'is-neutral'}">${postedCount > 0 ? 'Marks Posted' : 'Awaiting Marks'}</span>
          </div>
          <div class="stu-summary-val">${avgMarksPct !== null ? `${avgMarksPct}%` : '--'}</div>
          <div class="stu-summary-lbl">Average Internal Score</div>
          <small class="stu-summary-sub">${postedCount > 0 ? 'Across posted subjects' : 'Not Posted yet'}</small>
        </div>
        <div class="stu-summary-tile">
          <div class="stu-summary-top">
            <span class="stu-summary-icon is-emerald">${renderIcon("check-circle-2", 18)}</span>
            <span class="stu-kpi-status is-neutral">${studentSubjects.length} Total</span>
          </div>
          <div class="stu-summary-val">${postedCount} / ${studentSubjects.length}</div>
          <div class="stu-summary-lbl">Subjects Posted</div>
          <small class="stu-summary-sub">Verified by subject faculty</small>
        </div>
        <div class="stu-summary-tile">
          <div class="stu-summary-top">
            <span class="stu-summary-icon is-amber">${renderIcon("hourglass", 18)}</span>
            <span class="stu-kpi-status is-neutral">Pending Faculty</span>
          </div>
          <div class="stu-summary-val">${awaitingCount}</div>
          <div class="stu-summary-lbl">Awaiting Marks</div>
          <small class="stu-summary-sub">${awaitingCount > 0 ? 'Shows -- / Not Posted' : 'All subjects posted'}</small>
        </div>
      </div>

      <section class="panel stu-page-panel">
        <div class="panel-head stu-page-header">
          <div>
            <h3>Internal Marks Statement</h3>
            <small class="stu-page-subtitle">Subject-wise internal assessment breakdown • ${escapeHtml(stuPlacement.semester || '1st Semester')} (${escapeHtml(stuPlacement.division || 'Div A')})</small>
          </div>
          <div class="stu-header-actions">
            <button type="button" class="ai-analysis-btn ai-analysis-btn-sm" data-action="open-ai-analysis" data-username="${encodeURIComponent(currentUser.username)}" data-analysis-type="marks">
              ${renderIcon("trending-up", 17)}<span>AI Marks Analysis</span>
            </button>
            <span class="stu-meta-pill">${escapeHtml(stuPlacement.division || 'Div A')} • Statement</span>
          </div>
        </div>

        <div class="stu-info-callout">
          <p class="stu-callout-desc" style="display:flex; align-items:flex-start; gap:8px;">
            <span style="flex-shrink:0; margin-top:2px; color:#1d4ed8;">${renderIcon("info", 16)}</span>
            <span><strong>Internal Assessment Only:</strong> Displays verified 1st Internal, 2nd Internal, and Assignment marks. Unposted entries remain <strong>Not Posted</strong> / <strong>--</strong> / <strong>Awaiting Marks</strong> without placeholder zeros.</span>
          </p>
        </div>

        <div class="table-wrap stu-desktop-table-wrap">
          <table class="stu-data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Subject Name</th>
                <th style="text-align:center;">1st Internal</th>
                <th style="text-align:center;">2nd Internal</th>
                <th style="text-align:center;">Assignment</th>
                <th style="text-align:center;">Total Marks</th>
                <th style="text-align:center;">Status</th>
              </tr>
            </thead>
            <tbody>
              ${studentMarkViews.length ? studentMarkViews.map(v => v.rowHtml).join("") : `<tr><td colspan="7" style="text-align:center;">No marks available.</td></tr>`}
            </tbody>
          </table>
        </div>

        <div class="stu-marks-mobile-cards">
          ${studentMarkViews.length ? studentMarkViews.map(v => v.mobileHtml).join("") : `<div class="empty-state">No marks available.</div>`}
        </div>
      </section>
    `;
  },
  assignments() {
    if (currentUser.role === "faculty") {
      const allFacultySubjects = getFacultyEligibleSubjects(currentUser);
      const subjectObj = subjectById(currentUser.subject) || { name: currentUser.subject || "Subject", icon: "book" };
      const activeClassDivision = getFacultySubjectDivision(currentUser, currentUser.subject);
      const targetStudents = getStudentsForSubject(currentUser.subject, activeClassDivision);
      const subjectAssignments = getSubjectAssignments(currentUser.subject);
      let list = subjectAssignments;
      if (assignmentFilterDivision && assignmentFilterDivision !== "All Divisions") {
        list = list.filter(a => {
          const aDiv = a.targetDivision || "All Divisions";
          if (aDiv === assignmentFilterDivision || aDiv === "All Divisions") return true;
          const st = (USERS.student || []).find(u => String(u.username).toLowerCase() === String(a.student).toLowerCase());
          const div = st ? (st.division || "Div A") : "Div A";
          return div === assignmentFilterDivision;
        });
      }

      const qInitial = (assignmentSearchQuery || "").trim().toLowerCase();
      let initialVisibleCount = 0;
      list.forEach(a => {
        const st = (USERS.student || []).find(u => String(u.username).toLowerCase() === String(a.student).toLowerCase());
        const studentName = st ? st.name.toLowerCase() : "";
        const studentUsername = String(a.student).toLowerCase();
        const title = String(a.title || "").toLowerCase();
        const matches = !qInitial || studentName.includes(qInitial) || studentUsername.includes(qInitial) || title.includes(qInitial);
        if (matches) initialVisibleCount++;
      });

      const facultySem = getSemesterForSubject(currentUser.subject);
      const facultyYear = getCourseYearForSemester(facultySem);
      const asgnAllowedMeta = getFacultyAllowedDivisionsForSubject(currentUser, currentUser.subject, facultyYear);
      const canSelectAssignDiv = asgnAllowedMeta.divisions.length > 1;
      const defaultAssignTargetDiv = asgnAllowedMeta.isUniversal ? "All Divisions" : (asgnAllowedMeta.divisions[0] || activeClassDivision || "");

      return `<section class="panel">
        <div class="panel-head" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
          <div>
            <h3 style="margin:0;">Assignments</h3>
            <small style="color:#64748b; font-weight:600;">Active Class: <strong>${escapeHtml(subjectObj.name)}</strong> • ${escapeHtml(facultySem)} (${escapeHtml(facultyYear)}) • Assigned: <strong>${escapeHtml(activeClassDivision || 'Assigned Divisions')}</strong></small>
          </div>
          <div style="display:flex; align-items:center; gap:10px;">
            <span class="badge" style="background:#eef2ff; color:#4338ca; border:1px solid #c7d2fe; font-weight:700; padding:6px 12px;">Active Class: ${escapeHtml(subjectObj.name)} — ${escapeHtml(facultySem)} (${escapeHtml(facultyYear)})</span>
            <span class="badge">Faculty Input</span>
          </div>
        </div>
        <form id="assignmentForm" class="entry-form" style="display:flex; flex-direction:column; gap:16px;">
        <input type="hidden" id="assignmentTargetSubject" value="${escapeHtml(currentUser.subject)}">

        <div style="margin-bottom:4px;">
          ${canSelectAssignDiv ? `
            <label for="assignmentTargetDivision" style="display:block; margin-bottom:6px; font-weight:700; color:#334155; font-size:13px;">Target Division (${escapeHtml(facultyYear)})</label>
            <div class="input-wrap">
              <select id="assignmentTargetDivision" class="filter-select" style="width:100%; padding:8px 12px; font-size:13px; font-weight:600;">
                ${asgnAllowedMeta.isUniversal ? `<option value="All Divisions">All Assigned Divisions (${escapeHtml(asgnAllowedMeta.divisions.join(" & "))})</option>` : ''}
                ${asgnAllowedMeta.divisions.map(d => `<option value="${escapeAttr(d)}">${escapeHtml(d)}</option>`).join("")}
              </select>
            </div>
          ` : `
            <span style="display:block; margin-bottom:6px; font-weight:700; color:#334155; font-size:13px;">Target Division (${escapeHtml(facultyYear)})</span>
            <input type="hidden" id="assignmentTargetDivision" value="${escapeAttr(defaultAssignTargetDiv)}">
            <div class="badge" style="background:#e0f2fe; color:#0369a1; font-weight:700; padding:6px 12px;">Scoped to ${escapeHtml(defaultAssignTargetDiv || "No Division Assigned")}</div>
          `}
        </div>

        <div style="margin-bottom:4px;">
          <label for="assignmentTitle" style="display:block; margin-bottom:6px; font-weight:700; color:#334155; font-size:13px;">Assignment Title</label>
          <div class="input-wrap"><input id="assignmentTitle" type="text" required placeholder="Enter assignment title (e.g. Unit 1 Assignment)"></div>
        </div>

        <div style="margin-bottom:4px;">
          <label for="assignmentDescription" style="display:block; margin-bottom:6px; font-weight:700; color:#334155; font-size:13px;">Details / Description (Text)</label>
          <div class="input-wrap"><textarea id="assignmentDescription" rows="3" placeholder="Enter assignment instructions, guidelines, or questions..." style="width: 100%; height: 97px; resize: vertical;"></textarea></div>
        </div>

        <div style="margin-bottom:4px;">
          <label for="assignmentDocFile" style="display:block; margin-bottom:6px; font-weight:700; color:#334155; font-size:13px;">Attach Document File (Optional — PDF, PNG, JPG, JPEG, WEBP, max 2 MB)</label>
          <div class="input-wrap"><input id="assignmentDocFile" type="file" accept="${escapeAttr(CLIENT_SUPPORTED_ATTACHMENT_ACCEPT)}" style="padding:6px; font-size:13px;"></div>
        </div>

        <div style="margin-bottom:4px;">
          <label for="assignmentDue" style="display:block; margin-bottom:6px; font-weight:700; color:#334155; font-size:13px;">Submission Date</label>
          <div class="input-wrap"><input id="assignmentDue" type="date" required></div>
        </div>

        <div style="margin-top:6px;">
          <button class="primary-btn" type="submit"><span>Add Assignment</span><span class="arrow">→</span></button>
        </div>
        <p id="assignmentMessage" class="message" role="status" aria-live="polite"></p></form>
        
        <div class="panel-head" style="margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 20px;">
          <div>
            <h3>Student Assignment Status Sheet</h3>
            <small style="color:#64748b;">Manage student assignment submission statuses for ${escapeHtml(subjectObj.name)}</small>
          </div>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <div class="assignment-search-box">
              <span class="assignment-search-icon" aria-hidden="true">${renderIcon("search", 16)}</span>
              <input id="assignmentStudentSearch" type="text" class="assignment-search-input" aria-label="Search student name or username" placeholder="Search student name or USN..." value="${escapeHtml(assignmentSearchQuery || '')}">
              <button type="button" id="clearAssignmentSearch" class="assignment-search-clear" title="Clear search" aria-label="Clear search" style="${assignmentSearchQuery ? 'display:inline-block;' : 'display:none;'}">✕</button>
            </div>
            <div style="display:flex; align-items:center; gap:6px;">
              <label for="assignmentDivisionFilter" style="font-size:13px; font-weight:600; color:#475569;">Filter Division:</label>
              <select id="assignmentDivisionFilter" class="filter-select" style="padding: 4px 10px; font-size:13px; font-weight:600;">
                <option value="All Divisions" ${assignmentFilterDivision === "All Divisions" ? "selected" : ""}>All Divisions</option>
                ${asgnAllowedMeta.divisions.map(d => `<option value="${escapeAttr(d)}" ${assignmentFilterDivision === d ? "selected" : ""}>${escapeHtml(d)}</option>`).join("")}
              </select>
            </div>
            <span id="assignmentRecordCount" class="table-count-badge">${qInitial ? initialVisibleCount : list.length} Records</span>
            ${list.length ? `<button type="button" id="btnClearAllAssignments" class="btn-clear-all" title="Clear assignment status records">${renderIcon("trash-2", 18)} Clear All</button>` : ''}
          </div>
        </div>

        ${list.length ? `
          <div class="table-wrap compact-status-sheet" style="margin-top: 12px;">
            <table class="att-table compact-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Student Name</th>
                  <th>Username</th>
                  <th>Division</th>
                  <th>Assignment Title</th>
                  <th>Submission Date</th>
                  <th>Submitted Date</th>
                  <th style="text-align:center;">Status Control</th>
                  <th style="text-align:center;">Action</th>
                </tr>
              </thead>
              <tbody>
                ${list.map((a, idx) => {
        const globalIdx = subjectAssignments.indexOf(a);
        const st = (USERS.student || []).find(u => String(u.username).toLowerCase() === String(a.student).toLowerCase());
        const studentName = st ? st.name : a.student;
        const studentDiv = st ? (st.division || "Div A") : "Div A";
        const formattedDue = formatDateDDOrdinalMonth(a.due);
        const formattedSubmitted = a.status === "Submitted"
          ? (a.submittedDate ? formatDateDDOrdinalMonth(a.submittedDate) : "Submitted")
          : `<span style="color:#94a3b8;">Not Submitted</span>`;
        const hasAttachments = !!a.fileData;
        const matches = !qInitial || studentName.toLowerCase().includes(qInitial) || String(a.student).toLowerCase().includes(qInitial) || String(a.title || "").toLowerCase().includes(qInitial);

        return `
                    <tr class="assignment-table-row" data-student-name="${escapeHtml(studentName || '')}" data-student-username="${escapeHtml(a.student || '')}" data-assignment-title="${escapeHtml(a.title || '')}" style="${matches ? '' : 'display:none;'}">
                      <td style="font-size:11px; text-align:center;">${idx + 1}</td>
                      <td><strong class="student-name">${escapeHtml(studentName)}</strong></td>
                      <td><code class="uucms-code" style="font-weight:700; font-size:12px; color:#0f172a;">${escapeHtml(a.student)}</code></td>
                      <td><span class="chip-sm" style="background:#f1f5f9; color:#475569; padding:0px 5px; border-radius:4px; font-weight:600; font-size:10.5px;">${escapeHtml(studentDiv)}</span></td>
                      <td><span style="color:#475569; font-size:11px; font-weight:400;">${escapeHtml(a.title)}</span></td>
                      <td style="font-size:11px;">${formattedDue}</td>
                      <td style="font-size:11px;">${formattedSubmitted}</td>
                      <td style="text-align:center;">
                        <div class="pa-toggle-group" style="justify-content:center; gap: 4px;">
                          <button type="button" class="btn-assign-status btn-pend ${a.status === "Pending" ? "active" : ""} btn-faculty-set-status" data-assign-index="${globalIdx}" data-student="${escapeHtml(a.student)}" data-title="${encodeURIComponent(a.title || '')}" data-due="${escapeHtml(a.due)}" data-status="Pending" title="Set Pending">Pending</button>
                          <button type="button" class="btn-assign-status btn-sub ${a.status === "Submitted" ? "active" : ""} btn-faculty-set-status" data-assign-index="${globalIdx}" data-student="${escapeHtml(a.student)}" data-title="${encodeURIComponent(a.title || '')}" data-due="${escapeHtml(a.due)}" data-status="Submitted" title="Set Submitted">Submitted</button>
                        </div>
                      </td>
                      <td style="text-align:center;">
                        <button type="button" class="btn-assign-status btn-del btn-delete-assignment" data-assign-index="${globalIdx}" data-student="${escapeHtml(a.student)}" data-title="${encodeURIComponent(a.title || '')}" data-due="${escapeHtml(a.due)}" title="Delete Record">${renderIcon("trash-2", 18)} Delete</button>
                      </td>
                    </tr>
                  `;
      }).join("")}
                <tr id="assignmentNoResultsRow" style="${(initialVisibleCount === 0 && list.length > 0) ? '' : 'display:none;'}">
                  <td colspan="9" style="text-align:center; padding: 16px; color: #64748b;">
                    ${renderIcon("search", 16)} No student records found matching your search.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        ` : `
          <div class="empty-state" style="text-align:center; padding: 30px 20px;">
            <p style="font-size:15px; color:#64748b; margin:0;">No assignments entered for this subject yet.</p>
          </div>
        `}
      </section>`;
    }
    const _assignHydrationHtml = typeof renderStudentAcademicHydrationBannerHtml === "function"
      ? renderStudentAcademicHydrationBannerHtml("assignments")
      : "";
    if (_assignHydrationHtml && shouldBlockEmptyStudentAcademicView()) {
      return `${getStudentPlacementPendingBannerMarkup(currentUser)}${_assignHydrationHtml}`;
    }
    const list = getStudentAssignments(currentUser.username);
    const pendingCount = list.filter(a => String((a && a.status) || "Pending").trim().toLowerCase() !== "submitted").length;
    const submittedCount = Math.max(0, list.length - pendingCount);
    const isGraduatedArchive = (String(currentUser.status || "active").trim().toLowerCase() || "active") === "graduated";
    const assignSubjects = getSubjectsForStudent(currentUser);
    return `${getStudentPlacementPendingBannerMarkup(currentUser)}
    <div class="stu-summary-strip cols-3">
      <div class="stu-summary-tile">
        <div class="stu-summary-top">
          <span class="stu-summary-icon is-amber">${renderIcon("hourglass", 18)}</span>
          <span class="stu-kpi-status ${pendingCount > 0 ? 'is-warn' : 'is-neutral'}">${pendingCount > 0 ? 'Action Required' : 'Clear'}</span>
        </div>
        <div class="stu-summary-val">${pendingCount}</div>
        <div class="stu-summary-lbl">Pending Assignments</div>
        <small class="stu-summary-sub">Awaiting submission</small>
      </div>
      <div class="stu-summary-tile">
        <div class="stu-summary-top">
          <span class="stu-summary-icon is-emerald">${renderIcon("check-circle-2", 18)}</span>
          <span class="stu-kpi-status is-good">Completed</span>
        </div>
        <div class="stu-summary-val">${submittedCount}</div>
        <div class="stu-summary-lbl">Submitted</div>
        <small class="stu-summary-sub">Marked submitted</small>
      </div>
      <div class="stu-summary-tile">
        <div class="stu-summary-top">
          <span class="stu-summary-icon is-blue">${renderIcon("file-edit", 18)}</span>
          <span class="stu-kpi-status is-neutral">${isGraduatedArchive ? 'Read-Only' : 'Semester'}</span>
        </div>
        <div class="stu-summary-val">${list.length}</div>
        <div class="stu-summary-lbl">Total Assigned</div>
        <small class="stu-summary-sub">Across enrolled courses</small>
      </div>
    </div>

    <section class="panel stu-page-panel">
      <div class="panel-head stu-page-header">
        <div>
          <h3>Assignments</h3>
          <small class="stu-page-subtitle">Review briefs, download faculty attachments, and track submission deadlines</small>
        </div>
        <div class="stu-header-actions">
          <span class="stu-meta-pill">${isGraduatedArchive ? "Archive Read-Only" : "Active Semester"}</span>
        </div>
      </div>

      ${list.length ? `
        <div class="stu-assign-toolbar">
          <div class="stu-filter-tabs" role="group" aria-label="Filter assignments by status">
            <button type="button" class="stu-filter-tab is-active" data-stu-assign-filter="all" aria-pressed="true">All (${list.length})</button>
            <button type="button" class="stu-filter-tab" data-stu-assign-filter="pending" aria-pressed="false">Pending (${pendingCount})</button>
            <button type="button" class="stu-filter-tab" data-stu-assign-filter="submitted" aria-pressed="false">Submitted (${submittedCount})</button>
          </div>
          <div class="stu-filter-box">
            <label for="stuAssignSubjectFilter">Subject:</label>
            <select id="stuAssignSubjectFilter" class="filter-select">
              <option value="all">All Subjects</option>
              ${assignSubjects.map(s => `<option value="${escapeAttr(s.id)}">${escapeHtml(s.short)} (${escapeHtml(s.name)})</option>`).join("")}
            </select>
          </div>
        </div>
      ` : ""}

      <div class="assignment-list stu-assign-list" id="studentAssignmentList">${list.length ? list.map(a => {
      const s = subjectById(a.subject);
      const hasAttachments = !!a.fileData;
      const formattedDue = formatDateDDOrdinalMonth(a.due);
      const isSub = a.status === "Submitted";
      const submittedTag = (isSub && a.submittedDate) ? `<span class="stu-assign-submitted-at">${renderIcon("check-circle-2", 14)} Submitted on ${escapeHtml(formatDateDDOrdinalMonth(a.submittedDate))}</span>` : "";
      const actionCtrl = isGraduatedArchive
        ? `<span class="chip-sm stu-readonly-chip">Read-Only Archive</span>`
        : `<button type="button" class="btn-student-toggle-status stu-assign-btn ${isSub ? 'is-revert' : 'is-submit'}" data-student="${escapeHtml(currentUser.username)}" data-title="${encodeURIComponent(a.title || '')}" data-subject="${escapeHtml(a.subject || '')}" data-due="${escapeHtml(a.due || '')}" data-next-status="${isSub ? 'Pending' : 'Submitted'}">${isSub ? `${renderIcon("corner-down-left", 15)}<span>Revert to Pending</span>` : `${renderIcon("check-circle-2", 15)}<span>Mark as Submitted</span>`}</button>`;
      return `<article class="assignment stu-assign-card ${isSub ? 'is-submitted' : 'is-pending'}" data-assign-status="${isSub ? 'submitted' : 'pending'}" data-assign-subject="${escapeAttr(a.subject || '')}">
        <div class="assignment-icon stu-assign-icon">${renderIcon(s && s.icon ? s.icon : 'file-edit', 20)}</div>
        <div class="assignment-main stu-assign-body">
          <div class="stu-assign-top-meta">
            <span class="stu-subject-pill-tag">${escapeHtml(s ? (s.short || s.name) : 'Subject')}</span>
            <span class="stu-kpi-status ${isSub ? 'is-good' : 'is-warn'}">${isSub ? "✓ Submitted" : "Pending"}</span>
          </div>
          <h4>${escapeHtml(a.title)}</h4>
          ${a.description ? `<p class="stu-assign-desc">${escapeHtml(a.description)}</p>` : ''}
          <div class="stu-assign-footer">
            <span class="stu-assign-due">${renderIcon("calendar", 14)} Due: <b>${escapeHtml(formattedDue)}</b></span>
            ${submittedTag}
          </div>
        </div>
        <div class="stu-assign-actions">
          ${hasAttachments && a.fileData ? `<a href="${sanitizeDownloadUrl(a.fileData)}" download="${escapeHtml(a.fileName || 'Assignment_Document')}" class="btn-doc-download stu-doc-btn">${renderIcon("download", 15)}<span>${escapeHtml(a.fileName || 'Download Brief')}</span></a>` : ''}
          ${actionCtrl}
        </div>
      </article>`;
    }).join("") : `<div class="empty-state">No assignments assigned to you yet.</div>`}</div>
      <div id="stuAssignFilteredEmpty" class="empty-state hidden" style="margin-top:12px;">No assignments match the selected filter.</div>
    </section>`;
  },
  notes() {
    const isFaculty = currentUser.role === "faculty";
    const isStudent = currentUser.role === "student";

    if (isFaculty) {
      const allFacultySubjects = getFacultyEligibleSubjects(currentUser);
      const facultySub = subjectById(currentUser.subject);
      const subjectName = facultySub ? facultySub.name : (currentUser.subject || "Subject");
      const subjectShort = facultySub ? facultySub.short : (currentUser.subject || "Subject");
      const subjectIcon = facultySub && facultySub.icon ? facultySub.icon : "book-open";

      const allFacultySubIds = allFacultySubjects.map(s => s.id);
      const activeNotesYear = getActiveOperationalAcademicYear();
      const facultyNotes = (ACADEMIC.notes || []).filter(n => {
        if (!n) return false;
        if (activeNotesYear && n.academicYear && !(typeof areAcademicYearsEqual === "function" ? areAcademicYearsEqual(n.academicYear, activeNotesYear) : n.academicYear === activeNotesYear)) return false;
        return n.uploadedBy === currentUser.username ||
          allFacultySubIds.includes(n.subject) ||
          n.subject === currentUser.subject;
      });

      const facultySem = getSemesterForSubject(currentUser.subject);
      const facultyYear = getCourseYearForSemester(facultySem);
      const activeClassDivision = getFacultySubjectDivision(currentUser, currentUser.subject);
      const notesAllowedMeta = getFacultyAllowedDivisionsForSubject(currentUser, currentUser.subject, facultyYear);
      const canSelectNotesDiv = notesAllowedMeta.divisions.length > 1;
      const defaultNotesDiv = notesAllowedMeta.isUniversal ? "All Divisions" : (notesAllowedMeta.divisions[0] || activeClassDivision || "");

      return `<section class="panel">
        <div class="panel-head" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div>
            <h3 style="margin:0;">Subject Notes & Study Materials</h3>
            <small style="color:#64748b; font-weight:600;">Active Class: <strong>${escapeHtml(subjectName)}</strong> • ${escapeHtml(facultySem)} (${escapeHtml(facultyYear)}) • Assigned: <strong>${escapeHtml(activeClassDivision || 'Assigned Divisions')}</strong></small>
          </div>
          <div style="display:flex; align-items:center; gap:10px;">
            <span class="badge" style="background:#e0f2fe; color:#0369a1; padding:6px 12px; font-weight:700;">Active Class: ${escapeHtml(subjectName)} — ${escapeHtml(facultySem)} (${escapeHtml(facultyYear)})</span>
            <span class="badge" style="background:#e0f2fe; color:#0369a1; padding:6px 12px; font-weight:700;">Faculty Portal</span>
          </div>
        </div>

        <form id="notesUploadForm" class="entry-form" style="background:#f8fafc; border:1px solid #e2e8f0; padding:18px; border-radius:12px; margin-bottom:24px;">
          <input type="hidden" id="notesTargetSubject" value="${escapeHtml(currentUser.subject)}">
          <h4 style="margin:0 0 14px 0; color:#1e293b; display:flex; align-items:center; gap:6px;"><span>${renderIcon("upload", 18)}</span> Share New Study Notes</h4>
          
          <label for="notesTitle" style="font-weight:700; color:#334155;">1. Note Title / Topic</label>
          <div class="input-wrap" style="margin-bottom:14px;">
            <span class="input-icon">${renderIcon("file-edit", 18)}</span>
            <input id="notesTitle" type="text" required placeholder="e.g. Module 1 Notes - Data Structures & Algorithms">
          </div>

          <div style="margin-bottom:14px;">
            ${canSelectNotesDiv ? `
              <label for="notesDivision" style="font-weight:700; color:#334155; display:block; margin-bottom:6px;">2. Target Division (${escapeHtml(facultyYear)})</label>
              <div class="input-wrap">
                <select id="notesDivision" class="filter-select" style="width:100%; padding:8px 12px; font-size:13px; font-weight:600;">
                  ${notesAllowedMeta.isUniversal ? `<option value="All Divisions">All Assigned Divisions (${escapeHtml(notesAllowedMeta.divisions.join(" & "))})</option>` : ''}
                  ${notesAllowedMeta.divisions.map(d => `<option value="${escapeAttr(d)}">${escapeHtml(d)}</option>`).join("")}
                </select>
              </div>
            ` : `
              <span style="font-weight:700; color:#334155; display:block; margin-bottom:6px;">2. Target Division (${escapeHtml(facultyYear)})</span>
              <input type="hidden" id="notesDivision" value="${escapeAttr(defaultNotesDiv)}">
              <span class="badge" style="background:#e0f2fe; color:#0369a1; font-weight:700; padding:6px 12px;">Scoped to ${escapeHtml(defaultNotesDiv || "No Division Assigned")}</span>
            `}
          </div>

          <div style="margin-bottom:16px;">
            <label for="notesFile" style="font-weight:700; color:#334155; display:block; margin-bottom:6px;">3. Attach Document (PDF, PNG, JPG, JPEG, WEBP — max 2 MB)</label>
            <div class="input-wrap">
              <input id="notesFile" type="file" accept="${escapeAttr(CLIENT_SUPPORTED_ATTACHMENT_ACCEPT)}" style="padding:6px; font-size:13px; width:100%;">
            </div>
          </div>

          <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
            <button id="btnUploadNotes" class="primary-btn" type="button" style="height:38px; padding:0 22px; font-weight:700;">
              <span>${renderIcon("upload", 18)} Upload & Share Notes</span>
            </button>
            <p id="notesMessage" class="message" role="status" aria-live="polite" style="margin:0; font-weight:600;"></p>
          </div>
        </form>

        <h4 style="margin:0 0 14px 0; color:#1e293b; display:flex; align-items:center; gap:6px;"><span>${renderIcon("book-open", 18)}</span> Shared Notes History (${facultyNotes.length})</h4>
        <div class="assignment-list">
          ${facultyNotes.length ? facultyNotes.map(n => {
        const hasFile = !!n.fileData;
        const sub = subjectById(n.subject) || { name: n.subject, icon: "book-open" };
        return `<article class="assignment" style="border-left:4px solid #0284c7;">
              <div class="assignment-icon">${renderIcon(sub.icon || 'book-open', 21)}</div>
              <div class="assignment-main">
                <b style="font-size:15px; color:#1e293b;">${escapeHtml(n.title)}</b>
                ${hasFile ? `<div class="assignment-attachments" style="margin-top:6px;"><a href="${sanitizeDownloadUrl(n.fileData)}" download="${escapeHtml(n.fileName || 'Study_Notes')}" class="btn-doc-download" style="display:inline-flex; align-items:center; gap:6px; background:#f0f9ff; border:1px solid #7dd3fc; color:#0369a1; padding:6px 14px; border-radius:6px; font-weight:700; text-decoration:none; font-size:13px;"><span style="font-size:14px;">${renderIcon("file-text", 18)}</span> Download ${escapeHtml(n.fileName || 'Notes Document')}</a></div>` : ''}
                <small style="margin-top:6px; color:#64748b; display:block;">
                  ${escapeHtml(sub.name)} • Target: <strong>${escapeHtml(n.division || 'All Divisions')}</strong> • Uploaded on ${escapeHtml(n.date || 'Today')}
                </small>
              </div>
              <button type="button" class="btn-delete-note" data-note-id="${escapeHtml(n.id)}" style="background:#fee2e2; color:#991b1b; border:1px solid #fca5a5; padding:6px 12px; border-radius:6px; font-size:12px; font-weight:700; cursor:pointer;" title="Delete this note">${renderIcon("trash-2", 18)} Delete</button>
            </article>`;
      }).join("") : `<div class="empty-state">No notes shared for your assigned subjects yet. Upload notes using the form above.</div>`}
        </div>
      </section>`;
    }

    // Student view
    const _notesHydrationHtml = typeof renderStudentAcademicHydrationBannerHtml === "function"
      ? renderStudentAcademicHydrationBannerHtml("notes")
      : "";
    if (_notesHydrationHtml && shouldBlockEmptyStudentAcademicView()) {
      return `${getStudentPlacementPendingBannerMarkup(currentUser)}${_notesHydrationHtml}`;
    }
    const studentUser = currentUser;
    const studentSubjects = getSubjectsForStudent(studentUser);
    const allNotes = getRelevantNotesForUser(studentUser);
    const unreadNotesCount = getUnreadNotesCount();
    const coveredSubjectsCount = new Set(allNotes.map(n => n.subject || "general")).size;

    return `${getStudentPlacementPendingBannerMarkup(studentUser)}
    <div class="stu-summary-strip cols-3">
      <div class="stu-summary-tile">
        <div class="stu-summary-top">
          <span class="stu-summary-icon is-blue">${renderIcon("book-open", 18)}</span>
          <span class="stu-kpi-status is-info">Library</span>
        </div>
        <div class="stu-summary-val">${allNotes.length}</div>
        <div class="stu-summary-lbl">Study Materials</div>
        <small class="stu-summary-sub">Verified faculty uploads</small>
      </div>
      <div class="stu-summary-tile">
        <div class="stu-summary-top">
          <span class="stu-summary-icon is-emerald">${renderIcon("layers", 18)}</span>
          <span class="stu-kpi-status is-neutral">${studentSubjects.length} Enrolled</span>
        </div>
        <div class="stu-summary-val">${coveredSubjectsCount}</div>
        <div class="stu-summary-lbl">Subjects Covered</div>
        <small class="stu-summary-sub">With uploaded notes</small>
      </div>
      <div class="stu-summary-tile">
        <div class="stu-summary-top">
          <span class="stu-summary-icon ${unreadNotesCount > 0 ? 'is-amber' : 'is-neutral'}">${renderIcon("sparkles", 18)}</span>
          <span class="stu-kpi-status ${unreadNotesCount > 0 ? 'is-warn' : 'is-good'}">${unreadNotesCount > 0 ? 'Unread' : 'Up to Date'}</span>
        </div>
        <div class="stu-summary-val">${unreadNotesCount}</div>
        <div class="stu-summary-lbl">New Since Last Visit</div>
        <small class="stu-summary-sub">${unreadNotesCount > 0 ? 'Highlighted below' : 'All notes viewed'}</small>
      </div>
    </div>

    <section class="panel stu-page-panel">
      <div class="panel-head stu-page-header">
        <div>
          <h3>Study Notes Library</h3>
          <small class="stu-page-subtitle">Search, filter by course, and download lecture notes uploaded by faculty</small>
        </div>
        <div class="stu-header-actions">
          ${unreadNotesCount > 0 ? `<span class="stu-new-pill">${unreadNotesCount} New Material${unreadNotesCount === 1 ? '' : 's'}</span>` : ''}
          <span class="stu-meta-pill">${allNotes.length} Material${allNotes.length === 1 ? '' : 's'}</span>
        </div>
      </div>

      <div class="assignment-controls-wrap stu-notes-toolbar">
        <div class="stu-search-box stu-search-with-icon">
          <span class="stu-search-ico" aria-hidden="true">${renderIcon("search", 16)}</span>
          <input id="notesSearchInput" type="text" placeholder="Search notes by topic, module, or title..." aria-label="Search study notes">
        </div>
        <div class="stu-filter-box">
          <label for="notesSubjectFilter">Subject:</label>
          <select id="notesSubjectFilter" class="filter-select">
            <option value="All Subjects">All Subjects</option>
            ${studentSubjects.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.short)} (${escapeHtml(s.name)})</option>`).join("")}
          </select>
        </div>
      </div>

      <div class="assignment-list stu-notes-grid" id="studentNotesContainer">
        ${allNotes.length ? allNotes.map((n, noteIdx) => {
      const sub = subjectById(n.subject) || { name: n.subject || "General", short: n.subject || "General", icon: "book-open" };
      const hasFile = !!n.fileData;
      const isNewNote = noteIdx < unreadNotesCount;
      return `<article class="assignment note-card-item stu-note-card ${isNewNote ? 'is-unread' : ''}" data-title="${escapeHtml(n.title || '')}" data-subject="${escapeHtml(n.subject || '')}">
            <div class="stu-note-head">
              <div class="stu-note-badges">
                <span class="stu-subject-pill-tag">${escapeHtml(sub.short)}</span>
                <span class="stu-div-pill">${escapeHtml(n.division || 'All Divisions')}</span>
                ${isNewNote ? `<span class="stu-new-badge">NEW</span>` : ''}
              </div>
              <span class="stu-note-icon" aria-hidden="true">${renderIcon(sub.icon || 'book-open', 18)}</span>
            </div>
            <h4 class="stu-note-title">${escapeHtml(n.title)}</h4>
            <p class="stu-note-meta">
              <span>${renderIcon("user", 13)} Prof. ${escapeHtml(n.uploadedByName || 'Faculty')}</span>
              <span>${renderIcon("calendar", 13)} ${escapeHtml(n.date || 'Recently')}</span>
            </p>
            <div class="stu-note-foot">
              ${hasFile
                ? `<a href="${sanitizeDownloadUrl(n.fileData)}" download="${escapeHtml(n.fileName || 'Study_Notes')}" class="btn-doc-download stu-doc-btn">${renderIcon("download", 15)}<span>${escapeHtml(n.fileName || 'Download Notes')}</span></a>`
                : `<span class="stu-muted-note">Reference note (no file attached)</span>`}
            </div>
          </article>`;
    }).join("") : `<div class="empty-state" style="grid-column: 1 / -1;">No study notes uploaded for your subjects yet.</div>`}
      </div>
    </section>`;
  },
  timetable() {
    const isFaculty = currentUser.role === "faculty";
    const isStudent = currentUser.role === "student";
    const isAdmin = currentUser.role === "admin";
    const canEditRole = isAdmin || isFaculty;
    const allFacultySubjects = isFaculty ? getFacultyEligibleSubjects(currentUser) : [];

    let displaySemester = activeTimetableSemester;
    let displayDivision = activeTimetableDivision;

    if (isStudent) {
      const stuPlacement = getEffectiveStudentDisplayPlacement(currentUser);
      displaySemester = stuPlacement.semester || "1st Semester";
      displayDivision = stuPlacement.division || "Div A";
      activeTimetableSemester = displaySemester;
      activeTimetableDivision = displayDivision;
    } else if (isFaculty) {
      if (!displaySemester) {
        displaySemester = currentUser.subject
          ? getSemesterForSubject(currentUser.subject)
          : ((allFacultySubjects[0] && (allFacultySubjects[0].semester || getSemesterForSubject(allFacultySubjects[0].id))) || "1st Semester");
        activeTimetableSemester = displaySemester;
      }
      const availableForSem = typeof getAvailableDivisions === "function"
        ? getAvailableDivisions(getCourseYearForSemester(displaySemester))
        : ["Div A", "Div B"];
      if (!displayDivision || !availableForSem.includes(displayDivision)) {
        displayDivision = resolveClientTimetableDefaultDivision(displaySemester);
        activeTimetableDivision = displayDivision;
      }
    } else { // admin
      if (!displaySemester) {
        displaySemester = "1st Semester";
        activeTimetableSemester = displaySemester;
      }
      if (!displayDivision) {
        displayDivision = "Div A";
        activeTimetableDivision = displayDivision;
      }
    }

    if (!currentTimetableDoc || currentTimetableDoc.semester !== displaySemester || currentTimetableDoc.division !== displayDivision) {
      currentTimetableDoc = createDefaultTimetableDoc(displaySemester, displayDivision);
    }

    const doc = currentTimetableDoc;
    const canEdit = canEditRole && isTimetableEditMode && !timetableLoadError;

    if (isFaculty && allFacultySubjects.length === 0) {
      return `<section class="panel">
        <div class="empty-state" style="padding:45px 20px; text-align:center; background:#ffffff; border-radius:16px; border:1px solid #e2e8f0; margin-top:14px;">
          <div style="font-size:36px; margin-bottom:10px;">${renderIcon("clipboard-list", 18)}</div>
          <h3 style="margin:0 0 6px 0; color:#1e293b; font-size:16px; font-weight:700;">No Assigned Subjects</h3>
          <p style="margin:0; color:#64748b; font-size:13px;">You have not been assigned any teaching subjects yet. Please contact the administrator to configure your subject assignments.</p>
        </div>
      </section>`;
    }

    if (timetableActiveViewMode === "faculty-subject") {
      const groupedBySubject = {};
      (facultySubjectViewData || []).forEach(item => {
        if (!groupedBySubject[item.subject]) {
          groupedBySubject[item.subject] = {
            subject: item.subject,
            semester: item.semester,
            slots: []
          };
        }
        groupedBySubject[item.subject].slots.push(item);
      });

      const subjectKeys = Object.keys(groupedBySubject);

      return `<section class="panel">
        <div class="panel-head" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
          <div style="display:flex; align-items:center; gap:8px;">
            <h3 style="margin:0; white-space:nowrap; display:flex; align-items:center; gap:8px;">
              Faculty Subject Schedule
              <span class="badge" style="background:#eaf2ff; color:#1459d9; font-size:11px;">Aggregated</span>
            </h3>
          </div>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <div style="display:inline-flex; background:#f1f5f9; padding:2px; border-radius:8px; gap:2px;">
              <button type="button" id="btnSwitchGridView" class="timetable-btn" style="height:28px; padding:0 12px; font-size:11.5px;">${renderIcon("bar-chart-3", 18)} Grid View</button>
              <button type="button" id="btnSwitchFacultyView" class="timetable-btn timetable-btn-primary" style="height:28px; padding:0 12px; font-size:11.5px;">${renderIcon("clipboard-list", 18)} Faculty Subject View</button>
            </div>
          </div>
        </div>

        <div style="margin-top:16px;">
          ${subjectKeys.length === 0 ? `
            <div class="empty-state" style="padding:45px 20px; text-align:center; background:#ffffff; border-radius:16px; border:1px solid #e2e8f0;">
              <div style="font-size:36px; margin-bottom:10px;">${renderIcon("clipboard-list", 18)}</div>
              <h3 style="margin:0 0 6px 0; color:#1e293b; font-size:16px; font-weight:700;">No Scheduled Lectures Found</h3>
              <p style="margin:0; color:#64748b; font-size:13px;">No timetable slots have been scheduled for your assigned subjects yet across divisions.</p>
            </div>
          ` : `
            <div class="faculty-subject-view-grid" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 290px), 1fr)); gap:16px;">
              ${subjectKeys.map(subKey => {
                const group = groupedBySubject[subKey];
                const allDivs = Array.from(new Set(group.slots.flatMap(s => s.divisions || []))).sort();
                const divBadgeText = allDivs.join(" + ");

                return `
                  <div class="card" style="border:1px solid #cbd8f0; border-radius:12px; padding:16px; background:#ffffff; box-shadow:0 1px 3px rgba(0,0,0,0.05);">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:12px;">
                      <div>
                        <h4 style="margin:0 0 4px 0; font-size:16px; font-weight:800; color:#0A2540;">${escapeHtml(group.subject)}</h4>
                        <span class="badge" style="background:#f1f5f9; color:#475569; font-size:11px; font-weight:700;">${escapeHtml(group.semester || 'All Semesters')}</span>
                      </div>
                      <span class="division-badge-pill" title="Taught across: ${escapeHtml(divBadgeText)}">
                        ${escapeHtml(divBadgeText || 'All Divisions')}
                      </span>
                    </div>

                    <div style="font-size:12px; font-weight:700; color:#64748b; margin-bottom:8px;">
                      Weekly Lecture Timings (${group.slots.length} ${group.slots.length === 1 ? 'Slot' : 'Slots'}):
                    </div>

                    <div class="table-wrap">
                      <table style="width:100%; border-collapse:collapse; font-size:12px;">
                        <thead>
                        <tr style="background:#f8fafc; border-bottom:1px solid #e2e8f0; text-align:left;">
                          <th style="padding:6px 8px; color:#475569;">Day</th>
                          <th style="padding:6px 8px; color:#475569;">Timing</th>
                          <th style="padding:6px 8px; color:#475569;">Divisions</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${group.slots.map(slot => `
                          <tr style="border-bottom:1px solid #f1f5f9;">
                            <td style="padding:6px 8px; font-weight:700; color:#0A2540;">${escapeHtml(slot.day)}</td>
                            <td style="padding:6px 8px; color:#334155;">${escapeHtml(slot.time)}</td>
                            <td style="padding:6px 8px;">
                              <span class="division-badge-pill" style="font-size:10.5px; padding:2px 8px;">
                                ${escapeHtml(slot.divisionLabel || (slot.divisions ? slot.divisions.join(" + ") : ''))}
                              </span>
                            </td>
                          </tr>
                        `).join("")}
                      </tbody>
                    </table>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          `}
        </div>
      </section>`;
    }

    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const currentDayName = dayNames[new Date().getDay()];
    const todayTargetLabel = currentDayName === "Sunday" ? "Monday" : currentDayName;

    const activeFilter = activeTimetableDayFilter || "all";
    let visibleDays = doc.days || [];
    if (!canEdit && activeFilter !== "all") {
      if (activeFilter === "today") {
        visibleDays = (doc.days || []).filter(d => d.label.toLowerCase() === todayTargetLabel.toLowerCase());
      } else {
        visibleDays = (doc.days || []).filter(d => d.label.toLowerCase() === activeFilter.toLowerCase());
      }
      if (!visibleDays.length) visibleDays = doc.days || [];
    }

    return `<section class="panel ${isStudent ? "stu-page-panel stu-timetable-panel" : ""}">
      <div class="panel-head ${isStudent ? "stu-page-header" : ""}" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
        <div style="min-width:0; max-width:100%;">
          <h3 style="margin:0; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            ${isStudent ? "Weekly Class Timetable" : "Daily Timetable"}
          </h3>
          ${isStudent ? `<small class="stu-page-subtitle">Schedule for ${escapeHtml(displayDivision)} • ${escapeHtml(displaySemester)} • AY ${escapeHtml((doc && doc.academicYear) || window.activeInstitutionalAcademicYear || "Current")}</small>` : ''}
        </div>
        <div class="timetable-panel-header-controls" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; white-space:nowrap;">
          ${canEditRole ? `
            <div style="display:inline-flex; background:#f1f5f9; padding:2px; border-radius:8px; gap:2px; flex-wrap:wrap;">
              <button type="button" id="btnSwitchGridView" class="timetable-btn timetable-btn-primary" style="height:28px; padding:0 12px; font-size:11.5px;">${renderIcon("bar-chart-3", 18)} Grid View</button>
              <button type="button" id="btnSwitchFacultyView" class="timetable-btn" style="height:28px; padding:0 12px; font-size:11.5px;">${renderIcon("clipboard-list", 18)} Faculty Subject View</button>
            </div>

            <div style="display:flex; align-items:center; gap:6px;">
              <label for="timetableSemesterSelect" style="font-size:12px; font-weight:700; color:#475569;">Semester:</label>
              <select id="timetableSemesterSelect" class="filter-select" style="padding:4px 10px; font-size:12px; font-weight:700; border-radius:8px;">
                <option value="1st Semester" ${displaySemester === "1st Semester" ? "selected" : ""}>1st Semester</option>
                <option value="2nd Semester" ${displaySemester === "2nd Semester" ? "selected" : ""}>2nd Semester</option>
                <option value="3rd Semester" ${displaySemester === "3rd Semester" ? "selected" : ""}>3rd Semester</option>
                <option value="4th Semester" ${displaySemester === "4th Semester" ? "selected" : ""}>4th Semester</option>
                <option value="5th Semester" ${displaySemester === "5th Semester" ? "selected" : ""}>5th Semester</option>
                <option value="6th Semester" ${displaySemester === "6th Semester" ? "selected" : ""}>6th Semester</option>
              </select>
            </div>

            <div style="display:flex; align-items:center; gap:6px;">
              <label for="timetableDivisionSelect" style="font-size:12px; font-weight:700; color:#475569;">Division:</label>
              <select id="timetableDivisionSelect" class="filter-select" style="padding:4px 10px; font-size:12px; font-weight:700; border-radius:8px;">
                ${renderDivisionSelectOptions(displayDivision, false, "All Divisions", getCourseYearForSemester(displaySemester))}
              </select>
            </div>
          ` : `
            <span class="stu-meta-pill">
              ${escapeHtml(displayDivision)} • ${escapeHtml(displaySemester)}
            </span>
          `}

          <button id="btnDownloadTimetable" type="button" class="btn-download-timetable stu-tt-download-btn" title="Download Timetable PDF">
            ${renderIcon("download", 16)}<span>Download PDF</span>
          </button>

          ${canEditRole ? `
            ${!isTimetableEditMode ? `
              ${!timetableLoadError ? `
                <button id="btnEditTimetableMode" type="button" class="primary-btn timetable-edit-btn" style="width:auto !important; min-width:60px; height:30px; padding:0 12px; font-size:12px; font-weight:700; white-space:nowrap; margin-top:0;">
                  <span>${renderIcon("pen-square", 18)} Edit</span>
                </button>
              ` : ''}
            ` : `
              <button id="btnCancelTimetableEdit" type="button" class="primary-btn timetable-edit-btn" style="width:auto !important; min-width:65px; height:30px; padding:0 12px; font-size:12px; font-weight:700; background:#64748b; white-space:nowrap; margin-top:0;">
                <span>Cancel</span>
              </button>
              <button id="btnSaveTimetable" type="button" class="primary-btn timetable-edit-btn" style="width:auto !important; min-width:65px; height:30px; padding:0 12px; font-size:12px; font-weight:700; white-space:nowrap; margin-top:0;">
                <span>${renderIcon("save", 18)} Save</span>
              </button>
            `}
          ` : ''}
        </div>
      </div>

      ${isFaculty && allFacultySubjects.length > 1 ? `
        <div class="faculty-timetable-class-pills" style="display:flex; align-items:center; gap:8px; margin: 12px 0 16px 0; flex-wrap:wrap; background:#f8fafc; padding:10px 14px; border-radius:10px; border:1px solid #e2e8f0;">
          <span style="font-size:12px; font-weight:700; color:#64748b;">Quick Semester Switch:</span>
          ${allFacultySubjects.map(s => {
            const sSem = s.semester || getSemesterForSubject(s.id);
            const isCurrent = (displaySemester === sSem);
            return `<button type="button" data-action="switch-timetable-semester" data-semester="${escapeHtml(sSem)}" data-subject-id="${escapeAttr(s.id)}" class="btn-sem-pill" style="padding:5px 12px; font-size:12px; font-weight:700; border-radius:6px; border:1px solid ${isCurrent ? '#1459d9' : '#cbd5e1'}; background:${isCurrent ? '#1459d9' : '#ffffff'}; color:${isCurrent ? '#ffffff' : '#334155'}; cursor:pointer; transition:all 0.2s;">${renderIcon(s && s.icon ? s.icon : "book-open", 16)} ${escapeHtml(s.short || s.name)} (${escapeHtml(sSem)})</button>`;
          }).join("")}
        </div>
      ` : ''}

      ${timetableLoadError ? `
        <div id="timetableLoadErrorBanner" class="empty-state" style="padding:28px 20px; text-align:center; background:#fff1f2; border:1px solid #fecdd3; border-radius:14px; margin-top:14px;">
          <h3 style="margin:0 0 6px 0; color:#be123c; font-size:16px; font-weight:700;">Timetable Unavailable</h3>
          <p style="margin:0; color:#881337; font-size:13px;">${escapeHtml(timetableLoadError)}</p>
        </div>
      ` : `
      <div class="timetable-builder-container" style="margin-top:14px;">
        ${!canEdit ? `
          <div class="timetable-day-filter-bar">
            <span class="day-filter-label">${renderIcon("calendar", 16)} Schedule Filter:</span>
            <div class="day-filter-buttons">
              <button type="button" class="btn-day-tab ${activeFilter === 'all' ? 'active' : ''}" data-day="all">Full Week</button>
              <button type="button" class="btn-day-tab ${activeFilter === 'today' ? 'active' : ''}" data-day="today">
                Today (${currentDayName === 'Sunday' ? 'Sun • Mon View' : currentDayName.slice(0, 3)})
              </button>
              ${(doc.days || []).map(d => `
                <button type="button" class="btn-day-tab ${activeFilter === d.label ? 'active' : ''}" data-day="${escapeAttr(d.label)}">
                  ${escapeHtml(d.label.slice(0, 3))}
                </button>
              `).join("")}
            </div>
          </div>
        ` : ''}

        ${canEdit ? `
          <div class="timetable-toolbar-wrapper">
            <!-- 1. Merge Cells -->
            <div class="timetable-tb-group">
              <button type="button" id="tbBtnMerge" class="timetable-btn" title="Merge Selected Cells" aria-label="Merge Selected Cells">⊞ Merge Cells</button>
            </div>

            <!-- 2. Bold -->
            <div class="timetable-tb-group">
              <button type="button" id="tbBtnBold" class="timetable-btn" title="Toggle Bold" aria-label="Toggle Bold"><b>B</b></button>
            </div>

            <!-- 3. Font Family (allowlist) -->
            <div class="timetable-tb-group">
              <select id="tbSelectFontFamily" class="timetable-select" title="Font Family" aria-label="Font Family">
                <option value="DM Sans" selected>DM Sans</option>
                <option value="Sora">Sora</option>
                <option value="Arial">Arial</option>
                <option value="Inter">Inter</option>
                <option value="Roboto">Roboto</option>
                <option value="Times New Roman">Times New Roman</option>
                <option value="Georgia">Georgia</option>
                <option value="Courier New">Courier New</option>
              </select>
            </div>

            <!-- 4. Font Size (allowlist) -->
            <div class="timetable-tb-group">
              <select id="tbSelectFontSize" class="timetable-select" title="Font Size" aria-label="Font Size">
                <option value="11px">11px</option>
                <option value="12px">12px</option>
                <option value="13px" selected>13px</option>
                <option value="14px">14px</option>
                <option value="16px">16px</option>
                <option value="18px">18px</option>
              </select>
            </div>

            <!-- 5. Dynamic Time Slot Structural Action -->
            <div class="timetable-tb-group" style="margin-left:auto;">
              <button type="button" id="btnAddTimeRow" class="timetable-btn timetable-btn-primary" title="Add Time Slot Row" aria-label="Add Time Slot Row">+ Add Time Slot</button>
            </div>

            <datalist id="eligibleSubjectsList">
              ${(isFaculty ? allFacultySubjects : ((ACADEMIC && Array.isArray(ACADEMIC.subjects) && ACADEMIC.subjects.length) ? ACADEMIC.subjects : (typeof SUBJECTS !== "undefined" ? SUBJECTS : []))).map(s => {
                const sName = typeof s === 'object' ? (s.name || s.id) : s;
                return `<option value="${escapeHtml(sName)}">`;
              }).join("")}
            </datalist>
          </div>
        ` : ''}

        <div class="timetable-matrix-wrap">
          <table class="timetable-matrix-table">
            <thead>
              <tr>
                <th class="time-col-header" style="width:130px; text-align:center;">Timing</th>
                ${visibleDays.map(d => {
                  const isTodayCol = d.label.toLowerCase() === currentDayName.toLowerCase();
                  return `
                    <th class="${isTodayCol ? 'timetable-today-header' : ''}" style="min-width:130px; text-align:center;">
                      ${escapeHtml(d.label)}${isTodayCol ? `<span class="timetable-today-badge">Today</span>` : ''}
                    </th>
                  `;
                }).join("")}
              </tr>
            </thead>
            <tbody>
              ${(doc.timeSlots || []).map(slot => {
                return `
                  <tr>
                    <td class="time-col" style="text-align:center; vertical-align:middle;">
                      ${canEdit ? `
                        <div style="display:flex; align-items:center; justify-content:center; gap:4px;">
                          <input type="text" class="timetable-time-inline-edit" data-slot-idx="${slot.slotIndex}" value="${escapeHtml(slot.label)}" aria-label="Time slot ${slot.slotIndex + 1} label">
                          <button type="button" class="btn-delete-row" data-slot-idx="${slot.slotIndex}" title="Delete Time Slot Row" aria-label="Delete time slot row ${escapeAttr(slot.label)}">✕</button>
                        </div>
                      ` : `
                        <span class="matrix-time-chip">${escapeHtml(slot.label)}</span>
                      `}
                    </td>
                    ${visibleDays.map(d => {
                      const cell = getTimetableCell(doc, d.dayIndex, slot.slotIndex);
                      if (cell && cell.mergedInto) {
                        return ''; // Spanned by origin
                      }
                      const isSelected = selectedTimetableCells.some(c => c.dayIndex === d.dayIndex && c.slotIndex === slot.slotIndex);
                      const isTodayCol = d.label.toLowerCase() === currentDayName.toLowerCase();
                      const rSpan = (cell && cell.rowSpan) || 1;
                      const cSpan = (cell && cell.colSpan) || 1;
                      const isBold = cell && cell.bold;
                      const fFam = (cell && cell.fontFamily) || "DM Sans";
                      const fSz = (cell && cell.fontSize) || "13px";
                      const tAl = (cell && cell.textAlign) || "center";
                      const subText = (cell && cell.subject) || "";

                      if (canEdit) {
                        return `
                          <td rowspan="${rSpan}" colspan="${cSpan}" class="grid-cell ${isSelected ? 'selected' : ''}" data-day-idx="${d.dayIndex}" data-slot-idx="${slot.slotIndex}" style="font-weight:${isBold ? 'bold' : 'normal'}; font-family:${escapeHtml(fFam)}; font-size:${escapeHtml(fSz)}; text-align:${escapeHtml(tAl)}; cursor:pointer; vertical-align:middle;">
                            <input type="text" list="eligibleSubjectsList" class="direct-cell-input" data-day-idx="${d.dayIndex}" data-slot-idx="${slot.slotIndex}" value="${escapeHtml(subText)}" placeholder="Subject..." aria-label="${escapeAttr(d.label)} ${escapeAttr(slot.label)} subject" style="font-weight:${isBold ? 'bold' : 'normal'}; font-family:${escapeHtml(fFam)}; font-size:${escapeHtml(fSz)}; text-align:${escapeHtml(tAl)}; width:100%; border:none; background:transparent; outline:none;">
                          </td>
                        `;
                      } else {
                        const sObj = subText ? (subjectById(subText) || (ACADEMIC && ACADEMIC.subjects ? ACADEMIC.subjects.find(s => s.name.toLowerCase() === subText.toLowerCase() || s.short.toLowerCase() === subText.toLowerCase()) : null)) : null;
                        const isLab = sObj ? (sObj.name.toLowerCase().includes("lab") || sObj.id.toLowerCase().includes("lab")) : subText.toLowerCase().includes("lab");
                        const facList = sObj ? getFacultyForSubject(sObj.id, displayDivision) : [];
                        const facNames = facList.map(f => f.name).join(", ");

                        return `
                          <td rowspan="${rSpan}" colspan="${cSpan}" class="grid-cell ${isTodayCol ? 'timetable-today-cell' : ''}" style="font-weight:${isBold ? 'bold' : 'normal'}; font-family:${escapeHtml(fFam)}; font-size:${escapeHtml(fSz)}; text-align:${escapeHtml(tAl)}; padding:8px 6px; vertical-align:middle;">
                            ${subText ? `
                              <div class="timetable-cell-content">
                                <span class="matrix-subject-chip" style="font-weight:${isBold ? 'bold' : 'normal'}; font-family:${escapeHtml(fFam)}; font-size:${escapeHtml(fSz)}; text-align:${escapeHtml(tAl)};">
                                  ${escapeHtml(subText)}
                                </span>
                                ${isLab ? `<span class="timetable-slot-type lab" title="Practical Laboratory Session">Lab</span>` : ''}
                                ${facNames ? `<span class="timetable-slot-faculty" title="Faculty: ${escapeHtml(facNames)}">${renderIcon("user", 12)} ${escapeHtml(facNames)}</span>` : ''}
                              </div>
                            ` : '<span style="color:#94a3b8;">-</span>'}
                          </td>
                        `;
                      }
                    }).join("")}
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>

        ${canEdit ? `
          <div class="timetable-grid-footer" style="display:flex; justify-content:center; align-items:center; flex-direction:column; gap:8px; margin-top:16px;">
            <p id="timetableSaveMsg" class="message" style="margin:0;"></p>
          </div>
        ` : (isStudent ? `
          <div class="stu-tt-mobile-agenda">
            ${visibleDays.map(d => {
              const isTodayCol = d.label.toLowerCase() === currentDayName.toLowerCase();
              const dayItems = (doc.timeSlots || []).map(slot => {
                const cell = getTimetableCell(doc, d.dayIndex, slot.slotIndex);
                const subText = (cell && cell.subject) ? String(cell.subject).trim() : "";
                if (!subText || (cell && cell.mergedInto)) return "";
                const sObj = subjectById(subText) || (ACADEMIC && ACADEMIC.subjects ? ACADEMIC.subjects.find(s => s.name.toLowerCase() === subText.toLowerCase() || s.short.toLowerCase() === subText.toLowerCase()) : null);
                const isLab = sObj ? (sObj.name.toLowerCase().includes("lab") || sObj.id.toLowerCase().includes("lab")) : subText.toLowerCase().includes("lab");
                const facList = sObj ? getFacultyForSubject(sObj.id, displayDivision) : [];
                const facNames = facList.map(f => f.name).join(", ");
                return `<div class="stu-tt-agenda-slot">
                  <span class="stu-tt-slot-time">${escapeHtml(slot.label)}</span>
                  <div class="stu-tt-slot-info">
                    <strong>${escapeHtml(subText)}</strong>
                    ${facNames ? `<small>${renderIcon("user", 12)} ${escapeHtml(facNames)}</small>` : ''}
                  </div>
                  <span class="stu-tt-slot-type ${isLab ? 'is-lab' : 'is-theory'}">${isLab ? 'Lab' : 'Lecture'}</span>
                </div>`;
              }).filter(Boolean).join("");
              return `<article class="stu-tt-agenda-day ${isTodayCol ? 'is-today' : ''}">
                <div class="stu-tt-day-head">
                  <h4>${escapeHtml(d.label)}</h4>
                  ${isTodayCol ? '<span class="stu-new-badge">TODAY</span>' : ''}
                </div>
                <div class="stu-tt-agenda-list">
                  ${dayItems || '<div class="stu-muted-note">No scheduled lectures for this day.</div>'}
                </div>
              </article>`;
            }).join("")}
          </div>
        ` : '')}
      </div>
      `}
    </section>`;
  },
  students() {
    const allStudents = USERS.student || [];
    const studentCount = allStudents.length;
    const conflictCount = allStudents.filter(s => s.placementState === "student_modified_pending_review").length;
    const gradCount = allStudents.filter(s => String(s.status || "active").toLowerCase() === "graduated").length;
    const activeFilter = adminStudentStatusFilter || "all";
    return `<section class="panel">
      <div class="panel-head" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div>
          <h3>Student Management</h3>
          <span class="badge">${studentCount} Registered Students</span>
        </div>
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <button type="button" class="secondary-btn" data-navigate="progression" style="padding:6px 12px; font-size:12px; font-weight:700; margin:0; cursor:pointer;">
            <span>${renderIcon("trending-up", 18)} ${currentUser?.isHeadAdmin ? "Advancement &amp; Graduation" : "Lifecycle &amp; Graduation"}</span>
          </button>
          <button type="button" class="secondary-btn" data-refresh-admin-users="student" data-action="refresh-admin-users" data-role="student" style="padding:6px 12px; font-size:12px; font-weight:700; margin:0; cursor:pointer;" title="Refresh list from server">
            <span>${renderIcon("rotate-cw", 18)} Refresh List</span>
          </button>
          <button type="button" class="primary-btn" data-action="open-signup" data-role="student" style="padding:6px 14px; font-size:12px; font-weight:700; margin:0; cursor:pointer;">
            <span>+ Register Student</span>
          </button>
        </div>
      </div>
      ${getAdminNoticeMarkup()}
      <div class="cs-r4d-toolbar">
        <div class="cs-r4d-filter-row" role="tablist" aria-label="Filter students by lifecycle state">
          <button type="button" class="cs-r4d-filter-pill ${activeFilter === "all" ? "active" : ""}" data-student-status-filter="all" role="tab" aria-selected="${activeFilter === "all"}">All (${studentCount})</button>
          <button type="button" class="cs-r4d-filter-pill ${activeFilter === "active" ? "active" : ""}" data-student-status-filter="active" role="tab" aria-selected="${activeFilter === "active"}">Active</button>
          <button type="button" class="cs-r4d-filter-pill ${activeFilter === "graduated" ? "active" : ""}" data-student-status-filter="graduated" role="tab" aria-selected="${activeFilter === "graduated"}">Graduated (${gradCount})</button>
          <button type="button" class="cs-r4d-filter-pill ${activeFilter === "conflict" ? "active" : ""}" data-student-status-filter="conflict" role="tab" aria-selected="${activeFilter === "conflict"}">Conflicts (${conflictCount})</button>
          <button type="button" class="cs-r4d-filter-pill ${activeFilter === "archived" ? "active" : ""}" data-student-status-filter="archived" role="tab" aria-selected="${activeFilter === "archived"}">Non-Active</button>
        </div>
        <div class="admin-search-wrap" style="margin:0;"><input type="search" data-user-search="student" placeholder="Search students by name, username, or division" aria-label="Search students"></div>
      </div>
      <div class="table-wrap"><table><thead><tr><th>Name</th><th>Username</th><th style="text-align:center !important;">Official Division</th><th>Official Placement</th><th style="text-align:center !important;">Lifecycle &amp; Alignment</th><th style="text-align:center !important;">Action</th></tr></thead><tbody>${allStudents.map(s => {
      const op = s.officialPlacement && s.officialPlacement.semester ? s.officialPlacement : null;
      const studentDiv = (op && op.division) || s.division || "Div A";
      const studentSem = (op && op.semester) || s.semester || "1st Semester";
      const studentYear = (op && op.courseYear) || s.courseYear || (studentSem === "3rd Semester" || studentSem === "4th Semester" ? "2nd Year" : (studentSem === "5th Semester" || studentSem === "6th Semester" ? "3rd Year" : "1st Year"));
      const stuStatus = String(s.status || "active").trim().toLowerCase() || "active";
      const stuStatusLabel = stuStatus.charAt(0).toUpperCase() + stuStatus.slice(1);
      const stuStatusClass = stuStatus === "active" ? "good" : (stuStatus === "suspended" ? "bad" : "warn");
      const pState = s.placementState || "legacy_verification_required";
      const alignBadge = pState === "aligned"
        ? `<span class="chip-sm" style="background:#dcfce7; color:#15803d;">Aligned</span>`
        : (pState === "student_modified_pending_review"
            ? `<span class="chip-sm" style="background:#fef3c7; color:#92400e;">Self-Edit Conflict</span>`
            : `<span class="chip-sm" style="background:#f1f5f9; color:#475569;">Unverified Legacy</span>`);
      return `<tr data-user-row="student" data-user-name="${escapeHtml(s.name)}" data-user-username="${escapeHtml(s.username)}" data-user-division="${escapeHtml(studentDiv)}" data-user-status="${escapeHtml(stuStatus)}" data-placement-state="${escapeHtml(pState)}"><td><strong>${escapeHtml(s.name)}</strong>${s.admissionYear ? `<small>Cohort: ${escapeHtml(s.admissionYear)}</small>` : ""}</td><td><code>${escapeHtml(s.username)}</code></td><td style="text-align:center !important;">${escapeHtml(studentDiv)}</td><td><div>${escapeHtml(studentYear)} - ${escapeHtml(studentSem)}</div>${op && op.academicYear ? `<small>AY: ${escapeHtml(op.academicYear)}</small>` : `<small>Not verified officially</small>`}</td><td style="text-align:center !important;"><div style="display:flex; flex-direction:column; gap:4px; align-items:center;"><span class="status ${stuStatusClass}">${escapeHtml(stuStatusLabel)}</span>${alignBadge}</div></td><td class="admin-actions" style="text-align:center !important; vertical-align:middle !important;"><div style="display:inline-flex; gap:6px; align-items:center; flex-wrap:wrap; justify-content:center;"><button class="secondary-btn" type="button" data-open-lifecycle-username="${encodeURIComponent(s.username)}" style="margin:0 !important; height:32px; padding:0 10px; font-size:12px; font-weight:700;">Lifecycle</button><button class="danger-btn" type="button" data-remove-user-role="student" data-remove-user-username="${escapeHtml(s.username)}" data-remove-user-name="${escapeHtml(s.name)}" style="margin:0 !important; height:32px; padding:0 12px; font-size:12px; font-weight:700;">Remove</button></div></td></tr>`;
    }).join("") || `<tr><td colspan="6" style="text-align:center;">No students registered yet.</td></tr>`}</tbody></table></div></section>`;
  },
  progression() {
    return renderAdminProgressionPageHtml();
  },
  advancement() {
    return renderStudentAdvancementPageHtml();
  },
  faculty() {
    const allFaculty = Array.isArray(USERS.faculty) ? USERS.faculty : [];
    const activeFaculty = allFaculty.filter(isActiveFaculty);
    const pendingFaculty = adminFacultyRegState.loaded
      ? adminFacultyRegState.items.filter(f => String(f.status || "").toLowerCase() === "pending")
      : allFaculty.filter(f => String(f.status || "").toLowerCase() === "pending");
    const rejectedFaculty = adminFacultyRegState.loaded
      ? adminFacultyRegState.items.filter(f => String(f.status || "").toLowerCase() === "rejected")
      : allFaculty.filter(f => String(f.status || "").toLowerCase() === "rejected");
    const otherInactiveFaculty = allFaculty.filter(f => {
      const st = String(f.status || "active").trim().toLowerCase() || "active";
      return st !== "active" && st !== "pending" && st !== "rejected";
    });
    const activeCount = activeFaculty.length;
    const pendingCount = pendingFaculty.length;
    const rejectedCount = rejectedFaculty.length;
    const otherCount = otherInactiveFaculty.length;
    if (adminFacultyTab === "other" && otherCount === 0) adminFacultyTab = "active";
    const tab = adminFacultyTab || "active";

    const formatRegDate = (isoVal) => {
      if (!isoVal) return "—";
      const d = new Date(isoVal);
      if (isNaN(d.getTime())) return "—";
      return d.toLocaleDateString("en-IN", { year: "numeric", month: "short", day: "numeric" });
    };

    const renderFacultyRegTable = (rows, emptyMsg) => {
      if (adminFacultyRegState.loading && !adminFacultyRegState.loaded) {
        return `<div class="cs-r4d-loading">Loading faculty registrations...</div>`;
      }
      if (adminFacultyRegState.error && !adminFacultyRegState.loaded) {
        return `<div class="cs-r4d-callout error">${escapeHtml(adminFacultyRegState.error)}</div>`;
      }
      if (!rows.length) {
        return `<div class="empty-state">${escapeHtml(emptyMsg)}</div>`;
      }
      return `<div class="fac-reg-grid">
        ${rows.map(f => {
          const subs = getFacultyEligibleSubjects(f);
          const subChips = subs.length
            ? subs.map(sub => {
                const divLabel = getFacultySubjectDivision(f, sub.id);
                const shortDiv = (!divLabel || divLabel === "Both Divisions" || divLabel === "All Divisions") ? "Div A & B" : divLabel;
                return `<span class="fac-reg-subject-chip">
                  <span class="fac-reg-subject-name">${escapeHtml(sub.name || sub.short)}</span>
                  <span class="fac-reg-subject-div">${escapeHtml(shortDiv)}</span>
                </span>`;
              }).join("")
            : `<span class="fac-reg-empty-note">None selected</span>`;
          const st = String(f.status || "pending").trim().toLowerCase();
          const isPending = st === "pending";
          const displayName = f.name || f.username || "Faculty Applicant";
          const initial = String(displayName).trim().charAt(0).toUpperCase() || "F";
          const statusBadge = isPending
            ? `<span class="fac-reg-status is-pending">Pending Approval</span>`
            : `<span class="fac-reg-status is-rejected">Rejected</span>`;
          const auditNote = (!isPending && (f.statusChangedBy || f.statusReason))
            ? `<div class="fac-reg-audit">
                ${f.statusChangedBy ? `<div>Reviewed by <strong>${escapeHtml(f.statusChangedBy)}</strong>${f.statusChangedAt ? ` · ${escapeHtml(formatRegDate(f.statusChangedAt))}` : ""}</div>` : ""}
                ${f.statusReason ? `<div class="fac-reg-audit-reason">${escapeHtml(f.statusReason)}</div>` : ""}
              </div>`
            : "";
          const footerContent = isPending
            ? `<div class="fac-approval-actions">
                <button type="button" class="primary-btn fac-btn-approve" data-fac-approval-action="approve" data-fac-approval-username="${encodeURIComponent(f.username)}" aria-label="Approve faculty registration for ${escapeAttr(displayName)}">Approve</button>
                <button type="button" class="danger-btn fac-btn-reject" data-fac-approval-action="reject" data-fac-approval-username="${encodeURIComponent(f.username)}" aria-label="Reject faculty registration for ${escapeAttr(displayName)}">Reject</button>
              </div>`
            : `<div class="fac-reg-reviewed">Reviewed</div>`;
          return `<article class="fac-reg-card ${isPending ? "is-pending" : "is-rejected"}" data-user-row="faculty" data-user-name="${escapeAttr(f.name || "")}" data-user-username="${escapeAttr(f.username || "")}" data-user-status="${escapeAttr(st)}">
            <div class="fac-reg-card-head">
              <div class="fac-reg-identity">
                <div class="fac-reg-avatar" aria-hidden="true">${escapeHtml(initial)}</div>
                <div class="fac-reg-identity-text">
                  <h4 class="fac-reg-name">${escapeHtml(displayName)}</h4>
                  <span class="fac-reg-username">@${escapeHtml(f.username)}</span>
                </div>
              </div>
              ${statusBadge}
            </div>
            <div class="fac-reg-details">
              <div class="fac-reg-detail-row">
                <span class="fac-reg-label">Email</span>
                <span class="fac-reg-value">${escapeHtml(f.email || "—")}</span>
              </div>
              <div class="fac-reg-detail-row">
                <span class="fac-reg-label">Department</span>
                <span class="fac-reg-value">${escapeHtml(f.department || "Department of Computer Science & Applications")}</span>
              </div>
              <div class="fac-reg-detail-row">
                <span class="fac-reg-label">Registered</span>
                <span class="fac-reg-value">${escapeHtml(formatRegDate(f.createdAt))}</span>
              </div>
            </div>
            <div class="fac-reg-subjects">
              <div class="fac-reg-subjects-label">Assigned Subjects &amp; Divisions (${subs.length})</div>
              <div class="fac-reg-subject-list">${subChips}</div>
            </div>
            ${auditNote}
            <div class="fac-reg-card-foot">${footerContent}</div>
          </article>`;
        }).join("")}
      </div>`;
    };

    const renderActiveCards = (list, emptyMsg) => `
      <div class="faculty-grid">${list.length ? list.map(f => {
        const subs = getFacultyEligibleSubjects(f);
        const divText = (!f.division || f.division === "Both Divisions" || f.division === "All Divisions") ? "Both Divs (A & B)" : f.division;
        const divBadge = `<span class="badge" style="font-size:11px; background:#e0f2fe; color:#0369a1; padding:2px 7px; border-radius:6px;">${renderIcon("map-pin", 18)} ${escapeHtml(divText)}</span>`;
        const subjectBadges = subs.length
          ? subs.map(sub => `<span class="badge" style="font-size:11px; background:#f1f5f9; color:#334155; padding:3px 7px; border-radius:6px; margin:2px; display:inline-flex; align-items:center; gap:4px;"><span>${renderIcon(sub.icon || 'book-open', 15)}</span> <strong>${escapeHtml(sub.short || sub.name)}</strong> <small style="color:#64748b;">(${escapeHtml(sub.semester)})</small></span>`).join(" ")
          : `<span style="font-size:12px; color:#94a3b8;">No subjects assigned</span>`;
        const facStatus = String(f.status || "active").trim().toLowerCase() || "active";
        const facStatusLabel = facStatus === "active" ? "Approved / Active" : (facStatus.charAt(0).toUpperCase() + facStatus.slice(1));
        const facStatusClass = facStatus === "active" ? "good" : (facStatus === "suspended" ? "bad" : "warn");
        return `<div class="faculty-card" data-user-row="faculty" data-user-name="${escapeHtml(f.name)}" data-user-username="${escapeHtml(f.username)}" data-user-status="${escapeHtml(facStatus)}">
            <div class="big-avatar">${escapeHtml(f.name ? f.name.charAt(0) : 'F')}</div>
            <h3>${escapeHtml(f.name)}</h3>
            <div style="margin: 6px 0 8px 0;">${divBadge}</div>
            <div style="margin-bottom:12px; text-align:left; width:100%;">
              <div style="font-size:11px; font-weight:700; color:#64748b; margin-bottom:4px; text-transform:uppercase;">Managed Classes (${subs.length}):</div>
              <div style="display:flex; flex-wrap:wrap; gap:4px;">${subjectBadges}</div>
            </div>
            <small>Username: ${escapeHtml(f.username)}</small>
            <span class="status ${facStatusClass}">${escapeHtml(facStatusLabel)}</span>
            <div class="admin-actions admin-actions-stack">
              <button class="secondary-btn full-width" type="button" data-action="open-admin-faculty-edit" data-username="${encodeURIComponent(f.username)}" style="margin-bottom:6px; font-size:12px; font-weight:700; padding:6px 10px; border-radius:6px; cursor:pointer;">${renderIcon("pen-square", 18)} Manage Classes</button>
              <button class="danger-btn full-width" type="button" data-remove-user-role="faculty" data-remove-user-username="${escapeHtml(f.username)}" data-remove-user-name="${escapeHtml(f.name)}">Remove</button>
            </div>
          </div>`;
      }).join("") : `<div class="empty-state">${escapeHtml(emptyMsg)}</div>`}</div>`;

    let tabBody = "";
    if (tab === "pending") {
      tabBody = renderFacultyRegTable(pendingFaculty, "No pending faculty registration requests right now.");
    } else if (tab === "rejected") {
      tabBody = renderFacultyRegTable(rejectedFaculty, "No rejected faculty registrations.");
    } else if (tab === "other") {
      tabBody = renderActiveCards(otherInactiveFaculty, "No inactive or suspended faculty accounts.");
    } else {
      tabBody = renderActiveCards(activeFaculty, "No active faculty accounts registered yet.");
    }

    return `<section class="panel">
      <div class="panel-head" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div>
          <h3>Faculty Management</h3>
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin-top:4px;">
            <span class="badge">${activeCount} Active Faculty</span>
            ${pendingCount > 0 ? `<span class="badge badge-pending-fac">${pendingCount} Pending Approval</span>` : ""}
          </div>
        </div>
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <button type="button" class="secondary-btn" data-refresh-admin-users="faculty" data-action="refresh-admin-users" data-role="faculty" style="padding:6px 12px; font-size:12px; font-weight:700; margin:0; cursor:pointer;" title="Refresh list from server">
            <span>${renderIcon("rotate-cw", 18)} Refresh List</span>
          </button>
          <button type="button" class="primary-btn" data-action="open-signup" data-role="faculty" style="padding:6px 14px; font-size:12px; font-weight:700; margin:0; cursor:pointer;">
            <span>+ Register Faculty</span>
          </button>
        </div>
      </div>
      ${getAdminNoticeMarkup()}
      <div class="cs-r4d-tabs" role="tablist" aria-label="Faculty views and approval queue">
        <button type="button" class="cs-r4d-tab-btn ${tab === "active" ? "active" : ""}" data-admin-faculty-tab="active" role="tab" aria-selected="${tab === "active"}">Active Faculty (${activeCount})</button>
        <button type="button" class="cs-r4d-tab-btn ${tab === "pending" ? "active" : ""}" data-admin-faculty-tab="pending" role="tab" aria-selected="${tab === "pending"}">Pending Approvals (${pendingCount})</button>
        <button type="button" class="cs-r4d-tab-btn ${tab === "rejected" ? "active" : ""}" data-admin-faculty-tab="rejected" role="tab" aria-selected="${tab === "rejected"}">Rejected (${rejectedCount})</button>
        ${otherCount > 0 ? `<button type="button" class="cs-r4d-tab-btn ${tab === "other" ? "active" : ""}" data-admin-faculty-tab="other" role="tab" aria-selected="${tab === "other"}">Inactive / Other (${otherCount})</button>` : ""}
      </div>
      <div class="admin-search-wrap"><input type="search" data-user-search="faculty" placeholder="Search faculty by name or username" aria-label="Search faculty"></div>
      ${tabBody}
    </section>`;
  },
  subjects() {
    return adminSubjects();
  },
  divisions() {
    return adminDivisions();
  },
  academicYears() {
    return adminAcademicYears();
  },
  syllabus() {
    return renderSyllabusPageHtml();
  }
};

let activeSubjectSemesterFilter = "all";

function isLabSubject(subject) {
  if (!subject) return false;
  const id = (subject.id || "").toLowerCase();
  const name = (subject.name || "").toLowerCase();
  const short = (subject.short || "").toLowerCase();
  return id.includes("lab") || name.includes("lab") || short.includes("lab");
}

function getSubjectIcon(subject) {
  if (subject && subject.icon) return renderIcon(subject.icon, 18);
  const name = (subject.name || "").toLowerCase();
  const id = (subject.id || "").toLowerCase();
  if (name.includes("lab") || id.includes("lab")) return renderIcon("flask-conical", 18);
  if (name.includes("python") || id.includes("python")) return renderIcon("code-2", 18);
  if (name.includes("java") || id.includes("java")) return renderIcon("coffee", 18);
  if (name.includes("c ") || name.includes("c prog") || id === "cprog") return renderIcon("laptop", 18);
  if (name.includes("network") || id === "cn") return renderIcon("globe", 18);
  if (name.includes("dbms") || name.includes("database")) return renderIcon("database", 18);
  if (name.includes("math") || name.includes("statistical") || id === "nsm") return renderIcon("ruler", 18);
  if (name.includes("kannada") || name.includes("hindi") || name.includes("english")) return renderIcon("message-square", 18);
  if (name.includes("intelligence") || name.includes("learning") || id === "ai" || id === "ml") return renderIcon("bot", 18);
  if (name.includes("cloud") || id === "cloud") return renderIcon("cloud", 18);
  if (name.includes("cyber") || name.includes("security")) return renderIcon("shield", 18);
  if (name.includes("project")) return renderIcon("rocket", 18);
  if (name.includes("web")) return renderIcon("globe", 18);
  if (name.includes("structure") || id === "ds") return renderIcon("network", 18);
  if (name.includes("operating") || id === "os") return renderIcon("monitor", 18);
  if (name.includes("environment") || id === "evs") return renderIcon("sprout", 18);
  if (name.includes("constitution") || id === "ic") return renderIcon("scroll", 18);
  if (name.includes("accountancy")) return renderIcon("bar-chart-3", 18);
  return renderIcon("book-open", 18);
}

function facultyDashboard() {
  const allFacultySubjects = getFacultyEligibleSubjects(currentUser);
  let activeSubjectId = (currentUser && currentUser.subject) ? currentUser.subject : "";
  if (!allFacultySubjects.some(s => s.id === activeSubjectId)) {
    activeSubjectId = allFacultySubjects.length ? allFacultySubjects[0].id : "";
    if (currentUser && activeSubjectId && currentUser.subject !== activeSubjectId) {
      currentUser.subject = activeSubjectId;
    }
  }

  const subjectObj = subjectById(activeSubjectId) || (allFacultySubjects.length ? allFacultySubjects[0] : { name: "Assigned Subject", short: "Subject", id: activeSubjectId });
  const sem = subjectObj.semester || getSemesterForSubject(activeSubjectId) || "Semester";
  const courseYear = getCourseYearForSemester(sem) || "Year";
  const courseName = "Bachelor of Computer Applications (BCA)";

  const activeSubDiv = getFacultySubjectDivision(currentUser, activeSubjectId);
  const enrolledStudents = getStudentsForSubject(activeSubjectId, activeSubDiv);
  const enrolledCount = enrolledStudents.length;

  const activeDivLabelFull = (!activeSubDiv || activeSubDiv === "Both Divisions" || activeSubDiv === "All Divisions")
    ? "Both Div A & Div B"
    : (activeSubDiv === "Div A" ? "Division A Only" : (activeSubDiv === "Div B" ? "Division B Only" : activeSubDiv));
  const activeDivLabelShort = (!activeSubDiv || activeSubDiv === "Both Divisions" || activeSubDiv === "All Divisions")
    ? "Div A & B"
    : activeSubDiv;

  // Aggregate student count across all subjects using their individual assigned divisions
  const allUniqueEnrolled = new Set();
  allFacultySubjects.forEach(s => {
    const sDiv = getFacultySubjectDivision(currentUser, s.id);
    const list = getStudentsForSubject(s.id, sDiv);
    list.forEach(st => allUniqueEnrolled.add(st.username));
  });
  const totalEnrolledAcrossClasses = allUniqueEnrolled.size || enrolledCount;

  const activeDashYear = getActiveOperationalAcademicYear();
  const assignmentCount = (ACADEMIC && Array.isArray(ACADEMIC.assignments))
    ? countDistinctAssignments(ACADEMIC.assignments, allFacultySubjects.map(s => s.id), activeDashYear)
    : 0;
  const notesCount = (ACADEMIC && Array.isArray(ACADEMIC.notes))
    ? ACADEMIC.notes.filter(n => {
        if (!n) return false;
        if (activeDashYear && n.academicYear && !(typeof areAcademicYearsEqual === "function" ? areAcademicYearsEqual(n.academicYear, activeDashYear) : n.academicYear === activeDashYear)) return false;
        return allFacultySubjects.some(s => s.id === n.subject) || n.uploadedBy === currentUser.username;
      }).length
    : 0;
  const email = (currentUser && currentUser.email) ? currentUser.email : (currentUser ? `${currentUser.username}@campussphere.edu` : "");
  const facultyName = (currentUser && currentUser.name) ? currentUser.name : "Faculty Member";

  const daysOfWeek = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const todayDayName = daysOfWeek[new Date().getDay()];
  const dashScheduleState = window._facultyDashboardSchedule || { academicYear: "", entries: [], loading: false, loaded: false, error: "", message: "" };
  const allTimetableEntries = Array.isArray(dashScheduleState.entries) ? dashScheduleState.entries : [];
  const facultySubjectIds = allFacultySubjects.map(s => s.id);
  const todayClasses = allTimetableEntries.filter(t =>
    t.day === todayDayName && allFacultySubjects.some(s => isSameClientSubject(t.subject, s.id) || isSameClientSubject(t.subjectLabel, s.id))
  ).sort((a, b) => parseTimeStartMinutes(a.time) - parseTimeStartMinutes(b.time));

  return `<div class="welcome">
    <div>
      <p class="eyebrow">Faculty Portal • Academic Year: ${escapeHtml(getActiveOperationalAcademicYear() || window.activeInstitutionalAcademicYear || "Not active")}</p>
      <h1>Welcome back, ${escapeHtml(facultyName)} ${renderIcon("hand-metal", 20)}</h1>
    </div>
    <div class="welcome-icon">${renderIcon("graduation-cap", 25)}</div>
  </div>

  <div class="stat-grid" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:14px; margin-bottom:17px;">
    <div class="stat" style="cursor: pointer;" role="button" tabindex="0" data-action="scroll-faculty-classes" aria-label="View Assigned Classes: ${allFacultySubjects.length} classes">
      <span aria-hidden="true">${renderIcon("book-open", 18)}</span><b>${allFacultySubjects.length}</b><small>Assigned Classes</small>
    </div>
    <div class="stat" style="cursor: pointer;" role="button" tabindex="0" data-navigate="attendance" aria-label="Open Attendance: ${totalEnrolledAcrossClasses} enrolled students">
      <span aria-hidden="true">${renderIcon("users", 18)}</span><b>${totalEnrolledAcrossClasses}</b><small>Total Enrolled Students</small>
    </div>
    <div class="stat" style="cursor: pointer;" role="button" tabindex="0" data-action="scroll-faculty-today" aria-label="View Today's Teaching Schedule: ${todayClasses.length} lectures today">
      <span aria-hidden="true">${renderIcon("calendar-days", 18)}</span><b>${todayClasses.length}</b><small>Lectures Today (${todayDayName.slice(0, 3)})</small>
    </div>
    <div class="stat" style="cursor: pointer;" role="button" tabindex="0" data-navigate="assignments" aria-label="Open Assignments: ${assignmentCount} total assignments">
      <span aria-hidden="true">${renderIcon("file-edit", 18)}</span><b>${assignmentCount}</b><small>Total Assignments</small>
    </div>
    <div class="stat" style="cursor: pointer;" role="button" tabindex="0" data-navigate="notes" aria-label="Open Subject Notes: ${notesCount} subject notes">
      <span aria-hidden="true">${renderIcon("book-open", 18)}</span><b>${notesCount}</b><small>Subject Notes</small>
    </div>
  </div>

  <!-- Faculty Class & Materials Analytics -->
  <section class="panel cs-analytics-section" style="margin-top: 18px;">
    <div class="panel-head">
      <div>
        <h3>${renderIcon("bar-chart-3", 18)} Class Enrollment &amp; Content Analytics</h3>
        <span class="panel-subtitle">Real-time enrollment counts and academic resources across your assigned classes</span>
      </div>
      <span class="badge">Live Data</span>
    </div>
    ${allFacultySubjects.length === 0 ? `
      <div class="analytics-empty-state">
        <div class="analytics-empty-icon" aria-hidden="true">${renderIcon("bar-chart-3", 22)}</div>
        <strong>No Assigned Classes Yet</strong>
        <span>Charts will render automatically once subjects and divisions are assigned by the administrator.</span>
      </div>
    ` : `
      <div class="dashboard-analytics-grid">
        <div class="analytics-chart-card">
          <div class="analytics-chart-head">
            <div>
              <h4>Class Enrollment</h4>
              <p>Active students per assigned subject</p>
            </div>
          </div>
          <div class="analytics-canvas-wrap">
            <canvas id="facultyDashboardEnrollChart" aria-label="Faculty class enrollment bar chart" role="img"></canvas>
          </div>
        </div>
        <div class="analytics-chart-card">
          <div class="analytics-chart-head">
            <div>
              <h4>Assignments &amp; Study Notes</h4>
              <p>Published course materials per class</p>
            </div>
          </div>
          <div class="analytics-canvas-wrap">
            <canvas id="facultyDashboardResourcesChart" aria-label="Faculty assignments and notes bar chart" role="img"></canvas>
          </div>
        </div>
      </div>
    `}
  </section>

  <!-- Today's Teaching Schedule Section -->
  <section class="panel faculty-today-schedule-panel" style="margin-top: 18px;">
    <div class="panel-head" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
      <div>
        <h3 style="display:flex; align-items:center; gap:8px;"><span>${renderIcon("calendar-days", 18)}</span> Today's Teaching Schedule (${escapeHtml(todayDayName)})</h3>
        <small style="color:#64748b; font-weight:600;">Lectures and lab sessions scheduled for today across your assigned classes</small>
      </div>
      <button type="button" data-navigate="timetable" class="secondary-btn" style="padding:6px 14px; font-size:12.5px; font-weight:700; border-radius:8px; margin:0; cursor:pointer;">
        <span>${renderIcon("calendar", 16)} Full Timetable</span>
      </button>
    </div>

    ${dashScheduleState.loading && !dashScheduleState.loaded ? `
      <div class="empty-state" style="padding: 24px 20px; text-align: center; background: #f8fafc; border-radius: 12px; border: 1.5px dashed #cbd5e1; margin-top:14px;">
        <p style="font-size: 14px; font-weight: 700; color: #334155; margin: 0;">Loading teaching schedule...</p>
      </div>
    ` : dashScheduleState.error ? `
      <div class="empty-state" style="padding: 24px 20px; text-align: center; background: #fff1f2; border-radius: 12px; border: 1.5px solid #fecdd3; margin-top:14px;">
        <p style="font-size: 14.5px; font-weight: 700; color: #be123c; margin: 0 0 4px;">Unable to Load Teaching Schedule</p>
        <p style="font-size: 13px; color: #881337; margin: 0 0 14px;">${escapeHtml(dashScheduleState.error)}</p>
        <button type="button" data-navigate="timetable" class="secondary-btn" style="width: auto !important; margin: 0 auto; padding: 6px 14px; font-size: 12px; font-weight: 700; border-radius: 8px; cursor: pointer;">
          <span>Open Timetable</span>
        </button>
      </div>
    ` : allTimetableEntries.length === 0 && dashScheduleState.message ? `
      <div class="empty-state" style="padding: 24px 20px; text-align: center; background: #f8fafc; border-radius: 12px; border: 1.5px dashed #cbd5e1; margin-top:14px;">
        <p style="font-size: 14.5px; font-weight: 700; color: #334155; margin: 0 0 4px;">Teaching Schedule Unavailable</p>
        <p style="font-size: 13px; color: #64748b; margin: 0 0 14px;">${escapeHtml(dashScheduleState.message)}</p>
        <button type="button" data-navigate="timetable" class="secondary-btn" style="width: auto !important; margin: 0 auto; padding: 6px 14px; font-size: 12px; font-weight: 700; border-radius: 8px; cursor: pointer;">
          <span>Open Timetable</span>
        </button>
      </div>
    ` : todayClasses.length === 0 ? `
      <div class="empty-state" style="padding: 24px 20px; text-align: center; background: #f8fafc; border-radius: 12px; border: 1.5px dashed #cbd5e1; margin-top:14px;">
        <p style="font-size: 14.5px; font-weight: 700; color: #334155; margin: 0 0 4px;">No Lectures Scheduled for Today (${escapeHtml(todayDayName)})</p>
        <p style="font-size: 13px; color: #64748b; margin: 0 0 14px;">You have no timetable classes scheduled for today. Check your full weekly timetable to view all upcoming sessions.</p>
        <button type="button" data-navigate="timetable" class="secondary-btn" style="width: auto !important; margin: 0 auto; padding: 6px 14px; font-size: 12px; font-weight: 700; border-radius: 8px; cursor: pointer;">
          <span>View Weekly Timetable Matrix</span>
        </button>
      </div>
    ` : `
      <div class="faculty-today-schedule">
        ${todayClasses.map(slot => {
          const sObj = allFacultySubjects.find(s => isSameClientSubject(slot.subject, s.id) || isSameClientSubject(slot.subjectLabel, s.id))
            || subjectById(slot.subject)
            || { id: slot.subject, name: slot.subjectLabel || slot.subject, short: slot.subjectLabel || slot.subject };
          const sem = slot.semester || getSemesterForSubject(sObj.id) || "Semester";
          const divText = slot.division || "Div A";
          const singleAttendDiv = (Array.isArray(slot.divisions) && slot.divisions.length > 0) ? slot.divisions[0] : divText;
          return `
            <div class="faculty-today-card">
              <div class="faculty-today-time">
                <span>${renderIcon("clock", 15)}</span>
                <span style="margin-top:2px; font-weight:800; font-size:11.5px;">${escapeHtml(slot.time)}</span>
              </div>
              <div style="flex:1; min-width:0;">
                <h4 style="margin:0; font-size:14px; font-weight:800; color:#1e293b; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(sObj.name)}</h4>
                <div style="display:flex; gap:6px; margin:4px 0 8px; flex-wrap:wrap;">
                  <span class="chip-sm" style="background:#e0f2fe; color:#0369a1; font-weight:700; font-size:11px; padding:2px 6px; border-radius:4px;">${escapeHtml(sem)}</span>
                  <span class="chip-sm" style="background:#fef3c7; color:#92400e; font-weight:700; font-size:11px; padding:2px 6px; border-radius:4px;">${escapeHtml(divText)}</span>
                </div>
                <button type="button" class="btn-sm" data-action="switch-and-attend" data-subject-id="${escapeAttr(sObj.id || slot.subject)}" data-division="${escapeAttr(singleAttendDiv)}" style="padding:6px 12px; font-weight:700; font-size:11.5px; background:#16a34a; color:white; border:none; border-radius:6px; cursor:pointer;">
                  ${renderIcon("check-circle-2", 14)} Take Attendance
                </button>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `}
  </section>

  <!-- All Managed Classes & Subjects Across Different Years -->
  <section class="panel faculty-classes-panel" style="margin-top: 18px;">
    <div class="panel-head" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
      <div>
        <h3 style="display:flex; align-items:center; gap:8px;"><span>${renderIcon("book-open", 18)}</span> All Managed Classes & Subjects (${allFacultySubjects.length})</h3>
        <small style="color:#64748b; font-weight:600;">Official subject and division allocations assigned by the Administrator</small>
      </div>
      <button type="button" data-action="open-faculty-edit-profile" class="secondary-btn" style="padding:6px 14px; font-size:12.5px; font-weight:700; border-radius:8px; margin:0; cursor:pointer;">
        <span>Edit Profile</span>
      </button>
    </div>

    <div class="faculty-classes-grid" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap:14px; margin-top:14px;">
      ${allFacultySubjects.length === 0 ? `
        <div class="empty-state" style="padding: 28px 20px; text-align: center; background: #f8fafc; border-radius: 12px; border: 1.5px dashed #cbd5e1; grid-column: 1 / -1;">
          <p style="font-size: 15px; font-weight: 700; color: #334155; margin: 0 0 6px;">No classes or subjects assigned yet</p>
          <p style="font-size: 13px; color: #64748b; margin: 0;">Contact your system administrator to assign your subjects and class divisions.</p>
        </div>
      ` : allFacultySubjects.map(s => {
        const sSem = s.semester || getSemesterForSubject(s.id);
        const sYear = getCourseYearForSemester(sSem);
        const sDiv = getFacultySubjectDivision(currentUser, s.id);
        const sDivText = (!sDiv || sDiv === "Both Divisions" || sDiv === "All Divisions") ? "Div A & B" : sDiv;
        const isActive = s.id === activeSubjectId;
        const sEnrolled = getStudentsForSubject(s.id, sDiv);
        const sAssigns = (ACADEMIC && Array.isArray(ACADEMIC.assignments)) ? countDistinctAssignments(ACADEMIC.assignments, [s.id], activeDashYear) : 0;
        const sNotes = (ACADEMIC && Array.isArray(ACADEMIC.notes)) ? ACADEMIC.notes.filter(n => n && n.subject === s.id && (!activeDashYear || !n.academicYear || (typeof areAcademicYearsEqual === "function" ? areAcademicYearsEqual(n.academicYear, activeDashYear) : n.academicYear === activeDashYear))).length : 0;
        return `
          <div class="class-card-item ${isActive ? 'active-class active-class-card' : ''}" style="background:${isActive ? '#f0fdf4' : '#ffffff'}; border:2px solid ${isActive ? '#22c55e' : '#e2e8f0'}; border-radius:16px; padding:16px; box-shadow:0 2px 5px rgba(0,0,0,0.04); display:flex; flex-direction:column; justify-content:space-between; position:relative;">
            ${isActive ? `<span style="position:absolute; top:12px; right:12px; background:#22c55e; color:white; font-size:10px; font-weight:800; padding:2px 8px; border-radius:12px; text-transform:uppercase; letter-spacing:0.3px;">Active Now</span>` : ''}
            <div>
              <div style="display:flex; align-items:flex-start; gap:10px; margin-bottom:10px;">
                <div style="flex:1; min-width:0; padding-right:${isActive ? '75px' : '0'};">
                  <h4 style="margin:0; font-size:15px; font-weight:800; color:#1e293b; line-height:1.3;">${escapeHtml(s.name)}</h4>
                  <div style="display:flex; gap:6px; margin-top:6px; flex-wrap:wrap;">
                    <span class="chip-sm" style="background:#e0f2fe; color:#0369a1; font-weight:700; font-size:11px; padding:2px 6px; border-radius:4px;">${escapeHtml(sYear)}</span>
                    <span class="chip-sm" style="background:#f1f5f9; color:#475569; font-weight:700; font-size:11px; padding:2px 6px; border-radius:4px;">${escapeHtml(sSem)}</span>
                    <span class="chip-sm" style="background:#fef3c7; color:#92400e; font-weight:700; font-size:11px; padding:2px 6px; border-radius:4px;">${escapeHtml(sDivText)}</span>
                  </div>
                </div>
              </div>
              
              <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px; background:#f8fafc; padding:8px 6px; border-radius:8px; margin:10px 0; border:1px solid #f1f5f9; text-align:center;">
                <div><b style="display:block; font-size:14px; color:#0f172a;">${sEnrolled.length}</b><small style="font-size:11px; color:#64748b;">Students</small></div>
                <div><b style="display:block; font-size:14px; color:#0f172a;">${sAssigns}</b><small style="font-size:11px; color:#64748b;">Assigns</small></div>
                <div><b style="display:block; font-size:14px; color:#0f172a;">${sNotes}</b><small style="font-size:11px; color:#64748b;">Notes</small></div>
              </div>
            </div>

            <div style="margin-top:10px; display:flex; gap:6px; flex-direction:column;">
              ${isActive ? `
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                  <button type="button" class="btn-sm" data-navigate="attendance" style="padding:7px 8px; font-weight:700; font-size:11.5px; background:#16a34a; color:white; border:none; border-radius:6px; cursor:pointer;">${renderIcon("bar-chart-3", 18)} Attendance</button>
                  <button type="button" class="btn-sm" data-navigate="marks" style="padding:7px 8px; font-weight:700; font-size:11.5px; background:#2563eb; color:white; border:none; border-radius:6px; cursor:pointer;">${renderIcon("trending-up", 18)} Marks</button>
                </div>
              ` : `
                <button type="button" data-action="switch-faculty-active-subject" data-subject-id="${escapeHtml(s.id)}" class="primary-btn" style="width:100% !important; margin:0; padding:8px 12px; font-size:12px; font-weight:700; border-radius:8px; cursor:pointer;">
                  <span>Switch to Manage This Class</span>
                  <span class="arrow">→</span>
                </button>
              `}
            </div>
          </div>
        `;
      }).join("")}
    </div>
  </section>

  ${allFacultySubjects.length === 0 ? `
    <section class="panel faculty-course-panel" style="margin-top: 18px;">
      <div class="panel-head">
        <div>
          <h3>Active Class</h3>
          <span class="badge" style="background:#fee2e2; color:#b91c1c;">No Class Selected</span>
        </div>
      </div>
      <div style="padding: 24px; text-align: center; color: #64748b;">
        <p style="font-size: 14px; margin: 0;">No active classes assigned. Contact your Administrator to configure your subject allocations.</p>
      </div>
    </section>
  ` : `
    <section class="panel faculty-course-panel" style="margin-top: 18px;">
      <div class="panel-head">
        <div>
          <h3>${renderIcon("book-open", 18)} Active Class: ${escapeHtml(subjectObj.name)}</h3>
          <span class="badge" style="background:#dcfce7; color:#15803d;">${escapeHtml(sem)} • ${escapeHtml(courseYear)}</span>
        </div>
      </div>

      <div class="subject-grid">
        <div class="subject-card">
          <div class="subject-icon">${renderIcon("graduation-cap", 18)}</div>
          <div>
            <b>Degree Program</b>
            <small>${escapeHtml(courseName)}</small>
          </div>
          <strong>BCA</strong>
        </div>

        <div class="subject-card">
          <div class="subject-icon">${renderIcon("laptop", 18)}</div>
          <div>
            <b>Active Subject</b>
            <small>${escapeHtml(subjectObj.name)}</small>
          </div>
          <strong>${escapeHtml(subjectObj.short || subjectObj.code || subjectObj.id)}</strong>
        </div>

        <div class="subject-card">
          <div class="subject-icon">${renderIcon("calendar", 18)}</div>
          <div>
            <b>Semester & Year</b>
            <small>${escapeHtml(sem)} (${escapeHtml(courseYear)})</small>
          </div>
          <strong>${escapeHtml(sem)}</strong>
        </div>

        <div class="subject-card">
          <div class="subject-icon">${renderIcon("school", 18)}</div>
          <div>
            <b>Assigned Division(s)</b>
            <small>${escapeHtml(activeDivLabelFull)}</small>
          </div>
          <strong>${escapeHtml(activeDivLabelShort)}</strong>
        </div>

        <div class="subject-card">
          <div class="subject-icon">${renderIcon("users", 18)}</div>
          <div>
            <b>Enrolled Students</b>
            <small>${enrolledCount} Registered in this Class</small>
          </div>
          <strong>${enrolledCount} Students</strong>
        </div>
      </div>

      <div class="course-actions-row" style="margin-top: 16px; display:flex; gap:10px; flex-wrap:wrap;">
        <button type="button" class="action-btn-secondary" data-navigate="attendance" style="padding:8px 14px; border-radius:10px; font-weight:600; cursor:pointer; background:var(--service-emerald-pod, #ECFDF5); border:1px solid var(--service-emerald-border, #A7F3D0); color:var(--service-emerald-accent, #059669);">${renderIcon("bar-chart-3", 18)} Manage Attendance</button>
        <button type="button" class="action-btn-secondary" data-navigate="marks" style="padding:8px 14px; border-radius:10px; font-weight:600; cursor:pointer; background:var(--service-violet-pod, #EFF6FF); border:1px solid var(--service-violet-border, #DBEAFE); color:var(--service-violet-accent, #2563EB);">${renderIcon("trending-up", 18)} Manage Marks</button>
        <button type="button" class="action-btn-secondary" data-navigate="assignments" style="padding:8px 14px; border-radius:10px; font-weight:600; cursor:pointer; background:var(--service-blue-pod, #EFF6FF); border:1px solid var(--service-blue-border, #DBEAFE); color:var(--service-blue-accent, #1D4ED8);">${renderIcon("file-edit", 18)} View Assignments</button>
        <button type="button" class="action-btn-secondary" data-navigate="notes" style="padding:8px 14px; border-radius:10px; font-weight:600; cursor:pointer; background:var(--service-teal-pod, #F0FDFA); border:1px solid var(--service-teal-border, #99F6E4); color:var(--service-teal-accent, #0D9488);">${renderIcon("book-open", 18)} Upload Notes</button>
        <button type="button" class="action-btn-secondary" data-navigate="timetable" style="padding:8px 14px; border-radius:10px; font-weight:600; cursor:pointer; background:var(--service-rose-pod, #E0F2FE); border:1px solid var(--service-rose-border, #BAE6FD); color:var(--service-rose-accent, #0284C7);">${renderIcon("calendar-days", 18)} Timetable</button>
      </div>
    </section>
  `}

  <section class="panel faculty-profile-panel" style="margin-top: 18px;">
    <div class="panel-head">
      <div>
        <h3>${renderIcon("user", 17)} Faculty Information</h3>
      </div>
      <button type="button" id="openFacultyEditProfileBtn" data-action="open-faculty-edit-profile" class="primary-btn profile-edit-btn" style="width: auto !important; margin: 0; padding: 6px 14px; cursor:pointer;">
        <span>${renderIcon("pen-square", 18)} Edit Details</span>
      </button>
    </div>

    <div class="subject-grid">
      <div class="subject-card">
        <div class="subject-icon">${renderIcon("badge-check", 17)}</div>
        <div>
          <b>Full Name</b>
          <small>${escapeHtml(facultyName)}</small>
        </div>
        <strong>Faculty</strong>
      </div>

      <div class="subject-card">
        <div class="subject-icon">${renderIcon("user", 17)}</div>
        <div>
          <b>Username</b>
          <small>${escapeHtml(currentUser.username)}</small>
        </div>
        <strong>System ID</strong>
      </div>

      <div class="subject-card">
        <div class="subject-icon">${renderIcon("mail", 17)}</div>
        <div>
          <b>Email Address</b>
          <small style="word-break:break-all;">${escapeHtml(email)}</small>
        </div>
        <strong>Primary</strong>
      </div>

      <div class="subject-card">
        <div class="subject-icon">${renderIcon("landmark", 18)}</div>
        <div>
          <b>Department</b>
          <small>${escapeHtml(currentUser.department || "Department of Computer Science & Applications")}</small>
        </div>
        <strong>BCA</strong>
      </div>
    </div>
  </section>`;
}

function adminDashboard() {
  const adminName = (currentUser && currentUser.name) ? currentUser.name : "Administrator";
  const adminUsername = (currentUser && currentUser.username) ? currentUser.username : "admin";
  const subjectsSource = (ACADEMIC && ACADEMIC.subjects && ACADEMIC.subjects.length) ? ACADEMIC.subjects : SUBJECTS;
  const totalSubjects = subjectsSource.length;
  const totalDivisions = getAvailableDivisions().length;

  const activeFacultyCount = (USERS.faculty || []).filter(isActiveFaculty).length;
  const pendingFacultyCount = (USERS.faculty || []).filter(f => String(f?.status || "").trim().toLowerCase() === "pending").length;
  const semesters = ["1st Semester", "2nd Semester", "3rd Semester", "4th Semester", "5th Semester", "6th Semester"];

  return `<div class="welcome admin-welcome">
    <div class="admin-welcome-copy">
      <p class="eyebrow">Institutional Administration • System Overview</p>
      <h1>Portal Control Center</h1>
      <p class="welcome-meta">Manage academic divisions, curriculum subjects, student records, and schedules.</p>
    </div>
    <div class="admin-identity-badge" data-navigate="profile" style="cursor: pointer;" title="View Admin Profile & Security">
      <div class="admin-identity-avatar">${escapeHtml((adminName || "A").charAt(0).toUpperCase())}</div>
      <div class="admin-identity-info">
        <span class="admin-identity-role">Portal Administrator</span>
        <strong class="admin-identity-name">${escapeHtml(adminName)}</strong>
        <span class="admin-identity-handle">@${escapeHtml(adminUsername)}</span>
      </div>
    </div>
  </div>

  <div class="stat-grid admin-dashboard-stats">
    <div class="stat" style="cursor: pointer;" data-navigate="divisions"><span>${renderIcon("school", 18)}</span><b>${totalDivisions}</b><small>Class Divisions</small></div>
    <div class="stat" style="cursor: pointer;" data-navigate="subjects"><span>${renderIcon("book-open", 18)}</span><b>${totalSubjects}</b><small>Semester Subjects</small></div>
    <div class="stat" style="cursor: pointer;" data-navigate="students"><span>${renderIcon("users", 18)}</span><b>${USERS.student.length}</b><small>Students</small></div>
    <div class="stat" style="cursor: pointer;" data-navigate="faculty"><span>${renderIcon("graduation-cap", 18)}</span><b>${activeFacultyCount}</b><small>Faculty${pendingFacultyCount > 0 ? ` (${pendingFacultyCount} Pending)` : ""}</small></div>
  </div>

  <section class="panel" style="margin-top: 18px;">
    <div class="panel-head">
      <div>
        <h3>${renderIcon("zap", 18)} Quick Operations</h3>
        <span class="panel-subtitle">Administrative Command Console &amp; Direct Shortcuts</span>
      </div>
    </div>
    <div class="admin-quick-actions-bar">
      <button type="button" class="admin-quick-btn admin-quick-blue" data-navigate="divisions">
        <span class="quick-icon-wrap">${renderIcon("school", 18)}</span>
        <div class="quick-content">
          <span class="quick-title">Class Divisions</span>
          <span class="quick-desc">Manage sections, batches &amp; intake</span>
        </div>
        <span class="quick-arrow" aria-hidden="true">→</span>
      </button>
      <button type="button" class="admin-quick-btn admin-quick-teal" data-navigate="subjects">
        <span class="quick-icon-wrap">${renderIcon("book-open", 18)}</span>
        <div class="quick-content">
          <span class="quick-title">Semester Subjects</span>
          <span class="quick-desc">Curriculum &amp; syllabus credits</span>
        </div>
        <span class="quick-arrow" aria-hidden="true">→</span>
      </button>
      <button type="button" class="admin-quick-btn admin-quick-emerald" data-navigate="students">
        <span class="quick-icon-wrap">${renderIcon("users", 18)}</span>
        <div class="quick-content">
          <span class="quick-title">Student Records</span>
          <span class="quick-desc">Accounts, enrollment &amp; status</span>
        </div>
        <span class="quick-arrow" aria-hidden="true">→</span>
      </button>
      <button type="button" class="admin-quick-btn admin-quick-blue" data-navigate="progression">
        <span class="quick-icon-wrap">${renderIcon("trending-up", 18)}</span>
        <div class="quick-content">
          <span class="quick-title">${currentUser?.isHeadAdmin ? "Advancement &amp; Graduation" : "Lifecycle &amp; Graduation"}</span>
          <span class="quick-desc">${currentUser?.isHeadAdmin ? "Semester batch approval &amp; alumni" : "Read-only graduation &amp; placement"}</span>
        </div>
        <span class="quick-arrow" aria-hidden="true">→</span>
      </button>
      <button type="button" class="admin-quick-btn admin-quick-violet" data-navigate="faculty">
        <span class="quick-icon-wrap">${renderIcon("presentation", 18)}</span>
        <div class="quick-content">
          <span class="quick-title">Faculty Allocations</span>
          <span class="quick-desc">${pendingFacultyCount > 0 ? `${pendingFacultyCount} pending approval • Staff directory` : "Staff directory &amp; assignments"}</span>
        </div>
        <span class="quick-arrow" aria-hidden="true">→</span>
      </button>
      <button type="button" class="admin-quick-btn admin-quick-rose" data-navigate="timetable">
        <span class="quick-icon-wrap">${renderIcon("calendar-days", 18)}</span>
        <div class="quick-content">
          <span class="quick-title">Timetable Matrix</span>
          <span class="quick-desc">Lecture scheduling &amp; time slots</span>
        </div>
        <span class="quick-arrow" aria-hidden="true">→</span>
      </button>
      <button type="button" class="admin-quick-btn admin-quick-indigo" data-navigate="profile">
        <span class="quick-icon-wrap">${renderIcon("user", 18)}</span>
        <div class="quick-content">
          <span class="quick-title">Admin Profile &amp; Security</span>
          <span class="quick-desc">Credentials &amp; portal settings</span>
        </div>
        <span class="quick-arrow" aria-hidden="true">→</span>
      </button>
    </div>
  </section>

  <section class="panel cs-analytics-section" style="margin-top: 18px;">
    <div class="panel-head">
      <div>
        <h3>${renderIcon("bar-chart-3", 18)} Institutional Analytics</h3>
        <span class="panel-subtitle">Live enrollment, curriculum structure, and division distribution from database records</span>
      </div>
      <span class="badge">Live Data</span>
    </div>
    <div class="dashboard-analytics-grid cols-3">
      <div class="analytics-chart-card">
        <div class="analytics-chart-head">
          <div>
            <h4>Students by Semester</h4>
            <p>Active &amp; registered accounts</p>
          </div>
        </div>
        ${USERS.student.length > 0 ? `
          <div class="analytics-canvas-wrap">
            <canvas id="adminDashboardStudentsChart" aria-label="Students by semester bar chart" role="img"></canvas>
          </div>
        ` : `
          <div class="analytics-empty-state">
            <div class="analytics-empty-icon" aria-hidden="true">${renderIcon("users", 22)}</div>
            <strong>No Student Accounts Yet</strong>
            <span>Semester distribution populates automatically as student accounts are registered.</span>
          </div>
        `}
      </div>
      <div class="analytics-chart-card">
        <div class="analytics-chart-head">
          <div>
            <h4>Subjects by Semester</h4>
            <p>Theory vs laboratory split</p>
          </div>
        </div>
        <div class="analytics-canvas-wrap">
          <canvas id="adminDashboardSubjectsChart" aria-label="Subjects by semester theory vs lab chart" role="img"></canvas>
        </div>
      </div>
      <div class="analytics-chart-card">
        <div class="analytics-chart-head">
          <div>
            <h4>Division Distribution</h4>
            <p>Students across configured divisions</p>
          </div>
        </div>
        ${USERS.student.length > 0 ? `
          <div class="analytics-canvas-wrap">
            <canvas id="adminDashboardDivisionChart" aria-label="Student division distribution doughnut chart" role="img"></canvas>
          </div>
        ` : `
          <div class="analytics-empty-state">
            <div class="analytics-empty-icon" aria-hidden="true">${renderIcon("school", 22)}</div>
            <strong>No Division Data Yet</strong>
            <span>Division chart appears automatically once students are assigned to divisions.</span>
          </div>
        `}
      </div>
    </div>
  </section>

  <section class="panel" style="margin-top: 18px;">
    <div class="panel-head">
      <div>
        <h3>${renderIcon("book-open", 18)} Semester-wise Curriculum Overview</h3>
        <span class="badge">6 Semesters • ${totalSubjects} Subjects</span>
      </div>
      <button type="button" class="primary-btn" data-navigate="subjects" style="width: auto !important; margin: 0; padding: 6px 14px; font-size: 12.5px;">
        <span>Open Subjects Section →</span>
      </button>
    </div>
    <div class="admin-curriculum-grid">
      ${semesters.map(sem => {
    const semSubs = subjectsSource.filter(s => s.semester === sem);
    const theory = semSubs.filter(s => !isLabSubject(s)).length;
    const labs = semSubs.filter(s => isLabSubject(s)).length;
    const year = getCourseYearForSemester(sem);
    return `
          <div class="sem-overview-card">
            <div class="sem-head">
              <h5 class="sem-title">${renderIcon("book-open", 18)} ${sem}</h5>
              <span class="sem-count-pill">${semSubs.length} Subs</span>
            </div>
            <div class="sem-breakdown">
              <span>${theory} Theory</span>
              <span>•</span>
              <span>${labs} Labs</span>
            </div>
            <button type="button" class="btn-sem-jump" data-action="switch-subject-semester-filter" data-semester="${escapeHtml(sem)}">
              <span>Configure ${sem} (${year}) →</span>
            </button>
          </div>
        `;
  }).join("")}
    </div>
  </section>`;
}

function adminSubjects() {
  const subjectsSource = (ACADEMIC && ACADEMIC.subjects && ACADEMIC.subjects.length) ? ACADEMIC.subjects : SUBJECTS;
  const totalSubjects = subjectsSource.length;
  const theoryCount = subjectsSource.filter(s => !isLabSubject(s)).length;
  const labCount = subjectsSource.filter(s => isLabSubject(s)).length;
  const semesters = ["1st Semester", "2nd Semester", "3rd Semester", "4th Semester", "5th Semester", "6th Semester"];

  const semCounts = {};
  semesters.forEach(sem => {
    semCounts[sem] = subjectsSource.filter(s => s.semester === sem).length;
  });

  const currentFilter = activeSubjectSemesterFilter || "all";

  const tabsMarkup = `
    <div class="subject-filter-tabs">
      <button type="button" class="subject-tab-pill ${currentFilter === 'all' ? 'active' : ''}" data-sem-tab="all">
        <span>All Semesters</span>
        <span class="tab-chip">${totalSubjects}</span>
      </button>
      ${semesters.map(sem => `
        <button type="button" class="subject-tab-pill ${currentFilter === sem ? 'active' : ''}" data-sem-tab="${sem}">
          <span>${sem}</span>
          <span class="tab-chip">${semCounts[sem] || 0}</span>
        </button>
      `).join("")}
    </div>
  `;

  const semesterSectionsMarkup = semesters.map(sem => {
    const isVisible = (currentFilter === "all" || currentFilter === sem);
    const semSubjects = subjectsSource.filter(s => s.semester === sem);
    const semTheory = semSubjects.filter(s => !isLabSubject(s)).length;
    const semLab = semSubjects.filter(s => isLabSubject(s)).length;
    const courseYear = getCourseYearForSemester(sem);

    return `
      <div class="semester-subject-block" data-semester-block="${escapeHtml(sem)}" style="${isVisible ? '' : 'display: none;'}">
        <div class="semester-block-header">
          <div class="header-info">
            <div class="sem-icon-bubble">${renderIcon("book-open", 20)}</div>
            <div>
              <h4>${escapeHtml(sem)} <span class="sem-year-badge">${escapeHtml(courseYear)}</span></h4>
              <p class="sem-meta-text">${semSubjects.length} Total Subjects • ${semTheory} Theory • ${semLab} Practical Labs</p>
            </div>
          </div>
          <button type="button" class="primary-btn btn-add-subject-sem" data-action="open-add-subject" data-semester="${escapeHtml(sem)}">
            <span>${renderIcon("plus", 18)} Add Subject to ${escapeHtml(sem)}</span>
          </button>
        </div>

        <div class="subject-manage-grid">
          ${semSubjects.length > 0 ? semSubjects.map(s => {
      const isLab = isLabSubject(s);
      const facultyAssigned = (USERS && USERS.faculty ? USERS.faculty : []).filter(f => isActiveFaculty(f) && f.subject === s.id);
      const facultyNames = facultyAssigned.map(f => {
        const divText = (!f.division || f.division === "Both Divisions" || f.division === "All Divisions") ? "Both Divs" : f.division;
        return `${f.name} (${divText})`;
      }).join(", ");

      return `
              <div class="subject-manage-card" data-subject-item="${escapeHtml(s.id)}" data-subject-name="${escapeHtml((s.name || '').toLowerCase())}" data-subject-short="${escapeHtml((s.short || '').toLowerCase())}" data-subject-id="${escapeHtml((s.id || '').toLowerCase())}" data-subject-semester="${escapeHtml(sem)}">
                <div class="card-top">
                  <h5 class="subject-title">${escapeHtml(s.short)}</h5>
                  <div class="subject-type-badge ${isLab ? 'badge-lab' : 'badge-theory'}">
                    ${isLab ? 'Practical Lab' : 'Theory'}
                  </div>
                </div>
                <div class="card-body">
                  <p class="subject-fullname" title="${escapeHtml(s.name)}">${escapeHtml(s.name)}</p>
                  <div class="subject-meta-row">
                    <span class="subject-code-tag">Code: <code>${escapeHtml(s.id)}</code></span>
                    <span class="subject-sem-tag">${escapeHtml(s.semester)}</span>
                  </div>
                  ${facultyNames ? `<div class="faculty-assigned-text">${renderIcon("presentation", 18)} <span>${escapeHtml(facultyNames)}</span></div>` : `<div class="faculty-assigned-text unassigned">${renderIcon("circle", 12)} No faculty assigned</div>`}
                </div>
                <div class="card-actions">
                  <button type="button" class="btn-action-edit" data-action="open-edit-subject" data-subject-id="${escapeHtml(s.id)}" title="Edit Subject Details">
                    <span>${renderIcon("pen-square", 18)} Edit</span>
                  </button>
                  <button type="button" class="btn-action-delete" data-action="delete-subject" data-subject-id="${escapeHtml(s.id)}" title="Delete Subject">
                    <span>${renderIcon("trash-2", 18)} Delete</span>
                  </button>
                </div>
              </div>
            `;
    }).join("") : `
            <div class="empty-state-box">
              <span class="empty-icon">${renderIcon("folder-open", 38)}</span>
              <p>No subjects configured for ${escapeHtml(sem)} yet.</p>
              <button type="button" class="secondary-btn" data-action="open-add-subject" data-semester="${escapeHtml(sem)}">${renderIcon("plus", 18)} Add Subject to ${escapeHtml(sem)}</button>
            </div>
          `}
        </div>
      </div>
    `;
  }).join("");

  return `
    <div class="subjects-page-container">
      <div class="subjects-header-banner">
        <div class="banner-content">
          <h2>Semester-wise Subjects Management</h2>
          <p>Configure curriculum, core courses, language electives, and practical laboratory subjects across all 6 semesters.</p>
        </div>
      </div>

      <div class="stat-grid" style="margin-bottom: 20px;">
        <div class="stat"><span>${renderIcon("book-open", 18)}</span><b>${totalSubjects}</b><small>Total Subjects</small></div>
        <div class="stat"><b>${theoryCount}</b><small>Theory Courses</small></div>
        <div class="stat"><b>${labCount}</b><small>Practical Labs</small></div>
        <div class="stat"><span>${renderIcon("layers", 18)}</span><b>6 Semesters</b><small>BCA Curriculum</small></div>
      </div>

      <section class="panel subject-management-panel">
        <div class="panel-head-controls">
          <div class="search-box-wrap">
            <span class="search-icon">${renderIcon("search", 16)}</span>
            <input type="search" id="subjectSearchInput" placeholder="Search subjects by full name, short name, or subject code..." aria-label="Search Subjects">
          </div>
          ${tabsMarkup}
        </div>

        <div id="semesterSectionsContainer">
          ${semesterSectionsMarkup}
        </div>
      </section>
    </div>
  `;
}

function initAdminSubjectsPage() {
  const searchInput = $("subjectSearchInput");
  if (searchInput) {
    searchInput.addEventListener("input", filterSubjectsView);
  }

  document.querySelectorAll("[data-sem-tab]").forEach(btn => {
    btn.addEventListener("click", () => {
      activeSubjectSemesterFilter = btn.dataset.semTab;
      document.querySelectorAll("[data-sem-tab]").forEach(b => b.classList.toggle("active", b === btn));
      filterSubjectsView();
    });
  });
}

function filterSubjectsView() {
  const searchInput = $("subjectSearchInput");
  const query = searchInput ? searchInput.value.trim().toLowerCase() : "";
  const activeSem = activeSubjectSemesterFilter || "all";

  document.querySelectorAll("[data-semester-block]").forEach(block => {
    const sem = block.dataset.semesterBlock;
    const matchesSem = (activeSem === "all" || activeSem === sem);

    if (!matchesSem) {
      block.style.display = "none";
      return;
    }

    let visibleCardsInBlock = 0;
    const cards = block.querySelectorAll(".subject-manage-card");
    cards.forEach(card => {
      const name = card.dataset.subjectName || "";
      const short = card.dataset.subjectShort || "";
      const id = card.dataset.subjectId || "";
      const matchesQuery = !query || name.includes(query) || short.includes(query) || id.includes(query);

      card.style.display = matchesQuery ? "" : "none";
      if (matchesQuery) visibleCardsInBlock++;
    });

    if (cards.length === 0) {
      block.style.display = matchesSem ? "" : "none";
    } else {
      block.style.display = (matchesSem && (visibleCardsInBlock > 0 || !query)) ? "" : "none";
    }
  });
}

async function logout() {
  const prevUsername = currentUser && currentUser.username ? currentUser.username : "";

  if (typeof window.logoutUser === "function") {
    try {
      await window.logoutUser({ skipNavigate: true });
    } catch (_) {}
  } else {
    try {
      await fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" }
      }).catch(() => {});
    } catch (_) {}
    try {
      sessionStorage.removeItem("portalUser");
      sessionStorage.removeItem("portalAuthToken");
      localStorage.removeItem("portalAuthToken");
    } catch (_) {}
    currentUser = null;
  }

  if (prevUsername) {
    clearStoredFacultyUiSubject(prevUsername);
  }

  try {
    resetAttendanceFilters();
  } catch (e) {
    console.warn("resetAttendanceFilters error on logout:", e);
  }

  sessionStorage.removeItem("portalUser");
  setStoredAuthToken("");
  currentUser = null;
  USERS = JSON.parse(JSON.stringify(DEFAULT_USERS));
  ACADEMIC = loadAcademicData();
  cachedAcademicYears = [];
  activeAcademicYearCache = null;
  window.activeInstitutionalAcademicYear = null;
  window.__cachedSyllabi = [];
  window.__selectedSyllabusAcademicYear = null;
  if (typeof r4dResetSessionStates === "function") r4dResetSessionStates();
  if (typeof resetAcademicHydrationState === "function") resetAcademicHydrationState();
  adminFacultyTab = "active";
  adminFacultyRegState = {
    loaded: false,
    loading: false,
    error: "",
    items: [],
    counts: { pending: 0, approvedSelfRegistered: 0, activeFaculty: 0, rejected: 0, total: 0 }
  };

  activeTimetableSemester = "";
  activeTimetableDivision = "";
  currentTimetableDoc = null;
  loadedTimetableCacheKey = "";
  timetableLoadError = "";
  isTimetableEditMode = false;
  facultySubjectViewData = [];
  if (typeof invalidateFacultyDashboardScheduleCache === "function") invalidateFacultyDashboardScheduleCache();
  if ($("sidebarNav")) $("sidebarNav").innerHTML = "";
  if ($("content")) $("content").innerHTML = "";
  updateFacultySubjectSwitcher();
  window.location.hash = "";

  try {
    if (typeof cleanupClassNotifications === "function") {
      cleanupClassNotifications();
    }
  } catch (e) { }

  try {
    const notifContainer = document.getElementById("classNotificationContainer");
    if (notifContainer) notifContainer.remove();
    if (typeof clearPendingNotificationPrompt === "function") {
      clearPendingNotificationPrompt();
    }
  } catch (e) { }

  try {
    document.querySelectorAll(".modal-backdrop, .schedule-modal-backdrop, #aiAnalysisModal").forEach(m => m.classList.add("hidden"));
    document.querySelectorAll(".signup-modal").forEach(m => m.classList.remove("hidden"));
    if (typeof closeSignupModal === "function") closeSignupModal();
  } catch (e) { }

  const appEl = $("app");
  const loginEl = $("loginPage");
  const signupEl = $("signupPage");
  const homeEl = $("publicHome");
  if (appEl) {
    appEl.classList.add("hidden");
    appEl.classList.remove("stu-sidebar-collapsed");
    appEl.removeAttribute("data-portal-role");
  }
  document.body.classList.remove("stu-drawer-open");
  if (loginEl) {
    loginEl.classList.add("hidden");
    loginEl.style.setProperty("display", "none", "important");
  }
  if (signupEl) {
    signupEl.classList.add("hidden");
    signupEl.style.setProperty("display", "none", "important");
  }
  if (homeEl) {
    homeEl.classList.remove("hidden");
    homeEl.style.removeProperty("display");
  }

  try {
    resetLoginForm();
  } catch (e) { }

  window.scrollTo({ top: 0, behavior: "smooth" });
}



// Login background effects: dynamic particles and object timing
(function initLoginEffects() {
  const containers = document.querySelectorAll('.login-particles');
  if (!containers.length) return;
  const rand = (min, max) => Math.random() * (max - min) + min;

  // generate small sprinkle particles for each auth container
  containers.forEach(container => {
    const count = 30;
    for (let i = 0; i < count; i++) {
      const p = document.createElement('div');
      p.className = 'particle';
      const size = Math.floor(rand(6, 18));
      p.style.width = size + 'px';
      p.style.height = size + 'px';
      p.style.left = Math.floor(rand(2, 96)) + '%';
      p.style.bottom = Math.floor(rand(6, 70)) + '%';
      p.style.opacity = (rand(.35, 1)).toFixed(2);
      p.style.animationDuration = (rand(3.5, 9)).toFixed(2) + 's';
      p.style.animationDelay = (-rand(0, 9)).toFixed(2) + 's';
      p.style.filter = 'blur(' + (rand(0, 3)).toFixed(1) + 'px)';
      container.appendChild(p);
    }
  });

  // randomize object animation timing for a more organic look
  document.querySelectorAll('.login-objects .obj').forEach(el => {
    el.style.animationDuration = (rand(5.5, 9.5)).toFixed(2) + 's';
    el.style.animationDelay = (-rand(0, 5)).toFixed(2) + 's';
    // tiny x-offset variation
    el.style.transform = `translateX(${Math.floor(rand(-6, 6))}px)`;
  });
})();



function syncTimetableToBackend() {
  if (!currentUser || (currentUser.role !== "faculty" && currentUser.role !== "admin")) return;
  if (Array.isArray(ACADEMIC.timetable)) {
    authenticatedFetch(API_BASE_URL + "/api/timetable/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ timetable: ACADEMIC.timetable })
    }).catch(e => console.warn("Timetable backend sync warning:", e));
  }
}

function syncAcademicDataToBackend() {
  if (!currentUser || currentUser.role !== "admin") {
    if (currentUser && currentUser.role === "faculty") {
      return Promise.resolve({
        success: false,
        status: 403,
        message: "Faculty operations use scoped academic endpoints rather than monolithic sync."
      });
    }
    return Promise.resolve({ success: true });
  }
  if (!ACADEMIC) return Promise.resolve({ success: true });
  return authenticatedFetch(API_BASE_URL + "/api/academic/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: ACADEMIC })
  }).then(async r => {
    try {
      const json = await r.json();
      if (!r.ok) {
        if (r.status === 403) {
          console.warn("Academic data backend sync forbidden:", json && json.message);
        }
        return { success: false, status: r.status, message: (json && json.message) || getStatusErrorMessage(r.status, "Academic data sync failed.") };
      }
      return json || { success: true };
    } catch (_) {
      return { success: r.ok, status: r.status, message: getStatusErrorMessage(r.status, "Academic data sync failed.") };
    }
  }).catch(e => {
    console.warn("Academic data backend sync error:", e);
    return { success: false, status: 0, networkError: true, message: e.message || "Unable to connect to the server. Please check your connection and try again." };
  });
}

function createInitialAcademicHydrationState(ownerKey = "") {
  return {
    ownerKey: String(ownerKey || ""),
    status: "idle",
    hasHydratedOnce: false,
    lastStatus: 0,
    lastCode: "",
    lastErrorMessage: "",
    placementVerificationRequired: false
  };
}

let _academicHydrationState = createInitialAcademicHydrationState();
let _hydrateAcademicInFlight = null;
let _lastHydratedAcademicSig = "";

function resetAcademicHydrationState(nextOwnerKey = "") {
  _academicHydrationState = createInitialAcademicHydrationState(nextOwnerKey);
  _hydrateAcademicInFlight = null;
  _lastHydratedAcademicSig = "";
}

function getCurrentHydrationOwnerKey() {
  if (!currentUser) return "";
  return `${String(currentUser.role || "").trim().toLowerCase()}:${String(currentUser.username || "").trim().toLowerCase()}`;
}

function shouldBlockEmptyStudentAcademicView() {
  return Boolean(
    currentUser &&
    currentUser.role === "student" &&
    _academicHydrationState &&
    !_academicHydrationState.hasHydratedOnce &&
    (_academicHydrationState.status === "error" ||
      _academicHydrationState.status === "loading" ||
      _academicHydrationState.placementVerificationRequired)
  );
}

function renderStudentAcademicHydrationBannerHtml(sectionName = "records") {
  if (!currentUser || currentUser.role !== "student" || !_academicHydrationState) return "";
  if (_academicHydrationState.hasHydratedOnce && !_academicHydrationState.placementVerificationRequired) {
    return "";
  }
  const activeOwner = getCurrentHydrationOwnerKey();
  if (_academicHydrationState.ownerKey && activeOwner && _academicHydrationState.ownerKey !== activeOwner) {
    return "";
  }

  if (_academicHydrationState.status === "loading" && !_academicHydrationState.hasHydratedOnce) {
    return `<section class="panel stu-page-panel stu-hydration-panel is-loading" role="status" aria-live="polite">
      <div class="stu-hydration-body">
        <span class="stu-hydration-icon is-info" aria-hidden="true">${renderIcon("loader-2", 20)}</span>
        <div class="stu-hydration-copy">
          <h4>Loading Academic Records</h4>
          <p>Synchronizing your verified ${escapeHtml(sectionName)} data with the server...</p>
        </div>
      </div>
    </section>`;
  }

  const isPlacementReq = Boolean(
    _academicHydrationState.placementVerificationRequired ||
    _academicHydrationState.lastCode === "PLACEMENT_VERIFICATION_REQUIRED" ||
    _academicHydrationState.lastCode === "OFFICIAL_PLACEMENT_REQUIRED"
  );

  if (isPlacementReq) {
    const hasPendingBanner = String(currentUser.placementState || "").trim().toLowerCase() === "student_modified_pending_review";
    if (hasPendingBanner) {
      return `<section class="panel stu-page-panel stu-hydration-panel is-warn" role="status">
        <div class="stu-hydration-body">
          <span class="stu-hydration-icon is-warn" aria-hidden="true">${renderIcon("shield-check", 20)}</span>
          <div class="stu-hydration-copy">
            <h4>Official Placement Review Required</h4>
            <p>Your ${escapeHtml(sectionName)} view will unlock automatically once administration confirms your official semester and division placement.</p>
          </div>
        </div>
      </section>`;
    }
    return `<section class="panel stu-page-panel stu-hydration-panel is-warn" role="status">
      <div class="stu-hydration-body">
        <span class="stu-hydration-icon is-warn" aria-hidden="true">${renderIcon("alert-triangle", 20)}</span>
        <div class="stu-hydration-copy">
          <h4>Official Placement Verification Pending</h4>
          <p>Your academic placement has not yet been verified by administration. Verified ${escapeHtml(sectionName)} records cannot be displayed until placement verification is completed.</p>
        </div>
      </div>
    </section>`;
  }

  if (_academicHydrationState.status !== "error") return "";

  if (_academicHydrationState.lastStatus === 403) {
    return `<section class="panel stu-page-panel stu-hydration-panel is-error" role="alert">
      <div class="stu-hydration-body">
        <span class="stu-hydration-icon is-error" aria-hidden="true">${renderIcon("lock", 20)}</span>
        <div class="stu-hydration-copy">
          <h4>Access Restricted</h4>
          <p>${escapeHtml(_academicHydrationState.lastErrorMessage || `You are not currently authorized to view ${sectionName} records.`)}</p>
        </div>
      </div>
    </section>`;
  }

  const isNetwork = !_academicHydrationState.lastStatus || _academicHydrationState.lastStatus === 0;
  const heading = isNetwork ? "Unable to Connect to Server" : `Temporary Server Error (HTTP ${_academicHydrationState.lastStatus})`;
  const detail = _academicHydrationState.lastErrorMessage || (isNetwork
    ? `Could not load your ${sectionName} data due to a network connection issue. Check your connection and try again.`
    : `The server could not load your ${sectionName} data right now. Please try again shortly.`);

  return `<section class="panel stu-page-panel stu-hydration-panel is-error" role="alert">
    <div class="stu-hydration-body">
      <span class="stu-hydration-icon is-error" aria-hidden="true">${renderIcon("alert-triangle", 20)}</span>
      <div class="stu-hydration-copy">
        <h4>${escapeHtml(heading)}</h4>
        <p>${escapeHtml(detail)}</p>
      </div>
      <div class="stu-hydration-actions">
        <button type="button" class="stu-btn-primary" data-action="retry-academic-hydration">
          ${renderIcon("rotate-cw", 15)}<span>Retry</span>
        </button>
      </div>
    </div>
  </section>`;
}

async function hydrateAcademicDataFromServer(options = {}) {
  if (!getStoredAuthToken() && !currentUser) return { success: false, changed: false };
  const opts = (options && typeof options === "object") ? options : {};
  const force = Boolean(opts.force);
  const skipRender = Boolean(opts.skipRender);

  const activeOwnerKey = getCurrentHydrationOwnerKey();
  if (activeOwnerKey && _academicHydrationState.ownerKey !== activeOwnerKey) {
    resetAcademicHydrationState(activeOwnerKey);
    ACADEMIC = loadAcademicData();
  } else if (!activeOwnerKey && _academicHydrationState.ownerKey) {
    resetAcademicHydrationState("");
  } else if (!_academicHydrationState.ownerKey && activeOwnerKey) {
    _academicHydrationState.ownerKey = activeOwnerKey;
  }

  if (_hydrateAcademicInFlight && !force) {
    return _hydrateAcademicInFlight;
  }

  if (!_academicHydrationState.hasHydratedOnce && _academicHydrationState.status !== "error") {
    _academicHydrationState.status = "loading";
  }

  const reqOwnerKey = activeOwnerKey;
  const run = (async () => {
    try {
      const res = await authenticatedFetch(API_BASE_URL + "/api/academic/data");
      let json = null;
      try {
        json = await res.json();
      } catch (_) {
        json = null;
      }

      if (getCurrentHydrationOwnerKey() !== reqOwnerKey) {
        return { success: false, changed: false, staleAccount: true };
      }

      if (res.ok && json && json.success && json.data) {
        if (json.placementVerificationRequired === true) {
          _academicHydrationState.ownerKey = reqOwnerKey;
          _academicHydrationState.placementVerificationRequired = true;
          _academicHydrationState.lastStatus = res.status;
          _academicHydrationState.lastCode = "PLACEMENT_VERIFICATION_REQUIRED";
          _academicHydrationState.lastErrorMessage = "";
          if (!_academicHydrationState.hasHydratedOnce) {
            _academicHydrationState.status = "error";
            if (Array.isArray(json.data.subjects) && json.data.subjects.length) {
              ACADEMIC.subjects = json.data.subjects;
            }
            if (json.data.divisions) {
              ACADEMIC.divisions = normalizeAcademicDivisions(json.data.divisions);
            }
            if (json.data.activeAcademicYear) {
              window.activeInstitutionalAcademicYear = json.data.activeAcademicYear;
            }
            if (!skipRender && typeof render === "function" && currentUser && currentUser.role === "student") {
              render({ skipBackgroundHydrate: true, preserveMotion: true });
            }
          }
          return { success: false, changed: false, placementVerificationRequired: true };
        }

        const nextSig = JSON.stringify(json.data);
        const dataChanged = nextSig !== _lastHydratedAcademicSig;
        _lastHydratedAcademicSig = nextSig;

        const serverAcademic = normalizeAcademicData(json.data);
        if (!serverAcademic.subjects || !serverAcademic.subjects.length) {
          serverAcademic.subjects = JSON.parse(JSON.stringify(SUBJECTS));
        }
        serverAcademic.divisions = normalizeAcademicDivisions(serverAcademic.divisions);
        ACADEMIC = serverAcademic;
        if (json.data.activeAcademicYear) {
          window.activeInstitutionalAcademicYear = json.data.activeAcademicYear;
        }
        const wasReady = _academicHydrationState.hasHydratedOnce;
        _academicHydrationState = {
          ownerKey: reqOwnerKey,
          status: "ready",
          hasHydratedOnce: true,
          lastStatus: 200,
          lastCode: "",
          lastErrorMessage: "",
          placementVerificationRequired: false
        };
        if (dataChanged || force || !wasReady) {
          fetchAcademicYearsData().catch(() => {});
          window.dispatchEvent(new CustomEvent("academicDataUpdated"));
          updateNotesBadges();
          if (!skipRender && typeof render === "function" && (force || !wasReady || !isUserInteractingInsideContent())) {
            render({ skipBackgroundHydrate: true, preserveMotion: true });
          }
        }
        return { success: true, changed: dataChanged };
      }

      const errStatus = Number(res.status || 0);
      const errCode = (json && typeof json.code === "string") ? json.code : "";
      const errMsg = (json && typeof json.message === "string")
        ? json.message
        : (typeof getStatusErrorMessage === "function"
          ? getStatusErrorMessage(errStatus, "Failed to load academic data.")
          : "Failed to load academic data.");

      if (errStatus === 403) {
        console.warn("Access forbidden when fetching academic data.");
      }

      _academicHydrationState.ownerKey = reqOwnerKey;
      _academicHydrationState.lastStatus = errStatus;
      _academicHydrationState.lastCode = errCode;
      _academicHydrationState.lastErrorMessage = errMsg;
      _academicHydrationState.placementVerificationRequired =
        errCode === "PLACEMENT_VERIFICATION_REQUIRED" || errCode === "OFFICIAL_PLACEMENT_REQUIRED";

      if (!_academicHydrationState.hasHydratedOnce) {
        _academicHydrationState.status = "error";
        if (!skipRender && typeof render === "function" && currentUser && currentUser.role === "student" && $("app") && !$("app").classList.contains("hidden")) {
          render({ skipBackgroundHydrate: true, preserveMotion: true });
        }
      }
      return { success: false, changed: false, status: errStatus };
    } catch (e) {
      if (getCurrentHydrationOwnerKey() !== reqOwnerKey) {
        return { success: false, changed: false, staleAccount: true };
      }
      console.warn("Could not hydrate academic data from MongoDB backend:", e);
      _academicHydrationState.ownerKey = reqOwnerKey;
      _academicHydrationState.lastStatus = 0;
      _academicHydrationState.lastCode = "NETWORK_ERROR";
      _academicHydrationState.lastErrorMessage = (e && e.message) || "Unable to connect to the server.";
      _academicHydrationState.placementVerificationRequired = false;

      if (!_academicHydrationState.hasHydratedOnce) {
        _academicHydrationState.status = "error";
        if (!skipRender && typeof render === "function" && currentUser && currentUser.role === "student" && $("app") && !$("app").classList.contains("hidden")) {
          render({ skipBackgroundHydrate: true, preserveMotion: true });
        }
      }
      return { success: false, changed: false, error: e };
    } finally {
      if (_hydrateAcademicInFlight === run) {
        _hydrateAcademicInFlight = null;
      }
    }
  })();

  if (!force) {
    _hydrateAcademicInFlight = run;
  }
  return run;
}

// Global delegated click handler for Student Assignment Status buttons with instant 0ms UI toggle
document.addEventListener("click", e => {
  const navBtn = e.target.closest("[data-nav-target]");
  if (navBtn) {
    const target = navBtn.dataset.navTarget;
    if (target) {
      navigate(target);
      return;
    }
  }

  const studentStatusBtn = e.target.closest(".btn-student-toggle-status");
  if (studentStatusBtn) {
    e.preventDefault();
    const studentUsername = studentStatusBtn.dataset.student;
    if (currentUser && (String(currentUser.status || "active").trim().toLowerCase() || "active") === "graduated") {
      showToast("Graduated accounts have read-only archive access and cannot modify assignment submissions.", "error");
      return;
    }

    const title = decodeURIComponent(studentStatusBtn.dataset.title || "");
    const subject = studentStatusBtn.dataset.subject;
    const due = studentStatusBtn.dataset.due;
    const nextStatus = studentStatusBtn.dataset.nextStatus;

    // 1. Instant local update
    const normUser = String(studentUsername || "").trim().toLowerCase();
    const normTitle = String(title || "").trim().toLowerCase();
    const todayISO = getTodayISODate();

    let assign = (ACADEMIC.assignments || []).find(a =>
      String(a.student || "").trim().toLowerCase() === normUser &&
      String(a.title || "").trim().toLowerCase() === normTitle &&
      (!due || String(a.due || "").trim() === String(due).trim())
    );
    if (!assign) {
      assign = (ACADEMIC.assignments || []).find(a =>
        String(a.student || "").trim().toLowerCase() === normUser &&
        String(a.title || "").trim().toLowerCase() === normTitle
      );
    }

    const activeAssignmentYear = String(
      (assign && assign.academicYear) ||
      window.activeInstitutionalAcademicYear ||
      (typeof activeAcademicYearCache !== "undefined" && activeAcademicYearCache && activeAcademicYearCache.yearCode) ||
      (ACADEMIC && ACADEMIC.activeAcademicYear) ||
      ""
    ).trim();
    if (!activeAssignmentYear) {
      showToast("No active academic year configured. Assignment status update blocked.", "error");
      return;
    }

    if (assign) {
      assign.status = nextStatus;
      assign.submittedDate = nextStatus === "Submitted" ? todayISO : "";
      saveAcademicData();
    }

    // 2. Call backend endpoint to save to MongoDB & sync files
    authenticatedFetch(`${API_BASE_URL}/api/academic/assignment-status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        academicYear: activeAssignmentYear,
        studentUsername,
        title,
        subject,
        due,
        status: nextStatus
      })
    }).then(res => {
      if (res.ok) {
        showToast(nextStatus === "Submitted" ? "Assignment marked as Submitted!" : "Assignment set back to Pending.", "success");
      } else {
        showToast("Assignment status update failed on server.", "error");
      }
      render();
    }).catch(err => {
      console.warn("Assignment status sync notice:", err);
      render();
    });
    return;
  }

  const statusBtn = e.target.closest(".btn-faculty-set-status");
  if (statusBtn) {
    e.preventDefault();
    const studentUsername = statusBtn.dataset.student;
    const title = decodeURIComponent(statusBtn.dataset.title || "");
    const due = statusBtn.dataset.due;
    const newStatus = statusBtn.dataset.status;

    const normUser = String(studentUsername || "").trim().toLowerCase();
    const normTitle = String(title || "").trim().toLowerCase();
    const todayISO = getTodayISODate();

    let assign = ACADEMIC.assignments.find(a =>
      String(a.student || "").trim().toLowerCase() === normUser &&
      String(a.title || "").trim().toLowerCase() === normTitle &&
      (!due || String(a.due || "").trim() === String(due).trim())
    );
    if (!assign) {
      assign = ACADEMIC.assignments.find(a =>
        String(a.student || "").trim().toLowerCase() === normUser &&
        String(a.title || "").trim().toLowerCase() === normTitle
      );
    }
    if (!assign) {
      const idx = parseInt(statusBtn.dataset.assignIndex, 10);
      if (!isNaN(idx)) {
        const subjectList = getSubjectAssignments(currentUser ? currentUser.subject : "");
        assign = subjectList[idx];
      }
    }

    const activeYear = (assign && assign.academicYear) || getActiveOperationalAcademicYear();
    if (!activeYear) {
      showToast("No active academic year configured. Assignment status update blocked.", "error");
      return;
    }

    withActionLock(statusBtn, async () => {
      const res = await apiRequest("/api/academic/assignment-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          academicYear: activeYear,
          ...(assign && (assign.assignmentId || assign.id) ? { assignmentId: assign.assignmentId || assign.id } : {}),
          studentUsername,
          title,
          due,
          status: newStatus
        })
      });

      if (!res || res.success === false) {
        showToast(formatScopedApiError(res, "Failed to update assignment submission status."), "error");
        return;
      }

      if (assign) {
        assign.status = newStatus;
        assign.submittedDate = (res.assignment && res.assignment.submittedDate !== undefined)
          ? res.assignment.submittedDate
          : (newStatus === "Submitted" ? (assign.submittedDate || todayISO) : "");
        saveAcademicData({ skipBackendSync: true });
      }

      const toggleGroup = statusBtn.closest(".pa-toggle-group");
      if (toggleGroup) {
        toggleGroup.querySelectorAll(".btn-faculty-set-status").forEach(btn => {
          if (btn.dataset.status === newStatus) btn.classList.add("active");
          else btn.classList.remove("active");
        });
      }
      const tr = statusBtn.closest("tr");
      if (tr) {
        const tds = tr.querySelectorAll("td");
        if (tds && tds[6]) {
          tds[6].innerHTML = newStatus === "Submitted"
            ? formatDateDDOrdinalMonth((assign && assign.submittedDate) || todayISO)
            : `<span style="color:#94a3b8;">Not Submitted</span>`;
        }
      }
      showToast(`Marked as ${newStatus}.`, "success");
    });
    return;
  }

  const deleteBtn = e.target.closest(".btn-delete-assignment");
  if (deleteBtn) {
    e.preventDefault();
    const studentUsername = deleteBtn.dataset.student;
    const title = decodeURIComponent(deleteBtn.dataset.title || "");

    const normUser = String(studentUsername || "").trim().toLowerCase();
    const normTitle = String(title || "").trim().toLowerCase();

    const st = (USERS.student || []).find(u => String(u.username).toLowerCase() === normUser);
    const studentName = st ? st.name : studentUsername;

    if (!confirm(`Delete assignment "${title}" for ${studentName}?`)) return;

    let assign = ACADEMIC.assignments.find(a =>
      String(a.student || "").trim().toLowerCase() === normUser &&
      String(a.title || "").trim().toLowerCase() === normTitle
    );
    if (!assign) {
      const idx = parseInt(deleteBtn.dataset.assignIndex, 10);
      if (!isNaN(idx)) {
        const subjectList = getSubjectAssignments(currentUser ? currentUser.subject : "");
        assign = subjectList[idx];
      }
    }

    withActionLock(deleteBtn, async () => {
      const targetId = assign ? (assign.assignmentId || assign.id || "") : "";
      const activeYear = (assign && assign.academicYear) || getActiveOperationalAcademicYear();
      if (targetId) {
        const params = new URLSearchParams();
        if (studentUsername) params.set("student", studentUsername);
        if (activeYear) params.set("academicYear", activeYear);
        const res = await apiRequest(`/api/academic/assignments/${encodeURIComponent(targetId)}?${params.toString()}`, { method: "DELETE" });
        if (!res || res.success === false) {
          showToast(formatScopedApiError(res, "Failed to delete assignment record."), "error");
          return;
        }
      }

      const tr = deleteBtn.closest("tr");
      if (tr) tr.remove();
      if (assign) {
        ACADEMIC.assignments = ACADEMIC.assignments.filter(a => a !== assign);
      }
      saveAcademicData({ skipBackendSync: true });
      showToast("Assignment deleted successfully!", "success");
    }, { loadingText: "Deleting..." });
    return;
  }

  const clearAllBtn = e.target.closest("#btnClearAllAssignments, .btn-clear-all");
  if (clearAllBtn) {
    e.preventDefault();
    if (!currentUser || currentUser.role !== "faculty") return;
    const subjectObj = subjectById(currentUser ? currentUser.subject : "") || { name: (currentUser ? currentUser.subject : "") || "Subject" };

    let scopeText = `ALL assignment status records for ${subjectObj.name}`;
    if (assignmentFilterDivision && assignmentFilterDivision !== "All Divisions") {
      scopeText = `all assignment status records for ${assignmentFilterDivision} in ${subjectObj.name}`;
    }

    if (!confirm(`Are you sure you want to clear ${scopeText}? This action cannot be undone.`)) return;

    withActionLock(clearAllBtn, async () => {
      const activeYear = getActiveOperationalAcademicYear();
      const params = new URLSearchParams();
      if (assignmentFilterDivision && assignmentFilterDivision !== "All Divisions") {
        params.set("division", assignmentFilterDivision);
      }
      if (activeYear) params.set("academicYear", activeYear);
      const res = await apiRequest(`/api/academic/assignments/subject/${encodeURIComponent(currentUser.subject)}?${params.toString()}`, {
        method: "DELETE"
      });
      if (!res || res.success === false) {
        showToast(formatScopedApiError(res, "Failed to clear assignments."), "error");
        return;
      }

      const facSub = String(currentUser.subject || "").trim().toLowerCase();
      const facUsernameLower = String(currentUser.username || "").trim().toLowerCase();
      const deletedIdSet = new Set(Array.isArray(res.deletedIds) ? res.deletedIds.map(String) : []);
      if (deletedIdSet.size > 0) {
        ACADEMIC.assignments = (ACADEMIC.assignments || []).filter(a => {
          if (!a) return false;
          const aid = String(a.assignmentId || a.id || "").trim();
          return !aid || !deletedIdSet.has(aid);
        });
      } else {
        ACADEMIC.assignments = (ACADEMIC.assignments || []).filter(a => {
          if (!a) return false;
          const matchSub = facSub && String(a.subject || "").trim().toLowerCase() === facSub;
          if (!matchSub) return true;
          if (activeYear && a.academicYear && !(typeof areAcademicYearsEqual === "function" ? areAcademicYearsEqual(a.academicYear, activeYear) : String(a.academicYear).trim() === activeYear)) return true;
          const owner = String(a.facultyUsername || a.authorUsername || a.createdBy || "").trim().toLowerCase();
          if (owner && owner !== facUsernameLower) return true;
          if (assignmentFilterDivision && assignmentFilterDivision !== "All Divisions") {
            const stu = (USERS.student || []).find(u => String(u.username).toLowerCase() === String(a.student).toLowerCase());
            const div = stu ? (stu.division || "Div A") : (a.targetDivision || "Div A");
            return div !== assignmentFilterDivision;
          }
          return false;
        });
      }

      saveAcademicData({ skipBackendSync: true });
      showToast("Assignment records cleared successfully!", "success");
      navigate("assignments");
    }, { loadingText: "Clearing..." });
    return;
  }
});

function openAddSubjectModal(sem) {
  const modal = $("subjectModal");
  if (!modal) return;
  $("subjectMode").value = "add";
  $("originalSubjectId").value = "";
  $("subjectIdInput").value = "";
  $("subjectIdInput").disabled = false;
  $("subjectNameInput").value = "";
  $("subjectShortInput").value = "";
  $("subjectSemesterSelect").value = sem || "1st Semester";
  $("subjectModalTitle").textContent = "Add Subject";
  $("subjectModalSubtitle").textContent = "Configure semester subject details";
  modal.classList.remove("hidden");
}

function openEditSubjectModal(subjectId) {
  const modal = $("subjectModal");
  if (!modal) return;
  const subjectsSource = (ACADEMIC && ACADEMIC.subjects && ACADEMIC.subjects.length) ? ACADEMIC.subjects : SUBJECTS;
  const s = subjectsSource.find(item => item.id === subjectId);
  if (!s) return;
  $("subjectMode").value = "edit";
  $("originalSubjectId").value = s.id;
  $("subjectIdInput").value = s.id;
  $("subjectIdInput").disabled = false; // Enabled for editing!
  $("subjectNameInput").value = s.name;
  $("subjectShortInput").value = s.short;
  $("subjectSemesterSelect").value = s.semester;
  $("subjectModalTitle").textContent = "Edit Subject";
  $("subjectModalSubtitle").textContent = "Configure semester subject details";
  modal.classList.remove("hidden");
}

function closeSubjectModal() {
  const modal = $("subjectModal");
  if (modal) modal.classList.add("hidden");
}

function deleteSubject(subjectId) {
  if (confirm("Are you sure you want to delete this subject? This might affect student marks and timetable records linked to this subject code.")) {
    const subjectsSource = (ACADEMIC && ACADEMIC.subjects && ACADEMIC.subjects.length) ? ACADEMIC.subjects : SUBJECTS;
    ACADEMIC.subjects = subjectsSource.filter(s => s.id !== subjectId);
    saveAcademicData();
    syncAcademicDataToBackend();
    render();
  }
}

function bindSubjectEvents() {
  const closeBtn = $("closeSubjectModalBtn");
  const cancelBtn = $("cancelSubjectModalBtn");
  const overlay = $("subjectModalOverlay");
  const form = $("subjectForm");

  if (closeBtn) closeBtn.onclick = closeSubjectModal;
  if (cancelBtn) cancelBtn.onclick = closeSubjectModal;
  if (overlay) overlay.onclick = closeSubjectModal;

  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const mode = $("subjectMode").value;
      const originalId = $("originalSubjectId").value;
      const id = $("subjectIdInput").value.trim().toLowerCase();
      const name = $("subjectNameInput").value.trim();
      const short = $("subjectShortInput").value.trim();
      const semester = $("subjectSemesterSelect").value;

      if (!id || !/^[a-z0-9_-]+$/i.test(id)) {
        showToast("Subject Code must be alphanumeric (letters, numbers, underscores, dashes only).", "warning");
        return;
      }

      if (!ACADEMIC.subjects || !ACADEMIC.subjects.length) {
        ACADEMIC.subjects = JSON.parse(JSON.stringify(SUBJECTS));
      }

      if (mode === "add") {
        if (ACADEMIC.subjects.some(s => s.id === id)) {
          showToast(`A subject with code '${id}' already exists.`, "warning");
          return;
        }
      } else {
        if (id !== originalId && ACADEMIC.subjects.some(s => s.id === id)) {
          showToast(`A subject with code '${id}' already exists.`, "warning");
          return;
        }
      }

      const submitBtn = form.querySelector('button[type="submit"]');
      await withActionLock(submitBtn, async () => {
        if (mode === "add") {
          ACADEMIC.subjects.push({ id, name, short, icon: "", semester });
        } else {
          const s = ACADEMIC.subjects.find(item => item.id === originalId);
          if (s) {
            s.id = id;
            s.name = name;
            s.short = short;
            s.icon = "";
            s.semester = semester;
          }

          // Cascade rename to other entities (timetable, students data, faculty profile)
          if (id !== originalId) {
            // Update timetable entries
            if (Array.isArray(ACADEMIC.timetable)) {
              ACADEMIC.timetable.forEach(entry => {
                if (entry.subject === originalId) {
                  entry.subject = id;
                }
              });
            }
            // Update student records (attendance, marks)
            if (ACADEMIC.students) {
              Object.keys(ACADEMIC.students).forEach(username => {
                const stud = ACADEMIC.students[username];
                if (stud) {
                  if (stud.attendance && stud.attendance[originalId] !== undefined) {
                    stud.attendance[id] = stud.attendance[originalId];
                    delete stud.attendance[originalId];
                  }
                  if (stud.marks && stud.marks[originalId] !== undefined) {
                    stud.marks[id] = stud.marks[originalId];
                    delete stud.marks[originalId];
                  }
                }
              });
            }

            // Update faculty members
            if (USERS && Array.isArray(USERS.faculty)) {
              USERS.faculty.forEach(fac => {
                if (fac.subject === originalId) {
                  fac.subject = id;
                }
              });
              saveUsers();
            }

            // Update current logged-in user session if they are affected
            if (currentUser && currentUser.subject === originalId) {
              currentUser.subject = id;
            }
          }
        }

        saveAcademicData();
        if (typeof syncAcademicDataToBackend === "function") {
          await syncAcademicDataToBackend();
        }
        showToast(`Subject '${name || id}' saved successfully!`, "success");
        closeSubjectModal();
        render();
      }, { loadingText: "Saving..." });
    };
  }
}

let activeDivisionYearFilter = "All Years";

function adminDivisions() {
  const divsObj = (ACADEMIC && ACADEMIC.divisions) ? normalizeAcademicDivisions(ACADEMIC.divisions) : DEFAULT_COURSE_YEAR_DIVISIONS;
  const courseYears = ["1st Year", "2nd Year", "3rd Year"];
  const students = USERS.student || [];
  const faculty = (USERS.faculty || []).filter(isActiveFaculty);
  const totalStudents = students.length;

  const totalUniqueDivisions = getAvailableDivisions().length;
  const currentFilter = activeDivisionYearFilter || "All Years";

  const tabsMarkup = `
    <div class="subject-filter-tabs" style="margin-bottom: 20px;">
      <button type="button" class="subject-tab-pill ${currentFilter === 'All Years' ? 'active' : ''}" data-div-year-tab="All Years">
        <span>All Years</span>
        <span class="tab-chip">${totalUniqueDivisions}</span>
      </button>
      ${courseYears.map(yr => {
        const count = (divsObj[yr] || []).length;
        return `
          <button type="button" class="subject-tab-pill ${currentFilter === yr ? 'active' : ''}" data-div-year-tab="${yr}">
            <span>${yr}</span>
            <span class="tab-chip">${count}</span>
          </button>
        `;
      }).join("")}
    </div>
  `;

  const yearBlocksMarkup = courseYears.map(yr => {
    const isVisible = (currentFilter === "All Years" || currentFilter === yr);
    const yrDivs = divsObj[yr] || [];
    const yrStudents = students.filter(s => {
      const sYr = s.courseYear || getCourseYearForSemester(s.semester || "1st Semester");
      return sYr === yr;
    });

    const semsCovered = yr === "1st Year" ? "1st & 2nd Semesters" : (yr === "2nd Year" ? "3rd & 4th Semesters" : "5th & 6th Semesters");

    const cardsMarkup = yrDivs.map(divName => {
      const enrolledInDiv = yrStudents.filter(s => (s.division || "Div A") === divName);
      const count = enrolledInDiv.length;
      const pct = yrStudents.length > 0 ? Math.round((count / yrStudents.length) * 100) : 0;

      const assignedFaculty = faculty.filter(f => {
        if (!f.division || f.division === "Both Divisions" || f.division === "All Divisions") return true;
        if (f.division === divName) return true;
        if (f.subjectDivisions && Object.values(f.subjectDivisions).includes(divName)) return true;
        return false;
      });

      const isRemovable = yrDivs.length > 1;

      return `
        <div class="division-manage-card" data-division-card="${escapeHtml(divName)}">
          <div>
            <div class="card-top">
              <div class="division-icon-box">${renderIcon("school", 20)}</div>
              <span class="division-badge-tag">${count} Students (${pct}%)</span>
            </div>
            <h3 class="division-title">${escapeHtml(divName)}</h3>
            <p class="division-desc">${yr} class section for attendance sheets, timetable allocations, and student batches.</p>
            
            <div class="division-stats-row">
              <div class="division-stat-pill">
                <span class="stat-label">Enrolled (${yr})</span>
                <span class="stat-num">${count}</span>
              </div>
              <div class="division-stat-pill">
                <span class="stat-label">Faculty</span>
                <span class="stat-num">${assignedFaculty.length}</span>
              </div>
            </div>
          </div>

          <div class="card-actions" style="display:flex; align-items:center; gap:8px;">
            <button type="button" class="secondary-btn" data-action="rename-division" data-div-name="${escapeHtml(divName)}" data-year="${escapeHtml(yr)}" style="margin:0; padding:6px 12px; font-size:12px; font-weight:700;">
              <span>${renderIcon("pen-square", 18)} Rename</span>
            </button>
            ${isRemovable ? `
              <button type="button" class="danger-btn" data-action="delete-division" data-div-name="${escapeHtml(divName)}" data-year="${escapeHtml(yr)}" style="margin:0; padding:6px 14px; font-size:12px; font-weight:700;">
                <span>${renderIcon("trash-2", 18)} Remove</span>
              </button>
            ` : `
              <span style="font-size:11.5px; color:#94a3b8; font-style:italic;">Primary Division (${escapeHtml(yr)})</span>
            `}
          </div>
        </div>
      `;
    }).join("");

    return `
      <div class="semester-subject-block" data-division-year-block="${escapeHtml(yr)}" style="${isVisible ? '' : 'display: none;'} margin-bottom: 24px;">
        <div class="semester-block-header" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid #e2e8f0; margin-bottom: 16px;">
          <div class="header-info" style="display: flex; align-items: center; gap: 12px;">
            <div class="sem-icon-bubble">${renderIcon("school", 20)}</div>
            <div>
              <h4 style="margin: 0; font-size: 16px; font-weight: 800; color: #1e293b; display: flex; align-items: center; gap: 8px;">
                <span>${escapeHtml(yr)} Divisions</span>
                <span class="sem-year-badge">${escapeHtml(semsCovered)}</span>
              </h4>
              <p class="sem-meta-text" style="margin: 3px 0 0 0; font-size: 12px; color: #64748b;">
                ${yrDivs.length} Active Divisions • ${yrStudents.length} Students Enrolled
              </p>
            </div>
          </div>
          <button type="button" class="primary-btn btn-add-subject-sem" data-action="open-add-division" data-year="${escapeHtml(yr)}">
            <span>+ Add Division to ${escapeHtml(yr)}</span>
          </button>
        </div>

        <div class="admin-divisions-grid">
          ${cardsMarkup}
        </div>
      </div>
    `;
  }).join("");

  return `
    <div class="welcome admin-divisions-welcome">
      <div class="admin-divisions-welcome-inner">
        <p class="eyebrow">Academic Structure Control</p>
        <div class="division-welcome-row">
          <div class="division-title-group">
            <span class="division-icon-pod" aria-hidden="true">${renderIcon("school", 20)}</span>
            <h1 class="division-welcome-title">Class Divisions Management</h1>
          </div>
          <span class="division-sync-pill" title="Real-time multi-system automatic sync active">
            <span class="status-indicator-dot auto-sync-dot" aria-hidden="true"></span>
            <span>Automatic Sync: ALWAYS ON</span>
          </span>
        </div>
      </div>
    </div>

    <div class="stat-grid">
      <div class="stat"><span>${renderIcon("school", 18)}</span><b>${totalUniqueDivisions}</b><small>Total Unique Divisions</small></div>
      <div class="stat"><span>${renderIcon("users", 18)}</span><b>${totalStudents}</b><small>Total Enrolled Students</small></div>
      <div class="stat"><span>${renderIcon("presentation", 18)}</span><b>${faculty.length}</b><small>Faculty Members</small></div>
      <div class="stat" style="background:#f0fdf4; border-color:#bbf7d0;"><span>${renderIcon("zap", 18)}</span><b style="color:#15803d;">Always ON</b><small style="color:#166534;">Auto-Sync Active (All)</small></div>
    </div>

    <section class="panel" style="margin-top: 18px;">
      <div class="panel-head" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 16px;">
        <div>
          <h3>Course Year-wise Class Divisions</h3>
          <span class="badge" style="background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; font-weight:700;">${renderIcon("zap", 18)} Multi-System Auto-Sync Active</span>
        </div>
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <button type="button" class="primary-btn" data-action="open-add-division" data-year="All Years" style="margin: 0; padding: 8px 16px; font-size: 13px; font-weight: 700; background: #0A2540;">
            <span>+ Add Division to All Years</span>
          </button>
        </div>
      </div>

      ${tabsMarkup}

      <div>
        ${yearBlocksMarkup}
      </div>
    </section>
  `;
}

function initAdminDivisionsPage() {
  document.querySelectorAll("[data-div-year-tab]").forEach(btn => {
    btn.addEventListener("click", () => {
      activeDivisionYearFilter = btn.dataset.divYearTab || "All Years";
      document.querySelectorAll("[data-div-year-tab]").forEach(b => b.classList.toggle("active", b === btn));
      const activeYear = activeDivisionYearFilter;
      document.querySelectorAll("[data-division-year-block]").forEach(block => {
        const yr = block.dataset.divisionYearBlock;
        const matches = (activeYear === "All Years" || activeYear === yr);
        block.style.display = matches ? "" : "none";
      });
    });
  });
}

function openAddDivisionModal(defaultYear = "All Years") {
  const modal = $("divisionModal");
  if (!modal) return;
  const yrSelect = $("divisionCourseYearSelect");
  if (yrSelect) {
    const validYears = ["All Years", "1st Year", "2nd Year", "3rd Year"];
    const targetYr = (defaultYear && validYears.includes(defaultYear))
      ? defaultYear
      : (activeDivisionYearFilter && validYears.includes(activeDivisionYearFilter) ? activeDivisionYearFilter : "All Years");
    yrSelect.value = targetYr;
  }
  const input = $("divisionNameInput");
  if (input) {
    input.value = "";
  }
  modal.classList.remove("hidden");
  if (input) {
    setTimeout(() => input.focus(), 50);
  }
}

function closeAddDivisionModal() {
  const modal = $("divisionModal");
  if (modal) modal.classList.add("hidden");
}

function setSelectHtmlIfChanged(selectEl, html, targetValue) {
  if (!selectEl) return;
  const normalizedHtml = String(html || "");
  if (selectEl.dataset.lastOptionsHtml !== normalizedHtml) {
    selectEl.innerHTML = normalizedHtml;
    selectEl.dataset.lastOptionsHtml = normalizedHtml;
  }
  if (targetValue !== undefined && selectEl.value !== targetValue) {
    selectEl.value = targetValue;
  }
}

function refreshAllDivisionDropdowns() {
  // 1. Signup division select (modal and pages)
  if (typeof populateSignupDivisionSelect === "function") {
    populateSignupDivisionSelect();
  }
  if (typeof populatePageDivisionSelect === "function") {
    const curDiv = $("pageSignupDivision") ? $("pageSignupDivision").value : "";
    const curYr = $("pageSignupCourseYear") ? $("pageSignupCourseYear").value : null;
    populatePageDivisionSelect(curDiv, curYr);
  }

  // 2. Student Edit Profile modal
  if ($("editProfileDivision") && currentUser && currentUser.role === "student") {
    const yr = $("editProfileCourseYear") ? $("editProfileCourseYear").value : (currentUser.courseYear || "1st Year");
    const curVal = $("editProfileDivision").value || currentUser.division || "";
    const available = getAvailableDivisions(yr);
    const nextHtml = `<option value="">Select Division</option>` + renderDivisionSelectOptions(curVal, false, "All Divisions", yr);
    setSelectHtmlIfChanged($("editProfileDivision"), nextHtml, available.includes(curVal) ? curVal : undefined);
  }

  // 3. Faculty Profile Assigned Division (read-only display)
  if ($("facultyProfileDivision") && currentUser && currentUser.role === "faculty") {
    const nextVal = currentUser.division || "Both Divisions";
    if ($("facultyProfileDivision").value !== nextVal) {
      $("facultyProfileDivision").value = nextVal;
    }
  }

  // 4. Admin Edit Faculty modal
  if ($("adminEditFacultyDivision")) {
    const curVal = $("adminEditFacultyDivision").value || "Both Divisions";
    setSelectHtmlIfChanged($("adminEditFacultyDivision"), renderFacultyDivisionSelectOptions(curVal), curVal);
  }

  // 5. Timetable division select
  if ($("timetableDivisionSelect")) {
    const sem = activeTimetableSemester || (currentUser && currentUser.semester) || "1st Semester";
    const semYr = getCourseYearForSemester(sem);
    const curVal = $("timetableDivisionSelect").value || activeTimetableDivision || "Div A";
    const nextHtml = renderDivisionSelectOptions(curVal, false, "All Divisions", semYr);
    setSelectHtmlIfChanged($("timetableDivisionSelect"), nextHtml, getAvailableDivisions(semYr).includes(curVal) ? curVal : undefined);
  }

  // 6. Attendance division select
  if ($("attDivisionSelect")) {
    const yr = attendanceFilterCourseYear || "1st Year";
    const available = getAvailableDivisions(yr);
    const curVal = attendanceFilterDivision || "";
    const isBoth = !currentUser || !currentUser.division || currentUser.division === "Both Divisions" || currentUser.division === "All Divisions";
    if (isBoth) {
      const nextHtml = `<option value="" ${!curVal ? "selected" : ""}>-- Select Division --</option>` +
        available.map(d => `<option value="${escapeHtml(d)}" ${curVal === d ? "selected" : ""}>${escapeHtml(d)}</option>`).join("");
      setSelectHtmlIfChanged($("attDivisionSelect"), nextHtml, (curVal && available.includes(curVal)) ? curVal : undefined);
    }
  }

  // 7. Generic data-populate-divisions elements
  document.querySelectorAll("[data-populate-divisions]").forEach(el => {
    const yr = el.dataset.divisionYear || null;
    const curVal = el.value || "";
    const nextHtml = renderDivisionSelectOptions(curVal, el.hasAttribute("data-include-all"), el.dataset.allLabel || "All Divisions", yr);
    setSelectHtmlIfChanged(el, nextHtml, curVal);
  });
}

async function cascadeDivisionSync({ action, courseYear, oldDivision, newDivision, fallbackDivision }) {
  const activeCascadeYear = String(
    window.activeInstitutionalAcademicYear ||
    (typeof activeAcademicYearCache !== "undefined" && activeAcademicYearCache && activeAcademicYearCache.yearCode) ||
    (ACADEMIC && ACADEMIC.activeAcademicYear) ||
    ""
  ).trim();
  if (!activeCascadeYear) {
    showToast("No active academic year configured. Division change blocked.", "error");
    return;
  }

  const yr = courseYear || "1st Year";
  const targetYears = yr === "All Years" ? ["1st Year", "2nd Year", "3rd Year"] : [yr];
  const targetSemesters = targetYears.flatMap(y => getSemestersForCourseYear(y));

  // 1. Update ACADEMIC.divisions store
  if (!ACADEMIC.divisions || typeof ACADEMIC.divisions !== "object" || Array.isArray(ACADEMIC.divisions)) {
    ACADEMIC.divisions = normalizeAcademicDivisions(ACADEMIC.divisions);
  }

  if (action === "add") {
    targetYears.forEach(y => {
      if (!Array.isArray(ACADEMIC.divisions[y])) ACADEMIC.divisions[y] = ["Div A", "Div B"];
      if (!ACADEMIC.divisions[y].some(d => d.toLowerCase() === newDivision.toLowerCase())) {
        ACADEMIC.divisions[y].push(newDivision);
      }
    });
  } else if (action === "rename") {
    targetYears.forEach(y => {
      if (Array.isArray(ACADEMIC.divisions[y])) {
        ACADEMIC.divisions[y] = ACADEMIC.divisions[y].map(d => d.toLowerCase() === oldDivision.toLowerCase() ? newDivision : d);
      }
    });
  } else if (action === "delete") {
    targetYears.forEach(y => {
      if (Array.isArray(ACADEMIC.divisions[y])) {
        ACADEMIC.divisions[y] = ACADEMIC.divisions[y].filter(d => d.toLowerCase() !== oldDivision.toLowerCase());
      }
    });
  }

  // 2. Cascade enrolled students in USERS.student
  if (Array.isArray(USERS.student) && (action === "rename" || action === "delete")) {
    const replacementDiv = action === "rename" ? newDivision : fallbackDivision;
    const modifiedStudents = [];

    USERS.student.forEach(s => {
      const sYr = s.courseYear || (typeof getCourseYearForSemester === "function" ? getCourseYearForSemester(s.semester || "1st Semester") : "1st Year");
      const inScope = targetYears.includes(sYr) || (s.semester && targetSemesters.includes(s.semester));
      if (inScope && (s.division || "Div A").toLowerCase() === oldDivision.toLowerCase()) {
        s.division = replacementDiv;
        modifiedStudents.push(s);
      }
    });

    if (ACADEMIC.students && typeof ACADEMIC.students === "object") {
      Object.keys(ACADEMIC.students).forEach(uName => {
        const stRec = ACADEMIC.students[uName];
        if (stRec && stRec.division && stRec.division.toLowerCase() === oldDivision.toLowerCase()) {
          stRec.division = replacementDiv;
        }
      });
    }

    // Persist students to MongoDB
    for (const st of modifiedStudents) {
      if (typeof updateUserOnServer === "function") {
        updateUserOnServer("student", st.username, st).catch(err => console.warn(`[DivisionSync] Student ${st.username} server update:`, err.message));
      }
    }
  }

  // 3. Cascade faculty assignments in USERS.faculty
  if (Array.isArray(USERS.faculty) && (action === "rename" || action === "delete")) {
    const replacementDiv = action === "rename" ? newDivision : fallbackDivision;
    const modifiedFaculty = [];

    USERS.faculty.forEach(f => {
      let changed = false;
      if (f.division && f.division.toLowerCase() === oldDivision.toLowerCase()) {
        f.division = replacementDiv;
        changed = true;
      }
      if (f.subjectDivisions && typeof f.subjectDivisions === "object") {
        Object.keys(f.subjectDivisions).forEach(subKey => {
          if (f.subjectDivisions[subKey] && f.subjectDivisions[subKey].toLowerCase() === oldDivision.toLowerCase()) {
            f.subjectDivisions[subKey] = replacementDiv;
            changed = true;
          }
        });
      }
      if (changed) {
        modifiedFaculty.push(f);
      }
    });

    for (const fac of modifiedFaculty) {
      if (typeof updateUserOnServer === "function") {
        updateUserOnServer("faculty", fac.username, fac).catch(err => console.warn(`[DivisionSync] Faculty ${fac.username} server update:`, err.message));
      }
    }
  }

  // 4. Cascade Timetable entries in ACADEMIC.timetable & active doc
  if (Array.isArray(ACADEMIC.timetable) && (action === "rename" || action === "delete")) {
    const replacementDiv = action === "rename" ? newDivision : fallbackDivision;
    ACADEMIC.timetable.forEach(t => {
      if (t && (t.division || "").toLowerCase() === oldDivision.toLowerCase()) {
        if (!t.semester || targetSemesters.includes(t.semester)) {
          t.division = replacementDiv;
        }
      }
    });
  }
  if (typeof currentTimetableDoc !== "undefined" && currentTimetableDoc && (action === "rename" || action === "delete")) {
    if ((currentTimetableDoc.division || "").toLowerCase() === oldDivision.toLowerCase()) {
      currentTimetableDoc.division = (action === "rename" ? newDivision : fallbackDivision);
    }
  }

  // 5. Cascade Assignments in ACADEMIC.assignments
  if (Array.isArray(ACADEMIC.assignments) && (action === "rename" || action === "delete")) {
    const replacementDiv = action === "rename" ? newDivision : "All Divisions";
    ACADEMIC.assignments.forEach(a => {
      if (a && (a.targetDivision || "").toLowerCase() === oldDivision.toLowerCase()) {
        a.targetDivision = replacementDiv;
      }
    });
  }

  // 6. Cascade Daily Attendance in ACADEMIC.dailyAttendance
  if (Array.isArray(ACADEMIC.dailyAttendance) && (action === "rename" || action === "delete")) {
    const replacementDiv = action === "rename" ? newDivision : fallbackDivision;
    ACADEMIC.dailyAttendance.forEach(att => {
      if (att && (att.division || "").toLowerCase() === oldDivision.toLowerCase()) {
        if (!att.courseYear || targetYears.includes(att.courseYear)) {
          att.division = replacementDiv;
        }
      }
    });
  }

  // 7. Cascade Study Notes in ACADEMIC.notes
  if (Array.isArray(ACADEMIC.notes) && (action === "rename" || action === "delete")) {
    const replacementDiv = action === "rename" ? newDivision : "All Divisions";
    ACADEMIC.notes.forEach(n => {
      if (n && (n.division || "").toLowerCase() === oldDivision.toLowerCase()) {
        n.division = replacementDiv;
      }
    });
  }

  // 8. Cascade Notices in ACADEMIC.notices
  if (Array.isArray(ACADEMIC.notices) && (action === "rename" || action === "delete")) {
    const replacementDiv = action === "rename" ? newDivision : "all";
    ACADEMIC.notices.forEach(n => {
      if (n && (n.targetDivision || "").toLowerCase() === oldDivision.toLowerCase()) {
        n.targetDivision = replacementDiv;
      }
    });
  }

  // 9. Cascade currentUser session
  if (currentUser && (action === "rename" || action === "delete")) {
    let sessionChanged = false;
    const replacementDiv = action === "rename" ? newDivision : fallbackDivision;
    if ((currentUser.division || "").toLowerCase() === oldDivision.toLowerCase()) {
      currentUser.division = replacementDiv;
      sessionChanged = true;
    }
    if (currentUser.role === "faculty" && currentUser.subjectDivisions) {
      Object.keys(currentUser.subjectDivisions).forEach(subKey => {
        if (currentUser.subjectDivisions[subKey] && currentUser.subjectDivisions[subKey].toLowerCase() === oldDivision.toLowerCase()) {
          currentUser.subjectDivisions[subKey] = replacementDiv;
          sessionChanged = true;
        }
      });
    }
    if (sessionChanged) {
      // Session identity is validated from the server HttpOnly cookie
    }
  }

  // 10. Cascade active filter variables
  if (action === "rename" || action === "delete") {
    const repDiv = action === "rename" ? newDivision : fallbackDivision;
    if (typeof activeTimetableDivision !== "undefined" && activeTimetableDivision.toLowerCase() === oldDivision.toLowerCase()) {
      activeTimetableDivision = repDiv;
    }
    if (typeof activeAttendanceDivision !== "undefined" && activeAttendanceDivision.toLowerCase() === oldDivision.toLowerCase()) {
      activeAttendanceDivision = repDiv;
    }
    if (typeof attendanceFilterDivision !== "undefined" && attendanceFilterDivision.toLowerCase() === oldDivision.toLowerCase()) {
      attendanceFilterDivision = repDiv;
    }
    if (typeof assignmentFilterDivision !== "undefined" && assignmentFilterDivision.toLowerCase() === oldDivision.toLowerCase()) {
      assignmentFilterDivision = action === "rename" ? newDivision : "All Divisions";
    }
  }

  // 11. Save locally
  saveAcademicData();
  if (typeof saveUsers === "function") {
    saveUsers();
  }

  // 12. Atomic Backend Cascade API Call
  try {
    const cascadeRes = await authenticatedFetch(`${API_BASE_URL}/api/academic/divisions/cascade`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        academicYear: activeCascadeYear,
        action,
        courseYear: yr,
        oldDivision,
        newDivision,
        fallbackDivision
      })
    });
    if (!cascadeRes.ok) {
      console.warn("Server division cascade warning, status:", cascadeRes.status);
    }
  } catch (err) {
    console.warn("Server division cascade network notice:", err);
  }

  // Safeguard: sync full store
  if (typeof syncAcademicDataToBackend === "function") {
    await syncAcademicDataToBackend();
  }

  // 13. Auto-refresh all UI selects across the application
  refreshAllDivisionDropdowns();

  // 14. Broadcast multi-tab synchronization event
  try {
    localStorage.setItem("campussphere_divisions_sync", String(Date.now()));
    localStorage.setItem("campussphere_academic_sync", String(Date.now()));
  } catch (_) {}

  // 15. Dispatch custom event for reactive components
  try {
    window.dispatchEvent(new CustomEvent("campussphere:divisions-updated", {
      detail: { action, courseYear: yr, oldDivision, newDivision, fallbackDivision }
    }));
  } catch (_) {}
}

function deleteDivision(divName, courseYear) {
  if (!divName) return;
  const yr = courseYear || "1st Year";
  const targetYears = yr === "All Years" ? ["1st Year", "2nd Year", "3rd Year"] : [yr];

  for (const y of targetYears) {
    const yDivs = getAvailableDivisions(y);
    if (yDivs.includes(divName) && yDivs.length <= 1) {
      alert(`Cannot remove division: At least one division must remain configured for ${y}.`);
      return;
    }
  }

  const enrolledStudents = (USERS.student || []).filter(s => {
    const sYr = s.courseYear || getCourseYearForSemester(s.semester || "1st Semester");
    return targetYears.includes(sYr) && (s.division || "Div A").toLowerCase() === divName.toLowerCase();
  });

  const remaining = getAvailableDivisions(targetYears[0]).filter(d => d.toLowerCase() !== divName.toLowerCase());
  const fallbackDiv = remaining[0] || "Div A";

  const yrLabel = yr === "All Years" ? "All Years (1st, 2nd & 3rd Year)" : yr;
  let msg = `Are you sure you want to remove "${divName}" from ${yrLabel}?`;
  if (enrolledStudents.length > 0) {
    msg = `WARNING: There are currently ${enrolledStudents.length} student(s) in ${yrLabel} assigned to "${divName}".\n\nRemoving this division will automatically reassign those students to "${fallbackDiv}" and synchronize all academic records.\n\nAre you sure you want to proceed?`;
  }

  if (!confirm(msg)) return;

  cascadeDivisionSync({
    action: "delete",
    courseYear: yr,
    oldDivision: divName,
    fallbackDivision: fallbackDiv
  }).then(() => {
    showToast(`Division '${divName}' removed from ${yrLabel}. Students and academic records reassigned to '${fallbackDiv}'.`, "success");
    render();
  }).catch(err => {
    console.error("Division deletion error:", err);
    showToast(`Failed to remove division: ${err.message}`, "error");
    render();
  });
}

async function renameDivision(divName, courseYear) {
  if (!divName) return;
  const yr = courseYear || "1st Year";
  const targetYears = yr === "All Years" ? ["1st Year", "2nd Year", "3rd Year"] : [yr];
  const yrLabel = yr === "All Years" ? "All Years" : yr;
  const newNameRaw = prompt(`Enter new division name for "${divName}" (${yrLabel}):`, divName);
  if (!newNameRaw) return;
  const newNameTrim = newNameRaw.trim();
  if (!newNameTrim || newNameTrim.toLowerCase() === divName.toLowerCase()) return;

  let formattedName = newNameTrim;
  if (/^[a-zA-Z]$/.test(newNameTrim)) {
    formattedName = `Div ${newNameTrim.toUpperCase()}`;
  } else if (/^div\s*([a-zA-Z0-9]+)$/i.test(newNameTrim)) {
    const match = newNameTrim.match(/^div\s*([a-zA-Z0-9]+)$/i);
    formattedName = `Div ${match[1].toUpperCase()}`;
  }

  if (!ACADEMIC.divisions || typeof ACADEMIC.divisions !== "object" || Array.isArray(ACADEMIC.divisions)) {
    ACADEMIC.divisions = normalizeAcademicDivisions(ACADEMIC.divisions);
  }

  for (const y of targetYears) {
    const currentDivs = getAvailableDivisions(y);
    if (currentDivs.some(d => d.toLowerCase() === formattedName.toLowerCase() && d.toLowerCase() !== divName.toLowerCase())) {
      alert(`Division "${formattedName}" already exists in ${y}.`);
      return;
    }
  }

  try {
    await cascadeDivisionSync({
      action: "rename",
      courseYear: yr,
      oldDivision: divName,
      newDivision: formattedName
    });
    showToast(`Division '${divName}' renamed to '${formattedName}' and synchronized across all records.`, "success");
  } catch (err) {
    console.error("Division rename error:", err);
    showToast(`Failed to rename division: ${err.message}`, "error");
  }
  render();
}

function bindDivisionEvents() {
  const closeBtn = $("closeDivisionModalBtn");
  const cancelBtn = $("cancelDivisionModalBtn");
  const overlay = $("divisionModalOverlay");
  const form = $("divisionForm");

  if (closeBtn) closeBtn.onclick = closeAddDivisionModal;
  if (cancelBtn) cancelBtn.onclick = closeAddDivisionModal;
  if (overlay) overlay.onclick = closeAddDivisionModal;

  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const rawInput = $("divisionNameInput") ? $("divisionNameInput").value.trim() : "";
      if (!rawInput) {
        showToast("Please enter a division name or letter.", "warning");
        return;
      }

      let formattedName = rawInput;
      if (/^[a-zA-Z]$/.test(rawInput)) {
        formattedName = `Div ${rawInput.toUpperCase()}`;
      } else if (/^div\s*([a-zA-Z0-9]+)$/i.test(rawInput)) {
        const match = rawInput.match(/^div\s*([a-zA-Z0-9]+)$/i);
        formattedName = `Div ${match[1].toUpperCase()}`;
      }

      const targetYear = ($("divisionCourseYearSelect") && $("divisionCourseYearSelect").value) ? $("divisionCourseYearSelect").value : (activeDivisionYearFilter || "1st Year");

      if (!ACADEMIC.divisions || typeof ACADEMIC.divisions !== "object" || Array.isArray(ACADEMIC.divisions)) {
        ACADEMIC.divisions = normalizeAcademicDivisions(ACADEMIC.divisions);
      }

      const targetYears = targetYear === "All Years" ? ["1st Year", "2nd Year", "3rd Year"] : [targetYear];

      if (targetYear !== "All Years") {
        const existingYearDivs = ACADEMIC.divisions[targetYear] || [];
        if (existingYearDivs.some(d => d.toLowerCase() === formattedName.toLowerCase())) {
          showToast(`Division "${formattedName}" already exists in ${targetYear}.`, "warning");
          return;
        }
      } else {
        const allAlreadyHaveIt = targetYears.every(y => (ACADEMIC.divisions[y] || []).some(d => d.toLowerCase() === formattedName.toLowerCase()));
        if (allAlreadyHaveIt) {
          showToast(`Division "${formattedName}" already exists in all course years.`, "warning");
          return;
        }
      }

      const submitBtn = form.querySelector('button[type="submit"]');
      await withActionLock(submitBtn, async () => {
        await cascadeDivisionSync({
          action: "add",
          courseYear: targetYear,
          newDivision: formattedName
        });
        showToast(`Division '${formattedName}' added successfully!`, "success");
        closeAddDivisionModal();
        render();
      }, { loadingText: "Saving..." });
    };
  }
}

// ============================================================================
// CAMPUSSPHERE — DYNAMIC ACADEMIC YEARS & CYCLES MANAGEMENT MODULE
// ============================================================================

let cachedAcademicYears = [];
let activeAcademicYearCache = null;

async function fetchAcademicYearsData() {
  try {
    const res = await authenticatedFetch(`${API_BASE_URL}/api/academic-years`);
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.academicYears)) {
        cachedAcademicYears = data.academicYears;
        activeAcademicYearCache = cachedAcademicYears.find(y => y.status === "active") || null;
        if (activeAcademicYearCache) {
          window.activeInstitutionalAcademicYear = activeAcademicYearCache.yearCode;
        } else {
          window.activeInstitutionalAcademicYear = null;
        }
      }
    }
  } catch (err) {
    console.warn("Failed to fetch academic years:", err.message);
  }
  return cachedAcademicYears;
}

function adminAcademicYears() {
  const years = Array.isArray(cachedAcademicYears) ? cachedAcademicYears : [];

  if (!years.length) {
    return `
      <div class="welcome" style="margin-bottom: 20px;">
        <div class="welcome-copy">
          <p class="eyebrow">Academic Administration • Institutional Lifecycle</p>
          <h1>Academic Years &amp; Cycles</h1>
          <p class="welcome-meta">Evolving Multi-Year Structure • Independent Semester Configurations • Zero Data Overwrites</p>
        </div>
        <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
          <button type="button" class="primary-btn" data-action="open-create-ay-modal" style="margin: 0; padding: 9px 18px; font-size: 13.5px; font-weight: 700; background: #0A2540;">
            <span>+ Create Academic Year</span>
          </button>
        </div>
      </div>

      <section class="panel" style="margin-top: 20px; text-align: center; padding: 48px 24px;">
        <div style="max-width: 500px; margin: 0 auto;">
          <span style="font-size: 40px; display: block; margin-bottom: 12px;">📅</span>
          <h3 style="font-size: 18px; color: #0A2540; margin-bottom: 8px;">No Academic Cycles Configured</h3>
          <p style="color: #64748b; font-size: 14px; margin-bottom: 20px;">
            No institutional academic cycles have been configured or loaded yet. Configure the first academic cycle to begin academic operations.
          </p>
          <button type="button" class="primary-btn" data-action="open-create-ay-modal" style="display: inline-flex; align-items: center; gap: 8px; font-weight: 700; background: #0A2540;">
            <span>+ Create Academic Year</span>
          </button>
        </div>
      </section>
    `;
  }

  const activeYear = years.find(y => y.status === "active") || null;
  const upcomingCount = years.filter(y => y.status === "upcoming").length;
  const completedCount = years.filter(y => y.status === "completed").length;

  const operationalSemesters = (activeYear && Array.isArray(activeYear.semesterConfiguration))
    ? activeYear.semesterConfiguration.filter(s => s.isOperational)
    : [];

  const formatDate = d => {
    if (!d) return "—";
    try {
      const dt = new Date(d);
      return dt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    } catch (_) { return String(d).slice(0, 10); }
  };

  const getStatusBadge = status => {
    switch (status) {
      case "active":
        return `<span class="badge" style="background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; font-weight:700;"><span style="display:inline-block; width:7px; height:7px; border-radius:50%; background:#10b981; margin-right:5px; box-shadow:0 0 0 2px rgba(16,185,129,0.3);"></span>Active Cycle</span>`;
      case "upcoming":
        return `<span class="badge" style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; font-weight:700;">Upcoming</span>`;
      case "completed":
        return `<span class="badge" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; font-weight:600;">Completed (Archive)</span>`;
      case "archived":
        return `<span class="badge" style="background:#f8fafc; color:#94a3b8; border:1px solid #e2e8f0; font-weight:600;">Archived</span>`;
      default:
        return `<span class="badge">${escapeHtml(status)}</span>`;
    }
  };

  return `
    <div class="welcome" style="margin-bottom: 20px;">
      <div class="welcome-copy">
        <p class="eyebrow">Academic Administration • Institutional Lifecycle</p>
        <h1>Academic Years &amp; Cycles</h1>
        <p class="welcome-meta">Evolving Multi-Year Structure • Independent Semester Configurations • Zero Data Overwrites</p>
      </div>
      <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
        <button type="button" class="secondary-btn" data-action="open-activate-year-modal" style="margin: 0; padding: 9px 16px; font-size: 13.5px; font-weight: 700;">
          <span>${renderIcon("arrow-right-circle", 17)} Transition / Activate Year</span>
        </button>
        <button type="button" class="primary-btn" data-action="open-create-ay-modal" style="margin: 0; padding: 9px 18px; font-size: 13.5px; font-weight: 700; background: #0A2540;">
          <span>+ Create Academic Year</span>
        </button>
      </div>
    </div>

    <div class="stat-grid">
      <div class="stat">
        <span>${renderIcon("calendar", 18)}</span>
        <b>${escapeHtml(activeYear ? activeYear.yearCode : "None")}</b>
        <small>Active Institutional Year</small>
      </div>
      <div class="stat">
        <span>${renderIcon("sliders", 18)}</span>
        <b>${operationalSemesters.length} Semesters</b>
        <small>Active Operational Count</small>
      </div>
      <div class="stat">
        <span>${renderIcon("clock", 18)}</span>
        <b>${upcomingCount}</b>
        <small>Upcoming Cycles</small>
      </div>
      <div class="stat">
        <span>${renderIcon("archive", 18)}</span>
        <b>${completedCount}</b>
        <small>Historical Years (Archived)</small>
      </div>
    </div>

    <!-- Active Year Hero Panel -->
    ${activeYear ? `
      <section class="panel" style="margin-top: 20px; border-left: 4px solid #10b981; background: linear-gradient(180deg, #f0fdf4 0%, #ffffff 60%);">
        <div class="panel-head" style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px; margin-bottom: 14px;">
          <div>
            <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 4px;">
              <h3 style="font-size: 18px; font-weight: 800; color: #065f46; margin: 0;">${escapeHtml(activeYear.title || `Academic Year ${activeYear.yearCode}`)}</h3>
              <span class="badge" style="background:#dcfce7; color:#15803d; font-weight:700; border:1px solid #86efac;">
                <span style="display:inline-block; width:7px; height:7px; border-radius:50%; background:#16a34a; margin-right:5px; box-shadow:0 0 0 2px rgba(22,163,74,0.3);"></span>CURRENT OPERATING YEAR
              </span>
            </div>
            <span style="font-size: 13px; color: #047857; font-weight: 600;">
              Duration: ${formatDate(activeYear.startDate)} – ${formatDate(activeYear.endDate)} • Cycle: <span style="text-transform: capitalize;">${escapeHtml(activeYear.activeCycle || "odd")}</span> Semesters
            </span>
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <button type="button" class="secondary-btn" data-action="configure-semesters" data-year-id="${escapeHtml(activeYear.yearCode)}" style="margin: 0; padding: 7px 14px; font-size: 13px; font-weight: 600;">
              <span>${renderIcon("sliders", 16)} Configure Semesters</span>
            </button>
          </div>
        </div>

        <div style="background: white; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px 20px; margin-top: 10px;">
          <small style="color: #64748b; font-weight: 700; text-transform: uppercase; font-size: 11px; display: block; margin-bottom: 10px; letter-spacing: 0.5px;">
            Configured Operational Semesters for this Cycle:
          </small>
          ${operationalSemesters.length > 0 ? `
            <div style="display: flex; flex-wrap: wrap; gap: 8px;">
              ${operationalSemesters.map(s => `
                <span class="chip-sm" style="background:#ecfdf5; color:#065f46; border:1px solid #a7f3d0; font-weight:700; padding:6px 12px; border-radius:8px;">
                  ✓ ${escapeHtml(s.semester)} (${escapeHtml(s.courseYear || "")})
                </span>
              `).join("")}
            </div>
          ` : `
            <p style="color: #64748b; font-size: 13px; margin: 0;">No operational semesters configured for this cycle. Click "Configure Semesters" above to set active semesters.</p>
          `}
        </div>
      </section>
    ` : `
      <section class="panel" style="margin-top: 20px; border-left: 4px solid #f59e0b; background: linear-gradient(180deg, #fffbeb 0%, #ffffff 60%);">
        <div class="panel-head" style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px;">
          <div>
            <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 4px;">
              <h3 style="font-size: 18px; font-weight: 800; color: #92400e; margin: 0;">No Active Academic Cycle</h3>
              <span class="badge" style="background:#fef3c7; color:#b45309; font-weight:700; border:1px solid #fde68a;">AWAITING ACTIVATION</span>
            </div>
            <span style="font-size: 13px; color: #78350f;">
              There is currently no active academic cycle set for the institution. You can transition or activate an upcoming year.
            </span>
          </div>
          <button type="button" class="secondary-btn" data-action="open-activate-year-modal" style="margin: 0; padding: 7px 14px; font-size: 13px; font-weight: 600;">
            <span>${renderIcon("arrow-right-circle", 16)} Activate an Academic Cycle</span>
          </button>
        </div>
      </section>
    `}

    <!-- All Academic Years Table -->
    <section class="panel" style="margin-top: 24px;">
      <div class="panel-head" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 16px;">
        <div>
          <h3>All Institutional Academic Cycles</h3>
        </div>
        <div style="font-size: 13px; color: #64748b;">
          Total Years: <strong>${years.length}</strong>
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Year Code</th>
              <th>Title / Description</th>
              <th>Period Duration</th>
              <th>Cycle</th>
              <th>Status</th>
              <th>Operational Semesters</th>
              <th style="text-align: right;">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${years.map(y => {
              const opSems = Array.isArray(y.semesterConfiguration) ? y.semesterConfiguration.filter(s => s.isOperational) : [];
              return `
                <tr>
                  <td><code class="uucms-code" style="font-size:13.5px; font-weight:700;">${escapeHtml(y.yearCode)}</code></td>
                  <td>
                    <strong style="color:#0A2540; font-size:13.5px;">${escapeHtml(y.title || y.yearCode)}</strong>
                    ${y.notes ? `<p style="margin:2px 0 0; font-size:11.5px; color:#64748b;">${escapeHtml(y.notes)}</p>` : ''}
                  </td>
                  <td><span style="font-size:12.5px; color:#475569;">${formatDate(y.startDate)} – ${formatDate(y.endDate)}</span></td>
                  <td><span class="chip-sm" style="text-transform:capitalize;">${escapeHtml(y.activeCycle || "odd")}</span></td>
                  <td>${getStatusBadge(y.status)}</td>
                  <td><span class="chip-sm">${opSems.length} Active Semesters</span></td>
                  <td style="text-align: right;">
                    <div style="display: inline-flex; gap: 6px; align-items: center;">
                      ${y.status === "upcoming" ? `
                        <button type="button" class="primary-btn" data-action="quick-activate-year" data-year-code="${escapeHtml(y.yearCode)}" style="margin:0; padding:5px 12px; font-size:12px; background:#047857; border-color:#047857;">
                          <span>Activate</span>
                        </button>
                      ` : ''}
                      <button type="button" class="secondary-btn" data-action="configure-semesters" data-year-id="${escapeHtml(y.yearCode)}" style="margin:0; padding:5px 12px; font-size:12px;">
                        <span>Semesters</span>
                      </button>
                    </div>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function initAcademicYearsPage() {
  const prevSig = JSON.stringify(Array.isArray(cachedAcademicYears) ? cachedAcademicYears : []);
  fetchAcademicYearsData().then(() => {
    const nextSig = JSON.stringify(Array.isArray(cachedAcademicYears) ? cachedAcademicYears : []);
    const content = $("content");
    if (currentPage === "academicYears" && content) {
      if (nextSig !== prevSig) {
        content.classList.add("cs-stable-update");
        content.innerHTML = pages.academicYears();
      }
      bindAcademicYearsEvents();
    }
  }).catch(() => bindAcademicYearsEvents());
}

function bindAcademicYearsEvents() {
  // 1. Create Academic Year Modal triggers
  document.querySelectorAll('[data-action="open-create-ay-modal"]').forEach(btn => {
    btn.onclick = () => {
      const modal = $("academicYearModal");
      if (modal) {
        $("createAcademicYearForm").reset();
        modal.classList.remove("hidden");
        const codeInput = $("ayYearCodeInput");
        if (codeInput) setTimeout(() => codeInput.focus(), 50);
      }
    };
  });

  const closeAyBtn = $("closeAyModalBtn");
  const cancelAyBtn = $("cancelAyModalBtn");
  const ayOverlay = $("ayModalOverlay");
  [closeAyBtn, cancelAyBtn, ayOverlay].forEach(el => {
    if (el) el.onclick = () => $("academicYearModal")?.classList.add("hidden");
  });

  // Handle Create Form Submit
  const createForm = $("createAcademicYearForm");
  if (createForm && !createForm.dataset.bound) {
    createForm.dataset.bound = "1";
    createForm.onsubmit = async e => {
      e.preventDefault();
      const yearCode = String($("ayYearCodeInput")?.value || "").trim();
      const title = String($("ayTitleInput")?.value || "").trim();
      const startDate = $("ayStartDateInput")?.value;
      const endDate = $("ayEndDateInput")?.value;
      const activeCycle = $("ayActiveCycleSelect")?.value || "odd";
      const notes = String($("ayNotesInput")?.value || "").trim();

      if (!yearCode || !startDate || !endDate) {
        showToast("Year code, start date, and end date are required.", "warning");
        return;
      }

      const submitBtn = createForm.querySelector('button[type="submit"]');
      await withActionLock(submitBtn, async () => {
        try {
          const res = await authenticatedFetch(`${API_BASE_URL}/api/academic-years`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ yearCode, title, startDate, endDate, activeCycle, notes })
          });
          const json = await res.json();
          if (!res.ok || !json.success) {
            showToast(json.message || "Failed to create academic year.", "error");
            return;
          }
          showToast(`Academic Year "${yearCode}" created successfully.`, "success");
          $("academicYearModal")?.classList.add("hidden");
          await fetchAcademicYearsData();
          render();
        } catch (err) {
          showToast(err.message || "Network error creating academic year.", "error");
        }
      }, { loadingText: "Creating..." });
    };
  }

  // 2. Configure Semesters Modal triggers
  document.querySelectorAll('[data-action="configure-semesters"]').forEach(btn => {
    btn.onclick = () => {
      const yearId = btn.dataset.yearId;
      openConfigureSemestersModal(yearId);
    };
  });

  const closeCfgBtn = $("closeCfgSemModalBtn");
  const cancelCfgBtn = $("cancelCfgSemModalBtn");
  const cfgOverlay = $("cfgSemModalOverlay");
  [closeCfgBtn, cancelCfgBtn, cfgOverlay].forEach(el => {
    if (el) el.onclick = () => $("configureSemestersModal")?.classList.add("hidden");
  });

  // Quick cycle selection buttons in modal
  $("btnSelectOddCycle")?.addEventListener("click", () => {
    ["cfgSem1", "cfgSem3", "cfgSem5"].forEach(id => { if ($(id)) $(id).checked = true; });
    ["cfgSem2", "cfgSem4", "cfgSem6"].forEach(id => { if ($(id)) $(id).checked = false; });
  });
  $("btnSelectEvenCycle")?.addEventListener("click", () => {
    ["cfgSem1", "cfgSem3", "cfgSem5"].forEach(id => { if ($(id)) $(id).checked = false; });
    ["cfgSem2", "cfgSem4", "cfgSem6"].forEach(id => { if ($(id)) $(id).checked = true; });
  });
  $("btnSelectAllSemesters")?.addEventListener("click", () => {
    ["cfgSem1", "cfgSem2", "cfgSem3", "cfgSem4", "cfgSem5", "cfgSem6"].forEach(id => { if ($(id)) $(id).checked = true; });
  });

  // Handle Configure Semesters Form Submit
  const cfgForm = $("configureSemestersForm");
  if (cfgForm && !cfgForm.dataset.bound) {
    cfgForm.dataset.bound = "1";
    cfgForm.onsubmit = async e => {
      e.preventDefault();
      const yearId = $("cfgSemYearId")?.value;
      if (!yearId) return;

      const semesterConfiguration = [
        { semester: "1st Semester", isOperational: Boolean($("cfgSem1")?.checked), cycle: "odd", courseYear: "1st Year" },
        { semester: "2nd Semester", isOperational: Boolean($("cfgSem2")?.checked), cycle: "even", courseYear: "1st Year" },
        { semester: "3rd Semester", isOperational: Boolean($("cfgSem3")?.checked), cycle: "odd", courseYear: "2nd Year" },
        { semester: "4th Semester", isOperational: Boolean($("cfgSem4")?.checked), cycle: "even", courseYear: "2nd Year" },
        { semester: "5th Semester", isOperational: Boolean($("cfgSem5")?.checked), cycle: "odd", courseYear: "3rd Year" },
        { semester: "6th Semester", isOperational: Boolean($("cfgSem6")?.checked), cycle: "even", courseYear: "3rd Year" }
      ];

      const submitBtn = cfgForm.querySelector('button[type="submit"]');
      await withActionLock(submitBtn, async () => {
        try {
          const res = await authenticatedFetch(`${API_BASE_URL}/api/academic-years/${encodeURIComponent(yearId)}/semesters`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ semesterConfiguration })
          });
          const json = await res.json();
          if (!res.ok || !json.success) {
            showToast(json.message || "Failed to update semester configuration.", "error");
            return;
          }
          showToast("Operational semesters updated successfully.", "success");
          $("configureSemestersModal")?.classList.add("hidden");
          await fetchAcademicYearsData();
          render();
        } catch (err) {
          showToast(err.message || "Network error updating semesters.", "error");
        }
      }, { loadingText: "Saving..." });
    };
  }

  // 3. Transition / Activate Academic Year Modal triggers
  document.querySelectorAll('[data-action="open-activate-year-modal"]').forEach(btn => {
    btn.onclick = () => openActivateYearModal();
  });

  document.querySelectorAll('[data-action="quick-activate-year"]').forEach(btn => {
    btn.onclick = () => {
      const code = btn.dataset.yearCode;
      openActivateYearModal(code);
    };
  });

  const closeActBtn = $("closeActYrModalBtn");
  const cancelActBtn = $("cancelActYrModalBtn");
  const actOverlay = $("actYrModalOverlay");
  [closeActBtn, cancelActBtn, actOverlay].forEach(el => {
    if (el) el.onclick = () => $("activateYearModal")?.classList.add("hidden");
  });

  // Handle Activate Form Submit
  const actForm = $("activateAcademicYearForm");
  if (actForm && !actForm.dataset.bound) {
    actForm.dataset.bound = "1";
    actForm.onsubmit = async e => {
      e.preventDefault();
      const targetYear = $("actYrSelect")?.value;
      const confirmed = $("actYrConfirmCheck")?.checked;

      if (!targetYear) {
        showToast("Please select an academic year to activate.", "warning");
        return;
      }
      if (!confirmed) {
        showToast("Please check the confirmation box to proceed.", "warning");
        return;
      }

      const submitBtn = actForm.querySelector('button[type="submit"]');
      await withActionLock(submitBtn, async () => {
        try {
          const res = await authenticatedFetch(`${API_BASE_URL}/api/academic-years/${encodeURIComponent(targetYear)}/activate`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" }
          });
          const json = await res.json();
          if (!res.ok || !json.success) {
            showToast(json.message || "Failed to activate academic year.", "error");
            return;
          }
          showToast(`Academic Year "${targetYear}" is now Active!`, "success");
          window.activeInstitutionalAcademicYear = targetYear;
          $("activateYearModal")?.classList.add("hidden");
          await fetchAcademicYearsData();
          render();
        } catch (err) {
          showToast(err.message || "Network error activating academic year.", "error");
        }
      }, { loadingText: "Activating..." });
    };
  }
}

function openConfigureSemestersModal(yearId) {
  const modal = $("configureSemestersModal");
  if (!modal) return;
  const targetYear = (cachedAcademicYears || []).find(y => y.yearCode === yearId || y._id === yearId);
  if (!targetYear) {
    showToast("Academic year not found.", "warning");
    return;
  }

  $("cfgSemYearId").value = targetYear.yearCode;
  const titleEl = $("cfgSemYearTitle");
  if (titleEl) titleEl.textContent = targetYear.title || targetYear.yearCode;

  const config = Array.isArray(targetYear.semesterConfiguration) ? targetYear.semesterConfiguration : [];
  const semMap = {};
  config.forEach(s => { semMap[s.semester] = s.isOperational; });

  $("cfgSem1").checked = semMap["1st Semester"] !== undefined ? semMap["1st Semester"] : true;
  $("cfgSem2").checked = semMap["2nd Semester"] !== undefined ? semMap["2nd Semester"] : false;
  $("cfgSem3").checked = semMap["3rd Semester"] !== undefined ? semMap["3rd Semester"] : true;
  $("cfgSem4").checked = semMap["4th Semester"] !== undefined ? semMap["4th Semester"] : false;
  $("cfgSem5").checked = semMap["5th Semester"] !== undefined ? semMap["5th Semester"] : true;
  $("cfgSem6").checked = semMap["6th Semester"] !== undefined ? semMap["6th Semester"] : false;

  modal.classList.remove("hidden");
}

function openActivateYearModal(preselectedYearCode = "") {
  const modal = $("activateYearModal");
  if (!modal) return;
  const select = $("actYrSelect");
  if (!select) return;

  const nonActiveYears = (cachedAcademicYears || []).filter(y => y.status !== "active" && y.status !== "archived");
  if (!nonActiveYears.length) {
    showToast("No upcoming or eligible academic years available to activate. Please create a new year first.", "warning");
    return;
  }

  select.innerHTML = nonActiveYears.map(y => `
    <option value="${escapeHtml(y.yearCode)}" ${y.yearCode === preselectedYearCode ? "selected" : ""}>
      ${escapeHtml(y.yearCode)} — ${escapeHtml(y.title || y.yearCode)} (${escapeHtml(y.status)})
    </option>
  `).join("");

  $("actYrConfirmCheck").checked = false;
  modal.classList.remove("hidden");
}

function getFacultyEligibleSubjects(faculty) {
  if (!faculty || faculty.role !== "faculty") return [];
  const subjectsSource = (ACADEMIC && ACADEMIC.subjects && ACADEMIC.subjects.length) ? ACADEMIC.subjects : SUBJECTS;
  const activeAllocs = getActiveFacultyAllocationsForYear(faculty);

  if (Array.isArray(activeAllocs)) {
    if (activeAllocs.length === 0) return [];
    const matched = [];
    activeAllocs.forEach(alloc => {
      const id = alloc && alloc.subject ? String(alloc.subject).trim() : "";
      if (!id) return;
      const s = subjectsSource.find(item => item.id === id);
      const allocSem = alloc.semester ? String(alloc.semester).trim() : (s ? s.semester : getSemesterForSubject(id));
      if (!matched.some(m => m.id === id)) {
        if (s) {
          matched.push({ ...s, ...(allocSem ? { semester: allocSem } : {}) });
        } else {
          matched.push({ id, name: id, short: id, semester: allocSem });
        }
      }
    });
    return matched;
  }

  const assignedIds = Array.isArray(faculty.subjects) && faculty.subjects.length
    ? faculty.subjects
    : (faculty.subject ? [faculty.subject] : []);

  if (!assignedIds.length) return [];

  const matched = [];
  assignedIds.forEach(id => {
    const s = subjectsSource.find(item => item.id === id);
    if (s && !matched.some(m => m.id === s.id)) {
      matched.push(s);
    } else if (!s && !matched.some(m => m.id === id)) {
      const sem = getSemesterForSubject(id);
      matched.push({ id, name: id, short: id, semester: sem });
    }
  });

  return matched;
}

function getFacultyUiSubjectStorageKey(username) {
  const norm = String(username || "").trim().toLowerCase();
  return norm ? `campussphere_faculty_ui_subject_${norm}` : "";
}

function getStoredFacultyUiSubject(username) {
  try {
    const key = getFacultyUiSubjectStorageKey(username);
    return key ? (sessionStorage.getItem(key) || "") : "";
  } catch (_) {
    return "";
  }
}

function setStoredFacultyUiSubject(username, subjectId) {
  try {
    const key = getFacultyUiSubjectStorageKey(username);
    if (key && subjectId) sessionStorage.setItem(key, String(subjectId));
  } catch (_) {}
}

function clearStoredFacultyUiSubject(username) {
  try {
    const key = getFacultyUiSubjectStorageKey(username);
    if (key) sessionStorage.removeItem(key);
  } catch (_) {}
}

function switchFacultyActiveSubject(subjectId) {
  if (currentUser && currentUser.role === "faculty") {
    const eligibleSubjects = getFacultyEligibleSubjects(currentUser);
    if (!eligibleSubjects.some(s => s.id === subjectId)) {
      if (typeof showToast === "function") {
        showToast("Unauthorized: Subject is not assigned to your faculty allocations.", "error");
      }
      return;
    }

    setStoredFacultyUiSubject(currentUser.username, subjectId);
    currentUser.subject = subjectId;

    resetAttendanceFilters();
    activeTimetableSemester = getSemesterForSubject(subjectId);
    assignmentFilterDivision = "All Divisions";
    updateFacultySubjectSwitcher();
    navigate(currentPage);
  }
}

let _lastFacultySwitcherSig = "";

function updateFacultySubjectSwitcher() {
  const container = $("facultySubjectSwitcherContainer");
  if (!container) return;

  const validPages = ["dashboard", "attendance", "marks", "assignments", "notes", "timetable"];
  if (!currentUser || currentUser.role !== "faculty" || !validPages.includes(currentPage)) {
    if (_lastFacultySwitcherSig !== "") {
      container.innerHTML = "";
      _lastFacultySwitcherSig = "";
    }
    return;
  }

  const eligibleSubjects = getFacultyEligibleSubjects(currentUser);
  if (!eligibleSubjects.length) {
    if (_lastFacultySwitcherSig !== "") {
      container.innerHTML = "";
      _lastFacultySwitcherSig = "";
    }
    return;
  }

  const nextSig = JSON.stringify({
    active: currentUser.subject || "",
    subjects: eligibleSubjects.map(s => ({
      id: s.id,
      short: s.short || s.name,
      sem: s.semester || getSemesterForSubject(s.id),
      div: getFacultySubjectDivision(currentUser, s.id)
    }))
  });
  if (nextSig === _lastFacultySwitcherSig && container.querySelector(".topbar-class-switcher")) {
    return;
  }
  _lastFacultySwitcherSig = nextSig;

  container.innerHTML = `
    <div class="topbar-class-switcher" style="display: flex; align-items: center; gap: 8px; background: #ffffff; border: 1px solid #cbd5e1; padding: 4px 10px; border-radius: 10px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); margin-left: 8px;">
      <span style="font-size: 14px;">${renderIcon("graduation-cap", 18)}</span>
      <div style="display:flex; flex-direction:column; line-height:1.1;">
        <small style="color: #64748b; font-weight: 700; font-size: 10px; text-transform: uppercase; letter-spacing: 0.3px;">Active Class</small>
        <select data-onchange="switch-faculty-active-subject" aria-label="Select Active Subject" style="padding: 2px 6px; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 12px; font-weight: 700; color: #1e293b; background: #f8fafc; cursor: pointer; outline: none; height: 26px; margin-top:2px;">
          ${eligibleSubjects.map(s => {
            const sSem = s.semester || getSemesterForSubject(s.id);
            const sYear = getCourseYearForSemester(sSem);
            const sDiv = getFacultySubjectDivision(currentUser, s.id);
            const sDivText = (!sDiv || sDiv === "Both Divisions" || sDiv === "All Divisions") ? "Div A & B" : sDiv;
            return `
              <option value="${escapeHtml(s.id)}" ${s.id === currentUser.subject ? "selected" : ""}>
                ${escapeHtml(s.short || s.name)} — ${escapeHtml(sSem)} [${escapeHtml(sDivText)}]
              </option>
            `;
          }).join("")}
        </select>
      </div>
      <button type="button" data-action="open-faculty-edit-profile" title="Edit Faculty Profile" style="border:none; background:#f1f5f9; color:#475569; padding:4px 7px; border-radius:6px; font-size:11px; font-weight:700; cursor:pointer; margin-left:2px;">Profile</button>
    </div>
  `;
}

try { bindSubjectEvents(); } catch (e) { }
try { bindDivisionEvents(); } catch (e) { }

// Purge any legacy client-side storage caches so auth & data rely solely on server validation
try {
  localStorage.removeItem("smartPortalUsers");
  localStorage.removeItem("smartPortalAcademic");
  localStorage.removeItem("portalAuthToken");
  sessionStorage.removeItem("portalAuthToken");
  sessionStorage.removeItem("portalUser");
} catch (_) { }

currentUser = null;

// Ensure protected portal container stays hidden until the server verifies the persistent cookie session
if ($("app")) {
  $("app").classList.add("hidden");
}

async function restorePersistentSession(options = {}) {
  const { fromBFCache = false } = options || {};
  let res;
  try {
    res = await fetch(`${API_BASE_URL}/api/auth/session`, {
      method: "GET",
      credentials: "include",
      cache: "no-store"
    });
  } catch (err) {
    // Network error: do not treat as logout or clear active session state
    console.warn("Persistent session check unavailable:", err && err.message ? err.message : err);
    return "unavailable";
  }

  if (res.status === 503) {
    // Temporary MongoDB/service outage: preserve session cookie & do not redirect to login
    console.warn("Authentication service temporarily unavailable (HTTP 503).");
    if (typeof showToast === "function") {
      showToast("Authentication service is temporarily unavailable. Please try again shortly.", "error");
    }
    return "unavailable";
  }

  if (!res.ok) {
    console.warn("Persistent session check returned HTTP", res.status);
    return "unavailable";
  }

  let data = null;
  try {
    data = await res.json();
  } catch (_) {
    return "unavailable";
  }

  if (data && data.authenticated && data.user) {
    const hashLower = String(window.location.hash || "").toLowerCase();
    if (
      (hashLower === "#head-admin-login" || hashLower === "#headadminlogin") &&
      data.user.role === "admin" &&
      data.user.isHeadAdmin === true &&
      data.isHeadAdmin === true
    ) {
      try {
        sessionStorage.removeItem("portalUser");
        sessionStorage.removeItem("portalAuthToken");
        localStorage.removeItem("portalAuthToken");
      } catch (_) {}
      window.location.replace("/head-admin");
      return "restored";
    }
    currentUser = sanitizeClientUser(data.user);
    if (typeof window !== "undefined") window.currentUser = currentUser;
    // Only hydrate and open portal if we are not already showing it for the same active user
    if (!fromBFCache || ($("app") && $("app").classList.contains("hidden"))) {
      if ($("publicHome")) {
        $("publicHome").classList.add("hidden");
        $("publicHome").style.setProperty("display", "none", "important");
      }
      if ($("loginPage")) {
        $("loginPage").classList.add("hidden");
        $("loginPage").style.setProperty("display", "none", "important");
      }
      if ($("signupPage")) {
        $("signupPage").classList.add("hidden");
        $("signupPage").style.setProperty("display", "none", "important");
      }
      document.querySelectorAll(".bg-orb").forEach(el => { el.style.display = "none"; });
      try {
        await hydrateUsersFromServer();
        await hydrateAcademicDataFromServer();
      } catch (hErr) {
        console.warn("Session hydration warning:", hErr);
      }
      if (currentUser && $("sidebarNav")) {
        openPortal();
      }
    }
    return true;
  }

  // Confirmed unauthenticated (HTTP 200 authenticated: false) — hide protected portal and clear stale state
  currentUser = null;
  if (typeof window !== "undefined") window.currentUser = null;
  if (typeof resetAcademicHydrationState === "function") resetAcademicHydrationState();
  ACADEMIC = loadAcademicData();
  try {
    sessionStorage.removeItem("portalUser");
    sessionStorage.removeItem("portalAuthToken");
    localStorage.removeItem("portalAuthToken");
  } catch (_) {}
  if ($("app") && !$("app").classList.contains("hidden")) {
    $("app").classList.add("hidden");
    if ($("sidebarNav")) $("sidebarNav").innerHTML = "";
    if ($("content")) $("content").innerHTML = "";
    if (typeof window.CampusSpherePublic?.showHome === "function") {
      window.CampusSpherePublic.showHome();
    }
  }
  return false;
}

// Detect standalone Admin Syllabus Console so dashboard-wide bootstrap, polling, and auto-sync do not run there
const IS_STANDALONE_SYLLABUS_PAGE = Boolean(
  typeof document !== "undefined" &&
  document.getElementById("adminSyllabusApp") &&
  !document.getElementById("app") &&
  !document.getElementById("publicHome")
);

// ============================================================================
// APP BOOTSTRAP & SERVER-VERIFIED PERSISTENT SESSION RESTORATION
// ============================================================================
if (!IS_STANDALONE_SYLLABUS_PAGE) {
  hydrateUsersFromServer();
  restorePersistentSession();

  window.addEventListener("pageshow", (event) => {
    if (event && event.persisted) {
      // Re-validate session on browser Back/Forward cache restore so logged-out portals are never exposed
      restorePersistentSession({ fromBFCache: true });
      return;
    }
    if (!currentUser) {
      closeSignupModal();
      resetLoginForm();
    }
  });
}

// ============================================================================
// CONTINUOUS BACKGROUND AUTOMATIC SYNCHRONIZATION ENGINE (ALWAYS ON)
// Keeps class divisions, academic structures, user profiles, timetable,
// and forms automatically synchronized in real-time across tabs, windows & devices.
// ============================================================================
let isUniversalSyncInProgress = false;
let _lastSyncedDivisionsSig = "";

async function executeUniversalAutoSync(force = false) {
  if (IS_STANDALONE_SYLLABUS_PAGE) return;
  if (isUniversalSyncInProgress) return;
  if (!force && typeof document !== "undefined" && document.hidden) return;
  isUniversalSyncInProgress = true;
  try {
    let academicChanged = false;
    let divisionsChanged = false;
    if (currentUser && (currentUser.role || currentUser.username || getStoredAuthToken())) {
      const [acadRes] = await Promise.allSettled([
        hydrateAcademicDataFromServer({ force }),
        hydrateUsersFromServer({ force })
      ]);
      if (acadRes.status === "fulfilled" && acadRes.value && acadRes.value.changed) {
        academicChanged = true;
      }
    } else {
      // Unauthenticated / public visitor: sync latest public divisions
      try {
        const res = await fetch(`${API_BASE_URL}/api/academic/divisions`);
        if (res.ok) {
          const json = await res.json();
          if (json.success && json.divisions) {
            if (!ACADEMIC || typeof ACADEMIC !== "object") ACADEMIC = {};
            ACADEMIC.divisions = normalizeAcademicDivisions(json.divisions);
          }
        }
      } catch (_) {}
    }

    const nextDivSig = JSON.stringify((ACADEMIC && ACADEMIC.divisions) || {});
    divisionsChanged = nextDivSig !== _lastSyncedDivisionsSig;
    _lastSyncedDivisionsSig = nextDivSig;

    // Refresh division dropdowns only when division structure actually changed
    if (divisionsChanged || force) {
      refreshAllDivisionDropdowns();
    }

    // If currently viewing admin divisions management, update only when changed
    if ((academicChanged || divisionsChanged || force) && typeof currentPage !== "undefined" && currentPage === "divisions" && typeof render === "function" && !isUserInteractingInsideContent()) {
      render({ skipBackgroundHydrate: true, preserveMotion: true });
    }
    if (typeof currentPage !== "undefined" && currentPage === "advancement" && currentUser && currentUser.role === "student" && typeof loadStudentAdvancementData === "function") {
      loadStudentAdvancementData({ silent: true }).catch(() => {});
    }
  } catch (err) {
    console.warn("[AutoSync] Heartbeat sync notice:", err.message);
  } finally {
    isUniversalSyncInProgress = false;
  }
}

if (!IS_STANDALONE_SYLLABUS_PAGE) {
  // 1. Cross-tab synchronization via localStorage events
  window.addEventListener("storage", (e) => {
    if (e.key === "campussphere_divisions_sync" || e.key === "campussphere_academic_sync" || e.key === "campussphere_users_sync") {
      executeUniversalAutoSync(true);
    }
  });

  // 2. Tab focus & visibility wake-up synchronization
  window.addEventListener("focus", () => executeUniversalAutoSync());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      executeUniversalAutoSync();
    }
  });

  // 3. Continuous background heartbeat (Every 12 seconds - Always ON)
  setInterval(() => {
    executeUniversalAutoSync();
  }, 12000);

  // Run initial universal auto-sync on load
  executeUniversalAutoSync();
}





/* =========================================================
   PUBLIC HOMEPAGE CONTROLLER
   Uses the existing login/signup functions; no auth duplication.
   ========================================================= */
(function initPublicHomepage() {
  const home = document.getElementById("publicHome");
  const login = document.getElementById("loginPage");
  const signup = document.getElementById("signupPage");
  const app = document.getElementById("app");
  if (!home) return;

  const loadHomeStatsCount = async (force = false) => {
    if (typeof window.CampusSphereSyncCounts === "function") {
      return window.CampusSphereSyncCounts(force);
    }
    const section = document.getElementById("students-faculty-count");
    const grid = section ? section.querySelector(".hero-deck-grid") : null;
    const metrics = [
      { key: "students", cardId: "studentStatCard", valueId: "homeStudentCountVal", label: "Registered Students" },
      { key: "faculty", cardId: "facultyStatCard", valueId: "homeFacultyCountVal", label: "Faculty Members" }
    ];
    if (!metrics.some(m => document.getElementById(m.valueId))) return;

    const isValidCount = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;
    const apply = (data) => {
      let visibleCount = 0;
      for (const m of metrics) {
        const card = document.getElementById(m.cardId);
        const el = document.getElementById(m.valueId);
        if (!card || !el) continue;
        const val = (data && typeof data === "object") ? data[m.key] : undefined;
        if (isValidCount(val)) {
          const text = Number(val).toLocaleString();
          el.textContent = text;
          el.classList.remove("is-loading", "is-unavailable");
          card.hidden = false;
          card.setAttribute("aria-label", `${m.label}: ${text}`);
          visibleCount++;
        } else {
          el.textContent = "";
          el.classList.remove("is-loading");
          el.classList.add("is-unavailable");
          card.hidden = true;
        }
      }
      if (grid) grid.dataset.visibleCount = String(visibleCount);
      if (section) section.hidden = visibleCount === 0;
    };

    try {
      const url = `${API_BASE_URL}/api/stats/counts${force ? "?fresh=1" : ""}`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data && data.success) {
        apply(data);
      } else {
        apply(null);
      }
    } catch (_) {
      apply(null);
    }
  };

  const showHome = () => {
    if (app) {
      app.classList.add("hidden");
    }
    if (login) {
      login.classList.add("hidden");
      login.style.setProperty("display", "none", "important");
    }
    if (signup) {
      signup.classList.add("hidden");
      signup.style.setProperty("display", "none", "important");
    }
    if (home) {
      home.classList.remove("hidden");
      home.style.removeProperty("display");
    }
    document.querySelectorAll(".bg-orb").forEach(el => { el.style.display = "none"; });
    const h = window.location.hash.toLowerCase();
    if (h === "#login" || h === "#signup") {
      try {
        history.pushState("", document.title, window.location.pathname + window.location.search);
      } catch (_) {
        window.location.hash = "";
      }
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
    loadHomeStatsCount();
  };

  const showLogin = (updateHash = true, prefillUser = null) => {
    if (app) {
      app.classList.add("hidden");
    }
    if (home) {
      home.classList.add("hidden");
      home.style.setProperty("display", "none", "important");
    }
    if (signup) {
      signup.classList.add("hidden");
      signup.style.setProperty("display", "none", "important");
    }
    if (login) {
      login.classList.remove("hidden");
      login.style.removeProperty("display");
      try { resetLoginForm(); } catch (_) {}
      if (prefillUser && $("username")) {
        $("username").value = prefillUser;
      }
    }
    document.querySelectorAll(".bg-orb").forEach(el => { el.style.display = ""; });
    if (updateHash && window.location.hash.toLowerCase() !== "#login") {
      window.location.hash = "login";
    }
    if (prefillUser && $("username")) {
      setTimeout(() => { if ($("username")) $("username").value = prefillUser; }, 20);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const showSignup = (role = "student", updateHash = true) => {
    if (app) {
      app.classList.add("hidden");
    }
    if (home) {
      home.classList.add("hidden");
      home.style.setProperty("display", "none", "important");
    }
    if (login) {
      login.classList.add("hidden");
      login.style.setProperty("display", "none", "important");
    }
    if (signup) {
      const targetRole = role === "faculty" ? "faculty" : "student";
      signup.classList.remove("hidden");
      signup.style.removeProperty("display");
      if (typeof setPageSignupRole === "function") {
        setPageSignupRole(targetRole);
      }
      if (typeof populatePageDivisionSelect === "function") {
        const curDiv = pageSignupDivision ? pageSignupDivision.value : "";
        const curYr = pageSignupCourseYear ? pageSignupCourseYear.value : null;
        populatePageDivisionSelect(curDiv, curYr);
      }
      if (targetRole === "student" && typeof refreshSignupAcademicYearInfo === "function") {
        refreshSignupAcademicYearInfo(
          document.getElementById("pageSignupAcademicYearBanner"),
          pageSignupCourseYear ? pageSignupCourseYear.value : ""
        );
      }
    }
    document.querySelectorAll(".bg-orb").forEach(el => { el.style.display = ""; });
    if (updateHash && window.location.hash.toLowerCase() !== "#signup") {
      window.location.hash = "signup";
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Dedicated Signup Page Controller (Student instant activation + Faculty self-registration pending Admin approval)
  const tabStudent = document.getElementById("tabSignupStudent");
  const tabFaculty = document.getElementById("tabSignupFaculty");
  const pageSignupRole = document.getElementById("pageSignupRole");
  const pageSignupKicker = document.getElementById("pageSignupKicker");
  const pageSignupTitle = document.getElementById("pageSignupTitle");
  const pageSignupSubtitle = document.getElementById("pageSignupSubtitle");
  const pageSignupSubmitLabel = document.getElementById("pageSignupSubmitLabel");
  const pageSignupAcademicYearBanner = document.getElementById("pageSignupAcademicYearBanner");
  const pageStudentFields = document.getElementById("pageStudentFields");
  const pageFacultyFields = document.getElementById("pageFacultyFields");
  const pageSignupCourseYear = document.getElementById("pageSignupCourseYear");
  const pageSignupSemester = document.getElementById("pageSignupSemester");
  const pageSignupDivision = document.getElementById("pageSignupDivision");
  const pageSignupLanguage = document.getElementById("pageSignupLanguage");
  const pageSignupMathWrap = document.getElementById("pageSignupMathWrap");
  const pageSignupForm = document.getElementById("pageSignupForm");
  const pageSignupMessage = document.getElementById("pageSignupMessage");
  const togglePageSignupPassword = document.getElementById("togglePageSignupPassword");
  const pageSignupPassword = document.getElementById("pageSignupPassword");

  let pageFacultySelectedSubjects = [];
  let pageFacultySubjectDivisions = {};
  let pageFacultySubjectSearchQuery = "";
  const publicAcademicSubjectsState = {
    loaded: false,
    loading: false,
    error: "",
    subjects: [],
    promise: null
  };
  const pageSignupSelectedSubjectsWrap = document.getElementById("pageSignupSelectedSubjectsWrap");
  const pageSignupSubject = document.getElementById("pageSignupSubject");
  const pageFacultySubjectSearch = document.getElementById("pageFacultySubjectSearch");
  const pageBtnSearchFacultySubject = document.getElementById("pageBtnSearchFacultySubject");
  const pageSignupDirectSubjectsList = document.getElementById("pageSignupDirectSubjectsList");

  const getPublicSignupSubjectById = (id) => {
    const targetLower = String(id || "").toLowerCase();
    const found = (publicAcademicSubjectsState.subjects || []).find(s => String(s.id || "").toLowerCase() === targetLower);
    if (found) return found;
    return (typeof subjectById === "function" ? subjectById(id) : null) || { name: id, short: id };
  };

  const loadPublicAcademicSubjects = async ({ force = false } = {}) => {
    if (publicAcademicSubjectsState.loaded && !force) {
      return publicAcademicSubjectsState.subjects;
    }
    if (publicAcademicSubjectsState.promise && !force) {
      return publicAcademicSubjectsState.promise;
    }
    publicAcademicSubjectsState.loading = true;
    publicAcademicSubjectsState.error = "";
    renderPageFacultySubjects(pageFacultySubjectSearchQuery);

    publicAcademicSubjectsState.promise = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/academic/subjects`, { cache: "no-store" });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || !data.success || !Array.isArray(data.subjects)) {
          throw new Error((data && data.message) || "Unable to load institutional subjects from server.");
        }
        const seen = new Set();
        const deduped = [];
        data.subjects.forEach(s => {
          if (!s || typeof s.id !== "string") return;
          const id = s.id.trim();
          const key = id.toLowerCase();
          if (!id || seen.has(key)) return;
          seen.add(key);
          deduped.push({
            id,
            name: String(s.name || id).trim(),
            short: String(s.short || s.name || id).trim(),
            semester: String(s.semester || "").trim(),
            courseYear: String(s.courseYear || (typeof getCourseYearForSemester === "function" ? getCourseYearForSemester(s.semester) : "")).trim(),
            credits: typeof s.credits === "number" ? s.credits : null
          });
        });
        publicAcademicSubjectsState.subjects = deduped;
        publicAcademicSubjectsState.loaded = true;
        publicAcademicSubjectsState.error = "";
        return deduped;
      } catch (err) {
        publicAcademicSubjectsState.error = err.message || "Unable to load institutional subjects. Please try again.";
        return [];
      } finally {
        publicAcademicSubjectsState.loading = false;
        publicAcademicSubjectsState.promise = null;
        if (pageSignupRole && pageSignupRole.value === "faculty") {
          renderPageFacultyChips();
          renderPageFacultySubjects(pageFacultySubjectSearchQuery);
        }
      }
    })();

    return publicAcademicSubjectsState.promise;
  };
  window.loadPublicAcademicSubjects = loadPublicAcademicSubjects;

  const renderPageFacultySubjects = (query = pageFacultySubjectSearchQuery) => {
    pageFacultySubjectSearchQuery = query;
    if (!pageSignupDirectSubjectsList) return;

    if (publicAcademicSubjectsState.loading && !publicAcademicSubjectsState.loaded) {
      pageSignupDirectSubjectsList.innerHTML = `<div style="padding: 12px; border-radius: 10px; background: #eff6ff; border: 1px solid #bfdbfe; text-align: center; color: #1e40af; font-size: 12px; font-weight: 600;">Loading available institutional subjects...</div>`;
      return;
    }
    if (publicAcademicSubjectsState.error && !publicAcademicSubjectsState.loaded) {
      pageSignupDirectSubjectsList.innerHTML = `<div style="padding: 12px; border-radius: 10px; background: #fef2f2; border: 1px solid #fecaca; text-align: center; color: #991b1b; font-size: 12px;"><div>${escapeHtml(publicAcademicSubjectsState.error)}</div><button type="button" class="secondary-btn" data-action="retry-load-faculty-subjects" style="margin: 8px auto 0; min-height: 36px; padding: 5px 14px; font-size: 12px; font-weight: 700;">Retry Loading Subjects</button></div>`;
      return;
    }
    if (!publicAcademicSubjectsState.loaded) {
      pageSignupDirectSubjectsList.innerHTML = `<div style="padding: 10px 12px; border-radius: 8px; background: #eff6ff; border: 1px solid #bfdbfe; text-align: center; color: #1e40af; font-size: 12px; font-weight: 600;">Loading available institutional subjects...</div>`;
      return;
    }
    if (!publicAcademicSubjectsState.subjects.length) {
      pageSignupDirectSubjectsList.innerHTML = `<div class="subject-search-empty" style="padding: 10px 12px; border-radius: 8px; background: #f8fafc; border: 1px dashed #cbd5e1; text-align: center; color: #64748b; font-size: 12px;">No institutional subjects are currently configured. Please contact the administrator.</div>`;
      return;
    }
    if (!String(query || "").trim()) {
      pageSignupDirectSubjectsList.innerHTML = "";
      return;
    }
    if (typeof renderDirectSubjectSearchResults === "function") {
      renderDirectSubjectSearchResults({
        containerId: "pageSignupDirectSubjectsList",
        query,
        selectedIds: pageFacultySelectedSubjects,
        onAddFnName: "addPageFacultySubject",
        subjectsOverride: publicAcademicSubjectsState.subjects,
        showAllWhenEmpty: false,
        excludeSelected: true
      });
    }
  };

  const getFacultyDivisionChoices = (courseYear = null) => {
    const divs = typeof getAvailableDivisions === "function" ? getAvailableDivisions(courseYear) : ["Div A", "Div B"];
    const allLabel = divs.length === 2 ? "Both Divisions" : "All Divisions";
    const choices = [{ value: "Both Divisions", label: allLabel }];
    divs.forEach(div => choices.push({ value: div, label: div }));
    return choices;
  };

  const closeAllPageFacultyDivisionMenus = (exceptDropdown = null) => {
    if (!pageSignupSelectedSubjectsWrap) return;
    pageSignupSelectedSubjectsWrap.querySelectorAll(".faculty-division-dropdown.is-open").forEach(dd => {
      if (dd === exceptDropdown) return;
      dd.classList.remove("is-open", "open-up");
      const row = dd.closest(".faculty-selected-item");
      if (row) row.classList.remove("is-div-open");
      const trigger = dd.querySelector(".faculty-division-trigger");
      const menu = dd.querySelector(".faculty-division-menu");
      if (trigger) {
        trigger.setAttribute("aria-expanded", "false");
        trigger.removeAttribute("aria-activedescendant");
      }
      if (menu) {
        menu.hidden = true;
        menu.querySelectorAll(".faculty-division-option.is-active").forEach(o => o.classList.remove("is-active"));
      }
    });
  };

  const setActiveDivisionOption = (dd, optEl) => {
    if (!dd || !optEl) return;
    const menu = dd.querySelector(".faculty-division-menu");
    const trigger = dd.querySelector(".faculty-division-trigger");
    if (!menu || !trigger) return;
    menu.querySelectorAll(".faculty-division-option.is-active").forEach(o => o.classList.remove("is-active"));
    optEl.classList.add("is-active");
    if (optEl.id) trigger.setAttribute("aria-activedescendant", optEl.id);
    if (typeof optEl.scrollIntoView === "function") optEl.scrollIntoView({ block: "nearest" });
  };

  const openPageFacultyDivisionMenu = (dd, focusMode = "selected") => {
    if (!dd) return;
    closeAllPageFacultyDivisionMenus(dd);
    const row = dd.closest(".faculty-selected-item");
    const trigger = dd.querySelector(".faculty-division-trigger");
    const menu = dd.querySelector(".faculty-division-menu");
    if (!trigger || !menu) return;

    dd.classList.add("is-open");
    dd.classList.remove("open-up");
    if (row) row.classList.add("is-div-open");
    trigger.setAttribute("aria-expanded", "true");
    menu.hidden = false;

    // Flip upward automatically when near the bottom of the scroll panel or viewport
    const scroller = dd.closest(".auth-form-panel");
    const scrollerRect = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    const trigRect = trigger.getBoundingClientRect();
    const menuHeight = menu.offsetHeight || 160;
    const spaceBelow = Math.min(window.innerHeight, scrollerRect.bottom) - trigRect.bottom;
    const spaceAbove = trigRect.top - Math.max(0, scrollerRect.top);
    if (spaceBelow < menuHeight + 10 && spaceAbove > menuHeight + 10) {
      dd.classList.add("open-up");
    }

    const opts = Array.from(menu.querySelectorAll(".faculty-division-option"));
    if (opts.length) {
      let target = opts.find(o => o.getAttribute("aria-selected") === "true") || opts[0];
      if (focusMode === "first") target = opts[0];
      else if (focusMode === "last") target = opts[opts.length - 1];
      setActiveDivisionOption(dd, target);
    }
  };

  const selectPageFacultyDivisionOption = (dd, optEl, restoreFocus = true) => {
    if (!dd || !optEl) return;
    const trigger = dd.querySelector(".faculty-division-trigger");
    const menu = dd.querySelector(".faculty-division-menu");
    if (!trigger || !menu) return;
    const subId = trigger.getAttribute("data-subject-id") || "";
    const val = optEl.getAttribute("data-value") || "Both Divisions";
    const labelSpan = optEl.querySelector(".faculty-division-option-label");
    const label = labelSpan ? labelSpan.textContent.trim() : val;

    if (typeof updatePageFacultySubjectDivision === "function") {
      updatePageFacultySubjectDivision(subId, val);
    }

    trigger.setAttribute("data-value", val);
    const subjName = trigger.getAttribute("data-subject-name") || subId;
    trigger.setAttribute("aria-label", `Assigned division for ${subjName}, current: ${label}`);
    const trigLabel = trigger.querySelector(".faculty-division-trigger-label");
    if (trigLabel) trigLabel.textContent = label;

    menu.querySelectorAll(".faculty-division-option").forEach(o => {
      const sel = o === optEl;
      o.classList.toggle("is-selected", sel);
      o.setAttribute("aria-selected", sel ? "true" : "false");
    });

    closeAllPageFacultyDivisionMenus();
    if (restoreFocus && typeof trigger.focus === "function") trigger.focus();
  };

  const renderPageFacultyChips = () => {
    if (!pageSignupSelectedSubjectsWrap) return;
    closeAllPageFacultyDivisionMenus();
    if (!pageFacultySelectedSubjects.length) {
      pageSignupSelectedSubjectsWrap.innerHTML = "";
      pageSignupSelectedSubjectsWrap.style.display = "none";
      if (pageSignupSubject) pageSignupSubject.value = "";
      return;
    }
    pageSignupSelectedSubjectsWrap.style.display = "flex";
    if (pageSignupSubject) pageSignupSubject.value = pageFacultySelectedSubjects[0];
    pageSignupSelectedSubjectsWrap.innerHTML = pageFacultySelectedSubjects.map((id, idx) => {
      const s = getPublicSignupSubjectById(id);
      const sem = s.semester || (typeof getSemesterForSubject === "function" ? getSemesterForSubject(id) : "");
      const yr = s.courseYear || (typeof getCourseYearForSemester === "function" ? getCourseYearForSemester(sem) : null);
      const shortSem = sem ? String(sem).replace(/\bSemester\b/i, "Sem").trim() : "";
      const shortYr = yr ? String(yr).replace(/\bYear\b/i, "Yr").trim() : "";
      const compactMeta = [shortSem, shortYr].filter(Boolean).join(" • ");
      const displayName = s.name || s.short || id;
      const currentDiv = pageFacultySubjectDivisions[id] || "Both Divisions";
      const choices = getFacultyDivisionChoices(yr);
      const selectedChoice = choices.find(c => c.value === currentDiv) || choices[0];
      const menuId = `facDivMenu_${idx}`;
      return `
        <div class="assigned-subject-config-item faculty-selected-item" data-subject-row="${escapeHtml(id)}">
          <div class="faculty-selected-meta">
            <div class="faculty-selected-title-row">
              <span class="faculty-selected-name">${escapeHtml(displayName)}</span>
              ${idx === 0 ? `<span class="faculty-selected-primary">Primary</span>` : ""}
            </div>
            ${compactMeta ? `<span class="faculty-selected-submeta">${escapeHtml(compactMeta)}</span>` : ""}
          </div>
          <div class="faculty-selected-controls">
            <div class="faculty-division-dropdown">
              <button type="button"
                class="faculty-division-trigger"
                data-subject-id="${escapeHtml(id)}"
                data-subject-name="${escapeHtml(displayName)}"
                data-value="${escapeHtml(selectedChoice.value)}"
                aria-haspopup="listbox"
                aria-expanded="false"
                aria-controls="${escapeHtml(menuId)}"
                aria-label="Assigned division for ${escapeHtml(displayName)}, current: ${escapeHtml(selectedChoice.label)}"
                title="Assigned division for this subject">
                <span class="faculty-division-trigger-label">${escapeHtml(selectedChoice.label)}</span>
                <svg class="faculty-division-chevron" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </button>
              <ul class="faculty-division-menu" id="${escapeHtml(menuId)}" role="listbox" aria-label="Division options for ${escapeHtml(displayName)}" hidden>
                ${choices.map((c, oi) => {
                  const isSel = c.value === selectedChoice.value;
                  return `<li role="option" id="facDivOpt_${idx}_${oi}" class="faculty-division-option${isSel ? " is-selected" : ""}" data-value="${escapeHtml(c.value)}" aria-selected="${isSel ? "true" : "false"}"><span class="faculty-division-option-label">${escapeHtml(c.label)}</span><span class="faculty-division-check" aria-hidden="true">✓</span></li>`;
                }).join("")}
              </ul>
            </div>
            <button type="button" class="faculty-selected-remove" data-action="remove-page-faculty-subject" data-subject-id="${escapeHtml(id)}" aria-label="Remove ${escapeHtml(displayName)}" title="Remove">✕</button>
          </div>
        </div>
      `;
    }).join("");
  };

  if (pageSignupSelectedSubjectsWrap) {
    // Prevent mousedown on option from blurring trigger before click fires
    pageSignupSelectedSubjectsWrap.addEventListener("mousedown", e => {
      if (e.target.closest(".faculty-division-option")) {
        e.preventDefault();
      }
    });

    pageSignupSelectedSubjectsWrap.addEventListener("click", e => {
      const opt = e.target.closest(".faculty-division-option");
      if (opt) {
        e.preventDefault();
        e.stopPropagation();
        const dd = opt.closest(".faculty-division-dropdown");
        selectPageFacultyDivisionOption(dd, opt, true);
        return;
      }
      const trigger = e.target.closest(".faculty-division-trigger");
      if (trigger) {
        e.preventDefault();
        e.stopPropagation();
        const dd = trigger.closest(".faculty-division-dropdown");
        if (dd && dd.classList.contains("is-open")) {
          closeAllPageFacultyDivisionMenus();
        } else {
          openPageFacultyDivisionMenu(dd, "selected");
        }
      }
    });

    pageSignupSelectedSubjectsWrap.addEventListener("keydown", e => {
      const dd = e.target.closest(".faculty-division-dropdown");
      if (!dd) return;
      const isOpen = dd.classList.contains("is-open");
      const menu = dd.querySelector(".faculty-division-menu");
      const opts = menu ? Array.from(menu.querySelectorAll(".faculty-division-option")) : [];

      if (!isOpen) {
        if (e.key === "Enter" || e.key === " " || e.key === "Spacebar" || e.key === "ArrowDown") {
          e.preventDefault();
          openPageFacultyDivisionMenu(dd, e.key === "ArrowDown" ? "selected" : "selected");
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          openPageFacultyDivisionMenu(dd, "last");
        }
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeAllPageFacultyDivisionMenus();
        const trig = dd.querySelector(".faculty-division-trigger");
        if (trig) trig.focus();
        return;
      }
      if (e.key === "Tab") {
        closeAllPageFacultyDivisionMenus();
        return;
      }
      if (!opts.length) return;
      const curIdx = opts.findIndex(o => o.classList.contains("is-active"));
      if (e.key === "ArrowDown") {
        e.preventDefault();
        const nextIdx = curIdx < 0 ? 0 : Math.min(opts.length - 1, curIdx + 1);
        setActiveDivisionOption(dd, opts[nextIdx]);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const prevIdx = curIdx < 0 ? opts.length - 1 : Math.max(0, curIdx - 1);
        setActiveDivisionOption(dd, opts[prevIdx]);
      } else if (e.key === "Home") {
        e.preventDefault();
        setActiveDivisionOption(dd, opts[0]);
      } else if (e.key === "End") {
        e.preventDefault();
        setActiveDivisionOption(dd, opts[opts.length - 1]);
      } else if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
        e.preventDefault();
        const chosen = curIdx >= 0 ? opts[curIdx] : (opts.find(o => o.getAttribute("aria-selected") === "true") || opts[0]);
        selectPageFacultyDivisionOption(dd, chosen, true);
      }
    });

    document.addEventListener("click", e => {
      if (!e.target.closest || !e.target.closest(".faculty-division-dropdown")) {
        closeAllPageFacultyDivisionMenus();
      }
    });
    document.addEventListener("focusin", e => {
      if (!e.target.closest || !e.target.closest(".faculty-division-dropdown")) {
        closeAllPageFacultyDivisionMenus();
      }
    });
  }

  window.addPageFacultySubject = (subId) => {
    const id = String(subId || "").trim();
    if (!id) return;
    const match = (publicAcademicSubjectsState.subjects || []).find(s => String(s.id || "").toLowerCase() === id.toLowerCase());
    const canonicalId = match ? match.id : id;
    if (!pageFacultySelectedSubjects.some(existing => String(existing).toLowerCase() === canonicalId.toLowerCase())) {
      pageFacultySelectedSubjects.push(canonicalId);
    }
    if (!pageFacultySubjectDivisions[canonicalId]) {
      pageFacultySubjectDivisions[canonicalId] = "Both Divisions";
    }
    renderPageFacultyChips();
    renderPageFacultySubjects();
    if (pageSignupMessage) {
      pageSignupMessage.textContent = "";
      pageSignupMessage.className = "message auth-error-summary";
    }
  };

  window.removePageFacultySubject = (id) => {
    const targetLower = String(id || "").toLowerCase();
    pageFacultySelectedSubjects = pageFacultySelectedSubjects.filter(item => String(item).toLowerCase() !== targetLower);
    Object.keys(pageFacultySubjectDivisions).forEach(key => {
      if (String(key).toLowerCase() === targetLower) delete pageFacultySubjectDivisions[key];
    });
    renderPageFacultyChips();
    renderPageFacultySubjects();
  };

  window.updatePageFacultySubjectDivision = (id, val) => {
    const rawId = String(id || "").trim();
    if (!rawId) return;
    const matched = pageFacultySelectedSubjects.find(item => String(item).toLowerCase() === rawId.toLowerCase());
    const canonicalId = matched || rawId;
    pageFacultySubjectDivisions[canonicalId] = val || "Both Divisions";
  };

  if (pageBtnSearchFacultySubject && pageFacultySubjectSearch) {
    const runSearch = () => renderPageFacultySubjects(pageFacultySubjectSearch.value);
    pageBtnSearchFacultySubject.addEventListener("click", runSearch);
    pageFacultySubjectSearch.addEventListener("input", runSearch);
    pageFacultySubjectSearch.addEventListener("keyup", e => {
      if (e.key === "Enter") {
        e.preventDefault();
        runSearch();
      }
    });
  }

  const setPageSignupRole = (role = "student") => {
    const isStudent = role !== "faculty";
    const resolvedRole = isStudent ? "student" : "faculty";
    if (pageSignupRole) pageSignupRole.value = resolvedRole;
    if (tabStudent) {
      tabStudent.classList.toggle("active", isStudent);
      tabStudent.setAttribute("aria-selected", isStudent ? "true" : "false");
    }
    if (tabFaculty) {
      tabFaculty.classList.toggle("active", !isStudent);
      tabFaculty.setAttribute("aria-selected", !isStudent ? "true" : "false");
    }
    if (pageSignupKicker) pageSignupKicker.textContent = isStudent ? "CREATE STUDENT ACCOUNT" : "FACULTY REGISTRATION";
    if (pageSignupTitle) pageSignupTitle.textContent = isStudent ? "Student Registration" : "Faculty Registration";
    if (pageSignupSubtitle) {
      pageSignupSubtitle.textContent = isStudent
        ? "Register as a BCA student to activate your portal account immediately."
        : "Submit your teaching details. An Administrator must approve your account before you can log in.";
    }
    if (pageSignupSubmitLabel) {
      pageSignupSubmitLabel.textContent = isStudent ? "Create Student Account" : "Submit Faculty Registration";
    }
    if (pageStudentFields) pageStudentFields.style.display = isStudent ? "block" : "none";
    if (pageFacultyFields) pageFacultyFields.style.display = isStudent ? "none" : "block";
    if (pageSignupAcademicYearBanner) pageSignupAcademicYearBanner.style.display = isStudent ? "block" : "none";

    if (pageSignupCourseYear && pageSignupCourseYear.type !== "hidden") pageSignupCourseYear.required = isStudent;
    if (pageSignupSemester && pageSignupSemester.type !== "hidden") pageSignupSemester.required = isStudent;
    if (pageSignupDivision && pageSignupDivision.type !== "hidden") pageSignupDivision.required = isStudent;
    if (pageSignupLanguage && pageSignupLanguage.type !== "hidden") pageSignupLanguage.required = isStudent;

    if (!isStudent) {
      renderPageFacultySubjects();
      loadPublicAcademicSubjects();
    } else {
      closeAllPageFacultyDivisionMenus();
      if (typeof hideFacultyApprovalPushCard === "function") hideFacultyApprovalPushCard();
      if (typeof refreshSignupAcademicYearInfo === "function") {
        refreshSignupAcademicYearInfo(pageSignupAcademicYearBanner, pageSignupCourseYear ? pageSignupCourseYear.value : "");
      }
    }
    if (pageSignupMessage) {
      pageSignupMessage.textContent = "";
      pageSignupMessage.className = "message auth-error-summary";
    }
  };

  if (tabStudent) tabStudent.addEventListener("click", () => setPageSignupRole("student"));
  if (tabFaculty) tabFaculty.addEventListener("click", () => setPageSignupRole("faculty"));

  const wirePageSemesterPillEvents = () => {
    const toggle = document.getElementById("pageSemesterSegmentedToggle");
    if (!toggle) return;
    const btns = toggle.querySelectorAll(".sem-pill-btn");
    btns.forEach(btn => {
      btn.addEventListener("click", () => {
        const sem = btn.getAttribute("data-sem");
        if (!sem) return;
        if (pageSignupSemester) {
          pageSignupSemester.value = sem;
          pageSignupSemester.dispatchEvent(new Event("change"));
        }
        btns.forEach(b => {
          const match = b.getAttribute("data-sem") === sem;
          b.classList.toggle("active", match);
          b.setAttribute("aria-checked", match ? "true" : "false");
        });
        const is1stSem = sem === "1st Semester";
        if (pageSignupMathWrap) pageSignupMathWrap.style.display = is1stSem ? "block" : "none";
      });
    });
  };

  const updatePageSemesterOptions = (courseYear, selectedSem) => {
    if (!pageSignupSemester) return;
    const toggle = document.getElementById("pageSemesterSegmentedToggle");
    if (!courseYear) {
      pageSignupSemester.value = "";
      if (toggle) {
        toggle.innerHTML = `<span class="sem-placeholder">Select Course Year first</span>`;
      } else {
        pageSignupSemester.innerHTML = `<option value="">Select Course Year first</option>`;
      }
      if (pageSignupMathWrap) pageSignupMathWrap.style.display = "none";
      return;
    }
    const validSemesters = typeof getSemestersForCourseYear === "function"
      ? getSemestersForCourseYear(courseYear)
      : ["1st Semester", "2nd Semester"];
    const sem1 = validSemesters[0] || "1st Semester";
    const sem2 = validSemesters[1] || "2nd Semester";

    if (toggle) {
      const isSem1 = selectedSem === sem1;
      const isSem2 = selectedSem === sem2;
      pageSignupSemester.value = isSem1 ? sem1 : (isSem2 ? sem2 : "");

      toggle.innerHTML = `
        <button type="button" class="sem-pill-btn ${isSem1 ? "active" : ""}" data-sem="${escapeHtml(sem1)}" role="radio" aria-checked="${isSem1 ? "true" : "false"}">${escapeHtml(sem1)}</button>
        <button type="button" class="sem-pill-btn ${isSem2 ? "active" : ""}" data-sem="${escapeHtml(sem2)}" role="radio" aria-checked="${isSem2 ? "true" : "false"}">${escapeHtml(sem2)}</button>
      `;
      wirePageSemesterPillEvents();
    } else {
      let html = `<option value="">Select Semester</option>`;
      validSemesters.forEach(sem => {
        html += `<option value="${escapeHtml(sem)}" ${selectedSem === sem ? "selected" : ""}>${escapeHtml(sem)}</option>`;
      });
      pageSignupSemester.innerHTML = html;
      if (selectedSem && validSemesters.includes(selectedSem)) {
        pageSignupSemester.value = selectedSem;
      } else {
        pageSignupSemester.value = "";
      }
    }

    const is1stSem = pageSignupSemester.value === "1st Semester";
    if (pageSignupMathWrap) pageSignupMathWrap.style.display = is1stSem ? "block" : "none";
  };

  const syncPageDivisionPillUI = (divVal) => {
    const toggle = document.getElementById("pageDivisionSegmentedToggle");
    if (!toggle) return;
    const btns = toggle.querySelectorAll(".div-pill-btn");
    btns.forEach(b => {
      const match = !!divVal && b.getAttribute("data-div") === divVal;
      b.classList.toggle("active", match);
      b.setAttribute("aria-checked", match ? "true" : "false");
    });
  };

  const setPageSignupDivisionValue = (divVal) => {
    const nextVal = divVal || "";
    if (pageSignupDivision) {
      pageSignupDivision.value = nextVal;
    }
    syncPageDivisionPillUI(nextVal);
  };

  const wirePageDivisionPillEvents = () => {
    const toggle = document.getElementById("pageDivisionSegmentedToggle");
    if (!toggle || toggle.__hasDivisionDelegation) return;
    toggle.__hasDivisionDelegation = true;
    const selectDivision = (divVal) => {
      if (!divVal) return;
      setPageSignupDivisionValue(divVal);
      if (pageSignupDivision) {
        pageSignupDivision.dispatchEvent(new Event("change"));
      }
    };
    toggle.addEventListener("click", e => {
      const btn = e.target.closest(".div-pill-btn");
      if (!btn) return;
      e.preventDefault();
      selectDivision(btn.getAttribute("data-div"));
    });
    toggle.addEventListener("keydown", e => {
      const btn = e.target.closest(".div-pill-btn");
      if (!btn) return;
      const btns = Array.from(toggle.querySelectorAll(".div-pill-btn"));
      const idx = btns.indexOf(btn);
      if (idx < 0 || btns.length === 0) return;
      let nextIdx = -1;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") nextIdx = (idx + 1) % btns.length;
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") nextIdx = (idx - 1 + btns.length) % btns.length;
      if (nextIdx >= 0) {
        e.preventDefault();
        const nextBtn = btns[nextIdx];
        nextBtn.focus();
        selectDivision(nextBtn.getAttribute("data-div"));
      }
    });
  };

  const populatePageDivisionSelect = (selectedDiv = "", courseYear = null) => {
    if (!pageSignupDivision) return;
    const yr = courseYear || (pageSignupCourseYear ? pageSignupCourseYear.value : null);
    const divs = typeof getAvailableDivisions === "function" ? getAvailableDivisions(yr) : ["Div A", "Div B"];
    const toggle = document.getElementById("pageDivisionSegmentedToggle");

    if (toggle) {
      toggle.style.gridTemplateColumns = `repeat(${Math.max(divs.length, 1)}, 1fr)`;
      let html = "";
      divs.forEach(d => {
        const isSelected = selectedDiv === d;
        html += `<button type="button" class="div-pill-btn ${isSelected ? "active" : ""}" data-div="${escapeHtml(d)}" role="radio" aria-checked="${isSelected ? "true" : "false"}">${escapeHtml(d)}</button>`;
      });
      toggle.innerHTML = html;
      if (selectedDiv && divs.includes(selectedDiv)) {
        pageSignupDivision.value = selectedDiv;
      } else {
        pageSignupDivision.value = "";
      }
      wirePageDivisionPillEvents();
    } else {
      let html = `<option value="">-- Select Division --</option>`;
      divs.forEach(d => {
        html += `<option value="${escapeHtml(d)}" ${selectedDiv === d ? "selected" : ""}>${escapeHtml(d)}</option>`;
      });
      pageSignupDivision.innerHTML = html;
      if (selectedDiv && divs.includes(selectedDiv)) {
        pageSignupDivision.value = selectedDiv;
      } else {
        pageSignupDivision.value = "";
      }
    }
  };

  window.populatePageDivisionSelect = populatePageDivisionSelect;

  const pageYearPillBtns = document.querySelectorAll(".year-pill-btn");
  const setPageSignupCourseYearValue = (year) => {
    if (pageSignupCourseYear) {
      pageSignupCourseYear.value = year;
    }
    pageYearPillBtns.forEach(btn => {
      const isMatch = btn.getAttribute("data-year") === year;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-checked", isMatch ? "true" : "false");
    });
    updatePageSemesterOptions(year);
    populatePageDivisionSelect("", year);
    if (typeof refreshSignupAcademicYearInfo === "function") {
      refreshSignupAcademicYearInfo(document.getElementById("pageSignupAcademicYearBanner"), year);
    }
  };

  pageYearPillBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      const yr = btn.getAttribute("data-year");
      if (yr) setPageSignupCourseYearValue(yr);
    });
  });

  if (pageSignupCourseYear) {
    pageSignupCourseYear.addEventListener("change", () => {
      setPageSignupCourseYearValue(pageSignupCourseYear.value);
    });
  }
  if (pageSignupSemester) {
    pageSignupSemester.addEventListener("change", () => {
      const is1stSem = pageSignupSemester.value === "1st Semester";
      if (pageSignupMathWrap) pageSignupMathWrap.style.display = is1stSem ? "block" : "none";
    });
  }
  if (pageSignupDivision) {
    pageSignupDivision.addEventListener("change", () => {
      syncPageDivisionPillUI(pageSignupDivision.value);
    });
  }

  const setPageSignupLanguageValue = (lang) => {
    if (pageSignupLanguage) {
      pageSignupLanguage.value = lang || "";
    }
    const btns = document.querySelectorAll(".lang-pill-btn");
    btns.forEach(btn => {
      const isMatch = !!lang && btn.getAttribute("data-lang") === lang;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-checked", isMatch ? "true" : "false");
    });
  };

  const wirePageLanguagePillEvents = () => {
    const toggle = document.getElementById("pageLanguageSegmentedToggle");
    if (!toggle) return;

    if (!toggle.__hasLanguageDelegation) {
      toggle.__hasLanguageDelegation = true;
      toggle.addEventListener("click", e => {
        const btn = e.target.closest(".lang-pill-btn");
        if (!btn) return;
        e.preventDefault();
        const langVal = btn.getAttribute("data-lang");
        if (langVal) {
          setPageSignupLanguageValue(langVal);
          if (pageSignupLanguage) {
            pageSignupLanguage.dispatchEvent(new Event("change"));
          }
        }
      });
    }

    const btns = toggle.querySelectorAll(".lang-pill-btn");
    btns.forEach(btn => {
      btn.onclick = (e) => {
        e.preventDefault();
        const langVal = btn.getAttribute("data-lang");
        if (langVal) {
          setPageSignupLanguageValue(langVal);
          if (pageSignupLanguage) {
            pageSignupLanguage.dispatchEvent(new Event("change"));
          }
        }
      };
    });
  };

  if (pageSignupLanguage) {
    pageSignupLanguage.addEventListener("change", () => {
      setPageSignupLanguageValue(pageSignupLanguage.value);
    });
  }

  // Password toggle for signup page
  if (togglePageSignupPassword && pageSignupPassword) {
    togglePageSignupPassword.addEventListener("click", () => {
      const isPass = pageSignupPassword.type === "password";
      pageSignupPassword.type = isPass ? "text" : "password";
      togglePageSignupPassword.innerHTML = isPass ? eyeClosedSVG : eyeOpenSVG;
      togglePageSignupPassword.setAttribute("aria-label", isPass ? "Hide password" : "Show password");
      togglePageSignupPassword.setAttribute("title", isPass ? "Hide password" : "Show password");
    });
  }

  // Initial population of dropdowns and segmented toggles
  populatePageDivisionSelect();
  updatePageSemesterOptions("");
  wirePageLanguagePillEvents();
  setPageSignupLanguageValue("");

  let pendingFacultyPushEnrollmentToken = "";
  const facultyApprovalPushCard = document.getElementById("facultyApprovalPushCard");
  const facultyApprovalPushText = document.getElementById("facultyApprovalPushText");
  const facultyApprovalPushHint = document.getElementById("facultyApprovalPushHint");
  const btnEnableFacultyApprovalPush = document.getElementById("btnEnableFacultyApprovalPush");

  const isIosNonStandalone = () => {
    if (typeof navigator === "undefined" || typeof window === "undefined") return false;
    const ua = navigator.userAgent || "";
    const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isStandalone = Boolean(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || Boolean(window.navigator.standalone);
    return isIos && !isStandalone;
  };

  const hideFacultyApprovalPushCard = () => {
    pendingFacultyPushEnrollmentToken = "";
    if (facultyApprovalPushCard) facultyApprovalPushCard.hidden = true;
    if (facultyApprovalPushHint) {
      facultyApprovalPushHint.hidden = true;
      facultyApprovalPushHint.textContent = "";
      facultyApprovalPushHint.className = "fac-push-enroll-hint";
    }
    if (btnEnableFacultyApprovalPush) {
      btnEnableFacultyApprovalPush.disabled = false;
      btnEnableFacultyApprovalPush.hidden = false;
      btnEnableFacultyApprovalPush.textContent = "Enable Approval Alerts";
    }
  };

  const showFacultyApprovalPushCard = (enrollmentToken) => {
    pendingFacultyPushEnrollmentToken = typeof enrollmentToken === "string" ? enrollmentToken : "";
    if (!facultyApprovalPushCard || !pendingFacultyPushEnrollmentToken) return;
    facultyApprovalPushCard.hidden = false;
    if (facultyApprovalPushHint) {
      facultyApprovalPushHint.hidden = true;
      facultyApprovalPushHint.textContent = "";
      facultyApprovalPushHint.className = "fac-push-enroll-hint";
    }

    if (isIosNonStandalone()) {
      if (facultyApprovalPushText) {
        facultyApprovalPushText.textContent = "On iPhone/iPad, Web Push requires adding CampusSphere to your Home Screen first.";
      }
      if (btnEnableFacultyApprovalPush) btnEnableFacultyApprovalPush.hidden = true;
      if (facultyApprovalPushHint) {
        facultyApprovalPushHint.hidden = false;
        facultyApprovalPushHint.textContent = "Tap Share → Add to Home Screen, open CampusSphere from your Home Screen, and enable alerts after approval or login.";
      }
      return;
    }

    if (!isWebPushSupported()) {
      if (facultyApprovalPushText) {
        facultyApprovalPushText.textContent = "Web Push notifications are not supported by this browser. You can check back and log in once the Admin approves your account.";
      }
      if (btnEnableFacultyApprovalPush) btnEnableFacultyApprovalPush.hidden = true;
      return;
    }

    const perm = getDesktopNotificationPermission();
    if (perm === "denied") {
      if (facultyApprovalPushText) {
        facultyApprovalPushText.textContent = "Notifications are currently blocked in your browser settings. You can allow them anytime from site settings or enable them after logging in.";
      }
      if (btnEnableFacultyApprovalPush) btnEnableFacultyApprovalPush.hidden = true;
      return;
    }

    if (facultyApprovalPushText) {
      facultyApprovalPushText.textContent = "Enable Web Push alerts on this device to receive a notification the moment an Admin approves your faculty account. Permission is requested only when you tap below.";
    }
    if (btnEnableFacultyApprovalPush) {
      btnEnableFacultyApprovalPush.hidden = false;
      btnEnableFacultyApprovalPush.disabled = false;
      btnEnableFacultyApprovalPush.textContent = "Enable Approval Alerts";
    }
    // Pre-register Service Worker silently (no permission prompt) so activation completes early on mobile connections
    if (isWebPushSupported()) {
      registerCampusSphereServiceWorker().catch(() => {});
    }
  };

  let isEnrollingFacultyApprovalPush = false;
  if (btnEnableFacultyApprovalPush) {
    btnEnableFacultyApprovalPush.addEventListener("click", async () => {
      if (isEnrollingFacultyApprovalPush) return;
      const token = pendingFacultyPushEnrollmentToken;
      if (!token) return;
      if (!isWebPushSupported()) {
        showFacultyApprovalPushCard(token);
        return;
      }

      isEnrollingFacultyApprovalPush = true;
      btnEnableFacultyApprovalPush.disabled = true;
      btnEnableFacultyApprovalPush.textContent = "Enabling...";
      if (facultyApprovalPushHint) {
        facultyApprovalPushHint.hidden = true;
        facultyApprovalPushHint.textContent = "";
        facultyApprovalPushHint.className = "fac-push-enroll-hint";
      }
      try {
        let perm = Notification.permission;
        if (perm === "default") {
          perm = await Notification.requestPermission();
        }
        if (perm === "denied") {
          showFacultyApprovalPushCard(token);
          return;
        }
        if (perm !== "granted") {
          btnEnableFacultyApprovalPush.disabled = false;
          btnEnableFacultyApprovalPush.textContent = "Enable Approval Alerts";
          return;
        }

        btnEnableFacultyApprovalPush.textContent = "Activating alerts...";
        const reg = await ensureActiveCampusSphereServiceWorker();

        const keyRes = await apiRequest("/api/push/public-key");
        if (!keyRes || !keyRes.success || !keyRes.publicKey) {
          throw new Error((keyRes && keyRes.message) || "Push notifications are not configured on this server.");
        }

        const appServerKey = urlBase64ToUint8Array(keyRes.publicKey);
        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: appServerKey
          });
        }

        const res = await fetch(`${API_BASE_URL}/api/push/faculty-registration/subscribe`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enrollmentToken: token, subscription: sub.toJSON() })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || !data.success) {
          throw new Error((data && data.message) || "Unable to register this device for approval alerts.");
        }

        pendingFacultyPushEnrollmentToken = "";
        btnEnableFacultyApprovalPush.hidden = true;
        if (facultyApprovalPushText) {
          facultyApprovalPushText.textContent = "You are all set. We will notify this device as soon as the Admin approves your faculty account.";
        }
        if (facultyApprovalPushHint) {
          facultyApprovalPushHint.hidden = false;
          facultyApprovalPushHint.className = "fac-push-enroll-hint is-success";
          facultyApprovalPushHint.textContent = "Approval push alerts are active on this device.";
        }
        updateDesktopNotificationUI();
      } catch (err) {
        btnEnableFacultyApprovalPush.disabled = false;
        btnEnableFacultyApprovalPush.textContent = "Enable Approval Alerts";
        if (facultyApprovalPushHint) {
          facultyApprovalPushHint.hidden = false;
          facultyApprovalPushHint.className = "fac-push-enroll-hint is-error";
          facultyApprovalPushHint.textContent = err.message || "Unable to enable push notifications right now.";
        }
      } finally {
        isEnrollingFacultyApprovalPush = false;
      }
    });
  }

  // Signup Page Form Submission (Student instant admission; Faculty self-registration pending Admin approval)
  if (pageSignupForm) {
    pageSignupForm.addEventListener("submit", async e => {
      e.preventDefault();
      const role = (pageSignupRole && pageSignupRole.value === "faculty") ? "faculty" : "student";
      const name = $("pageSignupName") ? $("pageSignupName").value.trim() : "";
      const username = $("pageSignupUsername") ? $("pageSignupUsername").value.trim() : "";
      const password = pageSignupPassword ? pageSignupPassword.value : "";
      const email = $("pageSignupEmail") ? $("pageSignupEmail").value.trim().toLowerCase() : "";

      if (role === "faculty") {
        const department = $("pageSignupDepartment")
          ? ($("pageSignupDepartment").value.trim() || "Department of Computer Science & Applications")
          : "Department of Computer Science & Applications";
        const subjects = pageFacultySelectedSubjects.length
          ? [...pageFacultySelectedSubjects]
          : (pageSignupSubject && pageSignupSubject.value ? [pageSignupSubject.value] : []);
        const subject = subjects.length ? subjects[0] : "";
        const subjectDivisions = { ...pageFacultySubjectDivisions };

        if (!name) {
          if (pageSignupMessage) {
            pageSignupMessage.textContent = "Full name is required.";
            pageSignupMessage.className = "message error auth-error-summary";
          }
          return;
        }
        if (!subjects.length) {
          if (pageSignupMessage) {
            pageSignupMessage.textContent = "Please search, select, and add at least one teaching subject/class.";
            pageSignupMessage.className = "message error auth-error-summary";
          }
          return;
        }
        if (!password) {
          if (pageSignupMessage) {
            pageSignupMessage.textContent = "Password is required.";
            pageSignupMessage.className = "message error auth-error-summary";
          }
          return;
        }

        const facErr = typeof validateUserInput === "function"
          ? validateUserInput({ username, password, email, role: "faculty", subject, currentUsername: null })
          : null;
        if (facErr) {
          if (pageSignupMessage) {
            pageSignupMessage.textContent = facErr;
            pageSignupMessage.className = "message error auth-error-summary";
          }
          return;
        }

        const submitBtn = pageSignupForm.querySelector('button[type="submit"]');
        await withActionLock(submitBtn, async () => {
          try {
            const result = await registerFacultyOnServer({
              name,
              username,
              password,
              email,
              department,
              subject,
              subjects,
              subjectDivisions
            });

            pageSignupForm.reset();
            pageFacultySelectedSubjects = [];
            pageFacultySubjectDivisions = {};
            pageFacultySubjectSearchQuery = "";
            if (pageFacultySubjectSearch) pageFacultySubjectSearch.value = "";
            renderPageFacultyChips();
            renderPageFacultySubjects("");
            setPageSignupRole("faculty");

            if (pageSignupMessage) {
              pageSignupMessage.textContent = result.message || "Faculty registration submitted! Your account is pending administrator approval before you can log in.";
              pageSignupMessage.className = "message success auth-error-summary";
            }
            if (result && result.pushEnrollmentToken) {
              showFacultyApprovalPushCard(result.pushEnrollmentToken);
            }
          } catch (err) {
            console.error("Faculty signup error:", err);
            if (pageSignupMessage) {
              pageSignupMessage.textContent = err.message || "Unable to submit faculty registration.";
              pageSignupMessage.className = "message error auth-error-summary";
            }
          }
        }, { loadingText: "Submitting Request..." });
        return;
      }

      const course = $("pageSignupCourse") ? $("pageSignupCourse").value.trim() : "Bachelor of Computer Applications (BCA)";
      const courseYear = pageSignupCourseYear ? pageSignupCourseYear.value : "";
      const semester = pageSignupSemester ? pageSignupSemester.value : "";
      const division = pageSignupDivision ? pageSignupDivision.value : "";
      const languageChoice = $("pageSignupLanguage") ? $("pageSignupLanguage").value : "";
      const mathChoice = $("pageSignupMathChoice") ? $("pageSignupMathChoice").value : "";

      if (!courseYear || !semester || !division || !languageChoice) {
        if (pageSignupMessage) {
          pageSignupMessage.textContent = "Please select all required academic details (Course Year, Semester, Division, Language Choice).";
          pageSignupMessage.className = "message error";
        }
        return;
      }

      if (!password) {
        if (pageSignupMessage) {
          pageSignupMessage.textContent = "Password is required.";
          pageSignupMessage.className = "message error";
        }
        return;
      }

      const error = typeof validateUserInput === "function"
        ? validateUserInput({ username, password, email, role, courseYear, semester, currentUsername: null })
        : null;
      if (error) {
        if (pageSignupMessage) {
          pageSignupMessage.textContent = error;
          pageSignupMessage.className = "message error";
        }
        return;
      }

      const submitBtn = pageSignupForm.querySelector('button[type="submit"]');
      await withActionLock(submitBtn, async () => {
        try {
          const created = await createUserOnServer({
            name,
            username,
            password,
            email,
            role,
            division,
            semester,
            courseYear,
            course,
            languageChoice,
            mathChoice
          }, { establishSession: true });

          const cleanCreated = sanitizeClientUser(created);
          const idx = USERS.student.findIndex(u => u.username.toLowerCase() === cleanCreated.username.toLowerCase());
          if (idx >= 0) USERS.student[idx] = cleanCreated;
          else USERS.student.push(cleanCreated);
          ensureStudentRecord(cleanCreated.username);

          try {
            await hydrateUsersFromServer();
            await hydrateAcademicDataFromServer();
          } catch (hErr) {
            console.warn("Post-signup hydration warning:", hErr);
          }

          pageSignupForm.reset();
          setPageSignupCourseYearValue("");
          updatePageSemesterOptions("");
          populatePageDivisionSelect();
          setPageSignupLanguageValue("");

          if (currentUser && getStoredAuthToken()) {
            if (pageSignupMessage) {
              pageSignupMessage.textContent = "";
              pageSignupMessage.className = "message";
            }
            openPortal();
          } else {
            if (pageSignupMessage) {
              pageSignupMessage.textContent = "Account created successfully! Redirecting to Login...";
              pageSignupMessage.className = "message success";
            }
            if (typeof showLogin === "function") {
              showLogin(true, cleanCreated.username);
            }
          }
        } catch (err) {
          console.error("Signup error:", err);
          if (pageSignupMessage) {
            pageSignupMessage.textContent = err.message || "Unable to create account.";
            pageSignupMessage.className = "message error";
          }
        }
      }, { loadingText: "Creating Account..." });
    });
  }

  window.CampusSpherePublic = { showHome, showLogin, showSignup, setPageSignupRole, loadHomeStatsCount };
  window.loadHomeStatsCount = loadHomeStatsCount;
  window.refreshCampusSphereStats = () => loadHomeStatsCount(true);

  document.querySelectorAll("[data-open-login]").forEach(btn => {
    btn.addEventListener("click", () => showLogin(true));
  });

  const scrollBehaviorPref = () => (
    typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth"
  );

  const nav = home.querySelector(".public-nav");
  const toggle = home.querySelector(".public-menu-toggle");
  const closePublicMenu = () => {
    if (!nav || !toggle) return;
    nav.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Open navigation menu");
  };

  document.querySelectorAll("[data-portal-login]").forEach(btn => {
    btn.addEventListener("click", e => {
      e.preventDefault();
      closePublicMenu();
      const rawRole = String(btn.getAttribute("data-portal-login") || "student").toLowerCase();
      const targetRole = (rawRole === "faculty" || rawRole === "admin" || rawRole === "head_admin") ? rawRole : "student";
      if (typeof setLoginRole === "function") setLoginRole(targetRole);
      if (targetRole === "head_admin") {
        showLogin(false);
        if (window.location.hash.toLowerCase() !== "#head-admin-login") {
          window.location.hash = "head-admin-login";
        }
      } else {
        showLogin(true);
      }
    });
  });

  document.querySelectorAll("[data-open-signup]").forEach(btn => {
    btn.addEventListener("click", () => {
      const isFromLoginPage = Boolean(login && login.contains(btn));
      if (isFromLoginPage && currentRole === "head_admin") return;
      const targetRole = (isFromLoginPage && currentRole === "faculty") ? "faculty" : "student";
      showSignup(targetRole, true);
    });
  });

  document.querySelectorAll("[data-back-home]").forEach(link => {
    link.addEventListener("click", e => {
      e.preventDefault();
      showHome();
    });
  });

  document.querySelectorAll("[data-footer-placeholder]").forEach(link => {
    link.addEventListener("click", e => e.preventDefault());
  });

  if (nav && toggle) {
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
    });
    nav.querySelectorAll(".public-nav-link").forEach(link => {
      link.addEventListener("click", () => closePublicMenu());
    });

    const handleNavScroll = () => {
      nav.classList.toggle("is-scrolled", window.scrollY > 24);
    };
    window.addEventListener("scroll", handleNavScroll, { passive: true });
    handleNavScroll();

    document.addEventListener("click", (e) => {
      if (nav.classList.contains("is-open") && !nav.contains(e.target)) {
        closePublicMenu();
      }
    });
  }

  // Accessible Back-to-Top Control (#publicHome only)
  const backToTopBtn = document.getElementById("homeBackToTopBtn");
  if (backToTopBtn) {
    const updateBackToTop = () => {
      const isHomeVisible = !home.classList.contains("hidden") && home.style.display !== "none";
      const show = isHomeVisible && window.scrollY > 420;
      backToTopBtn.hidden = !show;
    };
    window.addEventListener("scroll", updateBackToTop, { passive: true });
    backToTopBtn.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: scrollBehaviorPref() });
    });
    updateBackToTop();
  }

  const year = document.getElementById("homeCurrentYear");
  if (year) year.textContent = String(new Date().getFullYear());

  // Aesthetic scroll-triggered reveal animations
  const revealElements = home.querySelectorAll(".reveal-item");
  if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-revealed");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: "0px 0px -40px 0px" });

    revealElements.forEach(el => revealObserver.observe(el));
  } else {
    revealElements.forEach(el => el.classList.add("is-revealed"));
  }

  const sections = [
    { id: "publicHome", href: "#publicHome" },
    { id: "quick-access", href: "#quick-access" },
    { id: "why-campussphere", href: "#why-campussphere" },
    { id: "about-campussphere", href: "#about-campussphere" },
    { id: "how-it-works", href: "#how-it-works" },
    { id: "campus-contact", href: "#campus-contact" }
  ];
  const navLinks = Array.from(home.querySelectorAll(".public-nav-link"));
  const updateActiveNav = () => {
    const y = window.scrollY + 150;
    let activeHref = "#publicHome";
    sections.forEach(item => {
      const section = document.getElementById(item.id);
      if (section && !section.hidden && section.offsetTop <= y) activeHref = item.href;
    });
    navLinks.forEach(link => {
      const isMatch = link.getAttribute("href") === activeHref;
      link.classList.toggle("active", isMatch);
      if (isMatch) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  };
  window.addEventListener("scroll", updateActiveNav, { passive: true });
  updateActiveNav();

  window.addEventListener("hashchange", () => {
    if (currentUser) return;
    const h = window.location.hash.toLowerCase();
    if (h === "#signup") {
      const isSignupVisible = Boolean(signup && !signup.classList.contains("hidden") && signup.style.display !== "none");
      if (!isSignupVisible) {
        showSignup("student", false);
      }
    } else if (h === "#head-admin-login" || h === "#headadminlogin") {
      if (typeof setLoginRole === "function") setLoginRole("head_admin");
      showLogin(false);
    } else if (h === "#faculty-login" || h === "#facultylogin") {
      if (typeof setLoginRole === "function") setLoginRole("faculty");
      showLogin(false);
    } else if (h === "#login" || h === "#signin") {
      showLogin(false);
    } else if (h === "#students" || h === "#student-statistics" || h === "#students-faculty-count") {
      showHome();
      loadHomeStatsCount();
    } else if (h === "#publichome" || h === "" || h.startsWith("#why") || h.startsWith("#courses") || h.startsWith("#student") || h.startsWith("#campus") || h.startsWith("#academic") || h.startsWith("#about")) {
      showHome();
    }
  });

  /* If a logged-in session is restored asynchronously via GET /api/auth/session,
     restorePersistentSession() hides this public layer and invokes openPortal(). */
  if (window.location.hash.toLowerCase() === "#signup" || window.location.pathname.toLowerCase().startsWith("/signup")) {
    showSignup("student", false);
  } else if (window.location.hash.toLowerCase() === "#head-admin-login" || window.location.hash.toLowerCase() === "#headadminlogin") {
    if (typeof setLoginRole === "function") setLoginRole("head_admin");
    showLogin(false);
  } else if (window.location.hash.toLowerCase() === "#faculty-login" || window.location.hash.toLowerCase() === "#facultylogin") {
    if (typeof setLoginRole === "function") setLoginRole("faculty");
    showLogin(false);
  } else if (window.location.hash.toLowerCase() === "#login" || window.location.hash.toLowerCase() === "#signin" || window.location.pathname.toLowerCase().startsWith("/login")) {
    showLogin(false);
  } else {
    showHome();
  }
})();

/* ============================================================================
   PROMPT 26: CROSS-BROWSER ACCESSIBILITY, FOCUS MANAGEMENT & KEYBOARD UX
   - Modal focus trap & restoration
   - Escape key closes active modal & restores trigger focus
   - Tablist arrow key navigation (Left/Right/Up/Down)
   - Mobile navigation Escape key handler
   ============================================================================ */
(function setupPrompt26Accessibility() {
  let lastActiveModalTrigger = null;

  // Track the element that triggered or had focus before a modal opened
  document.addEventListener("focusin", (e) => {
    const activeModal = getCurrentlyActiveModal();
    if (!activeModal && e.target && e.target !== document.body) {
      lastActiveModalTrigger = e.target;
    }
  }, true);

  // Also catch click on triggers
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("button, a, [role='button'], [data-open-modal]");
    if (trigger && !getCurrentlyActiveModal()) {
      lastActiveModalTrigger = trigger;
    }
  }, true);

  function getCurrentlyActiveModal() {
    const modalDefinitions = [
      { id: "signupModal", close: typeof closeSignupModal === "function" ? closeSignupModal : null },
      { id: "editProfileModal", close: typeof closeEditProfileModal === "function" ? closeEditProfileModal : null },
      { id: "cropImageModal", close: typeof closeCropModal === "function" ? closeCropModal : null },
      { id: "facultyEditProfileModal", close: typeof closeFacultyEditProfileModal === "function" ? closeFacultyEditProfileModal : null },
      { id: "adminFacultyEditModal", close: typeof closeAdminFacultyEditModal === "function" ? closeAdminFacultyEditModal : null },
      { id: "aiAnalysisModal", close: typeof closeAiAnalysisModal === "function" ? closeAiAnalysisModal : null },
      { id: "subjectModal", close: typeof closeSubjectModal === "function" ? closeSubjectModal : null },
      { id: "divisionModal", close: typeof closeAddDivisionModal === "function" ? closeAddDivisionModal : null },
      { id: "progressionApproveModal", close: typeof closeProgressionApproveModal === "function" ? closeProgressionApproveModal : null },
      { id: "graduationCorrectionModal", close: typeof closeGraduationCorrectionModal === "function" ? closeGraduationCorrectionModal : null },
      { id: "studentLifecycleModal", close: typeof closeStudentLifecycleModal === "function" ? closeStudentLifecycleModal : null },
      { id: "facultyApprovalDecisionModal", close: typeof closeFacultyApprovalDecisionModal === "function" ? closeFacultyApprovalDecisionModal : null }
    ];

    for (let i = modalDefinitions.length - 1; i >= 0; i--) {
      const def = modalDefinitions[i];
      const el = document.getElementById(def.id);
      if (el && !el.classList.contains("hidden") && el.style.display !== "none" && (el.offsetWidth > 0 || el.offsetHeight > 0)) {
        return { element: el, close: def.close };
      }
    }
    return null;
  }

  // Global keydown listener
  document.addEventListener("keydown", (e) => {
    const activeModal = getCurrentlyActiveModal();

    // 1. ESCAPE KEY: Close active modal or mobile nav & restore focus
    if (e.key === "Escape" || e.keyCode === 27) {
      if (activeModal && typeof activeModal.close === "function") {
        e.preventDefault();
        e.stopPropagation();
        activeModal.close();
        if (lastActiveModalTrigger && typeof lastActiveModalTrigger.focus === "function") {
          try {
            lastActiveModalTrigger.focus();
          } catch (_) {}
        }
        return;
      }

      // Check if public mobile nav is open
      const nav = document.querySelector(".public-nav.is-open");
      const toggle = document.querySelector(".public-menu-toggle");
      if (nav && toggle) {
        e.preventDefault();
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-label", "Open navigation menu");
        try {
          toggle.focus();
        } catch (_) {}
        return;
      }
    }

    // 2. TAB KEY: Focus Trap inside active modal
    if (e.key === "Tab" && activeModal) {
      const focusableSelector = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
      const focusableNodes = Array.from(activeModal.element.querySelectorAll(focusableSelector))
        .filter(node => node.offsetWidth > 0 || node.offsetHeight > 0 || node.getClientRects().length > 0);

      if (focusableNodes.length > 0) {
        const firstFocusable = focusableNodes[0];
        const lastFocusable = focusableNodes[focusableNodes.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstFocusable || !activeModal.element.contains(document.activeElement)) {
            e.preventDefault();
            lastFocusable.focus();
          }
        } else {
          if (document.activeElement === lastFocusable || !activeModal.element.contains(document.activeElement)) {
            e.preventDefault();
            firstFocusable.focus();
          }
        }
      }
      return;
    }

    // 3. ARROW KEYS: Navigation on [role="tab"] within [role="tablist"]
    if (document.activeElement && document.activeElement.getAttribute("role") === "tab") {
      const tablist = document.activeElement.closest('[role="tablist"]');
      if (tablist) {
        const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'))
          .filter(t => t.offsetWidth > 0 || t.offsetHeight > 0 || t.getClientRects().length > 0);
        const idx = tabs.indexOf(document.activeElement);

        if (idx !== -1) {
          let nextIdx = -1;
          if (e.key === "ArrowRight" || e.key === "ArrowDown") {
            nextIdx = (idx + 1) % tabs.length;
          } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
            nextIdx = (idx - 1 + tabs.length) % tabs.length;
          }

          if (nextIdx !== -1) {
            e.preventDefault();
            tabs[nextIdx].click();
            tabs[nextIdx].focus();
          }
        }
      }
    }
  });

  // Expose helper on window for automated testing verification
  window.__prompt26 = {
    getCurrentlyActiveModal,
    getLastActiveTrigger: () => lastActiveModalTrigger
  };
})();

/* ============================================================================
   PROMPT 27: ENFORCE ORIGINAL LIGHT MODE ON ALL DEVICES & PLATFORMS
   Guarantees that CampusSphere stays strictly in its original light design
   regardless of OS, browser, or device dark-mode preferences or dynamic changes.
   ============================================================================ */
(function enforcePrompt27LightMode() {
  function applyLightMode() {
    try {
      document.documentElement.style.setProperty("color-scheme", "light", "important");
      if (document.body) {
        document.body.style.setProperty("color-scheme", "light", "important");
      }
    } catch (_) {}
  }

  applyLightMode();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyLightMode);
  }

  // Dynamic system theme change listener: guarantee light mode remains enforced
  try {
    const darkMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    if (darkMediaQuery && typeof darkMediaQuery.addEventListener === "function") {
      darkMediaQuery.addEventListener("change", applyLightMode);
    } else if (darkMediaQuery && typeof darkMediaQuery.addListener === "function") {
      darkMediaQuery.addListener(applyLightMode);
    }
  } catch (_) {}

  window.__prompt27 = {
    isLightEnforced: () => {
      const meta = document.querySelector('meta[name="color-scheme"]');
      const cs = window.getComputedStyle(document.documentElement).colorScheme;
      return (!meta || meta.content === "light") && (cs ? cs.includes("light") : true);
    }
  };
})();

/* ============================================================================
   CAMPUSSPHERE — COURSES & SYLLABUS MANAGEMENT MODULE
   Admin management (Upload, Replace, Delete, View, Download)
   Student & Faculty access (View, Download)
   Academic Structure:
     First Year BCA (2025–26): Semester 1, Semester 2
     Second Year BCA (2026–27): Semester 3, Semester 4
     Third Year BCA (2027–28): Semester 5, Semester 6
   ============================================================================ */

const SYLLABUS_COURSE_LEVELS = [
  {
    yearLevel: 1,
    yearTitle: "First Year BCA",
    semesterLabel: "Semester I & II",
    semesters: [
      { semester: 1, title: "Semester 1", roman: "Semester I" },
      { semester: 2, title: "Semester 2", roman: "Semester II" }
    ]
  },
  {
    yearLevel: 2,
    yearTitle: "Second Year BCA",
    semesterLabel: "Semester III & IV",
    semesters: [
      { semester: 3, title: "Semester 3", roman: "Semester III" },
      { semester: 4, title: "Semester 4", roman: "Semester IV" }
    ]
  },
  {
    yearLevel: 3,
    yearTitle: "Third Year BCA",
    semesterLabel: "Semester V & VI",
    semesters: [
      { semester: 5, title: "Semester 5", roman: "Semester V" },
      { semester: 6, title: "Semester 6", roman: "Semester VI" }
    ]
  }
];

const SYLLABUS_ACADEMIC_YEARS = SYLLABUS_COURSE_LEVELS;

window.__cachedSyllabi = [];
window.__syllabusMaxFileSizeMb = 100;

function formatSyllabusFileSize(bytes) {
  if (bytes === null || bytes === undefined || isNaN(bytes)) return "--";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + " GB";
}

function renderSyllabusPageHtml() {
  const isAdmin = currentUser && currentUser.role === "admin";
  const isStudent = currentUser && currentUser.role === "student";
  if (isStudent) {
    const stuPlacement = getEffectiveStudentDisplayPlacement(currentUser);
    const activeSemSubjects = getSubjectsForStudent(currentUser);
    const semCreditsCount = activeSemSubjects.reduce((sum, s) => sum + (Number(s.credits) || 3), 0);
    return `
      <div class="syllabus-mgmt-page stu-syllabus-page">
        <div class="stu-summary-strip cols-3">
          <div class="stu-summary-tile">
            <div class="stu-summary-top">
              <span class="stu-summary-icon is-blue">${renderIcon("graduation-cap", 18)}</span>
              <span class="stu-kpi-status is-info">${escapeHtml(stuPlacement.courseYear || "BCA")}</span>
            </div>
            <div class="stu-summary-val">${escapeHtml(stuPlacement.semester || "1st Semester")}</div>
            <div class="stu-summary-lbl">Active Semester</div>
            <small class="stu-summary-sub">RCUB NEP Curriculum</small>
          </div>
          <div class="stu-summary-tile">
            <div class="stu-summary-top">
              <span class="stu-summary-icon is-emerald">${renderIcon("book-open", 18)}</span>
              <span class="stu-kpi-status is-neutral">${escapeHtml(stuPlacement.division || "Div A")}</span>
            </div>
            <div class="stu-summary-val">${activeSemSubjects.length}</div>
            <div class="stu-summary-lbl">Semester Subjects</div>
            <small class="stu-summary-sub">Theory &amp; practical courses</small>
          </div>
          <div class="stu-summary-tile">
            <div class="stu-summary-top">
              <span class="stu-summary-icon is-amber">${renderIcon("award", 18)}</span>
              <span class="stu-kpi-status is-good">Credits</span>
            </div>
            <div class="stu-summary-val">${semCreditsCount}</div>
            <div class="stu-summary-lbl">Semester Credits</div>
            <small class="stu-summary-sub">Total allocated credits</small>
          </div>
        </div>

        <section class="panel stu-page-panel">
          <div class="panel-head stu-page-header">
            <div>
              <h3>Course Syllabus &amp; Curriculum</h3>
              <small class="stu-page-subtitle">Semester-wise BCA subject catalog, credits, and official RCUB syllabus PDFs</small>
            </div>
            <span class="stu-meta-pill">${renderIcon("book", 14)} ${escapeHtml(stuPlacement.semester || "1st Semester")}</span>
          </div>

          <div id="syllabusContentContainer" class="syllabus-content-container">
            <div class="syllabus-loading-state">
              <div class="spinner"></div>
              <p>Loading syllabus curriculum...</p>
            </div>
          </div>
        </section>
      </div>
    `;
  }
  return `
    <div class="syllabus-mgmt-page">
      <div class="welcome" style="margin-bottom: 24px;">
        <div>
          <p class="eyebrow">${isAdmin ? "Curriculum Administration" : "Academic Curriculum"}</p>
          <h1>Courses &amp; Syllabus Management</h1>
          <p>${isAdmin
            ? "Manage BCA syllabus PDFs for all six semesters."
            : "Access official BCA curriculum guidelines and download semester-wise syllabus PDFs."}</p>
        </div>
        <div class="welcome-icon">${renderIcon("book-open", 25)}</div>
      </div>

      <div id="syllabusContentContainer" class="syllabus-content-container">
        <div class="syllabus-loading-state">
          <div class="spinner"></div>
          <p>Loading syllabus curriculum...</p>
        </div>
      </div>
    </div>
  `;
}

async function initSyllabusPage() {
  await loadSyllabusData();
}

async function loadSyllabusData() {
  const container = $("syllabusContentContainer");
  if (!container) return;

  try {
    const selectedYear = String(window.__selectedSyllabusAcademicYear || "").trim();
    const listUrl = selectedYear
      ? `${API_BASE_URL}/api/syllabus?academicYear=${encodeURIComponent(selectedYear)}`
      : `${API_BASE_URL}/api/syllabus`;
    const res = await authenticatedFetch(listUrl);
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.message || `Failed to fetch syllabus data (${res.status})`);
    }

    const data = await res.json();
    if (!data.success) {
      throw new Error(data.message || "Failed to load syllabus records.");
    }

    window.__cachedSyllabi = data.syllabi || [];
    window.__syllabusMaxFileSizeMb = data.maxFileSizeMb || 100;

    renderSyllabusCards(window.__cachedSyllabi, window.__syllabusMaxFileSizeMb);
  } catch (error) {
    console.error("Error loading syllabus:", error);
    if (container) {
      container.innerHTML = `
        <div class="syllabus-error-card">
          <div style="font-size: 32px; margin-bottom: 10px;">${renderIcon("alert-triangle", 18)}</div>
          <h3 style="color: #0f172a; margin: 0 0 6px 0;">Unable to Load Syllabus</h3>
          <p style="color: #64748b; margin: 0 0 16px 0; font-size: 14px;">${escapeHtml(error.message || "Please check your network connection.")}</p>
          <button type="button" class="primary-btn" data-action="retry-syllabus">Retry</button>
        </div>
      `;
    }
  }
}

function renderSyllabusCards(syllabi, maxMb) {
  const container = $("syllabusContentContainer");
  if (!container) return;

  const effectiveUser = IS_STANDALONE_SYLLABUS_PAGE
    ? (typeof window !== "undefined" ? window.currentUser : null)
    : currentUser;
  const isAdmin = Boolean(effectiveUser && effectiveUser.role === "admin");
  const syllabiMap = new Map();
  (syllabi || []).forEach(s => syllabiMap.set(Number(s.yearLevel || s.semester), s));

  if (isAdmin) {
    // ADMIN LANDING VIEW: Exactly THREE cards, 1 PDF per Year Card
    let html = `<div class="syllabus-grid admin-syllabus-grid">`;

    SYLLABUS_COURSE_LEVELS.forEach(yearGroup => {
      const doc = syllabiMap.get(yearGroup.yearLevel);
      const isUp = Boolean(doc && doc.isUploaded);
      const cardYear = (doc && doc.academicYear) || window.__selectedSyllabusAcademicYear || window.activeInstitutionalAcademicYear || "";

      html += `
        <article class="syllabus-card admin-year-card" data-year-level="${yearGroup.yearLevel}">
          <div class="admin-card-top-content">
            <span class="semester-tag">${escapeHtml(yearGroup.semesterLabel)}</span>
            <div class="syllabus-card-header">
              <svg class="syllabus-cap-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2L1 8l11 6 9-4.91V16.5c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5V7.5L12 2z"/>
                <path d="M5 12.5v4.2c0 2.2 3.13 4.3 7 4.3s7-2.1 7-4.3v-4.2l-7 3.8-7-3.8z"/>
              </svg>
              <div>
                <h2 class="syllabus-card-title">${escapeHtml(yearGroup.yearTitle)}</h2>
                <small class="admin-year-sub">${cardYear ? `Academic Year: ${escapeHtml(cardYear)}` : "NEP BCA Curriculum"}</small>
              </div>
            </div>

            <div class="admin-sem-status-list">
              <div class="admin-sem-status-row">
                <span class="sem-name">Syllabus PDF</span>
                <span class="sem-badge ${isUp ? "is-uploaded" : "is-pending"}">
                  ${isUp ? "✓ Uploaded" : "Not Uploaded"}
                </span>
              </div>
              ${isUp ? `
                <div class="admin-year-file-summary text-truncate" title="${escapeHtml(doc.originalFilename || '')}">
                  ${renderIcon('file-text', 16)} ${escapeHtml(doc.originalFilename || 'Syllabus.pdf')} (${escapeHtml(doc.formattedSize || formatSyllabusFileSize(doc.fileSize))})
                </div>
              ` : `
                <div class="admin-year-file-summary text-muted">
                  No syllabus PDF uploaded for this academic year yet.
                </div>
              `}
            </div>
          </div>

          <button type="button" class="syllabus-download-btn admin-upload-btn" data-action="open-admin-year-syllabus" data-year-level="${yearGroup.yearLevel}" aria-label="Upload Syllabus for ${escapeHtml(yearGroup.yearTitle)}">
            ${isUp ? "MANAGE / REPLACE SYLLABUS" : "UPLOAD SYLLABUS"}
          </button>
        </article>
      `;
    });

    html += `</div>`;
    container.innerHTML = html;
    return;
  }

  // STUDENT & FACULTY VIEW
  const isStudentRole = Boolean(effectiveUser && effectiveUser.role === "student" && !IS_STANDALONE_SYLLABUS_PAGE);
  if (isStudentRole) {
    const stuPlacement = getEffectiveStudentDisplayPlacement(effectiveUser);
    const activeSem = stuPlacement.semester || "1st Semester";
    const catalog = (ACADEMIC && Array.isArray(ACADEMIC.subjects) && ACADEMIC.subjects.length) ? ACADEMIC.subjects : SUBJECTS;
    const allSems = ["1st Semester", "2nd Semester", "3rd Semester", "4th Semester", "5th Semester", "6th Semester"];
    const orderedSems = [activeSem, ...allSems.filter(semLabel => semLabel !== activeSem)];

    const curriculumCardsHtml = orderedSems.map(semLabel => {
      const semSubjects = catalog.filter(s => s && s.semester === semLabel);
      if (!semSubjects.length) return "";
      const isCurrentSem = semLabel === activeSem;
      const semCredits = semSubjects.reduce((sum, s) => sum + (Number(s.credits) || 3), 0);
      return `<article class="stu-syl-sem-card ${isCurrentSem ? 'is-current' : ''}">
        <div class="stu-syl-sem-head">
          <div>
            <h4>${escapeHtml(semLabel)}</h4>
            <small>${semSubjects.length} Subjects • ${semCredits} Credits</small>
          </div>
          ${isCurrentSem ? '<span class="stu-kpi-status is-info">Your Semester</span>' : `<span class="stu-kpi-status is-neutral">${escapeHtml(getCourseYearForSemester(semLabel) || '')}</span>`}
        </div>
        <div class="stu-syl-subj-list">
          ${semSubjects.map(s => {
            const isLab = isLabSubject(s);
            return `<div class="stu-syl-subj-item">
              <span class="stu-syl-subj-name">${escapeHtml(s.name)}</span>
              <span class="stu-syl-subj-meta">${isLab ? 'Lab' : 'Theory'} • ${escapeHtml(s.credits || 3)} cr</span>
            </div>`;
          }).join("")}
        </div>
      </article>`;
    }).filter(Boolean).join("");

    const pdfCardsHtml = SYLLABUS_ACADEMIC_YEARS.map(yearGroup => {
      const doc = syllabiMap.get(yearGroup.yearLevel);
      const isUp = Boolean(doc && doc.isUploaded);
      const cardYear = (doc && doc.academicYear) || window.__selectedSyllabusAcademicYear || window.activeInstitutionalAcademicYear || "";
      const safeFile = escapeHtml((doc && doc.originalFilename) || "Syllabus.pdf");
      const safeSize = escapeHtml((doc && doc.formattedSize) || formatSyllabusFileSize(doc && doc.fileSize));

      return `
        <article class="stu-syl-pdf-card ${isUp ? 'is-ready' : 'is-pending'}" data-year-level="${yearGroup.yearLevel}">
          <div class="stu-syl-pdf-top">
            <span class="stu-meta-pill">${escapeHtml(yearGroup.semesterLabel)}${cardYear ? ` • ${escapeHtml(cardYear)}` : ""}</span>
            <span class="stu-kpi-status ${isUp ? 'is-good' : 'is-neutral'}">${isUp ? '✓ Available' : 'Pending'}</span>
          </div>
          <div class="stu-syl-pdf-body">
            <div class="stu-syl-pdf-icon" aria-hidden="true">${renderIcon("book-open", 20)}</div>
            <div>
              <h4>${escapeHtml(yearGroup.yearTitle)}</h4>
              <small>RCUB NEP Curriculum</small>
            </div>
          </div>
          <div class="stu-syl-pdf-file">
            ${isUp
              ? `${renderIcon("file-text", 15)} <span class="text-truncate">${safeFile} (${safeSize})</span>`
              : `<span class="stu-muted-note">Official syllabus PDF will be available once uploaded.</span>`}
          </div>
          <button type="button" class="syllabus-download-btn stu-syl-dl-btn" ${!isUp ? "disabled" : ""} data-action="download-syllabus-pdf" data-year-level="${yearGroup.yearLevel}" data-filename="${escapeAttr((doc && doc.originalFilename) || '')}" aria-label="Download Syllabus for ${escapeAttr(yearGroup.yearTitle)}">
            ${isUp ? `${renderIcon("download", 16)}<span>Download Syllabus PDF</span>` : `${renderIcon("hourglass", 16)}<span>Pending Upload</span>`}
          </button>
        </article>
      `;
    }).join("");

    container.innerHTML = `
      <div class="stu-syl-section-block">
        <div class="stu-syl-section-title">
          <h4>Official Year-Wise Syllabus PDFs</h4>
          <span>Institutional RCUB NEP curriculum documents</span>
        </div>
        <div class="stu-syl-pdf-grid">${pdfCardsHtml}</div>
      </div>

      <div class="stu-syl-section-block">
        <div class="stu-syl-section-title">
          <h4>Semester &amp; Subject Curriculum</h4>
          <span>Configured subjects across BCA semesters (${catalog.length} active subjects)</span>
        </div>
        <div class="stu-syl-sem-grid">${curriculumCardsHtml}</div>
      </div>
    `;
    return;
  }

  // FACULTY & STANDALONE VIEW: 3 clean cards with 1 DOWNLOAD SYLLABUS action per year card
  let html = `<div class="syllabus-grid">`;
  SYLLABUS_ACADEMIC_YEARS.forEach(yearGroup => {
    const doc = syllabiMap.get(yearGroup.yearLevel);
    const isUp = Boolean(doc && doc.isUploaded);
    const cardYear = (doc && doc.academicYear) || window.__selectedSyllabusAcademicYear || window.activeInstitutionalAcademicYear || "";

    html += `
      <article class="syllabus-card" data-year-level="${yearGroup.yearLevel}">
        <div class="admin-card-top-content">
          <span class="semester-tag">${escapeHtml(yearGroup.semesterLabel)}${cardYear ? ` • ${escapeHtml(cardYear)}` : ""}</span>
          <div class="syllabus-card-header">
            <svg class="syllabus-cap-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2L1 8l11 6 9-4.91V16.5c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5V7.5L12 2z"/>
              <path d="M5 12.5v4.2c0 2.2 3.13 4.3 7 4.3s7-2.1 7-4.3v-4.2l-7 3.8-7-3.8z"/>
            </svg>
            <div>
              <h2 class="syllabus-card-title">${escapeHtml(yearGroup.yearTitle)}</h2>
              <small class="admin-year-sub">RCUB NEP Curriculum</small>
            </div>
          </div>

          <div class="admin-sem-status-list">
            <div class="admin-sem-status-row">
              <span class="sem-name">Curriculum Guidelines</span>
              <span class="sem-badge ${isUp ? "is-uploaded" : "is-pending"}">
                ${isUp ? "✓ Available" : "Pending Upload"}
              </span>
            </div>
            ${isUp ? `
              <div class="admin-year-file-summary text-truncate" title="${escapeHtml(doc.originalFilename || '')}">
                ${renderIcon('file-text', 16)} ${escapeHtml(doc.originalFilename || 'Syllabus.pdf')} (${escapeHtml(doc.formattedSize || formatSyllabusFileSize(doc.fileSize))})
              </div>
            ` : `
              <div class="admin-year-file-summary text-muted">
                Official syllabus PDF will be available soon.
              </div>
            `}
          </div>
        </div>

        <button type="button" class="syllabus-download-btn full-width" ${!isUp ? "disabled" : ""} data-action="download-syllabus-pdf" data-year-level="${yearGroup.yearLevel}" data-filename="${escapeHtml(doc?.originalFilename || '')}" aria-label="Download Syllabus for ${escapeHtml(yearGroup.yearTitle)}">
          ${isUp ? `${renderIcon("download", 18)} DOWNLOAD SYLLABUS` : `${renderIcon("hourglass", 18)} PENDING UPLOAD`}
        </button>
      </article>
    `;
  });
  html += `</div>`;
  container.innerHTML = html;
}

let currentAdminModalYearLevel = 1;
let isSyllabusReplaceMode = false;

function openAdminYearSyllabusModal(yearLevel) {
  ensureSyllabusModalsInDom();

  currentAdminModalYearLevel = Number(yearLevel || 1);
  isSyllabusReplaceMode = false;
  clearSyllabusSelectedFile();
  renderAdminModalContent();

  const modal = $("syllabusUploadModalBackdrop");
  if (modal) modal.classList.remove("hidden");
}

function setAdminModalReplaceMode(isReplacing) {
  isSyllabusReplaceMode = Boolean(isReplacing);
  clearSyllabusSelectedFile();
  renderAdminModalContent();
}

function renderAdminModalContent() {
  const container = $("adminModalDynamicContent");
  if (!container) return;

  const yearGroup = SYLLABUS_COURSE_LEVELS.find(y => y.yearLevel === currentAdminModalYearLevel) || SYLLABUS_COURSE_LEVELS[0];
  const titleEl = $("syllabusUploadModalTitle");
  const subEl = $("syllabusUploadModalSubtitle");

  const syllabiMap = new Map();
  (window.__cachedSyllabi || []).forEach(s => syllabiMap.set(Number(s.yearLevel || s.semester), s));

  const currentDoc = syllabiMap.get(currentAdminModalYearLevel);
  const isUploaded = Boolean(currentDoc && currentDoc.isUploaded);
  const targetYear = (currentDoc && currentDoc.academicYear) || window.__selectedSyllabusAcademicYear || window.activeInstitutionalAcademicYear || "";

  if (titleEl) titleEl.textContent = `Upload & Manage Syllabus`;
  if (subEl) subEl.textContent = `${yearGroup.yearTitle} • ${yearGroup.semesterLabel}${targetYear ? ` (Academic Year: ${targetYear})` : ""}`;

  let html = "";

  if (isUploaded && !isSyllabusReplaceMode) {
    const uploadDateStr = currentDoc.updatedAt || currentDoc.createdAt;
    const formattedDate = uploadDateStr
      ? new Date(uploadDateStr).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
      : "--";

    html = `
      <div class="admin-modal-current-syl-box">
        <div class="current-syl-status-header">
          <span class="syllabus-status-pill uploaded"><span class="pill-dot"></span> ✓ Published</span>
          <span class="current-syl-sem-title">${escapeHtml(yearGroup.yearTitle)} Syllabus</span>
        </div>

        <div class="current-syl-file-details">
          <div class="syl-meta-row">
            <span class="meta-label">Academic Year:</span>
            <strong class="meta-value">${escapeHtml(targetYear || "NEP BCA Curriculum")} (${escapeHtml(yearGroup.semesterLabel)})</strong>
          </div>
          <div class="syl-meta-row">
            <span class="meta-label">File:</span>
            <strong class="meta-value text-truncate" title="${escapeHtml(currentDoc.originalFilename || '')}">
              ${escapeHtml(currentDoc.originalFilename || 'Syllabus.pdf')}
            </strong>
          </div>
          <div class="syl-meta-row">
            <span class="meta-label">Size:</span>
            <span class="meta-value">${escapeHtml(currentDoc.formattedSize || formatSyllabusFileSize(currentDoc.fileSize))}</span>
          </div>
          <div class="syl-meta-row">
            <span class="meta-label">Updated:</span>
            <span class="meta-value">${escapeHtml(formattedDate)}</span>
          </div>
          ${currentDoc.uploadedBy ? `
            <div class="syl-meta-row">
              <span class="meta-label">Uploaded By:</span>
              <span class="meta-value">${escapeHtml(currentDoc.uploadedBy)}</span>
            </div>
          ` : ''}
        </div>

        <div class="admin-modal-action-bar">
          <button type="button" class="syllabus-btn syllabus-btn-view" data-action="preview-syllabus-pdf" data-year-level="${currentAdminModalYearLevel}" title="View PDF in new tab">
            ${renderIcon("eye", 18)} View
          </button>
          <button type="button" class="syllabus-btn syllabus-btn-download" data-action="download-current-syllabus-pdf" data-filename="${escapeHtml(currentDoc.originalFilename || '')}" title="Download PDF file">
            ${renderIcon("download", 18)} Download
          </button>
          <button type="button" class="syllabus-btn syllabus-btn-replace" data-action="set-admin-modal-replace-mode" data-replace="true" title="Replace with a new PDF file">
            ${renderIcon("rotate-cw", 18)} Replace
          </button>
          <button type="button" class="syllabus-btn syllabus-btn-delete" data-action="confirm-delete-syllabus" data-filename="${escapeHtml(currentDoc.originalFilename || '')}" title="Delete this syllabus PDF">
            ${renderIcon("trash-2", 18)} Delete
          </button>
        </div>
      </div>

      <div class="modal-actions" style="margin-top: 16px; display: flex; justify-content: flex-end;">
        <button type="button" class="secondary-btn" data-action="close-syllabus-modal">Close</button>
      </div>
    `;
  } else {
    // Upload or Replace file form
    html = `
      <form id="syllabusUploadForm" class="syllabus-upload-form">
        <div class="admin-upload-prompt-text" style="margin-bottom: 14px; font-size: 13.5px; color: #334155;">
          ${isSyllabusReplaceMode 
            ? `<strong>Replace Syllabus:</strong> Select a new genuine PDF file to replace the existing syllabus for <em>${escapeHtml(yearGroup.yearTitle)} (${escapeHtml(yearGroup.semesterLabel)})</em>.` 
            : `<strong>Upload Syllabus:</strong> Select the official curriculum PDF for <em>${escapeHtml(yearGroup.yearTitle)} (${escapeHtml(yearGroup.semesterLabel)}${targetYear ? ` • ${escapeHtml(targetYear)}` : ""})</em>.`}
        </div>

        <div class="form-group">
          <div id="syllabusDropzone" class="syllabus-dropzone" tabindex="0" role="button" aria-label="Click or drag PDF file here to upload">
            <input type="file" id="syllabusFileInput" accept=".pdf,application/pdf" class="syllabus-file-input" />
            <div class="dropzone-content">
              <span class="dropzone-icon">${renderIcon("file-text", 22)}</span>
              <p class="dropzone-prompt"><strong>Click to browse</strong> or drag & drop PDF here</p>
              <span class="dropzone-hint">Strictly genuine PDF files only (.pdf) • Max size: <span id="syllabusMaxSizeDisplay">${window.__syllabusMaxFileSizeMb || 100}</span> MB</span>
            </div>
          </div>

          <div id="syllabusSelectedFileInfo" class="syllabus-selected-file hidden">
            <span class="file-icon">${renderIcon("files", 21)}</span>
            <div class="file-details">
              <strong id="syllabusSelectedFileName">document.pdf</strong>
              <span id="syllabusSelectedFileSize">0 MB</span>
            </div>
            <button type="button" class="remove-file-btn" data-action="clear-syllabus-file" aria-label="Remove selected file">&times;</button>
          </div>
        </div>

        <div id="syllabusUploadProgressWrap" class="syllabus-progress-wrap hidden">
          <div class="progress-bar-bg">
            <div id="syllabusProgressBarFill" class="progress-bar-fill" style="width: 0%;"></div>
          </div>
          <span id="syllabusProgressText" class="progress-text">Uploading... 0%</span>
        </div>

        <div id="syllabusUploadAlert" class="message hidden" role="alert"></div>

        <div class="modal-actions" style="margin-top: 20px; display: flex; justify-content: flex-end; gap: 10px;">
          ${isSyllabusReplaceMode ? `
            <button type="button" class="secondary-btn" data-action="set-admin-modal-replace-mode" data-replace="false">Back to Details</button>
            <button type="submit" id="syllabusUploadSubmitBtn" class="primary-btn">
              <span>${renderIcon("rotate-cw", 18)}</span> <span id="syllabusUploadSubmitText">Replace Syllabus</span>
            </button>
          ` : `
            <button type="button" class="secondary-btn" data-action="close-syllabus-modal">Cancel</button>
            <button type="submit" id="syllabusUploadSubmitBtn" class="primary-btn">
              <span>${renderIcon("upload", 18)}</span> <span id="syllabusUploadSubmitText">Upload Syllabus</span>
            </button>
          `}
        </div>
      </form>
    `;
  }

  container.innerHTML = html;

  const dropzone = $("syllabusDropzone");
  const fileInput = $("syllabusFileInput");
  if (dropzone && fileInput) {
    dropzone.onclick = () => fileInput.click();
    dropzone.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fileInput.click();
      }
    };
    dropzone.ondragover = (e) => {
      e.preventDefault();
      dropzone.classList.add("drag-over");
    };
    dropzone.ondragleave = (e) => {
      e.preventDefault();
      dropzone.classList.remove("drag-over");
    };
    dropzone.ondrop = (e) => {
      e.preventDefault();
      dropzone.classList.remove("drag-over");
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        fileInput.files = e.dataTransfer.files;
        handleSyllabusFileSelected(e.dataTransfer.files[0]);
      }
    };
    fileInput.onchange = () => {
      if (fileInput.files && fileInput.files[0]) {
        handleSyllabusFileSelected(fileInput.files[0]);
      }
    };
  }
}

function ensureSyllabusModalsInDom() {
  if (!$("syllabusUploadModalBackdrop")) {
    const uploadModal = document.createElement("div");
    uploadModal.id = "syllabusUploadModalBackdrop";
    uploadModal.className = "modal-backdrop hidden";
    uploadModal.setAttribute("role", "dialog");
    uploadModal.setAttribute("aria-modal", "true");
    uploadModal.setAttribute("aria-labelledby", "syllabusUploadModalTitle");
    uploadModal.innerHTML = `
      <div class="modal syllabus-upload-modal">
        <div class="modal-header">
          <div>
            <h3 id="syllabusUploadModalTitle">Upload &amp; Manage Syllabus</h3>
            <p id="syllabusUploadModalSubtitle" class="modal-sub">First Year BCA • NEP BCA Curriculum</p>
          </div>
          <button type="button" class="modal-close" data-action="close-syllabus-modal" aria-label="Close dialog">&times;</button>
        </div>
        <div id="adminModalDynamicContent" style="padding: 16px 0 0 0;"></div>
      </div>
    `;
    document.body.appendChild(uploadModal);
  }

  if (!$("syllabusDeleteModalBackdrop")) {
    const deleteModal = document.createElement("div");
    deleteModal.id = "syllabusDeleteModalBackdrop";
    deleteModal.className = "modal-backdrop hidden";
    deleteModal.setAttribute("role", "dialog");
    deleteModal.setAttribute("aria-modal", "true");
    deleteModal.setAttribute("aria-labelledby", "syllabusDeleteModalTitle");
    deleteModal.innerHTML = `
      <div class="modal syllabus-delete-modal">
        <div class="modal-header">
          <h3 id="syllabusDeleteModalTitle">Delete Syllabus PDF</h3>
          <button type="button" class="modal-close" data-action="close-delete-syllabus-modal" aria-label="Close dialog">&times;</button>
        </div>
        <div class="modal-body" style="padding: 16px 0;">
          <p style="color: #334155; margin-bottom: 12px; font-size: 14px;">
            Are you sure you want to permanently delete the syllabus PDF for <strong id="deleteModalSemesterName">First Year BCA</strong>?
          </p>
          <div class="syllabus-file-meta-box" style="margin-bottom: 14px;">
            <div class="syllabus-file-row">
              <span class="syllabus-file-icon">${renderIcon("file-text", 21)}</span>
              <strong id="deleteModalFileName" class="syllabus-file-name" style="font-size: 13px;">file.pdf</strong>
            </div>
          </div>
          <p style="color: #dc2626; font-size: 13px; font-weight: 600; margin: 0;">
            ${renderIcon("alert-triangle", 18)} This will remove the PDF from server storage and make it unavailable to students and faculty. This action cannot be undone.
          </p>
        </div>
        <div id="syllabusDeleteAlert" class="message hidden" role="alert"></div>
        <div class="modal-actions" style="margin-top: 20px; display: flex; justify-content: flex-end; gap: 10px;">
          <button type="button" class="secondary-btn" data-action="close-delete-syllabus-modal">Cancel</button>
          <button type="button" id="confirmDeleteSyllabusBtn" class="danger-btn">
            <span>${renderIcon("trash-2", 18)}</span> Delete Syllabus
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(deleteModal);
  }
}

function handleSyllabusFileSelected(file) {
  const alertEl = $("syllabusUploadAlert");
  const selectedInfo = $("syllabusSelectedFileInfo");
  const nameEl = $("syllabusSelectedFileName");
  const sizeEl = $("syllabusSelectedFileSize");
  const dropzone = $("syllabusDropzone");

  if (alertEl) {
    alertEl.className = "message hidden";
    alertEl.textContent = "";
  }

  if (!file) return;

  const ext = file.name ? file.name.split(".").pop().toLowerCase() : "";
  if (ext !== "pdf" && file.type !== "application/pdf") {
    if (alertEl) {
      alertEl.className = "message error";
      alertEl.textContent = "Invalid file type. Only genuine PDF files (.pdf) are allowed.";
    }
    clearSyllabusSelectedFile();
    return;
  }

  const maxBytes = (window.__syllabusMaxFileSizeMb || 100) * 1024 * 1024;
  if (file.size > maxBytes) {
    if (alertEl) {
      alertEl.className = "message error";
      alertEl.textContent = `The selected PDF exceeds the maximum allowed size of ${window.__syllabusMaxFileSizeMb || 100} MB.`;
    }
    clearSyllabusSelectedFile();
    return;
  }

  if (nameEl) nameEl.textContent = file.name;
  if (sizeEl) sizeEl.textContent = formatSyllabusFileSize(file.size);
  if (selectedInfo) selectedInfo.classList.remove("hidden");
  if (dropzone) dropzone.classList.add("has-file");
}

function clearSyllabusSelectedFile() {
  const fileInput = $("syllabusFileInput");
  if (fileInput) fileInput.value = "";
  const selectedInfo = $("syllabusSelectedFileInfo");
  if (selectedInfo) selectedInfo.classList.add("hidden");
  const dropzone = $("syllabusDropzone");
  if (dropzone) dropzone.classList.remove("has-file");
}

function openSyllabusUploadModal(yearOrSemester = 1, isReplace = false) {
  const num = Number(yearOrSemester || 1);
  const yr = num <= 3 ? num : (num <= 4 ? 2 : 3);
  openAdminYearSyllabusModal(yr);
  if (isReplace) {
    setAdminModalReplaceMode(true);
  }
}

function closeSyllabusUploadModal() {
  const modal = $("syllabusUploadModalBackdrop");
  if (modal) modal.classList.add("hidden");
  clearSyllabusSelectedFile();
  isSyllabusReplaceMode = false;
}

function handleSyllabusUploadSubmit(e) {
  e.preventDefault();

  const yearLevel = currentAdminModalYearLevel;
  const fileInput = $("syllabusFileInput");
  const file = fileInput && fileInput.files ? fileInput.files[0] : null;
  const alertEl = $("syllabusUploadAlert");
  const submitBtn = $("syllabusUploadSubmitBtn");
  const progressWrap = $("syllabusUploadProgressWrap");
  const progressFill = $("syllabusProgressBarFill");
  const progressText = $("syllabusProgressText");

  if (!yearLevel || isNaN(yearLevel) || yearLevel < 1 || yearLevel > 3) {
    if (alertEl) {
      alertEl.className = "message error";
      alertEl.textContent = "Please select a valid academic year (1, 2, or 3).";
    }
    return;
  }

  if (!file) {
    if (alertEl) {
      alertEl.className = "message error";
      alertEl.textContent = "Please select a PDF file to upload.";
    }
    return;
  }

  const token = getStoredAuthToken();
  if (!token) {
    if (alertEl) {
      alertEl.className = "message error";
      alertEl.textContent = "Authentication required. Please log in as administrator.";
    }
    return;
  }

  const formData = new FormData();
  formData.append("yearLevel", String(yearLevel));
  const activeYear = (window.__selectedSyllabusAcademicYear || window.activeInstitutionalAcademicYear || (window.currentActiveAcademicYear ? window.currentActiveAcademicYear.yearCode : "") || "").trim();
  if (activeYear) {
    formData.append("academicYear", activeYear);
  }
  formData.append("file", file);

  const endpoint = isSyllabusReplaceMode
    ? `${API_BASE_URL}/api/syllabus/${yearLevel}`
    : `${API_BASE_URL}/api/syllabus`;
  const method = isSyllabusReplaceMode ? "PUT" : "POST";

  if (submitBtn) submitBtn.disabled = true;
  if (progressWrap) progressWrap.classList.remove("hidden");
  if (progressFill) progressFill.style.width = "0%";
  if (progressText) progressText.textContent = "Uploading... 0%";

  const xhr = new XMLHttpRequest();
  xhr.open(method, endpoint);
  xhr.setRequestHeader("Authorization", `Bearer ${token}`);

  xhr.upload.onprogress = (evt) => {
    if (evt.lengthComputable) {
      const pct = Math.round((evt.loaded / evt.total) * 100);
      if (progressFill) progressFill.style.width = `${pct}%`;
      if (progressText) progressText.textContent = `Uploading... ${pct}%`;
    }
  };

  xhr.onload = async () => {
    if (submitBtn) submitBtn.disabled = false;
    let json = {};
    try {
      json = JSON.parse(xhr.responseText || "{}");
    } catch (_) {}

    const refreshed = xhr.getResponseHeader("x-refreshed-token");
    if (refreshed && typeof setStoredAuthToken === "function") {
      setStoredAuthToken(refreshed);
    }

    if (xhr.status >= 200 && xhr.status < 300 && json.success) {
      const yrConfig = SYLLABUS_ACADEMIC_YEARS.find(y => y.yearLevel === yearLevel);
      const yrTitle = yrConfig ? yrConfig.yearTitle : `Year ${yearLevel}`;
      showToast(isSyllabusReplaceMode ? `${yrTitle} syllabus replaced successfully.` : `${yrTitle} syllabus uploaded successfully.`, "success");
      isSyllabusReplaceMode = false;
      await loadSyllabusData();
      renderAdminModalContent();
    } else {
      const msg = json.message || (xhr.status === 413
        ? `The selected PDF exceeds the maximum allowed size of ${window.__syllabusMaxFileSizeMb || 100} MB.`
        : (xhr.status === 415 ? "Invalid file type. Only genuine PDF files are accepted." : "Failed to upload syllabus."));
      if (alertEl) {
        alertEl.className = "message error";
        alertEl.textContent = msg;
      }
      showToast(msg, "error");
    }
  };

  xhr.onerror = () => {
    if (submitBtn) submitBtn.disabled = false;
    const msg = "Network error during syllabus upload. Please verify your connection.";
    if (alertEl) {
      alertEl.className = "message error";
      alertEl.textContent = msg;
    }
    showToast(msg, "error");
  };

  xhr.send(formData);
}

let activeDeleteYearLevel = null;

function confirmDeleteSyllabus(yearLevel, originalFilename) {
  ensureSyllabusModalsInDom();

  activeDeleteYearLevel = Number(yearLevel);
  const yrConfig = SYLLABUS_ACADEMIC_YEARS.find(y => y.yearLevel === activeDeleteYearLevel);
  const modal = $("syllabusDeleteModalBackdrop");
  const semNameEl = $("deleteModalSemesterName");
  const fileNameEl = $("deleteModalFileName");
  const alertEl = $("syllabusDeleteAlert");
  const confirmBtn = $("confirmDeleteSyllabusBtn");

  if (alertEl) alertEl.className = "message hidden";
  if (semNameEl) semNameEl.textContent = yrConfig ? `${yrConfig.yearTitle} (${yrConfig.semesterLabel})` : `Year ${yearLevel}`;
  if (fileNameEl) fileNameEl.textContent = originalFilename || `Year_${yearLevel}_Syllabus.pdf`;

  if (confirmBtn) {
    confirmBtn.disabled = false;
    confirmBtn.onclick = () => handleDeleteSyllabusSubmit(activeDeleteYearLevel);
  }

  if (modal) modal.classList.remove("hidden");
}

function closeDeleteSyllabusModal() {
  const modal = $("syllabusDeleteModalBackdrop");
  if (modal) modal.classList.add("hidden");
  activeDeleteYearLevel = null;
}

function resolveSyllabusRequestAcademicYear(yearLevel) {
  const matched = Array.isArray(window.__cachedSyllabi)
    ? window.__cachedSyllabi.find(s => Number(s.yearLevel || s.semester) === Number(yearLevel))
    : null;
  return String(
    (matched && matched.academicYear) ||
    window.__selectedSyllabusAcademicYear ||
    (typeof getActiveOperationalAcademicYear === "function" ? getActiveOperationalAcademicYear() : "") ||
    window.activeInstitutionalAcademicYear ||
    ""
  ).trim();
}

async function handleDeleteSyllabusSubmit(yearLevel) {
  const confirmBtn = $("confirmDeleteSyllabusBtn");
  const alertEl = $("syllabusDeleteAlert");

  if (confirmBtn) confirmBtn.disabled = true;

  try {
    const targetYear = resolveSyllabusRequestAcademicYear(yearLevel);
    const deleteUrl = targetYear
      ? `${API_BASE_URL}/api/syllabus/${yearLevel}?academicYear=${encodeURIComponent(targetYear)}`
      : `${API_BASE_URL}/api/syllabus/${yearLevel}`;
    const res = await authenticatedFetch(deleteUrl, {
      method: "DELETE"
    });

    const json = await res.json().catch(() => ({}));
    if (res.ok && json.success) {
      const yrConfig = SYLLABUS_ACADEMIC_YEARS.find(y => y.yearLevel === yearLevel);
      showToast(`${yrConfig ? yrConfig.yearTitle : `Year ${yearLevel}`} syllabus deleted successfully.`, "success");
      closeDeleteSyllabusModal();
      await loadSyllabusData();
      const uploadModal = $("syllabusUploadModalBackdrop");
      if (uploadModal && !uploadModal.classList.contains("hidden")) {
        renderAdminModalContent();
      }
    } else {
      const msg = json.message || "Failed to delete syllabus.";
      if (alertEl) {
        alertEl.className = "message error";
        alertEl.textContent = msg;
      }
      showToast(msg, "error");
      if (confirmBtn) confirmBtn.disabled = false;
    }
  } catch (err) {
    const msg = err.message || "Network error deleting syllabus.";
    if (alertEl) {
      alertEl.className = "message error";
      alertEl.textContent = msg;
    }
    showToast(msg, "error");
    if (confirmBtn) confirmBtn.disabled = false;
  }
}

async function previewSyllabusPdf(yearLevel) {
  const token = getStoredAuthToken();
  if (!token) {
    showToast("Please log in to view the syllabus.", "warning");
    return;
  }
  showToast("Loading syllabus preview...", "info");
  try {
    const targetYear = resolveSyllabusRequestAcademicYear(yearLevel);
    const url = targetYear
      ? `${API_BASE_URL}/api/syllabus/${yearLevel}/download?inline=1&academicYear=${encodeURIComponent(targetYear)}`
      : `${API_BASE_URL}/api/syllabus/${yearLevel}/download?inline=1`;
    const res = await authenticatedFetch(url);
    if (!res.ok) {
      if (res.status === 401) {
        showToast("Your session has expired. Please log in again.", "error");
        return;
      }
      let errorMsg = "Failed to load syllabus preview.";
      try {
        const errJson = await res.json();
        if (errJson && errJson.message) errorMsg = errJson.message;
      } catch (_) {}
      showToast(errorMsg, "error");
      return;
    }
    const blob = await res.blob();
    const pdfBlob = blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
    const objectUrl = URL.createObjectURL(pdfBlob);
    const win = window.open(objectUrl, "_blank");
    if (!win) {
      showToast("Pop-up blocked. Please allow pop-ups to preview the syllabus.", "warning");
    }
    setTimeout(() => {
      try { URL.revokeObjectURL(objectUrl); } catch (_) {}
    }, 60000);
  } catch (err) {
    showToast(err.message || "Failed to preview syllabus.", "error");
  }
}

async function downloadSyllabusPdf(yearLevel, filename) {
  const token = getStoredAuthToken();
  if (!token) {
    showToast("Please log in to download the syllabus.", "warning");
    return;
  }
  showToast("Downloading syllabus PDF...", "info");
  try {
    const targetYear = resolveSyllabusRequestAcademicYear(yearLevel);
    const url = targetYear
      ? `${API_BASE_URL}/api/syllabus/${yearLevel}/download?academicYear=${encodeURIComponent(targetYear)}`
      : `${API_BASE_URL}/api/syllabus/${yearLevel}/download`;
    const res = await authenticatedFetch(url);
    if (!res.ok) {
      if (res.status === 401) {
        showToast("Your session has expired. Please log in again.", "error");
        return;
      }
      let errorMsg = "Failed to download syllabus.";
      try {
        const errJson = await res.json();
        if (errJson && errJson.message) errorMsg = errJson.message;
      } catch (_) {}
      showToast(errorMsg, "error");
      return;
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename || `BCA_Year_${yearLevel}_Syllabus.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => {
      try { URL.revokeObjectURL(objectUrl); } catch (_) {}
    }, 1000);
  } catch (err) {
    showToast(err.message || "Failed to download syllabus.", "error");
  }
}

window.openAdminYearSyllabusModal = openAdminYearSyllabusModal;
window.setAdminModalReplaceMode = setAdminModalReplaceMode;
window.openSyllabusUploadModal = openSyllabusUploadModal;
window.closeSyllabusUploadModal = closeSyllabusUploadModal;
window.handleSyllabusUploadSubmit = handleSyllabusUploadSubmit;
window.clearSyllabusSelectedFile = clearSyllabusSelectedFile;
window.confirmDeleteSyllabus = confirmDeleteSyllabus;
window.closeDeleteSyllabusModal = closeDeleteSyllabusModal;
window.previewSyllabusPdf = previewSyllabusPdf;
window.downloadSyllabusPdf = downloadSyllabusPdf;



// -------------------------------------------------------------
// Global Delegated Event Listeners for Strict CSP Compliance
// -------------------------------------------------------------
document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.key !== "Enter" && e.key !== " " && e.key !== "Spacebar") return;
  const target = e.target;
  if (!target || target.tagName === "BUTTON" || target.tagName === "A" || target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA") {
    return;
  }
  const btnEl = target.closest('[role="button"][data-navigate], [role="button"][data-action]');
  if (!btnEl) return;
  e.preventDefault();
  btnEl.click();
});

document.addEventListener("click", (e) => {
  const navEl = e.target.closest("[data-navigate]");
  if (navEl) {
    e.preventDefault();
    const page = navEl.getAttribute("data-navigate");
    if (typeof navigate === "function") navigate(page);
    return;
  }

  const actEl = e.target.closest("[data-action]");
  if (!actEl) return;
  const action = actEl.getAttribute("data-action");

  switch (action) {
    case "scroll-faculty-classes":
      e.preventDefault();
      document.querySelector(".faculty-classes-panel")?.scrollIntoView({ behavior: "smooth" });
      break;

    case "scroll-faculty-today":
      e.preventDefault();
      document.querySelector(".faculty-today-schedule-panel")?.scrollIntoView({ behavior: "smooth" });
      break;

    case "switch-and-attend": {
      e.preventDefault();
      const sid = actEl.getAttribute("data-subject-id");
      const div = actEl.getAttribute("data-division");
      if (sid && typeof switchFacultyActiveSubject === "function") {
        switchFacultyActiveSubject(sid);
      }
      if (div) {
        attendanceFilterDivision = div;
        isAttendanceDetailsEntered = false;
      }
      attendanceFilterDate = getTodayISODate();
      if (typeof navigate === "function") navigate("attendance");
      break;
    }

    case "add-faculty-subject-direct": {
      e.preventDefault();
      const fnName = actEl.getAttribute("data-fn");
      const subId = decodeURIComponent(actEl.getAttribute("data-subject-id") || "");
      if (fnName && typeof window[fnName] === "function") {
        window[fnName](subId);
      }
      break;
    }

    case "remove-signup-faculty-subject": {
      e.preventDefault();
      const id = actEl.getAttribute("data-subject-id");
      if (typeof removeSignupFacultySubject === "function") removeSignupFacultySubject(id);
      break;
    }

    case "remove-page-faculty-subject": {
      e.preventDefault();
      const id = actEl.getAttribute("data-subject-id");
      if (typeof removePageFacultySubject === "function") removePageFacultySubject(id);
      break;
    }

    case "retry-load-faculty-subjects": {
      e.preventDefault();
      if (typeof window.loadPublicAcademicSubjects === "function") {
        window.loadPublicAcademicSubjects({ force: true });
      }
      break;
    }

    case "remove-admin-edit-subject": {
      e.preventDefault();
      const id = actEl.getAttribute("data-subject-id");
      if (typeof removeAdminEditFacultySubject === "function") removeAdminEditFacultySubject(id);
      break;
    }

    case "open-edit-profile":
      e.preventDefault();
      if (typeof openEditProfileModal === "function") openEditProfileModal();
      break;

    case "open-faculty-edit-profile":
      e.preventDefault();
      if (typeof openFacultyEditProfileModal === "function") openFacultyEditProfileModal();
      break;

    case "open-signup": {
      e.preventDefault();
      const role = actEl.getAttribute("data-role") || "student";
      if (typeof openSignup === "function") openSignup(role);
      break;
    }

    case "refresh-admin-users": {
      e.preventDefault();
      const role = actEl.getAttribute("data-role") || "student";
      if (typeof refreshAdminUserList === "function") refreshAdminUserList(role);
      break;
    }

    case "open-admin-faculty-edit": {
      e.preventDefault();
      const username = decodeURIComponent(actEl.getAttribute("data-username") || "");
      if (typeof openAdminFacultyEditModal === "function") openAdminFacultyEditModal(username);
      break;
    }

    case "switch-faculty-active-subject": {
      e.preventDefault();
      const id = actEl.getAttribute("data-subject-id");
      if (typeof switchFacultyActiveSubject === "function") switchFacultyActiveSubject(id);
      break;
    }

    case "switch-timetable-semester": {
      e.preventDefault();
      const sem = actEl.getAttribute("data-semester");
      const subId = actEl.getAttribute("data-subject-id") || "";
      if (sem) {
        activeTimetableSemester = sem;
        activeTimetableDivision = resolveClientTimetableDefaultDivision(sem, subId);
        loadedTimetableCacheKey = "";
        timetableLoadError = "";
        isTimetableEditMode = false;
        selectedTimetableCells = [];
      }
      if (typeof navigate === "function") navigate("timetable");
      break;
    }

    case "switch-subject-semester-filter": {
      e.preventDefault();
      const sem = actEl.getAttribute("data-semester");
      window.activeSubjectSemesterFilter = sem;
      if (typeof navigate === "function") navigate("subjects");
      break;
    }

    case "open-add-subject": {
      e.preventDefault();
      const sem = actEl.getAttribute("data-semester");
      if (typeof openAddSubjectModal === "function") openAddSubjectModal(sem);
      break;
    }

    case "open-edit-subject": {
      e.preventDefault();
      const subId = actEl.getAttribute("data-subject-id");
      if (typeof openEditSubjectModal === "function") openEditSubjectModal(subId);
      break;
    }

    case "delete-subject": {
      e.preventDefault();
      const subId = actEl.getAttribute("data-subject-id");
      if (typeof deleteSubject === "function") deleteSubject(subId);
      break;
    }

    case "open-add-division": {
      e.preventDefault();
      const yr = actEl.getAttribute("data-year") || "All Years";
      if (typeof openAddDivisionModal === "function") openAddDivisionModal(yr);
      break;
    }

    case "rename-division": {
      e.preventDefault();
      const divName = actEl.getAttribute("data-div-name");
      const yr = actEl.getAttribute("data-year");
      if (typeof renameDivision === "function") renameDivision(divName, yr);
      break;
    }

    case "delete-division": {
      e.preventDefault();
      const divName = actEl.getAttribute("data-div-name");
      const yr = actEl.getAttribute("data-year");
      if (typeof deleteDivision === "function") deleteDivision(divName, yr);
      break;
    }

    case "open-ai-analysis": {
      e.preventDefault();
      const username = decodeURIComponent(actEl.getAttribute("data-username") || "");
      const analysisType = actEl.getAttribute("data-analysis-type") || "attendance";
      if (typeof openAiAnalysisModal === "function") openAiAnalysisModal(username, analysisType);
      break;
    }

    case "retry-academic-hydration": {
      e.preventDefault();
      withActionLock(actEl, async () => {
        await hydrateAcademicDataFromServer({ force: true });
        if (typeof render === "function") {
          render({ skipBackgroundHydrate: true, preserveMotion: true });
        }
      }, { loadingText: "Retrying..." });
      break;
    }

    case "retry-syllabus":
      e.preventDefault();
      if (typeof loadSyllabusData === "function") loadSyllabusData();
      break;

    case "open-admin-year-syllabus": {
      e.preventDefault();
      const yr = Number(actEl.getAttribute("data-year-level") || 1);
      if (typeof openAdminYearSyllabusModal === "function") openAdminYearSyllabusModal(yr);
      break;
    }

    case "download-syllabus-pdf": {
      e.preventDefault();
      const yr = Number(actEl.getAttribute("data-year-level") || 1);
      const fn = actEl.getAttribute("data-filename") || "";
      if (typeof downloadSyllabusPdf === "function") downloadSyllabusPdf(yr, fn);
      break;
    }

    case "preview-syllabus-pdf": {
      e.preventDefault();
      const yr = Number(actEl.getAttribute("data-year-level") || window.currentAdminModalYearLevel || 1);
      if (typeof previewSyllabusPdf === "function") previewSyllabusPdf(yr);
      break;
    }

    case "download-current-syllabus-pdf": {
      e.preventDefault();
      const yr = Number(window.currentAdminModalYearLevel || 1);
      const fn = actEl.getAttribute("data-filename") || "";
      if (typeof downloadSyllabusPdf === "function") downloadSyllabusPdf(yr, fn);
      break;
    }

    case "set-admin-modal-replace-mode": {
      e.preventDefault();
      const mode = actEl.getAttribute("data-replace") === "true";
      if (typeof setAdminModalReplaceMode === "function") setAdminModalReplaceMode(mode);
      break;
    }

    case "confirm-delete-syllabus": {
      e.preventDefault();
      const yr = Number(window.currentAdminModalYearLevel || 1);
      const fn = actEl.getAttribute("data-filename") || "";
      if (typeof confirmDeleteSyllabus === "function") confirmDeleteSyllabus(yr, fn);
      break;
    }

    case "close-syllabus-modal":
      e.preventDefault();
      if (typeof closeSyllabusUploadModal === "function") closeSyllabusUploadModal();
      break;

    case "clear-syllabus-file":
      e.preventDefault();
      if (typeof clearSyllabusSelectedFile === "function") clearSyllabusSelectedFile();
      break;

    case "close-delete-syllabus-modal":
      e.preventDefault();
      if (typeof closeDeleteSyllabusModal === "function") closeDeleteSyllabusModal();
      break;

    default:
      break;
  }
});

document.addEventListener("change", (e) => {
  const selEl = e.target.closest("[data-onchange]");
  if (!selEl) return;
  const handler = selEl.getAttribute("data-onchange");
  const val = selEl.value;

  switch (handler) {
    case "update-signup-faculty-division": {
      const id = selEl.getAttribute("data-subject-id");
      if (typeof updateSignupFacultySubjectDivision === "function") updateSignupFacultySubjectDivision(id, val);
      break;
    }
    case "update-page-faculty-division": {
      const id = selEl.getAttribute("data-subject-id");
      if (typeof updatePageFacultySubjectDivision === "function") updatePageFacultySubjectDivision(id, val);
      break;
    }
    case "update-admin-edit-division": {
      const id = selEl.getAttribute("data-subject-id");
      if (typeof updateAdminEditFacultySubjectDivision === "function") updateAdminEditFacultySubjectDivision(id, val);
      break;
    }
    case "switch-faculty-active-subject": {
      if (typeof switchFacultyActiveSubject === "function") switchFacultyActiveSubject(val);
      break;
    }
    default:
      break;
  }
});

document.addEventListener("submit", (e) => {
  if (e.target && e.target.id === "syllabusUploadForm") {
    e.preventDefault();
    if (typeof handleSyllabusUploadSubmit === "function") handleSyllabusUploadSubmit(e);
  }
});


// =========================================================
// INLINE VALIDATION LISTENERS (AUTH)
// =========================================================
(function initAuthInlineValidation() {
  const uInput = $("username");
  const pInput = $("password");
  const uErr = $("loginUsernameError");
  const pErr = $("loginPasswordError");

  if (uInput) {
    uInput.addEventListener("blur", () => {
      if (!uInput.value.trim()) {
        if (uErr) { uErr.textContent = "Username is required."; uErr.classList.add("visible"); }
        uInput.classList.add("input-error");
      }
    });
    uInput.addEventListener("input", () => {
      if (uInput.value.trim()) {
        if (uErr) { uErr.textContent = ""; uErr.classList.remove("visible"); }
        uInput.classList.remove("input-error");
      }
    });
  }

  if (pInput) {
    pInput.addEventListener("blur", () => {
      if (!pInput.value) {
        if (pErr) { pErr.textContent = "Password is required."; pErr.classList.add("visible"); }
        pInput.classList.add("input-error");
      }
    });
    pInput.addEventListener("input", () => {
      if (pInput.value) {
        if (pErr) { pErr.textContent = ""; pErr.classList.remove("visible"); }
        pInput.classList.remove("input-error");
      }
    });
  }

  const sName = $("pageSignupName");
  const sUser = $("pageSignupUsername");
  const sPass = $("pageSignupPassword");
  const sEmail = $("pageSignupEmail");

  const sNameErr = $("pageSignupNameError");
  const sUserErr = $("pageSignupUsernameError");
  const sPassErr = $("pageSignupPasswordError");
  const sEmailErr = $("pageSignupEmailError");

  if (sName) {
    sName.addEventListener("blur", () => {
      if (!sName.value.trim()) {
        if (sNameErr) { sNameErr.textContent = "Full name is required."; sNameErr.classList.add("visible"); }
        sName.classList.add("input-error");
      }
    });
    sName.addEventListener("input", () => {
      if (sName.value.trim()) {
        if (sNameErr) { sNameErr.textContent = ""; sNameErr.classList.remove("visible"); }
        sName.classList.remove("input-error");
      }
    });
  }

  if (sUser) {
    sUser.addEventListener("blur", () => {
      const v = sUser.value.trim();
      if (!v) {
        if (sUserErr) { sUserErr.textContent = "Username is required."; sUserErr.classList.add("visible"); }
        sUser.classList.add("input-error");
      } else if (!/^[A-Za-z0-9_.-]{4,30}$/.test(v)) {
        if (sUserErr) { sUserErr.textContent = "Username must be 4–30 letters, numbers, dot, dash or underscore."; sUserErr.classList.add("visible"); }
        sUser.classList.add("input-error");
      }
    });
    sUser.addEventListener("input", () => {
      const v = sUser.value.trim();
      if (/^[A-Za-z0-9_.-]{4,30}$/.test(v)) {
        if (sUserErr) { sUserErr.textContent = ""; sUserErr.classList.remove("visible"); }
        sUser.classList.remove("input-error");
      }
    });
  }

  if (sPass) {
    sPass.addEventListener("blur", () => {
      const v = sPass.value;
      const err = typeof validatePasswordStrength === "function"
        ? validatePasswordStrength(v)
        : ((!v || v.length < 6) ? "Password must contain at least 6 characters." : (v.length > 128 ? "Password cannot exceed 128 characters." : null));
      if (err) {
        if (sPassErr) { sPassErr.textContent = err; sPassErr.classList.add("visible"); }
        sPass.classList.add("input-error");
      }
    });
    sPass.addEventListener("input", () => {
      const v = sPass.value;
      const err = typeof validatePasswordStrength === "function"
        ? validatePasswordStrength(v)
        : ((!v || v.length < 6) ? "Password must contain at least 6 characters." : (v.length > 128 ? "Password cannot exceed 128 characters." : null));
      if (!err) {
        if (sPassErr) { sPassErr.textContent = ""; sPassErr.classList.remove("visible"); }
        sPass.classList.remove("input-error");
      }
    });
  }

  if (sEmail) {
    sEmail.addEventListener("blur", () => {
      const v = sEmail.value.trim();
      const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!v) {
        if (sEmailErr) { sEmailErr.textContent = "Email address is required."; sEmailErr.classList.add("visible"); }
        sEmail.classList.add("input-error");
      } else if (!re.test(v)) {
        if (sEmailErr) { sEmailErr.textContent = "Please enter a valid email address."; sEmailErr.classList.add("visible"); }
        sEmail.classList.add("input-error");
      }
    });
    sEmail.addEventListener("input", () => {
      const v = sEmail.value.trim();
      const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (re.test(v)) {
        if (sEmailErr) { sEmailErr.textContent = ""; sEmailErr.classList.remove("visible"); }
        sEmail.classList.remove("input-error");
      }
    });
  }
})();

/* ============================================================================
   ROUND 4D: ACADEMIC PROGRESSION, LIFECYCLE & STUDENT ADVANCEMENT PORTAL
   ============================================================================ */

const r4dAdminState = {
  ownerUsername: "",
  activeTab: "pending",
  groups: [],
  groupsError: "",
  selectedSourceSemester: "",
  selectedTargetAcademicYear: "",
  preview: null,
  previewLoading: false,
  previewError: "",
  previewFilter: "all",
  previewSearch: "",
  manuallyExcludedIds: [],
  batches: [],
  batchesLoading: false,
  batchesError: "",
  expandedBatchId: "",
  expandedBatchDetail: null,
  graduatedUsers: [],
  graduatedLoading: false,
  graduatedError: "",
  gradSearch: "",
  gradDivFilter: "all",
  pendingModalContext: null,
  lastModalTrigger: null
};

const r4dStudentState = {
  ownerUsername: "",
  loading: false,
  error: "",
  placement: null,
  eligibility: null,
  requests: [],
  ledger: [],
  submitting: false
};

function r4dResetSessionStates() {
  r4dAdminState.ownerUsername = "";
  r4dAdminState.activeTab = "pending";
  r4dAdminState.groups = [];
  r4dAdminState.groupsError = "";
  r4dAdminState.selectedSourceSemester = "";
  r4dAdminState.selectedTargetAcademicYear = "";
  r4dAdminState.preview = null;
  r4dAdminState.previewError = "";
  r4dAdminState.previewFilter = "all";
  r4dAdminState.previewSearch = "";
  r4dAdminState.manuallyExcludedIds = [];
  r4dAdminState.batches = [];
  r4dAdminState.expandedBatchId = "";
  r4dAdminState.expandedBatchDetail = null;
  r4dAdminState.graduatedUsers = [];
  r4dStudentState.ownerUsername = "";
  r4dStudentState.placement = null;
  r4dStudentState.eligibility = null;
  r4dStudentState.requests = [];
  r4dStudentState.ledger = [];
}

function r4dEscapeDate(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return escapeHtml(String(iso));
    return escapeHtml(d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }));
  } catch (_) {
    return escapeHtml(String(iso));
  }
}

function r4dGenerateOperationId(sourceSemester) {
  const semTag = String(sourceSemester || "sem").replace(/[^a-z0-9]+/gi, "").toLowerCase().slice(0, 12);
  const rand = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID().slice(0, 12)
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return `r4d-${semTag}-${rand}`;
}

function r4dFormatPlacementStateBadge(state) {
  const s = String(state || "legacy_verification_required").trim().toLowerCase();
  if (s === "aligned") {
    return `<span class="chip-sm" style="background:#dcfce7; color:#15803d;">Aligned</span>`;
  }
  if (s === "student_modified_pending_review") {
    return `<span class="chip-sm" style="background:#fef3c7; color:#92400e;">Self-Edit Conflict</span>`;
  }
  return `<span class="chip-sm" style="background:#f1f5f9; color:#475569;">Unverified Legacy</span>`;
}

function r4dFormatRequestStatusChip(status) {
  const s = String(status || "").trim().toLowerCase();
  if (s === "approved") return `<span class="status good">Approved</span>`;
  if (s === "pending") return `<span class="status warn">Pending</span>`;
  if (s === "cancelled") return `<span class="status">Cancelled</span>`;
  if (s === "rejected" || s === "superseded") return `<span class="status bad">${escapeHtml(s.charAt(0).toUpperCase() + s.slice(1))}</span>`;
  return `<span class="status">${escapeHtml(s || "Unknown")}</span>`;
}

async function r4dFetchJson(url, options = {}) {
  const opts = { ...options };
  const headers = { ...(opts.headers || {}) };
  if (typeof opts.body === "string" && !headers["Content-Type"] && !headers["content-type"]) {
    headers["Content-Type"] = "application/json";
  }
  opts.headers = headers;
  const response = await authenticatedFetch(url, opts);
  let data = null;
  try {
    data = await response.json();
  } catch (_) {
    data = null;
  }
  return { response, data };
}

function r4dToggleModal(modalId, isOpen) {
  const modal = $(modalId);
  if (!modal) return;
  if (isOpen) {
    modal.classList.remove("hidden");
    modal.classList.add("open");
    modal.style.display = "flex";
    const closeBtn = modal.querySelector(".ai-modal-close");
    if (closeBtn) {
      setTimeout(() => { try { closeBtn.focus(); } catch (_) {} }, 30);
    }
  } else {
    modal.classList.remove("open");
    modal.classList.add("hidden");
    modal.style.display = "none";
    if (r4dAdminState.lastModalTrigger && document.contains(r4dAdminState.lastModalTrigger)) {
      try { r4dAdminState.lastModalTrigger.focus(); } catch (_) {}
      r4dAdminState.lastModalTrigger = null;
    }
  }
}

function closeProgressionApproveModal() {
  r4dAdminState.pendingModalContext = null;
  const verifyBtn = $("progApproveVerifyBtn");
  const submitBtn = $("progApproveSubmitBtn");
  const cancelBtn = $("cancelProgApproveBtn");
  const feedback = $("progApproveFeedback");
  const check = $("progApproveConfirmCheck");
  if (verifyBtn) verifyBtn.classList.add("hidden");
  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.textContent = "Confirm Bulk Approval";
  }
  if (cancelBtn) cancelBtn.disabled = false;
  if (feedback) {
    feedback.style.display = "none";
    feedback.textContent = "";
    feedback.className = "message";
  }
  if (check) check.checked = false;
  r4dToggleModal("progressionApproveModal", false);
}

function closeGraduationCorrectionModal() {
  const feedback = $("gradCorrFeedback");
  const reason = $("gradCorrReasonInput");
  const check = $("gradCorrConfirmCheck");
  const submitBtn = $("gradCorrSubmitBtn");
  const cancelBtn = $("cancelGradCorrBtn");
  if (feedback) {
    feedback.style.display = "none";
    feedback.textContent = "";
    feedback.className = "message";
  }
  if (reason) reason.value = "";
  if (check) check.checked = false;
  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.textContent = "Restore to Active Enrollment";
  }
  if (cancelBtn) cancelBtn.disabled = false;
  r4dToggleModal("graduationCorrectionModal", false);
}

function closeStudentLifecycleModal() {
  r4dToggleModal("studentLifecycleModal", false);
}

/* ---------------- ADMIN LIFECYCLE & PROGRESSION WORKSPACE ---------------- */

function renderAdminProgressionPageHtml() {
  if (!currentUser || currentUser.role !== "admin") {
    return `<section class="panel"><div class="empty-state">Administrator access required.</div></section>`;
  }
  return `<section class="panel" id="adminProgressionRoot">
    <div class="panel-head" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
      <div>
        <h3>${currentUser.isHeadAdmin ? "Academic Progression &amp; Graduation Management" : "Institutional Lifecycle &amp; Graduation Registry"}</h3>
        <span class="badge">${currentUser.isHeadAdmin ? "Head Admin Workspace" : "Read-Only Admin View"}</span>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button type="button" class="secondary-btn" id="r4dRefreshProgressionBtn" style="margin:0; min-height:40px; padding:6px 14px; font-size:12.5px; font-weight:700;">
          ${renderIcon("rotate-cw", 16)} Refresh Data
        </button>
      </div>
    </div>
    <div id="r4dAdminProgressionMount">
      <div class="cs-r4d-loading">Loading progression and lifecycle data...</div>
    </div>
  </section>`;
}

function buildAdminRoleBannerHtml(isHeadAdmin) {
  if (isHeadAdmin) {
    return `<div class="cs-r4d-role-banner">
      <div>
        <strong style="display:block; font-size:14px;">Head Admin Designation Active</strong>
        <div style="font-size:12.5px; margin-top:2px;">You are authorized to preview pending semester batches, approve semester advancement / Sem 6 auto-graduation, reconcile conflicting student placements, and execute graduation corrections.</div>
      </div>
      <span class="chip-sm" style="background:#dbeafe; color:#1d4ed8;">Designated Head Admin</span>
    </div>`;
  }
  return `<div class="cs-r4d-role-banner is-readonly">
    <div>
      <strong style="display:block; font-size:14px;">Read-Only Lifecycle Access</strong>
      <div style="font-size:12.5px; margin-top:2px;">Only the designated Head Admin can approve bulk semester advancement, reconcile placement conflicts, or correct graduation status. Graduation records and student lifecycle histories remain readable for operational review.</div>
    </div>
    <span class="chip-sm" style="background:#fef3c7; color:#92400e;">Read-Only Role</span>
  </div>`;
}

function r4dGetPreviewSelectionSummary(preview) {
  const eligible = preview && Array.isArray(preview.eligibleStudents) ? preview.eligibleStudents : [];
  const excludedAuto = preview && Array.isArray(preview.excludedStudents) ? preview.excludedStudents : [];
  const eligibleIdSet = new Set(eligible.map(e => e.studentId).filter(Boolean));
  const manualSet = new Set((r4dAdminState.manuallyExcludedIds || []).filter(id => eligibleIdSet.has(id)));
  const selectedStudents = eligible.filter(e => !manualSet.has(e.studentId));
  const manualExcludedStudents = eligible.filter(e => manualSet.has(e.studentId));
  return {
    totalEligible: eligible.length,
    selectedCount: selectedStudents.length,
    manualExcludedCount: manualExcludedStudents.length,
    autoExcludedCount: excludedAuto.length,
    manualSet,
    selectedStudents,
    manualExcludedStudents,
    expectedEligibleStudentIds: eligible.map(e => e.studentId).filter(Boolean),
    excludedStudentIds: manualExcludedStudents.map(e => e.studentId).filter(Boolean)
  };
}

function renderAdminPreviewPanelHtml() {
  const { preview, previewLoading, previewError, selectedSourceSemester, previewFilter, previewSearch } = r4dAdminState;
  if (!selectedSourceSemester && !previewLoading && !previewError) {
    return `<div class="cs-r4d-callout">Select any semester summary card above to generate a <b>read-only batch preview</b> before taking any action.</div>`;
  }
  if (previewLoading) {
    return `<div class="cs-r4d-loading">Generating read-only semester batch preview...</div>`;
  }
  if (previewError) {
    return `<div class="cs-r4d-callout error"><strong>Preview Blocked:</strong> ${escapeHtml(previewError)}</div>`;
  }
  if (!preview) return "";

  const stuLookup = new Map((Array.isArray(USERS.student) ? USERS.student : []).map(u => [String(u.username || "").toLowerCase(), u]));
  const srcSem = preview.currentSemester || selectedSourceSemester;
  const searchLower = String(previewSearch || "").trim().toLowerCase();
  const selSummary = r4dGetPreviewSelectionSummary(preview);
  const destLabel = preview.isGraduationBatch
    ? "Graduated (Alumni Archive)"
    : `${preview.targetCourseYear || ""} - ${preview.targetSemester || ""} (${preview.targetAcademicYear || ""})`;

  const eligibleRows = (preview.eligibleStudents || []).map(item => {
    const uname = item.studentUsername || item.username || "";
    const stu = stuLookup.get(uname.toLowerCase());
    const isManuallyExcluded = selSummary.manualSet.has(item.studentId);
    return {
      ...item,
      username: uname,
      name: item.name || stu?.name || uname,
      division: item.division || stu?.officialPlacement?.division || stu?.division || "—",
      academicYear: item.currentAcademicYear || stu?.officialPlacement?.academicYear || stu?.academicYear || "—",
      courseYear: item.currentCourseYear || stu?.officialPlacement?.courseYear || stu?.courseYear || "",
      proposedNext: item.willGraduate ? "Graduated (Archive)" : `${item.targetCourseYear || ""} - ${item.targetSemester || preview.targetSemester || ""}`,
      isManuallyExcluded,
      _kind: isManuallyExcluded ? "manual_excluded" : "selected"
    };
  });
  const selectedRows = eligibleRows.filter(r => !r.isManuallyExcluded);
  const manualExcludedRows = eligibleRows.filter(r => r.isManuallyExcluded);
  const autoExcludedRows = (preview.excludedStudents || []).map(item => {
    const uname = item.studentUsername || item.username || "";
    const stu = stuLookup.get(uname.toLowerCase());
    return {
      ...item,
      username: uname,
      name: item.name || stu?.name || uname,
      division: item.division || stu?.officialPlacement?.division || stu?.division || "—",
      admissionYear: item.admissionYear || stu?.admissionYear || "",
      academicYear: item.currentAcademicYear || stu?.officialPlacement?.academicYear || stu?.academicYear || "—",
      courseYear: item.currentCourseYear || stu?.officialPlacement?.courseYear || stu?.courseYear || "",
      proposedNext: "Blocked / Auto-Ineligible",
      _kind: "auto_excluded"
    };
  });

  let combined = [];
  if (previewFilter === "all") combined = [...eligibleRows, ...autoExcludedRows];
  else if (previewFilter === "selected" || previewFilter === "eligible") combined = selectedRows;
  else if (previewFilter === "manual_excluded") combined = manualExcludedRows;
  else combined = autoExcludedRows;

  if (searchLower) {
    combined = combined.filter(row =>
      String(row.name || "").toLowerCase().includes(searchLower) ||
      String(row.username || "").toLowerCase().includes(searchLower) ||
      String(row.studentId || "").toLowerCase().includes(searchLower) ||
      String(row.division || "").toLowerCase().includes(searchLower) ||
      String(row.reason || "").toLowerCase().includes(searchLower)
    );
  }

  const primaryBtnLabel = preview.isGraduationBatch ? "Approve Sem 6 Auto-Graduation" : "Approve Advancement";
  const canApprove = Boolean(preview.transitionReady && selSummary.selectedCount > 0);
  const blockNote = !preview.transitionReady && preview.transitionError && preview.transitionError.message
    ? `<div class="cs-r4d-callout error"><strong>Batch Execution Blocked:</strong> ${escapeHtml(preview.transitionError.message)}</div>`
    : (preview.transitionReady && selSummary.totalEligible > 0 && selSummary.selectedCount === 0
        ? `<div class="cs-r4d-callout warn"><strong>No Students Selected:</strong> All ${selSummary.totalEligible} eligible student(s) are currently manually excluded. Re-include at least one student below to execute advancement.</div>`
        : "");

  return `<div class="cs-r4d-callout success" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; background:#f8fafc; border-color:#cbd5e1; color:#0f172a;">
    <div>
      <span class="chip-sm" style="background:#e0f2fe; color:#0369a1; margin-right:6px;">Preview Only — No DB Writes</span>
      <strong>${escapeHtml(srcSem)}</strong> &rarr; <strong>${escapeHtml(destLabel)}</strong>
      <div style="font-size:12px; color:#475569; margin-top:4px;">Uncheck any eligible student below to manually exclude them (their request remains pending for a future batch). Cohorts (<code>admissionYear</code>), divisions, and historical records remain intact.</div>
    </div>
    <button type="button" class="primary-btn" id="r4dOpenBulkApproveModalBtn" ${canApprove ? "" : "disabled"} style="margin:0; min-height:40px; padding:8px 16px; font-size:13px; font-weight:700;">
      ${escapeHtml(primaryBtnLabel)} (${selSummary.selectedCount} Selected)
    </button>
  </div>
  ${blockNote}

  <div class="cs-r4d-kpi-row cols-4" style="margin-bottom:14px;">
    <div class="cs-r4d-kpi"><strong>${selSummary.totalEligible}</strong><small>Total Eligible</small></div>
    <div class="cs-r4d-kpi" style="border-color:#bbf7d0; background:#f0fdf4;"><strong style="color:#15803d;">${selSummary.selectedCount}</strong><small>Selected for ${preview.isGraduationBatch ? "Graduation" : "Advancement"}</small></div>
    <div class="cs-r4d-kpi" style="border-color:#fed7aa; background:#fff7ed;"><strong style="color:#c2410c;">${selSummary.manualExcludedCount}</strong><small>Manually Excluded</small></div>
    <div class="cs-r4d-kpi" style="border-color:#fecaca; background:#fef2f2;"><strong style="color:#b91c1c;">${selSummary.autoExcludedCount}</strong><small>Auto-Ineligible / Conflicted</small></div>
  </div>

  <div class="cs-r4d-toolbar">
    <div class="cs-r4d-filter-row" role="tablist" aria-label="Filter preview students">
      <button type="button" class="cs-r4d-filter-pill ${previewFilter === "all" ? "active" : ""}" data-r4d-preview-filter="all">All (${eligibleRows.length + autoExcludedRows.length})</button>
      <button type="button" class="cs-r4d-filter-pill ${previewFilter === "selected" || previewFilter === "eligible" ? "active" : ""}" data-r4d-preview-filter="selected">Selected (${selectedRows.length})</button>
      <button type="button" class="cs-r4d-filter-pill ${previewFilter === "manual_excluded" ? "active" : ""}" data-r4d-preview-filter="manual_excluded">Manually Excluded (${manualExcludedRows.length})</button>
      <button type="button" class="cs-r4d-filter-pill ${previewFilter === "excluded" ? "active" : ""}" data-r4d-preview-filter="excluded">Auto-Ineligible (${autoExcludedRows.length})</button>
    </div>
    <input type="search" id="r4dPreviewSearchInput" class="cs-r4d-search-input" value="${escapeAttr(previewSearch)}" placeholder="Filter preview by student, ID, or reason" aria-label="Filter preview students">
  </div>

  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th style="text-align:center !important;">Include</th>
          <th>Student</th>
          <th>Current &amp; Official Placement</th>
          <th>Proposed Next Step</th>
          <th>Status / Exclusion Reason</th>
          <th>Inspector</th>
        </tr>
      </thead>
      <tbody>
        ${combined.length ? combined.map(row => {
          const isAutoExcl = row._kind === "auto_excluded";
          const isManualExcl = row._kind === "manual_excluded";
          const includeCell = isAutoExcl
            ? `<span class="chip-sm" style="background:#fee2e2; color:#b91c1c;" title="Automatically ineligible students cannot be selected">Locked</span>`
            : `<label class="cs-r4d-exclude-label" title="${isManualExcl ? "Check to re-include student in this batch" : "Uncheck to manually exclude student (request stays pending)"}">
                 <input type="checkbox" class="cs-r4d-exclude-check" data-r4d-toggle-student-id="${escapeAttr(row.studentId)}" ${isManualExcl ? "" : "checked"} aria-label="Include ${escapeAttr(row.name || row.username)} (${escapeAttr(row.username)}) in advancement batch">
               </label>`;
          const statusCell = row._kind === "selected"
            ? `<span class="status good">Selected</span><div style="font-size:11.5px; color:#15803d; margin-top:3px;">Official Placement Aligned</div>`
            : (isManualExcl
                ? `<span class="status warn">Manually Excluded</span><div style="font-size:11.5px; color:#92400e; margin-top:3px;">Unchanged; request stays pending</div>`
                : `<span class="status bad">Auto-Ineligible</span><div style="font-size:12px; color:#991b1b; margin-top:4px;">${escapeHtml(row.reason || row.code || "Blocked")}</div>`);
          return `<tr data-r4d-preview-student-id="${escapeAttr(row.studentId || "")}" data-r4d-row-kind="${escapeAttr(row._kind)}">
            <td style="text-align:center !important;">${includeCell}</td>
            <td><strong>${escapeHtml(row.name || row.username)}</strong><br><code>${escapeHtml(row.username)}</code>${row.studentId ? `<br><small style="color:#64748b;">ID: ${escapeHtml(row.studentId)}</small>` : ""}</td>
            <td>${escapeHtml(row.courseYear ? `${row.courseYear} - ` : "")}${escapeHtml(srcSem)}<br><small style="color:#64748b;">${escapeHtml(row.division || "—")} | AY: ${escapeHtml(row.academicYear || "—")}${row.admissionYear ? ` | Cohort: ${escapeHtml(row.admissionYear)}` : ""}</small></td>
            <td><strong>${escapeHtml(row.proposedNext || "—")}</strong>${!isAutoExcl && preview.targetAcademicYear ? `<br><small style="color:#64748b;">Target AY: ${escapeHtml(preview.targetAcademicYear)}</small>` : ""}</td>
            <td>${statusCell}</td>
            <td><button type="button" class="secondary-btn" data-open-lifecycle-username="${encodeURIComponent(row.username)}" style="margin:0; min-height:36px; padding:4px 10px; font-size:12px;">Lifecycle</button></td>
          </tr>`;
        }).join("") : `<tr><td colspan="6" style="text-align:center;">No students match the selected preview filter.</td></tr>`}
      </tbody>
    </table>
  </div>`;
}

function renderRegularAdminSemesterSummaryHtml() {
  const students = Array.isArray(USERS.student) ? USERS.student : [];
  const sems = ["1st Semester", "2nd Semester", "3rd Semester", "4th Semester", "5th Semester", "6th Semester"];
  const rows = sems.map(sem => {
    const inSem = students.filter(s => {
      const opSem = s.officialPlacement && s.officialPlacement.semester ? s.officialPlacement.semester : s.semester;
      return opSem === sem && String(s.status || "active").toLowerCase() === "active";
    });
    const conflicts = inSem.filter(s => s.placementState && s.placementState !== "aligned").length;
    return { sem, total: inSem.length, conflicts };
  });

  return `<div class="cs-r4d-sem-grid">
    ${rows.map(r => `<div class="cs-r4d-sem-card">
      <div class="cs-r4d-sem-head">
        <h4>${escapeHtml(r.sem)}</h4>
        <span class="chip-sm" style="background:#f1f5f9; color:#475569;">Read-Only Summary</span>
      </div>
      <div class="cs-r4d-kpi-row">
        <div class="cs-r4d-kpi"><strong>${r.total}</strong><small>Active Students</small></div>
        <div class="cs-r4d-kpi"><strong>${r.total - r.conflicts}</strong><small>Aligned</small></div>
        <div class="cs-r4d-kpi"><strong>${r.conflicts}</strong><small>Need Review</small></div>
      </div>
    </div>`).join("")}
  </div>
  <div class="cs-r4d-callout">Use the <strong>Graduation Registry</strong> tab or open any student in <strong>Students &rarr; Lifecycle</strong> to inspect read-only official placements and append-only audit trails.</div>`;
}

function renderAdminBatchesTabHtml(isHeadAdmin) {
  if (!isHeadAdmin) {
    return `<div class="cs-r4d-callout warn">Detailed semester batch execution audit trails are restricted to the designated Head Admin.</div>`;
  }
  if (r4dAdminState.batchesLoading) {
    return `<div class="cs-r4d-loading">Loading batch execution audit history...</div>`;
  }
  if (r4dAdminState.batchesError) {
    return `<div class="cs-r4d-callout error">${escapeHtml(r4dAdminState.batchesError)}</div>`;
  }
  const items = r4dAdminState.batches || [];
  if (!items.length) {
    return `<div class="empty-state">No bulk progression or auto-graduation batches have been executed yet.</div>`;
  }

  let detailMarkup = "";
  if (r4dAdminState.expandedBatchDetail && r4dAdminState.expandedBatchId) {
    const b = r4dAdminState.expandedBatchDetail;
    const sampleProc = Array.isArray(b.processedRequests) ? b.processedRequests.slice(0, 15) : (Array.isArray(b.processedStudents) ? b.processedStudents.slice(0, 15) : []);
    const allExcl = Array.isArray(b.excludedRequests) ? b.excludedRequests : (Array.isArray(b.excludedStudents) ? b.excludedStudents : []);
    const manualExcl = allExcl.filter(e => e.exclusionType === "manual" || e.code === "MANUAL_HEAD_ADMIN_EXCLUSION");
    const autoExcl = allExcl.filter(e => e.exclusionType !== "manual" && e.code !== "MANUAL_HEAD_ADMIN_EXCLUSION");
    const selDisplay = typeof b.selectedCount === "number" && b.selectedCount > 0 ? b.selectedCount : Number(b.processedCount || 0);
    detailMarkup = `<div class="cs-r4d-modal-summary" style="margin-top:16px;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
        <strong>Batch Audit Detail: <code>${escapeHtml(b.batchId)}</code> (Op ID: <code>${escapeHtml(b.operationId)}</code>)</strong>
        <button type="button" class="secondary-btn" id="r4dCloseBatchDetailBtn" style="margin:0; padding:4px 10px; font-size:12px;">Close Detail</button>
      </div>
      <div style="font-size:12.5px; color:#334155; margin-bottom:8px;">
        Executed by <strong>${escapeHtml(b.initiatedBy || "Head Admin")}</strong> on ${r4dEscapeDate(b.executedAt || b.createdAt)} |
        Selected: <strong>${selDisplay}</strong> | Advanced: <strong>${Number(b.processedCount || 0)}</strong> | Manual Excl: <strong>${Number(b.manualExcludedCount || manualExcl.length)}</strong> | Auto Excl: <strong>${Number(b.automaticExcludedCount || autoExcl.length)}</strong> | Graduated: <strong>${Number(b.graduatedCount || 0)}</strong>
      </div>
      ${sampleProc.length ? `<div style="font-size:12px; margin-bottom:6px;"><strong>Advanced Sample:</strong> ${sampleProc.map(p => `<code>${escapeHtml(p.studentUsername || p.username)}</code>`).join(", ")}</div>` : ""}
      ${manualExcl.length ? `<div style="font-size:12px; color:#92400e; margin-bottom:6px;"><strong>Manually Excluded (Stays Pending):</strong> ${manualExcl.slice(0, 15).map(e => `<code>${escapeHtml(e.studentUsername || e.username)}</code>`).join(", ")}</div>` : ""}
      ${autoExcl.length ? `<div style="font-size:12px; color:#991b1b;"><strong>Automatically Ineligible:</strong> ${autoExcl.slice(0, 15).map(e => `<code>${escapeHtml(e.studentUsername || e.username)}</code> (${escapeHtml(e.reason || e.code || "")})`).join("; ")}</div>` : ""}
    </div>`;
  }

  return `<div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Batch ID</th>
          <th>Transition</th>
          <th>Status</th>
          <th>Processed / Excluded / Graduated</th>
          <th>Executor</th>
          <th>Executed At</th>
          <th>Details</th>
        </tr>
      </thead>
      <tbody>
        ${items.map(b => `<tr>
          <td><code>${escapeHtml(b.batchId)}</code><br><small style="color:#64748b;">Op: ${escapeHtml(b.operationId)}</small></td>
          <td>${escapeHtml(b.sourceSemester)} &rarr; ${b.isGraduationBatch ? "<strong>Graduated</strong>" : escapeHtml(b.targetSemester || "—")}<br><small style="color:#64748b;">Target AY: ${escapeHtml(b.targetAcademicYear || "—")}</small></td>
          <td><span class="status ${b.status === "completed" ? "good" : (b.status === "completed_with_exclusions" ? "warn" : "bad")}">${escapeHtml(b.status)}</span></td>
          <td><strong>${Number(b.processedCount || 0)}</strong> / ${Number(b.excludedCount || 0)} / ${Number(b.graduatedCount || 0)}</td>
          <td><code>${escapeHtml(b.initiatedBy || "—")}</code></td>
          <td>${r4dEscapeDate(b.executedAt || b.createdAt)}</td>
          <td><button type="button" class="secondary-btn" data-r4d-inspect-batch="${escapeAttr(b.batchId)}" style="margin:0; min-height:36px; padding:4px 10px; font-size:12px;">Inspect</button></td>
        </tr>`).join("")}
      </tbody>
    </table>
  </div>${detailMarkup}`;
}

function renderAdminGraduationTabHtml(isHeadAdmin) {
  if (r4dAdminState.graduatedLoading) {
    return `<div class="cs-r4d-loading">Loading graduated alumni directory...</div>`;
  }
  if (r4dAdminState.graduatedError) {
    return `<div class="cs-r4d-callout error">${escapeHtml(r4dAdminState.graduatedError)}</div>`;
  }
  const searchLower = String(r4dAdminState.gradSearch || "").trim().toLowerCase();
  const divFilter = r4dAdminState.gradDivFilter || "all";
  let list = Array.isArray(r4dAdminState.graduatedUsers) ? r4dAdminState.graduatedUsers : [];
  if (divFilter !== "all") {
    list = list.filter(u => ((u.officialPlacement && u.officialPlacement.division) || u.division) === divFilter);
  }
  if (searchLower) {
    list = list.filter(u =>
      String(u.name || "").toLowerCase().includes(searchLower) ||
      String(u.username || "").toLowerCase().includes(searchLower) ||
      String(u.admissionYear || "").toLowerCase().includes(searchLower) ||
      String(u.exitAcademicYear || "").toLowerCase().includes(searchLower)
    );
  }

  return `<div class="cs-r4d-toolbar">
    <div class="cs-r4d-filter-row" role="tablist" aria-label="Filter graduated students by division">
      <button type="button" class="cs-r4d-filter-pill ${divFilter === "all" ? "active" : ""}" data-r4d-grad-div="all">All Divisions</button>
      <button type="button" class="cs-r4d-filter-pill ${divFilter === "Div A" ? "active" : ""}" data-r4d-grad-div="Div A">Div A</button>
      <button type="button" class="cs-r4d-filter-pill ${divFilter === "Div B" ? "active" : ""}" data-r4d-grad-div="Div B">Div B</button>
    </div>
    <input type="search" id="r4dGradSearchInput" class="cs-r4d-search-input" value="${escapeAttr(r4dAdminState.gradSearch)}" placeholder="Search graduates by name, username, cohort, or exit AY" aria-label="Search graduated students">
  </div>
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Student</th>
          <th>Username</th>
          <th>Admission Cohort</th>
          <th>Final Official Placement</th>
          <th>Exit Academic Year</th>
          <th>Status</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${list.length ? list.map(u => {
          const op = u.officialPlacement || {};
          const div = op.division || u.division || "—";
          const sem = op.semester || u.semester || "6th Semester";
          const yr = op.courseYear || u.courseYear || "3rd Year";
          return `<tr>
            <td><strong>${escapeHtml(u.name)}</strong></td>
            <td><code>${escapeHtml(u.username)}</code></td>
            <td>${escapeHtml(u.admissionYear || "—")}</td>
            <td>${escapeHtml(yr)} - ${escapeHtml(sem)} (${escapeHtml(div)})</td>
            <td>${escapeHtml(u.exitAcademicYear || op.academicYear || "—")}</td>
            <td><span class="status warn">Graduated</span></td>
            <td>
              <div style="display:inline-flex; gap:6px; flex-wrap:wrap;">
                <button type="button" class="secondary-btn" data-open-lifecycle-username="${encodeURIComponent(u.username)}" style="margin:0; min-height:36px; padding:4px 10px; font-size:12px;">Lifecycle</button>
                ${isHeadAdmin ? `<button type="button" class="primary-btn" data-open-grad-correction="${encodeURIComponent(u.username)}" style="margin:0; min-height:36px; padding:4px 10px; font-size:12px; background:#b45309; border-color:#b45309;">Correct Graduation</button>` : ""}
              </div>
            </td>
          </tr>`;
        }).join("") : `<tr><td colspan="7" style="text-align:center;">No graduated alumni accounts match the current filter.</td></tr>`}
      </tbody>
    </table>
  </div>`;
}

function renderAdminProgressionBody() {
  const mount = $("r4dAdminProgressionMount");
  if (!mount || !currentUser || currentUser.role !== "admin") return;
  const isHeadAdmin = Boolean(currentUser.isHeadAdmin);
  const tab = r4dAdminState.activeTab || "pending";

  let tabContent = "";
  if (tab === "pending") {
    if (!isHeadAdmin) {
      tabContent = renderRegularAdminSemesterSummaryHtml();
    } else if (r4dAdminState.groupsError) {
      tabContent = `<div class="cs-r4d-callout error">${escapeHtml(r4dAdminState.groupsError)}</div>`;
    } else {
      const groups = r4dAdminState.groups || [];
      const cardsHtml = groups.length
        ? `<div class="cs-r4d-sem-grid">${groups.map(g => {
            const semName = g.currentSemester || "";
            const selected = r4dAdminState.selectedSourceSemester === semName;
            const dest = g.isGraduationBatch || g.targetSemester === "Graduated"
              ? "Graduated (Archive)"
              : `${g.targetCourseYear || ""} - ${g.targetSemester || ""} (${g.targetAcademicYear || "AY Missing"})`;
            return `<div class="cs-r4d-sem-card ${selected ? "selected" : ""}">
              <div class="cs-r4d-sem-head">
                <h4>${escapeHtml(semName)}</h4>
                <span class="chip-sm" style="background:#dbeafe; color:#1d4ed8;">${Number(g.pendingCount || 0)} Pending</span>
              </div>
              <div style="font-size:12.5px; color:#475569;">Destination: <strong>${escapeHtml(dest)}</strong></div>
              <div class="cs-r4d-kpi-row">
                <div class="cs-r4d-kpi"><strong>${Number(g.pendingCount || 0)}</strong><small>Total</small></div>
                <div class="cs-r4d-kpi"><strong style="color:#15803d;">${Number(g.eligibleCount || 0)}</strong><small>Eligible</small></div>
                <div class="cs-r4d-kpi"><strong style="color:#92400e;">${Number(g.excludedCount || 0)}</strong><small>Excluded</small></div>
              </div>
              <button type="button" class="${selected ? "primary-btn" : "secondary-btn"} full-width" data-r4d-select-sem="${escapeAttr(semName)}" data-r4d-target-ay="${escapeAttr(g.targetAcademicYear || "")}" style="margin:0; min-height:40px; font-size:12.5px; font-weight:700;">
                ${selected ? "Preview Loaded Below" : "Load Read-Only Preview"}
              </button>
            </div>`;
          }).join("")}</div>`
        : `<div class="empty-state">No pending student semester advancement requests across active cohorts right now.</div>`;
      tabContent = cardsHtml + renderAdminPreviewPanelHtml();
    }
  } else if (tab === "batches") {
    tabContent = renderAdminBatchesTabHtml(isHeadAdmin);
  } else {
    tabContent = renderAdminGraduationTabHtml(isHeadAdmin);
  }

  mount.innerHTML = `
    ${buildAdminRoleBannerHtml(isHeadAdmin)}
    <div class="cs-r4d-tabs" role="tablist" aria-label="Progression and lifecycle views">
      <button type="button" class="cs-r4d-tab-btn ${tab === "pending" ? "active" : ""}" data-r4d-admin-tab="pending" role="tab" aria-selected="${tab === "pending"}">
        ${isHeadAdmin ? "Semester Advancement Queue &amp; Preview" : "Semester Enrollment Overview"}
      </button>
      <button type="button" class="cs-r4d-tab-btn ${tab === "graduation" ? "active" : ""}" data-r4d-admin-tab="graduation" role="tab" aria-selected="${tab === "graduation"}">
        Graduation Registry
      </button>
      ${isHeadAdmin ? `<button type="button" class="cs-r4d-tab-btn ${tab === "batches" ? "active" : ""}" data-r4d-admin-tab="batches" role="tab" aria-selected="${tab === "batches"}">Executed Batch History</button>` : ""}
    </div>
    ${tabContent}
  `;

  bindAdminProgressionDomEvents();
}

async function loadAdminPendingGroups() {
  if (!currentUser || !currentUser.isHeadAdmin) return;
  r4dAdminState.groupsError = "";
  const { response, data } = await r4dFetchJson("/api/admin/progression/requests/pending");
  if (!response.ok || !data || !data.success) {
    r4dAdminState.groups = [];
    r4dAdminState.groupsError = (data && data.message) || "Unable to load pending advancement queue.";
    return;
  }
  r4dAdminState.groups = Array.isArray(data.groups) ? data.groups : [];
  if (r4dAdminState.selectedSourceSemester && !r4dAdminState.groups.some(g => g.currentSemester === r4dAdminState.selectedSourceSemester)) {
    r4dAdminState.selectedSourceSemester = "";
    r4dAdminState.preview = null;
    r4dAdminState.previewError = "";
  }
}

async function loadAdminBatchPreview(sourceSemester, targetAcademicYear = "") {
  if (!currentUser || !currentUser.isHeadAdmin || !sourceSemester) return;
  r4dAdminState.selectedSourceSemester = sourceSemester;
  r4dAdminState.selectedTargetAcademicYear = targetAcademicYear || "";
  r4dAdminState.previewLoading = true;
  r4dAdminState.previewError = "";
  r4dAdminState.previewFilter = "all";
  r4dAdminState.manuallyExcludedIds = [];
  renderAdminProgressionBody();

  const payload = { sourceSemester };
  if (targetAcademicYear) payload.targetAcademicYear = targetAcademicYear;
  const { response, data } = await r4dFetchJson("/api/admin/progression/batches/preview", {
    method: "POST",
    body: JSON.stringify(payload)
  });
  r4dAdminState.previewLoading = false;
  if (!response.ok || !data || !data.success) {
    r4dAdminState.preview = null;
    r4dAdminState.previewError = (data && data.message) || "Unable to generate semester batch preview.";
  } else {
    r4dAdminState.preview = data.preview || null;
  }
  renderAdminProgressionBody();
}

async function loadAdminBatchHistory() {
  if (!currentUser || !currentUser.isHeadAdmin) return;
  r4dAdminState.batchesLoading = true;
  r4dAdminState.batchesError = "";
  renderAdminProgressionBody();
  const { response, data } = await r4dFetchJson("/api/admin/progression/batches?limit=50");
  r4dAdminState.batchesLoading = false;
  if (!response.ok || !data || !data.success) {
    r4dAdminState.batches = [];
    r4dAdminState.batchesError = (data && data.message) || "Unable to load executed batch history.";
  } else {
    r4dAdminState.batches = Array.isArray(data.items) ? data.items : [];
  }
  renderAdminProgressionBody();
}

async function loadGraduatedStudentsList() {
  r4dAdminState.graduatedLoading = true;
  r4dAdminState.graduatedError = "";
  renderAdminProgressionBody();
  const { response, data } = await r4dFetchJson("/api/users/public?status=graduated");
  r4dAdminState.graduatedLoading = false;
  if (!response.ok || !data || !data.success) {
    r4dAdminState.graduatedUsers = [];
    r4dAdminState.graduatedError = (data && data.message) || "Unable to load graduated accounts.";
  } else {
    r4dAdminState.graduatedUsers = Array.isArray(data.users) ? data.users : [];
  }
  renderAdminProgressionBody();
}

function openProgressionApproveModal(triggerBtn) {
  const preview = r4dAdminState.preview;
  if (!preview || !currentUser || !currentUser.isHeadAdmin) return;
  const selSummary = r4dGetPreviewSelectionSummary(preview);
  if (selSummary.selectedCount <= 0) {
    showToast("At least one eligible student must remain selected to execute advancement.", "warning");
    return;
  }
  r4dAdminState.lastModalTrigger = triggerBtn || null;
  const srcSem = preview.currentSemester || r4dAdminState.selectedSourceSemester;
  const opId = r4dGenerateOperationId(srcSem);
  r4dAdminState.pendingModalContext = {
    sourceSemester: srcSem,
    targetAcademicYear: preview.targetAcademicYear || "",
    isGraduationBatch: Boolean(preview.isGraduationBatch),
    operationId: opId,
    excludedStudentIds: selSummary.excludedStudentIds,
    expectedEligibleStudentIds: selSummary.expectedEligibleStudentIds
  };

  const titleEl = $("progApproveTitle");
  const subtitleEl = $("progApproveSubtitle");
  const summaryEl = $("progApproveSummaryBox");
  const confirmTextEl = $("progApproveConfirmText");
  const submitBtn = $("progApproveSubmitBtn");
  const check = $("progApproveConfirmCheck");
  const verifyBtn = $("progApproveVerifyBtn");
  const feedback = $("progApproveFeedback");

  if (titleEl) {
    titleEl.textContent = preview.isGraduationBatch
      ? "Confirm Semester 6 Auto-Graduation Batch"
      : "Confirm Semester Advancement Batch";
  }
  if (subtitleEl) {
    subtitleEl.textContent = `${srcSem} -> ${preview.isGraduationBatch ? "Graduated Alumni Archive" : `${preview.targetSemester} (${preview.targetAcademicYear})`}`;
  }
  if (summaryEl) {
    const excludedNamesList = selSummary.manualExcludedStudents.slice(0, 8)
      .map(s => `${escapeHtml(s.name || s.studentUsername)} (<code>${escapeHtml(s.studentUsername)}</code>)`)
      .join(", ");
    const extraExcludedCount = Math.max(0, selSummary.manualExcludedCount - 8);
    summaryEl.innerHTML = `
      <div><strong>Source Semester:</strong> ${escapeHtml(srcSem)}</div>
      <div style="margin-top:4px;"><strong>Destination:</strong> ${preview.isGraduationBatch ? "Graduated Status (Read-Only Archive)" : `${escapeHtml(preview.targetCourseYear)} - ${escapeHtml(preview.targetSemester)} (AY ${escapeHtml(preview.targetAcademicYear)})`}</div>
      <div style="margin-top:4px;"><strong>Selected for ${preview.isGraduationBatch ? "Graduation" : "Advancement"}:</strong> ${selSummary.selectedCount} of ${selSummary.totalEligible} eligible</div>
      <div style="margin-top:4px;"><strong>Manually Excluded (Stays Pending):</strong> ${selSummary.manualExcludedCount} &nbsp;|&nbsp; <strong>Auto-Ineligible:</strong> ${selSummary.autoExcludedCount}</div>
      ${selSummary.manualExcludedCount > 0 ? `<div style="margin-top:4px; font-size:12px; color:#92400e;"><strong>Excluded Students:</strong> ${excludedNamesList}${extraExcludedCount > 0 ? ` (+${extraExcludedCount} more)` : ""}</div>` : ""}
      <div style="margin-top:4px;"><strong>Operation Key:</strong> <code>${escapeHtml(opId)}</code></div>
      <div style="margin-top:6px; font-size:12px; color:#475569;">Existing <code>admissionYear</code>, division assignments, attendance, CIE marks, and notices remain preserved.</div>
    `;
  }
  if (confirmTextEl) {
    confirmTextEl.textContent = preview.isGraduationBatch
      ? "I confirm graduating all eligible 6th Semester students in this verified batch and converting their accounts to read-only archive mode."
      : "I confirm promoting all eligible students in this verified batch using the server-assigned target semester and academic year.";
  }
  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.textContent = preview.isGraduationBatch ? "Execute Auto-Graduation" : "Execute Advancement Batch";
  }
  if (check) check.checked = false;
  if (verifyBtn) verifyBtn.classList.add("hidden");
  if (feedback) {
    feedback.style.display = "none";
    feedback.textContent = "";
    feedback.className = "message";
  }
  r4dToggleModal("progressionApproveModal", true);
}

function openGraduationCorrectionModal(username, triggerBtn) {
  if (!currentUser || !currentUser.isHeadAdmin || !username) return;
  r4dAdminState.lastModalTrigger = triggerBtn || null;
  const student = (r4dAdminState.graduatedUsers || []).find(u => u.username === username)
    || (USERS.student || []).find(u => u.username === username);
  const op = student && student.officialPlacement ? student.officialPlacement : {};
  const targetInput = $("gradCorrTargetUsername");
  const summaryEl = $("gradCorrStudentSummary");
  const reasonEl = $("gradCorrReasonInput");
  const checkEl = $("gradCorrConfirmCheck");
  const feedbackEl = $("gradCorrFeedback");

  if (targetInput) targetInput.value = username;
  if (summaryEl) {
    summaryEl.innerHTML = student
      ? `<div><strong>Student:</strong> ${escapeHtml(student.name)} (<code>${escapeHtml(student.username)}</code>)</div>
         <div style="margin-top:4px;"><strong>Verified Pre-Graduation Placement:</strong> ${escapeHtml(op.courseYear || student.courseYear || "3rd Year")} - ${escapeHtml(op.semester || student.semester || "6th Semester")} (${escapeHtml(op.division || student.division || "Div A")})</div>
         <div style="margin-top:4px;"><strong>Cohort:</strong> ${escapeHtml(student.admissionYear || "—")} &nbsp;|&nbsp; <strong>Exit AY:</strong> ${escapeHtml(student.exitAcademicYear || op.academicYear || "—")}</div>`
      : `<div><strong>Target Student:</strong> <code>${escapeHtml(username)}</code></div>`;
  }
  if (reasonEl) reasonEl.value = "";
  if (checkEl) checkEl.checked = false;
  if (feedbackEl) {
    feedbackEl.style.display = "none";
    feedbackEl.textContent = "";
    feedbackEl.className = "message";
  }
  r4dToggleModal("graduationCorrectionModal", true);
}

function bindAdminProgressionDomEvents() {
  document.querySelectorAll("[data-r4d-admin-tab]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const nextTab = btn.dataset.r4dAdminTab;
      if (!nextTab) return;
      r4dAdminState.activeTab = nextTab;
      if (nextTab === "graduation" && (!r4dAdminState.graduatedUsers.length || r4dAdminState.graduatedError)) {
        await loadGraduatedStudentsList();
        return;
      }
      if (nextTab === "batches" && currentUser?.isHeadAdmin && !r4dAdminState.batches.length) {
        await loadAdminBatchHistory();
        return;
      }
      renderAdminProgressionBody();
    });
  });

  document.querySelectorAll("[data-r4d-select-sem]").forEach(btn => {
    btn.addEventListener("click", () => {
      loadAdminBatchPreview(btn.dataset.r4dSelectSem, btn.dataset.r4dTargetAy || "");
    });
  });

  document.querySelectorAll("[data-r4d-toggle-student-id]").forEach(cb => {
    cb.addEventListener("change", () => {
      const stuId = cb.dataset.r4dToggleStudentId;
      if (!stuId) return;
      const next = new Set(r4dAdminState.manuallyExcludedIds || []);
      if (cb.checked) next.delete(stuId);
      else next.add(stuId);
      r4dAdminState.manuallyExcludedIds = Array.from(next);
      renderAdminProgressionBody();
    });
  });

  document.querySelectorAll("[data-r4d-preview-filter]").forEach(btn => {
    btn.addEventListener("click", () => {
      r4dAdminState.previewFilter = btn.dataset.r4dPreviewFilter || "all";
      renderAdminProgressionBody();
    });
  });

  const prevSearch = $("r4dPreviewSearchInput");
  if (prevSearch) {
    prevSearch.addEventListener("input", () => {
      const pos = prevSearch.selectionStart;
      r4dAdminState.previewSearch = prevSearch.value;
      renderAdminProgressionBody();
      const restored = $("r4dPreviewSearchInput");
      if (restored) {
        restored.focus();
        if (typeof pos === "number") restored.setSelectionRange(pos, pos);
      }
    });
  }

  const bulkBtn = $("r4dOpenBulkApproveModalBtn");
  if (bulkBtn) {
    bulkBtn.addEventListener("click", () => openProgressionApproveModal(bulkBtn));
  }

  document.querySelectorAll("[data-r4d-inspect-batch]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const batchId = btn.dataset.r4dInspectBatch;
      if (!batchId) return;
      const { response, data } = await r4dFetchJson(`/api/admin/progression/batches/${encodeURIComponent(batchId)}`);
      if (response.ok && data && data.success && data.batch) {
        r4dAdminState.expandedBatchId = batchId;
        r4dAdminState.expandedBatchDetail = data.batch;
        renderAdminProgressionBody();
      } else {
        showToast((data && data.message) || "Unable to load batch details.", "error");
      }
    });
  });

  const closeBatchBtn = $("r4dCloseBatchDetailBtn");
  if (closeBatchBtn) {
    closeBatchBtn.addEventListener("click", () => {
      r4dAdminState.expandedBatchId = "";
      r4dAdminState.expandedBatchDetail = null;
      renderAdminProgressionBody();
    });
  }

  document.querySelectorAll("[data-r4d-grad-div]").forEach(btn => {
    btn.addEventListener("click", () => {
      r4dAdminState.gradDivFilter = btn.dataset.r4dGradDiv || "all";
      renderAdminProgressionBody();
    });
  });

  const gradSearch = $("r4dGradSearchInput");
  if (gradSearch) {
    gradSearch.addEventListener("input", () => {
      const pos = gradSearch.selectionStart;
      r4dAdminState.gradSearch = gradSearch.value;
      renderAdminProgressionBody();
      const restored = $("r4dGradSearchInput");
      if (restored) {
        restored.focus();
        if (typeof pos === "number") restored.setSelectionRange(pos, pos);
      }
    });
  }

  document.querySelectorAll("[data-open-lifecycle-username]").forEach(btn => {
    btn.addEventListener("click", () => {
      const uname = decodeURIComponent(btn.dataset.openLifecycleUsername || "");
      if (uname) openStudentLifecycleModal(uname, btn);
    });
  });

  document.querySelectorAll("[data-open-grad-correction]").forEach(btn => {
    btn.addEventListener("click", () => {
      const uname = decodeURIComponent(btn.dataset.openGradCorrection || "");
      if (uname) openGraduationCorrectionModal(uname, btn);
    });
  });
}

async function initAdminProgressionPage() {
  if (!currentUser || currentUser.role !== "admin") return;
  if (r4dAdminState.ownerUsername !== currentUser.username) {
    r4dResetSessionStates();
    r4dAdminState.ownerUsername = currentUser.username;
  }
  const refreshBtn = $("r4dRefreshProgressionBtn");
  if (refreshBtn && !refreshBtn.dataset.r4dBound) {
    refreshBtn.dataset.r4dBound = "true";
    refreshBtn.addEventListener("click", async () => {
      await hydrateUsersFromServer(true);
      if (currentUser.isHeadAdmin) {
        await loadAdminPendingGroups();
        if (r4dAdminState.activeTab === "batches") await loadAdminBatchHistory();
      }
      if (r4dAdminState.activeTab === "graduation") await loadGraduatedStudentsList();
      renderAdminProgressionBody();
      showToast("Lifecycle and progression records refreshed.", "success");
    });
  }

  if (currentUser.isHeadAdmin) {
    await loadAdminPendingGroups();
    if (r4dAdminState.activeTab === "batches") await loadAdminBatchHistory();
  } else {
    await loadGraduatedStudentsList();
    if (r4dAdminState.activeTab === "batches") r4dAdminState.activeTab = "pending";
  }
  if (r4dAdminState.activeTab === "graduation") {
    await loadGraduatedStudentsList();
  }
  renderAdminProgressionBody();
}

/* ---------------- STUDENT LIFECYCLE INSPECTOR MODAL ---------------- */

async function openStudentLifecycleModal(username, triggerBtn = null) {
  if (!username) return;
  r4dAdminState.lastModalTrigger = triggerBtn || null;
  const modalBody = $("stuLifecycleModalBody");
  const titleEl = $("stuLifecycleModalTitle");
  const subEl = $("stuLifecycleModalSubtitle");
  if (titleEl) titleEl.textContent = `Student Lifecycle Inspector — ${username}`;
  if (subEl) subEl.textContent = currentUser?.isHeadAdmin
    ? "Head Admin official placement inspection, reconciliation & append-only audit log"
    : "Read-only official placement & append-only lifecycle audit log";
  if (modalBody) modalBody.innerHTML = `<div class="cs-r4d-loading">Loading official placement and lifecycle ledger...</div>`;
  r4dToggleModal("studentLifecycleModal", true);

  const encUser = encodeURIComponent(username);
  const [placeRes, lifeRes, ledgerRes] = await Promise.all([
    r4dFetchJson(`/api/users/student/${encUser}/placement`),
    r4dFetchJson(`/api/users/student/${encUser}/lifecycle`),
    r4dFetchJson(`/api/users/student/${encUser}/ledger?limit=30`)
  ]);

  if (!placeRes.response.ok || !placeRes.data || !placeRes.data.success) {
    if (modalBody) {
      modalBody.innerHTML = `<div class="cs-r4d-callout error">${escapeHtml((placeRes.data && placeRes.data.message) || "Unable to load student lifecycle data.")}</div>`;
    }
    return;
  }

  const lifecycle = (lifeRes.response.ok && lifeRes.data && lifeRes.data.lifecycle) || {};
  const student = placeRes.data.student || {};
  const placement = placeRes.data.placement || {};
  const official = placement.officialPlacement || student.officialPlacement || {};
  const editable = placement.editablePlacement || student;
  const pState = placement.placementState || student.placementState || "legacy_verification_required";
  const isHeadAdmin = Boolean(currentUser && currentUser.role === "admin" && currentUser.isHeadAdmin);
  const items = ledgerRes.response.ok && ledgerRes.data && Array.isArray(ledgerRes.data.items) ? ledgerRes.data.items : [];
  const stuStatus = String(lifecycle.status || student.status || "active").trim().toLowerCase();

  const canReconcile = isHeadAdmin && stuStatus === "active" && pState !== "aligned";
  const reconcileHtml = canReconcile
    ? `<div class="cs-r4d-callout warn">
        <strong>Placement Reconciliation Required (Head Admin)</strong>
        <div class="cs-r4d-field" style="margin-top:8px;">
          <label for="stuReconcileReasonInput">Administrative Reconciliation Reason (Required)</label>
          <input type="text" id="stuReconcileReasonInput" maxlength="300" placeholder="Enter reason for official placement verification or override">
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px;">
          ${pState === "student_modified_pending_review" ? `
            <button type="button" class="primary-btn" data-r4d-reconcile="approve_student_change" style="margin:0; min-height:38px; padding:6px 12px; font-size:12px;">Approve Student Edit as Official</button>
            <button type="button" class="secondary-btn" data-r4d-reconcile="enforce_official_to_editable" style="margin:0; min-height:38px; padding:6px 12px; font-size:12px;">Restore Official to Profile</button>
          ` : `
            <button type="button" class="primary-btn" data-r4d-reconcile="verify_official_placement" style="margin:0; min-height:38px; padding:6px 12px; font-size:12px;">Verify Current Placement as Official</button>
          `}
        </div>
      </div>`
    : "";

  const gradCorrectBtnHtml = isHeadAdmin && stuStatus === "graduated"
    ? `<div class="cs-r4d-callout warn" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <span>This student is currently marked <strong>Graduated</strong> (read-only archive).</span>
        <button type="button" class="primary-btn" id="stuLifecycleGradCorrBtn" style="margin:0; min-height:38px; padding:6px 12px; font-size:12px; background:#b45309; border-color:#b45309;">Correct Graduation Status</button>
      </div>`
    : "";

  if (modalBody) {
    modalBody.innerHTML = `
      <div class="cs-r4d-placement-grid">
        <div class="cs-r4d-placement-cell">
          <small>Student &amp; Cohort</small>
          <b>${escapeHtml(student.name || username)}</b>
          <div style="font-size:12px; color:#475569;"><code>${escapeHtml(student.username || username)}</code> | Cohort: ${escapeHtml(student.admissionYear || "—")}</div>
        </div>
        <div class="cs-r4d-placement-cell">
          <small>Account Status</small>
          <span class="status ${stuStatus === "active" ? "good" : (stuStatus === "suspended" ? "bad" : "warn")}">${escapeHtml(stuStatus.charAt(0).toUpperCase() + stuStatus.slice(1))}</span>
          ${student.exitAcademicYear ? `<div style="font-size:12px; color:#475569; margin-top:4px;">Exit AY: ${escapeHtml(student.exitAcademicYear)}</div>` : ""}
        </div>
        <div class="cs-r4d-placement-cell">
          <small>Official Institutional Placement</small>
          <b>${escapeHtml(official.courseYear || "—")} - ${escapeHtml(official.semester || "Not Verified")}</b>
          <div style="font-size:12px; color:#475569;">Div: ${escapeHtml(official.division || "—")} | AY: ${escapeHtml(official.academicYear || "—")}</div>
        </div>
        <div class="cs-r4d-placement-cell">
          <small>Student Profile Alignment</small>
          <div>${r4dFormatPlacementStateBadge(pState)}</div>
          <div style="font-size:12px; color:#475569; margin-top:4px;">Profile: ${escapeHtml(editable.courseYear || "—")} - ${escapeHtml(editable.semester || "—")} (${escapeHtml(editable.division || "—")})</div>
        </div>
      </div>
      ${reconcileHtml}
      ${gradCorrectBtnHtml}
      <div>
        <h4 style="margin:4px 0 10px 0; font-size:14px; color:var(--campus-navy);">Append-Only Lifecycle Ledger (${items.length})</h4>
        <div class="cs-r4d-ledger-list">
          ${items.length ? items.map(ev => `<div class="cs-r4d-ledger-item">
            <div class="cs-r4d-ledger-top">
              <span class="chip-sm" style="background:#e0f2fe; color:#0369a1;">${escapeHtml(ev.eventType || "event")}</span>
              <small style="color:#64748b;">${r4dEscapeDate(ev.createdAt)}</small>
            </div>
            <div style="font-size:12.5px; color:#1e293b;">
              Actor: <code>${escapeHtml(ev.actorUsername || "system")}</code> (${escapeHtml(ev.actorRole || "system")})
              ${ev.previousStatus && ev.newStatus && ev.previousStatus !== ev.newStatus ? ` | Status: ${escapeHtml(ev.previousStatus)} &rarr; <strong>${escapeHtml(ev.newStatus)}</strong>` : ""}
            </div>
            ${ev.reason ? `<div style="font-size:12px; color:#475569;">Reason: ${escapeHtml(ev.reason)}</div>` : ""}
          </div>`).join("") : `<div class="cs-r4d-callout">No lifecycle ledger entries recorded for this student yet.</div>`}
        </div>
      </div>
    `;

    modalBody.querySelectorAll("[data-r4d-reconcile]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const reasonInput = $("stuReconcileReasonInput");
        const reason = reasonInput ? reasonInput.value.trim() : "";
        if (!reason) {
          showToast("Please enter an administrative reason before reconciling placement.", "warning");
          if (reasonInput) reasonInput.focus();
          return;
        }
        await withActionLock(btn, async () => {
          const { response, data } = await r4dFetchJson(`/api/users/student/${encUser}/official-placement/reconcile`, {
            method: "POST",
            body: JSON.stringify({
              action: btn.dataset.r4dReconcile,
              reason,
              expectedPlacementState: pState
            })
          });
          if (!response.ok || !data || !data.success) {
            showToast((data && data.message) || "Placement reconciliation failed.", "error");
            return;
          }
          showToast(data.message || "Official placement reconciled.", "success");
          await hydrateUsersFromServer(true);
          if (currentPage === "progression" && currentUser?.isHeadAdmin) {
            await loadAdminPendingGroups();
            if (r4dAdminState.selectedSourceSemester) {
              await loadAdminBatchPreview(r4dAdminState.selectedSourceSemester, r4dAdminState.selectedTargetAcademicYear);
            } else {
              renderAdminProgressionBody();
            }
          } else if (currentPage === "students") {
            render();
          }
          await openStudentLifecycleModal(username);
        });
      });
    });

    const gradBtn = $("stuLifecycleGradCorrBtn");
    if (gradBtn) {
      gradBtn.addEventListener("click", () => {
        closeStudentLifecycleModal();
        openGraduationCorrectionModal(username, gradBtn);
      });
    }
  }
}

/* ---------------- STUDENT ADVANCEMENT PORTAL ---------------- */

function renderStudentAdvancementPageHtml() {
  if (!currentUser || currentUser.role !== "student") {
    return `<section class="panel"><div class="empty-state">Student portal access required.</div></section>`;
  }
  return `<section class="panel stu-page-panel stu-advancement-panel" id="studentAdvancementRoot">
    <div class="panel-head stu-page-header">
      <div>
        <h3>Semester Advancement &amp; Official Placement</h3>
        <small class="stu-page-subtitle">Official institutional progression path, requests, and audit history • ${escapeHtml(currentUser.admissionYear ? `Cohort ${currentUser.admissionYear}` : "BCA Lifecycle")}</small>
      </div>
      <div class="stu-header-actions">
        <button type="button" class="stu-btn-secondary" id="r4dRefreshStudentAdvBtn">
          ${renderIcon("rotate-cw", 15)}<span>Refresh Status</span>
        </button>
      </div>
    </div>
    <div id="r4dStudentAdvMount">
      <div class="cs-r4d-loading">Loading official placement and semester advancement eligibility...</div>
    </div>
  </section>`;
}

function renderStudentAdvancementBody() {
  const mount = $("r4dStudentAdvMount");
  if (!mount || !currentUser || currentUser.role !== "student") return;
  if (r4dStudentState.loading) {
    mount.innerHTML = `<div class="cs-r4d-loading">Loading official placement and progression status...</div>`;
    return;
  }
  if (r4dStudentState.error) {
    mount.innerHTML = `<div class="cs-r4d-callout error">${escapeHtml(r4dStudentState.error)}</div>`;
    return;
  }

  const placement = r4dStudentState.placement || {};
  const official = placement.officialPlacement || currentUser.officialPlacement || {};
  const editable = placement.editablePlacement || currentUser;
  const pState = placement.placementState || currentUser.placementState || "legacy_verification_required";
  const elig = r4dStudentState.eligibility || {};
  const requests = Array.isArray(r4dStudentState.requests) ? r4dStudentState.requests : [];
  const ledger = Array.isArray(r4dStudentState.ledger) ? r4dStudentState.ledger : [];
  const isGraduated = String(currentUser.status || "").toLowerCase() === "graduated" || Boolean(currentUser.archiveReadOnly);

  const archiveBanner = isGraduated
    ? `<div class="cs-r4d-callout warn">
        <strong>Graduated Alumni Archive (Read-Only):</strong> Congratulations on completing the BCA program (${escapeHtml(currentUser.exitAcademicYear || official.academicYear || "")}). Your account and academic history remain preserved in read-only mode.
      </div>`
    : "";

  const conflictNote = pState === "student_modified_pending_review"
    ? `<div class="cs-r4d-callout warn">
        <strong>Profile Placement Mismatch Detected:</strong> Your official verified placement is <b>${escapeHtml(official.courseYear || "—")} - ${escapeHtml(official.semester || "—")} (${escapeHtml(official.division || "—")})</b>, while your editable profile currently shows <b>${escapeHtml(editable.courseYear || "—")} - ${escapeHtml(editable.semester || "—")} (${escapeHtml(editable.division || "—")})</b>. Semester advancement requires aligned placement reviewed by Head Admin.
      </div>`
    : (pState === "legacy_verification_required"
      ? `<div class="cs-r4d-callout warn">
          <strong>Official Placement Verification Pending:</strong> Your account requires one-time Head Admin placement verification before semester advancement requests can be submitted.
        </div>`
      : "");

  const transitionPreview = elig.requestedNextSemester
    ? (elig.graduates
        ? `<div class="cs-r4d-info-note" style="margin-bottom:12px;">
            <strong>Server-Resolved Next Step:</strong> ${escapeHtml(official.courseYear || "")} - ${escapeHtml(official.semester || "")} &rarr; <strong>Graduated Alumni Archive</strong> (Exit AY: ${escapeHtml(elig.targetAcademicYear || official.academicYear || "")})
          </div>`
        : `<div class="cs-r4d-info-note" style="margin-bottom:12px;">
            <strong>Server-Resolved Next Step:</strong> ${escapeHtml(official.courseYear || "")} - ${escapeHtml(official.semester || "")} &rarr; <strong>${escapeHtml(elig.requestedCourseYear || "")} - ${escapeHtml(elig.requestedNextSemester || "")}</strong> (Target AY: ${escapeHtml(elig.targetAcademicYear || "")})
          </div>`)
    : "";

  const actionArea = isGraduated
    ? `<div class="cs-r4d-callout">Account is graduated; new semester advancement submissions are closed.</div>`
    : (elig.canSubmit
        ? `${transitionPreview}
           <div class="stu-adv-action-row">
             <p>Advancement requests are strictly resolved from your verified official placement.</p>
             <button type="button" class="stu-btn-primary" id="r4dStudentSubmitAdvBtn">
               ${renderIcon("arrow-up", 16)}<span>${elig.graduates ? "Submit Final Graduation Request" : "Request Semester Advancement"}</span>
             </button>
           </div>`
        : `${transitionPreview}<div class="cs-r4d-callout ${elig.code === "DUPLICATE_PENDING_REQUEST" ? "" : "warn"}">${escapeHtml(elig.message || "Semester advancement request is currently unavailable.")}</div>`);

  const progressionStages = [
    { key: "1st Semester", short: "Sem 1", yr: "1st Year" },
    { key: "2nd Semester", short: "Sem 2", yr: "1st Year" },
    { key: "3rd Semester", short: "Sem 3", yr: "2nd Year" },
    { key: "4th Semester", short: "Sem 4", yr: "2nd Year" },
    { key: "5th Semester", short: "Sem 5", yr: "3rd Year" },
    { key: "6th Semester", short: "Sem 6", yr: "3rd Year" },
    { key: "Graduated", short: "Alumni", yr: "Graduate" }
  ];
  const officialSemIdx = isGraduated
    ? 6
    : progressionStages.findIndex(st => st.key === official.semester);
  const timelineHtml = progressionStages.map((st, stageIdx) => {
    let stageCls = "is-upcoming";
    if (officialSemIdx >= 0) {
      if (stageIdx < officialSemIdx) stageCls = "is-done";
      else if (stageIdx === officialSemIdx) stageCls = isGraduated ? "is-done" : "is-current";
      else if (elig.canSubmit && stageIdx === officialSemIdx + 1) stageCls = "is-next";
    }
    return `<div class="stu-prog-step ${stageCls}">
      <div class="stu-prog-dot" aria-hidden="true">${stageCls === "is-done" ? "✓" : stageIdx + 1}</div>
      <div class="stu-prog-copy">
        <b>${escapeHtml(st.short)}</b>
        <small>${escapeHtml(st.yr)}</small>
      </div>
    </div>`;
  }).join("");

  mount.innerHTML = `
    ${archiveBanner}

    <div class="stu-prog-card">
      <div class="stu-prog-head">
        <h4>BCA Progression Roadmap</h4>
        <span class="stu-meta-pill">${isGraduated ? "Alumni Archive" : escapeHtml(official.semester || "Pending Verification")}</span>
      </div>
      <div class="stu-prog-timeline">${timelineHtml}</div>
    </div>

    <div class="cs-r4d-placement-grid stu-adv-grid">
      <div class="cs-r4d-placement-cell">
        <small>Official Verified Placement</small>
        <b>${escapeHtml(official.courseYear || "—")} • ${escapeHtml(official.semester || "Pending Verification")}</b>
        <div class="stu-adv-sub">Division: ${escapeHtml(official.division || "—")} • AY: ${escapeHtml(official.academicYear || "—")}</div>
      </div>
      <div class="cs-r4d-placement-cell">
        <small>Admission Cohort</small>
        <b>${escapeHtml(currentUser.admissionYear || "—")}</b>
        <div class="stu-adv-sub">Lifecycle: ${escapeHtml(String(currentUser.status || "active").toUpperCase())}</div>
      </div>
      <div class="cs-r4d-placement-cell">
        <small>Alignment Status</small>
        <div>${r4dFormatPlacementStateBadge(pState)}</div>
        <div class="stu-adv-sub">Profile: ${escapeHtml(editable.courseYear || "—")} • ${escapeHtml(editable.semester || "—")}</div>
      </div>
    </div>
    ${conflictNote}

    <div class="cs-r4d-modal-summary stu-adv-request-box">
      <h4 style="margin:0 0 10px 0; font-size:15px; color:#0B1F42;">Next Progression Step</h4>
      ${actionArea}
    </div>

    <div style="margin-bottom:20px;">
      <h4 style="margin:0 0 10px 0; font-size:15px; color:#0B1F42;">Advancement Requests (${requests.length})</h4>
      <div class="table-wrap">
        <table class="stu-data-table">
          <thead>
            <tr>
              <th>Request ID</th>
              <th>Transition</th>
              <th>Target Academic Year</th>
              <th>Submitted At</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${requests.length ? requests.map(r => `<tr>
              <td><code>${escapeHtml(r.requestId)}</code></td>
              <td>${escapeHtml(r.currentSemester)} &rarr; <strong>${escapeHtml(r.requestedNextSemester)}</strong></td>
              <td>${escapeHtml(r.targetAcademicYear || "—")}</td>
              <td>${r4dEscapeDate(r.createdAt)}</td>
              <td>${r4dFormatRequestStatusChip(r.status)}${r.approvedBatchId ? `<div style="font-size:11px; color:#64748b; margin-top:3px;">Batch: ${escapeHtml(r.approvedBatchId)}</div>` : ""}</td>
              <td>${r.status === "pending" && !isGraduated
                ? `<button type="button" class="danger-btn" data-cancel-adv-req="${escapeAttr(r.requestId)}" style="margin:0; min-height:36px; padding:4px 12px; font-size:12px;">Cancel</button>`
                : `<span style="color:#94a3b8; font-size:12px;">—</span>`}</td>
            </tr>`).join("") : `<tr><td colspan="6" style="text-align:center;">No semester advancement requests submitted yet.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>

    <div>
      <h4 style="margin:0 0 10px 0; font-size:15px; color:#0B1F42;">Academic Lifecycle History (${ledger.length})</h4>
      <div class="stu-ledger-timeline">
        ${ledger.length ? ledger.map(ev => `<div class="stu-ledger-node">
          <div class="stu-ledger-dot" aria-hidden="true"></div>
          <div class="stu-ledger-body">
            <div class="cs-r4d-ledger-top">
              <span class="stu-subject-pill-tag">${escapeHtml(ev.eventType || "lifecycle_event")}</span>
              <small style="color:#64748b;">${r4dEscapeDate(ev.createdAt)}</small>
            </div>
            <div style="font-size:13px; color:#1e293b;">
              Updated by <code>${escapeHtml(ev.actorUsername || "system")}</code> (${escapeHtml(ev.actorRole || "system")})
              ${ev.newPlacement && ev.newPlacement.semester ? ` &rarr; <strong>${escapeHtml(ev.newPlacement.courseYear || "")} - ${escapeHtml(ev.newPlacement.semester)}</strong>` : ""}
            </div>
          </div>
        </div>`).join("") : `<div class="cs-r4d-callout">No lifecycle events recorded yet.</div>`}
      </div>
    </div>
  `;

  const submitBtn = $("r4dStudentSubmitAdvBtn");
  if (submitBtn) {
    submitBtn.addEventListener("click", async () => {
      await withActionLock(submitBtn, async () => {
        const { response, data } = await r4dFetchJson("/api/advancement-requests", {
          method: "POST",
          body: JSON.stringify({})
        });
        if (!response.ok || !data || !data.success) {
          showToast((data && data.message) || "Unable to submit semester advancement request.", "error");
          await loadStudentAdvancementData();
          return;
        }
        showToast(data.message || "Semester advancement request submitted.", "success");
        await loadStudentAdvancementData();
      });
    });
  }

  mount.querySelectorAll("[data-cancel-adv-req]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const reqId = btn.dataset.cancelAdvReq;
      if (!reqId) return;
      await withActionLock(btn, async () => {
        const { response, data } = await r4dFetchJson(`/api/advancement-requests/${encodeURIComponent(reqId)}/cancel`, {
          method: "POST",
          body: JSON.stringify({})
        });
        if (!response.ok || !data || !data.success) {
          showToast((data && data.message) || "Unable to cancel advancement request.", "error");
          return;
        }
        showToast(data.message || "Advancement request cancelled.", "success");
        await loadStudentAdvancementData();
      });
    });
  });
}

async function loadStudentAdvancementData(options = {}) {
  const { silent = false } = options || {};
  if (!currentUser || currentUser.role !== "student") return;
  if (silent && (r4dStudentState.loading || r4dStudentState.submitting)) return;
  if (!silent) {
    r4dStudentState.loading = true;
    r4dStudentState.error = "";
    renderStudentAdvancementBody();
  }

  const encUser = encodeURIComponent(currentUser.username);
  const [placeRes, reqRes, ledgerRes] = await Promise.all([
    r4dFetchJson(`/api/users/student/${encUser}/placement`),
    r4dFetchJson("/api/advancement-requests/my"),
    r4dFetchJson(`/api/users/student/${encUser}/ledger?limit=50`)
  ]);

  r4dStudentState.loading = false;
  if (!reqRes.response.ok || !reqRes.data || !reqRes.data.success) {
    if (!silent) {
      r4dStudentState.error = (reqRes.data && reqRes.data.message) || "Unable to load advancement portal data.";
      renderStudentAdvancementBody();
    }
    return;
  }

  r4dStudentState.placement = placeRes.response.ok && placeRes.data ? placeRes.data.placement : null;
  r4dStudentState.requests = Array.isArray(reqRes.data.requests) ? reqRes.data.requests : [];
  r4dStudentState.eligibility = reqRes.data.eligibility || null;
  r4dStudentState.ledger = ledgerRes.response.ok && ledgerRes.data && Array.isArray(ledgerRes.data.items)
    ? ledgerRes.data.items
    : [];
  renderStudentAdvancementBody();
}

async function initStudentAdvancementPage() {
  if (!currentUser || currentUser.role !== "student") return;
  if (r4dStudentState.ownerUsername !== currentUser.username) {
    r4dResetSessionStates();
    r4dStudentState.ownerUsername = currentUser.username;
  }
  const refreshBtn = $("r4dRefreshStudentAdvBtn");
  if (refreshBtn && !refreshBtn.dataset.r4dBound) {
    refreshBtn.dataset.r4dBound = "true";
    refreshBtn.addEventListener("click", () => loadStudentAdvancementData());
  }
  await loadStudentAdvancementData();
}

/* ---------------- GLOBAL MODAL FORM HANDLERS (INITIALIZED ONCE) ---------------- */

(function initRound4DModalHandlers() {
  const closeApprove = $("closeProgApproveModalBtn");
  const cancelApprove = $("cancelProgApproveBtn");
  const overlayApprove = $("progApproveOverlay");
  [closeApprove, cancelApprove, overlayApprove].forEach(el => {
    if (el) el.addEventListener("click", closeProgressionApproveModal);
  });

  const closeCorr = $("closeGradCorrModalBtn");
  const cancelCorr = $("cancelGradCorrBtn");
  const overlayCorr = $("gradCorrOverlay");
  [closeCorr, cancelCorr, overlayCorr].forEach(el => {
    if (el) el.addEventListener("click", closeGraduationCorrectionModal);
  });

  const closeLife = $("closeStuLifecycleModalBtn");
  const footerLife = $("closeStuLifecycleFooterBtn");
  const overlayLife = $("stuLifecycleOverlay");
  [closeLife, footerLife, overlayLife].forEach(el => {
    if (el) el.addEventListener("click", closeStudentLifecycleModal);
  });

  const verifyBtn = $("progApproveVerifyBtn");
  if (verifyBtn) {
    verifyBtn.addEventListener("click", async () => {
      const ctx = r4dAdminState.pendingModalContext;
      if (!ctx || !ctx.operationId) return;
      const feedback = $("progApproveFeedback");
      await withActionLock(verifyBtn, async () => {
        const { response, data } = await r4dFetchJson(`/api/admin/progression/batches/${encodeURIComponent(ctx.operationId)}`);
        if (response.ok && data && data.success && data.batch) {
          const b = data.batch;
          if (feedback) {
            feedback.className = "message success";
            feedback.textContent = `Verified Completed Batch (${b.batchId}): Processed ${b.processedCount}, Excluded ${b.excludedCount}, Graduated ${b.graduatedCount || 0}. No duplicate action needed.`;
            feedback.style.display = "block";
          }
          showToast(`Verified batch ${b.batchId} was already recorded safely.`, "success");
          await hydrateUsersFromServer(true);
          await loadAdminPendingGroups();
          r4dAdminState.preview = null;
          renderAdminProgressionBody();
          return;
        }
        if (response.status === 404) {
          if (feedback) {
            feedback.className = "message";
            feedback.textContent = `No persisted batch was found for Operation Key ${ctx.operationId}. You can safely retry executing with this same Operation Key.`;
            feedback.style.display = "block";
          }
          return;
        }
        if (feedback) {
          feedback.className = "message error";
          feedback.textContent = (data && data.message) || "Unable to verify batch status yet.";
          feedback.style.display = "block";
        }
      });
    });
  }

  const approveForm = $("progressionApproveForm");
  if (approveForm) {
    approveForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const ctx = r4dAdminState.pendingModalContext;
      if (!ctx || !currentUser || !currentUser.isHeadAdmin) return;
      const check = $("progApproveConfirmCheck");
      const feedback = $("progApproveFeedback");
      const submitBtn = $("progApproveSubmitBtn");
      const cancelBtn = $("cancelProgApproveBtn");
      const verifyEl = $("progApproveVerifyBtn");

      if (!check || !check.checked) {
        if (feedback) {
          feedback.className = "message error";
          feedback.textContent = "Please check the confirmation checkbox to proceed.";
          feedback.style.display = "block";
        }
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Executing Batch...";
      }
      if (cancelBtn) cancelBtn.disabled = true;
      if (feedback) feedback.style.display = "none";

      try {
        const payload = {
          sourceSemester: ctx.sourceSemester,
          operationId: ctx.operationId,
          excludedStudentIds: Array.isArray(ctx.excludedStudentIds) ? ctx.excludedStudentIds : [],
          expectedEligibleStudentIds: Array.isArray(ctx.expectedEligibleStudentIds) ? ctx.expectedEligibleStudentIds : []
        };
        if (ctx.targetAcademicYear) payload.targetAcademicYear = ctx.targetAcademicYear;

        const { response, data } = await r4dFetchJson("/api/admin/progression/batches/execute", {
          method: "POST",
          headers: { "X-Idempotency-Key": ctx.operationId },
          body: JSON.stringify(payload)
        });

        if (response.status >= 502 && response.status <= 504) {
          if (verifyEl) verifyEl.classList.remove("hidden");
          if (feedback) {
            feedback.className = "message";
            feedback.textContent = `Server gateway interruption (${response.status}). Click "Verify Batch Status" before retrying to confirm whether Operation Key ${ctx.operationId} already completed.`;
            feedback.style.display = "block";
          }
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "Retry With Same Key"; }
          if (cancelBtn) cancelBtn.disabled = false;
          return;
        }

        if (!response.ok || !data || !data.success) {
          if (feedback) {
            feedback.className = "message error";
            feedback.textContent = (data && data.message) || "Batch advancement execution blocked.";
            feedback.style.display = "block";
          }
          if (data && data.code === "STALE_BATCH_PREVIEW") {
            await loadAdminPendingGroups();
            if (r4dAdminState.selectedSourceSemester) {
              await loadAdminBatchPreview(r4dAdminState.selectedSourceSemester, r4dAdminState.selectedTargetAcademicYear);
            }
          }
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = ctx.isGraduationBatch ? "Execute Auto-Graduation" : "Execute Advancement Batch";
          }
          if (cancelBtn) cancelBtn.disabled = false;
          return;
        }

        const batch = data.batch || {};
        const msg = data.idempotentReplay
          ? `Idempotent Replay (${batch.batchId}): Existing batch returned without duplicate mutations.`
          : `Batch ${batch.batchId} complete: Advanced ${batch.processedCount || 0}, Excluded ${batch.excludedCount || 0}${batch.manualExcludedCount ? ` (${batch.manualExcludedCount} manual)` : ""}${batch.graduatedCount ? `, Graduated ${batch.graduatedCount}` : ""}.`;
        closeProgressionApproveModal();
        showToast(msg, "success");
        await hydrateUsersFromServer(true);
        await loadAdminPendingGroups();
        r4dAdminState.selectedSourceSemester = "";
        r4dAdminState.preview = null;
        r4dAdminState.previewError = "";
        r4dAdminState.manuallyExcludedIds = [];
        await loadAdminBatchHistory();
        if (batch.isGraduationBatch) {
          await loadGraduatedStudentsList();
        }
        renderAdminProgressionBody();
      } catch (networkErr) {
        if (verifyEl) verifyEl.classList.remove("hidden");
        if (feedback) {
          feedback.className = "message";
          feedback.textContent = `Network uncertainty (${networkErr && networkErr.message ? networkErr.message : "connection interrupted"}). Click "Verify Batch Status" to inspect Operation Key ${ctx.operationId} before retrying.`;
          feedback.style.display = "block";
        }
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "Retry With Same Key"; }
        if (cancelBtn) cancelBtn.disabled = false;
      }
    });
  }

  const gradCorrForm = $("graduationCorrectionForm");
  if (gradCorrForm) {
    gradCorrForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const targetEl = $("gradCorrTargetUsername");
      const reasonEl = $("gradCorrReasonInput");
      const checkEl = $("gradCorrConfirmCheck");
      const feedback = $("gradCorrFeedback");
      const submitBtn = $("gradCorrSubmitBtn");
      const cancelBtn = $("cancelGradCorrBtn");
      const username = targetEl ? targetEl.value.trim() : "";

      if (!username || !currentUser || !currentUser.isHeadAdmin) return;
      if (!checkEl || !checkEl.checked) {
        if (feedback) {
          feedback.className = "message error";
          feedback.textContent = "Please confirm restoring the student to active enrollment.";
          feedback.style.display = "block";
        }
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Restoring...";
      }
      if (cancelBtn) cancelBtn.disabled = true;
      if (feedback) feedback.style.display = "none";

      const reason = reasonEl ? reasonEl.value.trim() : "";
      const body = { confirmCorrection: true };
      if (reason) body.reason = reason;

      const { response, data } = await r4dFetchJson(`/api/users/student/${encodeURIComponent(username)}/graduation-correction`, {
        method: "POST",
        body: JSON.stringify(body)
      });

      if (!response.ok || !data || !data.success) {
        if (feedback) {
          feedback.className = "message error";
          feedback.textContent = (data && data.message) || "Graduation correction failed.";
          feedback.style.display = "block";
        }
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "Restore to Active Enrollment"; }
        if (cancelBtn) cancelBtn.disabled = false;
        return;
      }

      closeGraduationCorrectionModal();
      showToast(data.message || `Graduation reversed for ${username} by ${data.correctedBy || "Head Admin"}.`, "success");
      await hydrateUsersFromServer(true);
      if (currentPage === "progression") {
        await loadGraduatedStudentsList();
        renderAdminProgressionBody();
      } else if (currentPage === "students") {
        render();
      }
    });
  }
})();

// ============================================================================
// ADMIN FACULTY REGISTRATION APPROVAL WORKFLOW
// ============================================================================

let adminFacultyTab = "active";
let adminFacultyRegState = {
  loaded: false,
  loading: false,
  error: "",
  items: [],
  counts: { pending: 0, approvedSelfRegistered: 0, activeFaculty: 0, rejected: 0, total: 0 }
};

let _lastFacultyRegSig = "";

async function loadAdminFacultyRegistrations(options = {}) {
  const { silentRender = false } = options || {};
  if (!currentUser || currentUser.role !== "admin") return;
  adminFacultyRegState.loading = true;
  adminFacultyRegState.error = "";
  try {
    const res = await authenticatedFetch(`${API_BASE_URL}/api/admin/faculty-registrations?status=all`, {
      cache: "no-store"
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || !data.success) {
      adminFacultyRegState.error = (data && data.message) || "Unable to load faculty registration requests.";
    } else {
      adminFacultyRegState.items = Array.isArray(data.registrations) ? data.registrations.map(sanitizeClientUser) : [];
      adminFacultyRegState.counts = data.counts || adminFacultyRegState.counts;
      adminFacultyRegState.loaded = true;
    }
  } catch (err) {
    adminFacultyRegState.error = err.message || "Unable to load faculty registration requests.";
  } finally {
    adminFacultyRegState.loading = false;
  }
  const nextRegSig = JSON.stringify({
    items: adminFacultyRegState.items,
    counts: adminFacultyRegState.counts,
    error: adminFacultyRegState.error
  });
  const regChanged = nextRegSig !== _lastFacultyRegSig;
  _lastFacultyRegSig = nextRegSig;
  if (!silentRender && regChanged && currentPage === "faculty" && !isUserInteractingInsideContent()) {
    render({ skipBackgroundHydrate: true, preserveMotion: true });
  }
}

function openFacultyApprovalDecisionModal(username, action) {
  const modal = $("facultyApprovalDecisionModal");
  if (!modal || !username || (action !== "approve" && action !== "reject")) return;
  const applicant = (adminFacultyRegState.items || []).find(u => String(u.username || "").toLowerCase() === username.toLowerCase())
    || (USERS.faculty || []).find(u => String(u.username || "").toLowerCase() === username.toLowerCase());
  const isApprove = action === "approve";
  if ($("facApprovalTargetUsername")) $("facApprovalTargetUsername").value = applicant ? applicant.username : username;
  if ($("facApprovalAction")) $("facApprovalAction").value = action;
  if ($("facApprovalModalTitle")) $("facApprovalModalTitle").textContent = isApprove ? "Approve Faculty Registration" : "Reject Faculty Registration";
  if ($("facApprovalModalSubtitle")) {
    $("facApprovalModalSubtitle").textContent = isApprove
      ? "Activate this faculty account with its requested subjects and department"
      : "Reject this registration request without deleting the record";
  }
  const summaryEl = $("facApprovalApplicantSummary");
  if (summaryEl) {
    const displayName = applicant ? (applicant.name || applicant.username) : username;
    const displayEmail = applicant ? (applicant.email || "—") : "—";
    const displayDept = applicant ? (applicant.department || "Department of Computer Science & Applications") : "—";
    const subCount = applicant ? getFacultyEligibleSubjects(applicant).length : 0;
    summaryEl.innerHTML = `
      <div><strong>${escapeHtml(displayName)}</strong> (<code>@${escapeHtml(applicant ? applicant.username : username)}</code>)</div>
      <div style="font-size:12.5px; color:#475569; margin-top:4px;">${escapeHtml(displayEmail)}</div>
      <div style="font-size:12px; color:#64748b; margin-top:2px;">${escapeHtml(displayDept)} &bull; ${subCount} requested subject(s)</div>
    `;
  }
  const reasonEl = $("facApprovalReasonInput");
  if (reasonEl) reasonEl.value = "";
  const feedbackEl = $("facApprovalFeedback");
  if (feedbackEl) {
    feedbackEl.style.display = "none";
    feedbackEl.textContent = "";
    feedbackEl.className = "message";
  }
  const submitBtn = $("submitFacApprovalBtn");
  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.className = isApprove ? "primary-btn" : "danger-btn";
    submitBtn.textContent = isApprove ? "Confirm Approval" : "Confirm Rejection";
  }
  modal.classList.remove("hidden");
  modal.style.display = "";
}

function closeFacultyApprovalDecisionModal() {
  const modal = $("facultyApprovalDecisionModal");
  if (!modal) return;
  modal.classList.add("hidden");
  const feedbackEl = $("facApprovalFeedback");
  if (feedbackEl) {
    feedbackEl.style.display = "none";
    feedbackEl.textContent = "";
  }
}

(function bindFacultyApprovalModalEvents() {
  const closeBtn = $("closeFacApprovalModalBtn");
  const cancelBtn = $("cancelFacApprovalBtn");
  const overlay = $("facApprovalModalOverlay");
  const form = $("facultyApprovalDecisionForm");

  if (closeBtn) closeBtn.addEventListener("click", closeFacultyApprovalDecisionModal);
  if (cancelBtn) cancelBtn.addEventListener("click", closeFacultyApprovalDecisionModal);
  if (overlay) overlay.addEventListener("click", closeFacultyApprovalDecisionModal);

  if (form) {
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const username = $("facApprovalTargetUsername") ? $("facApprovalTargetUsername").value.trim() : "";
      const action = $("facApprovalAction") ? $("facApprovalAction").value.trim() : "";
      const reason = $("facApprovalReasonInput") ? $("facApprovalReasonInput").value.trim() : "";
      const feedbackEl = $("facApprovalFeedback");
      const submitBtn = $("submitFacApprovalBtn");
      if (!username || (action !== "approve" && action !== "reject")) return;

      await withActionLock(submitBtn, async () => {
        try {
          const endpoint = `${API_BASE_URL}/api/admin/faculty-registrations/${encodeURIComponent(username)}/${action}`;
          const res = await authenticatedFetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(reason ? { reason } : {})
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data || !data.success) {
            if (feedbackEl) {
              feedbackEl.style.display = "block";
              feedbackEl.className = "message error";
              feedbackEl.textContent = (data && data.message) || "Unable to update faculty registration status.";
            }
            return;
          }

          closeFacultyApprovalDecisionModal();
          let msg = data.message || `Faculty registration ${action === "approve" ? "approved" : "rejected"}.`;
          if (action === "approve" && data.pushNotification) {
            const pn = data.pushNotification;
            if (pn.sent > 0) {
              msg += ` Approval notification sent to ${pn.sent} device(s).`;
            } else if (pn.status === "failed") {
              msg += " Push notification failed to deliver (account approval is unaffected).";
            }
          }
          setAdminNotice(msg, "success");
          showToast(msg, "success");

          try {
            localStorage.setItem("campussphere_stats_trigger", String(Date.now()));
            if (typeof window.CampusSphereSyncCounts === "function") window.CampusSphereSyncCounts(true);
            if (typeof window.loadHomeStatsCount === "function") window.loadHomeStatsCount(true);
          } catch (_) {}

          await loadAdminFacultyRegistrations({ silentRender: true });
          await hydrateUsersFromServer();
          if (currentPage === "faculty") {
            const content = $("content");
            if (content) {
              content.innerHTML = pages.faculty();
              initAdminUserManagement("faculty");
            }
          }
        } catch (err) {
          if (feedbackEl) {
            feedbackEl.style.display = "block";
            feedbackEl.className = "message error";
            feedbackEl.textContent = err.message || "Unable to update faculty registration status.";
          }
        }
      }, { loadingText: action === "approve" ? "Approving..." : "Rejecting..." });
    });
  }
})();
