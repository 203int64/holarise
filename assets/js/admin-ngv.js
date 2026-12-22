/**
 * HolaRise NGV (Người Giúp Việc) Workspace inside /admin/
 * Luma x Ghost Mobile-First Standard — 3 non-overlapping views:
 * - today    : Next shift focus card (1 primary CTA) + unified checklist & Ban tasks
 * - checkin  : Sticky headcount, in-place search & status filter, QR scan, Walk-in dialog
 * - schedule : Teammates, Run-of-Show brief, anonymous coordinator summary & upcoming events
 */
(function () {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const CACHE_KEY = "holarise_ngv_workspace_v4";
  const VIEW_ALIASES = {
    today: "today",
    dashboard: "today",
    tasks: "today",
    checkin: "checkin",
    schedule: "schedule",
    shifts: "schedule",
    timeline: "schedule",
  };
  const VIEW_TITLES = {
    today: "Hôm nay",
    checkin: "Check-in tại cửa",
    schedule: "Lịch & Đội",
  };
  const TASK_STATUS_LABEL = {
    todo: "Cần làm",
    in_progress: "Đang làm",
    review: "Chờ duyệt",
    done: "Đã xong",
  };
  const PRIORITY_LABEL = {
    urgent: "Gấp",
    high: "Quan trọng",
  };

  const state = {
    user: null,
    shifts: [],
    upcomingEvents: [],
    tasks: [],
    serviceRecord: { completedTasks: 0, openTasks: 0, eventsServed: 0 },
    view: "today",
    selectedShiftId: "",
    loading: false,
    syncTimer: null,
    active: false,
    checkinEventId: "",
    checkinData: null,
    checkinSearch: "",
    checkinFilter: "all", // all | pending | checked
    checkinQrOpen: false,
    checkinShellEventId: "",
    qrStream: null,
    qrRaf: 0,
  };

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#x27;");
  }

  function toast(msg, type = "info") {
    const stack = $("#toast-stack");
    if (!stack) return;
    const el = document.createElement("div");
    el.className = `toast toast--${type}`;
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => {
      el.classList.add("is-leaving");
      setTimeout(() => el.remove(), 260);
    }, 3200);
  }

  async function api(url, { method = "GET", body } = {}) {
    const opts = { method, credentials: "same-origin", headers: {} };
    if (body !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({ ok: false, error: { message: "Phản hồi không hợp lệ." } }));
    if (!res.ok || data.ok === false) {
      throw new Error(data?.error?.message || `Lỗi máy chủ (${res.status})`);
    }
    return data;
  }

  function formatTodayShort() {
    try {
      return new Date().toLocaleDateString("vi-VN", {
        weekday: "long",
        day: "2-digit",
        month: "2-digit",
      });
    } catch {
      return "";
    }
  }

  function formatDueDate(iso) {
    if (!iso) return "";
    const s = String(iso).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [, m, d] = s.split("-");
      return `${d}/${m}`;
    }
    return s;
  }

  function parseDateBadge(isoDate) {
    const s = String(isoDate || "").slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [, m, d] = s.split("-");
      return { day: d, month: `TH${Number(m)}` };
    }
    return { day: "--", month: "HOLA" };
  }

  function computeCountdownText(ev) {
    if (!ev?.date) return "";
    const datePart = String(ev.date).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return "";
    const m = String(ev.time || "").match(/(\d{1,2}):(\d{2})/);
    const hh = m ? String(m[1]).padStart(2, "0") : "19";
    const mm = m ? String(m[2]).padStart(2, "0") : "00";
    const target = new Date(`${datePart}T${hh}:${mm}:00+07:00`);
    if (Number.isNaN(target.getTime())) return "";
    const diffMs = target.getTime() - Date.now();
    if (diffMs < -3 * 3600 * 1000) return "Đã diễn ra";
    if (diffMs <= 0) return "Đang diễn ra";
    const mins = Math.round(diffMs / 60000);
    if (mins < 60) return `Còn ${mins} phút`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `Còn ${hours} giờ`;
    return `Còn ${Math.ceil(hours / 24)} ngày`;
  }

  function parseRunOfShowLines(outline) {
    const rawLines = String(outline || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!rawLines.length) return [];

    const nowVn = new Date(Date.now() + 7 * 3600 * 1000);
    const nowMin = nowVn.getUTCHours() * 60 + nowVn.getUTCMinutes();

    return rawLines.map((line) => {
      const match = line.match(/^(\d{1,2}:\d{2})(?:\s*[–\-]\s*(\d{1,2}:\d{2}))?\s*[·•:\-–]?\s*(.*)$/);
      if (!match) {
        return { timeLabel: "Mốc", text: line, state: "upcoming" };
      }
      const start = match[1];
      const end = match[2] || "";
      const text = match[3] || line;
      const toMin = (t) => {
        const [h, m] = t.split(":").map(Number);
        return h * 60 + m;
      };
      const sMin = toMin(start);
      const eMin = end ? toMin(end) : sMin + 30;
      let slotState = "upcoming";
      if (nowMin >= sMin && nowMin <= eMin) slotState = "now";
      else if (nowMin > eMin) slotState = "passed";
      return {
        timeLabel: end ? `${start} – ${end}` : start,
        text,
        state: slotState,
      };
    });
  }

  function isShiftFinished(sh) {
    if (!sh) return false;
    if (sh.eventFinished === true || sh.event?.isFinished === true || sh.event?.kind === "past") return true;
    return computeCountdownText(sh.event) === "Đã diễn ra";
  }

  function getActiveShifts() {
    return state.shifts.filter((s) => !isShiftFinished(s));
  }

  function getPastShifts() {
    return state.shifts.filter((s) => isShiftFinished(s));
  }

  function getSelectedShift() {
    const active = getActiveShifts();
    if (!active.length) return null;
    const found = active.find((s) => s.id === state.selectedShiftId);
    if (found) return found;
    state.selectedShiftId = active[0].id;
    return active[0];
  }

  function getPrimaryBanLabel() {
    const sh = getSelectedShift();
    if (sh?.roleTitle) return `${sh.isLead ? "★ " : ""}${sh.roleTitle}`;
    if (state.user?.ngvDepartment) return String(state.user.ngvDepartment).split(/[,;]+/)[0].trim();
    if (state.user?.department) return state.user.department;
    return "Người Giúp Việc";
  }

  function isUserInteracting() {
    const active = document.activeElement;
    if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName) && $("#panel-ngv-home")?.contains(active)) {
      return true;
    }
    if (state.qrStream) return true;
    if ($("#ngv-walkin-dialog")?.open) return true;
    return false;
  }

  function syncSidebarNav() {
    const activeShifts = getActiveShifts();
    const openChecklist = activeShifts.reduce(
      (s, sh) => s + Math.max(0, Number(sh.checklistTotal || 0) - Number(sh.checklistDone || 0)),
      0
    );
    const openTasks = state.tasks.filter((t) => t.status !== "done" && !t.isClosedEventLiveTask).length;
    const totalOpenWork = openChecklist + openTasks;

    ["#badge-ngv-open", "#badge-ngv-open-mobile"].forEach((sel) => {
      const el = $(sel);
      if (!el) return;
      el.hidden = totalOpenWork <= 0;
      el.textContent = String(totalOpenWork);
    });
    const badgeShifts = $("#badge-ngv-shifts");
    if (badgeShifts) {
      badgeShifts.hidden = activeShifts.length <= 0;
      badgeShifts.textContent = String(activeShifts.length);
    }

    const canCheckinAny = Boolean(state.user?.canCheckin) || activeShifts.some((s) => s.canCheckin);
    const isNgvRole = state.user?.canonicalRole === "ngv" || document.body.getAttribute("data-role-theme") === "ngv";
    ["#ngv-nav-checkin", "#ngv-nav-checkin-mobile"].forEach((sel) => {
      const el = $(sel);
      if (el && isNgvRole) {
        el.hidden = !canCheckinAny;
      }
    });

    if (state.active) {
      $$("[data-ngv-nav]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.getAttribute("data-ngv-nav") === state.view);
      });
      const title = VIEW_TITLES[state.view] || "Hôm nay";
      const mobileTitle = $("#mobile-page-title");
      if (mobileTitle) mobileTitle.textContent = title;
      const desktopTitle = $("#desktop-page-title");
      if (desktopTitle) desktopTitle.textContent = title;
      const desktopGroup = $("#desktop-page-group");
      if (desktopGroup) desktopGroup.textContent = "Không gian NGV";
    }
  }

  function setView(nextView) {
    const resolved = VIEW_ALIASES[nextView] || "today";
    const changed = state.view !== resolved;
    state.view = resolved;
    syncSidebarNav();
    if (resolved !== "checkin") {
      stopQrScanner();
      state.checkinShellEventId = "";
    }
    renderWorkspace();
    if (resolved === "checkin") {
      const readyShift =
        state.shifts.find((s) => s.canCheckin && s.consentAcceptedAt && s.event?.id === state.checkinEventId) ||
        state.shifts.find((s) => s.canCheckin && s.consentAcceptedAt && s.event?.id);
      if (readyShift?.event?.id) {
        openCheckin(readyShift.event.id);
      }
    }
    if (changed) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  function hydrateFromCache() {
    try {
      const raw = sessionStorage.getItem(CACHE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.shifts)) state.shifts = parsed.shifts;
      if (Array.isArray(parsed?.upcomingEvents)) state.upcomingEvents = parsed.upcomingEvents;
      if (Array.isArray(parsed?.tasks)) state.tasks = parsed.tasks;
      if (parsed?.serviceRecord) state.serviceRecord = parsed.serviceRecord;
    } catch {}
  }

  function saveToCache() {
    try {
      sessionStorage.setItem(
        CACHE_KEY,
        JSON.stringify({
          shifts: state.shifts,
          upcomingEvents: state.upcomingEvents,
          tasks: state.tasks,
          serviceRecord: state.serviceRecord,
          savedAt: Date.now(),
        })
      );
    } catch {}
  }

  function renderShiftSwitcher() {
    const activeShifts = getActiveShifts();
    if (activeShifts.length <= 1) return "";
    const current = getSelectedShift();
    return `<div class="ngv-switcher" role="tablist" aria-label="Chọn ca trực">
      ${activeShifts
        .map((sh) => {
          const active = sh.id === current?.id;
          return `<button type="button" role="tab" aria-selected="${active}" class="ngv-switch-pill${active ? " is-active" : ""}" data-ngv-select-shift="${esc(sh.id)}">
            ${esc(sh.event?.title || sh.roleTitle)}
          </button>`;
        })
        .join("")}
    </div>`;
  }

  function renderTaskItem(tk) {
    const isDone = tk.status === "done";
    const nextStatus = isDone ? "in_progress" : tk.status === "todo" ? "in_progress" : "done";
    const nextLabel = isDone ? "Mở lại" : tk.status === "todo" ? "Bắt đầu" : "Xong ✓";
    const metaBits = [
      tk.department || "",
      tk.dueAt ? `Hạn ${formatDueDate(tk.dueAt)}` : "",
      tk.priority && PRIORITY_LABEL[tk.priority] ? PRIORITY_LABEL[tk.priority] : "",
    ].filter(Boolean);

    return `<div class="ngv-work-row${isDone ? " is-done" : ""}" data-ngv-task-row="${esc(tk.id)}">
      <div class="ngv-work-body">
        <div class="ngv-work-title">${esc(tk.title)}</div>
        ${
          metaBits.length || tk.eventTitle
            ? `<div class="ngv-work-meta">
                ${tk.status === "in_progress" ? '<span class="ngv-dot-status">Đang làm</span>' : ""}
                ${esc(metaBits.join(" · "))}
                ${tk.eventTitle ? ` · ${esc(tk.eventTitle)}` : ""}
              </div>`
            : ""
        }
        ${tk.description ? `<p class="ngv-work-desc">${esc(tk.description)}</p>` : ""}
      </div>
      <button type="button" class="btn ${isDone ? "btn--ghost" : tk.status === "in_progress" ? "btn--primary" : "btn--outline"} btn--sm ngv-work-btn" data-ngv-task-id="${esc(tk.id)}" data-ngv-task-next="${esc(nextStatus)}">${esc(nextLabel)}</button>
    </div>`;
  }

  /* =========================================================================
     VIEW 1: TODAY — Focus Card (1 Primary CTA) + Unified Checklist & Tasks
     ========================================================================= */
  function renderTodayView() {
    const displayName = state.user?.name || "bạn";
    const shortName = displayName.trim().split(/\s+/).slice(-2).join(" ");
    const todayLabel = formatTodayShort();
    const banLabel = getPrimaryBanLabel();
    const shift = getSelectedShift();
    const pastShifts = getPastShifts();

    const checklistItems = shift?.checklist || [];
    const checklistDone = checklistItems.filter((it) => it.done).length;
    const activeTasks = state.tasks.filter((t) => !t.isClosedEventLiveTask);
    const openTasks = activeTasks.filter((t) => t.status !== "done");
    const doneTasks = activeTasks.filter((t) => t.status === "done");
    const totalWork = checklistItems.length + activeTasks.length;
    const doneWork = checklistDone + doneTasks.length;
    const pct = totalWork > 0 ? Math.round((doneWork / totalWork) * 100) : 0;

    let focusCardHtml = "";
    if (shift) {
      const ev = shift.event || {};
      const hc = shift.headcount || { total: 0, attended: 0 };
      const arrived = shift.status === "checked_in" || shift.status === "done";
      const timeRange = [shift.callTime, shift.endTime].filter(Boolean).join(" – ");
      const countdown = computeCountdownText(ev);

      let primaryCtaHtml = "";
      if (!arrived) {
        primaryCtaHtml = `<button type="button" class="btn btn--primary ngv-cta-main" data-ngv-arrived="${esc(shift.id)}">✓ Xác nhận tôi đã có mặt</button>`;
      } else if (shift.canCheckin) {
        primaryCtaHtml = `<button type="button" class="btn btn--primary ngv-cta-main" data-ngv-jump-checkin="${esc(ev.id || "")}">Mở Check-in &amp; Quét QR →</button>`;
      } else if (ev.zaloGroupUrl) {
        primaryCtaHtml = `<a class="btn btn--primary ngv-cta-main" href="${esc(ev.zaloGroupUrl)}" target="_blank" rel="noopener">Mở Nhóm Zalo buổi gặp ↗</a>`;
      }

      const secondaryLinks = [
        arrived && shift.canCheckin && ev.zaloGroupUrl
          ? `<a class="ngv-link-action" href="${esc(ev.zaloGroupUrl)}" target="_blank" rel="noopener">Nhóm Zalo ↗</a>`
          : !arrived && ev.zaloGroupUrl
            ? `<a class="ngv-link-action" href="${esc(ev.zaloGroupUrl)}" target="_blank" rel="noopener">Nhóm Zalo ↗</a>`
            : "",
        shift.canMedia || state.user?.canAccessMedia
          ? `<a class="ngv-link-action" href="/media/">Kho Ảnh ↗</a>`
          : "",
        `<button type="button" class="ngv-link-action" data-ngv-jump="schedule">Kịch bản &amp; Đồng đội →</button>`,
      ]
        .filter(Boolean)
        .join("");

      focusCardHtml = `
        <section class="ngv-card ngv-focus-card" aria-label="Ca trực hiện tại">
          <div class="ngv-focus-top">
            <span class="ngv-badge ${arrived ? "is-ok" : "is-warn"}">${arrived ? "✓ Đã có mặt" : "Chưa điểm danh có mặt"}</span>
            ${countdown ? `<span class="ngv-countdown">${esc(countdown)}</span>` : ""}
          </div>
          <h2 class="ngv-focus-title">${esc(ev.title || shift.roleTitle)}</h2>
          <p class="ngv-focus-meta">
            <strong>${esc(shift.roleTitle)}</strong>
            ${timeRange ? ` · Trực ${esc(timeRange)}` : ""}
            ${ev.dateDisplay || ev.date ? ` · ${esc(ev.dateDisplay || ev.date)}` : ""}
            ${ev.location ? ` · ${esc(ev.location)}` : ""}
          </p>
          <div class="ngv-focus-stat">
            <span>Sĩ số tại cửa</span>
            <strong>${Number(hc.attended || 0)} / ${Number(hc.total || 0)} người</strong>
          </div>
          ${shift.note ? `<p class="ngv-focus-note">${esc(shift.note)}</p>` : ""}
          ${primaryCtaHtml ? `<div class="ngv-focus-cta">${primaryCtaHtml}</div>` : ""}
          ${secondaryLinks ? `<div class="ngv-focus-links">${secondaryLinks}</div>` : ""}
        </section>
      `;
    } else {
      const nextEv = state.upcomingEvents.find((e) => e.kind === "upcoming" && !e.isFinished);
      const pastShiftsFoldHtml = pastShifts.length
        ? `<details class="ngv-fold" style="margin-top:16px;">
            <summary>Ca trực đã diễn ra (${pastShifts.length})</summary>
            <div class="ngv-work-list" style="margin-top:10px;">
              ${pastShifts
                .slice(0, 5)
                .map((ps) => {
                  const pev = ps.event || {};
                  const phc = ps.headcount || { total: 0, attended: 0 };
                  return `<div class="ngv-work-row is-done">
                    <div class="ngv-work-body">
                      <div class="ngv-work-title">${esc(pev.title || ps.roleTitle)}</div>
                      <div class="ngv-work-meta">${esc(ps.roleTitle)} · ${esc(pev.dateDisplay || pev.date || "")} · Đã điểm danh ${Number(phc.attended || 0)}/${Number(phc.total || 0)}</div>
                    </div>
                    ${pev.slug ? `<a class="btn btn--ghost btn--sm" href="/su-kien/${encodeURIComponent(pev.slug)}/" target="_blank" rel="noopener">Xem ↗</a>` : ""}
                  </div>`;
                })
                .join("")}
            </div>
          </details>`
        : "";
      focusCardHtml = `
        <section class="ngv-card ngv-empty-focus">
          <h2>Hiện chưa có ca trực sắp tới</h2>
          <p>${
            nextEv
              ? `Sự kiện gần nhất là <strong>${esc(nextEv.title)}</strong> (${esc(nextEv.dateDisplay || nextEv.date || "")}). Khi Ban Điều Hành xếp vị trí, ca trực sẽ tự hiện tại đây.`
              : "Các ca trực của sự kiện đã qua đều đã khép lại. Khi có buổi gặp mới, thông tin ca trực và phần việc sẽ tự hiện tại đây."
          }</p>
          <div class="ngv-focus-links">
            <button type="button" class="ngv-link-action" data-ngv-jump="schedule">Xem lịch sự kiện →</button>
            ${state.user?.canAccessMedia ? '<a class="ngv-link-action" href="/media/">Mở Kho Ảnh ↗</a>' : ""}
          </div>
          ${pastShiftsFoldHtml}
        </section>
      `;
    }

    const checklistHtml = checklistItems.length
      ? `<div class="ngv-work-group">
          <div class="ngv-group-label">Trong ca trực (${checklistDone}/${checklistItems.length})</div>
          <div class="ngv-checklist">
            ${checklistItems
              .map(
                (it) => `<label class="ngv-check-row${it.done ? " is-done" : ""}" data-ngv-chk-row="${esc(it.id)}">
                  <input type="checkbox" data-ngv-toggle-shift="${esc(shift.id)}" data-ngv-toggle-item="${esc(it.id)}"${it.done ? " checked" : ""}>
                  <span>${esc(it.text)}</span>
                </label>`
              )
              .join("")}
          </div>
        </div>`
      : "";

    const openTasksHtml = openTasks.length
      ? `<div class="ngv-work-group">
          <div class="ngv-group-label">Đầu việc Ban đang mở (${openTasks.length})</div>
          <div class="ngv-work-list">${openTasks.map(renderTaskItem).join("")}</div>
        </div>`
      : "";

    const doneFoldHtml = doneTasks.length
      ? `<details class="ngv-fold">
          <summary>Đã hoàn thành (${doneTasks.length} việc)</summary>
          <div class="ngv-work-list">${doneTasks.map(renderTaskItem).join("")}</div>
        </details>`
      : "";

    const hasAnyWork = checklistHtml || openTasksHtml || doneFoldHtml;

    return `
      <header class="ngv-head">
        <div class="ngv-head-main">
          <h1>Chào ${esc(shortName)}</h1>
          <p class="ngv-head-sub">
            <span class="ngv-ban-tag">${esc(banLabel)}</span>
            ${todayLabel ? `<span>· ${esc(todayLabel)}</span>` : ""}
          </p>
        </div>
        <button type="button" class="btn btn--ghost btn--sm" id="btn-ngv-refresh">Làm mới</button>
      </header>

      ${renderShiftSwitcher()}

      <div class="ngv-today-grid">
        <div class="ngv-today-col">${focusCardHtml}</div>
        <section class="ngv-card ngv-work-card" aria-labelledby="ngv-work-heading">
          <div class="ngv-card-head">
            <div>
              <h2 id="ngv-work-heading">Việc cần làm</h2>
              <p class="ngv-card-sub" id="ngv-work-progress-text">${
                totalWork > 0 ? `Đã xong ${doneWork}/${totalWork} việc (${pct}%)` : "Chưa có đầu việc nào được giao."
              }</p>
            </div>
          </div>
          ${totalWork > 0 ? `<div class="ngv-bar" aria-hidden="true"><span id="ngv-work-progress-bar" style="width:${pct}%"></span></div>` : ""}
          ${
            hasAnyWork
              ? `${checklistHtml}${openTasksHtml}${doneFoldHtml}`
              : `<p class="ngv-muted-line">Mọi thứ đã gọn gàng. Bạn có thể xem kịch bản buổi gặp ở mục Lịch &amp; Đội.</p>`
          }
        </section>
      </div>
    `;
  }

  /* =========================================================================
     VIEW 2: CHECK-IN — Luma-Style Sticky Header + In-Place Filter (Zero Focus Loss)
     ========================================================================= */
  function renderCheckinView() {
    const checkinShifts = getActiveShifts().filter((s) => s.canCheckin);
    if (!checkinShifts.length) {
      return `
        <header class="ngv-head">
          <div class="ngv-head-main">
            <h1>Check-in tại cửa</h1>
            <p class="ngv-head-sub">Điểm danh nhanh và quét QR thẻ thành viên.</p>
          </div>
        </header>
        <section class="ngv-card ngv-empty-focus">
          <h2>Hiện không có sự kiện đang mở check-in</h2>
          <p>Cổng check-in tự động đóng khi sự kiện kết thúc. Khi có buổi gặp sắp tới được phân quyền Ban Lễ tân hoặc Điều phối cửa, danh sách điểm danh sẽ tự mở tại đây.</p>
        </section>
      `;
    }

    const readyShifts = checkinShifts.filter((s) => s.consentAcceptedAt);
    const pendingConsent = checkinShifts.find((s) => !s.consentAcceptedAt);

    if (!readyShifts.length && pendingConsent) {
      return `
        <header class="ngv-head">
          <div class="ngv-head-main">
            <h1>Check-in tại cửa</h1>
            <p class="ngv-head-sub">${esc(pendingConsent.event?.title || "")}</p>
          </div>
        </header>
        <section class="ngv-card ngv-consent-card">
          <h2>Xác nhận bảo mật danh sách khách</h2>
          <p>Danh sách điểm danh đã che 4 số cuối số điện thoại theo Nghị định 13/2023/NĐ-CP.</p>
          <label class="ngv-check-row">
            <input type="checkbox" data-ngv-consent-cb="${esc(pendingConsent.id)}">
            <span>Tôi cam kết chỉ dùng danh sách này cho buổi gặp và không chụp hay chia sẻ thông tin khách ra ngoài.</span>
          </label>
          <button type="button" class="btn btn--primary ngv-cta-main" data-ngv-accept-consent="${esc(pendingConsent.id)}" data-ngv-consent-event="${esc(pendingConsent.event?.id || "")}">Xác nhận &amp; Mở danh sách</button>
        </section>
      `;
    }

    const activeEventId = state.checkinEventId || readyShifts[0]?.event?.id || "";
    const switcherHtml =
      readyShifts.length > 1
        ? `<div class="ngv-switcher" role="tablist" aria-label="Chọn sự kiện check-in">
            ${readyShifts
              .map((s) => {
                const isAct = s.event?.id === activeEventId;
                return `<button type="button" role="tab" aria-selected="${isAct}" class="ngv-switch-pill${isAct ? " is-active" : ""}" data-ngv-open-checkin="${esc(s.event?.id || "")}">${esc(s.event?.title || "Sự kiện")}</button>`;
              })
              .join("")}
          </div>`
        : "";

    state.checkinShellEventId = activeEventId;

    return `
      ${switcherHtml}
      <div class="ngv-checkin-shell" id="ngv-checkin-shell">
        <div class="ngv-checkin-sticky">
          <div class="ngv-checkin-top">
            <div class="ngv-checkin-title-wrap">
              <h1 id="ngv-ci-event-title">${esc(state.checkinData?.event?.title || readyShifts[0]?.event?.title || "Check-in tại cửa")}</h1>
              <div class="ngv-checkin-counter" id="ngv-ci-counter">Đang tải danh sách...</div>
            </div>
            <button type="button" class="btn btn--outline btn--sm" id="btn-ngv-open-walkin">+ Khách mới</button>
          </div>
          <div class="ngv-bar ngv-bar--flush" aria-hidden="true"><span id="ngv-ci-bar" style="width:0%"></span></div>

          <div class="ngv-checkin-search-row">
            <input type="search" id="ngv-checkin-search" class="ngv-search-input" value="${esc(state.checkinSearch)}" placeholder="Tìm tên khách hoặc 4 số cuối SĐT..." autocomplete="off" aria-label="Tìm khách điểm danh">
            <button type="button" class="btn btn--outline btn--sm ngv-qr-trigger" id="btn-ngv-qr-toggle" aria-expanded="${state.checkinQrOpen ? "true" : "false"}">Quét QR</button>
          </div>

          <div class="ngv-qr-panel" id="ngv-qr-panel"${state.checkinQrOpen ? "" : " hidden"}>
            <div class="ngv-qr-input-row">
              <input type="text" id="ngv-qr-input" class="ngv-search-input" placeholder="Hoặc nhập mã thẻ HR-YYMMDD-STT..." autocomplete="off" aria-label="Mã thẻ thành viên">
              <button type="button" class="btn btn--primary btn--sm" id="btn-ngv-qr-submit">Xác nhận</button>
              <button type="button" class="btn btn--outline btn--sm" id="btn-ngv-qr-scan">Mở camera</button>
            </div>
            <div id="ngv-qr-status" class="ngv-qr-status" hidden></div>
            <div id="ngv-qr-video-wrap" class="ngv-qr-video-wrap" hidden>
              <video id="ngv-qr-video" playsinline muted></video>
              <button type="button" class="btn btn--ghost btn--sm" id="btn-ngv-qr-stop">Tắt camera</button>
            </div>
          </div>

          <div class="ngv-filter-tabs" role="tablist" aria-label="Lọc trạng thái điểm danh" id="ngv-ci-filters">
            <button type="button" role="tab" class="ngv-filter-btn${state.checkinFilter === "all" ? " is-active" : ""}" data-ci-filter="all">Tất cả</button>
            <button type="button" role="tab" class="ngv-filter-btn${state.checkinFilter === "pending" ? " is-active" : ""}" data-ci-filter="pending">Chưa đến</button>
            <button type="button" role="tab" class="ngv-filter-btn${state.checkinFilter === "checked" ? " is-active" : ""}" data-ci-filter="checked">Đã đến</button>
          </div>
        </div>

        <div class="ngv-attendee-list" id="ngv-ci-list" aria-live="polite">
          <div class="skeleton-card"><div class="sk sk-title"></div><div class="sk sk-line"></div></div>
        </div>
      </div>
    `;
  }

  function updateCheckinListInPlace() {
    const listEl = $("#ngv-ci-list");
    if (!listEl) return;
    const d = state.checkinData;
    if (!d) return;

    const attendees = d.attendees || [];
    const total = attendees.length;
    const attended = attendees.filter((a) => a.checkedIn).length;
    const remaining = Math.max(0, total - attended);
    const pct = total > 0 ? Math.round((attended / total) * 100) : 0;

    const titleEl = $("#ngv-ci-event-title");
    if (titleEl && d.event?.title) titleEl.textContent = d.event.title;
    const counterEl = $("#ngv-ci-counter");
    if (counterEl) {
      counterEl.innerHTML = `<strong>${attended} / ${total}</strong> đã đến · Còn ${remaining}`;
    }
    const barEl = $("#ngv-ci-bar");
    if (barEl) barEl.style.width = `${pct}%`;

    const fAll = $('[data-ci-filter="all"]');
    const fPending = $('[data-ci-filter="pending"]');
    const fChecked = $('[data-ci-filter="checked"]');
    if (fAll) {
      fAll.textContent = `Tất cả (${total})`;
      fAll.classList.toggle("is-active", state.checkinFilter === "all");
    }
    if (fPending) {
      fPending.textContent = `Chưa đến (${remaining})`;
      fPending.classList.toggle("is-active", state.checkinFilter === "pending");
    }
    if (fChecked) {
      fChecked.textContent = `Đã đến (${attended})`;
      fChecked.classList.toggle("is-active", state.checkinFilter === "checked");
    }

    const q = state.checkinSearch.trim().toLowerCase();
    const filtered = attendees.filter((a) => {
      if (state.checkinFilter === "pending" && a.checkedIn) return false;
      if (state.checkinFilter === "checked" && !a.checkedIn) return false;
      if (!q) return true;
      return (
        String(a.fullName || "").toLowerCase().includes(q) ||
        String(a.organization || "").toLowerCase().includes(q) ||
        String(a.maskedPhone || "").toLowerCase().includes(q)
      );
    });

    if (!filtered.length) {
      listEl.innerHTML = `<div class="ngv-empty-inline">${
        q ? "Không tìm thấy khách nào khớp từ khóa." : state.checkinFilter === "pending" ? "Tất cả khách đã có mặt." : "Chưa có khách nào trong mục này."
      }</div>`;
      return;
    }

    listEl.innerHTML = filtered
      .map(
        (a) => `<div class="ngv-guest-row${a.checkedIn ? " is-checked" : ""}" data-guest-id="${esc(a.id)}">
          <div class="ngv-guest-info">
            <strong class="ngv-guest-name">${esc(a.fullName)}</strong>
            <span class="ngv-guest-meta">${esc([a.organization, a.maskedPhone].filter(Boolean).join(" · ") || "Khách tham dự")}</span>
          </div>
          <button type="button" class="ngv-ci-btn${a.checkedIn ? " is-done" : ""}" data-ngv-toggle-attendee="${esc(a.id)}" data-ngv-next-checked="${a.checkedIn ? "0" : "1"}">${a.checkedIn ? "✓ Đã đến" : "Điểm danh"}</button>
        </div>`
      )
      .join("");
  }

  /* =========================================================================
     VIEW 3: SCHEDULE — Teammates, Run-of-Show, Coordinator Summary & Events
     ========================================================================= */
  function renderScheduleView() {
    const shift = getSelectedShift();
    const upcomingOnly = state.upcomingEvents.filter((e) => e.kind === "upcoming");
    const pastEvents = state.upcomingEvents.filter((e) => e.kind !== "upcoming");

    const rosSource =
      (shift && (shift.brief?.programOutline || shift.brief?.meetingPoint) ? shift : null) ||
      upcomingOnly.find((e) => e.brief?.programOutline || e.brief?.meetingPoint) ||
      shift ||
      upcomingOnly[0] ||
      null;
    const rosEvent = rosSource?.event || rosSource;
    const rosBrief = rosSource?.brief || {};
    const rosNodes = parseRunOfShowLines(rosBrief.programOutline || "");

    let teamCardHtml = "";
    if (shift) {
      const teammates = shift.teammates || [];
      const coordinators = shift.coordinators || [];
      const arrivedPeers = teammates.filter((tm) => tm.status === "checked_in" || tm.status === "done").length;

      let coordSummaryHtml = "";
      if (shift.canOverview && shift.audienceProfile) {
        const prof = shift.audienceProfile;
        const orgPills = (prof.byOrganization || [])
          .map((o) => `<span class="ngv-chip">${esc(o.label)}: <strong>${Number(o.count || 0)}</strong></span>`)
          .join("");
        const rosterHtml = (shift.teamRoster || [])
          .map((tm) => {
            const ok = tm.status === "checked_in" || tm.status === "done";
            return `<div class="ngv-peer-row">
              <div>${tm.isLead ? "★ " : ""}<strong>${esc(tm.roleTitle)}</strong> · ${esc(tm.assigneeName)}</div>
              <span class="ngv-badge ${ok ? "is-ok" : ""}">${ok ? "Đã đến" : "Chưa tới"} · ${Number(tm.checklistDone || 0)}/${Number(tm.checklistTotal || 0)}</span>
            </div>`;
          })
          .join("");

        coordSummaryHtml = `
          <details class="ngv-fold ngv-fold--box">
            <summary>Tổng quan nhóm khách &amp; toàn đội (ẩn danh · ${Number(prof.firstTimersCount || 0)} người đi lần đầu)</summary>
            ${orgPills ? `<div class="ngv-chip-row">${orgPills}</div>` : ""}
            ${rosterHtml ? `<div class="ngv-peer-list">${rosterHtml}</div>` : ""}
          </details>
        `;
      }

      teamCardHtml = `
        <section class="ngv-card">
          <div class="ngv-card-head">
            <div>
              <h2>Đồng đội cùng ban</h2>
              <p class="ngv-card-sub">${esc(shift.roleTitle)} · ${arrivedPeers}/${teammates.length} đã có mặt</p>
            </div>
          </div>
          ${
            teammates.length
              ? `<div class="ngv-peer-list">
                  ${teammates
                    .map((tm) => {
                      const ok = tm.status === "checked_in" || tm.status === "done";
                      return `<div class="ngv-peer-row">
                        <div class="ngv-peer-name">
                          ${tm.isLead ? '<span class="ngv-lead-star" title="Trưởng ban">★</span> ' : ""}
                          <strong>${esc(tm.name)}</strong>${tm.isSelf ? ' <span class="ngv-self-tag">(Bạn)</span>' : ""}
                        </div>
                        <span class="ngv-badge ${ok ? "is-ok" : ""}">${ok ? "Đã có mặt" : "Chưa tới"} · ${Number(tm.checklistDone || 0)}/${Number(tm.checklistTotal || 0)}</span>
                      </div>`;
                    })
                    .join("")}
                </div>`
              : `<p class="ngv-muted-line">Bạn đang đảm nhận vị trí này một mình.</p>`
          }
          ${
            coordinators.length
              ? `<p class="ngv-coord-note"><strong>Điều phối buổi này:</strong> ${coordinators.map((c) => `${c.isLead ? "★ " : ""}${esc(c.name)}`).join(", ")}</p>`
              : ""
          }
          ${coordSummaryHtml}
        </section>
      `;
    }

    const rosCardHtml =
      rosNodes.length || rosBrief.meetingPoint || rosBrief.speakerNotes
        ? `<section class="ngv-card">
            <div class="ngv-card-head">
              <div>
                <h2>Kịch bản buổi gặp</h2>
                <p class="ngv-card-sub">${esc(rosEvent?.title || "Mạch thời gian")}</p>
              </div>
              ${rosBrief.meetingPoint ? `<span class="ngv-badge is-ok">Tập trung: ${esc(rosBrief.meetingPoint)}</span>` : ""}
            </div>
            ${
              rosNodes.length
                ? `<ol class="ngv-vtl">
                    ${rosNodes
                      .map(
                        (n) => `<li class="ngv-vtl-node is-${esc(n.state)}">
                          <span class="ngv-vtl-dot" aria-hidden="true"></span>
                          <div class="ngv-vtl-time">${esc(n.timeLabel)}${n.state === "now" ? ' <span class="ngv-now-tag">Đang diễn ra</span>' : ""}</div>
                          <div class="ngv-vtl-text">${esc(n.text)}</div>
                        </li>`
                      )
                      .join("")}
                  </ol>`
                : ""
            }
            ${rosBrief.speakerNotes ? `<p class="ngv-safety-note"><strong>Lưu ý đón khách:</strong> ${esc(rosBrief.speakerNotes)}</p>` : ""}
          </section>`
        : "";

    const upcomingHtml = upcomingOnly.length
      ? `<div class="ngv-event-list">
          ${upcomingOnly
            .map((ev) => {
              const badge = parseDateBadge(ev.date);
              const myTags = (ev.myShifts || [])
                .map((ms) => `<span class="ngv-badge is-ok">${ms.isLead ? "★ " : ""}${esc(ms.roleTitle)}</span>`)
                .join("");
              return `<article class="ngv-event-row${(ev.myShifts || []).length ? " is-assigned" : ""}">
                <div class="ngv-date-box" aria-hidden="true">
                  <strong>${esc(badge.day)}</strong>
                  <span>${esc(badge.month)}</span>
                </div>
                <div class="ngv-event-body">
                  <h3>${esc(ev.title)}</h3>
                  <p>${esc([ev.dateDisplay || ev.date, ev.time, ev.location].filter(Boolean).join(" · "))}</p>
                  ${myTags ? `<div class="ngv-event-tags">${myTags}</div>` : ""}
                </div>
                <div class="ngv-event-actions">
                  ${ev.zaloGroupUrl ? `<a class="btn btn--outline btn--sm" href="${esc(ev.zaloGroupUrl)}" target="_blank" rel="noopener">Zalo ↗</a>` : ""}
                  <a class="btn btn--ghost btn--sm" href="/su-kien/${encodeURIComponent(ev.slug)}/" target="_blank" rel="noopener">Thư mời</a>
                </div>
              </article>`;
            })
            .join("")}
        </div>`
      : `<p class="ngv-muted-line">Chưa có sự kiện sắp tới nào được công bố.</p>`;

    const pastFoldHtml = pastEvents.length
      ? `<details class="ngv-fold">
          <summary>Sự kiện đã diễn ra (${pastEvents.length})</summary>
          <div class="ngv-event-list">
            ${pastEvents
              .slice(0, 6)
              .map((ev) => {
                const badge = parseDateBadge(ev.date);
                return `<div class="ngv-event-row is-past">
                  <div class="ngv-date-box"><strong>${esc(badge.day)}</strong><span>${esc(badge.month)}</span></div>
                  <div class="ngv-event-body">
                    <h3>${esc(ev.title)}</h3>
                    <p>${esc([ev.dateDisplay || ev.date, ev.location].filter(Boolean).join(" · "))}</p>
                  </div>
                  <div class="ngv-event-actions">
                    <a class="btn btn--ghost btn--sm" href="/su-kien/${encodeURIComponent(ev.slug)}/" target="_blank" rel="noopener">Xem</a>
                  </div>
                </div>`;
              })
              .join("")}
          </div>
        </details>`
      : "";

    return `
      <header class="ngv-head">
        <div class="ngv-head-main">
          <h1>Lịch &amp; Đội</h1>
          <p class="ngv-head-sub">Đồng đội cùng ban, kịch bản buổi gặp và lịch sắp tới.</p>
        </div>
        <button type="button" class="btn btn--ghost btn--sm" id="btn-ngv-refresh">Làm mới</button>
      </header>

      ${renderShiftSwitcher()}

      <div class="ngv-schedule-grid">
        <div class="ngv-schedule-col">
          ${teamCardHtml}
          ${rosCardHtml}
        </div>
        <section class="ngv-card">
          <div class="ngv-card-head">
            <div>
              <h2>Lịch sự kiện sắp tới</h2>
              <p class="ngv-card-sub">${upcomingOnly.length} buổi sắp diễn ra</p>
            </div>
          </div>
          ${upcomingHtml}
          ${pastFoldHtml}
        </section>
      </div>
    `;
  }

  function renderWorkspace() {
    const root = $("#ngv-workspace-root");
    if (!root) return;

    if (state.view === "checkin") {
      const readyShift = state.shifts.find((s) => s.canCheckin && s.consentAcceptedAt);
      const targetEvId = state.checkinEventId || readyShift?.event?.id || "";
      if ($("#ngv-checkin-shell") && state.checkinShellEventId === targetEvId && readyShift) {
        updateCheckinListInPlace();
        syncSidebarNav();
        return;
      }
      root.innerHTML = renderCheckinView();
      if (state.checkinData) updateCheckinListInPlace();
      syncSidebarNav();
      return;
    }

    const prevY = window.scrollY || 0;
    const hadContent = root.children.length > 0;
    root.innerHTML = state.view === "schedule" ? renderScheduleView() : renderTodayView();
    if (hadContent) {
      window.scrollTo({ top: prevY, behavior: "instant" });
    }
    syncSidebarNav();
  }

  /* =========================================================================
     CHECK-IN DATA & QR CAMERA
     ========================================================================= */
  function stopQrScanner() {
    if (state.qrRaf) {
      cancelAnimationFrame(state.qrRaf);
      state.qrRaf = 0;
    }
    if (state.qrStream) {
      state.qrStream.getTracks().forEach((tr) => tr.stop());
      state.qrStream = null;
    }
    const wrap = $("#ngv-qr-video-wrap");
    if (wrap) wrap.hidden = true;
  }

  async function openCheckin(eventId) {
    if (!eventId) return;
    state.checkinEventId = eventId;
    try {
      const data = await api(`/api/member/checkin?eventId=${encodeURIComponent(eventId)}`);
      if (eventId !== state.checkinEventId) return;
      if (data.event?.canReceiveGuests === false) {
        state.checkinData = null;
        stopQrScanner();
        const shell = $("#ngv-checkin-shell");
        if (shell) shell.textContent = "Sự kiện này không còn đón khách.";
        return;
      }
      state.checkinData = data;
      if (state.view === "checkin") {
        if (!$("#ngv-checkin-shell") || state.checkinShellEventId !== eventId) {
          renderWorkspace();
        } else {
          updateCheckinListInPlace();
        }
      }
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function submitQrCode(rawCode) {
    const code = String(rawCode || "").trim();
    if (!code || !state.checkinEventId) return;
    const statusEl = $("#ngv-qr-status");
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.className = "ngv-qr-status";
      statusEl.textContent = "Đang kiểm tra mã thẻ...";
    }
    try {
      const res = await api("/api/member/checkin", {
        method: "POST",
        body: { eventId: state.checkinEventId, qrCode: code, allowWalkIn: true },
      });
      if (statusEl) {
        statusEl.hidden = false;
        statusEl.className = "ngv-qr-status is-ok";
        statusEl.textContent = `✓ Đã điểm danh: ${res.fullName || res.memberCode || "Thành viên"}${res.isFirstTime ? " · Lần đầu tham dự — ưu tiên đón tiếp" : ""}`;
      }
      const qrInput = $("#ngv-qr-input");
      if (qrInput) qrInput.value = "";
      await openCheckin(state.checkinEventId);
      loadAll({ silent: true });
    } catch (err) {
      if (statusEl) {
        statusEl.hidden = false;
        statusEl.className = "ngv-qr-status is-err";
        statusEl.textContent = err.message;
      }
      toast(err.message, "error");
    }
  }

  async function loadAll({ silent = false } = {}) {
    if (state.loading) return;
    state.loading = true;
    const root = $("#ngv-workspace-root");
    if (!silent && root && !root.children.length) {
      root.innerHTML = '<div class="skeleton-card"><div class="sk sk-title"></div><div class="sk sk-line"></div><div class="sk sk-line sk-short"></div></div>';
    }
    try {
      const [crewRes, tasksRes] = await Promise.allSettled([api("/api/member/crew"), api("/api/member/tasks")]);
      if (crewRes.status === "fulfilled") {
        state.shifts = crewRes.value.items || [];
        if (Array.isArray(crewRes.value.upcomingEvents)) {
          state.upcomingEvents = crewRes.value.upcomingEvents;
        }
      }
      if (tasksRes.status === "fulfilled") {
        state.tasks = tasksRes.value.items || [];
        if (tasksRes.value.serviceRecord) state.serviceRecord = tasksRes.value.serviceRecord;
      }
      saveToCache();
      renderWorkspace();
      if (state.view === "checkin") {
        const targetId =
          state.checkinEventId || state.shifts.find((s) => s.canCheckin && s.consentAcceptedAt && s.event?.id)?.event?.id;
        if (targetId) await openCheckin(targetId);
      }
    } catch (err) {
      if (!silent) toast(err.message, "error");
    } finally {
      state.loading = false;
    }
  }

  function updateLocalProgressUI() {
    const shift = getSelectedShift();
    const checklistItems = shift?.checklist || [];
    const checklistDone = checklistItems.filter((it) => it.done).length;
    const activeTasks = state.tasks.filter((t) => !t.isClosedEventLiveTask);
    const doneTasks = activeTasks.filter((t) => t.status === "done").length;
    const totalWork = checklistItems.length + activeTasks.length;
    const doneWork = checklistDone + doneTasks;
    const pct = totalWork > 0 ? Math.round((doneWork / totalWork) * 100) : 0;

    const textEl = $("#ngv-work-progress-text");
    if (textEl && totalWork > 0) {
      textEl.textContent = `Đã xong ${doneWork}/${totalWork} việc (${pct}%)`;
    }
    const barEl = $("#ngv-work-progress-bar");
    if (barEl) barEl.style.width = `${pct}%`;
    syncSidebarNav();
  }

  function bindSidebarOnce() {
    ["#admin-sidebar", ".mobile-bottom-nav"].forEach((sel) => {
      const navRoot = $(sel);
      if (!navRoot || navRoot.dataset.ngvNavBound === "1") return;
      navRoot.dataset.ngvNavBound = "1";
      navRoot.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-ngv-nav]");
        if (!btn) return;
        const targetView = btn.getAttribute("data-ngv-nav") || "today";
        if (!btn.hasAttribute("data-tab") && typeof window.__holariseSwitchTab === "function") {
          window.__holariseSwitchTab("ngv-home", false);
        }
        setView(targetView);
        window.__holariseManager?.closeMobileDrawer?.();
      });
    });
  }

  function bindEvents() {
    bindSidebarOnce();
    const panel = $("#panel-ngv-home");
    if (!panel || panel.dataset.ngvBound === "1") return;
    panel.dataset.ngvBound = "1";

    panel.addEventListener("click", async (e) => {
      const closeDlg = e.target.closest("[data-close-dialog]");
      if (closeDlg) {
        const dlg = document.getElementById(closeDlg.getAttribute("data-close-dialog"));
        if (dlg?.open) dlg.close();
        return;
      }

      const selectShift = e.target.closest("[data-ngv-select-shift]");
      if (selectShift) {
        state.selectedShiftId = selectShift.dataset.ngvSelectShift || "";
        renderWorkspace();
        return;
      }

      const jumpBtn = e.target.closest("[data-ngv-jump]");
      if (jumpBtn) {
        setView(jumpBtn.getAttribute("data-ngv-jump") || "today");
        return;
      }

      const jumpCheckin = e.target.closest("[data-ngv-jump-checkin]");
      if (jumpCheckin) {
        const evId = jumpCheckin.getAttribute("data-ngv-jump-checkin") || "";
        if (evId) state.checkinEventId = evId;
        setView("checkin");
        return;
      }

      if (e.target.closest("#btn-ngv-refresh")) {
        loadAll({ silent: false });
        return;
      }

      const arrivedBtn = e.target.closest("[data-ngv-arrived]");
      if (arrivedBtn) {
        arrivedBtn.disabled = true;
        arrivedBtn.textContent = "Đang xác nhận...";
        try {
          await api("/api/member/crew", {
            method: "POST",
            body: { crewId: arrivedBtn.dataset.ngvArrived, action: "check_in_shift" },
          });
          toast("Đã ghi nhận bạn có mặt tại điểm hẹn.", "success");
          await loadAll({ silent: true });
        } catch (err) {
          toast(err.message, "error");
          arrivedBtn.disabled = false;
          arrivedBtn.textContent = "✓ Xác nhận tôi đã có mặt";
        }
        return;
      }

      const acceptBtn = e.target.closest("[data-ngv-accept-consent]");
      if (acceptBtn) {
        const shiftId = acceptBtn.dataset.ngvAcceptConsent;
        const evId = acceptBtn.dataset.ngvConsentEvent;
        const cb = panel.querySelector(`[data-ngv-consent-cb="${CSS.escape(shiftId)}"]`);
        if (!cb || !cb.checked) {
          toast("Hãy đánh dấu đồng ý cam kết bảo mật trước khi mở danh sách.", "error");
          return;
        }
        acceptBtn.disabled = true;
        try {
          await api("/api/member/crew", {
            method: "POST",
            body: { crewId: shiftId, action: "accept_consent", consentAccepted: true },
          });
          toast("Đã mở danh sách điểm danh.", "success");
          if (evId) state.checkinEventId = evId;
          await loadAll({ silent: true });
        } catch (err) {
          toast(err.message, "error");
          acceptBtn.disabled = false;
        }
        return;
      }

      const openCheckinBtn = e.target.closest("[data-ngv-open-checkin]");
      if (openCheckinBtn) {
        const evId = openCheckinBtn.dataset.ngvOpenCheckin;
        state.checkinEventId = evId;
        state.checkinShellEventId = "";
        await openCheckin(evId);
        return;
      }

      const filterBtn = e.target.closest("[data-ci-filter]");
      if (filterBtn) {
        state.checkinFilter = filterBtn.getAttribute("data-ci-filter") || "all";
        updateCheckinListInPlace();
        return;
      }

      if (e.target.closest("#btn-ngv-open-walkin")) {
        const dlg = $("#ngv-walkin-dialog");
        if (dlg && !dlg.open) {
          dlg.showModal();
          $("#ngv-walkin-name")?.focus();
        }
        return;
      }

      if (e.target.closest("#btn-ngv-qr-toggle")) {
        state.checkinQrOpen = !state.checkinQrOpen;
        const qrPanel = $("#ngv-qr-panel");
        const toggleBtn = $("#btn-ngv-qr-toggle");
        if (qrPanel) qrPanel.hidden = !state.checkinQrOpen;
        if (toggleBtn) toggleBtn.setAttribute("aria-expanded", String(state.checkinQrOpen));
        if (!state.checkinQrOpen) stopQrScanner();
        return;
      }

      if (e.target.closest("#btn-ngv-qr-submit")) {
        submitQrCode($("#ngv-qr-input")?.value || "");
        return;
      }

      if (e.target.closest("#btn-ngv-qr-stop")) {
        stopQrScanner();
        return;
      }

      if (e.target.closest("#btn-ngv-qr-scan")) {
        if (!("BarcodeDetector" in window) || !navigator.mediaDevices?.getUserMedia) {
          toast("Trình duyệt chưa hỗ trợ camera QR — hãy nhập mã thẻ vào ô bên cạnh.", "info");
          $("#ngv-qr-input")?.focus();
          return;
        }
        try {
          const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
          state.qrStream = stream;
          const video = $("#ngv-qr-video");
          const wrap = $("#ngv-qr-video-wrap");
          if (video) {
            video.srcObject = stream;
            await video.play();
          }
          if (wrap) wrap.hidden = false;
          const tick = () => {
            if (!state.qrStream || !video) return;
            detector
              .detect(video)
              .then((codes) => {
                if (codes && codes.length && codes[0].rawValue) {
                  stopQrScanner();
                  submitQrCode(codes[0].rawValue);
                  return;
                }
                state.qrRaf = requestAnimationFrame(tick);
              })
              .catch(() => {
                state.qrRaf = requestAnimationFrame(tick);
              });
          };
          state.qrRaf = requestAnimationFrame(tick);
        } catch {
          toast("Không mở được camera. Hãy cấp quyền camera hoặc nhập mã thẻ.", "error");
        }
        return;
      }

      const attBtn = e.target.closest("[data-ngv-toggle-attendee]");
      if (attBtn) {
        const regId = attBtn.dataset.ngvToggleAttendee;
        const nextChecked = attBtn.dataset.ngvNextChecked === "1";
        const target = (state.checkinData?.attendees || []).find((a) => String(a.id) === String(regId));
        if (target) {
          target.checkedIn = nextChecked;
          updateCheckinListInPlace();
        }
        try {
          await api("/api/member/checkin", {
            method: "POST",
            body: {
              eventId: state.checkinEventId,
              registrationId: regId,
              checkedIn: nextChecked,
            },
          });
          loadAll({ silent: true });
        } catch (err) {
          if (target) {
            target.checkedIn = !nextChecked;
            updateCheckinListInPlace();
          }
          toast(err.message, "error");
        }
        return;
      }

      const taskBtn = e.target.closest("[data-ngv-task-id]");
      if (taskBtn) {
        const taskId = taskBtn.dataset.ngvTaskId;
        const nextStatus = taskBtn.dataset.ngvTaskNext;
        taskBtn.disabled = true;
        try {
          await api("/api/member/tasks", {
            method: "PATCH",
            body: { taskId, status: nextStatus },
          });
          toast("Đã cập nhật tiến độ việc.", "success");
          await loadAll({ silent: true });
        } catch (err) {
          toast(err.message, "error");
          taskBtn.disabled = false;
        }
      }
    });

    panel.addEventListener("change", async (e) => {
      const chk = e.target.closest("[data-ngv-toggle-shift]");
      if (!chk) return;
      const shiftId = chk.dataset.ngvToggleShift;
      const itemId = chk.dataset.ngvToggleItem;
      const done = Boolean(chk.checked);

      // Optimistic in-place UI update (zero scroll jump)
      const row = chk.closest(".ngv-check-row");
      if (row) row.classList.toggle("is-done", done);
      const shiftObj = state.shifts.find((s) => String(s.id) === String(shiftId));
      const itemObj = shiftObj?.checklist?.find((it) => String(it.id) === String(itemId));
      if (itemObj) {
        itemObj.done = done;
        shiftObj.checklistDone = shiftObj.checklist.filter((it) => it.done).length;
        saveToCache();
        updateLocalProgressUI();
      }

      chk.disabled = true;
      try {
        await api("/api/member/crew", {
          method: "POST",
          body: { crewId: shiftId, action: "toggle_item", itemId, done },
        });
      } catch (err) {
        chk.checked = !done;
        if (row) row.classList.toggle("is-done", !done);
        if (itemObj) {
          itemObj.done = !done;
          shiftObj.checklistDone = shiftObj.checklist.filter((it) => it.done).length;
          updateLocalProgressUI();
        }
        toast(err.message, "error");
      } finally {
        chk.disabled = false;
      }
    });

    panel.addEventListener("input", (e) => {
      if (e.target && e.target.id === "ngv-checkin-search") {
        state.checkinSearch = e.target.value || "";
        updateCheckinListInPlace();
      }
    });

    panel.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target?.id === "ngv-qr-input") {
        e.preventDefault();
        submitQrCode(e.target.value || "");
      }
    });

    panel.addEventListener("submit", async (e) => {
      const form = e.target.closest("#ngv-walkin-form");
      if (!form) return;
      e.preventDefault();
      const fd = new FormData(form);
      const btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        await api("/api/member/checkin", {
          method: "POST",
          body: {
            eventId: state.checkinEventId,
            walkInName: String(fd.get("walkInName") || "").trim(),
            walkInOrg: String(fd.get("walkInOrg") || "").trim(),
            walkInPhone: String(fd.get("walkInPhone") || "").trim(),
          },
        });
        form.reset();
        const dlg = $("#ngv-walkin-dialog");
        if (dlg?.open) dlg.close();
        toast("Đã thêm và điểm danh khách mới.", "success");
        await openCheckin(state.checkinEventId);
        loadAll({ silent: true });
      } catch (err) {
        toast(err.message, "error");
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }

  function startSync() {
    stopSync();
    state.syncTimer = setInterval(() => {
      if (!state.active || document.visibilityState !== "visible") return;
      if (isUserInteracting()) return;
      loadAll({ silent: true });
    }, 20000);
  }

  function stopSync() {
    if (state.syncTimer) {
      clearInterval(state.syncTimer);
      state.syncTimer = null;
    }
  }

  window.__holariseNgv = {
    setUser(user) {
      state.user = user || null;
    },
    setView,
    open(user) {
      if (user) state.user = user;
      state.active = true;
      bindEvents();
      hydrateFromCache();
      if (state.shifts.length || state.upcomingEvents.length || state.tasks.length) {
        renderWorkspace();
      }
      loadAll({ silent: state.shifts.length > 0 || state.upcomingEvents.length > 0 || state.tasks.length > 0 });
      startSync();
    },
    pause() {
      state.active = false;
      stopSync();
      stopQrScanner();
    },
    refresh() {
      loadAll({ silent: false });
    },
    async probeHasShifts() {
      try {
        const res = await api("/api/member/crew");
        state.shifts = res.items || [];
        if (Array.isArray(res.upcomingEvents)) state.upcomingEvents = res.upcomingEvents;
        syncSidebarNav();
        return getActiveShifts().length > 0;
      } catch {
        return false;
      }
    },
  };
})();
