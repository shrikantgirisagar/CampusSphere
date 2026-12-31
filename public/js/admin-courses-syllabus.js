// public/js/admin-courses-syllabus.js
// CampusSphere Administrator Courses & Syllabus Script

document.addEventListener("DOMContentLoaded", () => {
  // Set Year
  const yearEl = document.getElementById("adminSyllabusCurrentYear");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  const authGate = document.getElementById("adminAuthGate");
  const unavailableGate = document.getElementById("adminServiceUnavailableGate");
  const unavailableMsg = document.getElementById("adminServiceUnavailableMsg");
  const retryBtn = document.getElementById("adminSessionRetryBtn");
  const appWrap = document.getElementById("adminSyllabusApp");

  let syllabusInitialized = false;
  let verifying = false;

  // Keep admin content hidden until the server confirms an active admin session cookie
  if (appWrap) appWrap.classList.add("hidden");

  const setGateVisibility = (el, visible) => {
    if (!el) return;
    if (visible) {
      el.classList.remove("hidden");
      el.style.removeProperty("display");
    } else {
      el.classList.add("hidden");
      el.style.removeProperty("display");
    }
  };

  const showGate = () => {
    setGateVisibility(authGate, true);
    setGateVisibility(unavailableGate, false);
    setGateVisibility(appWrap, false);
  };

  const showUnavailable = (message) => {
    if (unavailableMsg && message) {
      unavailableMsg.textContent = message;
    }
    setGateVisibility(authGate, false);
    setGateVisibility(unavailableGate, true);
    setGateVisibility(appWrap, false);
  };

  const showAdminApp = () => {
    setGateVisibility(authGate, false);
    setGateVisibility(unavailableGate, false);
    setGateVisibility(appWrap, true);
  };

  const initializeSyllabusOnce = () => {
    if (syllabusInitialized) return;
    if (typeof initSyllabusPage === "function") {
      syllabusInitialized = true;
      initSyllabusPage();
    }
  };

  const verifyAdminSession = async () => {
    try {
      const res = await fetch("/api/auth/session", {
        credentials: "include",
        cache: "no-store"
      });
      if (res.status === 401 || res.status === 403) {
        return { status: "unauthenticated" };
      }
      if (res.status === 503 || res.status >= 500) {
        return {
          status: "unavailable",
          code: res.status,
          message: "We could not verify your administrator session because the database or authentication service is temporarily unavailable. Your session has not been cleared."
        };
      }
      if (!res.ok) {
        return {
          status: "unavailable",
          code: res.status,
          message: "We could not reach the authentication service right now. Please try again shortly. Your session has not been cleared."
        };
      }
      const data = await res.json();
      if (!data || typeof data !== "object") {
        return {
          status: "unavailable",
          message: "We received an unexpected response from the authentication service. Please try again shortly. Your session has not been cleared."
        };
      }
      if (data.authenticated && data.user && data.user.role === "admin") {
        window.currentUser = data.user;
        if (typeof data.isHeadAdmin === "boolean" && window.currentUser.isHeadAdmin === undefined) {
          window.currentUser.isHeadAdmin = data.isHeadAdmin;
        }
        return { status: "admin", user: window.currentUser };
      }
      return { status: "unauthenticated" };
    } catch (_) {
      return {
        status: "unavailable",
        message: "We could not reach the authentication service right now. Please check your connection and try again. Your session has not been cleared."
      };
    }
  };

  const runSessionVerification = async () => {
    if (verifying) return;
    verifying = true;
    if (retryBtn) {
      retryBtn.disabled = true;
      retryBtn.textContent = "Checking...";
    }
    try {
      const result = await verifyAdminSession();
      if (result.status === "admin") {
        showAdminApp();
        initializeSyllabusOnce();
      } else if (result.status === "unavailable") {
        // Fail closed without clearing cookies, sessions, or redirecting to login
        showUnavailable(result.message);
      } else {
        window.currentUser = null;
        showGate();
      }
    } finally {
      verifying = false;
      if (retryBtn) {
        retryBtn.disabled = false;
        retryBtn.textContent = "Retry Verification";
      }
    }
  };

  if (retryBtn) {
    retryBtn.addEventListener("click", () => {
      runSessionVerification();
    });
  }

  window.addEventListener("pageshow", async (event) => {
    if (event && event.persisted) {
      runSessionVerification();
    }
  });

  runSessionVerification();

  // Navigation Menu Toggle on Mobile
  const menuToggle = document.getElementById("adminMenuToggle") || document.querySelector(".public-menu-toggle");
  const nav = document.querySelector(".public-nav");
  if (menuToggle && nav) {
    menuToggle.addEventListener("click", () => {
      const open = nav.classList.toggle("is-open");
      menuToggle.setAttribute("aria-expanded", String(open));
      menuToggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
    });
    nav.querySelectorAll(".public-nav-link").forEach(link => {
      link.addEventListener("click", () => {
        nav.classList.remove("is-open");
        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute("aria-label", "Open navigation menu");
      });
    });
  }

  if (typeof openSyllabusUploadModal === "function") {
    window.openSyllabusUploadModal = openSyllabusUploadModal;
  }
});
