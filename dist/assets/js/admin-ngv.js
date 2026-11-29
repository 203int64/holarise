/**
 * HolaRise NGV (Người Giúp Việc) Personal Workspace inside /admin/
 * - Warm editorial greeting, active Ban/Station identity & service impact counters
 * - Event Shift Cards (live door count, teammates + ★ Trưởng ban, Run-of-Show brief, 1-tap checklist)
 * - Scoped Zero-PII Coordinator Overview & Privacy-Masked On-site Check-in + QR + Walk-in
 * - Upcoming Service Tasks (/api/member/tasks) with 1-tap status updates
 * - Visibility-aware 15s live sync + sessionStorage 4G cache
 */
(function () {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);

  const CACHE_KEY = "holarise_ngv_workspace_v1";
  const TASK_STATUS_LABEL = {
    todo: "Cần làm",
    in_progress: "Đang làm",
    review: "Chờ duyệt",
    done: "Đã xong",
  };

  const state = {
    user: null,
    shifts: [],
    tasks: [],
    serviceRecord: { completedTasks: 0, openTasks: 0, eventsServed: 0 },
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

  function formatDueDate(iso) {
    if (!iso) return "";
    const s = String(iso).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [y, m, d] = s.split("-");
      return `${d}/${m}/${y}`;
    }
    return s;
  }

  function updateNgvBadge() {
    const badge = $("#badge-ngv-open");
    if (!badge) return;
    const openShifts = state.shifts.filter((s) => s.status !== "done").length;
    const openTasks = state.tasks.filter((t) => t.status !== "done").length;
    const total = openShifts + openTasks;
    badge.hidden = total <= 0;
    badge.textContent = String(total);
  }

  function hydrateFromCache() {
    try {
      const raw = sessionStorage.getItem(CACHE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.shifts)) state.shifts = parsed.shifts;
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
          tasks: state.tasks,
          serviceRecord: state.serviceRecord,
          savedAt: Date.now(),
        })
      );
    } catch {}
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

    // Collect distinct stations/bans this NGV contributes to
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
      if (seenBans.has(key)) continue;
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

    const openChecklistItems = state.shifts.reduce(
      (sum, sh) => sum + Math.max(0, Number(sh.checklistTotal || 0) - Number(sh.checklistDone || 0)),
      0
    );
    const openTasksCount = state.tasks.filter((t) => t.status !== "done").length;
    const upcomingWorkCount = openChecklistItems + openTasksCount;
    const eventsServed = Math.max(Number(state.serviceRecord?.eventsServed || 0), new Set(state.shifts.map((s) => s.eventId)).size);

    const subtitle = state.shifts.length
      ? "Cảm ơn bạn đã góp sức giữ nhịp cho buổi gặp sắp tới cùng HolaRise."
      : "Cảm ơn bạn luôn đồng hành cùng HolaRise — mọi đầu việc và dấu ấn góp sức của bạn đều nằm gọn tại đây.";

    const heroHtml = `
      <header class="ngv-hero">
        <div class="ngv-hero-top">
          <div>
            <p class="ngv-kicker">Không gian Người Giúp Việc (NGV)${memberCode ? ` · ${esc(memberCode)}` : ""}</p>
            <h1 class="ngv-greeting">${esc(greeting)}, ${esc(firstName)}</h1>
            <p class="ngv-subtitle">${esc(subtitle)}</p>
          </div>
          <div class="ngv-hero-actions">
            <button type="button" class="btn btn--outline btn--sm" id="btn-ngv-refresh">Làm mới</button>
          </div>
        </div>
        ${
          banPills.length
            ? `<div class="ngv-ban-strip" aria-label="Ban bạn đang đóng góp">
                <span class="ngv-ban-label">Ban đang đóng góp:</span>
                ${banPills
                  .map(
                    (b) =>
                      `<span class="ngv-ban-pill${b.isLead ? " is-lead" : ""}">${b.isLead ? "★ Trưởng ban · " : ""}${esc(b.label)}</span>`
                  )
                  .join("")}
              </div>`
            : ""
        }
        <div class="ngv-metrics">
          <div class="ngv-metric-card">
            <span class="ngv-metric-label">Sự kiện đang góp sức</span>
            <strong class="ngv-metric-val">${state.shifts.length}</strong>
          </div>
          <div class="ngv-metric-card">
            <span class="ngv-metric-label">Đầu việc sắp tới</span>
            <strong class="ngv-metric-val">${upcomingWorkCount}</strong>
          </div>
          <div class="ngv-metric-card">
            <span class="ngv-metric-label">Dấu ấn đồng hành</span>
            <strong class="ngv-metric-val">${eventsServed} buổi</strong>
          </div>
        </div>
      </header>
    `;

    // Section 1: Event Shifts
    const shiftsHtml = state.shifts.length
      ? state.shifts
          .map((sh) => {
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
                                const tmSt =
                                  tm.status === "done" ? "Xong" : tm.status === "checked_in" ? "Đã có mặt" : "Chưa tới";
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

            const briefOpen = Object.prototype.hasOwnProperty.call(prevDetails, sh.id) ? prevDetails[sh.id] : true;
            const briefHtml =
              brief.programOutline || brief.speakerNotes || brief.meetingPoint
                ? `<details class="ngv-brief" data-ngv-brief-id="${esc(sh.id)}"${briefOpen ? " open" : ""}>
                    <summary>Nội dung &amp; Kịch bản buổi gặp</summary>
                    ${brief.meetingPoint ? `<p class="ngv-brief-meta"><strong>Điểm tập trung:</strong> ${esc(brief.meetingPoint)}</p>` : ""}
                    ${brief.programOutline ? `<div class="ngv-brief-body">${esc(brief.programOutline).replace(/\n/g, "<br>")}</div>` : ""}
                    ${brief.speakerNotes ? `<p class="ngv-brief-note"><strong>Lưu ý nội dung &amp; an toàn:</strong> ${esc(brief.speakerNotes)}</p>` : ""}
                  </details>`
                : "";

            const checklistHtml = (sh.checklist || []).length
              ? `<div class="ngv-block">
                  <div class="ngv-block-head">
                    <span>Phần việc của bạn trong buổi gặp</span>
                    <strong>${Number(sh.checklistDone || 0)}/${Number(sh.checklistTotal || 0)}</strong>
                  </div>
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

            return `<article class="ngv-shift-card">
              <div class="ngv-shift-badges">
                ${sh.isLead ? '<span class="ngv-pill is-lead">★ Trưởng ban</span>' : ""}
                <span class="ngv-pill ${stClass}">${esc(stLabel)}</span>
                ${timeRange ? `<span class="ngv-pill">Giờ trực: ${esc(timeRange)}</span>` : ""}
                <span class="ngv-pill">Sĩ số cửa: <strong>${Number(hc.attended || 0)}/${Number(hc.total || 0)}</strong></span>
              </div>
              <h2 class="ngv-shift-title">${esc(sh.roleTitle)}</h2>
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
              ${briefHtml}
              ${checklistHtml}
              ${coordinatorHtml}
            </article>`;
          })
          .join("")
      : `<div class="ngv-empty-card">
          <h3>Chưa có ca trực sự kiện nào sắp tới</h3>
          <p>Khi Ban Điều Hành xếp lịch sự kiện tiếp theo, vị trí, đồng đội cùng ban và kịch bản sẽ tự động xuất hiện ngay tại đây.</p>
        </div>`;

    // Section 2: Upcoming Service Tasks (/api/member/tasks)
    const openTasks = state.tasks.filter((t) => t.status !== "done");
    const doneTasks = state.tasks.filter((t) => t.status === "done");

    const renderTaskRow = (tk) => {
      const isDone = tk.status === "done";
      const nextStatus = isDone ? "in_progress" : tk.status === "todo" ? "in_progress" : "done";
      const nextLabel = isDone ? "Mở lại" : tk.status === "todo" ? "Bắt đầu làm →" : "Hoàn thành ✓";
      return `<article class="ngv-task-row${isDone ? " is-done" : ""}">
        <div class="ngv-task-main">
          <div class="ngv-task-tags">
            <span class="ngv-pill ${isDone ? "is-ok" : "is-pending"}">${esc(TASK_STATUS_LABEL[tk.status] || tk.status)}</span>
            ${tk.department ? `<span class="ngv-pill">${esc(tk.department)}</span>` : ""}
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
    };

    const tasksSectionHtml = `
      <section class="ngv-section" aria-labelledby="ngv-tasks-heading">
        <div class="ngv-section-head">
          <h2 id="ngv-tasks-heading">Đầu việc sắp tới của bạn</h2>
          <span class="ngv-muted">${openTasks.length} việc đang mở${doneTasks.length ? ` · ${doneTasks.length} đã hoàn thành` : ""}</span>
        </div>
        ${
          openTasks.length
            ? `<div class="ngv-task-list">${openTasks.map(renderTaskRow).join("")}</div>`
            : `<div class="ngv-empty-card ngv-empty-card--compact">
                <p>Hiện không còn đầu việc tồn đọng nào ngoài danh sách phần việc trong ca trực phía trên.</p>
              </div>`
        }
        ${
          doneTasks.length
            ? `<details class="ngv-done-fold">
                <summary>Đã hoàn thành (${doneTasks.length} đầu việc)</summary>
                <div class="ngv-task-list" style="margin-top:10px;">${doneTasks.map(renderTaskRow).join("")}</div>
              </details>`
            : ""
        }
      </section>
    `;

    root.innerHTML = `
      ${heroHtml}
      <section class="ngv-section" aria-labelledby="ngv-shifts-heading">
        <div class="ngv-section-head">
          <h2 id="ngv-shifts-heading">Sự kiện &amp; Vị trí bạn đang đồng hành</h2>
          <span class="ngv-muted">${state.shifts.length} ca trực</span>
        </div>
        <div class="ngv-shifts-grid">${shiftsHtml}</div>
      </section>
      ${tasksSectionHtml}
    `;

    if (hadContent) {
      window.scrollTo({ top: prevY, behavior: "instant" });
    }
    updateNgvBadge();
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
        <button type="button" class="btn btn--outline btn--sm" id="btn-ngv-close-checkin">Đóng bảng Check-in</button>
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
      $("#ngv-checkin-drawer")?.scrollIntoView({ behavior: "smooth", block: "start" });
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
      }
      if (tasksRes.status === "fulfilled") {
        state.tasks = tasksRes.value.items || [];
        if (tasksRes.value.serviceRecord) state.serviceRecord = tasksRes.value.serviceRecord;
      }
      saveToCache();
      renderWorkspace();
    } catch (err) {
      if (!silent) toast(err.message, "error");
    } finally {
      state.loading = false;
    }
  }

  function bindEvents() {
    const panel = $("#panel-ngv-home");
    if (!panel || panel.dataset.ngvBound === "1") return;
    panel.dataset.ngvBound = "1";

    panel.addEventListener("click", async (e) => {
      const refreshBtn = e.target.closest("#btn-ngv-refresh");
      if (refreshBtn) {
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
    open(user) {
      if (user) state.user = user;
      state.active = true;
      bindEvents();
      hydrateFromCache();
      if (state.shifts.length || state.tasks.length) {
        renderWorkspace();
      }
      loadAll({ silent: state.shifts.length > 0 || state.tasks.length > 0 });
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
        updateNgvBadge();
        return state.shifts.length > 0;
      } catch {
        return false;
      }
    },
  };
})();
