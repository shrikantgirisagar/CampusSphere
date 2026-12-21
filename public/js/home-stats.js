// public/js/home-stats.js
// Dynamic Institutional Overview Statistics & Curriculum Configuration Synchronization
// Zero hardcoded fallback values; displays neutral loading/unavailable states when absent.

(function () {
  function setCardValue(el, card, text, ariaPrefix, state) {
    if (!el) return;
    el.textContent = text;
    el.classList.toggle("is-loading", state === "loading");
    el.classList.toggle("is-unavailable", state === "unavailable");
    if (card) {
      card.setAttribute("aria-label", ariaPrefix + ": " + text);
    }
  }

  function applyOverviewData(data, isUnavailableFallback) {
    const elS = document.getElementById("homeStudentCountVal");
    const elF = document.getElementById("homeFacultyCountVal");
    const elP = document.getElementById("homeProgrammeDurationVal");
    const elC = document.getElementById("homeSemesterCountVal");

    const cardS = document.getElementById("studentStatCard");
    const cardF = document.getElementById("facultyStatCard");
    const cardP = document.getElementById("programmeStatCard");
    const cardC = document.getElementById("curriculumStatCard");

    if (data && typeof data === "object") {
      if (typeof data.students === "number" && Number.isFinite(data.students)) {
        setCardValue(elS, cardS, Number(data.students).toLocaleString(), "Registered Students", "ready");
      } else if (isUnavailableFallback) {
        setCardValue(elS, cardS, "Not available", "Registered Students", "unavailable");
      }

      if (typeof data.faculty === "number" && Number.isFinite(data.faculty)) {
        setCardValue(elF, cardF, Number(data.faculty).toLocaleString(), "Registered Faculty", "ready");
      } else if (isUnavailableFallback) {
        setCardValue(elF, cardF, "Not available", "Registered Faculty", "unavailable");
      }

      const durLabel = (typeof data.programmeDurationLabel === "string" && data.programmeDurationLabel.trim())
        ? data.programmeDurationLabel.trim()
        : (typeof data.programmeYears === "number" && data.programmeYears > 0
          ? data.programmeYears + "-Year Degree"
          : null);
      if (durLabel) {
        setCardValue(elP, cardP, durLabel, "BCA Programme", "ready");
      } else if (isUnavailableFallback) {
        setCardValue(elP, cardP, "Not configured", "BCA Programme", "unavailable");
      }

      const semLabel = (typeof data.semesterCountLabel === "string" && data.semesterCountLabel.trim())
        ? data.semesterCountLabel.trim()
        : (typeof data.semesterCount === "number" && data.semesterCount > 0
          ? data.semesterCount + " " + (data.semesterCount === 1 ? "Semester" : "Semesters")
          : null);
      if (semLabel) {
        setCardValue(elC, cardC, semLabel, "Curriculum Structure", "ready");
      } else if (isUnavailableFallback) {
        setCardValue(elC, cardC, "Not configured", "Curriculum Structure", "unavailable");
      }
    } else if (isUnavailableFallback) {
      if (elS && elS.classList.contains("is-loading")) {
        setCardValue(elS, cardS, "Not available", "Registered Students", "unavailable");
      }
      if (elF && elF.classList.contains("is-loading")) {
        setCardValue(elF, cardF, "Not available", "Registered Faculty", "unavailable");
      }
      if (elP && elP.classList.contains("is-loading")) {
        setCardValue(elP, cardP, "Not configured", "BCA Programme", "unavailable");
      }
      if (elC && elC.classList.contains("is-loading")) {
        setCardValue(elC, cardC, "Not configured", "Curriculum Structure", "unavailable");
      }
    }
  }

  let inFlight = null;
  let requestSeq = 0;
  let latestAppliedSeq = 0;

  function syncCounts(force) {
    if (inFlight && !force) return inFlight;
    const seq = ++requestSeq;
    const base = window.location.protocol.startsWith("http") ? window.location.origin : "http://127.0.0.1:3000";
    const url = base + "/api/stats/counts" + (force ? "?fresh=1" : "");
    const req = fetch(url, { cache: "no-store" })
      .then(r => {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(data => {
        if (seq < latestAppliedSeq) return;
        latestAppliedSeq = seq;
        if (data && data.success) {
          applyOverviewData(data, true);
          try {
            localStorage.setItem("campussphere_stats_counts", JSON.stringify({
              students: typeof data.students === "number" && Number.isFinite(data.students) && data.students >= 0 ? data.students : null,
              faculty: typeof data.faculty === "number" && Number.isFinite(data.faculty) && data.faculty >= 0 ? data.faculty : null,
              programmeYears: typeof data.programmeYears === "number" && Number.isFinite(data.programmeYears) && data.programmeYears > 0 ? data.programmeYears : null,
              semesterCount: typeof data.semesterCount === "number" && Number.isFinite(data.semesterCount) && data.semesterCount > 0 ? data.semesterCount : null,
              programmeDurationLabel: typeof data.programmeDurationLabel === "string" && data.programmeDurationLabel.trim() ? data.programmeDurationLabel.trim() : null,
              semesterCountLabel: typeof data.semesterCountLabel === "string" && data.semesterCountLabel.trim() ? data.semesterCountLabel.trim() : null,
              time: Date.now()
            }));
          } catch (_) {}
        } else {
          applyOverviewData(null, true);
        }
      })
      .catch(() => {
        if (seq < latestAppliedSeq) return;
        latestAppliedSeq = seq;
        applyOverviewData(null, true);
      })
      .finally(() => {
        if (inFlight === req) inFlight = null;
      });
    inFlight = req;
    return req;
  }

  // Hydrate immediately from last verified server snapshot if available (zero hardcoded defaults)
  try {
    const raw = localStorage.getItem("campussphere_stats_counts");
    if (raw) {
      const cached = JSON.parse(raw);
      if (cached && typeof cached === "object") {
        applyOverviewData(cached, false);
      }
    }
  } catch (_) {}

  // Immediate authoritative sync
  syncCounts();

  // 1. Cross-tab real-time listener: when admin creates/removes/updates accounts in another tab
  window.addEventListener("storage", function (e) {
    if (e.key === "campussphere_stats_trigger") {
      syncCounts(true);
    }
  });

  // 2. Tab focus listener: re-verify when switching back to this tab
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) syncCounts(true);
  });
  window.addEventListener("focus", function () {
    syncCounts(true);
  });

  // 3. Periodic heartbeat poller: matches existing 12s policy
  setInterval(function () {
    if (!document.hidden) syncCounts();
  }, 12000);

  window.CampusSphereSyncCounts = syncCounts;
})();
