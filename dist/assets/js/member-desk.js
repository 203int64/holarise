/**
 * HolaRise Member Desk Workspace (/tham-gia/ & /en/join/)
 * - Shows scoped capabilities (pending accept with safeguarding consent + active roles with expiry)
 * - Privacy-masked on-site Event Check-in panel for active `event.checkin` members
 * - Two-way Chat Desk (BTC direct thread + Guest Event Support threads for `event.companion`)
 */
(function () {
  "use strict";

  var isEn = document.documentElement.lang === "en" || document.documentElement.getAttribute("data-lang") === "en";
  function t(vi, en) {
    return isEn ? en : vi;
  }

  var deskPane = document.querySelector('[data-dash-pane="desk"]');
  if (!deskPane) return;

  var badgeEl = document.getElementById("dash-desk-badge");
  var capListEl = document.getElementById("member-capabilities-list");
  var refreshBtn = document.getElementById("btn-refresh-member-desk");
  var threadsEl = document.getElementById("member-desk-threads");
  var convTitleEl = document.getElementById("member-desk-conv-title");
  var convMetaEl = document.getElementById("member-desk-conv-meta");
  var msgsEl = document.getElementById("member-desk-messages");
  var formEl = document.getElementById("member-desk-form");
  var inputEl = document.getElementById("member-desk-input");
  var sendBtn = document.getElementById("member-desk-send-btn");
  var statusEl = document.getElementById("member-desk-status");
  var photoBtn = document.getElementById("member-desk-photo-btn");
  var photoInput = document.getElementById("member-desk-photo-input");
  var locBtn = document.getElementById("member-desk-loc-btn");
  var pendingBar = document.getElementById("member-desk-pending");

  var checkinSection = document.getElementById("member-checkin-section");
  var checkinTitleEl = document.getElementById("member-checkin-title");
  var checkinStatsEl = document.getElementById("member-checkin-stats");
  var checkinSearchEl = document.getElementById("member-checkin-search");
  var checkinListEl = document.getElementById("member-checkin-list");
  var closeCheckinBtn = document.getElementById("btn-close-member-checkin");
  var crewSection = document.getElementById("member-crew-section");
  var crewListEl = document.getElementById("member-crew-list");
  var refreshCrewBtn = document.getElementById("btn-refresh-member-crew");
  var walkinForm = document.getElementById("member-checkin-walkin-form");
  var tasksSection = document.getElementById("member-tasks-section");
  var tasksListEl = document.getElementById("member-tasks-list");
  var serviceSummaryEl = document.getElementById("member-service-summary");
  var qrScanBtn = document.getElementById("btn-checkin-qr-scan");
  var qrStopBtn = document.getElementById("btn-checkin-qr-stop");
  var qrInputEl = document.getElementById("member-checkin-qr-input");
  var qrSubmitBtn = document.getElementById("btn-checkin-qr-submit");
  var qrVideoWrap = document.getElementById("member-checkin-qr-video-wrap");
  var qrVideoEl = document.getElementById("member-checkin-qr-video");
  var qrStatusEl = document.getElementById("member-checkin-qr-status");
  var qrStream = null;
  var qrScanRaf = 0;

  var state = {
    threads: [],
    companionThreads: [],
    capabilities: [],
    crewShifts: [],
    assignedTasks: [],
    activeThreadId: "",
    activeViewerRole: "member",
    activeMessages: [],
    lastCreatedAt: "",
    pollTimer: null,
    checkinEventId: "",
    checkinAttendees: [],
    uploadingPhoto: false,
    locating: false,
    pendingAttachment: null,
    pendingLocation: null,
  };

  function compressChatImage(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error("NO_FILE"));
      var objUrl = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var maxDim = 1200;
          var w = img.naturalWidth || img.width || 0;
          var h = img.naturalHeight || img.height || 0;
          if (!w || !h) {
            URL.revokeObjectURL(objUrl);
            return resolve({ blob: file, width: 0, height: 0 });
          }
          var scale = Math.min(1, maxDim / Math.max(w, h));
          var tw = Math.max(1, Math.round(w * scale));
          var th = Math.max(1, Math.round(h * scale));
          var canvas = document.createElement("canvas");
          canvas.width = tw;
          canvas.height = th;
          var ctx = canvas.getContext("2d");
          if (!ctx) {
            URL.revokeObjectURL(objUrl);
            return resolve({ blob: file, width: w, height: h });
          }
          ctx.drawImage(img, 0, 0, tw, th);
          URL.revokeObjectURL(objUrl);
          canvas.toBlob(
            function (blob) {
              resolve({ blob: blob && blob.size > 0 ? blob : file, width: tw, height: th });
            },
            "image/jpeg",
            0.82
          );
        } catch {
          URL.revokeObjectURL(objUrl);
          resolve({ blob: file, width: 0, height: 0 });
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(objUrl);
        reject(new Error("DECODE_FAILED"));
      };
      img.src = objUrl;
    });
  }

  function renderRichPayload(m) {
    var p = (m && m.payload) || {};
    var html = "";
    if (p.attachment && p.attachment.url && String(p.attachment.url).indexOf("/api/chat/attachment/") === 0) {
      var safeUrl = esc(p.attachment.url);
      html +=
        '<a class="chat-att-link" href="' +
        safeUrl +
        '" target="_blank" rel="noopener noreferrer">' +
        '<img class="chat-att-img" src="' +
        safeUrl +
        '" alt="' +
        esc(t("Ảnh đính kèm", "Photo attachment")) +
        '" loading="lazy"></a>';
    }
    if (p.location && Number.isFinite(Number(p.location.lat)) && Number.isFinite(Number(p.location.lng))) {
      var latStr = Number(p.location.lat).toFixed(6);
      var lngStr = Number(p.location.lng).toFixed(6);
      var acc = Number(p.location.accuracy || 0);
      var mapUrl = "https://www.google.com/maps?q=" + encodeURIComponent(latStr + "," + lngStr);
      html +=
        '<a class="chat-loc-card" href="' +
        esc(mapUrl) +
        '" target="_blank" rel="noopener noreferrer">' +
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>' +
        "<div><strong>" +
        esc(t("Vị trí đang đứng · Mở Google Maps ↗", "Shared location · Open Google Maps ↗")) +
        "</strong><span>" +
        esc(latStr + ", " + lngStr + (acc > 0 ? " (~" + acc + "m)" : "")) +
        "</span></div></a>";
    }
    return html;
  }

  function renderPendingBar() {
    if (!pendingBar) return;
    var chips = [];
    if (state.pendingAttachment) {
      var thumb = state.pendingAttachment.previewUrl || state.pendingAttachment.url;
      chips.push(
        '<span class="chat-pending-chip">' +
          '<img class="chat-pending-thumb" src="' +
          esc(thumb) +
          '" alt="">' +
          "<span>" +
          esc(t("Ảnh đã sẵn sàng", "Photo ready")) +
          "</span>" +
          '<button type="button" class="chat-pending-remove" data-desk-clear="photo" aria-label="' +
          esc(t("Gỡ ảnh", "Remove photo")) +
          '">×</button></span>'
      );
    }
    if (state.pendingLocation) {
      var acc = Number(state.pendingLocation.accuracy || 0);
      chips.push(
        '<span class="chat-pending-chip">' +
          "<span>" +
          esc(t("Vị trí đã gắn" + (acc > 0 ? " (~" + acc + "m)" : ""), "Location attached" + (acc > 0 ? " (~" + acc + "m)" : ""))) +
          "</span>" +
          '<button type="button" class="chat-pending-remove" data-desk-clear="location" aria-label="' +
          esc(t("Gỡ vị trí", "Remove location")) +
          '">×</button></span>'
      );
    }
    pendingBar.innerHTML = chips.join("");
    pendingBar.hidden = chips.length === 0;
    if (photoBtn) photoBtn.classList.toggle("is-active", Boolean(state.pendingAttachment));
    if (locBtn) locBtn.classList.toggle("is-active", Boolean(state.pendingLocation));
  }

  function clearPending() {
    if (state.pendingAttachment && state.pendingAttachment.previewUrl) {
      try {
        URL.revokeObjectURL(state.pendingAttachment.previewUrl);
      } catch {}
    }
    state.pendingAttachment = null;
    state.pendingLocation = null;
    if (photoInput) photoInput.value = "";
    renderPendingBar();
  }

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatDateTime(iso) {
    if (!iso) return "";
    var dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return "";
    return dt.toLocaleString(isEn ? "en-GB" : "vi-VN", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function updateBadge() {
    if (!badgeEl) return;
    var unread = 0;
    state.threads.forEach(function (th) {
      unread += Number(th.unreadMember || 0);
    });
    state.companionThreads.forEach(function (th) {
      unread += Number(th.unreadAdmin || 0);
    });
    state.capabilities.forEach(function (c) {
      if (c.status === "pending_accept") unread += 1;
    });
    state.assignedTasks.forEach(function (tk) {
      if (tk.status !== "done" && !tk.isClosedEventLiveTask) unread += 1;
    });
    state.crewShifts.forEach(function (sh) {
      if (sh.status !== "done" && !sh.eventFinished) unread += 1;
    });
    badgeEl.hidden = unread <= 0;
    badgeEl.textContent = String(unread);
  }

  function renderCrewShifts() {
    if (!crewSection || !crewListEl) return;
    if (!state.crewShifts.length) {
      crewSection.hidden = true;
      crewListEl.innerHTML = "";
      return;
    }
    var prevDetails = {};
    crewListEl.querySelectorAll("details[data-crew-brief-id]").forEach(function (d) {
      prevDetails[d.getAttribute("data-crew-brief-id")] = Boolean(d.open);
    });
    var prevWinY = window.scrollY || 0;
    var hadExisting = crewListEl.children.length > 0;
    var activeShifts = state.crewShifts.filter(function (sh) {
      return !sh.eventFinished;
    });
    var pastShifts = state.crewShifts.filter(function (sh) {
      return Boolean(sh.eventFinished);
    });
    var pastHtml = pastShifts.length
      ? '<details class="crew-shift-brief" style="margin-top:12px;">' +
        "<summary>" +
        esc(t("Ca trực đã diễn ra (" + pastShifts.length + ")", "Completed shifts (" + pastShifts.length + ")")) +
        "</summary>" +
        '<div style="display:grid;gap:8px;margin-top:8px;">' +
        pastShifts
          .slice(0, 6)
          .map(function (ps) {
            var pev = ps.event || {};
            var phc = ps.headcount || { total: 0, attended: 0 };
            return (
              '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 10px;border:1px solid var(--border);border-radius:10px;font-size:0.86rem;">' +
              "<div><strong>" +
              esc(pev.title || ps.roleTitle) +
              "</strong><div style=\"color:var(--muted);font-size:0.8rem;\">" +
              esc(ps.roleTitle) +
              (pev.dateDisplay || pev.date ? " · " + esc(pev.dateDisplay || pev.date) : "") +
              " · " +
              esc(t("Đã điểm danh ", "Checked in ")) +
              Number(phc.attended || 0) +
              "/" +
              Number(phc.total || 0) +
              "</div></div>" +
              (pev.slug
                ? '<a class="btn btn--ghost btn--sm" href="/su-kien/' +
                  encodeURIComponent(pev.slug) +
                  '/" target="_blank" rel="noopener">' +
                  esc(t("Xem ↗", "View ↗")) +
                  "</a>"
                : "") +
              "</div>"
            );
          })
          .join("") +
        "</div></details>"
      : "";
    crewSection.hidden = false;
    crewListEl.innerHTML =
      activeShifts
        .map(function (sh) {
        var ev = sh.event || {};
        var brief = sh.brief || {};
        var hc = sh.headcount || { total: 0, attended: 0, remaining: 0 };
        var timeRange = [sh.callTime, sh.endTime].filter(Boolean).join(" – ");
        var stLabel =
          sh.status === "done"
            ? t("Hoàn thành ca", "Shift completed")
            : sh.status === "checked_in"
              ? t("Đã có mặt", "Checked in on-site")
              : t("Chưa điểm danh có mặt", "Not arrived yet");

        var briefOpenAttr = Object.prototype.hasOwnProperty.call(prevDetails, sh.id)
          ? prevDetails[sh.id]
            ? " open"
            : ""
          : " open";

        var briefHtml =
          brief.programOutline || brief.speakerNotes || brief.meetingPoint
            ? '<details class="crew-shift-brief" data-crew-brief-id="' +
              esc(sh.id) +
              '"' +
              briefOpenAttr +
              ">" +
              "<summary>" +
              esc(t("Nội dung & Kịch bản buổi gặp (dành cho MC & toàn đội)", "Session Run-of-Show & Brief")) +
              "</summary>" +
              (brief.meetingPoint
                ? '<p class="crew-brief-meta"><strong>' +
                  esc(t("Điểm tập trung: ", "Meeting point: ")) +
                  "</strong>" +
                  esc(brief.meetingPoint) +
                  "</p>"
                : "") +
              (brief.programOutline
                ? '<div class="crew-brief-block">' + esc(brief.programOutline).replace(/\n/g, "<br>") + "</div>"
                : "") +
              (brief.speakerNotes
                ? '<p class="crew-brief-note"><strong>' +
                  esc(t("Lưu ý nội dung & An toàn: ", "Content & Safety Notes: ")) +
                  "</strong>" +
                  esc(brief.speakerNotes) +
                  "</p>"
                : "") +
              "</details>"
            : "";

        var checklistHtml = (sh.checklist || []).length
          ? '<div class="crew-shift-checklist">' +
            '<div class="crew-subhead"><span>' +
            esc(t("Phần việc của bạn", "Your shift checklist")) +
            '</span><strong data-crew-progress-id="' +
            esc(sh.id) +
            '">' +
            Number(sh.checklistDone || 0) +
            "/" +
            Number(sh.checklistTotal || 0) +
            "</strong></div>" +
            sh.checklist
              .map(function (it) {
                return (
                  '<label class="crew-chk-item' +
                  (it.done ? " is-done" : "") +
                  '">' +
                  '<input type="checkbox" data-crew-toggle-id="' +
                  esc(sh.id) +
                  '" data-crew-item-id="' +
                  esc(it.id) +
                  '"' +
                  (it.done ? " checked" : "") +
                  ">" +
                  "<span>" +
                  esc(it.text) +
                  "</span></label>"
                );
              })
              .join("") +
            "</div>"
          : "";

        var hasActiveCheckinCap = state.capabilities.some(function (c) {
          return c.capability === "event.checkin" && c.scopeId === ev.id && c.status === "active";
        });
        var checkinActionHtml = "";
        if (sh.canCheckin) {
          if (sh.consentAcceptedAt || hasActiveCheckinCap) {
            checkinActionHtml =
              '<button type="button" class="btn btn--primary btn--sm" data-open-checkin="' +
              esc(ev.id) +
              '">' +
              esc(t("Mở Danh sách Check-in & Quét QR", "Open Check-in & QR")) +
              "</button>";
          } else {
            checkinActionHtml =
              '<div class="crew-consent-box">' +
              '<label class="cap-consent-row"><input type="checkbox" data-crew-consent-cb="' +
              esc(sh.id) +
              '"><span>' +
              esc(
                t(
                  "Tôi cam kết chỉ dùng danh sách điểm danh cho buổi này và bảo mật dữ liệu người tham dự theo Nghị định 13/2023.",
                  "I agree to use the masked check-in list solely for this gathering and protect attendee privacy."
                )
              ) +
              "</span></label>" +
              '<button type="button" class="btn btn--primary btn--sm" data-crew-accept-consent="' +
              esc(sh.id) +
              '" data-crew-event-id="' +
              esc(ev.id) +
              '">' +
              esc(t("Xác nhận & Mở Check-in", "Confirm & Open Check-in")) +
              "</button></div>";
          }
        }

        var coordinatorHtml = "";
        if (sh.canOverview && sh.audienceProfile) {
          var prof = sh.audienceProfile;
          var orgHtml = (prof.byOrganization || [])
            .map(function (o) {
              return '<span class="cap-scope-pill">' + esc(o.label) + ": <strong>" + Number(o.count || 0) + "</strong></span>";
            })
            .join("");
          var roleHtml = (prof.byRole || [])
            .map(function (r) {
              return '<span class="cap-scope-pill">' + esc(r.label) + ": <strong>" + Number(r.count || 0) + "</strong></span>";
            })
            .join("");
          var rosterRows = (sh.teamRoster || [])
            .map(function (tm) {
              var tmSt =
                tm.status === "done"
                  ? t("Xong", "Done")
                  : tm.status === "checked_in"
                    ? t("Đã có mặt", "Arrived")
                    : t("Chưa tới", "Pending");
              return (
                '<div class="crew-overview-row"><div><strong>' +
                esc(tm.roleTitle) +
                "</strong> · " +
                esc(tm.assigneeName) +
                (tm.callTime ? " (" + esc(tm.callTime) + ")" : "") +
                '</div><div><span class="cap-status-pill' +
                (tm.status === "checked_in" || tm.status === "done" ? " is-active" : "") +
                '">' +
                esc(tmSt) +
                "</span> <strong>" +
                Number(tm.checklistDone || 0) +
                "/" +
                Number(tm.checklistTotal || 0) +
                "</strong></div></div>"
              );
            })
            .join("");

          coordinatorHtml =
            '<div class="crew-coordinator-box">' +
            '<div class="crew-subhead"><span>' +
            esc(t("Bảng Điều phối · Chân dung khách hôm nay (Zero-PII)", "Coordinator Desk · Audience Profile (Zero-PII)")) +
            "</span><strong>" +
            esc(t("Đi lần đầu: ", "First-timers: ")) +
            Number(prof.firstTimersCount || 0) +
            "</strong></div>" +
            (orgHtml ? '<div class="crew-pill-row">' + orgHtml + "</div>" : "") +
            (roleHtml ? '<div class="crew-pill-row">' + roleHtml + "</div>" : "") +
            (rosterRows
              ? '<div class="crew-subhead" style="margin-top:8px;"><span>' +
                esc(t("Tiến độ toàn đội CTV", "Full Crew Progress")) +
                "</span><strong>" +
                (sh.teamRoster || []).length +
                " " +
                esc(t("ca", "shifts")) +
                '</strong></div><div class="crew-overview-list">' +
                rosterRows +
                "</div>"
              : "") +
            "</div>";
        }

        var teammates = sh.teammates || [];
        var coordinators = sh.coordinators || [];
        var teammatesHtml = "";
        if (teammates.length > 1 || coordinators.length > 0) {
          var tmRows = teammates
            .map(function (tm) {
              var tmSt =
                tm.status === "done"
                  ? t("Xong", "Done")
                  : tm.status === "checked_in"
                    ? t("Đã có mặt", "Arrived")
                    : t("Chưa tới", "Pending");
              return (
                '<div class="crew-overview-row"><div>' +
                (tm.isLead ? '<span class="cap-status-pill is-pending">★ ' + esc(t("Trưởng ban", "Lead")) + "</span> " : "") +
                "<strong>" +
                esc(tm.name) +
                "</strong>" +
                (tm.isSelf ? " <span>(" + esc(t("Bạn", "You")) + ")</span>" : "") +
                (tm.code ? " · <span>" + esc(tm.code) + "</span>" : "") +
                '</div><div><span class="cap-status-pill' +
                (tm.status === "checked_in" || tm.status === "done" ? " is-active" : "") +
                '">' +
                esc(tmSt) +
                "</span> <strong>" +
                Number(tm.checklistDone || 0) +
                "/" +
                Number(tm.checklistTotal || 0) +
                "</strong></div></div>"
              );
            })
            .join("");

          var coordLine = coordinators.length
            ? '<p class="crew-brief-meta" style="margin-top:4px;"><strong>' +
              esc(t("Điều phối trực buổi này: ", "Floor Coordinator: ")) +
              "</strong>" +
              coordinators
                .map(function (co) {
                  return (co.isLead ? "★ " : "") + esc(co.name);
                })
                .join(", ") +
              "</p>"
            : "";

          teammatesHtml =
            '<div class="crew-shift-checklist">' +
            (teammates.length > 1
              ? '<div class="crew-subhead"><span>' +
                esc(t("Đồng đội cùng ban (" + teammates.length + " người)", "Teammates in your station (" + teammates.length + ")")) +
                "</span><strong>" +
                teammates.filter(function (x) {
                  return x.status === "checked_in" || x.status === "done";
                }).length +
                "/" +
                teammates.length +
                " " +
                esc(t("đã tới", "arrived")) +
                '</strong></div><div class="crew-overview-list">' +
                tmRows +
                "</div>"
              : "") +
            coordLine +
            "</div>";
        }

        return (
          '<article class="crew-shift-card" data-crew-id="' +
          esc(sh.id) +
          '">' +
          '<div class="member-cap-top">' +
          (sh.isLead ? '<span class="cap-status-pill is-pending">★ ' + esc(t("Trưởng ban", "Team Lead")) + "</span>" : "") +
          '<span class="cap-status-pill' +
          (sh.status === "checked_in" || sh.status === "done" ? " is-active" : " is-pending") +
          '">' +
          esc(stLabel) +
          "</span>" +
          (timeRange ? '<span class="cap-scope-pill">⏰ ' + esc(timeRange) + "</span>" : "") +
          '<span class="cap-scope-pill">' +
          esc(t("Sĩ số cửa: ", "Door count: ")) +
          "<strong>" +
          Number(hc.attended || 0) +
          "/" +
          Number(hc.total || 0) +
          "</strong></span>" +
          "</div>" +
          "<h3>" +
          esc(sh.roleTitle) +
          "</h3>" +
          '<p class="crew-event-meta">' +
          esc(ev.title || "") +
          (ev.dateDisplay || ev.date ? " · " + esc(ev.dateDisplay || ev.date) : "") +
          (ev.time ? " (" + esc(ev.time) + ")" : "") +
          (ev.location ? " · " + esc(ev.location) : "") +
          "</p>" +
          (sh.note ? '<p class="crew-shift-note">' + esc(sh.note) + "</p>" : "") +
          '<div class="member-cap-actions">' +
          (sh.status === "assigned"
            ? '<button type="button" class="btn btn--outline btn--sm" data-crew-arrived="' +
              esc(sh.id) +
              '">' +
              esc(t("✓ Tôi đã có mặt", "✓ I have arrived")) +
              "</button>"
            : "") +
          checkinActionHtml +
          (sh.canMedia
            ? '<a class="btn btn--outline btn--sm" href="/media/">' + esc(t("Mở Kho Ảnh /media/ →", "Open Media Vault →")) + "</a>"
            : "") +
          (ev.zaloGroupUrl
            ? '<a class="btn btn--outline btn--sm" href="' +
              esc(ev.zaloGroupUrl) +
              '" target="_blank" rel="noopener">' +
              esc(t("Nhóm Zalo buổi gặp ↗", "Event Zalo Group ↗")) +
              "</a>"
            : "") +
          "</div>" +
          teammatesHtml +
          briefHtml +
          checklistHtml +
          coordinatorHtml +
          "</article>"
        );
      })
      .join("") + pastHtml;
    if (hadExisting) {
      window.scrollTo({ top: prevWinY, behavior: "instant" });
    }
  }

  function loadCrewShifts() {
    fetch("/api/member/crew", { credentials: "same-origin" })
      .then(function (r) {
        return r.json();
      })
      .then(function (data) {
        if (data && data.ok) {
          state.crewShifts = data.items || [];
          renderCrewShifts();
          updateBadge();
        }
      })
      .catch(function () {});
  }

  function renderAssignedTasks() {
    if (!tasksSection || !tasksListEl) return;
    var visibleTasks = state.assignedTasks.filter(function (tk) {
      return !tk.isClosedEventLiveTask;
    });
    if (!visibleTasks.length) {
      tasksSection.hidden = true;
      tasksListEl.innerHTML = "";
      return;
    }
    tasksSection.hidden = false;
    var statusMap = {
      todo: t("Cần làm", "To do"),
      in_progress: t("Đang làm", "In progress"),
      review: t("Chờ duyệt", "In review"),
      done: t("Hoàn thành", "Done"),
    };
    var nextMap = { todo: "in_progress", in_progress: "review", review: "done", done: "todo" };
    tasksListEl.innerHTML = visibleTasks
      .map(function (tk) {
        var nextSt = nextMap[tk.status] || "done";
        return (
          '<article class="member-cap-card' +
          (tk.status === "done" ? "" : " is-pending") +
          '">' +
          '<div class="member-cap-top"><span class="cap-status-pill">' +
          esc(statusMap[tk.status] || tk.status) +
          "</span>" +
          (tk.eventTitle ? '<span class="cap-scope-pill">' + esc(tk.eventTitle) + "</span>" : "") +
          "</div>" +
          "<h3>" +
          esc(tk.title) +
          "</h3>" +
          (tk.description ? "<p>" + esc(tk.description) + "</p>" : "") +
          '<div class="member-cap-actions">' +
          '<button type="button" class="btn btn--primary btn--sm" data-member-task-id="' +
          esc(tk.id) +
          '" data-member-task-next="' +
          esc(nextSt) +
          '">' +
          esc(t("Chuyển: ", "Move to: ")) +
          esc(statusMap[nextSt] || nextSt) +
          "</button>" +
          (tk.zaloUrl
            ? '<a class="btn btn--outline btn--sm" href="' +
              esc(tk.zaloUrl) +
              '" target="_blank" rel="noopener">' +
              esc(t("Nhóm Zalo ↗", "Zalo Group ↗")) +
              "</a>"
            : "") +
          "</div>" +
          "</article>"
        );
      })
      .join("");
  }

  function loadAssignedTasks() {
    fetch("/api/member/tasks", { credentials: "same-origin" })
      .then(function (r) {
        return r.json();
      })
      .then(function (data) {
        if (data && data.ok) {
          state.assignedTasks = data.items || [];
          var rec = data.serviceRecord || {};
          if (serviceSummaryEl) {
            var evCnt = Number(rec.eventsServed || 0);
            var doneCnt = Number(rec.completedTasks || 0);
            serviceSummaryEl.textContent =
              evCnt > 0 || doneCnt > 0
                ? t(
                    "Hồ sơ phụng sự: " + evCnt + " buổi đã đồng hành · " + doneCnt + " nhiệm vụ hoàn thành.",
                    "Service record: " + evCnt + " gatherings served · " + doneCnt + " tasks completed."
                  )
                : "";
          }
          renderAssignedTasks();
          updateBadge();
        }
      })
      .catch(function () {});
  }

  function stopQrScanner() {
    if (qrScanRaf) {
      cancelAnimationFrame(qrScanRaf);
      qrScanRaf = 0;
    }
    if (qrStream) {
      qrStream.getTracks().forEach(function (tr) {
        tr.stop();
      });
      qrStream = null;
    }
    if (qrVideoWrap) qrVideoWrap.hidden = true;
  }

  function submitQrCheckin(rawCode) {
    var code = String(rawCode || "").trim();
    if (!code || !state.checkinEventId) return;
    if (qrStatusEl) {
      qrStatusEl.hidden = false;
      qrStatusEl.style.background = "#f3f4f6";
      qrStatusEl.style.color = "#374151";
      qrStatusEl.textContent = t("Đang xác thực mã thẻ...", "Checking member card...");
    }
    fetch("/api/member/checkin", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventId: state.checkinEventId, qrCode: code, allowWalkIn: true }),
    })
      .then(function (r) {
        return r.json();
      })
      .then(function (data) {
        if (!data || !data.ok) {
          if (qrStatusEl) {
            qrStatusEl.style.background = "#fef3f2";
            qrStatusEl.style.color = "#b42318";
            qrStatusEl.textContent = (data && data.error && data.error.message) || t("Không thể check-in mã này.", "QR check-in failed.");
          }
          return;
        }
        if (qrInputEl) qrInputEl.value = "";
        if (qrStatusEl) {
          qrStatusEl.style.background = "#ecfdf3";
          qrStatusEl.style.color = "#027a48";
          var welcomeTag = data.isFirstTime
            ? t(" · ✨ Lần đầu tham dự — ưu tiên đón tiếp!", " · ✨ First-time guest — warm welcome!")
            : "";
          qrStatusEl.textContent =
            t("✓ Đã check-in: ", "✓ Checked in: ") +
            (data.fullName || data.memberCode || "Thành viên") +
            (data.walkInCreated ? t(" (bổ sung tại cửa)", " (door walk-in)") : "") +
            welcomeTag;
        }
        openCheckinPanel(state.checkinEventId);
      })
      .catch(function () {});
  }

  if (qrSubmitBtn && qrInputEl) {
    qrSubmitBtn.addEventListener("click", function () {
      submitQrCheckin(qrInputEl.value);
    });
    qrInputEl.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        submitQrCheckin(qrInputEl.value);
      }
    });
  }
  if (qrStopBtn) {
    qrStopBtn.addEventListener("click", stopQrScanner);
  }
  if (qrScanBtn) {
    qrScanBtn.addEventListener("click", function () {
      if (!("BarcodeDetector" in window) || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (qrStatusEl) {
          qrStatusEl.hidden = false;
          qrStatusEl.style.background = "#fffbeb";
          qrStatusEl.style.color = "#92400e";
          qrStatusEl.textContent = t(
            "Trình duyệt này chưa hỗ trợ quét QR trực tiếp — bạn hãy quét bằng camera máy rồi dán mã HR-YYMMDD-STT vào ô bên cạnh.",
            "Direct QR camera is unavailable in this browser — paste the HR-YYMMDD-STT code in the box."
          );
        }
        if (qrInputEl) qrInputEl.focus();
        return;
      }
      var detector = new window.BarcodeDetector({ formats: ["qr_code"] });
      navigator.mediaDevices
        .getUserMedia({ video: { facingMode: "environment" } })
        .then(function (stream) {
          qrStream = stream;
          if (qrVideoEl) {
            qrVideoEl.srcObject = stream;
            qrVideoEl.play();
          }
          if (qrVideoWrap) qrVideoWrap.hidden = false;
          var tick = function () {
            if (!qrStream || !qrVideoEl) return;
            detector
              .detect(qrVideoEl)
              .then(function (codes) {
                if (codes && codes.length && codes[0].rawValue) {
                  stopQrScanner();
                  submitQrCheckin(codes[0].rawValue);
                  return;
                }
                qrScanRaf = requestAnimationFrame(tick);
              })
              .catch(function () {
                qrScanRaf = requestAnimationFrame(tick);
              });
          };
          qrScanRaf = requestAnimationFrame(tick);
        })
        .catch(function () {
          if (qrStatusEl) {
            qrStatusEl.hidden = false;
            qrStatusEl.style.background = "#fef3f2";
            qrStatusEl.style.color = "#b42318";
            qrStatusEl.textContent = t("Không mở được camera. Hãy nhập mã thẻ thủ công.", "Camera access denied.");
          }
        });
    });
  }

  function renderCapabilities() {
    if (!capListEl) return;
    if (!state.capabilities.length) {
      capListEl.innerHTML =
        '<p class="member-empty-hint">' +
        esc(
          t(
            "Khi Ban Điều phối trao quyền Người đồng hành đón khách, Check-in buổi gặp hoặc mở khóa Album gốc, thẻ quyền sẽ hiện tại đây.",
            "When coordinators grant you Event Companion, On-site Check-in, or Private Album access, it appears here."
          )
        ) +
        "</p>";
      return;
    }

    capListEl.innerHTML = state.capabilities
      .map(function (c) {
        var label = isEn ? c.labelEn || c.labelVi : c.labelVi || c.capability;
        var summary = isEn ? c.summaryEn || c.summaryVi : c.summaryVi || "";
        var consent = isEn ? c.consentEn || c.consentVi : c.consentVi || "";
        var scopeBadge = c.scopeTitle ? '<span class="cap-scope-pill">' + esc(c.scopeTitle) + "</span>" : "";
        var expiryHtml = c.expiresAt
          ? '<span class="cap-expiry">' + esc(t("Hiệu lực đến: ", "Expires: ")) + esc(formatDateTime(c.expiresAt)) + "</span>"
          : "";

        if (c.status === "pending_accept") {
          return (
            '<article class="member-cap-card is-pending" data-cap-id="' +
            esc(c.id) +
            '">' +
            '<div class="member-cap-top"><span class="cap-status-pill is-pending">' +
            esc(t("Chờ bạn xác nhận", "Awaiting confirmation")) +
            "</span>" +
            scopeBadge +
            "</div>" +
            "<h3>" +
            esc(label) +
            "</h3>" +
            "<p>" +
            esc(c.note || summary) +
            "</p>" +
            (consent
              ? '<label class="cap-consent-row"><input type="checkbox" data-cap-consent="' +
                esc(c.id) +
                '"> <span>' +
                esc(consent) +
                "</span></label>"
              : "") +
            (c.capability === "event.companion"
              ? '<input type="text" class="cap-greeting-input" data-cap-greeting="' +
                esc(c.id) +
                '" maxlength="200" placeholder="' +
                esc(t("Lời chào ngắn gửi khách đi một mình (tùy chọn)...", "Short welcoming note for solo guests (optional)...")) +
                '" value="' +
                esc(c.greeting || "") +
                '">'
              : "") +
            '<div class="member-cap-actions">' +
            '<button type="button" class="btn btn--primary btn--sm" data-cap-accept="' +
            esc(c.id) +
            '">' +
            esc(t("Chấp nhận đồng hành", "Accept role")) +
            "</button>" +
            '<button type="button" class="btn btn--outline btn--sm" data-cap-decline="' +
            esc(c.id) +
            '">' +
            esc(t("Hẹn dịp khác", "Decline")) +
            "</button>" +
            "</div>" +
            "</article>"
          );
        }

        var actionBtn = "";
        if (c.capability === "event.checkin" && c.scopeId) {
          actionBtn =
            '<button type="button" class="btn btn--primary btn--sm" data-open-checkin="' +
            esc(c.scopeId) +
            '">' +
            esc(t("Mở Check-in buổi này", "Open Check-in")) +
            "</button>";
        } else if (c.capability === "event.companion" && c.scopeSlug) {
          actionBtn =
            '<a class="btn btn--outline btn--sm" href="/su-kien/' +
            esc(c.scopeSlug) +
            '/" target="_blank" rel="noopener">' +
            esc(t("Xem trang thư mời ↗", "View invitation ↗")) +
            "</a>";
        } else if (c.capability === "album.view_private") {
          actionBtn =
            '<a class="btn btn--primary btn--sm" href="/media/?album=' +
            esc(encodeURIComponent(c.scopeSlug || c.scopeId)) +
            '">' +
            esc(t("Mở Album gốc →", "Open Album →")) +
            "</a>";
        } else if (c.capability === "media.portal") {
          actionBtn =
            '<a class="btn btn--primary btn--sm" href="/media/">' +
            esc(t("Vào Cổng Media →", "Open Media Portal →")) +
            "</a>";
        }

        return (
          '<article class="member-cap-card is-active" data-cap-id="' +
          esc(c.id) +
          '">' +
          '<div class="member-cap-top"><span class="cap-status-pill is-active">' +
          esc(t("Đang hoạt động", "Active")) +
          "</span>" +
          scopeBadge +
          "</div>" +
          "<h3>" +
          esc(label) +
          "</h3>" +
          "<p>" +
          esc(summary) +
          "</p>" +
          expiryHtml +
          '<div class="member-cap-actions">' +
          actionBtn +
          '<button type="button" class="btn btn--outline btn--sm" data-cap-revoke="' +
          esc(c.id) +
          '">' +
          esc(t("Kết thúc vai trò", "Step down")) +
          "</button>" +
          "</div>" +
          "</article>"
        );
      })
      .join("");
  }

  function allThreadsList() {
    var combined = [];
    state.threads.forEach(function (th) {
      combined.push({ item: th, group: "own" });
    });
    state.companionThreads.forEach(function (th) {
      if (
        !combined.some(function (x) {
          return x.item.id === th.id;
        })
      ) {
        combined.push({ item: th, group: "companion" });
      }
    });
    return combined;
  }

  function renderThreadsList() {
    if (!threadsEl) return;
    var list = allThreadsList();
    if (!list.length) {
      threadsEl.innerHTML =
        '<div class="desk-empty-list">' + esc(t("Chưa có hội thoại nào.", "No conversations yet.")) + "</div>";
      return;
    }

    threadsEl.innerHTML = list
      .map(function (entry) {
        var th = entry.item;
        var isComp = entry.group === "companion";
        var isSelected = th.id === state.activeThreadId;
        var unread = isComp ? Number(th.unreadAdmin || 0) : Number(th.unreadMember || 0);
        var title = isComp
          ? (th.memberName || th.guestName || t("Khách hỏi sự kiện", "Event guest"))
          : th.kind === "member_direct"
            ? t("Ban Điều phối HolaRise", "HolaRise Coordinators")
            : th.eventTitle || t("Hỏi đáp sự kiện", "Event Help");
        var tag = isComp
          ? '<span class="desk-tag is-companion">' + esc(t("Đón khách", "Hosting")) + "</span>"
          : th.kind === "event_support"
            ? '<span class="desk-tag">' + esc(t("Sự kiện", "Event")) + "</span>"
            : '<span class="desk-tag is-direct">' + esc(t("BTC", "Direct")) + "</span>";
        return (
          '<button type="button" class="desk-thread-btn' +
          (isSelected ? " is-active" : "") +
          (unread > 0 ? " has-unread" : "") +
          '" data-desk-thread="' +
          esc(th.id) +
          '">' +
          '<div class="desk-thread-row"><strong>' +
          esc(title) +
          "</strong>" +
          (unread > 0 ? '<span class="desk-unread-pill">' + unread + "</span>" : "") +
          "</div>" +
          '<div class="desk-thread-sub">' +
          tag +
          "<span>" +
          esc(th.eventTitle || formatDateTime(th.lastMessageAt)) +
          "</span></div>" +
          '<p class="desk-thread-preview">' +
          esc(th.lastMessagePreview || t("Bắt đầu trao đổi...", "Start conversation...")) +
          "</p>" +
          "</button>"
        );
      })
      .join("");
  }

  function renderMessages() {
    if (!msgsEl) return;
    if (!state.activeThreadId) {
      msgsEl.innerHTML =
        '<div class="desk-empty-list">' + esc(t("Chọn một cuộc trò chuyện ở cột bên trái.", "Select a conversation on the left.")) + "</div>";
      return;
    }
    if (!state.activeMessages.length) {
      msgsEl.innerHTML =
        '<div class="desk-empty-list">' +
        esc(t("Chưa có tin nhắn nào. Bạn có thể gửi lời nhắn đầu tiên cho Ban Điều phối tại đây.", "No messages yet. Say hello below.")) +
        "</div>";
      return;
    }

    msgsEl.innerHTML = state.activeMessages
      .map(function (m) {
        var isSys = m.senderType === "system";
        var isMine =
          state.activeViewerRole === "companion"
            ? m.senderType === "companion" || m.senderType === "admin"
            : m.senderType === "member" || m.senderType === "guest";
        var cls = isSys ? "desk-msg is-system" : isMine ? "desk-msg is-mine" : "desk-msg is-other";
        var cardHtml = "";

        if (m.msgKind === "capability_card" && m.payload) {
          var p = m.payload;
          var st = p.liveStatus || "active";
          var statusText =
            st === "pending_accept"
              ? t("Chờ bạn xác nhận ở khung Quyền phía trên", "Confirm in Your Roles panel above")
              : st === "active"
                ? t("Đang hoạt động", "Active")
                : st === "revoked"
                  ? t("Đã kết thúc", "Ended")
                  : t("Đã hết hạn", "Expired");
          cardHtml =
            '<div class="desk-card desk-card--cap is-' +
            esc(st) +
            '">' +
            '<div class="desk-card-kicker">' +
            esc(t("THẺ TRAO QUYỀN", "ROLE GRANT")) +
            " · " +
            esc(statusText) +
            "</div>" +
            "<strong>" +
            esc(isEn ? p.labelEn || p.labelVi : p.labelVi) +
            (p.scopeTitle ? " — " + esc(p.scopeTitle) : "") +
            "</strong>" +
            (st === "active" && p.actionHref
              ? '<div class="desk-card-foot"><a class="btn btn--outline btn--sm" href="' +
                esc(p.actionHref) +
                '">' +
                esc(t("Mở ngay →", "Open now →")) +
                "</a></div>"
              : "") +
            "</div>";
        } else if (m.msgKind === "context_card" && m.payload) {
          var cp = m.payload;
          cardHtml =
            '<div class="desk-card desk-card--ctx">' +
            '<div class="desk-card-kicker">' +
            esc(cp.title || t("Đóng góp của bạn", "Your contribution")) +
            "</div>" +
            (cp.excerpt ? "<p>" + esc(cp.excerpt) + "</p>" : "") +
            (cp.href ? '<a href="' + esc(cp.href) + '">' + esc(t("Xem chi tiết ↗", "View details ↗")) + "</a>" : "") +
            "</div>";
        }

        var richHtml = renderRichPayload(m);
        var bodyHtml = m.body ? '<div class="desk-msg-body">' + esc(m.body).replace(/\n/g, "<br>") + "</div>" : "";

        return (
          '<div class="' +
          cls +
          '">' +
          (isSys ? "" : '<div class="desk-msg-meta">' + esc(m.senderName || "") + " · " + esc(formatDateTime(m.createdAt)) + "</div>") +
          cardHtml +
          bodyHtml +
          richHtml +
          "</div>"
        );
      })
      .join("");
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  function loadMessages(threadId, incremental) {
    if (!threadId) return;
    var url = "/api/chat/messages?perspective=member&threadId=" + encodeURIComponent(threadId);
    if (incremental && state.lastCreatedAt) {
      url += "&since=" + encodeURIComponent(state.lastCreatedAt);
    }
    fetch(url, { credentials: "same-origin" })
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (data) {
        if (!data || !data.ok) return;
        if (data.viewerRole) {
          state.activeViewerRole = data.viewerRole;
        }
        if (!incremental) {
          state.activeMessages = data.messages || [];
          if (convTitleEl && data.thread) {
            convTitleEl.textContent =
              data.viewerRole === "companion"
                ? (data.thread.memberName || data.thread.guestName) + " · " + (data.thread.eventTitle || "")
                : data.thread.kind === "member_direct"
                  ? t("Ban Điều phối HolaRise", "HolaRise Coordinators")
                  : data.thread.eventTitle || t("Hỏi đáp sự kiện", "Event Help");
          }
          if (convMetaEl && data.thread) {
            convMetaEl.textContent = data.thread.assignedName
              ? t("Đang hỗ trợ: " + data.thread.assignedName, "Assisted by: " + data.thread.assignedName)
              : "";
          }
          state.lastCreatedAt = state.activeMessages.length
            ? state.activeMessages[state.activeMessages.length - 1].createdAt
            : "";
          renderMessages();
        } else if (Array.isArray(data.messages) && data.messages.length) {
          var seen = new Set(
            state.activeMessages.map(function (x) {
              return x.id;
            })
          );
          var added = false;
          data.messages.forEach(function (m) {
            if (!seen.has(m.id)) {
              state.activeMessages.push(m);
              state.lastCreatedAt = m.createdAt || state.lastCreatedAt;
              added = true;
            }
          });
          if (added) renderMessages();
        }
      })
      .catch(function () {});
  }

  function loadDesk() {
    return fetch("/api/chat/threads", { credentials: "same-origin" })
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (data) {
        if (!data || !data.ok) return;
        state.threads = data.threads || [];
        state.companionThreads = data.companionThreads || [];
        state.capabilities = data.capabilities || [];
        updateBadge();
        renderCapabilities();

        if (!state.activeThreadId) {
          var all = allThreadsList();
          if (all.length) state.activeThreadId = all[0].item.id;
        }
        renderThreadsList();
        if (state.activeThreadId) {
          loadMessages(state.activeThreadId, false);
        } else {
          renderMessages();
        }
      })
      .catch(function () {});
  }

  function renderCheckinList() {
    if (!checkinListEl) return;
    var q = String((checkinSearchEl && checkinSearchEl.value) || "").trim().toLowerCase();
    var filtered = state.checkinAttendees.filter(function (a) {
      if (!q) return true;
      return (
        String(a.fullName || "").toLowerCase().includes(q) ||
        String(a.maskedPhone || "").toLowerCase().includes(q) ||
        String(a.organization || "").toLowerCase().includes(q)
      );
    });
    if (!filtered.length) {
      checkinListEl.innerHTML =
        '<p class="member-empty-hint">' + esc(t("Không tìm thấy người tham dự khớp bộ lọc.", "No matching attendees.")) + "</p>";
      return;
    }
    checkinListEl.innerHTML = filtered
      .map(function (a) {
        return (
          '<div class="checkin-row' +
          (a.checkedIn ? " is-checked" : "") +
          '">' +
          '<div class="checkin-row-info"><strong>' +
          esc(a.fullName) +
          "</strong><span>" +
          esc(a.maskedPhone) +
          (a.organization ? " · " + esc(a.organization) : "") +
          "</span></div>" +
          '<button type="button" class="btn ' +
          (a.checkedIn ? "btn--outline" : "btn--primary") +
          ' btn--sm" data-toggle-checkin="' +
          esc(a.id) +
          '" data-next-checked="' +
          (a.checkedIn ? "0" : "1") +
          '">' +
          esc(a.checkedIn ? t("Đã có mặt ✓", "Checked in ✓") : t("Check-in", "Check in")) +
          "</button></div>"
        );
      })
      .join("");
  }

  function openCheckinPanel(eventId, opts) {
    if (!checkinSection || !eventId) return;
    var silent = Boolean(opts && opts.silent && state.checkinEventId === eventId && state.checkinAttendees.length > 0);
    state.checkinEventId = eventId;
    checkinSection.hidden = false;
    if (!silent) {
      checkinListEl.innerHTML = '<p class="member-empty-hint">' + esc(t("Đang tải danh sách điểm danh...", "Loading attendee list...")) + "</p>";
    }
    fetch("/api/member/checkin?eventId=" + encodeURIComponent(eventId), { credentials: "same-origin" })
      .then(function (r) {
        return r.json();
      })
      .then(function (data) {
        if (!data || !data.ok) {
          if (!silent) {
            checkinListEl.innerHTML =
              '<p class="member-empty-hint">' + esc((data && data.message) || t("Không mở được danh sách.", "Unable to open list.")) + "</p>";
          }
          return;
        }
        if (state.checkinEventId !== eventId) return;
        if (data.event?.canReceiveGuests === false) {
          state.checkinAttendees = [];
          state.checkinEventId = "";
          checkinSection.hidden = true;
          return;
        }
        state.checkinAttendees = data.attendees || [];
        try {
          sessionStorage.setItem(
            "holarise_checkin_cache:" + eventId,
            JSON.stringify({ title: data.event?.title || "", attendees: state.checkinAttendees, ts: Date.now() })
          );
        } catch (_e) {}
        if (checkinTitleEl) checkinTitleEl.textContent = t("Check-in: ", "Check-in: ") + (data.event?.title || "");
        if (checkinStatsEl && data.stats) {
          checkinStatsEl.textContent = t(
            "Đã có mặt " + data.stats.attended + "/" + data.stats.total + " · Chỉ hiện Tên & 4 số cuối (bảo mật NĐ 13).",
            "Checked in " + data.stats.attended + "/" + data.stats.total + " · Privacy-masked list."
          );
        }
        renderCheckinList();
        if (!silent) {
          checkinSection.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      })
      .catch(function () {
        if (!silent) {
          try {
            var cached = JSON.parse(sessionStorage.getItem("holarise_checkin_cache:" + eventId) || "null");
            if (cached && Array.isArray(cached.attendees)) {
              state.checkinAttendees = cached.attendees;
              if (checkinStatsEl) {
                checkinStatsEl.textContent = t(
                  "⚠ Đang dùng bản lưu tạm do mạng chập chờn — thử lại khi có 4G.",
                  "⚠ Showing cached list while offline."
                );
              }
              renderCheckinList();
              return;
            }
          } catch (_e) {}
        }
      });
  }

  // Event delegation inside member desk pane
  deskPane.addEventListener("click", function (e) {
    var threadBtn = e.target.closest("[data-desk-thread]");
    if (threadBtn) {
      state.activeThreadId = threadBtn.getAttribute("data-desk-thread") || "";
      state.lastCreatedAt = "";
      clearPending();
      renderThreadsList();
      loadMessages(state.activeThreadId, false);
      return;
    }

    var acceptBtn = e.target.closest("[data-cap-accept]");
    if (acceptBtn) {
      var capId = acceptBtn.getAttribute("data-cap-accept");
      var consentBox = deskPane.querySelector('[data-cap-consent="' + capId + '"]');
      var greetingInput = deskPane.querySelector('[data-cap-greeting="' + capId + '"]');
      if (consentBox && !consentBox.checked) {
        if (statusEl) statusEl.textContent = t("Vui lòng đánh dấu đồng ý cam kết trước khi kích hoạt.", "Please check the consent box first.");
        consentBox.focus();
        return;
      }
      acceptBtn.disabled = true;
      fetch("/api/chat/capabilities", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "accept",
          capabilityId: capId,
          consentAccepted: true,
          greeting: greetingInput ? greetingInput.value.trim() : "",
        }),
      })
        .then(function (r) {
          return r.json();
        })
        .then(function (data) {
          if (statusEl && data && !data.ok) statusEl.textContent = data.message || "";
          loadDesk();
        })
        .finally(function () {
          acceptBtn.disabled = false;
        });
      return;
    }

    var declineBtn = e.target.closest("[data-cap-decline]");
    if (declineBtn) {
      var dId = declineBtn.getAttribute("data-cap-decline");
      declineBtn.disabled = true;
      fetch("/api/chat/capabilities", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "decline", capabilityId: dId }),
      })
        .then(function () {
          loadDesk();
        })
        .finally(function () {
          declineBtn.disabled = false;
        });
      return;
    }

    var revokeBtn = e.target.closest("[data-cap-revoke]");
    if (revokeBtn) {
      var rId = revokeBtn.getAttribute("data-cap-revoke");
      revokeBtn.disabled = true;
      fetch("/api/chat/capabilities", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "revoke", capabilityId: rId }),
      })
        .then(function () {
          loadDesk();
        })
        .finally(function () {
          revokeBtn.disabled = false;
        });
      return;
    }

    var taskBtn = e.target.closest("[data-member-task-id]");
    if (taskBtn) {
      var taskId = taskBtn.getAttribute("data-member-task-id");
      var nextStatus = taskBtn.getAttribute("data-member-task-next");
      var prevTasks = state.assignedTasks.map(function (tk) {
        return Object.assign({}, tk);
      });
      state.assignedTasks = state.assignedTasks.map(function (tk) {
        return tk.id === taskId ? Object.assign({}, tk, { status: nextStatus }) : tk;
      });
      renderAssignedTasks();
      updateBadge();
      fetch("/api/member/tasks", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId: taskId, status: nextStatus }),
      })
        .then(function (r) {
          return r.json();
        })
        .then(function (data) {
          if (data && data.ok) {
            loadAssignedTasks();
          } else {
            state.assignedTasks = prevTasks;
            renderAssignedTasks();
            updateBadge();
          }
        })
        .catch(function () {
          state.assignedTasks = prevTasks;
          renderAssignedTasks();
          updateBadge();
        });
      return;
    }

    var checkinBtn = e.target.closest("[data-open-checkin]");
    if (checkinBtn) {
      openCheckinPanel(checkinBtn.getAttribute("data-open-checkin"));
      return;
    }

    var arrivedBtn = e.target.closest("[data-crew-arrived]");
    if (arrivedBtn) {
      var cId = arrivedBtn.getAttribute("data-crew-arrived");
      var prevShifts = state.crewShifts.map(function (sh) {
        return Object.assign({}, sh);
      });
      state.crewShifts = state.crewShifts.map(function (sh) {
        return sh.id === cId ? Object.assign({}, sh, { status: "checked_in" }) : sh;
      });
      renderCrewShifts();
      updateBadge();
      fetch("/api/member/crew", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ crewId: cId, action: "check_in_shift" }),
      })
        .then(function (r) {
          return r.json();
        })
        .then(function (data) {
          if (data && data.ok) {
            loadCrewShifts();
          } else {
            state.crewShifts = prevShifts;
            renderCrewShifts();
            updateBadge();
          }
        })
        .catch(function () {
          state.crewShifts = prevShifts;
          renderCrewShifts();
          updateBadge();
        });
      return;
    }

    var consentBtn = e.target.closest("[data-crew-accept-consent]");
    if (consentBtn) {
      var csId = consentBtn.getAttribute("data-crew-accept-consent");
      var csEvId = consentBtn.getAttribute("data-crew-event-id");
      var cb = deskPane.querySelector('[data-crew-consent-cb="' + csId + '"]');
      if (cb && !cb.checked) {
        window.alert(
          t(
            "Vui lòng đánh dấu đồng ý cam kết bảo mật dữ liệu người tham dự (Nghị định 13/2023) trước khi mở danh sách.",
            "Please check the confidentiality agreement box first."
          )
        );
        return;
      }
      consentBtn.disabled = true;
      fetch("/api/member/crew", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ crewId: csId, action: "accept_consent", consentAccepted: true }),
      })
        .then(function (r) {
          return r.json();
        })
        .then(function (data) {
          if (data && data.ok) {
            loadCrewShifts();
            if (csEvId) openCheckinPanel(csEvId);
          }
        })
        .finally(function () {
          consentBtn.disabled = false;
        });
      return;
    }

    var toggleCheckinBtn = e.target.closest("[data-toggle-checkin]");
    if (toggleCheckinBtn && state.checkinEventId) {
      var regId = toggleCheckinBtn.getAttribute("data-toggle-checkin");
      var nextChecked = toggleCheckinBtn.getAttribute("data-next-checked") === "1";
      var prevAttendees = state.checkinAttendees.map(function (a) {
        return Object.assign({}, a);
      });
      var applyCheckinUi = function (list) {
        state.checkinAttendees = list;
        var attended = state.checkinAttendees.filter(function (a) {
          return a.checkedIn;
        }).length;
        if (checkinStatsEl) {
          checkinStatsEl.textContent = t(
            "Đã có mặt " + attended + "/" + state.checkinAttendees.length + " · Chỉ hiện Tên & 4 số cuối (bảo mật NĐ 13).",
            "Checked in " + attended + "/" + state.checkinAttendees.length + " · Privacy-masked list."
          );
        }
        renderCheckinList();
      };
      applyCheckinUi(
        state.checkinAttendees.map(function (a) {
          return a.id === regId
            ? Object.assign({}, a, { checkedIn: nextChecked, status: nextChecked ? "attended" : "contacted" })
            : a;
        })
      );
      fetch("/api/member/checkin", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: state.checkinEventId,
          registrationId: regId,
          checkedIn: nextChecked,
        }),
      })
        .then(function (r) {
          return r.json();
        })
        .then(function (data) {
          if (data && data.ok) {
            applyCheckinUi(
              state.checkinAttendees.map(function (a) {
                return a.id === regId ? Object.assign({}, a, { checkedIn: data.checkedIn, status: data.status }) : a;
              })
            );
          } else {
            applyCheckinUi(prevAttendees);
          }
        })
        .catch(function () {
          applyCheckinUi(prevAttendees);
        });
    }
  });

  if (checkinSearchEl) {
    checkinSearchEl.addEventListener("input", renderCheckinList);
  }
  deskPane.addEventListener("change", function (e) {
    var chk = e.target && e.target.closest ? e.target.closest("[data-crew-toggle-id]") : null;
    if (!chk) return;
    var cId = chk.getAttribute("data-crew-toggle-id");
    var itemId = chk.getAttribute("data-crew-item-id");
    var nextDone = Boolean(chk.checked);
    var shiftObj = state.crewShifts.find(function (sh) {
      return sh.id === cId;
    });
    var itemObj = shiftObj
      ? (shiftObj.checklist || []).find(function (it) {
          return it.id === itemId;
        })
      : null;
    var prevDone = itemObj ? Boolean(itemObj.done) : !nextDone;

    var applyToggleUi = function (doneVal) {
      chk.checked = doneVal;
      var lbl = chk.closest(".crew-chk-item");
      if (lbl) lbl.classList.toggle("is-done", doneVal);
      if (itemObj) itemObj.done = doneVal;
      if (shiftObj) {
        shiftObj.checklistDone = (shiftObj.checklist || []).filter(function (it) {
          return it.done;
        }).length;
        var prog = deskPane.querySelector('[data-crew-progress-id="' + cId + '"]');
        if (prog) prog.textContent = Number(shiftObj.checklistDone || 0) + "/" + Number(shiftObj.checklistTotal || 0);
      }
    };

    applyToggleUi(nextDone);
    fetch("/api/member/crew", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ crewId: cId, action: "toggle_item", itemId: itemId, done: nextDone }),
    })
      .then(function (r) {
        return r.json();
      })
      .then(function (data) {
        if (!data || !data.ok) applyToggleUi(prevDone);
      })
      .catch(function () {
        applyToggleUi(prevDone);
      });
  });

  if (walkinForm) {
    walkinForm.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!state.checkinEventId) return;
      var nameEl = document.getElementById("member-walkin-name");
      var orgEl = document.getElementById("member-walkin-org");
      var phoneEl = document.getElementById("member-walkin-phone");
      var btn = walkinForm.querySelector('button[type="submit"]');
      var walkInName = String((nameEl && nameEl.value) || "").trim();
      if (walkInName.length < 2) return;
      if (btn) btn.disabled = true;
      fetch("/api/member/checkin", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: state.checkinEventId,
          walkInName: walkInName,
          walkInOrg: String((orgEl && orgEl.value) || "").trim(),
          walkInPhone: String((phoneEl && phoneEl.value) || "").trim(),
        }),
      })
        .then(function (r) {
          return r.json();
        })
        .then(function (data) {
          if (data && data.ok) {
            if (nameEl) nameEl.value = "";
            if (orgEl) orgEl.value = "";
            if (phoneEl) phoneEl.value = "";
            openCheckinPanel(state.checkinEventId, { silent: true });
          } else if (qrStatusEl) {
            qrStatusEl.hidden = false;
            qrStatusEl.style.background = "#fef3f2";
            qrStatusEl.style.color = "#b42318";
            qrStatusEl.textContent = (data && data.error && data.error.message) || t("Không thêm được khách walk-in.", "Could not add walk-in.");
          }
        })
        .finally(function () {
          if (btn) btn.disabled = false;
        });
    });
  }

  if (refreshCrewBtn) {
    refreshCrewBtn.addEventListener("click", loadCrewShifts);
  }
  if (closeCheckinBtn && checkinSection) {
    closeCheckinBtn.addEventListener("click", function () {
      checkinSection.hidden = true;
    });
  }
  if (refreshBtn) {
    refreshBtn.addEventListener("click", function () {
      loadDesk();
      loadCrewShifts();
    });
  }

  if (pendingBar) {
    pendingBar.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("[data-desk-clear]") : null;
      if (!btn) return;
      if (btn.getAttribute("data-desk-clear") === "photo") {
        if (state.pendingAttachment && state.pendingAttachment.previewUrl) {
          try {
            URL.revokeObjectURL(state.pendingAttachment.previewUrl);
          } catch {}
        }
        state.pendingAttachment = null;
        if (photoInput) photoInput.value = "";
      } else {
        state.pendingLocation = null;
      }
      renderPendingBar();
    });
  }

  if (photoBtn && photoInput) {
    photoBtn.addEventListener("click", function () {
      if (!state.activeThreadId || state.uploadingPhoto) return;
      photoInput.click();
    });
    photoInput.addEventListener("change", function () {
      var file = photoInput.files && photoInput.files[0];
      if (!file || !state.activeThreadId) return;
      state.uploadingPhoto = true;
      photoBtn.disabled = true;
      if (statusEl) statusEl.textContent = t("Đang nén và tải ảnh...", "Uploading photo...");
      compressChatImage(file)
        .then(function (packed) {
          var fd = new FormData();
          fd.append("file", packed.blob, "chat-photo.jpg");
          fd.append("threadId", state.activeThreadId);
          fd.append("perspective", "member");
          if (packed.width) fd.append("width", String(packed.width));
          if (packed.height) fd.append("height", String(packed.height));
          var previewUrl = URL.createObjectURL(packed.blob);
          return fetch("/api/chat/attachment", { method: "POST", credentials: "same-origin", body: fd })
            .then(function (r) {
              return r.json().then(function (d) {
                return { ok: r.ok, data: d, previewUrl: previewUrl };
              });
            })
            .then(function (res) {
              if (!res.ok || !res.data || !res.data.ok || !res.data.attachment) {
                try {
                  URL.revokeObjectURL(res.previewUrl);
                } catch {}
                if (statusEl) statusEl.textContent = (res.data && res.data.message) || t("Không tải được ảnh.", "Upload failed.");
                return;
              }
              if (state.pendingAttachment && state.pendingAttachment.previewUrl) {
                try {
                  URL.revokeObjectURL(state.pendingAttachment.previewUrl);
                } catch {}
              }
              state.pendingAttachment = Object.assign({}, res.data.attachment, { previewUrl: res.previewUrl });
              renderPendingBar();
              if (statusEl) statusEl.textContent = t("Đã gắn ảnh — bấm Gửi.", "Photo ready.");
            });
        })
        .catch(function () {
          if (statusEl) statusEl.textContent = t("Không đọc được tệp ảnh.", "Invalid image file.");
        })
        .finally(function () {
          state.uploadingPhoto = false;
          photoBtn.disabled = false;
          photoInput.value = "";
        });
    });
  }

  if (locBtn) {
    locBtn.addEventListener("click", function () {
      if (!state.activeThreadId || state.locating) return;
      if (!navigator.geolocation) {
        if (statusEl) statusEl.textContent = t("Trình duyệt không hỗ trợ định vị.", "Geolocation unavailable.");
        return;
      }
      state.locating = true;
      locBtn.disabled = true;
      if (statusEl) statusEl.textContent = t("Đang lấy vị trí...", "Getting location...");
      navigator.geolocation.getCurrentPosition(
        function (pos) {
          state.locating = false;
          locBtn.disabled = false;
          state.pendingLocation = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy || 0),
          };
          renderPendingBar();
          if (statusEl) statusEl.textContent = t("Đã gắn vị trí — bấm Gửi.", "Location attached.");
        },
        function () {
          state.locating = false;
          locBtn.disabled = false;
          if (statusEl) statusEl.textContent = t("Không lấy được vị trí (chưa cấp quyền hoặc yếu sóng GPS).", "Could not access location.");
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
      );
    });
  }

  if (inputEl) {
    var autoResizeDesk = function () {
      inputEl.style.height = "auto";
      inputEl.style.height = Math.min(112, Math.max(24, inputEl.scrollHeight)) + "px";
    };
    inputEl.addEventListener("input", autoResizeDesk);
    inputEl.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        if (formEl) {
          if (typeof formEl.requestSubmit === "function") formEl.requestSubmit();
          else formEl.dispatchEvent(new Event("submit", { cancelable: true }));
        }
      }
    });
  }

  if (formEl) {
    formEl.addEventListener("submit", function (e) {
      e.preventDefault();
      if (state.uploadingPhoto) return;
      var body = String((inputEl && inputEl.value) || "").trim();
      var attachmentId = state.pendingAttachment ? state.pendingAttachment.id : "";
      var location = state.pendingLocation || null;
      if (!state.activeThreadId || (!body && !attachmentId && !location)) return;
      if (sendBtn) sendBtn.disabled = true;
      if (statusEl) statusEl.textContent = t("Đang gửi...", "Sending...");

      fetch("/api/chat/messages", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          threadId: state.activeThreadId,
          perspective: "member",
          body: body,
          attachmentId: attachmentId || undefined,
          location: location || undefined,
        }),
      })
        .then(function (r) {
          return r.json();
        })
        .then(function (data) {
          if (!data || !data.ok) {
            if (statusEl) statusEl.textContent = (data && data.message) || t("Không gửi được tin nhắn.", "Send failed.");
            return;
          }
          if (inputEl) inputEl.value = "";
          clearPending();
          if (statusEl) statusEl.textContent = "";
          if (data.message) {
            state.activeMessages.push(data.message);
            state.lastCreatedAt = data.message.createdAt || state.lastCreatedAt;
            renderMessages();
          }
        })
        .finally(function () {
          if (sendBtn) sendBtn.disabled = false;
        });
    });
  }

  function startPoll() {
    if (state.pollTimer) clearInterval(state.pollTimer);
    if (state.liveSyncTimer) clearInterval(state.liveSyncTimer);
    state.pollTimer = setInterval(function () {
      if (document.hidden || deskPane.hidden || !state.activeThreadId) return;
      loadMessages(state.activeThreadId, true);
    }, 4500);
    // Visibility-aware 15s live sync for Shift Headcount, Teammates Arrival & Open Check-in Door List
    state.liveSyncTimer = setInterval(function () {
      if (document.hidden || deskPane.hidden) return;
      if (state.crewShifts.length > 0) loadCrewShifts();
      if (checkinSection && !checkinSection.hidden && state.checkinEventId) {
        openCheckinPanel(state.checkinEventId, { silent: true });
      }
    }, 15000);
  }

  function stopPoll() {
    if (state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
    if (state.liveSyncTimer) {
      clearInterval(state.liveSyncTimer);
      state.liveSyncTimer = null;
    }
  }

  window.__holariseMemberDesk = {
    open: function () {
      loadDesk();
      loadCrewShifts();
      loadAssignedTasks();
      startPoll();
    },
    pause: stopPoll,
    refreshBadge: function () {
      loadDesk();
      loadCrewShifts();
      loadAssignedTasks();
    },
  };
})();
