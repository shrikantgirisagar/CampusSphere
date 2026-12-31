/* ============================================================================
   CampusSphere Authentication & Session Module (public/js/auth.js)
   Login, signup, session persistence, role switching, and logout lifecycle.
   ============================================================================ */

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    const auth = factory();
    root.CampusSphereAuth = auth;
    if (typeof window !== "undefined") {
      window.loginUser = window.loginUser || auth.loginUser;
      window.logoutUser = window.logoutUser || auth.logoutUser;
      window.restoreSessionUser = window.restoreSessionUser || auth.restoreSessionUser;
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function getApiBase() {
    return typeof window !== "undefined" && window.API_BASE_URL ? window.API_BASE_URL : "";
  }

  async function restoreSessionUser() {
    try {
      const res = await fetch(`${getApiBase()}/api/auth/session`, {
        method: "GET",
        credentials: "include",
        cache: "no-store"
      });
      if (res.status === 503) {
        // Temporary database/service outage: preserve existing client state without treating as logout
        return (typeof window !== "undefined" && window.currentUser) ? window.currentUser : null;
      }
      const data = await res.json().catch(() => null);
      if (res.ok && data && data.authenticated && data.user) {
        if (typeof window !== "undefined") {
          window.currentUser = data.user;
        }
        return data.user;
      }
      if (!res.ok) {
        return (typeof window !== "undefined" && window.currentUser) ? window.currentUser : null;
      }
    } catch (_) {
      // Network outage: do not clear state or treat as explicit logout
      return (typeof window !== "undefined" && window.currentUser) ? window.currentUser : null;
    }
    try {
      sessionStorage.removeItem("portalAuthToken");
      sessionStorage.removeItem("portalUser");
      localStorage.removeItem("portalAuthToken");
    } catch (_) {}
    if (typeof window !== "undefined") {
      window.currentUser = null;
    }
    return null;
  }

  async function loginUser(role, username, password) {
    const url = `${getApiBase()}/api/auth/login`;
    const res = await fetch(url, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role, username, password })
    });

    const data = await res.json().catch(() => ({}));

    if (res.ok && data.success && data.user) {
      // Clear any legacy token stored in Web Storage; session lives in HttpOnly cookie
      try {
        sessionStorage.removeItem("portalAuthToken");
        sessionStorage.removeItem("portalUser");
        localStorage.removeItem("portalAuthToken");
      } catch (_) {}
      if (typeof window !== "undefined") {
        window.currentUser = data.user;
      }
      return { success: true, user: data.user };
    }

    return {
      success: false,
      status: res.status,
      message: data.message || (res.status === 429 ? "Too many attempts. Please try again later." : "Invalid credentials.")
    };
  }

  async function logoutUser(options = {}) {
    const { skipNavigate = false } = options || {};
    try {
      await fetch(`${getApiBase()}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" }
      }).catch(() => {});
    } catch (_) {}

    try {
      sessionStorage.removeItem("portalAuthToken");
      sessionStorage.removeItem("portalUser");
      localStorage.removeItem("portalAuthToken");
    } catch (_) {}

    if (typeof window !== "undefined") {
      window.currentUser = null;
      if (!skipNavigate && typeof window.navigate === "function") {
        window.navigate("home");
      }
    }
  }

  return {
    restoreSessionUser,
    loginUser,
    logoutUser
  };
});
