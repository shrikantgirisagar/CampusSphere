// public/js/courses.js
// CampusSphere Courses & Syllabus Client Script

document.addEventListener("DOMContentLoaded", () => {
  // Set Year
  const yearEl = document.getElementById("coursesCurrentYear");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // Validate persistent HttpOnly session with server (no secrets in Web Storage)
  let sessionAuthenticated = false;
  let sessionUser = null;
  const adminBanner = document.getElementById("coursesAdminBanner");
  const adminName = document.getElementById("coursesAdminName");
  const manageLink = document.getElementById("coursesManageLink");

  const hideAdminBanner = () => {
    if (adminBanner) {
      adminBanner.classList.add("hidden");
      adminBanner.style.display = "none";
    }
    if (adminName) adminName.textContent = "";
  };

  const applySessionRibbon = (user) => {
    if (!user || user.role !== "admin") {
      hideAdminBanner();
      return;
    }
    if (adminBanner) {
      adminBanner.classList.remove("hidden");
      adminBanner.style.display = "flex";
    }
    if (adminName) {
      const displayName = String(user.name || user.username || "").trim();
      adminName.textContent = displayName ? ("— " + displayName) : "";
    }
    if (manageLink) {
      manageLink.innerHTML = (window.renderIcon ? renderIcon("settings", { size: 16, className: "cs-icon-inline" }) : "") + " Manage Syllabus PDFs &rarr;";
      manageLink.href = "admin-courses-syllabus.html";
      manageLink.style.display = "inline-flex";
    }
  };

  let sessionUnavailable = false;
  const sessionCheckPromise = fetch("/api/auth/session", {
    credentials: "include",
    cache: "no-store"
  })
    .then(async r => {
      if (r.status === 503) {
        sessionUnavailable = true;
        return null;
      }
      if (r.status === 401 || r.status === 403) {
        return null;
      }
      return r.ok ? r.json() : null;
    })
    .then(data => {
      if (data && data.authenticated && data.user) {
        sessionAuthenticated = true;
        sessionUser = data.user;
        applySessionRibbon(sessionUser);
      } else {
        hideAdminBanner();
      }
    })
    .catch(() => {
      sessionUnavailable = true;
      hideAdminBanner();
    });

  // Navigation Menu Toggle on Mobile (Matches Homepage Behavior)
  const menuToggle = document.getElementById("coursesMenuToggle") || document.querySelector(".public-menu-toggle");
  const nav = document.querySelector(".public-nav");
  if (menuToggle && nav) {
    const closePublicMenu = () => {
      nav.classList.remove("is-open");
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.setAttribute("aria-label", "Open navigation menu");
    };
    menuToggle.addEventListener("click", () => {
      const open = nav.classList.toggle("is-open");
      menuToggle.setAttribute("aria-expanded", String(open));
      menuToggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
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
    document.addEventListener("keydown", (e) => {
      if ((e.key === "Escape" || e.keyCode === 27) && nav.classList.contains("is-open")) {
        e.preventDefault();
        closePublicMenu();
        try { menuToggle.focus(); } catch (_) {}
      }
    });
  }

  // Toast Notification System
  const toast = document.getElementById("coursesToast") || document.getElementById("syllabusToast");
  const toastMsg = document.getElementById("coursesToastMsg") || document.getElementById("syllabusToastMsg");
  let toastTimer = null;

  function showCoursesToast(message, isHtml = false, duration = 3500) {
    if (!toast || !toastMsg) return;
    clearTimeout(toastTimer);
    if (isHtml) {
      toastMsg.innerHTML = message;
    } else {
      toastMsg.textContent = message;
    }
    toast.classList.add("is-visible");
    toastTimer = setTimeout(() => {
      toast.classList.remove("is-visible");
    }, duration);
  }

  // Track verified availability per year so downloads cannot run while loading or on error
  const EXPECTED_YEARS = [1, 2, 3];
  const syllabusState = { 1: "loading", 2: "loading", 3: "loading" };

  function setCardStatus(yr, state, message, title = "") {
    const statusEl = document.getElementById("coursesStatusYear" + yr);
    const btn = document.getElementById("coursesBtnYear" + yr);
    syllabusState[yr] = state;

    if (statusEl) {
      statusEl.textContent = message;
      statusEl.className = state === "available"
        ? "courses-sem-status"
        : "courses-sem-status " + state;
    }

    if (btn) {
      btn.disabled = state !== "available";
      if (title) {
        btn.title = title;
      } else {
        btn.removeAttribute("title");
      }
    }
  }

  function setAllCardsError() {
    EXPECTED_YEARS.forEach(yr => {
      setCardStatus(yr, "error", "Unable to Load Syllabus Status", "Syllabus status could not be verified");
    });
  }

  EXPECTED_YEARS.forEach(yr => {
    setCardStatus(yr, "loading", "Loading syllabus status...", "Loading syllabus status...");
  });

  // Query syllabus availability from server
  fetch("/api/syllabus", { credentials: "include" })
    .then(async r => {
      if (!r.ok) {
        throw new Error("SYLLABUS_HTTP_ERROR");
      }
      let data;
      try {
        data = await r.json();
      } catch (_) {
        throw new Error("SYLLABUS_INVALID_JSON");
      }
      return data;
    })
    .then(data => {
      if (!data || typeof data !== "object" || data.success !== true || !Array.isArray(data.syllabi)) {
        throw new Error("SYLLABUS_INVALID_PAYLOAD");
      }

      const byYear = new Map();
      const invalidYears = new Set();
      data.syllabi.forEach(item => {
        if (!item || typeof item !== "object" || !EXPECTED_YEARS.includes(item.yearLevel)) {
          return;
        }
        if (typeof item.isUploaded !== "boolean" || byYear.has(item.yearLevel)) {
          invalidYears.add(item.yearLevel);
          return;
        }
        byYear.set(item.yearLevel, item);
      });

      let hasMissingOrInvalid = false;
      EXPECTED_YEARS.forEach(yr => {
        const item = invalidYears.has(yr) ? null : byYear.get(yr);
        if (!item) {
          hasMissingOrInvalid = true;
          setCardStatus(yr, "error", "Unable to Load Syllabus Status", "Syllabus status could not be verified");
          return;
        }

        const statusEl = document.getElementById("coursesStatusYear" + yr);
        const btn = document.getElementById("coursesBtnYear" + yr);
        if (statusEl && btn) {
          if (item.isUploaded) {
            const sizeLabel = (typeof item.formattedSize === "string" && item.formattedSize.trim())
              ? item.formattedSize.trim()
              : "PDF";
            syllabusState[yr] = "available";
            statusEl.textContent = "✓ Available (" + sizeLabel + ")";
            statusEl.className = "courses-sem-status";
            btn.disabled = false;
            btn.removeAttribute("title");
          } else {
            syllabusState[yr] = "pending";
            statusEl.innerHTML = (window.renderIcon ? renderIcon("hourglass", { size: 16, className: "cs-icon-inline" }) : "") + " Pending Upload";
            statusEl.className = "courses-sem-status pending";
            btn.disabled = true;
            btn.title = "Syllabus not yet published by department";
          }
        }
      });

      if (hasMissingOrInvalid) {
        showCoursesToast("Unable to verify all syllabus statuses. Please refresh and try again.", false, 4500);
      }
    })
    .catch(() => {
      setAllCardsError();
      showCoursesToast("Unable to load syllabus status right now. Please refresh and try again.", false, 4500);
    });

  async function handleCoursesPageDownload(yearLevel, title) {
    if (!EXPECTED_YEARS.includes(yearLevel) || syllabusState[yearLevel] !== "available") {
      const msg = syllabusState[yearLevel] === "loading"
        ? "Syllabus status is still loading. Please wait a moment."
        : syllabusState[yearLevel] === "pending"
          ? "Syllabus not yet published by department."
          : "Unable to verify syllabus availability right now. Please refresh and try again.";
      showCoursesToast(msg, false, 4000);
      return;
    }

    await sessionCheckPromise;
    if (sessionUnavailable) {
      showCoursesToast("Authentication service is temporarily unavailable. Please try again shortly.", false, 4500);
      return;
    }
    if (!sessionAuthenticated) {
      showCoursesToast('<span>Please <a href="index.html#login" style="color:#60a5fa; text-decoration:underline; font-weight:700;">Login</a> to download official syllabus PDFs.</span>', true, 4500);
      return;
    }

    showCoursesToast("Downloading " + title + " Syllabus PDF...", false, 3500);

    try {
      const res = await fetch("/api/syllabus/" + yearLevel + "/download", {
        credentials: "include"
      });

      if (!res.ok) {
        let errorMsg = "Failed to download syllabus.";
        if (res.status === 503) {
          errorMsg = "Service temporarily unavailable. Please try again shortly.";
        } else if (res.status === 401) {
          errorMsg = "Your session has expired. Please log in again.";
          sessionAuthenticated = false;
          sessionUser = null;
          hideAdminBanner();
          try {
            sessionStorage.removeItem("portalAuthToken");
            sessionStorage.removeItem("portalUser");
          } catch (_) {}
        } else {
          try {
            const errData = await res.json();
            if (errData && errData.message) errorMsg = errData.message;
          } catch (_) {}
        }
        showCoursesToast(errorMsg, false, 4000);
        return;
      }

      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = "BCA_Year_" + yearLevel + "_Syllabus.pdf";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => {
        try { URL.revokeObjectURL(objectUrl); } catch (_) {}
      }, 1000);
    } catch (fetchErr) {
      showCoursesToast(fetchErr.message || "Network error downloading syllabus.", false, 4000);
    }
  }

  // Delegated click handler for syllabus download buttons
  document.querySelectorAll("[data-action='download-courses-syllabus'], #coursesBtnYear1, #coursesBtnYear2, #coursesBtnYear3").forEach(btn => {
    btn.addEventListener("click", () => {
      let yr = btn.getAttribute("data-year");
      if (!yr) {
        if (btn.id === "coursesBtnYear1") yr = 1;
        else if (btn.id === "coursesBtnYear2") yr = 2;
        else if (btn.id === "coursesBtnYear3") yr = 3;
      }
      const title = btn.getAttribute("data-label") || ("Year " + yr + " BCA");
      handleCoursesPageDownload(Number(yr), title);
    });
  });

  window.handleCoursesPageDownload = handleCoursesPageDownload;
});
