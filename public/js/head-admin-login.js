/* ============================================================================
   CampusSphere — Dedicated Head Admin Login Controller
   - Reuses existing POST /api/auth/login (with portal: "head_admin") & GET /api/auth/session
   - Zero client-side trust of localStorage, sessionStorage, URL params, or isHeadAdmin flags
   - Zero inline scripts / zero unsanitized HTML injection (strict textContent updates)
   ============================================================================ */

(function () {
  "use strict";

  const form = document.getElementById("haLoginForm");
  const usernameInput = document.getElementById("haUsername");
  const passwordInput = document.getElementById("haPassword");
  const usernameError = document.getElementById("haUsernameError");
  const passwordError = document.getElementById("haPasswordError");
  const loginMessage = document.getElementById("haLoginMessage");
  const submitBtn = document.getElementById("haLoginSubmitBtn");
  const submitLabel = document.getElementById("haSubmitLabel");
  const togglePasswordBtn = document.getElementById("haTogglePassword");
  const eyeIcon = document.getElementById("haEyeIcon");
  const serviceAlert = document.getElementById("haServiceAlert");
  const serviceAlertText = document.getElementById("haServiceAlertText");
  const retrySessionBtn = document.getElementById("haRetrySessionBtn");
  const sessionInfo = document.getElementById("haSessionInfo");
  const sessionInfoText = document.getElementById("haSessionInfoText");
  const authenticatedView = document.getElementById("haAuthenticatedView");
  const authenticatedName = document.getElementById("haAuthenticatedName");
  const signOutBtn = document.getElementById("haSignOutBtn");

  let isSubmitting = false;

  const EYE_OPEN_PATHS = [
    ["path", { d: "M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" }],
    ["circle", { cx: "12", cy: "12", r: "3" }]
  ];

  const EYE_OFF_PATHS = [
    ["path", { d: "M9.88 9.88a3 3 0 1 0 4.24 4.24" }],
    ["path", { d: "M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" }],
    ["path", { d: "M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" }],
    ["line", { x1: "2", x2: "22", y1: "2", y2: "22" }]
  ];

  function renderEyeIcon(isVisible) {
    if (!eyeIcon) return;
    while (eyeIcon.firstChild) {
      eyeIcon.removeChild(eyeIcon.firstChild);
    }
    const defs = isVisible ? EYE_OFF_PATHS : EYE_OPEN_PATHS;
    for (const [tag, attrs] of defs) {
      const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, v);
      }
      eyeIcon.appendChild(el);
    }
  }

  function clearLegacyStorageTokens() {
    try {
      sessionStorage.removeItem("portalAuthToken");
      sessionStorage.removeItem("portalUser");
      localStorage.removeItem("portalAuthToken");
    } catch (_) {}
  }

  function showError(message) {
    if (!loginMessage) return;
    loginMessage.textContent = message;
    loginMessage.hidden = false;
  }

  function clearError() {
    if (!loginMessage) return;
    loginMessage.textContent = "";
    loginMessage.hidden = true;
  }

  function showServiceUnavailable(message) {
    if (!serviceAlert) return;
    if (serviceAlertText) {
      serviceAlertText.textContent =
        message || "Authentication service is temporarily unavailable. Your session has not been cleared. Please try again shortly.";
    }
    serviceAlert.hidden = false;
  }

  function hideServiceUnavailable() {
    if (!serviceAlert) return;
    serviceAlert.hidden = true;
  }

  function showSessionInfo(message) {
    if (!sessionInfo || !sessionInfoText) return;
    sessionInfoText.textContent = message;
    sessionInfo.hidden = false;
  }

  function hideSessionInfo() {
    if (!sessionInfo || !sessionInfoText) return;
    sessionInfoText.textContent = "";
    sessionInfo.hidden = true;
  }

  function clearFieldErrors() {
    if (usernameError) usernameError.textContent = "";
    if (passwordError) passwordError.textContent = "";
    if (usernameInput) {
      usernameInput.classList.remove("ha-input-error");
      usernameInput.removeAttribute("aria-invalid");
    }
    if (passwordInput) {
      passwordInput.classList.remove("ha-input-error");
      passwordInput.removeAttribute("aria-invalid");
    }
  }

  function setBusy(busy) {
    isSubmitting = busy;
    if (usernameInput) usernameInput.disabled = busy;
    if (passwordInput) passwordInput.disabled = busy;
    if (togglePasswordBtn) togglePasswordBtn.disabled = busy;
    if (submitBtn) submitBtn.disabled = busy;
    if (submitLabel) {
      submitLabel.textContent = busy ? "Verifying..." : "Sign In as Head Admin";
    }
  }

  function showLoginForm() {
    if (authenticatedView) authenticatedView.hidden = true;
    if (authenticatedName) authenticatedName.textContent = "";
    if (form) form.hidden = false;
  }

  async function verifyExistingSession() {
    hideServiceUnavailable();
    hideSessionInfo();

    let res;
    try {
      res = await fetch("/api/auth/session", {
        method: "GET",
        credentials: "include",
        cache: "no-store"
      });
    } catch (_) {
      showServiceUnavailable("Unable to reach the authentication service right now. Please check your connection and retry. Your session has not been cleared.");
      showLoginForm();
      return;
    }

    if (res.status === 503 || res.status >= 500) {
      showServiceUnavailable("The database or authentication service is temporarily unavailable (HTTP 503). Your session has not been cleared.");
      showLoginForm();
      return;
    }

    if (!res.ok) {
      showLoginForm();
      return;
    }

    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      showLoginForm();
      return;
    }

    if (data && data.authenticated && data.user) {
      const isServerVerifiedHeadAdmin =
        data.user.role === "admin" &&
        data.user.isHeadAdmin === true &&
        data.isHeadAdmin === true;

      if (isServerVerifiedHeadAdmin) {
        clearLegacyStorageTokens();
        window.location.replace("/head-admin");
        return;
      }

      showLoginForm();
      showSessionInfo("You are currently signed in to another CampusSphere account. Sign in below with an authorized Head Admin account.");
      return;
    }

    showLoginForm();
  }

  if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener("click", () => {
      const show = passwordInput.type === "password";
      passwordInput.type = show ? "text" : "password";
      togglePasswordBtn.setAttribute("aria-pressed", String(show));
      const label = show ? "Hide password" : "Show password";
      togglePasswordBtn.setAttribute("aria-label", label);
      togglePasswordBtn.setAttribute("title", label);
      renderEyeIcon(show);
    });
  }

  if (retrySessionBtn) {
    retrySessionBtn.addEventListener("click", () => {
      verifyExistingSession();
    });
  }

  if (signOutBtn) {
    signOutBtn.addEventListener("click", async () => {
      signOutBtn.disabled = true;
      try {
        if (window.CampusSphereAuth && typeof window.CampusSphereAuth.logoutUser === "function") {
          await window.CampusSphereAuth.logoutUser({ skipNavigate: true });
        } else {
          await fetch("/api/auth/logout", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" }
          });
        }
      } catch (_) {
        showServiceUnavailable("Unable to complete sign-out right now. Please try again.");
        signOutBtn.disabled = false;
        return;
      }
      clearLegacyStorageTokens();
      if (form) form.reset();
      if (passwordInput) passwordInput.type = "password";
      if (togglePasswordBtn) {
        togglePasswordBtn.setAttribute("aria-pressed", "false");
        togglePasswordBtn.setAttribute("aria-label", "Show password");
        togglePasswordBtn.setAttribute("title", "Show password");
        renderEyeIcon(false);
      }
      showLoginForm();
      signOutBtn.disabled = false;
      if (usernameInput) usernameInput.focus();
    });
  }

  if (usernameInput) {
    usernameInput.addEventListener("input", () => {
      if (usernameError) usernameError.textContent = "";
      usernameInput.classList.remove("ha-input-error");
      usernameInput.removeAttribute("aria-invalid");
    });
  }

  if (passwordInput) {
    passwordInput.addEventListener("input", () => {
      if (passwordError) passwordError.textContent = "";
      passwordInput.classList.remove("ha-input-error");
      passwordInput.removeAttribute("aria-invalid");
    });
  }

  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (isSubmitting) return;

      clearError();
      clearFieldErrors();
      hideServiceUnavailable();
      hideSessionInfo();

      const username = usernameInput ? usernameInput.value.trim() : "";
      const password = passwordInput ? passwordInput.value : "";

      let hasError = false;
      if (!username) {
        if (usernameError) usernameError.textContent = "Username is required.";
        if (usernameInput) {
          usernameInput.classList.add("ha-input-error");
          usernameInput.setAttribute("aria-invalid", "true");
        }
        hasError = true;
      }
      if (!password) {
        if (passwordError) passwordError.textContent = "Password is required.";
        if (passwordInput) {
          passwordInput.classList.add("ha-input-error");
          passwordInput.setAttribute("aria-invalid", "true");
        }
        hasError = true;
      }
      if (hasError) {
        showError("Please enter both your username and password.");
        if (!username && usernameInput) usernameInput.focus();
        else if (!password && passwordInput) passwordInput.focus();
        return;
      }

      setBusy(true);
      try {
        let response;
        try {
          response = await fetch("/api/auth/login", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              role: "admin",
              username,
              password,
              portal: "head_admin"
            })
          });
        } catch (_) {
          showServiceUnavailable("Unable to connect to the server. Please check your connection and try again.");
          return;
        }

        let data = null;
        try {
          data = await response.json();
        } catch (_) {
          data = null;
        }

        if (response.status === 503) {
          showServiceUnavailable("Authentication service is temporarily unavailable. Your session has not been cleared. Please try again shortly.");
          return;
        }

        if (response.status === 429) {
          const retryAfterHeader = response.headers ? response.headers.get("Retry-After") : null;
          const retrySec = (data && data.retryAfter) || (retryAfterHeader ? parseInt(retryAfterHeader, 10) : null);
          showError(
            (data && data.message) ||
              (retrySec
                ? `Too many login attempts. Please try again in ${retrySec} seconds.`
                : "Too many login attempts. Please wait a moment and try again.")
          );
          if (passwordInput) passwordInput.value = "";
          return;
        }

        if (response.status === 403 && data && data.code === "HEAD_ADMIN_REQUIRED") {
          showError("Access denied: This login is restricted to authorized Head Admin accounts.");
          if (passwordInput) passwordInput.value = "";
          return;
        }

        if (!response.ok || !data || !data.success || !data.user) {
          const fallbackMsg = response.status >= 500
            ? "Unable to sign in right now due to a temporary server error. Please try again."
            : "Invalid username or password.";
          showError((data && data.message) || fallbackMsg);
          if (passwordInput) passwordInput.value = "";
          return;
        }

        if (data.user.role !== "admin" || data.user.isHeadAdmin !== true) {
          showError("Access denied: This login is restricted to authorized Head Admin accounts.");
          if (passwordInput) passwordInput.value = "";
          return;
        }

        clearLegacyStorageTokens();
        if (passwordInput) passwordInput.value = "";
        window.location.replace("/head-admin");
      } finally {
        setBusy(false);
      }
    });
  }

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      verifyExistingSession();
    }
  });

  verifyExistingSession();
})();
