/**
 * HolaRise Manager Module — Role-Scoped Shell, Unified Timeline,
 * Ops Tasks + 1-Click Event Playbook, Team & Roles Matrix, and Audit Trail.
 * Vanilla ES6+, zero external dependencies.
 */
(function () {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const TAB_PERMISSIONS = {
    "ngv-home": "ngv.workspace",
    overview: "overview.read",
    timeline: "timeline.read",
    tasks: "tasks.read",
    team: "users.manage",
    registrations: "registrations.read",
    proposals: "registrations.read",
    events: "events.read",
    posts: "posts.read",
    inbox: "inbox.read",
    reflections: "reflections.read",
    members: ["members.read", "members.album_grant"],
    feedbacks: "reflections.read",
    analytics: "analytics.super_admin_only",
    settings: "settings.manage",
  };

  const PHASE_LABEL = {
    before: "Trước buổi gặp",
    during: "Trong buổi gặp",
    after: "Sau buổi gặp",
    general: "Việc chung",
  };

  const STATUS_LABEL = {
    todo: "Cần làm",
    in_progress: "Đang làm",
    review: "Chờ duyệt",
    done: "Hoàn thành",
  };

  const NEXT_STATUS = {
    todo: "in_progress",
    in_progress: "review",
    review: "done",
    done: "todo",
  };

  const PRIORITY_LABEL = {
    low: "Thấp",
    normal: "Bình thường",
    high: "Quan trọng",
    urgent: "Gấp",
  };

  const ROLE_WORKSPACE_META = {
    super_admin: {
      code: "super_admin",
      title: "Ban Điều Hành · Không gian Chủ nhiệm",
      short: "Chủ nhiệm (Đầy đủ)",
      subtitle: "Toàn quyền điều phối, phân quyền 4 Ban, xuất danh sách gốc và xem Nhật ký thao tác.",
      permissions: ["*"],
    },
    event_ops: {
      code: "event_ops",
      title: "Ban Sự Kiện · Điều phối & Hiện trường",
      short: "Ban Sự Kiện",
      subtitle: "Quản lý lịch sự kiện, đơn đăng ký, hộp thoại đón khách, phân công CTV và bộ nhiệm vụ mẫu. Ẩn cài đặt hệ thống & xuất CSV SĐT gốc.",
      permissions: [
        "manager.access", "overview.read", "timeline.read", "tasks.read", "tasks.write", "tasks.assign",
        "events.read", "events.write", "registrations.read", "registrations.write", "inbox.read",
        "inbox.write", "members.read", "members.capabilities", "reflections.read", "media.read", "team.read",
      ],
    },
    content_editor: {
      code: "content_editor",
      title: "Ban Nội Dung · Trưởng ban Biên tập",
      short: "Trưởng ban ND",
      subtitle: "Biên tập, duyệt xuất bản bài Hành trình, kiểm duyệt lưu bút và giao việc Ban Nội Dung. Ẩn danh sách SĐT đăng ký & cài đặt.",
      permissions: [
        "manager.access", "overview.read", "timeline.read", "tasks.read", "tasks.write", "tasks.assign",
        "events.read", "posts.read", "posts.draft", "posts.publish", "reflections.read",
        "reflections.moderate", "media.read", "media.upload", "team.read",
      ],
    },
    content_ctv: {
      code: "content_ctv",
      title: "Ban Nội Dung · Góc CTV Viết bài",
      short: "CTV Nội dung",
      subtitle: "Soạn bản nháp bài Hành trình, gửi duyệt cho Trưởng ban Nội dung (khóa nút Công khai) và cập nhật nhiệm vụ được giao.",
      permissions: [
        "manager.access", "overview.read", "timeline.read", "tasks.read", "tasks.update_own",
        "events.read", "posts.read", "posts.draft", "media.read", "team.read",
      ],
    },
    media_manager: {
      code: "media_manager",
      title: "Ban Hình Ảnh · Trưởng ban Media & Safeguarding",
      short: "Quản lý Ảnh",
      subtitle: "Duyệt ảnh Safeguarding lên web tại /media/, theo dõi Timeline sự kiện và giao việc Ban Hình Ảnh. Ẩn đơn đăng ký & bài viết.",
      permissions: [
        "manager.access", "overview.read", "timeline.read", "tasks.read", "tasks.write", "tasks.assign",
        "events.read", "media.read", "media.upload", "media.albums_write", "media.approve", "members.album_grant", "team.read",
      ],
    },
    ngv: {
      code: "ngv",
      title: "Không gian Người Giúp Việc (NGV)",
      short: "Người Giúp Việc (NGV)",
      subtitle: "Theo dõi sự kiện bạn đang đồng hành, đồng đội cùng ban, kịch bản buổi gặp và đầu việc sắp tới.",
      permissions: ["ngv.workspace"],
    },
  };

  const state = {
    user: null,
    isSoleAdmin: false,
    previewRole: "", // super_admin UI preview mode only
    permissions: [],
    rolesCatalog: [],
    departments: ["Ban Điều Hành", "Ban Sự Kiện", "Ban Nội Dung", "Ban Hình Ảnh", "Ban Đối Ngoại"],
    timeline: null,
    tasks: [],
    taskCounts: { all: 0, todo: 0, in_progress: 0, review: 0, done: 0, overdue: 0, mine: 0, closedArchived: 0 },
    crewSummaryByEvent: {},
    taskFilter: { department: "", eventId: "", status: "", mine: false },
    assignees: { staff: [], members: [] },
    events: [],
    users: [],
    auditLogs: [],
    auditFilter: "",
    bound: false,
  };

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#x27;");
  }

  function getEffectiveRole() {
    if (state.isSoleAdmin && state.previewRole && ROLE_WORKSPACE_META[state.previewRole]) {
      return state.previewRole;
    }
    return state.user?.canonicalRole || state.user?.role || (state.isSoleAdmin ? "super_admin" : "content_ctv");
  }

  function getEffectivePermissions() {
    if (state.isSoleAdmin && state.previewRole && ROLE_WORKSPACE_META[state.previewRole]) {
      return ROLE_WORKSPACE_META[state.previewRole].permissions;
    }
    if (state.isSoleAdmin) return ["*"];
    return state.permissions;
  }

  function isEffectiveSuperAdmin() {
    return state.isSoleAdmin && (!state.previewRole || state.previewRole === "super_admin");
  }

  function hasPerm(perm) {
    const perms = getEffectivePermissions();
    if (perms.includes("*")) return true;
    if (!perm) return false;
    if (Array.isArray(perm)) return perm.some((p) => perms.includes(p));
    return perms.includes(perm);
  }

  function formatDate(iso) {
    if (!iso) return "Chưa đặt hạn";
    const s = String(iso).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [y, m, d] = s.split("-");
      return `${d}/${m}/${y}`;
    }
    return s;
  }

  function formatDateTime(iso) {
    if (!iso) return "";
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return String(iso);
    return dt.toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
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
      const err = new Error(data?.error?.message || `Lỗi máy chủ (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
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
    }, 3400);
  }

  function canAccessTab(tab) {
    if (tab === "ngv-home") {
      const effRole = getEffectiveRole();
      return effRole === "ngv" || Boolean(state.staffHasShifts);
    }
    const req = TAB_PERMISSIONS[tab];
    if (!req) return isEffectiveSuperAdmin();
    if (Array.isArray(req)) return req.some((p) => hasPerm(p));
    return hasPerm(req);
  }

  function getFirstAllowedTab(requestedTab) {
    if (requestedTab && canAccessTab(requestedTab)) return requestedTab;
    const order = [
      "overview",
      "ngv-home",
      "timeline",
      "tasks",
      "events",
      "registrations",
      "proposals",
      "inbox",
      "feedbacks",
      "posts",
      "reflections",
      "members",
      "team",
      "settings",
    ];
    for (const t of order) {
      if (canAccessTab(t)) return t;
    }
    return "overview";
  }

  function renderWorkspaceBanner() {
    const el = $("#mgr-workspace-banner");
    if (el) {
      el.hidden = true;
      el.innerHTML = "";
    }
    if (!state.user) return;
    const effRole = getEffectiveRole();
    document.body.setAttribute("data-role-theme", effRole);
  }

  function applyRoleVisuals() {
    const effSuper = isEffectiveSuperAdmin();
    const effRole = getEffectiveRole();
    const isNgvMode = effRole === "ngv";

    // 1. Toggle NGV-specific sidebar links & Editorial media link before computing empty nav groups
    const editorialMediaLink = $('[data-nav-group="editorial"] a.nav-item[href^="/media/"]');
    if (editorialMediaLink) editorialMediaLink.hidden = isNgvMode;
    $$('[data-nav-group="ngv"] [data-ngv-nav]').forEach((btn) => {
      const navKey = btn.getAttribute("data-ngv-nav");
      if (navKey === "today") return; // controlled by data-tab="ngv-home"
      if (navKey === "checkin") {
        btn.hidden = !(isNgvMode && Boolean(state.user?.canCheckin));
      } else {
        btn.hidden = !isNgvMode;
      }
    });
    $$(".mobile-bottom-nav [data-ngv-nav]").forEach((btn) => {
      const navKey = btn.getAttribute("data-ngv-nav");
      if (navKey === "checkin") {
        btn.hidden = !(isNgvMode && Boolean(state.user?.canCheckin));
      } else {
        btn.hidden = !isNgvMode;
      }
    });
    const mobileMoreLabel = $("#mobile-more-label");
    if (mobileMoreLabel) mobileMoreLabel.textContent = isNgvMode ? "Thêm" : "Quản lý";
    const ngvPassportLink = $("#ngv-nav-passport");
    if (ngvPassportLink) ngvPassportLink.hidden = !isNgvMode;
    const ngvMediaLink = $("#ngv-nav-media");
    if (ngvMediaLink) ngvMediaLink.hidden = !(isNgvMode && (state.user?.canAccessMedia || state.isSoleAdmin));

    // Hide unauthorized nav items (sidebar + mobile bottom nav + quick topbar icons)
    $$("[data-tab]").forEach((btn) => {
      const tab = btn.getAttribute("data-tab");
      btn.hidden = !canAccessTab(tab);
    });
    // Hide empty sidebar groups automatically
    $$("[data-nav-group]").forEach((grp) => {
      const visibleItems = $$(".nav-item:not([hidden])", grp);
      grp.hidden = visibleItems.length === 0;
    });

    // 2. Role-scoped action buttons & sub-tabs inside shared panels
    const setHidden = (sel, shouldHide) => {
      const el = $(sel);
      if (el) el.hidden = Boolean(shouldHide);
    };
    setHidden("#btn-open-cmdk", isNgvMode);
    setHidden("#btn-open-cmdk-mobile", isNgvMode);
    setHidden("#btn-open-cmdk-top", isNgvMode);
    const brandSub = $(".sidebar-brand span");
    if (brandSub) brandSub.textContent = isNgvMode ? "Không gian NGV" : "Không gian nội bộ";
    const secBadge = $("#btn-open-account-security .user-pill-badge");
    if (secBadge) secBadge.textContent = isNgvMode ? "Thẻ TV ↗" : "Bảo mật";
    setHidden("#btn-export-csv", !effSuper);
    setHidden("#btn-other-regs", !effSuper);
    setHidden("#btn-new-event", !hasPerm("events.write"));
    setHidden('[data-quick-action="new-event"]', !hasPerm("events.write"));
    setHidden("#btn-new-post", !hasPerm("posts.draft"));
    setHidden('[data-quick-action="new-post"]', !hasPerm("posts.draft"));
    setHidden("#btn-new-task", !hasPerm("tasks.write"));
    setHidden("#btn-new-member", !hasPerm("members.write") && !hasPerm("members.capabilities"));
    setHidden("#btn-new-reflection", !hasPerm("reflections.moderate"));
    setHidden("#btn-new-staff-team", !effSuper);
    setHidden("#btn-new-invite", !effSuper);
    setHidden("#subtab-team", !effSuper);
    setHidden("#subtab-audit", !effSuper);
    setHidden("#box-audit-log", !effSuper);
    setHidden("#box-team-accounts", !effSuper);

    // 3. Maker-Checker on Post Status select: CTV Content cannot choose 'published' or 'changes_requested'
    const postStatusSel = $("#post-status");
    if (postStatusSel) {
      const canPublish = hasPerm("posts.publish");
      ["published", "changes_requested"].forEach((val) => {
        const opt = postStatusSel.querySelector(`option[value="${val}"]`);
        if (opt) {
          opt.disabled = !canPublish;
          opt.hidden = !canPublish;
        }
      });
      if (!canPublish && (postStatusSel.value === "published" || postStatusSel.value === "changes_requested")) {
        postStatusSel.value = "pending_review";
      }
    }

    renderWorkspaceBanner();
  }

  function preserveScrollRender(box, renderFn) {
    if (!box) {
      renderFn();
      return;
    }
    const dialog = box.closest("dialog");
    const scroller = box.closest(".dialog-body, .admin-main") || box;
    const winY = window.scrollY || 0;
    const scrollerTop = scroller ? scroller.scrollTop : 0;
    const dialogTop = dialog ? dialog.scrollTop : 0;
    renderFn();
    const apply = () => {
      if (scroller && scroller.isConnected) scroller.scrollTop = scrollerTop;
      if (dialog && dialog.open) dialog.scrollTop = dialogTop;
      else window.scrollTo({ top: winY, behavior: "instant" });
    };
    apply();
    requestAnimationFrame(apply);
  }

  function switchWorkSubtab(val = "tasks", shouldLoad = true) {
    const next = val === "timeline" ? "timeline" : "tasks";
    state.workSubtab = next;
    $$("[data-work-subtab]").forEach((btn) => {
      btn.setAttribute("aria-selected", String(btn.getAttribute("data-work-subtab") === next));
    });
    $$("[data-work-panel]").forEach((panel) => {
      panel.hidden = panel.getAttribute("data-work-panel") !== next;
    });
    if (shouldLoad) {
      if (next === "timeline") loadTimeline({ silent: Boolean(state.timeline) });
      else loadTasks({ silent: state.tasks.length > 0 });
    }
  }

  function setPreviewRole(roleCode) {
    if (!state.isSoleAdmin) return;
    state.previewRole = roleCode === "super_admin" ? "" : roleCode;
    applyRoleVisuals();
    const curActive = document.querySelector(".tab-panel:not([hidden])")?.getAttribute("data-panel") || "overview";
    const targetTab = canAccessTab(curActive) ? curActive : getFirstAllowedTab("overview");
    if (window.__holariseSwitchTab) {
      window.__holariseSwitchTab(targetTab, false);
    }
  }

  function closeMobileDrawer() {
    $("#admin-sidebar")?.classList.remove("is-open");
    const bd = $("#sidebar-backdrop");
    if (bd) bd.hidden = true;
    $("#btn-mobile-drawer")?.setAttribute("aria-expanded", "false");
  }

  function openMobileDrawer() {
    $("#admin-sidebar")?.classList.add("is-open");
    const bd = $("#sidebar-backdrop");
    if (bd) bd.hidden = false;
    $("#btn-mobile-drawer")?.setAttribute("aria-expanded", "true");
  }

  function applyRoleShell(user, permissions, isSoleAdmin, statusPayload = {}) {
    state.user = user || null;
    state.isSoleAdmin = Boolean(isSoleAdmin);
    state.permissions = Array.isArray(permissions) ? permissions : [];
    if (Array.isArray(statusPayload.rolesCatalog)) state.rolesCatalog = statusPayload.rolesCatalog;
    if (Array.isArray(statusPayload.departments)) state.departments = statusPayload.departments;

    applyRoleVisuals();

    // Update sidebar role pill cleanly
    const nameEl = $("#sidebar-user-name");
    const metaEl = $("#sidebar-user-meta");
    if (nameEl && user) nameEl.textContent = user.name || "Thành viên Ban";
    if (metaEl && user) {
      const roleLabel = user.roleShortLabel || user.roleLabel || user.role || "";
      const dept = user.department || "";
      metaEl.textContent = [roleLabel, dept].filter(Boolean).join(" · ") || user.email || "";
    }

    bindOnce();
  }

  /* =========================================================================
     PANEL: UNIFIED TIMELINE
     ========================================================================= */
  async function loadTimeline({ silent = false } = {}) {
    const box = $("#timeline-container");
    if (!box) return;
    const isSilent = Boolean(silent && state.timeline && box.children.length);
    if (!isSilent) {
      box.innerHTML = '<div class="skeleton-card"><div class="sk sk-title"></div><div class="sk sk-line"></div></div>';
    }
    try {
      const data = await api("/api/admin/timeline");
      state.timeline = data;
      if (isSilent) preserveScrollRender(box, () => renderTimeline(data));
      else renderTimeline(data);
    } catch (err) {
      if (!isSilent) box.innerHTML = `<div class="form-alert">${esc(err.message)}</div>`;
      else toast(err.message, "error");
    }
  }

  function renderTimeline(data) {
    const box = $("#timeline-container");
    if (!box) return;
    const q = data.queues || {};
    const pendingPosts = q.pendingPosts || [];
    const events = data.eventTimelines || [];
    const milestones = data.milestones || [];
    const canPlaybook = hasPerm("tasks.write");

    const queuesHtml = `
      <div class="mgr-queue-strip">
        ${
          hasPerm("posts.read")
            ? `<button type="button" class="mgr-queue-card ${pendingPosts.length ? "is-alert" : ""}" data-go-tab="posts">
                <span>Bài chờ duyệt</span>
                <strong>${pendingPosts.length}</strong>
              </button>`
            : ""
        }
        ${
          hasPerm("media.read")
            ? `<a class="mgr-queue-card ${q.pendingPhotosCount ? "is-alert" : ""}" href="${$("#auth-handoff-link").pathname}">
                <span>Ảnh chờ duyệt Safeguarding</span>
                <strong>${Number(q.pendingPhotosCount || 0)}</strong>
              </a>`
            : ""
        }
        ${
          hasPerm("reflections.read")
            ? `<button type="button" class="mgr-queue-card ${q.pendingReflectionsCount ? "is-alert" : ""}" data-go-tab="reflections">
                <span>Cảm nhận chờ duyệt</span>
                <strong>${Number(q.pendingReflectionsCount || 0)}</strong>
              </button>`
            : ""
        }
        ${
          hasPerm("inbox.read")
            ? `<button type="button" class="mgr-queue-card ${q.unreadChatThreadsCount ? "is-alert" : ""}" data-go-tab="inbox">
                <span>Hộp thoại chưa đọc</span>
                <strong>${Number(q.unreadChatThreadsCount || 0)}</strong>
              </button>`
            : ""
        }
      </div>
    `;

    const pendingPostsHtml = pendingPosts.length
      ? `<section class="panel-box" style="margin-bottom:16px;">
          <div class="panel-box-head panel-box-head--row">
            <div>
              <h2>Hàng chờ duyệt bài Hành trình (${pendingPosts.length})</h2>
              <p>Bài do CTV Nội dung gửi lên — Trưởng ban Nội dung hoặc Chủ nhiệm kiểm tra bút pháp rồi duyệt xuất bản.</p>
            </div>
            <button type="button" class="btn btn--outline btn--sm" data-go-tab="posts">Mở tab Bài viết →</button>
          </div>
          <div class="mgr-pending-list">
            ${pendingPosts
              .map(
                (p) => `<div class="mgr-pending-row">
                  <div>
                    <strong>${esc(p.title)}</strong>
                    <span class="cell-sub">${esc(p.category)} · Gửi bởi ${esc(p.submittedBy || p.author || "Ban Nội Dung")} · ${esc(formatDateTime(p.updatedAt))}</span>
                  </div>
                  <button type="button" class="btn btn--primary btn--sm" data-edit-post="${esc(p.id)}">Xem &amp; Duyệt</button>
                </div>`
              )
              .join("")}
          </div>
        </section>`
      : "";

    const eventsHtml = events.length
      ? events
          .map((ev) => {
            const ts = ev.taskSummary || { total: 0, done: 0, overdue: 0, percent: 0, phases: {} };
            const p = ts.phases || {};
            return `<article class="mgr-event-card">
              <div class="mgr-event-head">
                <div>
                  <span class="badge badge--${ev.isUpcoming ? "new" : "published"}">${ev.isUpcoming ? "Sắp diễn ra" : "Đã diễn ra"}</span>
                  <span class="cell-sub" style="display:inline;margin-left:6px;">${esc(ev.dateDisplay || formatDate(ev.date))}${ev.time ? ` · ${esc(ev.time)}` : ""}</span>
                  <h3>${esc(ev.title)}</h3>
                  <p class="cell-sub">${esc(ev.location || "Hòa Lạc")}</p>
                </div>
                <div class="mgr-event-actions">
                  ${
                    ev.zaloGroupUrl
                      ? `<a class="btn btn--ghost btn--sm" href="${esc(ev.zaloGroupUrl)}" target="_blank" rel="noopener">Nhóm Zalo ↗</a>`
                      : ""
                  }
                  <button type="button" class="btn btn--outline btn--sm" data-mgr-filter-event="${esc(ev.id)}">Xem việc (${ts.total})</button>
                  <button type="button" class="btn btn--outline btn--sm" data-mgr-resources="${esc(ev.id)}" data-mgr-event-title="${esc(ev.title)}">📦 Nguồn lực</button>
                  ${
                    canPlaybook
                      ? `<button type="button" class="btn btn--primary btn--sm" data-mgr-playbook="${esc(ev.id)}">⚡ Tạo 6 việc mẫu</button>`
                      : ""
                  }
                </div>
              </div>
              <div class="mgr-progress-wrap">
                <div class="mgr-progress-bar"><span style="width:${ts.percent}%"></span></div>
                <span class="mgr-progress-label">${ts.done}/${ts.total} việc xong (${ts.percent}%)${ts.overdue ? ` · <strong style="color:#b42318;">${ts.overdue} quá hạn</strong>` : ""}</span>
              </div>
              <div class="mgr-phase-pills">
                <span>Trước buổi: <strong>${p.before?.done || 0}/${p.before?.total || 0}</strong></span>
                <span>Trong buổi: <strong>${p.during?.done || 0}/${p.during?.total || 0}</strong></span>
                <span>Sau buổi: <strong>${p.after?.done || 0}/${p.after?.total || 0}</strong></span>
              </div>
            </article>`;
          })
          .join("")
      : '<p class="field-hint">Chưa có sự kiện nào trong lịch.</p>';

    const milestonesHtml = milestones.length
      ? `<div class="mgr-milestone-list">
          ${milestones
            .map(
              (m) => `<div class="mgr-milestone-item ${m.overdue ? "is-overdue" : ""} ${m.kind === "event" ? "is-event" : ""}">
                <div class="mgr-milestone-date">${esc(formatDate(m.date))}</div>
                <div class="mgr-milestone-body">
                  <div class="mgr-milestone-top">
                    <span class="badge badge--${m.kind === "event" ? "new" : m.overdue ? "cancelled" : "contacted"}">${m.kind === "event" ? "Sự kiện" : m.overdue ? "Quá hạn" : esc(STATUS_LABEL[m.status] || "Nhiệm vụ")}</span>
                    <span class="cell-sub" style="display:inline;">${esc(m.department || "")}</span>
                  </div>
                  <strong>${esc(m.title)}</strong>
                  <span class="cell-sub">${esc(m.subtitle || "")}</span>
                </div>
              </div>`
            )
            .join("")}
        </div>`
      : '<p class="field-hint">Không có mốc thời gian hay hạn chót nào đang mở.</p>';

    box.innerHTML = `
      ${queuesHtml}
      ${pendingPostsHtml}
      <div class="mgr-timeline-grid">
        <section class="panel-box">
          <div class="panel-box-head">
            <div>
              <h2>Tiến độ Chuẩn bị theo Sự kiện</h2>
              <p>Bấm "Tạo 6 việc mẫu" trên sự kiện mới để sinh tự động checklist 3 chặng cho đủ 3 Ban.</p>
            </div>
          </div>
          <div class="mgr-event-list">${eventsHtml}</div>
        </section>

        <section class="panel-box">
          <div class="panel-box-head">
            <div>
              <h2>Dòng thời gian Mốc sắp tới</h2>
              <p>Tự động gom lịch sự kiện &amp; hạn chót nhiệm vụ theo thứ tự thời gian.</p>
            </div>
          </div>
          ${milestonesHtml}
        </section>
      </div>
    `;
  }

  /* =========================================================================
     PANEL: TASKS & ASSIGNMENTS
     ========================================================================= */
  function syncTaskBadge() {
    const openCount =
      Number(state.taskCounts.todo || 0) +
      Number(state.taskCounts.in_progress || 0) +
      Number(state.taskCounts.review || 0);
    const badge = $("#badge-open-tasks");
    if (badge) {
      badge.hidden = openCount <= 0;
      badge.textContent = String(openCount);
    }
  }

  async function loadTasks({ silent = false } = {}) {
    const box = $("#tasks-container");
    if (!box) return;
    const isSilent = Boolean(silent && box.children.length && !box.querySelector(".skeleton-card"));
    if (!isSilent) {
      box.innerHTML = '<div class="skeleton-card"><div class="sk sk-title"></div><div class="sk sk-line"></div></div>';
    }
    try {
      const qs = new URLSearchParams();
      if (state.taskFilter.department) qs.set("department", state.taskFilter.department);
      if (state.taskFilter.eventId) qs.set("eventId", state.taskFilter.eventId);
      if (state.taskFilter.status) qs.set("status", state.taskFilter.status);
      if (state.taskFilter.mine) qs.set("mine", "1");

      const data = await api(`/api/admin/tasks?${qs.toString()}`);
      state.tasks = data.items || [];
      state.taskCounts = data.counts || state.taskCounts;
      state.crewSummaryByEvent = data.crewSummaryByEvent || {};
      state.assignees = data.assignees || state.assignees;
      state.events = data.events || state.events;
      if (Array.isArray(data.departments)) state.departments = data.departments;

      syncTaskBadge();

      populateTaskFilters();
      if (isSilent) preserveScrollRender(box, renderTasks);
      else renderTasks();
    } catch (err) {
      if (!isSilent) box.innerHTML = `<div class="form-alert">${esc(err.message)}</div>`;
      else toast(err.message, "error");
    }
  }

  function populateTaskFilters() {
    const evSel = $("#task-filter-event");
    if (evSel) {
      const cur = state.taskFilter.eventId;
      evSel.innerHTML =
        '<option value="">Tất cả sự kiện</option>' +
        state.events.map((e) => `<option value="${esc(e.id)}">${esc(e.title)} (${esc(formatDate(e.date))})</option>`).join("");
      evSel.value = cur;
    }
    const deptSel = $("#task-filter-dept");
    if (deptSel) {
      const cur = state.taskFilter.department;
      deptSel.innerHTML =
        '<option value="">Tất cả các Ban</option>' +
        state.departments.map((d) => `<option value="${esc(d)}">${esc(d)}</option>`).join("");
      deptSel.value = cur;
    }
  }

  function renderTaskRow(t, { todayIso, canWrite }) {
    const isDone = t.status === "done";
    const overdue = !t.isClosedEventLiveTask && t.dueAt && !isDone && t.dueAt.slice(0, 10) < todayIso;
    const isMine = t.assigneeType === "staff" && t.assigneeId === state.user?.id;
    const canUpdate = canWrite || isMine;
    const metaBits = [
      t.department || "",
      t.phase && t.phase !== "general" ? PHASE_LABEL[t.phase] || t.phase : "",
      t.assigneeName ? `${t.assigneeName}${t.assigneeType === "member" ? " (CTV)" : ""}` : "Chưa gán",
      t.dueAt ? `Hạn ${formatDate(t.dueAt)}` : "",
    ].filter(Boolean);

    return `<div class="mgr-task-row is-${esc(t.status)}${overdue ? " is-overdue" : ""}">
      <label class="mgr-task-check" title="${isDone ? "Đánh dấu chưa xong" : "Đánh dấu hoàn thành"}">
        <input type="checkbox" ${isDone ? "checked" : ""} ${canUpdate ? "" : "disabled"} data-mgr-task-toggle="${esc(t.id)}">
      </label>
      <div class="mgr-task-row-body">
        <div class="mgr-task-row-title-line">
          <span class="mgr-task-row-title">${esc(t.title)}</span>
          ${t.priority === "urgent" || t.priority === "high" ? `<span class="mgr-chip mgr-chip--${esc(t.priority)}">${esc(PRIORITY_LABEL[t.priority])}</span>` : ""}
          ${overdue ? `<span class="mgr-chip mgr-chip--urgent">Quá hạn</span>` : ""}
        </div>
        <div class="mgr-task-row-meta">
          <span>${esc(metaBits.join(" · "))}</span>
          ${t.zaloUrl ? `<a href="${esc(t.zaloUrl)}" target="_blank" rel="noopener">Zalo ↗</a>` : ""}
        </div>
        ${t.description ? `<p class="mgr-task-row-desc">${esc(t.description)}</p>` : ""}
      </div>
      <div class="mgr-task-row-actions">
        ${
          canUpdate
            ? `<select class="mgr-task-status-select" aria-label="Trạng thái nhiệm vụ" data-mgr-task-select="${esc(t.id)}">
                <option value="todo"${t.status === "todo" ? " selected" : ""}>Cần làm</option>
                <option value="in_progress"${t.status === "in_progress" ? " selected" : ""}>Đang làm</option>
                <option value="review"${t.status === "review" ? " selected" : ""}>Chờ duyệt</option>
                <option value="done"${t.status === "done" ? " selected" : ""}>Hoàn thành</option>
              </select>`
            : `<span class="badge badge--${isDone ? "published" : "contacted"}">${esc(STATUS_LABEL[t.status] || t.status)}</span>`
        }
        ${
          canWrite
            ? `<button type="button" class="btn btn--ghost btn--sm" data-mgr-task-edit="${esc(t.id)}">Sửa</button>
               <button type="button" class="btn btn--danger-ghost btn--sm" data-mgr-task-delete="${esc(t.id)}">Xóa</button>`
            : ""
        }
      </div>
    </div>`;
  }

  function renderTasks() {
    const box = $("#tasks-container");
    const statsEl = $("#tasks-stats-strip");
    if (!box) return;
    const c = state.taskCounts;
    const openTotal = Number(c.todo || 0) + Number(c.in_progress || 0) + Number(c.review || 0);
    if (statsEl) {
      statsEl.innerHTML = `
        <button type="button" class="mgr-stat-pill ${state.taskFilter.mine ? "is-active" : ""}" data-mgr-mine-toggle>Việc của tôi: <strong>${c.mine || 0}</strong></button>
        <span class="mgr-stat-pill">Đang mở: <strong>${openTotal}</strong></span>
        ${c.overdue ? `<span class="mgr-stat-pill is-danger">Quá hạn: <strong>${c.overdue}</strong></span>` : ""}
        <span class="mgr-stat-pill is-ok">Đã xong: <strong>${c.done || 0}</strong></span>
      `;
    }

    const todayIso = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const canWrite = hasPerm("tasks.write");
    const canEvents = hasPerm("events.read");
    const evMap = new Map(state.events.map((e) => [e.id, e]));

    const activeTasks = state.tasks.filter((t) => !t.isClosedEventLiveTask);
    const closedArchivedTasks = state.tasks.filter((t) => t.isClosedEventLiveTask);

    if (!activeTasks.length && !closedArchivedTasks.length) {
      box.innerHTML = `<div class="panel-box"><p class="field-hint" style="margin:0;">Chưa có nhiệm vụ nào khớp bộ lọc. Bạn có thể bấm <strong>+ Giao việc</strong> hoặc sang <strong>Timeline &amp; Mốc sự kiện</strong> để tạo nhanh bộ việc mẫu.</p></div>`;
      return;
    }

    // Group active tasks:
    // 1) Upcoming/live events (with crew summary bridge)
    // 2) Post-event wrap-up (finished events, phase = after)
    // 3) General Ban tasks (no eventId)
    const upcomingGroups = new Map();
    const postEventTasks = [];
    const generalTasks = [];

    for (const t of activeTasks) {
      if (!t.eventId) {
        generalTasks.push(t);
      } else if (t.eventFinished) {
        postEventTasks.push(t);
      } else {
        if (!upcomingGroups.has(t.eventId)) upcomingGroups.set(t.eventId, []);
        upcomingGroups.get(t.eventId).push(t);
      }
    }

    // Also surface upcoming events that have crew assigned even if 0 ops_tasks yet (when not filtered by status/mine)
    if (!state.taskFilter.status && !state.taskFilter.mine && !state.taskFilter.department) {
      for (const ev of state.events) {
        if (ev.isFinished) continue;
        if (state.taskFilter.eventId && state.taskFilter.eventId !== ev.id) continue;
        if (!upcomingGroups.has(ev.id) && (ev.crewCount > 0 || ev.status === "published")) {
          upcomingGroups.set(ev.id, []);
        }
      }
    }

    const sortedUpcomingIds = Array.from(upcomingGroups.keys()).sort((a, b) => {
      const ea = evMap.get(a);
      const eb = evMap.get(b);
      return String(ea?.date || "9999").localeCompare(String(eb?.date || "9999"));
    });

    const sections = [];

    for (const evId of sortedUpcomingIds) {
      const list = upcomingGroups.get(evId) || [];
      const ev = evMap.get(evId);
      const crewInfo = state.crewSummaryByEvent[evId] || { total: ev?.crewCount || 0, arrived: 0 };
      const openCnt = list.filter((t) => t.status !== "done").length;
      const doneCnt = list.length - openCnt;
      const evTitle = ev?.title || list[0]?.eventTitle || evId;
      const evDate = ev?.dateDisplay || formatDate(ev?.date || list[0]?.eventDate || "");

      sections.push(`<section class="mgr-task-group">
        <header class="mgr-task-group-head">
          <div class="mgr-task-group-info">
            <span class="badge badge--new">Sắp diễn ra</span>
            <h3>${esc(evTitle)}</h3>
            <span class="mgr-task-group-meta">${esc(evDate)} · Đầu việc ${doneCnt}/${list.length} xong · Ca trực: <strong>${crewInfo.total} người</strong></span>
          </div>
          <div class="mgr-task-group-actions">
            ${canEvents ? `<button type="button" class="btn btn--outline btn--sm" data-mgr-open-crew="${esc(evId)}">Phân ca trực (${crewInfo.total}) →</button>` : ""}
            ${canWrite ? `<button type="button" class="btn btn--ghost btn--sm" data-mgr-new-task-event="${esc(evId)}">+ Thêm việc</button>` : ""}
          </div>
        </header>
        ${
          list.length
            ? `<div class="mgr-task-rows">${list.map((t) => renderTaskRow(t, { todayIso, canWrite })).join("")}</div>`
            : `<p class="mgr-task-group-empty">Chưa có đầu việc chuẩn bị nào cho sự kiện này.</p>`
        }
      </section>`);
    }

    if (postEventTasks.length) {
      const openPost = postEventTasks.filter((t) => t.status !== "done").length;
      sections.push(`<section class="mgr-task-group">
        <header class="mgr-task-group-head">
          <div class="mgr-task-group-info">
            <span class="badge badge--contacted">Hậu kỳ</span>
            <h3>Việc sau sự kiện (Trả ảnh, Bài Hành trình, Đối soát)</h3>
            <span class="mgr-task-group-meta">Còn ${openPost} việc đang mở</span>
          </div>
        </header>
        <div class="mgr-task-rows">${postEventTasks.map((t) => renderTaskRow(t, { todayIso, canWrite })).join("")}</div>
      </section>`);
    }

    if (generalTasks.length) {
      const openGen = generalTasks.filter((t) => t.status !== "done").length;
      sections.push(`<section class="mgr-task-group">
        <header class="mgr-task-group-head">
          <div class="mgr-task-group-info">
            <span class="mgr-chip">Việc chung</span>
            <h3>Đầu việc chung theo Ban</h3>
            <span class="mgr-task-group-meta">Còn ${openGen} việc đang mở</span>
          </div>
        </header>
        <div class="mgr-task-rows">${generalTasks.map((t) => renderTaskRow(t, { todayIso, canWrite })).join("")}</div>
      </section>`);
    }

    if (!sections.length) {
      sections.push(`<div class="panel-box"><p class="field-hint" style="margin:0;">Không có đầu việc nào đang mở. Mọi đầu việc của sự kiện đã đóng đều được gập gọn bên dưới.</p></div>`);
    }

    if (closedArchivedTasks.length) {
      sections.push(`<details class="mgr-closed-fold">
        <summary>Sự kiện đã đóng — Đầu việc trước/trong buổi (${closedArchivedTasks.length})</summary>
        <div class="mgr-task-rows">${closedArchivedTasks.map((t) => renderTaskRow(t, { todayIso, canWrite })).join("")}</div>
      </details>`);
    }

    box.innerHTML = `<div class="mgr-task-groups">${sections.join("")}</div>`;
  }

  function openTaskDialog(task = null, { presetEventId = "" } = {}) {
    const dlg = $("#task-dialog");
    const form = $("#task-form");
    if (!dlg || !form) return;
    form.reset();
    $("#task-alert").hidden = true;
    $("#task-dialog-title").textContent = task ? "Cập nhật nhiệm vụ" : "Giao nhiệm vụ mới";
    $("#task-id").value = task ? task.id : "";

    const evSel = $("#task-event-id");
    evSel.innerHTML =
      '<option value="">— Việc chung theo Ban —</option>' +
      state.events.map((e) => `<option value="${esc(e.id)}">${esc(e.title)} (${esc(formatDate(e.date))})</option>`).join("");

    const deptSel = $("#task-department");
    deptSel.innerHTML = state.departments.map((d) => `<option value="${esc(d)}">${esc(d)}</option>`).join("");

    const assigneeSel = $("#task-assignee");
    const staffOpts = state.assignees.staff
      .map((s) => `<option value="staff:${esc(s.id)}">[Ban] ${esc(s.name)} (${esc(s.department || s.role)})</option>`)
      .join("");
    const memberOpts = state.assignees.members
      .map((m) => `<option value="member:${esc(m.id)}">[CTV] ${esc(m.name)}${m.memberCode ? ` · ${esc(m.memberCode)}` : ""}</option>`)
      .join("");
    assigneeSel.innerHTML =
      `<option value="unassigned:">— Chưa giao người cụ thể —</option>` +
      (staffOpts ? `<optgroup label="Ban chuyên môn (HolaRise Manager)">${staffOpts}</optgroup>` : "") +
      (memberOpts ? `<optgroup label="CTV / Thành viên (/tham-gia/)">${memberOpts}</optgroup>` : "");

    if (task) {
      $("#task-title").value = task.title || "";
      $("#task-description").value = task.description || "";
      evSel.value = task.eventId || "";
      $("#task-phase").value = task.phase || "before";
      deptSel.value = task.department || "Ban Sự Kiện";
      $("#task-priority").value = task.priority || "normal";
      $("#task-status").value = task.status || "todo";
      $("#task-due-at").value = task.dueAt ? task.dueAt.slice(0, 10) : "";
      $("#task-zalo-url").value = task.zaloUrl || "";
      assigneeSel.value =
        task.assigneeType && task.assigneeId ? `${task.assigneeType}:${task.assigneeId}` : "unassigned:";
    } else {
      deptSel.value = state.user?.department || "Ban Sự Kiện";
      if (presetEventId) evSel.value = presetEventId;
    }

    dlg.showModal();
  }

  /* =========================================================================
     PANEL: TEAM, ROLES MATRIX & AUDIT LOG
     ========================================================================= */
  async function loadTeamAndAudit({ silent = false } = {}) {
    renderRolesMatrix();
    if (!isEffectiveSuperAdmin()) return;

    const usersBox = $("#team-users-container");
    const auditBox = $("#audit-logs-container");
    const usersSilent = Boolean(silent && state.users.length > 0 && usersBox && usersBox.children.length);
    const auditSilent = Boolean(silent && state.auditLogs.length > 0 && auditBox && auditBox.children.length);
    if (usersBox && !usersSilent) usersBox.innerHTML = '<div class="skeleton-card"><div class="sk sk-line"></div></div>';
    if (auditBox && !auditSilent) auditBox.innerHTML = '<div class="skeleton-card"><div class="sk sk-line"></div></div>';

    const [uRes, iRes, aRes] = await Promise.allSettled([
      api("/api/admin/users"),
      api("/api/admin/invites"),
      api(`/api/admin/audit?limit=80${state.auditFilter ? `&action=${encodeURIComponent(state.auditFilter)}` : ""}`),
    ]);

    if (uRes.status === "fulfilled") {
      state.users = uRes.value.items || [];
      if (Array.isArray(uRes.value.rolesCatalog)) {
        state.rolesCatalog = uRes.value.rolesCatalog;
        renderRolesMatrix();
      }
      if (usersSilent) preserveScrollRender(usersBox, renderTeamUsers);
      else renderTeamUsers();
    } else if (usersBox && !usersSilent) {
      usersBox.innerHTML = `<div class="form-alert">Không tải được danh sách nhân sự: ${esc(uRes.reason?.message || "Lỗi kết nối.")}</div>`;
    }
    if (iRes.status === "fulfilled") {
      renderTeamInvites(iRes.value.items || []);
    }
    if (aRes.status === "fulfilled") {
      state.auditLogs = aRes.value.items || [];
      if (auditSilent) preserveScrollRender(auditBox, renderAuditLogs);
      else renderAuditLogs();
    }
  }

  function renderTeamInvites(invites) {
    const box = $("#team-invites-container");
    if (!box) return;
    const pending = (invites || []).filter((i) => i.status === "pending");
    if (!pending.length) {
      box.innerHTML = "";
      return;
    }
    box.innerHTML = `<div style="display:grid;gap:8px;">
      <strong style="font-size:0.84rem;color:var(--muted);">Lời mời đang chờ kích hoạt (${pending.length})</strong>
      ${pending
        .map(
          (inv) => `<div class="user-row" style="background:#fffbeb;border-color:rgba(180,83,9,0.25);">
            <div>
              <strong>${esc(inv.name)}</strong>
              <span class="badge badge--new">Chờ kích hoạt</span>
              <span class="mgr-chip">${esc(inv.department)}</span>
              <span class="cell-sub">${esc(inv.email)} · ${esc(inv.roleLabel)} · Hết hạn: ${esc(formatDateTime(inv.expiresAt))}</span>
            </div>
            <div class="item-actions">
              <button type="button" class="btn btn--danger-ghost btn--sm" data-mgr-revoke-invite="${esc(inv.id)}">Thu hồi</button>
            </div>
          </div>`
        )
        .join("")}
    </div>`;
  }

  let activeResourceEventId = "";
  let activeTransparencyMd = "";

  async function openResourceDialog(eventId, eventTitle) {
    activeResourceEventId = eventId;
    const dlg = $("#resource-dialog");
    if (!dlg) return;
    $("#resource-dialog-title").textContent = `Nguồn lực & Hiện vật — ${eventTitle || eventId}`;
    $("#res-event-id").value = eventId;
    $("#resource-alert").hidden = true;
    dlg.showModal();
    await loadEventResources(eventId);
  }

  async function loadEventResources(eventId, { silent = false } = {}) {
    const box = $("#resource-list-container");
    if (!box) return;
    const isSilent = Boolean(silent && box.children.length && !box.querySelector(".skeleton-card"));
    if (!isSilent) {
      box.innerHTML = '<div class="skeleton-card"><div class="sk sk-line"></div></div>';
    }
    try {
      const data = await api(`/api/admin/events/${encodeURIComponent(eventId)}/resources`);
      const items = data.items || [];
      activeTransparencyMd = data.transparencySummary || "";
      const renderRes = () => {
        if (!items.length) {
          box.innerHTML = '<p class="field-hint" style="margin:0;">Chưa ghi nhận nguồn lực/hiện vật nào cho sự kiện này.</p>';
          return;
        }
        const nextSt = { pledged: "received", received: "delivered", delivered: "pledged" };
        const nextLbl = { pledged: "Đã tiếp nhận", received: "Đã bàn giao", delivered: "Đã cam kết" };
        const canWrite = hasPerm("events.write");
        box.innerHTML = `<div style="display:grid;gap:8px;">${items
          .map(
            (it) => `<div class="user-row">
              <div>
                <span class="mgr-chip">${esc(it.kindLabel)}</span>
                <span class="badge badge--${it.status === "delivered" ? "published" : it.status === "received" ? "contacted" : "new"}">${esc(it.statusLabel)}</span>
                <strong style="display:block;margin-top:4px;">${esc(it.title)}${it.quantity ? ` (${esc(it.quantity)})` : ""}</strong>
                <span class="cell-sub">${it.donorName ? `Đồng hành: ${esc(it.donorName)} · ` : ""}Ghi nhận bởi ${esc(it.recordedBy || "BTC")}</span>
              </div>
              ${
                canWrite
                  ? `<div class="item-actions">
                      <button type="button" class="btn btn--outline btn--sm" data-res-status="${esc(it.id)}" data-res-next="${esc(nextSt[it.status] || "delivered")}">→ ${esc(nextLbl[it.status] || "Đã bàn giao")}</button>
                      <button type="button" class="btn btn--danger-ghost btn--sm" data-res-delete="${esc(it.id)}">Xóa</button>
                    </div>`
                  : ""
              }
            </div>`
          )
          .join("")}</div>`;
      };
      if (isSilent) preserveScrollRender(box, renderRes);
      else renderRes();
    } catch (err) {
      if (!isSilent) box.innerHTML = `<div class="form-alert">${esc(err.message)}</div>`;
      else toast(err.message, "error");
    }
  }

  async function openInviteOnboarding(token, onSuccess) {
    $("#boot-loader").hidden = true;
    $("#admin-shell").hidden = true;
    $("#auth-screen").hidden = false;
    $("#auth-signin-box").hidden = true;
    if ($("#auth-handoff-box")) $("#auth-handoff-box").hidden = true;
    $("#auth-forbidden-box").hidden = true;
    $("#bootstrap-form").hidden = true;
    const box = $("#auth-invite-box");
    const form = $("#invite-accept-form");
    const errEl = $("#inv-acc-error");
    const metaEl = $("#invite-accept-meta");
    if (!box) return;
    box.hidden = false;
    form.hidden = true;
    errEl.hidden = true;

    try {
      const data = await api(`/api/auth/invite?token=${encodeURIComponent(token)}`);
      const inv = data.invite;
      $("#invite-accept-heading").textContent = `Chào ${inv.name} · Tham gia ${inv.department}`;
      metaEl.textContent = `${inv.invitedByName} mời bạn đảm nhận vai trò "${inv.roleLabel}" (${inv.email}). ${inv.roleSummary}`;
      $("#inv-acc-token").value = token;
      $("#inv-acc-name").value = inv.name || "";
      form.hidden = false;

      form.onsubmit = async (e) => {
        e.preventDefault();
        const alertEl = $("#inv-acc-alert");
        alertEl.hidden = true;
        const btn = form.querySelector('button[type="submit"]');
        btn.disabled = true;
        try {
          const res = await api("/api/auth/invite", {
            method: "POST",
            body: {
              token,
              name: $("#inv-acc-name").value.trim(),
              password: $("#inv-acc-password").value,
              consentAccepted: Boolean($("#inv-acc-consent").checked),
            },
          });
          history.replaceState(null, "", window.location.pathname);
          toast("Đã kích hoạt tài khoản thành công!", "success");
          onSuccess?.(res);
        } catch (err) {
          alertEl.textContent = err.message;
          alertEl.hidden = false;
        } finally {
          btn.disabled = false;
        }
      };
    } catch (err) {
      metaEl.textContent = "";
      errEl.textContent = err.message;
      errEl.hidden = false;
    }
  }

  function renderRolesMatrix() {
    const box = $("#roles-matrix-container");
    if (!box) return;
    const catalog = state.rolesCatalog.length
      ? state.rolesCatalog
      : [
          { code: "super_admin", label: "Chủ nhiệm · Quản trị chính", department: "Ban Điều Hành", summary: "Toàn quyền hệ thống, phân quyền, cài đặt, xuất CSV gốc và Audit Log." },
          { code: "event_ops", label: "Điều phối Sự kiện", department: "Ban Sự Kiện", summary: "Quản lý sự kiện, đăng ký, hộp thoại, phân công CTV & nhiệm vụ." },
          { code: "content_editor", label: "Trưởng ban Nội dung", department: "Ban Nội Dung", summary: "Biên tập, duyệt xuất bản bài Hành trình, kiểm duyệt cảm nhận." },
          { code: "content_ctv", label: "CTV Nội dung", department: "Ban Nội Dung", summary: "Soạn bản nháp bài Hành trình, gửi duyệt và cập nhật nhiệm vụ." },
          { code: "media_manager", label: "Trưởng ban Hình ảnh", department: "Ban Hình Ảnh", summary: "Quản lý album, duyệt ảnh Safeguarding, AI retouch & giao việc Ban Ảnh." },
          { code: "media_ctv", label: "CTV Hình ảnh", department: "Ban Hình Ảnh", summary: "Tải ảnh/video vào hàng chờ duyệt tại Cổng Media (/media/)." },
        ];

    const currentEffRole = getEffectiveRole();
    box.innerHTML = `<div class="mgr-roles-grid">${catalog
      .map((r) => {
        const isCurrent = currentEffRole === r.code;
        return `<article class="mgr-role-card ${isCurrent ? "is-current" : ""}">
          <div class="mgr-role-head">
            <span class="mgr-chip">${esc(r.department)}</span>
            ${isCurrent ? '<span class="badge badge--new">Vai của bạn</span>' : ""}
          </div>
          <h3>${esc(r.label)}</h3>
          <p>${esc(r.summary)}</p>
        </article>`;
      })
      .join("")}</div>`;
  }

  function renderTeamUsers() {
    const box = $("#team-users-container");
    if (!box) return;
    if (!state.users.length) {
      box.innerHTML = '<p class="field-hint">Chưa có tài khoản nhân sự nào.</p>';
      return;
    }
    box.innerHTML = state.users
      .map((u) => {
        const isSelf = u.id === state.user?.id;
        return `<div class="user-row">
          <div>
            <strong>${esc(u.name)}</strong>
            ${isSelf ? '<span class="badge badge--new">Bạn</span>' : ""}
            <span class="mgr-chip">${esc(u.department || "Ban Điều Hành")}</span>
            <span class="badge badge--${u.is_active ? "published" : "cancelled"}">${u.is_active ? "Hoạt động" : "Đã khóa"}</span>
            <span class="cell-sub">${esc(u.email)} · ${esc(u.roleLabel || u.role)}${u.last_login_at ? ` · Đăng nhập gần nhất: ${esc(formatDateTime(u.last_login_at))}` : ""}</span>
          </div>
          ${
            !isSelf
              ? `<div class="item-actions">
                  <button class="btn btn--outline btn--sm" type="button" data-mgr-edit-staff="${esc(u.id)}">Đổi Ban/Vai</button>
                  <button class="btn btn--outline btn--sm" type="button" data-toggle-user="${esc(u.id)}" data-active="${u.is_active ? "1" : "0"}">${u.is_active ? "Khóa" : "Mở khóa"}</button>
                  <button class="btn btn--outline btn--sm" type="button" data-reset-user-pw="${esc(u.id)}">Đổi MK</button>
                  <button class="btn btn--danger-ghost btn--sm" type="button" data-delete-user="${esc(u.id)}">Xóa</button>
                </div>`
              : ""
          }
        </div>`;
      })
      .join("");
  }

  function renderAuditLogs() {
    const box = $("#audit-logs-container");
    if (!box) return;
    if (!state.auditLogs.length) {
      box.innerHTML = '<p class="field-hint">Chưa ghi nhận thao tác nào trong bộ lọc này.</p>';
      return;
    }
    box.innerHTML = `<div class="mgr-audit-list">${state.auditLogs
      .map(
        (a) => `<div class="mgr-audit-row">
          <div class="mgr-audit-time">${esc(formatDateTime(a.createdAt))}</div>
          <div class="mgr-audit-body">
            <strong>${esc(a.summary || a.action)}</strong>
            <span class="cell-sub">${esc(a.actorName || a.actorEmail || "Hệ thống")} (${esc(a.actorRole || "—")}) · <code>${esc(a.action)}</code></span>
          </div>
        </div>`
      )
      .join("")}</div>`;
  }

  /* =========================================================================
     EVENT BINDINGS
     ========================================================================= */
  function bindOnce() {
    if (state.bound) return;
    state.bound = true;

    $$("[data-work-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => switchWorkSubtab(btn.getAttribute("data-work-subtab") || "tasks", true));
    });
    $("#btn-refresh-work")?.addEventListener("click", () => {
      if (state.workSubtab === "timeline") loadTimeline();
      else loadTasks();
    });
    $("#btn-new-task")?.addEventListener("click", () => openTaskDialog(null));
    $("#btn-new-staff-team")?.addEventListener("click", () => {
      $("#media-user-form")?.reset();
      const alertEl = $("#user-alert");
      if (alertEl) {
        alertEl.textContent = "";
        alertEl.hidden = true;
      }
      $("#media-user-dialog")?.showModal();
    });
    $("#btn-new-invite")?.addEventListener("click", () => {
      $("#invite-form")?.reset();
      const rb = $("#invite-result-box");
      if (rb) rb.hidden = true;
      const al = $("#invite-alert");
      if (al) al.hidden = true;
      $("#invite-dialog")?.showModal();
    });
    $("#invite-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const alertEl = $("#invite-alert");
      alertEl.hidden = true;
      const btn = e.currentTarget.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        const res = await api("/api/admin/invites", {
          method: "POST",
          body: {
            name: $("#inv-name").value.trim(),
            email: $("#inv-email").value.trim(),
            role: $("#inv-role").value,
            department: $("#inv-department").value,
            pillarScope: $("#inv-pillar").value,
            note: $("#inv-note").value.trim(),
          },
        });
        $("#invite-result-url").value = res.inviteUrl || "";
        $("#invite-email-status").textContent =
          res.emailStatus === "sent" ? "Đã gửi email mời tự động ✓" : "Copy link gửi Zalo trực tiếp";
        $("#invite-result-box").hidden = false;
        toast("Đã tạo link mời 48h!", "success");
        loadTeamAndAudit({ silent: true });
      } catch (err) {
        alertEl.textContent = err.message;
        alertEl.hidden = false;
      } finally {
        btn.disabled = false;
      }
    });
    const ROLE_DEFAULT_DEPT = {
      event_ops: "Ban Sự Kiện",
      content_editor: "Ban Nội Dung",
      content_ctv: "Ban Nội Dung",
      media_manager: "Ban Hình Ảnh",
      media_ctv: "Ban Hình Ảnh",
    };
    const bindRoleDeptSync = (roleSelId, deptSelId) => {
      $(roleSelId)?.addEventListener("change", (e) => {
        const def = ROLE_DEFAULT_DEPT[e.target.value];
        const deptEl = $(deptSelId);
        if (def && deptEl) deptEl.value = def;
      });
    };
    bindRoleDeptSync("#inv-role", "#inv-department");
    bindRoleDeptSync("#u-role", "#u-department");
    bindRoleDeptSync("#es-role", "#es-department");

    $("#edit-staff-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = $("#es-id")?.value?.trim();
      const alertEl = $("#es-alert");
      if (alertEl) alertEl.hidden = true;
      if (!id) return;
      const btn = e.currentTarget.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        await api(`/api/admin/users/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: {
            role: $("#es-role").value,
            department: $("#es-department").value,
          },
        });
        $("#edit-staff-dialog")?.close();
        toast("Đã cập nhật Ban & Vai trò.", "success");
        loadTeamAndAudit({ silent: true });
      } catch (err) {
        if (alertEl) {
          alertEl.textContent = err.message;
          alertEl.hidden = false;
        }
      } finally {
        btn.disabled = false;
      }
    });

    $("#btn-copy-invite-url")?.addEventListener("click", async () => {
      const val = $("#invite-result-url")?.value || "";
      if (!val) return;
      const invName = $("#inv-name")?.value?.trim() || "bạn";
      const invDept = $("#inv-department")?.value || "HolaRise";
      const msg = [
        `Chào ${invName}, mời bạn kích hoạt tài khoản ${invDept} trên HolaRise Manager (link dùng 1 lần, hiệu lực 48h):`,
        val,
        "Mở link → Tự đặt mật khẩu → Tick xác nhận bảo mật là vào làm việc ngay.",
      ].join("\n");
      try {
        await navigator.clipboard.writeText(msg);
        toast("Đã copy tin nhắn mời kèm link — dán thẳng vào Zalo!", "success");
      } catch {
        toast("Hãy bôi đen ô link để sao chép.", "info");
      }
    });
    $("#resource-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const alertEl = $("#resource-alert");
      alertEl.hidden = true;
      const evId = $("#res-event-id").value;
      if (!evId) return;
      try {
        await api(`/api/admin/events/${encodeURIComponent(evId)}/resources`, {
          method: "POST",
          body: {
            kind: $("#res-kind").value,
            title: $("#res-title").value.trim(),
            quantity: $("#res-qty").value.trim(),
            donorName: $("#res-donor").value.trim(),
            status: $("#res-status").value,
          },
        });
        $("#res-title").value = "";
        $("#res-qty").value = "";
        $("#res-donor").value = "";
        toast("Đã ghi nhận nguồn lực minh bạch.", "success");
        loadEventResources(evId, { silent: true });
      } catch (err) {
        alertEl.textContent = err.message;
        alertEl.hidden = false;
      }
    });
    $("#btn-copy-transparency-md")?.addEventListener("click", async () => {
      if (!activeTransparencyMd) {
        toast("Chưa có mục nguồn lực nào để trích xuất.", "info");
        return;
      }
      try {
        await navigator.clipboard.writeText(activeTransparencyMd);
        toast("Đã copy đoạn Minh bạch nguồn lực — dán thẳng vào bài Hành trình!", "success");
      } catch {
        toast("Không sao chép được tự động.", "error");
      }
    });
    $("#btn-mobile-drawer")?.addEventListener("click", () => {
      const isOpen = $("#admin-sidebar")?.classList.contains("is-open");
      if (isOpen) closeMobileDrawer();
      else openMobileDrawer();
    });
    $("#btn-mobile-more")?.addEventListener("click", () => openMobileDrawer());
    $("#sidebar-backdrop")?.addEventListener("click", () => closeMobileDrawer());
    $("#admin-sidebar")?.addEventListener("click", (e) => {
      if (e.target.closest("[data-tab], [data-ngv-nav], a.nav-item")) closeMobileDrawer();
    });

    $("#task-filter-dept")?.addEventListener("change", (e) => {
      state.taskFilter.department = e.target.value;
      loadTasks({ silent: true });
    });
    $("#task-filter-event")?.addEventListener("change", (e) => {
      state.taskFilter.eventId = e.target.value;
      loadTasks({ silent: true });
    });
    $("#task-filter-status")?.addEventListener("change", (e) => {
      state.taskFilter.status = e.target.value;
      loadTasks({ silent: true });
    });
    async function updateTaskStatus(id, status) {
      const task = state.tasks.find((t) => t.id === id);
      const prevStatus = task ? task.status : null;
      const prevTasks = [...state.tasks];
      const prevCounts = { ...state.taskCounts };
      if (task && prevStatus !== status) {
        task.status = status;
        if (!task.isClosedEventLiveTask) {
          if (prevStatus && typeof state.taskCounts[prevStatus] === "number") {
            state.taskCounts[prevStatus] = Math.max(0, state.taskCounts[prevStatus] - 1);
          }
          if (typeof state.taskCounts[status] === "number") {
            state.taskCounts[status] += 1;
          }
        }
        if (state.taskFilter.status && state.taskFilter.status !== status) {
          state.tasks = state.tasks.filter((t) => t.id !== id);
        }
        syncTaskBadge();
        preserveScrollRender($("#tasks-container"), renderTasks);
      }
      try {
        await api(`/api/admin/tasks/${encodeURIComponent(id)}`, { method: "PATCH", body: { status } });
        toast(`Đã chuyển sang "${STATUS_LABEL[status] || status}".`, "success");
        loadTasks({ silent: true });
      } catch (err) {
        if (task && prevStatus !== null) task.status = prevStatus;
        state.tasks = prevTasks;
        state.taskCounts = prevCounts;
        syncTaskBadge();
        preserveScrollRender($("#tasks-container"), renderTasks);
        toast(err.message, "error");
      }
    }

    $("#tasks-container")?.addEventListener("change", (e) => {
      const toggleCb = e.target.closest("[data-mgr-task-toggle]");
      if (toggleCb) {
        const id = toggleCb.getAttribute("data-mgr-task-toggle");
        if (id) updateTaskStatus(id, toggleCb.checked ? "done" : "todo");
        return;
      }
      const statusSel = e.target.closest("[data-mgr-task-select]");
      if (statusSel) {
        const id = statusSel.getAttribute("data-mgr-task-select");
        if (id && statusSel.value) updateTaskStatus(id, statusSel.value);
      }
    });

    $("#audit-filter-action")?.addEventListener("change", (e) => {
      state.auditFilter = e.target.value;
      loadTeamAndAudit({ silent: true });
    });

    $("#task-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const alertEl = $("#task-alert");
      alertEl.hidden = true;
      const btn = e.currentTarget.querySelector('button[type="submit"]');
      btn.disabled = true;
      const rawAssignee = $("#task-assignee").value || "unassigned:";
      const [assigneeType, assigneeId] = rawAssignee.split(":");
      const id = $("#task-id").value.trim();
      const payload = {
        title: $("#task-title").value.trim(),
        description: $("#task-description").value.trim(),
        eventId: $("#task-event-id").value,
        phase: $("#task-phase").value,
        department: $("#task-department").value,
        priority: $("#task-priority").value,
        status: $("#task-status").value,
        dueAt: $("#task-due-at").value,
        zaloUrl: $("#task-zalo-url").value.trim(),
        assigneeType: assigneeType || "unassigned",
        assigneeId: assigneeId || "",
      };
      try {
        if (id) {
          await api(`/api/admin/tasks/${encodeURIComponent(id)}`, { method: "PATCH", body: payload });
          toast("Đã cập nhật nhiệm vụ.", "success");
        } else {
          await api("/api/admin/tasks", { method: "POST", body: payload });
          toast("Đã giao nhiệm vụ mới.", "success");
        }
        $("#task-dialog").close();
        loadTasks({ silent: true });
      } catch (err) {
        alertEl.textContent = err.message;
        alertEl.hidden = false;
      } finally {
        btn.disabled = false;
      }
    });

    document.addEventListener("click", async (e) => {
      const pvBtn = e.target.closest("[data-mgr-preview-role]");
      if (pvBtn) {
        setPreviewRole(pvBtn.getAttribute("data-mgr-preview-role") || "super_admin");
        return;
      }

      const resBtn = e.target.closest("[data-mgr-resources]");
      if (resBtn) {
        openResourceDialog(resBtn.getAttribute("data-mgr-resources"), resBtn.getAttribute("data-mgr-event-title"));
        return;
      }

      const revInv = e.target.closest("[data-mgr-revoke-invite]");
      if (revInv) {
        const invId = revInv.getAttribute("data-mgr-revoke-invite");
        if (!window.confirm("Thu hồi link mời này?")) return;
        try {
          await api(`/api/admin/invites/${encodeURIComponent(invId)}`, { method: "DELETE" });
          toast("Đã thu hồi link mời.", "success");
          loadTeamAndAudit({ silent: true });
        } catch (err) {
          toast(err.message, "error");
        }
        return;
      }

      const resSt = e.target.closest("[data-res-status]");
      if (resSt && activeResourceEventId) {
        resSt.disabled = true;
        try {
          await api(`/api/admin/events/${encodeURIComponent(activeResourceEventId)}/resources`, {
            method: "PATCH",
            body: { resourceId: resSt.getAttribute("data-res-status"), status: resSt.getAttribute("data-res-next") },
          });
          loadEventResources(activeResourceEventId, { silent: true });
        } catch (err) {
          toast(err.message, "error");
          resSt.disabled = false;
        }
        return;
      }

      const resDel = e.target.closest("[data-res-delete]");
      if (resDel && activeResourceEventId) {
        resDel.disabled = true;
        try {
          await api(
            `/api/admin/events/${encodeURIComponent(activeResourceEventId)}/resources?resourceId=${encodeURIComponent(resDel.getAttribute("data-res-delete"))}`,
            { method: "DELETE" }
          );
          loadEventResources(activeResourceEventId, { silent: true });
        } catch (err) {
          toast(err.message, "error");
          resDel.disabled = false;
        }
        return;
      }

      const pb = e.target.closest("[data-mgr-playbook]");
      if (pb) {
        const eventId = pb.getAttribute("data-mgr-playbook");
        pb.disabled = true;
        pb.textContent = "Đang tạo...";
        try {
          const res = await api("/api/admin/tasks/playbook", { method: "POST", body: { eventId } });
          toast(`Đã tạo ${res.createdCount} nhiệm vụ mẫu (bỏ qua ${res.skippedCount} việc đã có).`, "success");
          loadTimeline({ silent: true });
        } catch (err) {
          toast(err.message, "error");
        } finally {
          pb.disabled = false;
          pb.textContent = "⚡ Tạo 6 việc mẫu";
        }
        return;
      }

      const fev = e.target.closest("[data-mgr-filter-event]");
      if (fev) {
        state.taskFilter.eventId = fev.getAttribute("data-mgr-filter-event") || "";
        state.taskFilter.mine = false;
        document.querySelector('[data-tab="tasks"]')?.click();
        return;
      }

      const mineBtn = e.target.closest("[data-mgr-mine-toggle]");
      if (mineBtn) {
        state.taskFilter.mine = !state.taskFilter.mine;
        loadTasks({ silent: true });
        return;
      }

      const openCrewBtn = e.target.closest("[data-mgr-open-crew]");
      if (openCrewBtn) {
        const evId = openCrewBtn.getAttribute("data-mgr-open-crew");
        if (evId && typeof window.__holariseOpenEventCrew === "function") {
          window.__holariseOpenEventCrew(evId);
        }
        return;
      }

      const newTaskEvBtn = e.target.closest("[data-mgr-new-task-event]");
      if (newTaskEvBtn) {
        const evId = newTaskEvBtn.getAttribute("data-mgr-new-task-event") || "";
        openTaskDialog(null, { presetEventId: evId });
        return;
      }

      const stBtn = e.target.closest("[data-mgr-task-status]");
      if (stBtn) {
        const id = stBtn.getAttribute("data-mgr-task-status");
        const status = stBtn.getAttribute("data-next-status");
        if (id && status) await updateTaskStatus(id, status);
        return;
      }

      const editBtn = e.target.closest("[data-mgr-task-edit]");
      if (editBtn) {
        const id = editBtn.getAttribute("data-mgr-task-edit");
        const task = state.tasks.find((t) => t.id === id);
        if (task) openTaskDialog(task);
        return;
      }

      const delBtn = e.target.closest("[data-mgr-task-delete]");
      if (delBtn) {
        const id = delBtn.getAttribute("data-mgr-task-delete");
        if (!window.confirm("Xóa nhiệm vụ này?")) return;
        const prevTasks = [...state.tasks];
        const prevCounts = { ...state.taskCounts };
        const target = state.tasks.find((t) => t.id === id);
        state.tasks = state.tasks.filter((t) => t.id !== id);
        if (target && typeof state.taskCounts[target.status] === "number") {
          state.taskCounts[target.status] = Math.max(0, state.taskCounts[target.status] - 1);
        }
        if (typeof state.taskCounts.all === "number") {
          state.taskCounts.all = Math.max(0, state.taskCounts.all - 1);
        }
        syncTaskBadge();
        preserveScrollRender($("#tasks-container"), renderTasks);
        try {
          await api(`/api/admin/tasks/${encodeURIComponent(id)}`, { method: "DELETE" });
          toast("Đã xóa nhiệm vụ.", "success");
          loadTasks({ silent: true });
        } catch (err) {
          state.tasks = prevTasks;
          state.taskCounts = prevCounts;
          syncTaskBadge();
          preserveScrollRender($("#tasks-container"), renderTasks);
          toast(err.message, "error");
        }
        return;
      }

      const editStaffBtn = e.target.closest("[data-mgr-edit-staff]");
      if (editStaffBtn) {
        const id = editStaffBtn.getAttribute("data-mgr-edit-staff");
        const u = state.users.find((x) => x.id === id);
        if (!u) return;
        const dlg = $("#edit-staff-dialog");
        if (!dlg) return;
        $("#es-id").value = u.id;
        $("#es-meta").textContent = `${u.name} (${u.email}) — Chọn vai trò và ban công tác mới:`;
        $("#es-role").value = u.canonicalRole || u.role || "event_ops";
        $("#es-department").value = u.department || "Ban Sự Kiện";
        const alertEl = $("#es-alert");
        if (alertEl) alertEl.hidden = true;
        dlg.showModal();
      }
    });
  }

  window.__holariseManager = {
    applyRoleShell,
    canAccessTab,
    getFirstAllowedTab,
    getEffectiveRole,
    isEffectiveSuperAdmin,
    hasPerm,
    enableStaffNgvTab(hasShifts) {
      state.staffHasShifts = Boolean(hasShifts);
      applyRoleVisuals();
    },
    setPreviewRole,
    loadTimeline,
    loadTasks,
    loadTeamAndAudit,
    switchWorkSubtab,
    openInviteOnboarding,
    closeMobileDrawer,
  };
})();
