/**
 * HolaRise Admin Chart Engine (Chart.js v4 — Ghost x Directus Insights Craft)
 * - Lazy-loads self-hosted /assets/vendor/chart.umd.min.js ONLY inside /admin/
 * - Strict lifecycle registry (destroys previous Canvas instances to prevent leaks)
 * - 1:1 aligned with HolaRise Deep Forest (#145A40) & Sunrise (#B85D3B) tokens
 */
(function () {
  "use strict";

  const PALETTE = {
    forest: "#145a40",
    forestMid: "#2d8a67",
    forestLight: "#5bb590",
    forestSoft: "rgba(20, 90, 64, 0.14)",
    sunrise: "#b85d3b",
    sunriseSoft: "rgba(184, 93, 59, 0.15)",
    info: "#1d4ed8",
    infoSoft: "rgba(29, 78, 216, 0.12)",
    warn: "#d97706",
    danger: "#b91c1c",
    stone: "#9aa6a0",
    stoneSoft: "rgba(154, 166, 160, 0.22)",
    grid: "#eef1ee",
    ink: "#111815",
    inkMuted: "#6b7872",
    surface: "#ffffff",
  };

  const SERIES_COLORS = [
    PALETTE.forest,
    PALETTE.sunrise,
    PALETTE.forestMid,
    PALETTE.info,
    PALETTE.warn,
    PALETTE.stone,
  ];

  const instances = new Map();
  let loaderPromise = null;

  const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function ensureChartJs() {
    if (typeof window.Chart === "function") return Promise.resolve(window.Chart);
    if (loaderPromise) return loaderPromise;
    loaderPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/assets/vendor/chart.umd.min.js";
      script.async = true;
      script.onload = () => {
        if (typeof window.Chart === "function") {
          configureDefaults(window.Chart);
          resolve(window.Chart);
        } else {
          loaderPromise = null;
          reject(new Error("Chart.js loaded but window.Chart is unavailable"));
        }
      };
      script.onerror = () => {
        loaderPromise = null;
        reject(new Error("Không tải được thư viện đồ thị (/assets/vendor/chart.umd.min.js)."));
      };
      document.head.appendChild(script);
    });
    return loaderPromise;
  }

  function configureDefaults(Chart) {
    Chart.defaults.font.family = '"Be Vietnam Pro", system-ui, -apple-system, sans-serif';
    Chart.defaults.font.size = 12;
    Chart.defaults.color = PALETTE.inkMuted;
    Chart.defaults.borderColor = PALETTE.grid;
    Chart.defaults.responsive = true;
    Chart.defaults.maintainAspectRatio = false;
    Chart.defaults.animation = prefersReducedMotion() ? false : { duration: 360, easing: "easeOutQuart" };
    if (Chart.defaults.plugins?.tooltip) {
      Chart.defaults.plugins.tooltip.backgroundColor = "rgba(17, 24, 21, 0.94)";
      Chart.defaults.plugins.tooltip.titleColor = "#ffffff";
      Chart.defaults.plugins.tooltip.bodyColor = "#e7ece9";
      Chart.defaults.plugins.tooltip.padding = 10;
      Chart.defaults.plugins.tooltip.cornerRadius = 8;
      Chart.defaults.plugins.tooltip.displayColors = true;
      Chart.defaults.plugins.tooltip.boxPadding = 4;
    }
  }

  function destroy(key) {
    const existing = instances.get(key);
    if (existing) {
      try {
        existing.destroy();
      } catch {
        // Ignore stale canvas destruction errors
      }
      instances.delete(key);
    }
  }

  async function mount(key, canvas, config) {
    if (!canvas) return null;
    const Chart = await ensureChartJs();
    destroy(key);
    const existingOnCanvas = Chart.getChart?.(canvas);
    if (existingOnCanvas) {
      try {
        existingOnCanvas.destroy();
      } catch {
        // Ignore
      }
    }
    const chart = new Chart(canvas, config);
    instances.set(key, chart);
    return chart;
  }

  function fmtNum(n) {
    return Number(n || 0).toLocaleString("vi-VN");
  }

  function fmtDwell(sec) {
    const s = Math.max(0, Math.round(Number(sec || 0)));
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    return `${m}p ${s % 60}s`;
  }

  /**
   * 1. Overview: Dual Area/Line Registration & Check-in Trend (7d / 14d / 30d)
   */
  async function renderOverviewTrend(canvas, series, days = 30) {
    const slice = Array.isArray(series) ? series.slice(-Math.max(7, Math.min(30, Number(days) || 30))) : [];
    const labels = slice.map((d) => d.label || String(d.date || "").slice(5));
    const registered = slice.map((d) => Number(d.registered || 0));
    const attended = slice.map((d) => Number(d.attended || 0));

    return mount("overview-trend", canvas, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Đăng ký hợp lệ",
            data: registered,
            borderColor: PALETTE.forest,
            backgroundColor: PALETTE.forestSoft,
            borderWidth: 2.25,
            fill: true,
            tension: 0.34,
            pointRadius: slice.length <= 14 ? 3 : 2,
            pointHoverRadius: 5,
            pointBackgroundColor: PALETTE.forest,
          },
          {
            label: "Check-in có mặt",
            data: attended,
            borderColor: PALETTE.sunrise,
            backgroundColor: PALETTE.sunriseSoft,
            borderWidth: 2,
            fill: true,
            tension: 0.34,
            pointRadius: slice.length <= 14 ? 3 : 2,
            pointHoverRadius: 5,
            pointBackgroundColor: PALETTE.sunrise,
          },
        ],
      },
      options: {
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: {
            position: "top",
            align: "end",
            labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: "circle", padding: 14 },
          },
          tooltip: {
            callbacks: {
              title: (items) => {
                const idx = items?.[0]?.dataIndex ?? 0;
                return slice[idx]?.date ? `Ngày ${slice[idx].date}` : items?.[0]?.label || "";
              },
              label: (ctx) => ` ${ctx.dataset.label}: ${fmtNum(ctx.parsed.y)} người`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 8 },
          },
          y: {
            beginAtZero: true,
            ticks: { precision: 0, maxTicksLimit: 5 },
            grid: { color: PALETTE.grid },
          },
        },
      },
    });
  }

  /**
   * 2. Overview: Event Capacity vs Registered vs Attended Grouped Bar
   */
  async function renderEventPerformance(canvas, events) {
    const list = Array.isArray(events) ? events.slice(0, 6) : [];
    const labels = list.map((e) => e.shortTitle || e.title || "Sự kiện");
    return mount("overview-events", canvas, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Sức chứa",
            data: list.map((e) => Number(e.seatCapacity || 0)),
            backgroundColor: PALETTE.stoneSoft,
            borderColor: PALETTE.stone,
            borderWidth: 1,
            borderRadius: 5,
            barPercentage: 0.78,
            categoryPercentage: 0.74,
          },
          {
            label: "Đã giữ chỗ",
            data: list.map((e) => Number(e.booked || 0)),
            backgroundColor: PALETTE.forest,
            borderRadius: 5,
            barPercentage: 0.78,
            categoryPercentage: 0.74,
          },
          {
            label: "Có mặt thật",
            data: list.map((e) => Number(e.attended || 0)),
            backgroundColor: PALETTE.sunrise,
            borderRadius: 5,
            barPercentage: 0.78,
            categoryPercentage: 0.74,
          },
        ],
      },
      options: {
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: {
            position: "top",
            align: "end",
            labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: "rectRounded", padding: 12 },
          },
          tooltip: {
            callbacks: {
              title: (items) => {
                const ev = list[items?.[0]?.dataIndex ?? 0];
                return ev ? `${ev.title} (${ev.pillar})` : "";
              },
              afterBody: (items) => {
                const ev = list[items?.[0]?.dataIndex ?? 0];
                if (!ev) return "";
                const lines = [];
                if (ev.seatCapacity > 0) lines.push(`Lấp đầy chỗ: ${ev.fillRate}%`);
                if (ev.booked > 0) lines.push(`Tỷ lệ show-up: ${ev.showupRate}%`);
                return lines;
              },
            },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { maxRotation: 0, font: { size: 11 } } },
          y: { beginAtZero: true, ticks: { precision: 0, maxTicksLimit: 5 }, grid: { color: PALETTE.grid } },
        },
      },
    });
  }

  /**
   * 3. Shared Doughnut with crisp center readout (Tasks / Status / Audience / Sources)
   */
  async function renderDoughnut(key, canvas, { labels = [], values = [], colors = SERIES_COLORS, unit = "" } = {}) {
    const total = values.reduce((a, b) => a + Number(b || 0), 0);
    return mount(key, canvas, {
      type: "doughnut",
      data: {
        labels,
        datasets: [
          {
            data: values.map((v) => Number(v || 0)),
            backgroundColor: colors.slice(0, Math.max(labels.length, 1)),
            borderColor: PALETTE.surface,
            borderWidth: 2,
            hoverOffset: 5,
          },
        ],
      },
      options: {
        cutout: "66%",
        plugins: {
          legend: {
            position: "right",
            labels: {
              boxWidth: 10,
              boxHeight: 10,
              usePointStyle: true,
              pointStyle: "circle",
              padding: 10,
              font: { size: 11.5 },
            },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const val = Number(ctx.parsed || 0);
                const pct = total > 0 ? Math.round((val / total) * 100) : 0;
                return ` ${ctx.label}: ${fmtNum(val)}${unit ? ` ${unit}` : ""} (${pct}%)`;
              },
            },
          },
        },
      },
    });
  }

  /**
   * 4. Analytics: Multi-series Traffic & Engagement Chart (Views + Sessions OR Dwell)
   */
  async function renderAnalyticsTraffic(canvas, series, mode = "traffic") {
    const list = Array.isArray(series) ? series : [];
    const labels = list.map((d) => String(d.date || "").slice(5));

    if (mode === "dwell") {
      return mount("analytics-traffic", canvas, {
        type: "line",
        data: {
          labels,
          datasets: [
            {
              label: "Thời gian ở lại TB (giây)",
              data: list.map((d) => Number(d.avgDwellSec || 0)),
              borderColor: PALETTE.sunrise,
              backgroundColor: PALETTE.sunriseSoft,
              borderWidth: 2.25,
              fill: true,
              tension: 0.35,
              pointRadius: 2.5,
              pointHoverRadius: 5,
            },
          ],
        },
        options: {
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: { position: "top", align: "end", labels: { usePointStyle: true, boxWidth: 9 } },
            tooltip: {
              callbacks: {
                title: (items) => {
                  const row = list[items?.[0]?.dataIndex ?? 0];
                  return row ? `Ngày ${row.date}` : "";
                },
                label: (ctx) => ` Ở lại trung bình: ${fmtDwell(ctx.parsed.y)}`,
              },
            },
          },
          scales: {
            x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } },
            y: {
              beginAtZero: true,
              ticks: { callback: (v) => fmtDwell(v), maxTicksLimit: 5 },
              grid: { color: PALETTE.grid },
            },
          },
        },
      });
    }

    return mount("analytics-traffic", canvas, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            type: "bar",
            label: "Lượt xem trang",
            data: list.map((d) => Number(d.views || 0)),
            backgroundColor: "rgba(20, 90, 64, 0.78)",
            hoverBackgroundColor: PALETTE.forest,
            borderRadius: 4,
            maxBarThickness: 22,
          },
          {
            type: "line",
            label: "Phiên truy cập",
            data: list.map((d) => Number(d.sessions || 0)),
            borderColor: PALETTE.sunrise,
            backgroundColor: PALETTE.sunrise,
            borderWidth: 2,
            tension: 0.32,
            pointRadius: 2.5,
            pointHoverRadius: 5,
            fill: false,
          },
        ],
      },
      options: {
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { position: "top", align: "end", labels: { usePointStyle: true, boxWidth: 9 } },
          tooltip: {
            callbacks: {
              title: (items) => {
                const row = list[items?.[0]?.dataIndex ?? 0];
                return row ? `Ngày ${row.date}` : "";
              },
              afterBody: (items) => {
                const row = list[items?.[0]?.dataIndex ?? 0];
                return row && row.avgDwellSec > 0 ? [`Ở lại TB: ${fmtDwell(row.avgDwellSec)}`] : [];
              },
            },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } },
          y: { beginAtZero: true, ticks: { precision: 0, maxTicksLimit: 5 }, grid: { color: PALETTE.grid } },
        },
      },
    });
  }

  /**
   * 5. Analytics Funnel: Horizontal Grouped Bar for Event Conversion & Show-up
   */
  async function renderFunnelBars(canvas, events) {
    const list = Array.isArray(events) ? events.slice(0, 8) : [];
    return mount("analytics-funnel", canvas, {
      type: "bar",
      data: {
        labels: list.map((e) => (e.title.length > 28 ? `${e.title.slice(0, 27)}…` : e.title)),
        datasets: [
          {
            label: "Đăng ký hợp lệ",
            data: list.map((e) => Number(e.registered || 0)),
            backgroundColor: PALETTE.forest,
            borderRadius: 4,
            barThickness: 12,
          },
          {
            label: "Check-in có mặt",
            data: list.map((e) => Number(e.attended || 0)),
            backgroundColor: PALETTE.sunrise,
            borderRadius: 4,
            barThickness: 12,
          },
        ],
      },
      options: {
        indexAxis: "y",
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { position: "top", align: "end", labels: { usePointStyle: true, boxWidth: 9 } },
          tooltip: {
            callbacks: {
              afterBody: (items) => {
                const ev = list[items?.[0]?.dataIndex ?? 0];
                if (!ev) return [];
                const extra = [`Lượt xem thư mời: ${fmtNum(ev.pageViews)}`];
                if (ev.pageViews > 0) extra.push(`Chuyển đổi xem → đăng ký: ${ev.conversionRate}%`);
                if (ev.registered > 0) extra.push(`Tỷ lệ show-up: ${ev.showupRate}%`);
                return extra;
              },
            },
          },
        },
        scales: {
          x: { beginAtZero: true, ticks: { precision: 0, maxTicksLimit: 6 }, grid: { color: PALETTE.grid } },
          y: { grid: { display: false }, ticks: { font: { size: 11.5 } } },
        },
      },
    });
  }

  /**
   * 6. Analytics Speed: Lighthouse Score History Line Chart (Perf vs SEO)
   */
  async function renderPsiHistory(canvas, history) {
    const list = Array.isArray(history) ? [...history].slice(0, 12).reverse() : [];
    return mount("analytics-psi", canvas, {
      type: "line",
      data: {
        labels: list.map((h) => String(h.createdAt || "").slice(5, 10)),
        datasets: [
          {
            label: "Performance",
            data: list.map((h) => Number(h.perfScore || 0)),
            borderColor: PALETTE.forest,
            backgroundColor: PALETTE.forestSoft,
            borderWidth: 2,
            tension: 0.3,
            pointRadius: 3.5,
          },
          {
            label: "SEO",
            data: list.map((h) => Number(h.seoScore || 0)),
            borderColor: PALETTE.info,
            backgroundColor: PALETTE.infoSoft,
            borderWidth: 2,
            tension: 0.3,
            pointRadius: 3.5,
          },
        ],
      },
      options: {
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { position: "top", align: "end", labels: { usePointStyle: true, boxWidth: 9 } },
          tooltip: {
            callbacks: {
              title: (items) => {
                const h = list[items?.[0]?.dataIndex ?? 0];
                if (!h) return "";
                const path = String(h.url || "").replace("https://holarise.org", "") || "/";
                return `${path} (${h.strategy === "desktop" ? "Desktop" : "Mobile"})`;
              },
              afterBody: (items) => {
                const h = list[items?.[0]?.dataIndex ?? 0];
                return h ? [`LCP: ${(Number(h.lcpMs || 0) / 1000).toFixed(2)}s`] : [];
              },
            },
          },
        },
        scales: {
          x: { grid: { display: false } },
          y: { min: 0, max: 100, ticks: { stepSize: 25 }, grid: { color: PALETTE.grid } },
        },
      },
    });
  }

  window.__holariseCharts = {
    PALETTE,
    SERIES_COLORS,
    ensureChartJs,
    destroy,
    mount,
    renderOverviewTrend,
    renderEventPerformance,
    renderDoughnut,
    renderAnalyticsTraffic,
    renderFunnelBars,
    renderPsiHistory,
  };
})();
