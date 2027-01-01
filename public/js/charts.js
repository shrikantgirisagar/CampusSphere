/* ============================================================================
   CampusSphere Analytics & Chart Rendering Module (public/js/charts.js)
   Vendor Chart.js integration for attendance progress and academic marks analytics.
   ============================================================================ */

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    const charts = factory();
    root.CampusSphereCharts = charts;
    if (typeof window !== "undefined") {
      window.renderAttendanceChart = window.renderAttendanceChart || charts.renderAttendanceChart;
      window.renderMarksChart = window.renderMarksChart || charts.renderMarksChart;
      window.destroyChartInstance = window.destroyChartInstance || charts.destroyChartInstance;
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const chartInstances = new Map();
  const chartDataSignatures = new Map();

  const PALETTE = {
    navy: "#102A56",
    deepNavy: "#0B1F42",
    royal: "#2563EB",
    bright: "#3B82F6",
    sky: "#60A5FA",
    softBlue: "#DBEAFE",
    paleBlue: "#EFF6FF",
    text: "#172B4D",
    muted: "#71829D",
    border: "#E1EAF6",
    success: "#15803D",
    successSoft: "rgba(21, 128, 61, 0.85)",
    warning: "#B45309",
    warningSoft: "rgba(217, 119, 6, 0.85)",
    danger: "#B91C1C",
    dangerSoft: "rgba(220, 38, 38, 0.85)"
  };

  function getAnimationConfig(disableAnimation = false) {
    if (disableAnimation) return false;
    if (typeof document !== "undefined") {
      const contentEl = document.getElementById("content");
      if (contentEl && contentEl.classList.contains("cs-stable-update")) {
        return false;
      }
    }
    if (typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return false;
    }
    return { duration: 650, easing: "easeOutQuart" };
  }

  function prepareChartRender(canvasId, rows) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return { canvas: null, skip: true, skipAnim: false };
    const sig = JSON.stringify(rows);
    const prevSig = chartDataSignatures.get(canvasId);
    const existing = chartInstances.get(canvasId);
    if (prevSig === sig && existing && existing.canvas === canvas) {
      return { canvas, skip: true, skipAnim: true };
    }
    const skipAnim = prevSig === sig;
    destroyChartInstance(canvasId);
    chartDataSignatures.set(canvasId, sig);
    return { canvas, skip: false, skipAnim };
  }

  function getTooltipConfig(labelCallback) {
    const cfg = {
      backgroundColor: PALETTE.navy,
      titleColor: "#FFFFFF",
      bodyColor: "#DBEAFE",
      borderColor: "rgba(96, 165, 250, 0.35)",
      borderWidth: 1,
      cornerRadius: 10,
      padding: 12,
      titleFont: { family: "\"DM Sans\", sans-serif", size: 12, weight: "700" },
      bodyFont: { family: "\"DM Sans\", sans-serif", size: 12, weight: "500" },
      displayColors: true,
      boxPadding: 5
    };
    if (typeof labelCallback === "function") {
      cfg.callbacks = { label: labelCallback };
    }
    return cfg;
  }

  function destroyChartInstance(canvasId) {
    if (chartInstances.has(canvasId)) {
      try {
        const inst = chartInstances.get(canvasId);
        if (inst && typeof inst.destroy === "function") {
          inst.destroy();
        }
      } catch (_) {}
      chartInstances.delete(canvasId);
    }
  }

  function renderAttendanceChart(canvasId, subjectData) {
    if (typeof Chart === "undefined") {
      console.warn("Chart.js vendor library is not loaded.");
      return null;
    }

    const rows = Array.isArray(subjectData) ? subjectData : [];
    const prep = prepareChartRender(canvasId, rows);
    if (prep.skip) return chartInstances.get(canvasId) || null;
    const canvas = prep.canvas;
    const labels = rows.map(s => s.short || s.name || "Subject");
    const values = rows.map(s => Number(s.pct ?? s.attPct ?? 0));
    const colors = values.map(val => val >= 75 ? PALETTE.royal : (val >= 60 ? PALETTE.warningSoft : PALETTE.dangerSoft));
    const borders = values.map(val => val >= 75 ? PALETTE.navy : (val >= 60 ? PALETTE.warning : PALETTE.danger));

    try {
      const chart = new Chart(canvas, {
        type: "bar",
        data: {
          labels,
          datasets: [{
            label: "Attendance %",
            data: values,
            backgroundColor: colors,
            borderColor: borders,
            borderWidth: 1.5,
            borderRadius: 8,
            maxBarThickness: 42
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: getAnimationConfig(prep.skipAnim),
          plugins: {
            legend: { display: false },
            tooltip: getTooltipConfig(ctx => {
              const row = rows[ctx.dataIndex] || {};
              const detail = (typeof row.attended === "number" && typeof row.taken === "number")
                ? ` (${row.attended}/${row.taken} classes)`
                : "";
              return `Attendance: ${ctx.raw}%${detail}`;
            })
          },
          scales: {
            y: {
              beginAtZero: true,
              max: 100,
              grid: { color: PALETTE.border },
              border: { display: false },
              ticks: {
                color: PALETTE.muted,
                font: { family: "\"DM Sans\", sans-serif", size: 11, weight: "500" },
                callback: v => `${v}%`
              }
            },
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: {
                color: PALETTE.text,
                font: { family: "\"DM Sans\", sans-serif", size: 11, weight: "600" }
              }
            }
          }
        }
      });

      chartInstances.set(canvasId, chart);
      return chart;
    } catch (err) {
      console.warn("Failed to render attendance chart:", err);
      return null;
    }
  }

  function renderMarksChart(canvasId, marksData) {
    if (typeof Chart === "undefined") {
      console.warn("Chart.js vendor library is not loaded.");
      return null;
    }

    const rows = Array.isArray(marksData) ? marksData : [];
    const prep = prepareChartRender(canvasId, rows);
    if (prep.skip) return chartInstances.get(canvasId) || null;
    const canvas = prep.canvas;
    const labels = rows.map(m => m.short || m.name || "Subject");
    const values = rows.map(m => Number(m.pct ?? m.tot ?? m.total ?? 0));
    const usesPct = rows.some(m => typeof m.pct === "number");
    const maxVal = usesPct ? 100 : Math.max(50, ...rows.map(m => Number(m.max || 50)));

    try {
      const ctx = canvas.getContext("2d");
      const gradient = ctx ? ctx.createLinearGradient(0, 0, 0, 240) : PALETTE.royal;
      if (ctx && typeof gradient !== "string") {
        gradient.addColorStop(0, PALETTE.royal);
        gradient.addColorStop(1, PALETTE.sky);
      }

      const chart = new Chart(canvas, {
        type: "bar",
        data: {
          labels,
          datasets: [{
            label: usesPct ? "Internal Marks (%)" : "Total Marks",
            data: values,
            backgroundColor: gradient,
            borderColor: PALETTE.navy,
            borderWidth: 1,
            borderRadius: 8,
            maxBarThickness: 42
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: getAnimationConfig(prep.skipAnim),
          plugins: {
            legend: { display: false },
            tooltip: getTooltipConfig(ctxItem => {
              const row = rows[ctxItem.dataIndex] || {};
              if (row.display) return `Marks: ${row.display}${typeof row.pct === "number" ? ` (${row.pct}%)` : ""}`;
              return `${ctxItem.dataset.label}: ${ctxItem.raw}${usesPct ? "%" : ""}`;
            })
          },
          scales: {
            y: {
              beginAtZero: true,
              max: maxVal,
              grid: { color: PALETTE.border },
              border: { display: false },
              ticks: {
                color: PALETTE.muted,
                font: { family: "\"DM Sans\", sans-serif", size: 11, weight: "500" },
                callback: v => usesPct ? `${v}%` : v
              }
            },
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: {
                color: PALETTE.text,
                font: { family: "\"DM Sans\", sans-serif", size: 11, weight: "600" }
              }
            }
          }
        }
      });

      chartInstances.set(canvasId, chart);
      return chart;
    } catch (err) {
      console.warn("Failed to render marks chart:", err);
      return null;
    }
  }

  function renderFacultyEnrollmentChart(canvasId, classRows) {
    if (typeof Chart === "undefined") return null;
    const rows = Array.isArray(classRows) ? classRows : [];
    const prep = prepareChartRender(canvasId, rows);
    if (prep.skip) return chartInstances.get(canvasId) || null;
    const canvas = prep.canvas;
    const labels = rows.map(r => r.label || "Class");
    const values = rows.map(r => Number(r.students || 0));

    try {
      const ctx = canvas.getContext("2d");
      const gradient = ctx ? ctx.createLinearGradient(0, 0, 0, 220) : PALETTE.royal;
      if (ctx && typeof gradient !== "string") {
        gradient.addColorStop(0, PALETTE.navy);
        gradient.addColorStop(1, PALETTE.royal);
      }
      const chart = new Chart(canvas, {
        type: "bar",
        data: {
          labels,
          datasets: [{
            label: "Enrolled Students",
            data: values,
            backgroundColor: gradient,
            borderRadius: 8,
            maxBarThickness: 46
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: getAnimationConfig(prep.skipAnim),
          plugins: {
            legend: { display: false },
            tooltip: getTooltipConfig(c => `Enrolled Students: ${c.raw}`)
          },
          scales: {
            y: {
              beginAtZero: true,
              grid: { color: PALETTE.border },
              border: { display: false },
              ticks: { precision: 0, color: PALETTE.muted, font: { family: "\"DM Sans\", sans-serif", size: 11 } }
            },
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: { color: PALETTE.text, font: { family: "\"DM Sans\", sans-serif", size: 11, weight: "600" } }
            }
          }
        }
      });
      chartInstances.set(canvasId, chart);
      return chart;
    } catch (err) {
      console.warn("Failed to render faculty enrollment chart:", err);
      return null;
    }
  }

  function renderFacultyResourcesChart(canvasId, classRows) {
    if (typeof Chart === "undefined") return null;
    const rows = Array.isArray(classRows) ? classRows : [];
    const prep = prepareChartRender(canvasId, rows);
    if (prep.skip) return chartInstances.get(canvasId) || null;
    const canvas = prep.canvas;
    const labels = rows.map(r => r.label || "Class");

    try {
      const chart = new Chart(canvas, {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              label: "Assignments",
              data: rows.map(r => Number(r.assignments || 0)),
              backgroundColor: PALETTE.royal,
              borderRadius: 6,
              maxBarThickness: 28
            },
            {
              label: "Study Notes",
              data: rows.map(r => Number(r.notes || 0)),
              backgroundColor: PALETTE.sky,
              borderRadius: 6,
              maxBarThickness: 28
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: getAnimationConfig(prep.skipAnim),
          plugins: {
            legend: {
              position: "top",
              align: "end",
              labels: {
                usePointStyle: true,
                pointStyle: "circle",
                boxWidth: 8,
                color: PALETTE.text,
                font: { family: "\"DM Sans\", sans-serif", size: 11.5, weight: "600" }
              }
            },
            tooltip: getTooltipConfig()
          },
          scales: {
            y: {
              beginAtZero: true,
              grid: { color: PALETTE.border },
              border: { display: false },
              ticks: { precision: 0, color: PALETTE.muted, font: { family: "\"DM Sans\", sans-serif", size: 11 } }
            },
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: { color: PALETTE.text, font: { family: "\"DM Sans\", sans-serif", size: 11, weight: "600" } }
            }
          }
        }
      });
      chartInstances.set(canvasId, chart);
      return chart;
    } catch (err) {
      console.warn("Failed to render faculty resources chart:", err);
      return null;
    }
  }

  function renderAdminStudentsChart(canvasId, semStudentRows) {
    if (typeof Chart === "undefined") return null;
    const rows = Array.isArray(semStudentRows) ? semStudentRows : [];
    const prep = prepareChartRender(canvasId, rows);
    if (prep.skip) return chartInstances.get(canvasId) || null;
    const canvas = prep.canvas;
    try {
      const ctx = canvas.getContext("2d");
      const gradient = ctx ? ctx.createLinearGradient(0, 0, 0, 220) : PALETTE.royal;
      if (ctx && typeof gradient !== "string") {
        gradient.addColorStop(0, PALETTE.royal);
        gradient.addColorStop(1, PALETTE.sky);
      }
      const chart = new Chart(canvas, {
        type: "bar",
        data: {
          labels: rows.map(r => r.label),
          datasets: [{
            label: "Students",
            data: rows.map(r => Number(r.count || 0)),
            backgroundColor: gradient,
            borderRadius: 8,
            maxBarThickness: 38
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: getAnimationConfig(prep.skipAnim),
          plugins: {
            legend: { display: false },
            tooltip: getTooltipConfig(c => `Registered Students: ${c.raw}`)
          },
          scales: {
            y: {
              beginAtZero: true,
              grid: { color: PALETTE.border },
              border: { display: false },
              ticks: { precision: 0, color: PALETTE.muted, font: { family: "\"DM Sans\", sans-serif", size: 11 } }
            },
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: { color: PALETTE.text, font: { family: "\"DM Sans\", sans-serif", size: 11, weight: "600" } }
            }
          }
        }
      });
      chartInstances.set(canvasId, chart);
      return chart;
    } catch (err) {
      console.warn("Failed to render admin students chart:", err);
      return null;
    }
  }

  function renderAdminSubjectsChart(canvasId, semSubjectRows) {
    if (typeof Chart === "undefined") return null;
    const rows = Array.isArray(semSubjectRows) ? semSubjectRows : [];
    const prep = prepareChartRender(canvasId, rows);
    if (prep.skip) return chartInstances.get(canvasId) || null;
    const canvas = prep.canvas;
    try {
      const chart = new Chart(canvas, {
        type: "bar",
        data: {
          labels: rows.map(r => r.label),
          datasets: [
            {
              label: "Theory",
              data: rows.map(r => Number(r.theory || 0)),
              backgroundColor: PALETTE.navy,
              borderRadius: 6,
              maxBarThickness: 24
            },
            {
              label: "Labs",
              data: rows.map(r => Number(r.labs || 0)),
              backgroundColor: PALETTE.bright,
              borderRadius: 6,
              maxBarThickness: 24
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: getAnimationConfig(prep.skipAnim),
          plugins: {
            legend: {
              position: "top",
              align: "end",
              labels: {
                usePointStyle: true,
                pointStyle: "circle",
                boxWidth: 8,
                color: PALETTE.text,
                font: { family: "\"DM Sans\", sans-serif", size: 11.5, weight: "600" }
              }
            },
            tooltip: getTooltipConfig()
          },
          scales: {
            y: {
              beginAtZero: true,
              grid: { color: PALETTE.border },
              border: { display: false },
              ticks: { precision: 0, color: PALETTE.muted, font: { family: "\"DM Sans\", sans-serif", size: 11 } }
            },
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: { color: PALETTE.text, font: { family: "\"DM Sans\", sans-serif", size: 11, weight: "600" } }
            }
          }
        }
      });
      chartInstances.set(canvasId, chart);
      return chart;
    } catch (err) {
      console.warn("Failed to render admin subjects chart:", err);
      return null;
    }
  }

  function renderAdminDivisionChart(canvasId, divisionRows) {
    if (typeof Chart === "undefined") return null;
    const rows = Array.isArray(divisionRows) ? divisionRows : [];
    const prep = prepareChartRender(canvasId, rows);
    if (prep.skip) return chartInstances.get(canvasId) || null;
    const canvas = prep.canvas;
    const swatches = [PALETTE.navy, PALETTE.royal, PALETTE.bright, PALETTE.sky, "#0284C7", "#93C5FD"];

    try {
      const chart = new Chart(canvas, {
        type: "doughnut",
        data: {
          labels: rows.map(r => r.label),
          datasets: [{
            data: rows.map(r => Number(r.count || 0)),
            backgroundColor: rows.map((_, i) => swatches[i % swatches.length]),
            borderColor: "#FFFFFF",
            borderWidth: 2,
            hoverOffset: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "62%",
          animation: getAnimationConfig(prep.skipAnim),
          plugins: {
            legend: {
              position: "bottom",
              labels: {
                usePointStyle: true,
                pointStyle: "circle",
                padding: 14,
                color: PALETTE.text,
                font: { family: "\"DM Sans\", sans-serif", size: 11.5, weight: "600" }
              }
            },
            tooltip: getTooltipConfig(c => `${c.label}: ${c.raw} student${c.raw === 1 ? "" : "s"}`)
          }
        }
      });
      chartInstances.set(canvasId, chart);
      return chart;
    } catch (err) {
      console.warn("Failed to render admin division chart:", err);
      return null;
    }
  }

  return {
    PALETTE,
    destroyChartInstance,
    renderAttendanceChart,
    renderMarksChart,
    renderFacultyEnrollmentChart,
    renderFacultyResourcesChart,
    renderAdminStudentsChart,
    renderAdminSubjectsChart,
    renderAdminDivisionChart
  };
});
