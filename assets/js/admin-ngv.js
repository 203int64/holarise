/**
 * HolaRise NGV (Người Giúp Việc) Multi-Tab Personal Workspace inside /admin/
 * Sidebar Tabs:
 * - dashboard : Sanctuary Hero + Tasks-First Action Dashboard (Checklist + Ban Tasks right above the fold!)
 * - tasks     : Full Work & Service Milestones Board (Shift Checklists + Phase-Grouped Ban Tasks + Progress)
 * - shifts    : Active Event Shifts, Teammates (★ Trưởng ban), Coordinator Zero-PII Desk
 * - timeline  : Full Upcoming Events Roadmap + Live Run-of-Show Vertical Timeline
 * - checkin   : Dedicated On-site Privacy-Masked Check-in + QR Camera + Walk-in (for canCheckin shifts)
 */
(function () {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const CACHE_KEY = "holarise_ngv_workspace_v3";
  const NGV_TAB_TITLES = {
    dashboard: "Tổng quan NGV",
    tasks: "Công việc & Dấu ấn",
    shifts: "Ca trực & Đồng đội",
    timeline: "Timeline đầy đủ",
    checkin: "Check-in & Quét QR",
  };
  const TASK_STATUS_LABEL = {
    todo: "Cần làm",
    in_progress: "Đang làm",
    review: "Chờ duyệt",
    done: "Đã xong",
  };
  const PHASE_LABEL = {
    before: "Trước buổi gặp",
    during: "Trong buổi gặp",
    after: "Sau buổi gặp",
    general: "Đồng hành chung",
  };
  const PHASE_ORDER = ["before", "during", "after", "general"];
  const PRIORITY_LABEL = {
    urgent: "Ưu tiên gấp",
    high: "Quan trọng",
  };

  const state = {
    user: null,
    shifts: [],
    upcomingEvents: [],
    tasks: [],
    serviceRecord: { completedTasks: 0, openTasks: 0, eventsServed: 0 },
    view: "dashboard", // dashboard | tasks | shifts | timeline | checkin
    loading: false,
    syncTimer: null,
    active: false,
    checkinEventId: "",
    checkinData: null,
    checkinSearch: "",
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

  function getGreetingByHour() {
    const h = new Date().getHours();
    if (h < 11) return "Chào buổi sáng";
    if (h < 14) return "Chào buổi trưa";
    if (h < 18) return "Chào buổi chiều";
    return "Chào buổi tối";
  }

  function formatTodayVn() {
    try {
      return new Date().toLocaleDateString("vi-VN", {
        weekday: "long",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
    } catch {
      return "";
    }
  }

  function formatDueDate(iso) {
    if (!iso) return "";
    const s = String(iso).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [y, m, d] = s.split("-");
      return `${d}/${m}/${y}`;
    }
    return s;
  }

  function parseDateBadge(isoDate) {
    const s = String(isoDate || "").slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [, m, d] = s.split("-");
      return { day: d, month: `TH${Number(m)}` };
    }
    return { day: "••", month: "HOLA" };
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
    if (mins < 60) return `Còn ${mins} phút nữa`;
    const hours = Math.floor(mins / 60);
    const remMins = mins % 60;
    if (hours < 24) return remMins > 0 ? `Còn ${hours} giờ ${remMins} phút` : `Còn ${hours} giờ nữa`;
    const days = Math.ceil(hours / 24);
    return `Còn ${days} ngày nữa`;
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

  function syncSidebarNav() {
    const openChecklist = state.shifts.reduce(
      (s, sh) => s + Math.max(0, Number(sh.checklistTotal || 0) - Number(sh.checklistDone || 0)),
      0
    );
    const openTasks = state.tasks.filter((t) => t.status !== "done").length;
    const totalOpenWork = openChecklist + openTasks;

    ["#badge-ngv-open", "#badge-ngv-open-mobile"].forEach((sel) => {
      const el = $(sel);
      if (!el) return;
      el.hidden = totalOpenWork <= 0;
      el.textContent = String(totalOpenWork);
    });
    const badgeShifts = $("#badge-ngv-shifts");
    if (badgeShifts) {
      badgeShifts.hidden = state.shifts.length <= 0;
      badgeShifts.textContent = String(state.shifts.length);
    }

    const canCheckinAny = Boolean(state.user?.canCheckin) || state.shifts.some((s) => s.canCheckin);
    const checkinNav = $("#ngv-nav-checkin");
    if (checkinNav && state.user?.canonicalRole === "ngv") {
      checkinNav.hidden = !canCheckinAny;
    }

    if (state.active) {
      $$("[data-ngv-nav]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.getAttribute("data-ngv-nav") === state.view);
      });
      const mobileTitle = $("#mobile-page-title");
      if (mobileTitle) mobileTitle.textContent = NGV_TAB_TITLES[state.view] || "Không gian NGV";
    }
  }

  function setView(nextView) {
    const valid = NGV_TAB_TITLES[nextView] ? nextView : "dashboard";
    state.view = valid;
    syncSidebarNav();
    if (valid === "checkin") {
      const checkinShift = state.shifts.find((s) => s.canCheckin);
      if (checkinShift && checkinShift.consentAcceptedAt && checkinShift.event?.id) {
        renderWorkspace();
        openCheckin(checkinShift.event.id);
        return;
      }
    } else {
      stopQrScanner();
      const drawer = $("#ngv-checkin-drawer");
      if (drawer && valid !== "shifts") {
        drawer.hidden = true;
      }
    }
    renderWorkspace();
    window.scrollTo({ top: 0, behavior: "instant" });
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

  function collectBanPills() {
    const banPills = [];
    const seenBans = new Set();
    if (state.user?.ngvDepartment) {
      const isLeadTitle = String(state.user.roleTitle || "").toLowerCase().includes("trưởng ban");
      String(state.user.ngvDepartment)
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((dp) => {
          if (seenBans.has(dp.toLowerCase())) return;
          seenBans.add(dp.toLowerCase());
          banPills.push({ label: dp, isLead: isLeadTitle });
        });
    }
    for (const sh of state.shifts) {
      const label = sh.roleTitle || "";
      if (!label) continue;
      const key = `${sh.isLead ? "lead:" : ""}${label.toLowerCase()}`;
      if (seenBans.has(key) || seenBans.has(label.toLowerCase())) continue;
      seenBans.add(key);
      banPills.push({ label, isLead: Boolean(sh.isLead) });
    }
    for (const tk of state.tasks) {
      if (tk.department && !seenBans.has(tk.department.toLowerCase())) {
        seenBans.add(tk.department.toLowerCase());
        banPills.push({ label: tk.department, isLead: false });
      }
    }
    if (!banPills.length && state.user?.department) {
      banPills.push({ label: state.user.department, isLead: false });
    }
    return banPills;
  }

  function renderTaskRow(tk) {
    const isDone = tk.status === "done";
    const nextStatus = isDone ? "in_progress" : tk.status === "todo" ? "in_progress" : "done";
    const nextLabel = isDone ? "Mở lại" : tk.status === "todo" ? "Bắt đầu →" : "Hoàn thành ✓";
    return `<article class="ngv-task-row${isDone ? " is-done" : ""}">
      <div class="ngv-task-main">
        <div class="ngv-task-tags">
          <span class="ngv-pill ${isDone ? "is-ok" : "is-pending"}">${esc(TASK_STATUS_LABEL[tk.status] || tk.status)}</span>
          ${tk.department ? `<span class="ngv-pill">${esc(tk.department)}</span>` : ""}
          ${tk.priority && PRIORITY_LABEL[tk.priority] ? `<span class="ngv-pill is-lead">${esc(PRIORITY_LABEL[tk.priority])}</span>` : ""}
          ${tk.dueAt ? `<span class="ngv-pill">Hạn: ${esc(formatDueDate(tk.dueAt))}</span>` : ""}
        </div>
        <h4>${esc(tk.title)}</h4>
        ${tk.description ? `<p class="ngv-task-desc">${esc(tk.description)}</p>` : ""}
        ${tk.eventTitle ? `<p class="ngv-task-meta">Sự kiện: <strong>${esc(tk.eventTitle)}</strong></p>` : ""}
      </div>
      <div class="ngv-task-actions">
        <button type="button" class="btn ${isDone ? "btn--ghost" : "btn--primary"} btn--sm" data-ngv-task-id="${esc(tk.id)}" data-ngv-task-next="${esc(nextStatus)}">${esc(nextLabel)}</button>
      </div>
    </article>`;
  }

  function renderShiftCard(sh, prevDetails = {}) {
    const ev = sh.event || {};
    const brief = sh.brief || {};
    const hc = sh.headcount || { total: 0, attended: 0, remaining: 0 };
    const timeRange = [sh.callTime, sh.endTime].filter(Boolean).join(" – ");
    const stLabel =
      sh.status === "done"
        ? "Hoàn thành ca"
        : sh.status === "checked_in"
          ? "Đã có mặt"
          : "Chưa điểm danh có mặt";
    const stClass = sh.status === "checked_in" || sh.status === "done" ? "is-ok" : "is-pending";
    const chkPct = sh.checklistTotal ? Math.round((Number(sh.checklistDone || 0) / Number(sh.checklistTotal)) * 100) : 0;

    const teammates = sh.teammates || [];
    const coordinators = sh.coordinators || [];
    const arrivedPeers = teammates.filter((tm) => tm.status === "checked_in" || tm.status === "done").length;

    const teammatesHtml =
      teammates.length > 1 || coordinators.length > 0
        ? `<div class="ngv-block">
            ${
              teammates.length > 1
                ? `<div class="ngv-block-head">
                    <span>Đồng đội cùng ban (${teammates.length} người)</span>
                    <strong>${arrivedPeers}/${teammates.length} đã có mặt</strong>
                  </div>
                  <div class="ngv-peer-list">
                    ${teammates
                      .map((tm) => {
                        const tmSt = tm.status === "done" ? "Xong" : tm.status === "checked_in" ? "Đã có mặt" : "Chưa tới";
                        return `<div class="ngv-peer-row">
                          <div>
                            ${tm.isLead ? '<span class="ngv-pill is-lead">★ Trưởng ban</span> ' : ""}
                            <strong>${esc(tm.name)}</strong>${tm.isSelf ? ' <span class="ngv-muted">(Bạn)</span>' : ""}
                            ${tm.code ? ` <span class="ngv-muted">· ${esc(tm.code)}</span>` : ""}
                          </div>
                          <div class="ngv-peer-meta">
                            <span class="ngv-pill ${tm.status === "checked_in" || tm.status === "done" ? "is-ok" : ""}">${esc(tmSt)}</span>
                            <strong>${Number(tm.checklistDone || 0)}/${Number(tm.checklistTotal || 0)}</strong>
                          </div>
                        </div>`;
                      })
                      .join("")}
                  </div>`
                : ""
            }
            ${
              coordinators.length
                ? `<p class="ngv-coord-line"><strong>Điều phối trực buổi này:</strong> ${coordinators
                    .map((co) => `${co.isLead ? "★ " : ""}${esc(co.name)}`)
                    .join(", ")}</p>`
                : ""
            }
          </div>`
        : "";

    const checklistHtml = (sh.checklist || []).length
      ? `<div class="ngv-block">
          <div class="ngv-block-head">
            <span>Phần việc của bạn trong ca trực</span>
            <strong>${Number(sh.checklistDone || 0)}/${Number(sh.checklistTotal || 0)} (${chkPct}%)</strong>
          </div>
          <div class="ngv-progress-bar" aria-hidden="true"><span style="width:${chkPct}%"></span></div>
          <div class="ngv-checklist">
            ${sh.checklist
              .map(
                (it) => `<label class="ngv-chk-item${it.done ? " is-done" : ""}">
                  <input type="checkbox" data-ngv-toggle-shift="${esc(sh.id)}" data-ngv-toggle-item="${esc(it.id)}"${it.done ? " checked" : ""}>
                  <span>${esc(it.text)}</span>
                </label>`
              )
              .join("")}
          </div>
        </div>`
      : "";

    let checkinActionHtml = "";
    if (sh.canCheckin) {
      if (sh.consentAcceptedAt) {
        checkinActionHtml = `<button type="button" class="btn btn--primary btn--sm" data-ngv-open-checkin="${esc(ev.id)}">Mở Danh sách Check-in &amp; Quét QR</button>`;
      } else {
        checkinActionHtml = `<div class="ngv-consent-box">
          <label class="ngv-chk-item">
            <input type="checkbox" data-ngv-consent-cb="${esc(sh.id)}">
            <span>Tôi cam kết chỉ dùng danh sách điểm danh cho buổi này và bảo mật dữ liệu người tham dự theo Nghị định 13/2023.</span>
          </label>
          <button type="button" class="btn btn--primary btn--sm" data-ngv-accept-consent="${esc(sh.id)}" data-ngv-consent-event="${esc(ev.id)}">Xác nhận &amp; Mở Check-in</button>
        </div>`;
      }
    }

    let coordinatorHtml = "";
    if (sh.canOverview && sh.audienceProfile) {
      const prof = sh.audienceProfile;
      const orgPills = (prof.byOrganization || [])
        .map((o) => `<span class="ngv-pill">${esc(o.label)}: <strong>${Number(o.count || 0)}</strong></span>`)
        .join("");
      const rolePills = (prof.byRole || [])
        .map((r) => `<span class="ngv-pill">${esc(r.label)}: <strong>${Number(r.count || 0)}</strong></span>`)
        .join("");
      const teamRows = (sh.teamRoster || [])
        .map((tm) => {
          const tmSt = tm.status === "done" ? "Xong" : tm.status === "checked_in" ? "Đã có mặt" : "Chưa tới";
          return `<div class="ngv-peer-row">
            <div>${tm.isLead ? "★ " : ""}<strong>${esc(tm.roleTitle)}</strong> · ${esc(tm.assigneeName)}${tm.callTime ? ` (${esc(tm.callTime)})` : ""}</div>
            <div class="ngv-peer-meta">
              <span class="ngv-pill ${tm.status === "checked_in" || tm.status === "done" ? "is-ok" : ""}">${esc(tmSt)}</span>
              <strong>${Number(tm.checklistDone || 0)}/${Number(tm.checklistTotal || 0)}</strong>
            </div>
          </div>`;
        })
        .join("");

      coordinatorHtml = `<div class="ngv-coord-desk">
        <div class="ngv-block-head">
          <span>Bảng Điều phối · Chân dung khách hôm nay (Zero-PII)</span>
          <strong>Đi lần đầu: ${Number(prof.firstTimersCount || 0)}</strong>
        </div>
        ${orgPills ? `<div class="ngv-pill-row">${orgPills}</div>` : ""}
        ${rolePills ? `<div class="ngv-pill-row">${rolePills}</div>` : ""}
        ${
          teamRows
            ? `<div class="ngv-block-head" style="margin-top:12px;">
                <span>Tiến độ toàn đội NGV</span>
                <strong>${(sh.teamRoster || []).length} vị trí</strong>
              </div>
              <div class="ngv-peer-list">${teamRows}</div>`
            : ""
        }
      </div>`;
    }

    const briefOpen = Object.prototype.hasOwnProperty.call(prevDetails, sh.id) ? prevDetails[sh.id] : false;
    const briefHtml =
      brief.programOutline || brief.speakerNotes || brief.meetingPoint
        ? `<details class="ngv-brief" data-ngv-brief-id="${esc(sh.id)}"${briefOpen ? " open" : ""}>
            <summary>Kịch bản &amp; Lưu ý nội dung buổi gặp</summary>
            ${brief.meetingPoint ? `<p class="ngv-brief-meta"><strong>Điểm tập trung:</strong> ${esc(brief.meetingPoint)}</p>` : ""}
            ${brief.programOutline ? `<div class="ngv-brief-body">${esc(brief.programOutline).replace(/\n/g, "<br>")}</div>` : ""}
            ${brief.speakerNotes ? `<p class="ngv-brief-note"><strong>Lưu ý an toàn &amp; tinh thần đồng đẳng:</strong> ${esc(brief.speakerNotes)}</p>` : ""}
          </details>`
        : "";

    return `<article class="ngv-shift-card">
      <div class="ngv-shift-badges">
        ${sh.isLead ? '<span class="ngv-pill is-lead">★ Trưởng ban</span>' : ""}
        <span class="ngv-pill ${stClass}">${esc(stLabel)}</span>
        ${timeRange ? `<span class="ngv-pill">Giờ trực: ${esc(timeRange)}</span>` : ""}
        <span class="ngv-pill">Sĩ số cửa: <strong>${Number(hc.attended || 0)}/${Number(hc.total || 0)}</strong></span>
      </div>
      <h3 class="ngv-shift-title">${esc(sh.roleTitle)}</h3>
      <p class="ngv-shift-event">
        <strong>${esc(ev.title || "")}</strong>
        ${ev.dateDisplay || ev.date ? ` · ${esc(ev.dateDisplay || ev.date)}` : ""}
        ${ev.time ? ` (${esc(ev.time)})` : ""}
        ${ev.location ? ` · ${esc(ev.location)}` : ""}
      </p>
      ${sh.note ? `<p class="ngv-shift-note">${esc(sh.note)}</p>` : ""}
      <div class="ngv-shift-actions">
        ${
          sh.status === "assigned"
            ? `<button type="button" class="btn btn--outline btn--sm" data-ngv-arrived="${esc(sh.id)}">✓ Tôi đã có mặt</button>`
            : ""
        }
        ${checkinActionHtml}
        ${sh.canMedia ? '<a class="btn btn--outline btn--sm" href="/media/">Mở Kho Ảnh /media/ →</a>' : ""}
        ${
          ev.zaloGroupUrl
            ? `<a class="btn btn--outline btn--sm" href="${esc(ev.zaloGroupUrl)}" target="_blank" rel="noopener">Nhóm Zalo buổi gặp ↗</a>`
            : ""
        }
      </div>
      ${teammatesHtml}
      ${checklistHtml}
      ${briefHtml}
      ${coordinatorHtml}
    </article>`;
  }

  function renderWorkspace() {
    const root = $("#ngv-workspace-root");
    if (!root) return;

    const prevDetails = {};
    root.querySelectorAll("details[data-ngv-brief-id]").forEach((d) => {
      prevDetails[d.getAttribute("data-ngv-brief-id")] = Boolean(d.open);
    });
    const prevY = window.scrollY || 0;
    const hadContent = root.children.length > 0;

    const displayName = state.user?.name || "bạn";
    const firstName = displayName.trim().split(/\s+/).slice(-2).join(" ");
    const memberCode = state.user?.memberCode || "";
    const greeting = getGreetingByHour();
    const todayLabel = formatTodayVn();
    const initial = displayName.trim().slice(0, 1).toUpperCase() || "H";
    const banPills = collectBanPills();

    const totalChecklistItems = state.shifts.reduce((s, sh) => s + Number(sh.checklistTotal || 0), 0);
    const doneChecklistItems = state.shifts.reduce((s, sh) => s + Number(sh.checklistDone || 0), 0);
    const openChecklistItems = Math.max(0, totalChecklistItems - doneChecklistItems);

    const openTasks = state.tasks.filter((t) => t.status !== "done");
    const doneTasks = state.tasks.filter((t) => t.status === "done");
    const totalAllWork = totalChecklistItems + state.tasks.length;
    const doneAllWork = doneChecklistItems + doneTasks.length;
    const openAllWork = openChecklistItems + openTasks.length;
    const progressPct = totalAllWork > 0 ? Math.round((doneAllWork / totalAllWork) * 100) : 0;

    const upcomingOnly = state.upcomingEvents.filter((e) => e.kind === "upcoming");
    const pastEvents = state.upcomingEvents.filter((e) => e.kind !== "upcoming");
    const primaryShift = state.shifts[0] || null;
    const nextEvent = (primaryShift?.event?.title ? primaryShift.event : null) || upcomingOnly[0] || null;
    const nextEventCountdown = nextEvent ? computeCountdownText(nextEvent) : "";
    const eventsServed = Math.max(
      Number(state.serviceRecord?.eventsServed || 0),
      new Set(state.shifts.map((s) => s.eventId)).size
    );

    const avatarHtml = state.user?.avatarUrl
      ? `<img src="${esc(state.user.avatarUrl)}" alt="" class="ngv-id-avatar-img">`
      : `<span class="ngv-id-avatar-fallback">${esc(initial)}</span>`;

    // Resolve active Run-of-Show nodes
    const primaryBriefEvent =
      state.shifts.find((s) => s.brief?.programOutline || s.brief?.meetingPoint) ||
      upcomingOnly.find((e) => e.brief?.programOutline || e.brief?.meetingPoint) ||
      upcomingOnly[0] ||
      null;
    const rosEvent = primaryBriefEvent?.event || primaryBriefEvent;
    const rosBrief = primaryBriefEvent?.brief || {};
    const rosNodes = parseRunOfShowLines(rosBrief.programOutline || "");
    const fallbackNodes =
      !rosNodes.length && rosEvent
        ? [
            { timeLabel: "Trước giờ G 45'", text: "Đội ngũ NGV tập trung tại điểm hẹn, sắp xếp không gian & kiểm tra bàn đón tiếp", state: "upcoming" },
            { timeLabel: rosEvent.time || "Giờ G", text: `Khai mạc ${rosEvent.title} — đón khách và giữ nhịp lắng nghe đồng đẳng`, state: "upcoming" },
            { timeLabel: "Sau buổi gặp", text: "Thu dọn không gian sạch đẹp, mời viết Lưu bút & gửi ảnh chọn lọc lên Kho /media/", state: "upcoming" },
          ]
        : [];
    const activeNodes = rosNodes.length ? rosNodes : fallbackNodes;

    // VIEW 1: DASHBOARD (Hero + TASKS-FIRST 2-COLUMN WORKSPACE RIGHT ABOVE THE FOLD)
    if (state.view === "dashboard") {
      const heroHtml = `
        <header class="ngv-sanctuary ngv-sanctuary--compact">
          <div class="ngv-sanctuary-grid">
            <div class="ngv-sanctuary-left">
              <div class="ngv-sanctuary-kicker">
                <span>Không gian Người Giúp Việc</span>
                ${todayLabel ? `<span class="ngv-dot" aria-hidden="true">·</span><span>${esc(todayLabel)}</span>` : ""}
              </div>
              <h1 class="ngv-sanctuary-title">${esc(greeting)}, ${esc(firstName)}</h1>
              ${
                nextEvent
                  ? `<div class="ngv-next-pulse">
                      <span class="ngv-pulse-dot" aria-hidden="true"></span>
                      <div class="ngv-next-pulse-body">
                        <strong>${esc(nextEvent.title)}</strong>
                        <span>${esc([nextEvent.dateDisplay || nextEvent.date, nextEvent.time, nextEvent.location].filter(Boolean).join(" · "))}</span>
                      </div>
                      ${nextEventCountdown ? `<span class="ngv-countdown-pill">${esc(nextEventCountdown)}</span>` : ""}
                    </div>`
                  : `<p class="ngv-sanctuary-sub">Cảm ơn bạn luôn đồng hành cùng HolaRise — mọi đầu việc và lịch trình của bạn đều nằm gọn tại đây.</p>`
              }
            </div>

            <aside class="ngv-id-card" aria-label="Thẻ Người Giúp Việc của bạn">
              <div class="ngv-id-top">
                <div class="ngv-id-avatar">${avatarHtml}</div>
                <div class="ngv-id-meta">
                  <span class="ngv-id-kicker">★ THẺ NGV${memberCode ? ` · ${esc(memberCode)}` : ""}</span>
                  <strong>${esc(displayName)}</strong>
                  ${state.user?.roleTitle ? `<span class="ngv-id-role">${esc(state.user.roleTitle)}</span>` : ""}
                </div>
              </div>
              <div class="ngv-id-bans">
                ${banPills
                  .map(
                    (b) =>
                      `<span class="ngv-id-pill${b.isLead ? " is-lead" : ""}">${b.isLead ? "★ Trưởng ban · " : ""}${esc(b.label)}</span>`
                  )
                  .join("")}
              </div>
              <div class="ngv-id-foot">
                <button type="button" class="ngv-id-refresh" id="btn-ngv-refresh">Làm mới</button>
                <a href="/tham-gia/" class="ngv-id-link">Thẻ Thành Viên ↗</a>
              </div>
            </aside>
          </div>

          <div class="ngv-metrics-ribbon">
            <button type="button" class="ngv-metric-tile ngv-metric-tile--btn" data-ngv-jump="tasks">
              <span class="ngv-metric-label">Công việc cần làm</span>
              <strong class="ngv-metric-val">${openAllWork}</strong>
              <span class="ngv-metric-hint">${openChecklistItems} ca trực · ${openTasks.length} việc Ban</span>
            </button>
            <button type="button" class="ngv-metric-tile ngv-metric-tile--btn" data-ngv-jump="tasks">
              <span class="ngv-metric-label">Đã hoàn thành</span>
              <strong class="ngv-metric-val">${doneAllWork}/${totalAllWork}</strong>
              <span class="ngv-metric-hint">${totalAllWork ? `${progressPct}% lộ trình` : "Sẵn sàng"}</span>
            </button>
            <button type="button" class="ngv-metric-tile ngv-metric-tile--btn" data-ngv-jump="shifts">
              <span class="ngv-metric-label">Ca trực của bạn</span>
              <strong class="ngv-metric-val">${state.shifts.length}</strong>
              <span class="ngv-metric-hint">${primaryShift ? esc(primaryShift.roleTitle) : "Chưa xếp ca"}</span>
            </button>
            <button type="button" class="ngv-metric-tile ngv-metric-tile--btn" data-ngv-jump="timeline">
              <span class="ngv-metric-label">Lịch trình sắp tới</span>
              <strong class="ngv-metric-val">${upcomingOnly.length} buổi</strong>
              <span class="ngv-metric-hint">${eventsServed} buổi đã đồng hành</span>
            </button>
          </div>
        </header>
      `;

      // Left Column of Dashboard: WORK IMMEDIATELY VISIBLE!
      const shiftChecklistBlocks = state.shifts
        .filter((sh) => (sh.checklist || []).length > 0)
        .map((sh) => {
          const pct = sh.checklistTotal ? Math.round((Number(sh.checklistDone || 0) / Number(sh.checklistTotal)) * 100) : 0;
          return `<div class="ngv-dash-work-group">
            <div class="ngv-block-head">
              <span>${sh.isLead ? "★ " : ""}${esc(sh.roleTitle)} · ${esc(sh.event?.title || "")}</span>
              <strong>${Number(sh.checklistDone || 0)}/${Number(sh.checklistTotal || 0)} (${pct}%)</strong>
            </div>
            <div class="ngv-progress-bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
            <div class="ngv-checklist">
              ${sh.checklist
                .map(
                  (it) => `<label class="ngv-chk-item${it.done ? " is-done" : ""}">
                    <input type="checkbox" data-ngv-toggle-shift="${esc(sh.id)}" data-ngv-toggle-item="${esc(it.id)}"${it.done ? " checked" : ""}>
                    <span>${esc(it.text)}</span>
                  </label>`
                )
                .join("")}
            </div>
          </div>`;
        })
        .join("");

      const openBanTasksHtml = openTasks.length
        ? `<div class="ngv-dash-work-group">
            <div class="ngv-block-head">
              <span>Đầu việc Ban đang mở</span>
              <strong>${openTasks.length} việc</strong>
            </div>
            <div class="ngv-task-list">${openTasks.slice(0, 5).map(renderTaskRow).join("")}</div>
          </div>`
        : "";

      const dashWorkColHtml = `
        <section class="ngv-dash-card ngv-dash-card--work" aria-labelledby="ngv-dash-work-h">
          <div class="ngv-dash-card-head">
            <div>
              <h2 id="ngv-dash-work-h">Công việc của bạn ngay lúc này</h2>
              <p class="ngv-muted">${openAllWork > 0 ? `Tick trực tiếp khi hoàn thành (${doneAllWork}/${totalAllWork} xong · ${progressPct}%)` : "Tất cả phần việc hiện tại đều đã hoàn thành."}</p>
            </div>
            <button type="button" class="btn btn--ghost btn--sm" data-ngv-jump="tasks">Tất cả đầu việc →</button>
          </div>
          ${
            shiftChecklistBlocks || openBanTasksHtml
              ? `${shiftChecklistBlocks}${openBanTasksHtml}`
              : `<div class="ngv-empty-card ngv-empty-card--compact">
                  <p>Hiện chưa có phần việc nào cần xử lý gấp. Xem thêm lịch trình sự kiện sắp tới ở cột bên cạnh.</p>
                </div>`
          }
        </section>
      `;

      // Right Column of Dashboard: Quick Shift Action + Mini Live Timeline
      const quickShiftHtml = primaryShift
        ? (() => {
            const ev = primaryShift.event || {};
            const hc = primaryShift.headcount || { total: 0, attended: 0 };
            const timeRange = [primaryShift.callTime, primaryShift.endTime].filter(Boolean).join(" – ");
            const arrived = primaryShift.status === "checked_in" || primaryShift.status === "done";
            return `<section class="ngv-dash-card">
              <div class="ngv-dash-card-head">
                <div>
                  <span class="ngv-kicker">Ca trực gần nhất</span>
                  <h2>${esc(primaryShift.roleTitle)}</h2>
                </div>
                <span class="ngv-pill ${arrived ? "is-ok" : "is-pending"}">${arrived ? "Đã có mặt" : "Chưa điểm danh"}</span>
              </div>
              <p class="ngv-shift-event"><strong>${esc(ev.title || "")}</strong>${timeRange ? ` · Giờ trực ${esc(timeRange)}` : ""} · Sĩ số cửa <strong>${hc.attended}/${hc.total}</strong></p>
              <div class="ngv-shift-actions">
                ${!arrived ? `<button type="button" class="btn btn--primary btn--sm" data-ngv-arrived="${esc(primaryShift.id)}">✓ Tôi đã có mặt</button>` : ""}
                ${primaryShift.canCheckin ? `<button type="button" class="btn btn--outline btn--sm" data-ngv-jump="checkin">Mở Check-in &amp; QR</button>` : ""}
                <button type="button" class="btn btn--outline btn--sm" data-ngv-jump="shifts">Đồng đội &amp; Chi tiết</button>
                ${ev.zaloGroupUrl ? `<a class="btn btn--ghost btn--sm" href="${esc(ev.zaloGroupUrl)}" target="_blank" rel="noopener">Nhóm Zalo ↗</a>` : ""}
              </div>
            </section>`;
          })()
        : "";

      const miniTimelineHtml = activeNodes.length
        ? `<section class="ngv-dash-card ngv-dash-card--ros">
            <div class="ngv-dash-card-head">
              <div>
                <span class="ngv-kicker">Mạch thời gian buổi gặp</span>
                <h2>${esc(rosEvent?.title || "Lộ trình sự kiện")}</h2>
              </div>
              <button type="button" class="btn btn--ghost btn--sm" data-ngv-jump="timeline">Timeline đầy đủ →</button>
            </div>
            <ol class="ngv-vtl">
              ${activeNodes
                .slice(0, 4)
                .map(
                  (n) => `<li class="ngv-vtl-node is-${esc(n.state)}">
                    <span class="ngv-vtl-dot" aria-hidden="true"></span>
                    <div class="ngv-vtl-time">${esc(n.timeLabel)}${n.state === "now" ? ' <span class="ngv-now-tag">Đang diễn ra</span>' : ""}</div>
                    <div class="ngv-vtl-text">${esc(n.text)}</div>
                  </li>`
                )
                .join("")}
            </ol>
          </section>`
        : "";

      root.innerHTML = `
        ${heroHtml}
        <div class="ngv-dash-grid">
          <div class="ngv-dash-col">${dashWorkColHtml}</div>
          <div class="ngv-dash-col">${quickShiftHtml}${miniTimelineHtml}</div>
        </div>
      `;
    } else if (state.view === "tasks") {
      // VIEW 2: FULL WORK & MILESTONES TAB
      const groupedOpenPhases = PHASE_ORDER.map((ph) => ({
        phase: ph,
        label: PHASE_LABEL[ph] || ph,
        items: openTasks.filter((t) => (t.phase || "general") === ph),
      })).filter((g) => g.items.length > 0);

      const shiftChecklistFull = state.shifts
        .filter((sh) => (sh.checklist || []).length > 0)
        .map((sh) => {
          const pct = sh.checklistTotal ? Math.round((Number(sh.checklistDone || 0) / Number(sh.checklistTotal)) * 100) : 0;
          return `<div class="ngv-shift-card">
            <div class="ngv-block-head">
              <span><strong>${esc(sh.roleTitle)}</strong> · ${esc(sh.event?.title || "")}</span>
              <strong>${Number(sh.checklistDone || 0)}/${Number(sh.checklistTotal || 0)} (${pct}%)</strong>
            </div>
            <div class="ngv-progress-bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
            <div class="ngv-checklist">
              ${sh.checklist
                .map(
                  (it) => `<label class="ngv-chk-item${it.done ? " is-done" : ""}">
                    <input type="checkbox" data-ngv-toggle-shift="${esc(sh.id)}" data-ngv-toggle-item="${esc(it.id)}"${it.done ? " checked" : ""}>
                    <span>${esc(it.text)}</span>
                  </label>`
                )
                .join("")}
            </div>
          </div>`;
        })
        .join("");

      root.innerHTML = `
        <div class="page-head">
          <div>
            <h1>Công việc &amp; Dấu ấn đồng hành</h1>
            <p class="page-sub">Toàn bộ phần việc ca trực, đầu việc theo Ban và dấu ấn bạn đã hoàn thiện cùng HolaRise.</p>
          </div>
          <div class="page-actions">
            <button type="button" class="btn btn--outline btn--sm" id="btn-ngv-refresh">Làm mới</button>
          </div>
        </div>

        <div class="ngv-blessings-progress">
          <div>
            <span class="ngv-kicker">Nhịp phụng sự của bạn</span>
            <h3>${doneAllWork}/${totalAllWork} phần việc đã hoàn thiện${totalAllWork ? ` (${progressPct}%)` : ""}</h3>
            <p class="ngv-muted">${
              openAllWork > 0
                ? `Còn ${openAllWork} đầu việc đang chờ bạn chung tay — mỗi bước nhỏ đều làm buổi gặp thêm trọn vẹn.`
                : "Mọi đầu việc hiện tại đều đã gọn gàng. Cảm ơn tinh thần bền bỉ của bạn."
            }</p>
          </div>
          <div class="ngv-progress-bar ngv-progress-bar--lg" aria-hidden="true"><span style="width:${totalAllWork ? progressPct : 100}%"></span></div>
        </div>

        ${
          shiftChecklistFull
            ? `<section class="ngv-section">
                <div class="ngv-section-head">
                  <h2>Phần việc ngay trong ca trực</h2>
                  <span class="ngv-muted">${doneChecklistItems}/${totalChecklistItems} hoàn thành</span>
                </div>
                <div class="ngv-shifts-grid">${shiftChecklistFull}</div>
              </section>`
            : ""
        }

        <section class="ngv-section">
          <div class="ngv-section-head">
            <h2>Đầu việc theo từng chặng Ban</h2>
            <span class="ngv-muted">${openTasks.length} việc đang mở</span>
          </div>
          ${
            groupedOpenPhases.length
              ? groupedOpenPhases
                  .map(
                    (grp) => `<div class="ngv-phase-group">
                      <div class="ngv-phase-head">
                        <span>${esc(grp.label)}</span>
                        <strong>${grp.items.length} đầu việc</strong>
                      </div>
                      <div class="ngv-task-list">${grp.items.map(renderTaskRow).join("")}</div>
                    </div>`
                  )
                  .join("")
              : `<div class="ngv-empty-card ngv-empty-card--compact"><p>Chưa có đầu việc Ban nào khác ngoài danh sách phần việc ca trực ở trên.</p></div>`
          }
          ${
            doneTasks.length
              ? `<details class="ngv-done-fold" open>
                  <summary>Dấu ấn đã hoàn thành (${doneTasks.length} đầu việc)</summary>
                  <div class="ngv-task-list" style="margin-top:10px;">${doneTasks.map(renderTaskRow).join("")}</div>
                </details>`
              : ""
          }
        </section>
      `;
    } else if (state.view === "shifts") {
      // VIEW 3: FULL SHIFTS & TEAMMATES TAB
      const shiftsHtml = state.shifts.length
        ? state.shifts.map((sh) => renderShiftCard(sh, prevDetails)).join("")
        : `<div class="ngv-empty-card">
            <h3>Chưa có ca trực sự kiện nào được gán</h3>
            <p>Thẻ NGV của bạn đã sẵn sàng. Khi Ban Điều Hành phân công vị trí cho buổi gặp kế tiếp, ca trực và đồng đội cùng ban sẽ hiện tại đây.</p>
          </div>`;
      root.innerHTML = `
        <div class="page-head">
          <div>
            <h1>Ca trực &amp; Đồng đội cùng ban</h1>
            <p class="page-sub">Xem vị trí trực, đồng đội cùng ban, trưởng ban, kịch bản và bảng Điều phối (nếu được cấp quyền).</p>
          </div>
          <div class="page-actions">
            <button type="button" class="btn btn--outline btn--sm" id="btn-ngv-refresh">Làm mới</button>
          </div>
        </div>
        <div class="ngv-shifts-grid">${shiftsHtml}</div>
      `;
    } else if (state.view === "timeline") {
      // VIEW 4: FULL TIMELINE TAB
      const timelineRoadmapHtml = upcomingOnly.length
        ? `<div class="ngv-roadmap-list">
            ${upcomingOnly
              .map((ev) => {
                const badge = parseDateBadge(ev.date);
                const cd = computeCountdownText(ev);
                const hc = ev.headcount || { total: 0, attended: 0 };
                const booked = Math.max(Number(hc.total || 0), Number(hc.total || 0) + Number(ev.externalBooked || 0));
                const myShiftTags = (ev.myShifts || [])
                  .map(
                    (ms) =>
                      `<span class="ngv-pill is-ok">${ms.isLead ? "★ " : ""}${esc(ms.roleTitle)}${ms.callTime ? ` (${esc(ms.callTime)})` : ""}</span>`
                  )
                  .join("");
                return `<article class="ngv-roadmap-item${(ev.myShifts || []).length ? " is-assigned" : ""}">
                  <div class="ngv-date-box" aria-hidden="true">
                    <strong>${esc(badge.day)}</strong>
                    <span>${esc(badge.month)}</span>
                  </div>
                  <div class="ngv-roadmap-body">
                    <div class="ngv-roadmap-head">
                      <h3>${esc(ev.title)}</h3>
                      ${cd ? `<span class="ngv-pill is-pending">${esc(cd)}</span>` : ""}
                    </div>
                    <p class="ngv-roadmap-meta">${esc([ev.dateDisplay || ev.date, ev.time, ev.location].filter(Boolean).join(" · "))}</p>
                    <div class="ngv-roadmap-tags">
                      ${myShiftTags || '<span class="ngv-pill">Lịch cộng đồng HolaRise</span>'}
                      <span class="ngv-pill">Đăng ký: <strong>${booked}${ev.seatCapacity > 0 ? `/${ev.seatCapacity}` : ""}</strong></span>
                    </div>
                  </div>
                  <div class="ngv-roadmap-actions">
                    ${ev.zaloGroupUrl ? `<a class="btn btn--outline btn--sm" href="${esc(ev.zaloGroupUrl)}" target="_blank" rel="noopener">Zalo ↗</a>` : ""}
                    <a class="btn btn--ghost btn--sm" href="/su-kien/${encodeURIComponent(ev.slug)}/" target="_blank" rel="noopener">Thư mời ↗</a>
                  </div>
                </article>`;
              })
              .join("")}
          </div>`
        : `<div class="ngv-empty-card ngv-empty-card--compact"><p>Chưa có sự kiện sắp diễn ra nào được công bố.</p></div>`;

      const verticalRosHtml = activeNodes.length
        ? `<div class="ngv-ros-card">
            <div class="ngv-ros-head">
              <div>
                <span class="ngv-kicker">Mạch thời gian chi tiết</span>
                <h3>${esc(rosEvent?.title || "Lộ trình buổi gặp")}</h3>
              </div>
              ${rosBrief.meetingPoint ? `<span class="ngv-pill is-ok">Tập trung: ${esc(rosBrief.meetingPoint)}</span>` : ""}
            </div>
            <ol class="ngv-vtl">
              ${activeNodes
                .map(
                  (n) => `<li class="ngv-vtl-node is-${esc(n.state)}">
                    <span class="ngv-vtl-dot" aria-hidden="true"></span>
                    <div class="ngv-vtl-time">${esc(n.timeLabel)}${n.state === "now" ? ' <span class="ngv-now-tag">Đang diễn ra</span>' : ""}</div>
                    <div class="ngv-vtl-text">${esc(n.text)}</div>
                  </li>`
                )
                .join("")}
            </ol>
            ${
              rosBrief.speakerNotes
                ? `<p class="ngv-ros-safety"><strong>Nguyên tắc đồng hành &amp; Safeguarding:</strong> ${esc(rosBrief.speakerNotes)}</p>`
                : ""
            }
          </div>`
        : "";

      const pastFoldHtml = pastEvents.length
        ? `<details class="ngv-done-fold" style="margin-top:12px;">
            <summary>Các chặng hành trình đã diễn ra (${pastEvents.length} sự kiện)</summary>
            <div class="ngv-roadmap-list" style="margin-top:10px;">
              ${pastEvents
                .slice(0, 6)
                .map((ev) => {
                  const badge = parseDateBadge(ev.date);
                  return `<div class="ngv-roadmap-item is-past">
                    <div class="ngv-date-box"><strong>${esc(badge.day)}</strong><span>${esc(badge.month)}</span></div>
                    <div class="ngv-roadmap-body">
                      <div class="ngv-roadmap-head"><h3>${esc(ev.title)}</h3></div>
                      <p class="ngv-roadmap-meta">${esc([ev.dateDisplay || ev.date, ev.location].filter(Boolean).join(" · "))}</p>
                    </div>
                    <div class="ngv-roadmap-actions">
                      <a class="btn btn--ghost btn--sm" href="/su-kien/${encodeURIComponent(ev.slug)}/" target="_blank" rel="noopener">Ký ức ↗</a>
                    </div>
                  </div>`;
                })
                .join("")}
            </div>
          </details>`
        : "";

      root.innerHTML = `
        <div class="page-head">
          <div>
            <h1>Timeline đầy đủ</h1>
            <p class="page-sub">Toàn bộ lộ trình sự kiện sắp tới của HolaRise và mạch thời gian chi tiết trong buổi gặp.</p>
          </div>
          <div class="page-actions">
            <button type="button" class="btn btn--outline btn--sm" id="btn-ngv-refresh">Làm mới</button>
          </div>
        </div>
        <div class="ngv-timeline-layout">
          <div class="ngv-timeline-col">
            ${timelineRoadmapHtml}
            ${pastFoldHtml}
          </div>
          <div class="ngv-timeline-col">
            ${verticalRosHtml}
          </div>
        </div>
      `;
    } else if (state.view === "checkin") {
      // VIEW 5: DEDICATED CHECK-IN & QR TAB
      const checkinShifts = state.shifts.filter((s) => s.canCheckin);
      const needsConsentShift = checkinShifts.find((s) => !s.consentAcceptedAt);
      const readyShifts = checkinShifts.filter((s) => s.consentAcceptedAt);

      root.innerHTML = `
        <div class="page-head">
          <div>
            <h1>Check-in &amp; Quét QR tại cửa</h1>
            <p class="page-sub">Danh sách điểm danh che 4 số cuối SĐT tuân thủ Nghị định 13/2023/NĐ-CP.</p>
          </div>
          <div class="page-actions">
            <button type="button" class="btn btn--outline btn--sm" id="btn-ngv-refresh">Làm mới</button>
          </div>
        </div>
        ${
          !checkinShifts.length
            ? `<div class="ngv-empty-card"><h3>Chưa có sự kiện nào mở quyền Check-in</h3><p>Khi được phân vào Ban Lễ tân hoặc Điều phối hiện trường, bảng Check-in &amp; Quét QR sẽ tự động kích hoạt tại đây.</p></div>`
            : needsConsentShift && !readyShifts.length
              ? `<div class="ngv-shift-card">
                  <h3>Xác nhận cam kết bảo mật trước khi mở danh sách khách</h3>
                  <p class="ngv-shift-event"><strong>${esc(needsConsentShift.event?.title || "")}</strong> · ${esc(needsConsentShift.roleTitle)}</p>
                  <div class="ngv-consent-box">
                    <label class="ngv-chk-item">
                      <input type="checkbox" data-ngv-consent-cb="${esc(needsConsentShift.id)}">
                      <span>Tôi cam kết chỉ dùng danh sách điểm danh cho buổi này và bảo mật dữ liệu người tham dự theo Nghị định 13/2023.</span>
                    </label>
                    <button type="button" class="btn btn--primary btn--sm" data-ngv-accept-consent="${esc(needsConsentShift.id)}" data-ngv-consent-event="${esc(needsConsentShift.event?.id || "")}">Xác nhận &amp; Mở Check-in ngay</button>
                  </div>
                </div>`
              : `<div class="ngv-shift-actions" style="margin-bottom:12px;">
                  ${readyShifts
                    .map(
                      (s) =>
                        `<button type="button" class="btn ${state.checkinEventId === s.event?.id ? "btn--primary" : "btn--outline"} btn--sm" data-ngv-open-checkin="${esc(s.event?.id || "")}">${esc(s.event?.title || "Mở Check-in")}</button>`
                    )
                    .join("")}
                </div>`
        }
      `;
    }

    if (hadContent && state.view !== "checkin") {
      window.scrollTo({ top: prevY, behavior: "instant" });
    }
    syncSidebarNav();
  }

  /* =========================================================================
     INLINE ON-SITE CHECK-IN PANEL (MASKED 4-DIGIT PHONE + QR + WALK-IN)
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

  function renderCheckinDrawer() {
    const drawer = $("#ngv-checkin-drawer");
    if (!drawer) return;
    if (!state.checkinEventId || !state.checkinData) {
      stopQrScanner();
      drawer.hidden = true;
      drawer.innerHTML = "";
      return;
    }
    drawer.hidden = false;
    const d = state.checkinData;
    const stats = d.stats || { total: 0, attended: 0, remaining: 0 };
    const q = state.checkinSearch.trim().toLowerCase();
    const list = (d.attendees || []).filter((a) => {
      if (!q) return true;
      return (
        String(a.fullName || "").toLowerCase().includes(q) ||
        String(a.organization || "").toLowerCase().includes(q) ||
        String(a.maskedPhone || "").toLowerCase().includes(q)
      );
    });

    drawer.innerHTML = `
      <div class="ngv-checkin-head">
        <div>
          <p class="ngv-kicker">Check-in hiện trường · Che PII (Nghị định 13/2023)</p>
          <h3>${esc(d.event?.title || "Danh sách điểm danh")}</h3>
          <p class="ngv-muted">Đã đến: <strong>${stats.attended}</strong> / ${stats.total} · Chưa đến: <strong>${stats.remaining}</strong></p>
        </div>
        ${state.view !== "checkin" ? '<button type="button" class="btn btn--outline btn--sm" id="btn-ngv-close-checkin">Đóng bảng Check-in</button>' : ""}
      </div>

      <div class="ngv-checkin-tools">
        <input type="search" id="ngv-checkin-search" class="ngv-input" value="${esc(state.checkinSearch)}" placeholder="Tìm tên khách, đơn vị hoặc 4 số cuối SĐT..." aria-label="Tìm khách check-in">
        <div class="ngv-qr-bar">
          <input type="text" id="ngv-qr-input" class="ngv-input" placeholder="Nhập / dán mã thẻ HR-YYMMDD-STT..." aria-label="Mã thẻ thành viên">
          <button type="button" class="btn btn--primary btn--sm" id="btn-ngv-qr-submit">Check-in mã</button>
          <button type="button" class="btn btn--outline btn--sm" id="btn-ngv-qr-scan">Quét QR</button>
        </div>
        <div id="ngv-qr-status" class="ngv-qr-status" hidden></div>
        <div id="ngv-qr-video-wrap" class="ngv-qr-video-wrap" hidden>
          <video id="ngv-qr-video" playsinline muted></video>
          <button type="button" class="btn btn--ghost btn--sm" id="btn-ngv-qr-stop">Tắt camera</button>
        </div>
      </div>

      <details class="ngv-walkin-fold">
        <summary>+ Ghi nhận khách đến thẳng tại cửa (Walk-in)</summary>
        <form id="ngv-walkin-form" class="ngv-walkin-form">
          <input type="text" name="walkInName" class="ngv-input" required minlength="2" placeholder="Họ và tên khách *">
          <input type="text" name="walkInOrg" class="ngv-input" placeholder="Trường / Đơn vị (không bắt buộc)">
          <input type="tel" name="walkInPhone" class="ngv-input" placeholder="SĐT (không bắt buộc)">
          <button type="submit" class="btn btn--primary btn--sm">Ghi nhận &amp; Điểm danh luôn</button>
        </form>
      </details>

      <div class="ngv-attendee-list">
        ${
          list.length
            ? list
                .map(
                  (a) => `<div class="ngv-attendee-row${a.checkedIn ? " is-checked" : ""}">
                    <div>
                      <strong>${esc(a.fullName)}</strong>
                      <div class="ngv-muted">${esc([a.organization, a.maskedPhone].filter(Boolean).join(" · "))}</div>
                    </div>
                    <button type="button" class="btn ${a.checkedIn ? "btn--outline" : "btn--primary"} btn--sm" data-ngv-toggle-attendee="${esc(a.id)}" data-ngv-next-checked="${a.checkedIn ? "0" : "1"}">${a.checkedIn ? "✓ Đã đến" : "Điểm danh"}</button>
                  </div>`
                )
                .join("")
            : '<p class="ngv-muted" style="margin:8px 0;">Không tìm thấy khách nào khớp từ khóa.</p>'
        }
      </div>
    `;
  }

  async function openCheckin(eventId) {
    state.checkinEventId = eventId;
    try {
      const data = await api(`/api/member/checkin?eventId=${encodeURIComponent(eventId)}`);
      state.checkinData = data;
      renderCheckinDrawer();
      if (state.view !== "checkin") {
        $("#ngv-checkin-drawer")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    } catch (err) {
      state.checkinEventId = "";
      toast(err.message, "error");
    }
  }

  async function submitQrCode(rawCode) {
    const code = String(rawCode || "").trim();
    if (!code || !state.checkinEventId) return;
    const statusEl = $("#ngv-qr-status");
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.textContent = "Đang xác thực mã thẻ...";
    }
    try {
      const res = await api("/api/member/checkin", {
        method: "POST",
        body: { eventId: state.checkinEventId, qrCode: code, allowWalkIn: true },
      });
      if (statusEl) {
        statusEl.hidden = false;
        statusEl.textContent = `✓ Đã check-in: ${res.fullName || res.memberCode || "Thành viên"}${res.isFirstTime ? " · Lần đầu tham dự — ưu tiên đón tiếp!" : ""}`;
      }
      await openCheckin(state.checkinEventId);
      loadAll({ silent: true });
    } catch (err) {
      if (statusEl) {
        statusEl.hidden = false;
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
      if (state.view === "checkin" && !state.checkinEventId) {
        const readyShift = state.shifts.find((s) => s.canCheckin && s.consentAcceptedAt && s.event?.id);
        if (readyShift) openCheckin(readyShift.event.id);
      }
    } catch (err) {
      if (!silent) toast(err.message, "error");
    } finally {
      state.loading = false;
    }
  }

  function bindSidebarOnce() {
    ["#admin-sidebar", ".mobile-bottom-nav"].forEach((sel) => {
      const navRoot = $(sel);
      if (!navRoot || navRoot.dataset.ngvNavBound === "1") return;
      navRoot.dataset.ngvNavBound = "1";
      navRoot.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-ngv-nav]");
        if (!btn) return;
        const targetView = btn.getAttribute("data-ngv-nav") || "dashboard";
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
      const jumpBtn = e.target.closest("[data-ngv-jump]");
      if (jumpBtn) {
        setView(jumpBtn.getAttribute("data-ngv-jump") || "dashboard");
        return;
      }

      if (e.target.closest("#btn-ngv-refresh")) {
        loadAll({ silent: false });
        return;
      }

      const arrivedBtn = e.target.closest("[data-ngv-arrived]");
      if (arrivedBtn) {
        arrivedBtn.disabled = true;
        try {
          await api("/api/member/crew", {
            method: "POST",
            body: { crewId: arrivedBtn.dataset.ngvArrived, action: "check_in_shift" },
          });
          toast("Đã ghi nhận bạn có mặt tại điểm hẹn!", "success");
          await loadAll({ silent: true });
        } catch (err) {
          toast(err.message, "error");
          arrivedBtn.disabled = false;
        }
        return;
      }

      const acceptBtn = e.target.closest("[data-ngv-accept-consent]");
      if (acceptBtn) {
        const shiftId = acceptBtn.dataset.ngvAcceptConsent;
        const evId = acceptBtn.dataset.ngvConsentEvent;
        const cb = panel.querySelector(`[data-ngv-consent-cb="${CSS.escape(shiftId)}"]`);
        if (!cb || !cb.checked) {
          toast("Vui lòng đánh dấu đồng ý cam kết bảo mật Nghị định 13/2023 trước khi mở Check-in.", "error");
          return;
        }
        acceptBtn.disabled = true;
        try {
          await api("/api/member/crew", {
            method: "POST",
            body: { crewId: shiftId, action: "accept_consent", consentAccepted: true },
          });
          toast("Đã xác nhận cam kết bảo mật.", "success");
          await loadAll({ silent: true });
          if (evId) await openCheckin(evId);
        } catch (err) {
          toast(err.message, "error");
          acceptBtn.disabled = false;
        }
        return;
      }

      const openCheckinBtn = e.target.closest("[data-ngv-open-checkin]");
      if (openCheckinBtn) {
        openCheckin(openCheckinBtn.dataset.ngvOpenCheckin);
        return;
      }

      if (e.target.closest("#btn-ngv-close-checkin")) {
        state.checkinEventId = "";
        state.checkinData = null;
        renderCheckinDrawer();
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
          toast("Trình duyệt chưa hỗ trợ quét QR trực tiếp — hãy dán mã HR-YYMMDD-STT vào ô bên cạnh.", "info");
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
          toast("Không mở được camera. Hãy cấp quyền camera hoặc nhập mã thẻ thủ công.", "error");
        }
        return;
      }

      const attBtn = e.target.closest("[data-ngv-toggle-attendee]");
      if (attBtn) {
        attBtn.disabled = true;
        try {
          await api("/api/member/checkin", {
            method: "POST",
            body: {
              eventId: state.checkinEventId,
              registrationId: attBtn.dataset.ngvToggleAttendee,
              checkedIn: attBtn.dataset.ngvNextChecked === "1",
            },
          });
          await openCheckin(state.checkinEventId);
          loadAll({ silent: true });
        } catch (err) {
          toast(err.message, "error");
          attBtn.disabled = false;
        }
        return;
      }

      const taskBtn = e.target.closest("[data-ngv-task-id]");
      if (taskBtn) {
        taskBtn.disabled = true;
        try {
          await api("/api/member/tasks", {
            method: "PATCH",
            body: { taskId: taskBtn.dataset.ngvTaskId, status: taskBtn.dataset.ngvTaskNext },
          });
          toast("Đã cập nhật tiến độ đầu việc.", "success");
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
      chk.disabled = true;
      try {
        await api("/api/member/crew", {
          method: "POST",
          body: { crewId: shiftId, action: "toggle_item", itemId, done },
        });
        await loadAll({ silent: true });
      } catch (err) {
        chk.checked = !done;
        toast(err.message, "error");
      } finally {
        chk.disabled = false;
      }
    });

    panel.addEventListener("input", (e) => {
      if (e.target && e.target.id === "ngv-checkin-search") {
        state.checkinSearch = e.target.value || "";
        renderCheckinDrawer();
        const input = $("#ngv-checkin-search");
        if (input) {
          input.focus();
          const len = input.value.length;
          input.setSelectionRange?.(len, len);
        }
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
        toast("Đã ghi nhận & điểm danh khách tại cửa.", "success");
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
      if (state.active && document.visibilityState === "visible") {
        loadAll({ silent: true });
      }
    }, 15000);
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
        return state.shifts.length > 0;
      } catch {
        return false;
      }
    },
  };
})();
