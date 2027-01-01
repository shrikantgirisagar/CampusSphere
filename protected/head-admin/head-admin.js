/* ============================================================================
   CampusSphere — Protected Head Admin Portal Controller (HAP-3 + HAP-4)
   - Integrates verified existing backend APIs strictly via credentials: "include"
   - Zero client-side auth trust / zero Web Storage tokens / zero innerHTML interpolation
   - Explicit confirmation dialog required for every mutating governance action
   - Safe HTTP 503 outage handling preserving session cookie with retry option
   ============================================================================ */

(function () {
  "use strict";

  // --------------------------------------------------------------------------
  // DOM References
  // --------------------------------------------------------------------------
  const shell = document.getElementById("haShell");
  const mainCol = document.getElementById("haMainCol");
  const outageGate = document.getElementById("haOutageGate");
  const outageMessage = document.getElementById("haOutageMessage");
  const retryBtn = document.getElementById("haRetryBtn");
  const deniedGate = document.getElementById("haDeniedGate");
  const deniedMessage = document.getElementById("haDeniedMessage");
  const statusBanner = document.getElementById("haStatusBanner");
  const toastRegion = document.getElementById("haToastRegion");

  const sidebar = document.getElementById("haSidebar");
  const sidebarBackdrop = document.getElementById("haSidebarBackdrop");
  const menuToggle = document.getElementById("haMenuToggle");
  const closeDrawerBtn = document.getElementById("haCloseDrawerBtn");
  const navContainer = document.getElementById("haNav");

  const userNameEl = document.getElementById("haUserName");
  const userMetaEl = document.getElementById("haUserMeta");
  const logoutBtn = document.getElementById("haLogoutBtn");
  const topLogoutBtn = document.getElementById("haTopLogoutBtn");
  const refreshBtn = document.getElementById("haRefreshBtn");

  const sectionKickerEl = document.getElementById("haSectionKicker");
  const pageTitleEl = document.getElementById("haPageTitle");
  const pageSubtitleEl = document.getElementById("haPageSubtitle");
  const mountEl = document.getElementById("haModuleMount");

  const modalBackdrop = document.getElementById("haModalBackdrop");
  const modalDialog = document.getElementById("haModalDialog");
  const modalTitle = document.getElementById("haModalTitle");
  const modalDesc = document.getElementById("haModalDesc");
  const modalBody = document.getElementById("haModalBody");
  const modalFeedback = document.getElementById("haModalFeedback");
  const modalCloseBtn = document.getElementById("haModalCloseBtn");
  const modalCancelBtn = document.getElementById("haModalCancelBtn");
  const modalExtraBtn = document.getElementById("haModalExtraBtn");
  const modalConfirmBtn = document.getElementById("haModalConfirmBtn");

  // --------------------------------------------------------------------------
  // State
  // --------------------------------------------------------------------------
  const SECTION_META = {
    overview: {
      kicker: "CampusSphere Head Admin Workspace",
      title: "Overview",
      subtitle: "Live institutional governance summary composed from existing verified APIs."
    },
    advancement: {
      kicker: "Head Admin Exclusive",
      title: "Advancement & Batch Preview",
      subtitle: "Review pending semester advancement requests, generate read-only previews, and execute confirmed batches."
    },
    batches: {
      kicker: "Head Admin Exclusive",
      title: "Executed Batch History",
      subtitle: "Inspect executed progression and auto-graduation batch audit records."
    },
    placement: {
      kicker: "Head Admin Exclusive",
      title: "Placement Reconciliation",
      subtitle: "Inspect student placement alignment, lifecycle history, and approve explicit reconciliations."
    },
    graduation: {
      kicker: "Lifecycle Governance",
      title: "Graduated Students",
      subtitle: "Browse graduated accounts and perform confirmed graduation corrections or lifecycle transitions."
    },
    admins: {
      kicker: "Access Governance",
      title: "Admin Accounts & Security",
      subtitle: "Review administrator accounts, manage non-self accounts, and monitor database readiness."
    },
    "academic-years": {
      kicker: "Shared Admin Capability",
      title: "Academic Years & Cycles",
      subtitle: "View configured academic years and execute confirmed activation, completion, or archival transitions."
    }
  };

  let verifiedUser = null;
  let activeSection = "overview";
  let isLoggingOut = false;
  let isModalBusy = false;
  let lastModalTrigger = null;
  let activeModalConfirmFn = null;
  let activeModalExtraFn = null;
  let activeModalConfirmLabel = "Confirm";
  let activeModalConfirmReadyFn = null;
  let navSeq = 0;
  let previewSeq = 0;
  let batchDetailSeq = 0;
  let placementDetailSeq = 0;

  const state = {
    overview: { loading: false, errors: [], pendingGroups: null, batches: null, academicYears: null, allUsers: null, graduated: null, diagnostics: null },
    advancement: { loadingGroups: false, groupsError: "", groups: [], selectedSemester: "", targetYear: "", previewLoading: false, previewError: "", preview: null, manuallyExcludedIds: [], filter: "all", search: "" },
    batches: { loading: false, error: "", items: [], detailLoading: false, detailError: "", detail: null },
    placement: { loadingUsers: false, usersError: "", students: [], search: "", filter: "all", selectedUsername: "", detailLoading: false, detailError: "", placement: null, lifecycle: null, ledger: [] },
    graduation: { loading: false, error: "", items: [], search: "" },
    admins: { loading: false, error: "", items: [], diagnostics: null, diagError: "" },
    academicYears: { loading: false, error: "", items: [], active: null }
  };

  // --------------------------------------------------------------------------
  // Safe DOM Helpers (Zero innerHTML interpolation)
  // --------------------------------------------------------------------------
  function restoreSearchFocus(searchAttr, cursorStart, cursorEnd) {
    if (!mountEl) return;
    const input = mountEl.querySelector(`[data-search-key="${searchAttr}"]`);
    if (input) {
      input.focus();
      try {
        input.setSelectionRange(cursorStart, cursorEnd);
      } catch (_) {}
    }
  }

  function clearEl(el) {
    if (!el) return;
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function h(tag, props, children) {
    const el = document.createElement(tag);
    if (props) {
      for (const [key, val] of Object.entries(props)) {
        if (val === undefined || val === null || val === false) continue;
        if (key === "className") el.className = val;
        else if (key === "text") el.textContent = String(val);
        else if (key === "htmlFor") el.htmlFor = String(val);
        else if (key === "checked") el.checked = Boolean(val);
        else if (key === "disabled") el.disabled = Boolean(val);
        else if (key === "required") el.required = Boolean(val);
        else if (key === "value") el.value = String(val);
        else if (key.startsWith("on") && typeof val === "function") el.addEventListener(key.slice(2).toLowerCase(), val);
        else el.setAttribute(key, String(val));
      }
    }
    if (Array.isArray(children)) {
      for (const child of children) {
        if (child === null || child === undefined || child === false) continue;
        el.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
      }
    } else if (typeof children === "string") {
      el.appendChild(document.createTextNode(children));
    }
    return el;
  }

  function formatDate(val) {
    if (!val) return "—";
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
  }

  function badge(label, tone) {
    return h("span", { className: `hap-badge hap-badge-${tone || "neutral"}`, text: label });
  }

  function callout(text, tone) {
    const props = { className: `hap-callout${tone ? ` hap-callout-${tone}` : ""}`, text };
    if (tone === "error") props.role = "alert";
    else if (tone === "warn" || tone === "success") props.role = "status";
    return h("div", props);
  }

  function calloutWithRetry(text, tone, onRetry, retryLabel) {
    const props = { className: `hap-callout hap-callout-with-action${tone ? ` hap-callout-${tone}` : ""}` };
    if (tone === "error") props.role = "alert";
    else if (tone === "warn") props.role = "status";
    return h("div", props, [
      h("span", { className: "hap-callout-text", text }),
      h("button", {
        type: "button",
        className: "hap-btn-secondary hap-btn-sm",
        text: retryLabel || "Retry",
        onClick: onRetry
      })
    ]);
  }

  function toast(msg, tone) {
    if (!toastRegion) return;
    const item = h("div", {
      className: `hap-toast${tone ? ` hap-toast-${tone}` : ""}`,
      role: "status",
      text: msg
    });
    toastRegion.appendChild(item);
    window.setTimeout(() => {
      if (item.parentNode === toastRegion) toastRegion.removeChild(item);
    }, 4500);
  }

  function showOnly(targetEl) {
    if (shell) shell.hidden = targetEl !== shell;
    if (outageGate) outageGate.hidden = targetEl !== outageGate;
    if (deniedGate) deniedGate.hidden = targetEl !== deniedGate;
  }

  function showOutage(msg) {
    if (outageMessage) {
      outageMessage.textContent =
        msg ||
        "We could not verify your Head Admin session because the authentication or database service is temporarily unavailable. Your session has not been cleared.";
    }
    showOnly(outageGate);
  }

  function showDenied(msg) {
    if (deniedMessage) {
      deniedMessage.textContent =
        msg || "Your current session is not authorized to access the CampusSphere Head Admin Portal.";
    }
    showOnly(deniedGate);
  }

  function setStatusBanner(msg) {
    if (!statusBanner) return;
    if (!msg) {
      statusBanner.textContent = "";
      statusBanner.hidden = true;
      return;
    }
    statusBanner.textContent = msg;
    statusBanner.hidden = false;
  }

  function clearLegacyStorageTokens() {
    try {
      sessionStorage.removeItem("portalAuthToken");
      sessionStorage.removeItem("portalUser");
      localStorage.removeItem("portalAuthToken");
    } catch (_) {}
  }

  // --------------------------------------------------------------------------
  // Authenticated API Helper
  // --------------------------------------------------------------------------
  async function apiFetch(url, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    const headers = { ...(options.headers || {}) };
    if (options.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    let response;
    try {
      response = await fetch(url, {
        ...options,
        method,
        credentials: "include",
        cache: "no-store",
        headers
      });
    } catch (_) {
      return { ok: false, status: 0, networkError: true, data: null, message: "Network error: unable to reach the server." };
    }

    let data = null;
    try {
      data = await response.json();
    } catch (_) {
      data = null;
    }

    if (response.status === 401) {
      window.location.replace("/head-admin/login");
      return { ok: false, status: 401, data, message: (data && data.message) || "Session expired." };
    }

    return {
      ok: response.ok && (!data || data.success !== false),
      status: response.status,
      data,
      message: (data && data.message) || (response.status === 503 ? "Service temporarily unavailable." : `Request failed (HTTP ${response.status}).`)
    };
  }

  // --------------------------------------------------------------------------
  // Accessible Modal Dialog Helper
  // --------------------------------------------------------------------------
  function getFocusableElements(container) {
    if (!container) return [];
    const selector = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(container.querySelectorAll(selector)).filter((el) => {
      if (el.hidden || el.closest("[hidden]")) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 || rect.height > 0;
    });
  }

  function setModalBusy(busy) {
    isModalBusy = busy;
    if (modalCloseBtn) modalCloseBtn.disabled = busy;
    if (modalCancelBtn) modalCancelBtn.disabled = busy;
    if (modalExtraBtn && !modalExtraBtn.hidden) modalExtraBtn.disabled = busy;
    if (modalConfirmBtn) {
      if (busy) {
        modalConfirmBtn.disabled = true;
        modalConfirmBtn.textContent = "Processing...";
      } else {
        modalConfirmBtn.textContent = activeModalConfirmLabel;
        syncModalConfirmState();
      }
    }
  }

  function syncModalConfirmState() {
    if (!modalConfirmBtn || isModalBusy) return;
    modalConfirmBtn.disabled = typeof activeModalConfirmReadyFn === "function"
      ? !activeModalConfirmReadyFn()
      : false;
  }

  function closeModal(force = false) {
    if (!modalBackdrop || (isModalBusy && !force)) return;
    isModalBusy = false;
    modalBackdrop.hidden = true;
    if (shell) {
      shell.inert = false;
      shell.removeAttribute("aria-hidden");
    }
    clearEl(modalBody);
    if (modalFeedback) {
      modalFeedback.textContent = "";
      modalFeedback.hidden = true;
    }
    if (modalExtraBtn) {
      modalExtraBtn.hidden = true;
      modalExtraBtn.textContent = "";
      modalExtraBtn.disabled = false;
    }
    if (modalConfirmBtn) {
      modalConfirmBtn.disabled = false;
      modalConfirmBtn.textContent = "Confirm";
      modalConfirmBtn.className = "hap-btn-primary";
    }
    if (modalCancelBtn) modalCancelBtn.disabled = false;
    if (modalCloseBtn) modalCloseBtn.disabled = false;
    activeModalConfirmFn = null;
    activeModalExtraFn = null;
    activeModalConfirmReadyFn = null;
    activeModalConfirmLabel = "Confirm";
    const trigger = lastModalTrigger;
    lastModalTrigger = null;
    if (trigger && document.contains(trigger) && typeof trigger.focus === "function") {
      trigger.focus();
    }
  }

  function showModalFeedback(msg) {
    if (!modalFeedback) return;
    modalFeedback.textContent = msg;
    modalFeedback.hidden = !msg;
  }

  function openModal({ title, description, bodyNodes, confirmLabel, confirmTone, onConfirm, isConfirmReady, extraLabel, onExtra, triggerEl }) {
    lastModalTrigger = triggerEl || document.activeElement;
    isModalBusy = false;
    activeModalConfirmLabel = confirmLabel || "Confirm";
    activeModalConfirmReadyFn = typeof isConfirmReady === "function" ? isConfirmReady : null;
    if (modalTitle) modalTitle.textContent = title || "Confirm Action";
    if (modalDesc) modalDesc.textContent = description || "";
    clearEl(modalBody);
    if (Array.isArray(bodyNodes)) {
      for (const n of bodyNodes) {
        if (n) modalBody.appendChild(n);
      }
    }
    if (modalFeedback) {
      modalFeedback.textContent = "";
      modalFeedback.hidden = true;
    }
    if (modalCloseBtn) modalCloseBtn.disabled = false;
    if (modalCancelBtn) modalCancelBtn.disabled = false;
    if (modalConfirmBtn) {
      modalConfirmBtn.textContent = activeModalConfirmLabel;
      modalConfirmBtn.className =
        confirmTone === "danger" ? "hap-btn-danger" : (confirmTone === "warn" ? "hap-btn-warn" : "hap-btn-primary");
      syncModalConfirmState();
    }
    if (modalExtraBtn) {
      if (extraLabel && typeof onExtra === "function") {
        modalExtraBtn.textContent = extraLabel;
        modalExtraBtn.hidden = false;
        modalExtraBtn.disabled = false;
        activeModalExtraFn = onExtra;
      } else {
        modalExtraBtn.hidden = true;
        activeModalExtraFn = null;
      }
    }
    activeModalConfirmFn = onConfirm;
    if (modalBackdrop) modalBackdrop.hidden = false;
    if (shell) {
      shell.inert = true;
      shell.setAttribute("aria-hidden", "true");
    }
    const bodyFocusable = getFocusableElements(modalBody);
    if (bodyFocusable.length > 0) bodyFocusable[0].focus();
    else if (modalCloseBtn) modalCloseBtn.focus();
  }

  // --------------------------------------------------------------------------
  // Drawer & Navigation
  // --------------------------------------------------------------------------
  function getSectionFromHash() {
    const raw = String(window.location.hash || "").replace(/^#/, "").trim();
    return raw && SECTION_META[raw] ? raw : null;
  }

  function setDrawerOpen(open, { restoreFocus = false } = {}) {
    if (!sidebar || !sidebarBackdrop || !menuToggle) return;
    const isMobileViewport = window.innerWidth <= 900;
    const shouldOpen = Boolean(open) && isMobileViewport;
    sidebar.classList.toggle("is-open", shouldOpen);
    sidebarBackdrop.hidden = !shouldOpen;
    if (mainCol) {
      mainCol.inert = shouldOpen;
      if (shouldOpen) mainCol.setAttribute("aria-hidden", "true");
      else mainCol.removeAttribute("aria-hidden");
    }
    menuToggle.setAttribute("aria-expanded", String(shouldOpen));
    menuToggle.setAttribute("aria-label", shouldOpen ? "Close navigation menu" : "Open navigation menu");
    if (shouldOpen && closeDrawerBtn) closeDrawerBtn.focus();
    else if (!shouldOpen && restoreFocus && menuToggle && typeof menuToggle.focus === "function") menuToggle.focus();
  }

  function updateNavUi() {
    const meta = SECTION_META[activeSection] || SECTION_META.overview;
    if (sectionKickerEl) sectionKickerEl.textContent = meta.kicker;
    if (pageTitleEl) pageTitleEl.textContent = meta.title;
    if (pageSubtitleEl) pageSubtitleEl.textContent = meta.subtitle;
    if (navContainer) {
      navContainer.querySelectorAll(".hap-nav-item").forEach(btn => {
        const isAct = btn.getAttribute("data-section") === activeSection;
        btn.classList.toggle("is-active", isAct);
        if (isAct) btn.setAttribute("aria-current", "page");
        else btn.removeAttribute("aria-current");
      });
    }
  }

  async function navigate(section, { forceRefresh = false, fromPopState = false } = {}) {
    if (!SECTION_META[section]) return;
    const seq = ++navSeq;
    activeSection = section;
    if (!fromPopState) {
      const targetHash = `#${section}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ section }, "", targetHash);
      }
    }
    setDrawerOpen(false);
    setStatusBanner("");
    updateNavUi();

    if (section === "overview") await loadOverview(seq);
    else if (section === "advancement") await loadAdvancement(forceRefresh, seq);
    else if (section === "batches") await loadBatches(seq);
    else if (section === "placement") await loadPlacementUsers(forceRefresh, seq);
    else if (section === "graduation") await loadGraduation(seq);
    else if (section === "admins") await loadAdmins(seq);
    else if (section === "academic-years") await loadAcademicYears(seq);
  }

  // --------------------------------------------------------------------------
  // Session Verification & Logout
  // --------------------------------------------------------------------------
  async function verifySession() {
    setStatusBanner("");
    let res;
    try {
      res = await fetch("/api/auth/session", {
        method: "GET",
        credentials: "include",
        cache: "no-store"
      });
    } catch (_) {
      showOutage("Unable to reach the authentication service right now. Please check your connection and retry. Your session has not been cleared.");
      return;
    }

    if (res.status === 503 || res.status >= 500) {
      showOutage("The database or authentication service is temporarily unavailable (HTTP 503). Your session has not been cleared.");
      return;
    }
    if (res.status === 401) {
      window.location.replace("/head-admin/login");
      return;
    }
    if (res.status === 403) {
      showDenied("Your current session is not authorized to access the CampusSphere Head Admin Portal.");
      return;
    }
    if (!res.ok) {
      showOutage("Received an unexpected response while verifying your session. Please retry. Your session has not been cleared.");
      return;
    }

    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      showOutage("Received an unreadable response from the authentication service. Please retry. Your session has not been cleared.");
      return;
    }

    if (!data || !data.authenticated || !data.user) {
      window.location.replace("/head-admin/login");
      return;
    }
    if (data.user.role !== "admin" || data.user.isHeadAdmin !== true || data.isHeadAdmin !== true) {
      showDenied("Access restricted: Only active, designated Head Admin accounts can access this portal.");
      return;
    }

    clearLegacyStorageTokens();
    verifiedUser = data.user;
    const displayName =
      typeof verifiedUser.name === "string" && verifiedUser.name.trim()
        ? verifiedUser.name.trim()
        : verifiedUser.username;
    if (userNameEl) userNameEl.textContent = displayName;
    if (userMetaEl) userMetaEl.textContent = "Designated Head Admin";
    showOnly(shell);
    const initialSection = getSectionFromHash() || activeSection;
    await navigate(initialSection, { forceRefresh: true, fromPopState: true });
    if (!getSectionFromHash()) {
      window.history.replaceState({ section: initialSection }, "", `#${initialSection}`);
    }
  }

  async function handleLogout() {
    if (isLoggingOut) return;
    isLoggingOut = true;
    setStatusBanner("");
    if (logoutBtn) logoutBtn.disabled = true;
    if (topLogoutBtn) topLogoutBtn.disabled = true;
    try {
      if (window.CampusSphereAuth && typeof window.CampusSphereAuth.logoutUser === "function") {
        await window.CampusSphereAuth.logoutUser({ skipNavigate: true });
      } else {
        const res = await fetch("/api/auth/logout", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" }
        });
        if (!res.ok && res.status !== 401) {
          throw new Error("Logout failed");
        }
      }
    } catch (_) {
      setStatusBanner("Unable to complete sign-out right now. Please try again.");
      isLoggingOut = false;
      if (logoutBtn) logoutBtn.disabled = false;
      if (topLogoutBtn) topLogoutBtn.disabled = false;
      return;
    }
    clearLegacyStorageTokens();
    verifiedUser = null;
    window.location.replace("/head-admin/login");
  }

  // --------------------------------------------------------------------------
  // MODULE 1: Overview Dashboard (Live Composition — Zero Fabricated Numbers)
  // --------------------------------------------------------------------------
  async function loadOverview(seq = navSeq) {
    state.overview.loading = true;
    state.overview.errors = [];
    renderOverview();

    const [pendingRes, batchRes, yearRes, usersRes, gradRes, diagRes] = await Promise.all([
      apiFetch("/api/admin/progression/requests/pending"),
      apiFetch("/api/admin/progression/batches?limit=5"),
      apiFetch("/api/academic-years"),
      apiFetch("/api/users/public?status=all"),
      apiFetch("/api/users/public?status=graduated"),
      apiFetch("/api/admin/diagnostics/database")
    ]);

    if (seq !== navSeq || pendingRes.status === 401 || batchRes.status === 401) return;

    const errs = [];
    state.overview.pendingGroups = pendingRes.ok ? (pendingRes.data.groups || []) : null;
    if (!pendingRes.ok) errs.push(`Pending requests unavailable: ${pendingRes.message}`);

    state.overview.batches = batchRes.ok ? (batchRes.data.items || []) : null;
    if (!batchRes.ok) errs.push(`Batch history unavailable: ${batchRes.message}`);

    state.overview.academicYears = yearRes.ok ? (yearRes.data.academicYears || []) : null;
    if (!yearRes.ok) errs.push(`Academic years unavailable: ${yearRes.message}`);

    state.overview.allUsers = usersRes.ok ? (usersRes.data.users || []) : null;
    if (!usersRes.ok) errs.push(`User directory unavailable: ${usersRes.message}`);

    state.overview.graduated = gradRes.ok ? (gradRes.data.users || []) : null;
    if (!gradRes.ok) errs.push(`Graduated list unavailable: ${gradRes.message}`);

    state.overview.diagnostics = diagRes.ok ? diagRes.data : null;
    if (!diagRes.ok) errs.push(`Database diagnostics unavailable: ${diagRes.message}`);

    state.overview.errors = errs;
    state.overview.loading = false;
    renderOverview();
  }

  function renderOverview() {
    if (activeSection !== "overview") return;
    clearEl(mountEl);

    if (state.overview.loading) {
      mountEl.appendChild(h("div", { className: "hap-loading-card", text: "Loading live governance overview..." }));
      return;
    }

    if (state.overview.errors.length > 0) {
      mountEl.appendChild(calloutWithRetry(state.overview.errors.join(" • "), "warn", () => loadOverview(navSeq)));
    }

    const pendingTotal = Array.isArray(state.overview.pendingGroups)
      ? state.overview.pendingGroups.reduce((sum, g) => sum + Number(g.pendingCount || 0), 0)
      : null;

    const activeYear = Array.isArray(state.overview.academicYears)
      ? state.overview.academicYears.find(y => String(y.status || "").toLowerCase() === "active")
      : null;

    const allUsers = Array.isArray(state.overview.allUsers) ? state.overview.allUsers : null;
    const adminCount = allUsers ? allUsers.filter(u => u.role === "admin").length : null;
    const headAdminCount = allUsers ? allUsers.filter(u => u.role === "admin" && u.isHeadAdmin === true).length : null;
    const pendingReviewCount = allUsers
      ? allUsers.filter(u => u.role === "student" && String(u.status || "active").toLowerCase() === "active" && u.placementState !== "aligned").length
      : null;
    const gradCount = Array.isArray(state.overview.graduated) ? state.overview.graduated.length : null;

    const kpis = h("section", { className: "hap-kpi-grid", "aria-label": "Key governance metrics" }, [
      h("article", { className: "hap-kpi-card" }, [
        h("span", { className: "hap-kpi-label", text: "Pending Advancement Requests" }),
        h("strong", { className: "hap-kpi-value", text: pendingTotal === null ? "—" : String(pendingTotal) }),
        h("span", {
          className: "hap-kpi-note",
          text: pendingTotal === null ? "Data unavailable" : `${state.overview.pendingGroups.length} semester group(s)`
        })
      ]),
      h("article", { className: "hap-kpi-card" }, [
        h("span", { className: "hap-kpi-label", text: "Active Academic Year" }),
        h("strong", { className: "hap-kpi-value", text: activeYear ? activeYear.yearCode : (state.overview.academicYears ? "None" : "—") }),
        h("span", {
          className: "hap-kpi-note",
          text: activeYear ? (activeYear.title || "Configured active cycle") : (state.overview.academicYears ? "No active year set" : "Data unavailable")
        })
      ]),
      h("article", { className: "hap-kpi-card" }, [
        h("span", { className: "hap-kpi-label", text: "Placements Needing Review" }),
        h("strong", { className: "hap-kpi-value", text: pendingReviewCount === null ? "—" : String(pendingReviewCount) }),
        h("span", {
          className: "hap-kpi-note",
          text: pendingReviewCount === null ? "Data unavailable" : "Active students not aligned"
        })
      ]),
      h("article", { className: "hap-kpi-card" }, [
        h("span", { className: "hap-kpi-label", text: "Graduated Students" }),
        h("strong", { className: "hap-kpi-value", text: gradCount === null ? "—" : String(gradCount) }),
        h("span", { className: "hap-kpi-note", text: gradCount === null ? "Data unavailable" : "Archive records" })
      ]),
      h("article", { className: "hap-kpi-card" }, [
        h("span", { className: "hap-kpi-label", text: "Admin Accounts" }),
        h("strong", { className: "hap-kpi-value", text: adminCount === null ? "—" : String(adminCount) }),
        h("span", {
          className: "hap-kpi-note",
          text: adminCount === null ? "Data unavailable" : `${headAdminCount} designated Head Admin`
        })
      ]),
      h("article", { className: "hap-kpi-card" }, [
        h("span", { className: "hap-kpi-label", text: "Database Readiness" }),
        h("strong", {
          className: "hap-kpi-value",
          text: state.overview.diagnostics ? (state.overview.diagnostics.ready ? "Ready" : "Check") : "—"
        }),
        h("span", {
          className: "hap-kpi-note",
          text: state.overview.diagnostics
            ? `Indexes: ${state.overview.diagnostics.indexStatus || "unknown"}`
            : "Data unavailable"
        })
      ])
    ]);
    mountEl.appendChild(kpis);

    const batchesPanel = h("section", { className: "hap-panel" }, [
      h("div", { className: "hap-panel-head" }, [
        h("h2", { text: "Recent Progression Batches" }),
        h("button", { type: "button", className: "hap-btn-secondary hap-btn-sm", text: "Open Batch History", onClick: () => navigate("batches") })
      ])
    ]);
    if (state.overview.batches === null) {
      batchesPanel.appendChild(callout("Recent batches could not be retrieved.", "warn"));
    } else if (state.overview.batches.length === 0) {
      batchesPanel.appendChild(h("div", { className: "hap-empty-state", text: "No progression or auto-graduation batches have been executed yet." }));
    } else {
      const tbody = h("tbody");
      for (const b of state.overview.batches) {
        tbody.appendChild(h("tr", null, [
          h("td", null, [h("code", { text: b.batchId || "—" })]),
          h("td", { text: `${b.sourceSemester || "—"} → ${b.isGraduationBatch ? "Graduated" : (b.targetSemester || "—")}` }),
          h("td", null, [badge(b.status || "unknown", b.status === "completed" ? "good" : "warn")]),
          h("td", { text: `${Number(b.processedCount || 0)} adv / ${Number(b.excludedCount || 0)} excl` })
        ]));
      }
      batchesPanel.appendChild(h("div", { className: "hap-table-wrap" }, [
        h("table", { className: "hap-table hap-table-compact" }, [
          h("thead", null, [h("tr", null, [h("th", { text: "Batch ID" }), h("th", { text: "Transition" }), h("th", { text: "Status" }), h("th", { text: "Outcome" })])]),
          tbody
        ])
      ]));
    }

    const actionsPanel = h("section", { className: "hap-panel" }, [
      h("div", { className: "hap-panel-head" }, [h("h2", { text: "Governance Quick Actions" })]),
      h("div", { className: "hap-row-actions" }, [
        h("button", { type: "button", className: "hap-btn-primary", text: "Review Advancement Queue", onClick: () => navigate("advancement") }),
        h("button", { type: "button", className: "hap-btn-secondary", text: "Reconcile Placements", onClick: () => navigate("placement") }),
        h("button", { type: "button", className: "hap-btn-secondary", text: "Graduated Registry", onClick: () => navigate("graduation") }),
        h("button", { type: "button", className: "hap-btn-secondary", text: "Admin Accounts", onClick: () => navigate("admins") }),
        h("button", { type: "button", className: "hap-btn-secondary", text: "Academic Years", onClick: () => navigate("academic-years") })
      ])
    ]);

    mountEl.appendChild(batchesPanel);
    mountEl.appendChild(actionsPanel);
  }

  // --------------------------------------------------------------------------
  // MODULE 2: Advancement Queue, Read-Only Batch Preview & Confirmed Execute
  // --------------------------------------------------------------------------
  function generateOperationId(sem) {
    const slug = String(sem || "batch").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    const rand = Math.random().toString(36).slice(2, 10);
    return `hap_${slug}_${Date.now()}_${rand}`;
  }

  async function loadAdvancement(reloadPreview = false, seq = navSeq) {
    state.advancement.loadingGroups = true;
    state.advancement.groupsError = "";
    renderAdvancement();

    const res = await apiFetch("/api/admin/progression/requests/pending");
    if (seq !== navSeq || res.status === 401) return;
    state.advancement.loadingGroups = false;
    if (!res.ok) {
      state.advancement.groups = [];
      state.advancement.groupsError = res.message;
      renderAdvancement();
      return;
    }
    state.advancement.groups = Array.isArray(res.data.groups) ? res.data.groups : [];
    if (state.advancement.selectedSemester && !state.advancement.groups.some(g => g.currentSemester === state.advancement.selectedSemester)) {
      state.advancement.selectedSemester = "";
      state.advancement.preview = null;
      state.advancement.manuallyExcludedIds = [];
    }
    renderAdvancement();

    if (reloadPreview && state.advancement.selectedSemester) {
      await runBatchPreview(state.advancement.selectedSemester, state.advancement.targetYear);
    }
  }

  async function runBatchPreview(sourceSemester, targetAcademicYear = "") {
    const reqSeq = ++previewSeq;
    const activeNav = navSeq;
    state.advancement.selectedSemester = sourceSemester;
    state.advancement.targetYear = targetAcademicYear || "";
    state.advancement.previewLoading = true;
    state.advancement.previewError = "";
    state.advancement.manuallyExcludedIds = [];
    state.advancement.filter = "all";
    renderAdvancement();

    const payload = { sourceSemester };
    if (targetAcademicYear) payload.targetAcademicYear = targetAcademicYear;

    const res = await apiFetch("/api/admin/progression/batches/preview", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    if (reqSeq !== previewSeq || activeNav !== navSeq || res.status === 401) return;
    state.advancement.previewLoading = false;
    if (!res.ok) {
      state.advancement.preview = null;
      state.advancement.previewError = res.message;
    } else {
      state.advancement.preview = res.data.preview || null;
    }
    renderAdvancement();
  }

  function getPreviewSelection(preview) {
    const eligible = Array.isArray(preview.eligibleStudents) ? preview.eligibleStudents : [];
    const autoExcl = Array.isArray(preview.excludedStudents) ? preview.excludedStudents : [];
    const manualSet = new Set(state.advancement.manuallyExcludedIds);
    const selected = eligible.filter(s => !manualSet.has(s.studentId));
    const manualExcl = eligible.filter(s => manualSet.has(s.studentId));
    return {
      eligible,
      selected,
      manualExcl,
      autoExcl,
      excludedStudentIds: manualExcl.map(s => s.studentId),
      expectedEligibleStudentIds: eligible.map(s => s.studentId)
    };
  }

  function openExecuteBatchDialog(triggerEl) {
    const preview = state.advancement.preview;
    if (!preview || !preview.transitionReady) return;
    const sel = getPreviewSelection(preview);
    if (sel.selected.length === 0) {
      toast("At least one eligible student must remain selected.", "warn");
      return;
    }

    const opId = generateOperationId(preview.currentSemester);
    const dest = preview.isGraduationBatch ? "Graduated (Alumni)" : `${preview.targetCourseYear || ""} ${preview.targetSemester || ""}`.trim();

    const summary = h("div", { className: "hap-modal-summary" }, [
      h("div", { text: `Source Semester: ${preview.currentSemester || "—"}` }),
      h("div", { text: `Target: ${dest || "—"}` }),
      h("div", { text: `Target Academic Year: ${preview.targetAcademicYear || "—"}` }),
      h("div", { text: `Selected for ${preview.isGraduationBatch ? "Graduation" : "Advancement"}: ${sel.selected.length}` }),
      h("div", { text: `Manually Excluded (stay pending): ${sel.manualExcl.length}` }),
      h("div", { text: `Automatically Ineligible: ${sel.autoExcl.length}` }),
      h("div", { text: `Operation Key: ${opId}` })
    ]);

    const checkbox = h("input", {
      type: "checkbox",
      id: "haConfirmBatchCheck",
      "aria-required": "true",
      onChange: syncModalConfirmState
    });
    const confirmRow = h("label", { className: "hap-modal-check", htmlFor: "haConfirmBatchCheck" }, [
      checkbox,
      h("span", {
        text: preview.isGraduationBatch
          ? `I confirm graduating ${sel.selected.length} verified Semester 6 student(s) and recording this batch permanently.`
          : `I confirm advancing ${sel.selected.length} verified student(s) to ${dest} and recording this batch permanently.`
      })
    ]);

    openModal({
      title: preview.isGraduationBatch ? "Confirm Auto-Graduation Batch" : "Confirm Advancement Batch",
      description: "Review the preview counts carefully. This action updates official student records atomically.",
      bodyNodes: [
        summary,
        callout("Excluded students remain unchanged and their requests stay pending where eligible.", "warn"),
        confirmRow
      ],
      confirmLabel: preview.isGraduationBatch ? "Execute Auto-Graduation" : "Execute Advancement Batch",
      confirmTone: "warn",
      triggerEl,
      isConfirmReady: () => checkbox.checked,
      extraLabel: "Verify Batch Status",
      onExtra: async () => {
        const chk = await apiFetch(`/api/admin/progression/batches/${encodeURIComponent(opId)}`);
        if (chk.ok && chk.data && chk.data.batch) {
          closeModal(true);
          toast(`Batch ${chk.data.batch.batchId} is confirmed complete.`, "success");
          state.advancement.preview = null;
          state.advancement.selectedSemester = "";
          await loadAdvancement(false);
        } else {
          showModalFeedback(chk.status === 404 ? "Batch has not completed yet. Safe to retry with the same key." : chk.message);
        }
      },
      onConfirm: async () => {
        if (!checkbox.checked) {
          showModalFeedback("Please check the confirmation checkbox before executing.");
          return false;
        }
        const payload = {
          sourceSemester: preview.currentSemester,
          operationId: opId,
          excludedStudentIds: sel.excludedStudentIds,
          expectedEligibleStudentIds: sel.expectedEligibleStudentIds
        };
        if (preview.targetAcademicYear) payload.targetAcademicYear = preview.targetAcademicYear;

        const res = await apiFetch("/api/admin/progression/batches/execute", {
          method: "POST",
          headers: { "X-Idempotency-Key": opId },
          body: JSON.stringify(payload)
        });
        if (res.networkError || (res.status >= 502 && res.status <= 504)) {
          showModalFeedback(`Connection interrupted (${res.status || "network"}). Use "Verify Batch Status" before retrying with Operation Key ${opId}.`);
          if (modalExtraBtn) modalExtraBtn.hidden = false;
          return false;
        }
        if (!res.ok) {
          showModalFeedback(res.message);
          if (res.data && res.data.code === "STALE_BATCH_PREVIEW") {
            await loadAdvancement(true);
          }
          return false;
        }
        const b = res.data.batch || {};
        toast(
          res.data.idempotentReplay
            ? `Idempotent replay: batch ${b.batchId} already completed.`
            : `Batch ${b.batchId} complete: ${Number(b.processedCount || 0)} processed, ${Number(b.excludedCount || 0)} excluded.`,
          "success"
        );
        state.advancement.selectedSemester = "";
        state.advancement.preview = null;
        state.advancement.manuallyExcludedIds = [];
        closeModal(true);
        await loadAdvancement(false);
        return true;
      }
    });
    if (modalExtraBtn) modalExtraBtn.hidden = true;
  }

  function renderAdvancement() {
    if (activeSection !== "advancement") return;
    clearEl(mountEl);

    const queuePanel = h("section", { className: "hap-panel" }, [
      h("div", { className: "hap-panel-head" }, [
        h("h2", { text: "Pending Advancement Queue" }),
        badge(`${state.advancement.groups.length} group(s)`, "info")
      ])
    ]);

    if (state.advancement.loadingGroups) {
      queuePanel.appendChild(h("div", { className: "hap-loading-card", text: "Loading pending advancement requests..." }));
    } else if (state.advancement.groupsError) {
      queuePanel.appendChild(calloutWithRetry(state.advancement.groupsError, "error", () => loadAdvancement(false, navSeq)));
    } else if (state.advancement.groups.length === 0) {
      queuePanel.appendChild(h("div", { className: "hap-empty-state", text: "No pending student advancement requests are waiting for review." }));
    } else {
      const grid = h("div", { className: "hap-group-grid" });
      for (const g of state.advancement.groups) {
        const dest = g.isGraduationBatch ? "Graduated (Alumni)" : `${g.targetCourseYear || ""} ${g.targetSemester || ""}`.trim();
        grid.appendChild(h("article", { className: "hap-group-card" }, [
          h("div", { className: "hap-group-head" }, [
            h("h3", { text: g.currentSemester || "Unknown Semester" }),
            badge(g.transitionReady ? "Ready to Preview" : "Blocked", g.transitionReady ? "good" : "warn")
          ]),
          h("ul", { className: "hap-meta-list" }, [
            h("li", { text: `Target: ${dest || "—"} (${g.targetAcademicYear || "No target year"})` }),
            h("li", { text: `Pending: ${Number(g.pendingCount || 0)} • Eligible: ${Number(g.eligibleCount || 0)} • Auto-Excluded: ${Number(g.excludedCount || 0)}` })
          ]),
          h("div", { className: "hap-row-actions" }, [
            h("button", {
              type: "button",
              className: state.advancement.selectedSemester === g.currentSemester ? "hap-btn-primary hap-btn-sm" : "hap-btn-secondary hap-btn-sm",
              text: state.advancement.selectedSemester === g.currentSemester ? "Refresh Preview" : "Generate Preview",
              onClick: () => runBatchPreview(g.currentSemester, g.targetAcademicYear || "")
            })
          ])
        ]));
      }
      queuePanel.appendChild(grid);
    }
    mountEl.appendChild(queuePanel);

    if (state.advancement.previewLoading) {
      mountEl.appendChild(h("div", { className: "hap-loading-card", text: "Generating read-only batch preview (no database writes)..." }));
      return;
    }
    if (state.advancement.previewError) {
      mountEl.appendChild(calloutWithRetry(state.advancement.previewError, "error", () => runBatchPreview(state.advancement.selectedSemester, state.advancement.targetYear)));
      return;
    }
    if (!state.advancement.preview) return;

    const preview = state.advancement.preview;
    const sel = getPreviewSelection(preview);
    const destLabel = preview.isGraduationBatch ? "Graduated (Alumni)" : `${preview.targetCourseYear || ""} ${preview.targetSemester || ""}`.trim();

    const previewPanel = h("section", { className: "hap-panel" }, [
      h("div", { className: "hap-panel-head" }, [
        h("div", null, [
          h("h2", { text: `Batch Preview: ${preview.currentSemester} → ${destLabel}` }),
          h("span", { className: "hap-cell-sub", text: `Preview only — zero database writes. Target AY: ${preview.targetAcademicYear || "—"}` })
        ]),
        h("button", {
          type: "button",
          className: "hap-btn-primary",
          disabled: !preview.transitionReady || sel.selected.length === 0,
          text: `${preview.isGraduationBatch ? "Approve Auto-Graduation" : "Approve Advancement"} (${sel.selected.length})`,
          onClick: (e) => openExecuteBatchDialog(e.currentTarget)
        })
      ])
    ]);

    if (!preview.transitionReady && preview.transitionError && preview.transitionError.message) {
      previewPanel.appendChild(callout(`Batch execution blocked: ${preview.transitionError.message}`, "error"));
    }

    previewPanel.appendChild(h("div", { className: "hap-kpi-grid hap-kpi-grid-4 hap-mb-14" }, [
      h("div", { className: "hap-kpi-card" }, [h("span", { className: "hap-kpi-label", text: "Total Eligible" }), h("strong", { className: "hap-kpi-value", text: String(sel.eligible.length) })]),
      h("div", { className: "hap-kpi-card" }, [h("span", { className: "hap-kpi-label", text: "Selected" }), h("strong", { className: "hap-kpi-value", text: String(sel.selected.length) })]),
      h("div", { className: "hap-kpi-card" }, [h("span", { className: "hap-kpi-label", text: "Manually Excluded" }), h("strong", { className: "hap-kpi-value", text: String(sel.manualExcl.length) })]),
      h("div", { className: "hap-kpi-card" }, [h("span", { className: "hap-kpi-label", text: "Auto-Ineligible" }), h("strong", { className: "hap-kpi-value", text: String(sel.autoExcl.length) })])
    ]));

    const searchInput = h("input", {
      type: "search",
      className: "hap-input hap-search-input",
      placeholder: "Search name, username, or division",
      value: state.advancement.search,
      "data-search-key": "advancement",
      "aria-label": "Filter preview students",
      onInput: (e) => {
        const start = e.target.selectionStart;
        const end = e.target.selectionEnd;
        state.advancement.search = e.target.value;
        renderAdvancement();
        restoreSearchFocus("advancement", start, end);
      }
    });

    const filterBtns = [
      ["all", `All (${sel.eligible.length + sel.autoExcl.length})`],
      ["selected", `Selected (${sel.selected.length})`],
      ["manual", `Manual Excl (${sel.manualExcl.length})`],
      ["auto", `Auto-Ineligible (${sel.autoExcl.length})`]
    ].map(([key, label]) =>
      h("button", {
        type: "button",
        className: `hap-filter-pill${state.advancement.filter === key ? " is-active" : ""}`,
        text: label,
        onClick: () => {
          state.advancement.filter = key;
          renderAdvancement();
        }
      })
    );
    previewPanel.appendChild(h("div", { className: "hap-toolbar" }, [
      h("div", { className: "hap-filter-row" }, filterBtns),
      searchInput
    ]));

    const manualSet = new Set(state.advancement.manuallyExcludedIds);
    const allRows = [
      ...sel.eligible.map(r => ({ ...r, _kind: manualSet.has(r.studentId) ? "manual" : "selected" })),
      ...sel.autoExcl.map(r => ({ ...r, _kind: "auto" }))
    ].filter(r => {
      if (state.advancement.filter !== "all" && r._kind !== state.advancement.filter) return false;
      const q = state.advancement.search.trim().toLowerCase();
      if (!q) return true;
      return [r.name, r.studentUsername, r.username, r.studentId, r.division, r.reason].some(v => String(v || "").toLowerCase().includes(q));
    });

    const tbody = h("tbody");
    if (allRows.length === 0) {
      tbody.appendChild(h("tr", null, [h("td", { colspan: "5", text: "No students match this filter." })]));
    } else {
      for (const r of allRows) {
        const isAuto = r._kind === "auto";
        const isManual = r._kind === "manual";
        const uname = r.studentUsername || r.username || "";
        const displayName = r.name || uname || "—";
        const currentAy = r.currentAcademicYear || r.academicYear || "";
        const currentPlacementText = (r.division || currentAy)
          ? `${r.division || "—"} • AY: ${currentAy || "—"}`
          : "—";
        const proposedNextText = r.targetSemester
          ? `${r.targetCourseYear || ""} ${r.targetSemester}`.trim()
          : (r.proposedNext || destLabel || "—");
        const includeCell = isAuto
          ? h("td", { className: "hap-checkbox-cell" }, [badge("Locked", "bad")])
          : h("td", { className: "hap-checkbox-cell" }, [
              h("input", {
                type: "checkbox",
                checked: !isManual,
                "aria-label": `Include ${uname || r.studentId} in batch`,
                onChange: (e) => {
                  const id = r.studentId;
                  if (!id) return;
                  if (!e.target.checked) {
                    if (!state.advancement.manuallyExcludedIds.includes(id)) state.advancement.manuallyExcludedIds.push(id);
                  } else {
                    state.advancement.manuallyExcludedIds = state.advancement.manuallyExcludedIds.filter(x => x !== id);
                  }
                  renderAdvancement();
                }
              })
            ]);
        tbody.appendChild(h("tr", null, [
          includeCell,
          h("td", null, [h("strong", { text: displayName }), uname && uname !== displayName ? h("span", { className: "hap-cell-sub", text: uname }) : null]),
          h("td", { text: currentPlacementText }),
          h("td", { text: proposedNextText }),
          h("td", null, [
            badge(isAuto ? "Auto-Ineligible" : (isManual ? "Manual Excl" : "Selected"), isAuto ? "bad" : (isManual ? "warn" : "good")),
            r.reason ? h("span", { className: "hap-cell-sub", text: r.reason }) : null
          ])
        ]));
      }
    }

    previewPanel.appendChild(h("div", { className: "hap-table-wrap" }, [
      h("table", { className: "hap-table" }, [
        h("thead", null, [h("tr", null, [h("th", { text: "Include" }), h("th", { text: "Student" }), h("th", { text: "Current Placement" }), h("th", { text: "Proposed Next" }), h("th", { text: "Status / Reason" })])]),
        tbody
      ])
    ]));

    mountEl.appendChild(previewPanel);
  }

  // --------------------------------------------------------------------------
  // MODULE 3: Executed Batch History
  // --------------------------------------------------------------------------
  async function loadBatches(seq = navSeq) {
    state.batches.loading = true;
    state.batches.error = "";
    renderBatches();
    const res = await apiFetch("/api/admin/progression/batches?limit=50");
    if (seq !== navSeq || res.status === 401) return;
    state.batches.loading = false;
    if (!res.ok) {
      state.batches.items = [];
      state.batches.error = res.message;
    } else {
      state.batches.items = Array.isArray(res.data.items) ? res.data.items : [];
    }
    renderBatches();
  }

  async function inspectBatch(batchId) {
    const reqSeq = ++batchDetailSeq;
    const activeNav = navSeq;
    state.batches.detailLoading = true;
    state.batches.detailError = "";
    renderBatches();
    const res = await apiFetch(`/api/admin/progression/batches/${encodeURIComponent(batchId)}`);
    if (reqSeq !== batchDetailSeq || activeNav !== navSeq || res.status === 401) return;
    state.batches.detailLoading = false;
    if (!res.ok) {
      state.batches.detail = null;
      state.batches.detailError = res.message;
    } else {
      state.batches.detail = res.data.batch || null;
    }
    renderBatches();
  }

  function renderBatches() {
    if (activeSection !== "batches") return;
    clearEl(mountEl);

    const panel = h("section", { className: "hap-panel" }, [
      h("div", { className: "hap-panel-head" }, [
        h("h2", { text: "Executed Progression Batches" }),
        badge(`${state.batches.items.length} record(s)`, "info")
      ])
    ]);

    if (state.batches.loading) {
      panel.appendChild(h("div", { className: "hap-loading-card", text: "Loading executed batch history..." }));
    } else if (state.batches.error) {
      panel.appendChild(calloutWithRetry(state.batches.error, "error", () => loadBatches(navSeq)));
    } else if (state.batches.items.length === 0) {
      panel.appendChild(h("div", { className: "hap-empty-state", text: "No progression or auto-graduation batches have been executed yet." }));
    } else {
      const tbody = h("tbody");
      for (const b of state.batches.items) {
        tbody.appendChild(h("tr", null, [
          h("td", null, [h("code", { text: b.batchId || "—" }), h("span", { className: "hap-cell-sub", text: `Op: ${b.operationId || "—"}` })]),
          h("td", { text: `${b.sourceSemester || "—"} → ${b.isGraduationBatch ? "Graduated" : (b.targetSemester || "—")}` }),
          h("td", null, [badge(b.status || "unknown", b.status === "completed" ? "good" : (b.status === "completed_with_exclusions" ? "warn" : "bad"))]),
          h("td", { text: `${Number(b.processedCount || 0)} / ${Number(b.excludedCount || 0)} / ${Number(b.graduatedCount || 0)}` }),
          h("td", { text: b.initiatedBy || "—" }),
          h("td", { text: formatDate(b.executedAt || b.createdAt) }),
          h("td", null, [h("button", { type: "button", className: "hap-btn-secondary hap-btn-sm", text: "Inspect", onClick: () => inspectBatch(b.batchId) })])
        ]));
      }
      panel.appendChild(h("div", { className: "hap-table-wrap" }, [
        h("table", { className: "hap-table hap-table-wide" }, [
          h("thead", null, [h("tr", null, [h("th", { text: "Batch ID" }), h("th", { text: "Transition" }), h("th", { text: "Status" }), h("th", { text: "Proc / Excl / Grad" }), h("th", { text: "Executor" }), h("th", { text: "Executed At" }), h("th", { text: "Action" })])]),
          tbody
        ])
      ]));
    }

    if (state.batches.detailLoading) {
      panel.appendChild(h("div", { className: "hap-loading-card", text: "Loading batch audit details..." }));
    } else if (state.batches.detailError) {
      panel.appendChild(callout(state.batches.detailError, "error"));
    } else if (state.batches.detail) {
      const b = state.batches.detail;
      const proc = Array.isArray(b.processedRequests) ? b.processedRequests : (Array.isArray(b.processedStudents) ? b.processedStudents : []);
      const excl = Array.isArray(b.excludedRequests) ? b.excludedRequests : (Array.isArray(b.excludedStudents) ? b.excludedStudents : []);
      panel.appendChild(h("div", { className: "hap-detail-box" }, [
        h("div", { className: "hap-panel-head" }, [
          h("h2", { text: `Batch Detail: ${b.batchId}` }),
          h("button", { type: "button", className: "hap-btn-secondary hap-btn-sm", text: "Close", onClick: () => { state.batches.detail = null; renderBatches(); } })
        ]),
        h("p", { text: `Executor: ${b.initiatedBy || "—"} • Executed: ${formatDate(b.executedAt || b.createdAt)} • Target AY: ${b.targetAcademicYear || "—"} • Processed: ${Number(b.processedCount || 0)} • Excluded: ${Number(b.excludedCount || 0)} • Graduated: ${Number(b.graduatedCount || 0)}` }),
        proc.length ? h("p", { text: `Advanced (${proc.length}): ${proc.slice(0, 20).map(p => p.studentUsername || p.username).filter(Boolean).join(", ")}` }) : null,
        excl.length ? h("p", { text: `Excluded (${excl.length}): ${excl.slice(0, 20).map(e => `${e.studentUsername || e.username} (${e.reason || e.code || "excluded"})`).join("; ")}` }) : null
      ]));
    }

    mountEl.appendChild(panel);
  }

  // --------------------------------------------------------------------------
  // MODULE 4: Official Placement Reconciliation
  // --------------------------------------------------------------------------
  async function loadPlacementUsers(force = false, seq = navSeq) {
    if (!force && state.placement.students.length > 0) {
      renderPlacement();
      return;
    }
    state.placement.loadingUsers = true;
    state.placement.usersError = "";
    renderPlacement();
    const res = await apiFetch("/api/users/public?status=all");
    if (seq !== navSeq || res.status === 401) return;
    state.placement.loadingUsers = false;
    if (!res.ok) {
      state.placement.students = [];
      state.placement.usersError = res.message;
    } else {
      state.placement.students = (Array.isArray(res.data.users) ? res.data.users : []).filter(u => u.role === "student");
    }
    renderPlacement();
  }

  async function inspectStudentPlacement(username) {
    const reqSeq = ++placementDetailSeq;
    const activeNav = navSeq;
    state.placement.selectedUsername = username;
    state.placement.detailLoading = true;
    state.placement.detailError = "";
    renderPlacement();

    const enc = encodeURIComponent(username);
    const [pRes, lRes, ledRes] = await Promise.all([
      apiFetch(`/api/users/student/${enc}/placement`),
      apiFetch(`/api/users/student/${enc}/lifecycle`),
      apiFetch(`/api/users/student/${enc}/ledger?limit=30`)
    ]);
    if (reqSeq !== placementDetailSeq || activeNav !== navSeq || pRes.status === 401 || lRes.status === 401) return;
    state.placement.detailLoading = false;
    if (!pRes.ok) {
      state.placement.detailError = pRes.message;
      state.placement.placement = null;
    } else {
      state.placement.placement = pRes.data;
      state.placement.lifecycle = lRes.ok ? lRes.data.lifecycle : null;
      state.placement.ledger = ledRes.ok && Array.isArray(ledRes.data.items) ? ledRes.data.items : [];
    }
    renderPlacement();
  }

  function openReconcileModal(action, triggerEl) {
    const pData = state.placement.placement;
    if (!pData || !pData.student || !pData.placement) return;
    const stu = pData.student;
    const comp = pData.placement;
    const official = comp.officialPlacement || {};
    const editable = comp.editablePlacement || {};

    const actionLabels = {
      approve_student_change: "Approve Student Editable Placement as Official",
      verify_official_placement: "Verify Official Placement",
      set_official_placement: "Set Official Placement Manually",
      enforce_official_to_editable: "Enforce Official Placement onto Profile"
    };

    const summary = h("div", { className: "hap-modal-summary" }, [
      h("div", { text: `Student: ${stu.name || stu.username} (${stu.username})` }),
      h("div", { text: `Current State: ${comp.placementState || "—"}` }),
      h("div", { text: `Official: ${official.courseYear || "—"} / ${official.semester || "—"} / ${official.division || "—"} / AY: ${official.academicYear || "—"}` }),
      h("div", { text: `Editable Profile: ${editable.courseYear || "—"} / ${editable.semester || "—"} / ${editable.division || "—"} / AY: ${editable.academicYear || "—"}` })
    ]);

    const bodyNodes = [summary];
    let courseYearIn = null;
    let semIn = null;
    let divIn = null;
    let ayIn = null;

    if (action === "set_official_placement" || action === "verify_official_placement") {
      const seed = action === "verify_official_placement" && official.semester ? official : editable;
      courseYearIn = h("input", { type: "text", id: "haRecCourseYear", className: "hap-input", value: seed.courseYear || "", placeholder: "e.g., 1st Year" });
      semIn = h("input", { type: "text", id: "haRecSemester", className: "hap-input", value: seed.semester || "", placeholder: "e.g., 1st Semester" });
      divIn = h("input", { type: "text", id: "haRecDivision", className: "hap-input", value: seed.division || "", placeholder: "e.g., Div A" });
      ayIn = h("input", { type: "text", id: "haRecAcademicYear", className: "hap-input", value: seed.academicYear || "", placeholder: "e.g., 2026–27" });
      bodyNodes.push(h("div", { className: "hap-form-grid" }, [
        h("div", { className: "hap-field" }, [h("label", { htmlFor: "haRecCourseYear", text: "Course Year" }), courseYearIn]),
        h("div", { className: "hap-field" }, [h("label", { htmlFor: "haRecSemester", text: "Semester" }), semIn]),
        h("div", { className: "hap-field" }, [h("label", { htmlFor: "haRecDivision", text: "Division" }), divIn]),
        h("div", { className: "hap-field" }, [h("label", { htmlFor: "haRecAcademicYear", text: "Academic Year" }), ayIn])
      ]));
    }

    const reasonIn = h("textarea", {
      id: "haRecReason",
      className: "hap-textarea",
      rows: "2",
      maxlength: "500",
      required: true,
      "aria-required": "true",
      placeholder: "Required administrative reason recorded in lifecycle ledger"
    });
    const checkbox = h("input", {
      type: "checkbox",
      id: "haRecConfirmCheck",
      "aria-required": "true",
      onChange: syncModalConfirmState
    });
    bodyNodes.push(
      h("div", { className: "hap-field" }, [h("label", { htmlFor: "haRecReason", text: "Administrative Reason (Required)" }), reasonIn]),
      h("label", { className: "hap-modal-check", htmlFor: "haRecConfirmCheck" }, [checkbox, h("span", { text: "I confirm updating this student's official placement record with the details shown above." })])
    );

    openModal({
      title: actionLabels[action] || "Confirm Placement Reconciliation",
      description: "Official placement updates are written to the append-only lifecycle ledger.",
      bodyNodes,
      confirmLabel: "Submit Reconciliation",
      confirmTone: "warn",
      triggerEl,
      isConfirmReady: () => checkbox.checked,
      onConfirm: async () => {
        const reason = reasonIn.value.trim();
        if (!reason) {
          showModalFeedback("An administrative reason is required.");
          reasonIn.focus();
          return false;
        }
        if (!checkbox.checked) {
          showModalFeedback("Please check the confirmation checkbox to proceed.");
          return false;
        }
        const payload = {
          action,
          reason,
          expectedPlacementState: comp.placementState
        };
        if (courseYearIn) {
          payload.targetPlacement = {
            courseYear: courseYearIn.value.trim(),
            semester: semIn.value.trim(),
            division: divIn.value.trim(),
            academicYear: ayIn.value.trim()
          };
        }
        const res = await apiFetch(`/api/users/student/${encodeURIComponent(stu.username)}/official-placement/reconcile`, {
          method: "POST",
          body: JSON.stringify(payload)
        });
        if (!res.ok) {
          showModalFeedback(res.message);
          return false;
        }
        toast(res.message || "Official placement reconciled.", "success");
        closeModal(true);
        await loadPlacementUsers(true);
        await inspectStudentPlacement(stu.username);
        return true;
      }
    });
  }

  function renderPlacement() {
    if (activeSection !== "placement") return;
    clearEl(mountEl);

    const listPanel = h("section", { className: "hap-panel" }, [
      h("div", { className: "hap-panel-head" }, [
        h("h2", { text: "Student Placement Directory" }),
        badge(`${state.placement.students.length} student(s)`, "info")
      ])
    ]);

    const filterBtns = [
      ["all", "All Students"],
      ["pending", "Needs Review"],
      ["aligned", "Aligned"]
    ].map(([k, lbl]) =>
      h("button", {
        type: "button",
        className: `hap-filter-pill${state.placement.filter === k ? " is-active" : ""}`,
        text: lbl,
        onClick: () => {
          state.placement.filter = k;
          renderPlacement();
        }
      })
    );

    listPanel.appendChild(h("div", { className: "hap-toolbar" }, [
      h("div", { className: "hap-filter-row" }, filterBtns),
      h("input", {
        type: "search",
        className: "hap-input hap-search-input",
        placeholder: "Search by name or username",
        value: state.placement.search,
        "data-search-key": "placement",
        "aria-label": "Search students for placement reconciliation",
        onInput: (e) => {
          const start = e.target.selectionStart;
          const end = e.target.selectionEnd;
          state.placement.search = e.target.value;
          renderPlacement();
          restoreSearchFocus("placement", start, end);
        }
      })
    ]));

    if (state.placement.loadingUsers) {
      listPanel.appendChild(h("div", { className: "hap-loading-card", text: "Loading student records..." }));
    } else if (state.placement.usersError) {
      listPanel.appendChild(calloutWithRetry(state.placement.usersError, "error", () => loadPlacementUsers(true, navSeq)));
    } else {
      const q = state.placement.search.trim().toLowerCase();
      const filtered = state.placement.students.filter(s => {
        const ps = String(s.placementState || "legacy_verification_required").toLowerCase();
        if (state.placement.filter === "pending" && ps === "aligned") return false;
        if (state.placement.filter === "aligned" && ps !== "aligned") return false;
        if (!q) return true;
        return [s.name, s.username, s.division, s.semester].some(v => String(v || "").toLowerCase().includes(q));
      });
      const tbody = h("tbody");
      if (filtered.length === 0) {
        tbody.appendChild(h("tr", null, [h("td", { colspan: "5", text: "No students match the current filter." })]));
      } else {
        for (const s of filtered.slice(0, 100)) {
          const ps = s.placementState || "legacy_verification_required";
          const tone = ps === "aligned" ? "good" : (ps === "student_modified_pending_review" ? "warn" : "neutral");
          tbody.appendChild(h("tr", null, [
            h("td", null, [h("strong", { text: s.name || s.username }), h("span", { className: "hap-cell-sub", text: s.username })]),
            h("td", { text: `${s.status || "active"}` }),
            h("td", { text: `${s.courseYear || "—"} / ${s.semester || "—"} / ${s.division || "—"}` }),
            h("td", null, [badge(ps, tone)]),
            h("td", null, [h("button", { type: "button", className: "hap-btn-secondary hap-btn-sm", text: "Inspect & Reconcile", onClick: () => inspectStudentPlacement(s.username) })])
          ]));
        }
      }
      listPanel.appendChild(h("div", { className: "hap-table-wrap" }, [
        h("table", { className: "hap-table" }, [
          h("thead", null, [h("tr", null, [h("th", { text: "Student" }), h("th", { text: "Status" }), h("th", { text: "Profile Placement" }), h("th", { text: "Alignment State" }), h("th", { text: "Action" })])]),
          tbody
        ])
      ]));
    }
    mountEl.appendChild(listPanel);

    if (state.placement.detailLoading) {
      mountEl.appendChild(h("div", { className: "hap-loading-card", text: "Loading student placement and ledger..." }));
    } else if (state.placement.detailError) {
      mountEl.appendChild(calloutWithRetry(state.placement.detailError, "error", () => inspectStudentPlacement(state.placement.selectedUsername)));
    } else if (state.placement.placement) {
      const stu = state.placement.placement.student;
      const comp = state.placement.placement.placement;
      const op = comp.officialPlacement || {};
      const ep = comp.editablePlacement || {};

      const actionBtns = h("div", { className: "hap-row-actions hap-mt-12" });
      if (String(stu.status || "").toLowerCase() === "active") {
        actionBtns.appendChild(h("button", { type: "button", className: "hap-btn-primary hap-btn-sm", text: "Approve Student Change", onClick: (e) => openReconcileModal("approve_student_change", e.currentTarget) }));
        actionBtns.appendChild(h("button", { type: "button", className: "hap-btn-secondary hap-btn-sm", text: "Verify Official Placement", onClick: (e) => openReconcileModal("verify_official_placement", e.currentTarget) }));
        actionBtns.appendChild(h("button", { type: "button", className: "hap-btn-secondary hap-btn-sm", text: "Set Official Manually", onClick: (e) => openReconcileModal("set_official_placement", e.currentTarget) }));
        if (comp.hasVerifiedOfficial) {
          actionBtns.appendChild(h("button", { type: "button", className: "hap-btn-warn hap-btn-sm", text: "Enforce Official → Profile", onClick: (e) => openReconcileModal("enforce_official_to_editable", e.currentTarget) }));
        }
      }

      const ledgerList = h("div", { className: "hap-ledger-list" });
      if (state.placement.ledger.length === 0) {
        ledgerList.appendChild(callout("No lifecycle ledger events recorded for this student yet."));
      } else {
        for (const ev of state.placement.ledger) {
          ledgerList.appendChild(h("div", { className: "hap-ledger-item" }, [
            h("div", { className: "hap-ledger-item-head" }, [
              badge(ev.eventType || "event", "info"),
              h("span", { text: formatDate(ev.createdAt || ev.eventAt) })
            ]),
            h("div", { text: `Actor: ${ev.actorUsername || "system"} (${ev.actorRole || "system"})${ev.reason ? ` • Reason: ${ev.reason}` : ""}` })
          ]));
        }
      }

      mountEl.appendChild(h("section", { className: "hap-panel" }, [
        h("div", { className: "hap-panel-head" }, [
          h("h2", { text: `Placement Inspector: ${stu.name || stu.username}` }),
          badge(comp.placementState || "—", comp.aligned ? "good" : "warn")
        ]),
        h("div", { className: "hap-split-grid" }, [
          h("div", { className: "hap-detail-box" }, [
            h("strong", { text: "Official Placement" }),
            h("p", { text: `${op.courseYear || "—"} / ${op.semester || "—"} / ${op.division || "—"} / AY: ${op.academicYear || "—"}` }),
            h("span", { className: "hap-cell-sub", text: `Source: ${op.source || "—"}` })
          ]),
          h("div", { className: "hap-detail-box" }, [
            h("strong", { text: "Editable Student Profile" }),
            h("p", { text: `${ep.courseYear || "—"} / ${ep.semester || "—"} / ${ep.division || "—"} / AY: ${ep.academicYear || "—"}` }),
            h("span", { className: "hap-cell-sub", text: `Cohort: ${stu.admissionYear || "—"} • Status: ${stu.status || "—"}` })
          ])
        ]),
        actionBtns,
        h("h3", { className: "hap-subsection-title", text: "Lifecycle Ledger (Read-Only)" }),
        ledgerList
      ]));
    }
  }

  // --------------------------------------------------------------------------
  // MODULE 5: Graduated Students & Graduation Correction
  // --------------------------------------------------------------------------
  async function loadGraduation(seq = navSeq) {
    state.graduation.loading = true;
    state.graduation.error = "";
    renderGraduation();
    const res = await apiFetch("/api/users/public?status=graduated");
    if (seq !== navSeq || res.status === 401) return;
    state.graduation.loading = false;
    if (!res.ok) {
      state.graduation.items = [];
      state.graduation.error = res.message;
    } else {
      state.graduation.items = Array.isArray(res.data.users) ? res.data.users : [];
    }
    renderGraduation();
  }

  function openGraduationCorrectionModal(stu, triggerEl) {
    const reasonIn = h("textarea", {
      id: "haGradReason",
      className: "hap-textarea",
      rows: "2",
      maxlength: "500",
      placeholder: "Optional administrative note for reversing graduation"
    });
    const checkbox = h("input", {
      type: "checkbox",
      id: "haGradConfirmCheck",
      "aria-required": "true",
      onChange: syncModalConfirmState
    });
    openModal({
      title: "Confirm Graduation Correction",
      description: `Restore graduated student '${stu.username}' back to active enrollment.`,
      bodyNodes: [
        h("div", { className: "hap-modal-summary" }, [
          h("div", { text: `Student: ${stu.name || stu.username} (${stu.username})` }),
          h("div", { text: `Admission Cohort: ${stu.admissionYear || "—"}` }),
          h("div", { text: `Exit Academic Year: ${stu.exitAcademicYear || "—"}` })
        ]),
        h("div", { className: "hap-field" }, [h("label", { htmlFor: "haGradReason", text: "Reason / Note (Optional)" }), reasonIn]),
        h("label", { className: "hap-modal-check", htmlFor: "haGradConfirmCheck" }, [checkbox, h("span", { text: "I confirm reversing this graduation record and restoring the student to active enrollment." })])
      ],
      confirmLabel: "Restore to Active",
      confirmTone: "warn",
      triggerEl,
      isConfirmReady: () => checkbox.checked,
      onConfirm: async () => {
        if (!checkbox.checked) {
          showModalFeedback("Please confirm restoring the student to active enrollment.");
          return false;
        }
        const body = { confirmCorrection: true };
        const r = reasonIn.value.trim();
        if (r) body.reason = r;
        const res = await apiFetch(`/api/users/student/${encodeURIComponent(stu.username)}/graduation-correction`, {
          method: "POST",
          body: JSON.stringify(body)
        });
        if (!res.ok) {
          showModalFeedback(res.message);
          return false;
        }
        toast(res.message || "Graduation reversed successfully.", "success");
        closeModal(true);
        await loadGraduation(navSeq);
        return true;
      }
    });
  }

  function renderGraduation() {
    if (activeSection !== "graduation") return;
    clearEl(mountEl);

    const panel = h("section", { className: "hap-panel" }, [
      h("div", { className: "hap-panel-head" }, [
        h("h2", { text: "Graduated Student Registry" }),
        badge(`${state.graduation.items.length} graduated`, "info")
      ]),
      h("div", { className: "hap-toolbar" }, [
        h("input", {
          type: "search",
          className: "hap-input hap-search-input",
          placeholder: "Search name, username, or cohort",
          value: state.graduation.search,
          "data-search-key": "graduation",
          "aria-label": "Search graduated students",
          onInput: (e) => {
            const start = e.target.selectionStart;
            const end = e.target.selectionEnd;
            state.graduation.search = e.target.value;
            renderGraduation();
            restoreSearchFocus("graduation", start, end);
          }
        })
      ])
    ]);

    if (state.graduation.loading) {
      panel.appendChild(h("div", { className: "hap-loading-card", text: "Loading graduated students..." }));
    } else if (state.graduation.error) {
      panel.appendChild(calloutWithRetry(state.graduation.error, "error", () => loadGraduation(navSeq)));
    } else {
      const q = state.graduation.search.trim().toLowerCase();
      const filtered = state.graduation.items.filter(u =>
        !q || [u.name, u.username, u.admissionYear, u.exitAcademicYear].some(v => String(v || "").toLowerCase().includes(q))
      );
      if (filtered.length === 0) {
        panel.appendChild(h("div", { className: "hap-empty-state", text: "No graduated student records match the search." }));
      } else {
        const tbody = h("tbody");
        for (const u of filtered) {
          const op = u.officialPlacement || {};
          tbody.appendChild(h("tr", null, [
            h("td", null, [h("strong", { text: u.name || u.username }), h("span", { className: "hap-cell-sub", text: u.username })]),
            h("td", { text: u.admissionYear || "—" }),
            h("td", { text: u.exitAcademicYear || "—" }),
            h("td", { text: `${op.courseYear || "—"} / ${op.semester || "—"} / ${op.division || "—"}` }),
            h("td", null, [
              h("button", {
                type: "button",
                className: "hap-btn-warn hap-btn-sm",
                text: "Correct Graduation",
                onClick: (e) => openGraduationCorrectionModal(u, e.currentTarget)
              })
            ])
          ]));
        }
        panel.appendChild(h("div", { className: "hap-table-wrap" }, [
          h("table", { className: "hap-table" }, [
            h("thead", null, [h("tr", null, [h("th", { text: "Student" }), h("th", { text: "Admission Cohort" }), h("th", { text: "Exit AY" }), h("th", { text: "Final Placement" }), h("th", { text: "Action" })])]),
            tbody
          ])
        ]));
      }
    }
    mountEl.appendChild(panel);
  }

  // --------------------------------------------------------------------------
  // MODULE 6: Admin Accounts & Security (No passwords/hashes/tokens exposed)
  // --------------------------------------------------------------------------
  async function loadAdmins(seq = navSeq) {
    state.admins.loading = true;
    state.admins.error = "";
    state.admins.diagError = "";
    renderAdmins();

    const [uRes, dRes] = await Promise.all([
      apiFetch("/api/users/public?status=all"),
      apiFetch("/api/admin/diagnostics/database")
    ]);
    if (seq !== navSeq || uRes.status === 401 || dRes.status === 401) return;
    state.admins.loading = false;
    if (!uRes.ok) {
      state.admins.items = [];
      state.admins.error = uRes.message;
    } else {
      state.admins.items = (Array.isArray(uRes.data.users) ? uRes.data.users : []).filter(u => u.role === "admin");
    }
    if (!dRes.ok) {
      state.admins.diagnostics = null;
      state.admins.diagError = dRes.message;
    } else {
      state.admins.diagnostics = dRes.data;
    }
    renderAdmins();
  }

  function openCreateAdminModal(triggerEl) {
    const nameIn = h("input", { type: "text", id: "haNewAdminName", className: "hap-input", required: true, placeholder: "Full name" });
    const userIn = h("input", { type: "text", id: "haNewAdminUser", className: "hap-input", required: true, placeholder: "4–30 chars (letters, numbers, . _ -)" });
    const emailIn = h("input", { type: "email", id: "haNewAdminEmail", className: "hap-input", placeholder: "Optional admin email" });
    const pwdIn = h("input", { type: "password", id: "haNewAdminPwd", className: "hap-input", required: true, minlength: "6", maxlength: "128", placeholder: "6–128 characters" });
    const check = h("input", {
      type: "checkbox",
      id: "haNewAdminConfirmCheck",
      "aria-required": "true",
      onChange: syncModalConfirmState
    });

    openModal({
      title: "Create Regular Admin Account",
      description: "Designated Head Admin status is controlled strictly by server HEAD_ADMIN_USERNAMES configuration and cannot be granted here.",
      bodyNodes: [
        h("div", { className: "hap-form-grid" }, [
          h("div", { className: "hap-field" }, [h("label", { htmlFor: "haNewAdminName", text: "Full Name" }), nameIn]),
          h("div", { className: "hap-field" }, [h("label", { htmlFor: "haNewAdminUser", text: "Username" }), userIn]),
          h("div", { className: "hap-field" }, [h("label", { htmlFor: "haNewAdminEmail", text: "Email (Optional)" }), emailIn]),
          h("div", { className: "hap-field" }, [h("label", { htmlFor: "haNewAdminPwd", text: "Initial Password" }), pwdIn])
        ]),
        h("label", { className: "hap-modal-check", htmlFor: "haNewAdminConfirmCheck" }, [check, h("span", { text: "I confirm creating this administrator account." })])
      ],
      confirmLabel: "Create Admin",
      triggerEl,
      isConfirmReady: () => check.checked,
      onConfirm: async () => {
        if (!check.checked) {
          showModalFeedback("Please check the confirmation checkbox.");
          return false;
        }
        const res = await apiFetch("/api/users", {
          method: "POST",
          body: JSON.stringify({
            role: "admin",
            name: nameIn.value.trim(),
            username: userIn.value.trim(),
            email: emailIn.value.trim(),
            password: pwdIn.value
          })
        });
        if (!res.ok) {
          showModalFeedback(res.message);
          return false;
        }
        toast("Administrator account created.", "success");
        closeModal(true);
        await loadAdmins(navSeq);
        return true;
      }
    });
  }

  function openAdminStatusModal(adm, toStatus, triggerEl) {
    const reasonIn = h("textarea", {
      id: "haAdminStatusReason",
      className: "hap-textarea",
      rows: "2",
      maxlength: "500",
      required: true,
      "aria-required": "true",
      placeholder: "Required reason recorded in audit history"
    });
    const check = h("input", {
      type: "checkbox",
      id: "haAdminStatusConfirmCheck",
      "aria-required": "true",
      onChange: syncModalConfirmState
    });
    openModal({
      title: `Confirm Admin Status Change (${toStatus})`,
      description: `Transition administrator '${adm.username}' from '${adm.status || "active"}' to '${toStatus}'.`,
      bodyNodes: [
        h("div", { className: "hap-field" }, [h("label", { htmlFor: "haAdminStatusReason", text: "Administrative Reason (Required)" }), reasonIn]),
        h("label", { className: "hap-modal-check", htmlFor: "haAdminStatusConfirmCheck" }, [check, h("span", { text: `I confirm changing '${adm.username}' to '${toStatus}'. Existing active sessions will be revoked.` })])
      ],
      confirmLabel: `Set Status: ${toStatus}`,
      confirmTone: toStatus === "active" ? "primary" : "danger",
      triggerEl,
      isConfirmReady: () => check.checked,
      onConfirm: async () => {
        const reason = reasonIn.value.trim();
        if (!reason) {
          showModalFeedback("A non-empty reason is required.");
          reasonIn.focus();
          return false;
        }
        if (!check.checked) {
          showModalFeedback("Please confirm this status transition.");
          return false;
        }
        const res = await apiFetch(`/api/users/admin/${encodeURIComponent(adm.username)}/status`, {
          method: "PATCH",
          body: JSON.stringify({
            toStatus,
            reason,
            ...(toStatus === "active" ? { confirmReactivation: true } : {})
          })
        });
        if (!res.ok) {
          showModalFeedback(res.message);
          return false;
        }
        toast(`Updated '${adm.username}' to '${toStatus}'.`, "success");
        closeModal(true);
        await loadAdmins(navSeq);
        return true;
      }
    });
  }

  function renderAdmins() {
    if (activeSection !== "admins") return;
    clearEl(mountEl);

    const panel = h("section", { className: "hap-panel" }, [
      h("div", { className: "hap-panel-head" }, [
        h("h2", { text: "Administrator Accounts" }),
        h("button", { type: "button", className: "hap-btn-primary hap-btn-sm", text: "Create Admin Account", onClick: (e) => openCreateAdminModal(e.currentTarget) })
      ]),
      callout("Designated Head Admin status is strictly server-controlled via HEAD_ADMIN_USERNAMES environment configuration. Regular Admins cannot be promoted to Head Admin from the UI.")
    ]);

    if (state.admins.loading) {
      panel.appendChild(h("div", { className: "hap-loading-card", text: "Loading administrator accounts..." }));
    } else if (state.admins.error) {
      panel.appendChild(calloutWithRetry(state.admins.error, "error", () => loadAdmins(navSeq)));
    } else if (state.admins.items.length === 0) {
      panel.appendChild(h("div", { className: "hap-empty-state", text: "No administrator accounts returned." }));
    } else {
      const tbody = h("tbody");
      for (const a of state.admins.items) {
        const isSelf = verifiedUser && String(a.username || "").toLowerCase() === String(verifiedUser.username || "").toLowerCase();
        const st = String(a.status || "active").toLowerCase();
        const actions = h("div", { className: "hap-row-actions" });
        if (isSelf) {
          actions.appendChild(badge("Current Session", "info"));
        } else if (st === "active") {
          actions.appendChild(h("button", { type: "button", className: "hap-btn-danger hap-btn-sm", text: "Suspend", onClick: (e) => openAdminStatusModal(a, "suspended", e.currentTarget) }));
        } else {
          actions.appendChild(h("button", { type: "button", className: "hap-btn-secondary hap-btn-sm", text: "Reactivate", onClick: (e) => openAdminStatusModal(a, "active", e.currentTarget) }));
        }
        tbody.appendChild(h("tr", null, [
          h("td", null, [h("strong", { text: a.name || a.username }), h("span", { className: "hap-cell-sub", text: a.username })]),
          h("td", null, [badge(a.isHeadAdmin ? "Designated Head Admin" : "Regular Admin", a.isHeadAdmin ? "info" : "neutral")]),
          h("td", null, [badge(st, st === "active" ? "good" : "bad")]),
          h("td", null, [actions])
        ]));
      }
      panel.appendChild(h("div", { className: "hap-table-wrap hap-mt-14" }, [
        h("table", { className: "hap-table" }, [
          h("thead", null, [h("tr", null, [h("th", { text: "Administrator" }), h("th", { text: "Designation" }), h("th", { text: "Status" }), h("th", { text: "Actions" })])]),
          tbody
        ])
      ]));
    }
    mountEl.appendChild(panel);

    const diagPanel = h("section", { className: "hap-panel" }, [
      h("div", { className: "hap-panel-head" }, [h("h2", { text: "Database & Index Readiness (Read-Only)" })])
    ]);
    if (state.admins.diagError) {
      diagPanel.appendChild(calloutWithRetry(state.admins.diagError, "warn", () => loadAdmins(navSeq)));
    } else if (state.admins.diagnostics) {
      const d = state.admins.diagnostics;
      diagPanel.appendChild(h("div", { className: "hap-kpi-grid hap-kpi-grid-4" }, [
        h("div", { className: "hap-kpi-card" }, [h("span", { className: "hap-kpi-label", text: "DB State" }), h("strong", { className: "hap-kpi-value", text: d.databaseState || "—" })]),
        h("div", { className: "hap-kpi-card" }, [h("span", { className: "hap-kpi-label", text: "Init Status" }), h("strong", { className: "hap-kpi-value", text: d.initStatus || "—" })]),
        h("div", { className: "hap-kpi-card" }, [h("span", { className: "hap-kpi-label", text: "Index Status" }), h("strong", { className: "hap-kpi-value", text: d.indexStatus || "—" })]),
        h("div", { className: "hap-kpi-card" }, [h("span", { className: "hap-kpi-label", text: "Ready" }), h("strong", { className: "hap-kpi-value", text: d.ready ? "Yes" : "No" })])
      ]));
    }
    mountEl.appendChild(diagPanel);
  }

  // --------------------------------------------------------------------------
  // MODULE 7: Academic Years & Cycles (Shared Admin APIs)
  // --------------------------------------------------------------------------
  async function loadAcademicYears(seq = navSeq) {
    state.academicYears.loading = true;
    state.academicYears.error = "";
    renderAcademicYears();
    const res = await apiFetch("/api/academic-years");
    if (seq !== navSeq || res.status === 401) return;
    state.academicYears.loading = false;
    if (!res.ok) {
      state.academicYears.items = [];
      state.academicYears.error = res.message;
    } else {
      state.academicYears.items = Array.isArray(res.data.academicYears) ? res.data.academicYears : [];
    }
    renderAcademicYears();
  }

  function openYearActionModal(yr, action, triggerEl) {
    const check = h("input", {
      type: "checkbox",
      id: "haYearConfirmCheck",
      "aria-required": "true",
      onChange: syncModalConfirmState
    });
    const actionLabel = action === "activate" ? "Activate" : (action === "complete" ? "Complete" : "Archive");
    const bodyNodes = [
      h("div", { className: "hap-modal-summary" }, [
        h("div", { text: `Academic Year: ${yr.yearCode}` }),
        h("div", { text: `Current Status: ${yr.status || "—"}` }),
        h("div", { text: `Requested Transition: ${actionLabel}` })
      ])
    ];
    if (action === "complete") {
      bodyNodes.push(callout("If no successor academic year is supplied, the server may enforce lifecycle safeguards against leaving zero active years.", "warn"));
    }
    bodyNodes.push(h("label", { className: "hap-modal-check", htmlFor: "haYearConfirmCheck" }, [check, h("span", { text: `I confirm executing '${actionLabel}' on academic year '${yr.yearCode}'.` })]));

    openModal({
      title: `Confirm Academic Year ${actionLabel}`,
      description: "Uses existing server-side academic year lifecycle validation.",
      bodyNodes,
      confirmLabel: `${actionLabel} Year`,
      confirmTone: action === "archive" ? "danger" : "warn",
      triggerEl,
      isConfirmReady: () => check.checked,
      onConfirm: async () => {
        if (!check.checked) {
          showModalFeedback("Please check the confirmation checkbox.");
          return false;
        }
        const endpoint = `/api/academic-years/${encodeURIComponent(yr.id || yr.yearCode)}/${action}`;
        const res = await apiFetch(endpoint, { method: "PATCH", body: JSON.stringify({}) });
        if (!res.ok) {
          showModalFeedback(res.message);
          return false;
        }
        toast(res.message || `Academic year ${action} succeeded.`, "success");
        closeModal(true);
        await loadAcademicYears(navSeq);
        return true;
      }
    });
  }

  function renderAcademicYears() {
    if (activeSection !== "academic-years") return;
    clearEl(mountEl);

    const panel = h("section", { className: "hap-panel" }, [
      h("div", { className: "hap-panel-head" }, [
        h("h2", { text: "Configured Academic Years" }),
        badge(`${state.academicYears.items.length} year(s)`, "info")
      ]),
      callout("Academic-year APIs are shared Admin endpoints (authorized for active admins including Head Admin). Creating or editing semester matrices remains available in the Admin Portal.")
    ]);

    if (state.academicYears.loading) {
      panel.appendChild(h("div", { className: "hap-loading-card", text: "Loading academic years..." }));
    } else if (state.academicYears.error) {
      panel.appendChild(calloutWithRetry(state.academicYears.error, "error", () => loadAcademicYears(navSeq)));
    } else if (state.academicYears.items.length === 0) {
      panel.appendChild(h("div", { className: "hap-empty-state", text: "No academic years are currently configured." }));
    } else {
      const tbody = h("tbody");
      for (const yr of state.academicYears.items) {
        const st = String(yr.status || "").toLowerCase();
        const actions = h("div", { className: "hap-row-actions" });
        if (st === "upcoming" || st === "completed") {
          actions.appendChild(h("button", { type: "button", className: "hap-btn-primary hap-btn-sm", text: "Activate", onClick: (e) => openYearActionModal(yr, "activate", e.currentTarget) }));
        }
        if (st === "active") {
          actions.appendChild(h("button", { type: "button", className: "hap-btn-warn hap-btn-sm", text: "Complete", onClick: (e) => openYearActionModal(yr, "complete", e.currentTarget) }));
        }
        if (st === "completed") {
          actions.appendChild(h("button", { type: "button", className: "hap-btn-danger hap-btn-sm", text: "Archive", onClick: (e) => openYearActionModal(yr, "archive", e.currentTarget) }));
        }
        const tone = st === "active" ? "good" : (st === "upcoming" ? "info" : (st === "archived" ? "neutral" : "warn"));
        tbody.appendChild(h("tr", null, [
          h("td", null, [h("strong", { text: yr.yearCode || "—" }), yr.title ? h("span", { className: "hap-cell-sub", text: yr.title }) : null]),
          h("td", null, [badge(st || "unknown", tone)]),
          h("td", { text: yr.activeCycle || "—" }),
          h("td", { text: Array.isArray(yr.semesterConfiguration) ? `${yr.semesterConfiguration.filter(s => s.isOperational).length} operational` : "—" }),
          h("td", null, [actions.childNodes.length ? actions : badge("Locked", "neutral")])
        ]));
      }
      panel.appendChild(h("div", { className: "hap-table-wrap hap-mt-14" }, [
        h("table", { className: "hap-table" }, [
          h("thead", null, [h("tr", null, [h("th", { text: "Academic Year" }), h("th", { text: "Status" }), h("th", { text: "Active Cycle" }), h("th", { text: "Semesters" }), h("th", { text: "Actions" })])]),
          tbody
        ])
      ]));
    }
    mountEl.appendChild(panel);
  }

  // --------------------------------------------------------------------------
  // Event Binding
  // --------------------------------------------------------------------------
  if (navContainer) {
    navContainer.querySelectorAll(".hap-nav-item[data-section]").forEach(btn => {
      btn.addEventListener("click", () => {
        navigate(btn.getAttribute("data-section"));
      });
    });
  }

  if (refreshBtn) {
    refreshBtn.addEventListener("click", () => navigate(activeSection, { forceRefresh: true }));
  }

  if (menuToggle) {
    menuToggle.addEventListener("click", () => {
      const nextOpen = sidebar ? !sidebar.classList.contains("is-open") : false;
      setDrawerOpen(nextOpen);
    });
  }
  if (closeDrawerBtn) {
    closeDrawerBtn.addEventListener("click", () => {
      setDrawerOpen(false, { restoreFocus: true });
    });
  }
  if (sidebarBackdrop) {
    sidebarBackdrop.addEventListener("click", () => {
      setDrawerOpen(false, { restoreFocus: true });
    });
  }

  if (modalCloseBtn) modalCloseBtn.addEventListener("click", () => closeModal(false));
  if (modalCancelBtn) modalCancelBtn.addEventListener("click", () => closeModal(false));
  if (modalBackdrop) {
    modalBackdrop.addEventListener("click", (e) => {
      if (e.target === modalBackdrop && !isModalBusy) closeModal(false);
    });
  }
  if (modalExtraBtn) {
    modalExtraBtn.addEventListener("click", async () => {
      if (!activeModalExtraFn || isModalBusy) return;
      setModalBusy(true);
      try {
        await activeModalExtraFn();
      } finally {
        if (modalBackdrop && !modalBackdrop.hidden) setModalBusy(false);
      }
    });
  }
  if (modalConfirmBtn) {
    modalConfirmBtn.addEventListener("click", async () => {
      if (!activeModalConfirmFn || isModalBusy) return;
      if (typeof activeModalConfirmReadyFn === "function" && !activeModalConfirmReadyFn()) return;
      setModalBusy(true);
      try {
        await activeModalConfirmFn();
      } finally {
        if (modalBackdrop && !modalBackdrop.hidden) setModalBusy(false);
      }
    });
  }

  document.addEventListener("keydown", (event) => {
    const modalOpen = modalBackdrop && !modalBackdrop.hidden;
    const drawerOpen = sidebar && sidebar.classList.contains("is-open") && window.innerWidth <= 900;

    if (event.key === "Escape") {
      if (modalOpen) {
        event.preventDefault();
        if (!isModalBusy) closeModal(false);
        return;
      }
      if (drawerOpen) {
        event.preventDefault();
        setDrawerOpen(false, { restoreFocus: true });
      }
      return;
    }

    if (event.key === "Tab") {
      const trapRoot = modalOpen ? modalDialog : (drawerOpen ? sidebar : null);
      if (!trapRoot) return;
      const focusable = getFocusableElements(trapRoot);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey) {
        if (document.activeElement === first || !trapRoot.contains(document.activeElement)) {
          event.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !trapRoot.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 900 && sidebar && sidebar.classList.contains("is-open")) {
      setDrawerOpen(false);
    }
  });

  window.addEventListener("popstate", () => {
    if (!verifiedUser) return;
    const nextSection = getSectionFromHash() || "overview";
    if (nextSection !== activeSection) {
      navigate(nextSection, { fromPopState: true });
    }
  });

  if (retryBtn) retryBtn.addEventListener("click", () => verifySession());
  if (logoutBtn) logoutBtn.addEventListener("click", handleLogout);
  if (topLogoutBtn) topLogoutBtn.addEventListener("click", handleLogout);

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      verifySession();
    }
  });

  verifySession();
})();
