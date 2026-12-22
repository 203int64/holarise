/**
 * HolaRise Admin Unified Desk (/admin/ -> Hộp thoại)
 * - Split-pane inbox for Guest Event Support & Member 1-1 Direct threads
 * - In-thread Scoped Capability Grants (`event.companion`, `event.checkin`, `album.view_private`, `media.portal`)
 * - 1-click Revoke on live Capability Cards
 * - Internal BTC Whisper Notes (amber bubbles invisible to members/guests)
 * - Visibility-aware smart polling (4s on active thread, paused when tab hidden)
 */
(function () {
  "use strict";

  var panel = document.getElementById("panel-inbox");
  if (!panel) return;

  var refreshBtn = document.getElementById("btn-refresh-inbox");
  var startMemberSel = document.getElementById("inbox-start-member-select");
  var inboxGrid = document.getElementById("admin-inbox-grid");
  var backBtn = document.getElementById("btn-inbox-back");
  var threadsEl = document.getElementById("admin-inbox-threads");
  var titleEl = document.getElementById("admin-inbox-title");
  var metaEl = document.getElementById("admin-inbox-meta");
  var headActionsEl = document.getElementById("admin-inbox-head-actions");
  var toggleGrantBtn = document.getElementById("btn-inbox-toggle-grant");
  var claimBtn = document.getElementById("btn-inbox-claim");
  var resolveBtn = document.getElementById("btn-inbox-resolve");
  var grantForm = document.getElementById("admin-grant-form");
  var closeGrantBtn = document.getElementById("btn-close-grant-drawer");
  var capSelect = document.getElementById("grant-cap-select");
  var eventWrap = document.getElementById("grant-event-wrap");
  var eventSelect = document.getElementById("grant-event-select");
  var albumWrap = document.getElementById("grant-album-wrap");
  var albumSelect = document.getElementById("grant-album-select");
  var ttlInput = document.getElementById("grant-ttl-hours");
  var noteInput = document.getElementById("grant-note-input");
  var grantStatusEl = document.getElementById("grant-status-msg");
  var submitGrantBtn = document.getElementById("btn-submit-grant");

  var msgsEl = document.getElementById("admin-inbox-messages");
  var formEl = document.getElementById("admin-inbox-form");
  var inputEl = document.getElementById("admin-inbox-input");
  var internalCb = document.getElementById("admin-inbox-internal");
  var sendBtn = document.getElementById("admin-inbox-send-btn");
  var statusEl = document.getElementById("admin-inbox-status");
  var badgeEl = document.getElementById("badge-unread-chat");
  var photoBtn = document.getElementById("admin-inbox-photo-btn");
  var photoInput = document.getElementById("admin-inbox-photo-input");
  var locBtn = document.getElementById("admin-inbox-loc-btn");
  var pendingBar = document.getElementById("admin-inbox-pending");

  // Capture the email link before the admin router normalizes its URL.
  var linkedThread = new URLSearchParams(location.hash.slice(1)).get("thread");

  var state = {
    filter: "all",
    threads: [],
    grantOptions: { events: [], albums: [], members: [] },
    activeThreadId: "",
    activeThread: null,
    messages: [],
    lastCreatedAt: "",
    pollTimer: null,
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
        '" alt="Ảnh đính kèm trong hội thoại" loading="lazy"></a>';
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
        "<div><strong>Vị trí đang đứng · Mở Google Maps ↗</strong><span>" +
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
          "<span>Ảnh đã sẵn sàng</span>" +
          '<button type="button" class="chat-pending-remove" data-admin-clear="photo" aria-label="Gỡ ảnh">×</button></span>'
      );
    }
    if (state.pendingLocation) {
      var acc = Number(state.pendingLocation.accuracy || 0);
      chips.push(
        '<span class="chat-pending-chip">' +
          "<span>Vị trí đã gắn" +
          (acc > 0 ? " (~" + acc + "m)" : "") +
          "</span>" +
          '<button type="button" class="chat-pending-remove" data-admin-clear="location" aria-label="Gỡ vị trí">×</button></span>'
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

  function fmtTime(iso) {
    if (!iso) return "";
    var dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return "";
    return dt.toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function syncGrantScopeFields() {
    var cap = (capSelect && capSelect.value) || "event.companion";
    if (eventWrap) eventWrap.hidden = cap !== "event.companion" && cap !== "event.checkin";
    if (albumWrap) albumWrap.hidden = cap !== "album.view_private";
  }

  function populateGrantDropdowns() {
    var opts = state.grantOptions || {};
    if (startMemberSel) {
      var members = opts.members || [];
      startMemberSel.innerHTML =
        '<option value="">+ Nhắn thành viên...</option>' +
        members
          .map(function (m) {
            return (
              '<option value="' +
              esc(m.id) +
              '">' +
              esc(m.name) +
              (m.memberCode ? " (" + esc(m.memberCode) + ")" : "") +
              "</option>"
            );
          })
          .join("");
    }
    if (eventSelect) {
      var events = opts.events || [];
      eventSelect.innerHTML = events.length
        ? events
            .map(function (ev) {
              return '<option value="' + esc(ev.id) + '">' + esc(ev.title) + (ev.date ? " (" + esc(ev.date) + ")" : "") + "</option>";
            })
            .join("")
        : '<option value="">Chưa có sự kiện</option>';
    }
    if (albumSelect) {
      var albums = opts.albums || [];
      albumSelect.innerHTML = albums.length
        ? albums
            .map(function (a) {
              return '<option value="' + esc(a.id) + '">' + esc(a.title) + " [" + esc(a.visibility || "public") + "]</option>";
            })
            .join("")
        : '<option value="">Chưa có album</option>';
    }
    syncGrantScopeFields();
  }

  function renderThreads() {
    if (!threadsEl) return;
    if (!state.threads.length) {
      threadsEl.innerHTML = '<div class="admin-inbox-empty">Chưa có hội thoại nào trong bộ lọc này.</div>';
      return;
    }

    threadsEl.innerHTML = state.threads
      .map(function (th) {
        var active = th.id === state.activeThreadId;
        var unread = Number(th.unreadAdmin || 0);
        var kindBadge =
          th.kind === "event_support"
            ? '<span class="inbox-pill is-event">Hỏi sự kiện</span>'
            : '<span class="inbox-pill is-member">Thành viên</span>';
        var statusPill =
          th.status === "resolved"
            ? '<span class="inbox-pill is-done">Đã xong</span>'
            : th.assignedName
              ? '<span class="inbox-pill is-assigned">' + esc(th.assignedName) + "</span>"
              : "";
        return (
          '<button type="button" class="admin-thread-item' +
          (active ? " is-active" : "") +
          (unread > 0 ? " has-unread" : "") +
          '" data-admin-thread="' +
          esc(th.id) +
          '">' +
          '<div class="admin-thread-top"><strong>' +
          esc(th.memberName || th.guestName || "Khách tham dự") +
          "</strong>" +
          (unread > 0 ? '<span class="nav-badge">' + unread + "</span>" : "") +
          "</div>" +
          '<div class="admin-thread-badges">' +
          kindBadge +
          statusPill +
          "</div>" +
          (th.eventTitle ? '<div class="admin-thread-ev">' + esc(th.eventTitle) + "</div>" : "") +
          '<p class="admin-thread-preview">' +
          esc(th.lastMessagePreview || "Chưa có tin nhắn") +
          "</p>" +
          '<span class="admin-thread-time">' +
          esc(fmtTime(th.lastMessageAt)) +
          "</span>" +
          "</button>"
        );
      })
      .join("");
  }

  function renderMessages() {
    if (!msgsEl) return;
    if (!state.activeThread) {
      msgsEl.innerHTML = '<div class="admin-inbox-empty">Chọn một cuộc trò chuyện ở danh sách bên trái hoặc chọn "+ Nhắn thành viên...".</div>';
      return;
    }
    if (!state.messages.length) {
      msgsEl.innerHTML = '<div class="admin-inbox-empty">Hộp thoại mới — hãy gửi tin nhắn hoặc bấm "+ Trao quyền" ở trên.</div>';
      return;
    }

    msgsEl.innerHTML = state.messages
      .map(function (m) {
        var cls = "admin-msg";
        if (m.isInternal) cls += " is-internal";
        else if (m.senderType === "system") cls += " is-system";
        else if (m.senderType === "admin" || m.senderType === "companion") cls += " is-staff";
        else cls += " is-client";

        var metaPrefix = m.isInternal ? "Ghi chú nội bộ BTC · " : "";
        var cardHtml = "";
        if (m.msgKind === "capability_card" && m.payload) {
          var p = m.payload;
          var st = p.liveStatus || "active";
          var canRevoke = st === "active" || st === "pending_accept";
          var stLabel =
            st === "pending_accept"
              ? "Chờ xác nhận"
              : st === "active"
                ? "Đang hoạt động"
                : st === "revoked"
                  ? "Đã thu hồi"
                  : "Hết hạn";
          cardHtml =
            '<div class="admin-cap-card is-' +
            esc(st) +
            '">' +
            '<div class="admin-cap-kicker">THẺ QUYỀN · ' +
            esc(stLabel) +
            "</div>" +
            "<strong>" +
            esc(p.labelVi || p.capability) +
            (p.scopeTitle ? " — " + esc(p.scopeTitle) : "") +
            "</strong>" +
            (p.expiresAt ? '<div class="admin-cap-exp">Hạn: ' + esc(fmtTime(p.expiresAt)) + "</div>" : "") +
            (canRevoke
              ? '<div class="admin-cap-actions"><button type="button" class="btn btn--outline btn--sm" data-admin-revoke-cap="' +
                esc(p.capabilityId) +
                '">Thu hồi quyền</button></div>'
              : "") +
            "</div>";
        } else if (m.msgKind === "context_card" && m.payload) {
          cardHtml =
            '<div class="admin-ctx-card"><strong>' +
            esc(m.payload.title || "Ngữ cảnh đóng góp") +
            "</strong>" +
            (m.payload.excerpt ? "<p>" + esc(m.payload.excerpt) + "</p>" : "") +
            "</div>";
        }

        var richHtml = renderRichPayload(m);
        var bodyHtml = m.body ? '<div class="admin-msg-body">' + esc(m.body).replace(/\n/g, "<br>") + "</div>" : "";

        return (
          '<div class="' +
          cls +
          '">' +
          '<div class="admin-msg-meta">' +
          esc(metaPrefix + (m.senderName || "") + " · " + fmtTime(m.createdAt)) +
          "</div>" +
          cardHtml +
          bodyHtml +
          richHtml +
          "</div>"
        );
      })
      .join("");
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  function updateHeadForThread(th) {
    state.activeThread = th;
    if (!th) {
      if (titleEl) titleEl.textContent = "Chọn một hội thoại bên trái";
      if (metaEl) metaEl.textContent = "—";
      if (headActionsEl) headActionsEl.hidden = true;
      if (formEl) formEl.hidden = true;
      if (grantForm) grantForm.hidden = true;
      return;
    }
    if (titleEl) {
      titleEl.textContent =
        (th.memberName || th.guestName || "Khách tham dự") +
        (th.memberCode ? " (" + th.memberCode + ")" : "");
    }
    if (metaEl) {
      var parts = [];
      if (th.kind === "event_support" && th.eventTitle) parts.push("Sự kiện: " + th.eventTitle);
      if (th.contact) parts.push("Liên hệ: " + th.contact);
      if (th.assignedName) parts.push("Phụ trách: " + th.assignedName);
      metaEl.textContent = parts.join(" · ") || "Hội thoại trực tiếp";
    }
    if (headActionsEl) headActionsEl.hidden = false;
    if (toggleGrantBtn) toggleGrantBtn.hidden = !th.memberId;
    if (resolveBtn) {
      resolveBtn.textContent = th.status === "resolved" ? "Mở lại" : "Đánh dấu xong";
    }
    if (formEl) formEl.hidden = false;
  }

  function loadMessages(threadId, incremental) {
    if (!threadId) return;
    var url = "/api/chat/messages?perspective=admin&threadId=" + encodeURIComponent(threadId);
    if (incremental && state.lastCreatedAt) {
      url += "&since=" + encodeURIComponent(state.lastCreatedAt);
    }
    fetch(url, { credentials: "same-origin" })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (data) {
        if (!data || !data.ok) {
          if (!incremental && statusEl) {
            statusEl.textContent = (data && data.message) || "Không tải được nội dung hội thoại.";
          }
          return;
        }
        if (!incremental) {
          updateHeadForThread(data.thread);
          state.messages = data.messages || [];
          state.lastCreatedAt = state.messages.length ? state.messages[state.messages.length - 1].createdAt : "";
          renderMessages();
        } else if (Array.isArray(data.messages) && data.messages.length) {
          var seen = new Set(
            state.messages.map(function (x) {
              return x.id;
            })
          );
          var added = false;
          data.messages.forEach(function (m) {
            if (!seen.has(m.id)) {
              state.messages.push(m);
              state.lastCreatedAt = m.createdAt || state.lastCreatedAt;
              added = true;
            }
          });
          if (added) renderMessages();
        }
      })
      .catch(function () {
        if (!incremental && msgsEl) {
          msgsEl.innerHTML =
            '<div class="state-box"><h3>Không tải được tin nhắn</h3><p>Mất kết nối hoặc phiên làm việc tạm gián đoạn.</p><button class="btn btn--outline btn--sm" type="button" data-inbox-retry-msgs>Thử lại</button></div>';
          var retryBtn = msgsEl.querySelector("[data-inbox-retry-msgs]");
          if (retryBtn) {
            retryBtn.addEventListener("click", function () {
              loadMessages(threadId, false);
            });
          }
        }
      });
  }

  function loadInbox(selectThreadId) {
    var qs = new URLSearchParams({ scope: "admin" });
    if (state.filter === "event_support" || state.filter === "member_direct") {
      qs.set("kind", state.filter);
    } else if (state.filter === "open") {
      qs.set("status", "open");
    }

    return fetch("/api/chat/threads?" + qs.toString(), { credentials: "same-origin" })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (data) {
        if (!data || !data.ok) {
          throw new Error((data && data.message) || "Không tải được danh sách hộp thoại.");
        }
        state.threads = data.threads || [];
        if (data.grantOptions) {
          state.grantOptions = data.grantOptions;
          populateGrantDropdowns();
        }
        if (badgeEl) {
          var unread = Number(data.unreadTotal || 0);
          badgeEl.hidden = unread <= 0;
          badgeEl.textContent = String(unread);
        }
        if (linkedThread && !selectThreadId) {
          // Only select a conversation already returned by the authorized inbox.
          if (state.threads.some(function (thread) { return thread.id === linkedThread; })) {
            state.activeThreadId = linkedThread;
            if (inboxGrid) inboxGrid.classList.add("is-thread-open");
          }
          linkedThread = "";
        } else if (selectThreadId) {
          state.activeThreadId = selectThreadId;
        } else if (!state.activeThreadId && state.threads.length) {
          state.activeThreadId = state.threads[0].id;
        }
        renderThreads();
        if (state.activeThreadId) {
          loadMessages(state.activeThreadId, false);
        } else {
          updateHeadForThread(null);
          renderMessages();
        }
      })
      .catch(function (err) {
        if (threadsEl) {
          threadsEl.innerHTML =
            '<div class="state-box"><h3>Không tải được Hộp thoại</h3><p>' +
            esc((err && err.message) || "Vui lòng kiểm tra kết nối và thử lại.") +
            '</p><button class="btn btn--outline btn--sm" type="button" data-inbox-retry>Thử lại</button></div>';
          var retryBtn = threadsEl.querySelector("[data-inbox-retry]");
          if (retryBtn) {
            retryBtn.addEventListener("click", function () {
              loadInbox(selectThreadId);
            });
          }
        }
      });
  }

  function openMemberDirectThread(memberId, contextCard) {
    if (!memberId) return;
    fetch("/api/chat/threads", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "member_direct",
        memberId: memberId,
        contextCard: contextCard || undefined,
      }),
    })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (data) {
        if (data && data.ok && data.thread) {
          state.filter = "all";
          if (inboxGrid) inboxGrid.classList.add("is-thread-open");
          loadInbox(data.thread.id);
        } else if (statusEl) {
          statusEl.textContent = (data && data.message) || "Không mở được hội thoại trực tiếp.";
        }
      })
      .catch(function () {
        if (statusEl) {
          statusEl.textContent = "Không mở được hội thoại trực tiếp. Vui lòng thử lại.";
        }
      });
  }

  if (backBtn) {
    backBtn.addEventListener("click", function () {
      if (inboxGrid) inboxGrid.classList.remove("is-thread-open");
    });
  }

  panel.addEventListener("click", function (e) {
    var filterBtn = e.target.closest("[data-inbox-filter]");
    if (filterBtn) {
      state.filter = filterBtn.getAttribute("data-inbox-filter") || "all";
      panel.querySelectorAll("[data-inbox-filter]").forEach(function (b) {
        b.classList.toggle("is-active", b === filterBtn);
      });
      if (inboxGrid) inboxGrid.classList.remove("is-thread-open");
      loadInbox();
      return;
    }

    var thBtn = e.target.closest("[data-admin-thread]");
    if (thBtn) {
      state.activeThreadId = thBtn.getAttribute("data-admin-thread") || "";
      state.lastCreatedAt = "";
      clearPending();
      if (grantForm) grantForm.hidden = true;
      if (inboxGrid) inboxGrid.classList.add("is-thread-open");
      renderThreads();
      loadMessages(state.activeThreadId, false);
      return;
    }

    var revokeBtn = e.target.closest("[data-admin-revoke-cap]");
    if (revokeBtn) {
      var capId = revokeBtn.getAttribute("data-admin-revoke-cap");
      revokeBtn.disabled = true;
      fetch("/api/chat/capabilities", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "revoke", capabilityId: capId }),
      })
        .then(function () {
          loadMessages(state.activeThreadId, false);
        })
        .finally(function () {
          revokeBtn.disabled = false;
        });
    }
  });

  if (refreshBtn) refreshBtn.addEventListener("click", function () { loadInbox(state.activeThreadId); });

  if (startMemberSel) {
    startMemberSel.addEventListener("change", function () {
      var id = startMemberSel.value;
      if (!id) return;
      startMemberSel.value = "";
      openMemberDirectThread(id);
    });
  }

  if (toggleGrantBtn && grantForm) {
    toggleGrantBtn.addEventListener("click", function () {
      grantForm.hidden = !grantForm.hidden;
      if (grantStatusEl) grantStatusEl.textContent = "";
      syncGrantScopeFields();
    });
  }
  if (closeGrantBtn && grantForm) {
    closeGrantBtn.addEventListener("click", function () {
      grantForm.hidden = true;
    });
  }
  if (capSelect) {
    capSelect.addEventListener("change", syncGrantScopeFields);
  }

  if (claimBtn) {
    claimBtn.addEventListener("click", function () {
      if (!state.activeThreadId) return;
      fetch("/api/chat/threads", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId: state.activeThreadId, claim: true }),
      }).then(function () {
        loadInbox(state.activeThreadId);
      });
    });
  }

  if (resolveBtn) {
    resolveBtn.addEventListener("click", function () {
      if (!state.activeThreadId || !state.activeThread) return;
      var nextStatus = state.activeThread.status === "resolved" ? "open" : "resolved";
      fetch("/api/chat/threads", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId: state.activeThreadId, status: nextStatus }),
      }).then(function () {
        loadInbox(state.activeThreadId);
      });
    });
  }

  if (grantForm) {
    grantForm.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!state.activeThread || !state.activeThread.memberId) {
        if (grantStatusEl) grantStatusEl.textContent = "Chỉ trao quyền được cho tài khoản đã là Thành viên.";
        return;
      }
      var capability = capSelect ? capSelect.value : "event.companion";
      var scopeId =
        capability === "album.view_private"
          ? albumSelect
            ? albumSelect.value
            : ""
          : capability === "media.portal"
            ? ""
            : eventSelect
              ? eventSelect.value
              : "";

      if (submitGrantBtn) submitGrantBtn.disabled = true;
      if (grantStatusEl) grantStatusEl.textContent = "Đang gửi thẻ trao quyền...";

      fetch("/api/chat/capabilities", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "grant",
          memberId: state.activeThread.memberId,
          threadId: state.activeThread.id,
          capability: capability,
          scopeId: scopeId,
          ttlHours: ttlInput && ttlInput.value ? Number(ttlInput.value) : 0,
          note: noteInput ? noteInput.value.trim() : "",
        }),
      })
        .then(function (r) {
          return r.json();
        })
        .then(function (data) {
          if (!data || !data.ok) {
            if (grantStatusEl) grantStatusEl.textContent = (data && data.message) || "Không trao được quyền.";
            return;
          }
          if (noteInput) noteInput.value = "";
          if (ttlInput) ttlInput.value = "";
          grantForm.hidden = true;
          loadMessages(state.activeThreadId, false);
        })
        .finally(function () {
          if (submitGrantBtn) submitGrantBtn.disabled = false;
        });
    });
  }

  if (pendingBar) {
    pendingBar.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("[data-admin-clear]") : null;
      if (!btn) return;
      if (btn.getAttribute("data-admin-clear") === "photo") {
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
      if (statusEl) statusEl.textContent = "Đang nén và tải ảnh...";
      compressChatImage(file)
        .then(function (packed) {
          var fd = new FormData();
          fd.append("file", packed.blob, "chat-photo.jpg");
          fd.append("threadId", state.activeThreadId);
          fd.append("perspective", "admin");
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
                if (statusEl) statusEl.textContent = (res.data && res.data.message) || "Không tải được ảnh.";
                return;
              }
              if (state.pendingAttachment && state.pendingAttachment.previewUrl) {
                try {
                  URL.revokeObjectURL(state.pendingAttachment.previewUrl);
                } catch {}
              }
              state.pendingAttachment = Object.assign({}, res.data.attachment, { previewUrl: res.previewUrl });
              renderPendingBar();
              if (statusEl) statusEl.textContent = "Đã gắn ảnh — bấm Gửi.";
            });
        })
        .catch(function () {
          if (statusEl) statusEl.textContent = "Không đọc được tệp ảnh.";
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
        if (statusEl) statusEl.textContent = "Trình duyệt không hỗ trợ định vị.";
        return;
      }
      state.locating = true;
      locBtn.disabled = true;
      if (statusEl) statusEl.textContent = "Đang lấy vị trí...";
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
          if (statusEl) statusEl.textContent = "Đã gắn vị trí — bấm Gửi.";
        },
        function () {
          state.locating = false;
          locBtn.disabled = false;
          if (statusEl) statusEl.textContent = "Không lấy được vị trí (chưa cấp quyền hoặc yếu sóng GPS).";
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
      );
    });
  }

  if (inputEl) {
    var autoResizeAdmin = function () {
      inputEl.style.height = "auto";
      inputEl.style.height = Math.min(112, Math.max(24, inputEl.scrollHeight)) + "px";
    };
    inputEl.addEventListener("input", autoResizeAdmin);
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
      if (statusEl) statusEl.textContent = "Đang gửi...";

      fetch("/api/chat/messages", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          threadId: state.activeThreadId,
          perspective: "admin",
          body: body,
          attachmentId: attachmentId || undefined,
          location: location || undefined,
          isInternal: Boolean(internalCb && internalCb.checked),
        }),
      })
        .then(function (r) {
          return r.json();
        })
        .then(function (data) {
          if (!data || !data.ok) {
            if (statusEl) statusEl.textContent = (data && data.message) || "Không gửi được tin nhắn.";
            return;
          }
          if (inputEl) inputEl.value = "";
          if (internalCb) internalCb.checked = false;
          clearPending();
          if (statusEl) statusEl.textContent = "";
          if (data.message) {
            state.messages.push(data.message);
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
    state.pollTimer = setInterval(function () {
      if (document.hidden || panel.hidden) return;
      if (state.activeThreadId) loadMessages(state.activeThreadId, true);
    }, 4500);
  }

  function stopPoll() {
    if (state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
  }

  window.__holariseAdminDesk = {
    open: function () {
      loadInbox(state.activeThreadId);
      startPoll();
    },
    pause: stopPoll,
    openMemberThread: openMemberDirectThread,
  };
})();
