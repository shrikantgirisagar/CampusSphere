// public/js/home-stats.js
// Dynamic Institutional Overview Statistics Synchronization ("CampusSphere at a Glance")
// Zero hardcoded fallback values; omits unavailable metrics individually and hides the section
// only when both metrics are unavailable. Preserves genuine zero counts.

(function () {
  const METRICS = [
    { key: "students", cardId: "studentStatCard", valueId: "homeStudentCountVal", label: "Registered Students" },
    { key: "faculty", cardId: "facultyStatCard", valueId: "homeFacultyCountVal", label: "Faculty Members" }
  ];

  function isValidCount(value) {
    return typeof value === "number" && Number.isFinite(value) && value >= 0;
  }

  function applyOverviewData(data, authoritative) {
    const section = document.getElementById("students-faculty-count");
    const grid = section ? section.querySelector(".hero-deck-grid") : null;
    let visibleCount = 0;

    for (const metric of METRICS) {
      const card = document.getElementById(metric.cardId);
      const el = document.getElementById(metric.valueId);
      if (!card || !el) continue;

      const rawVal = (data && typeof data === "object") ? data[metric.key] : undefined;
      if (isValidCount(rawVal)) {
        const formatted = Number(rawVal).toLocaleString();
        el.textContent = formatted;
        el.classList.remove("is-loading", "is-unavailable");
        card.hidden = false;
        card.setAttribute("aria-label", metric.label + ": " + formatted);
        visibleCount++;
      } else if (authoritative) {
        el.textContent = "";
        el.classList.remove("is-loading");
        el.classList.add("is-unavailable");
        card.hidden = true;
      } else {
        el.textContent = "--";
        el.classList.add("is-loading");
        el.classList.remove("is-unavailable");
        card.hidden = false;
        card.setAttribute("aria-label", metric.label + ": Loading");
        visibleCount++;
      }
    }

    if (grid) {
      grid.dataset.visibleCount = String(visibleCount);
    }
    if (section) {
      section.hidden = authoritative && visibleCount === 0;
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
              students: isValidCount(data.students) ? data.students : null,
              faculty: isValidCount(data.faculty) ? data.faculty : null,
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
