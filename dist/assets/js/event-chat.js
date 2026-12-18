/**
 * HolaRise Lazy-Loaded Event Companion Chat Drawer
 * Loaded on-demand ONLY when a visitor clicks [data-open-event-chat] on /su-kien/* or /en/events/*.
 * Zero initial JS overhead on Zalo In-App WebView.
 */
(function () {
  "use strict";

  var isEn = document.documentElement.lang === "en" || document.documentElement.getAttribute("data-lang") === "en";
  function t(vi, en) {
    return isEn ? en : vi;
  }

  var dlg = document.getElementById("event-companion-chat-dialog");
  if (!dlg) return;

  var titleEl = document.getElementById("evchat-heading");
  var subEl = document.getElementById("evchat-sub");
  var zaloLink = document.getElementById("evchat-zalo-escape");
  var msgsEl = document.getElementById("evchat-messages");
  var formEl = document.getElementById("evchat-form");
  var guestFieldsEl = document.getElementById("evchat-guest-fields");
  var guestNameInput = document.getElementById("evchat-guest-name");
  var guestContactInput = document.getElementById("evchat-guest-contact");
  var msgInput = document.getElementById("evchat-input");
  var sendBtn = document.getElementById("evchat-send-btn");
  var statusEl = document.getElementById("evchat-status");
  var photoBtn = document.getElementById("evchat-photo-btn");
  var photoInput = document.getElementById("evchat-photo-input");
  var locBtn = document.getElementById("evchat-loc-btn");
  var pendingBar = document.getElementById("evchat-pending-bar");

  var state = {
    eventId: "",
    eventTitle: "",
    zaloGroup: "",
    companionNames: "",
    isMember: false,
    memberName: "",
    threadId: "",
    lastCreatedAt: "",
    messages: [],
    pollTimer: null,
    sending: false,
    uploadingPhoto: false,
    locating: false,
    pendingAttachment: null,
    pendingLocation: null,
  };

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatTime(iso) {
    if (!iso) return "";
    var dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return "";
    return dt.toLocaleTimeString(isEn ? "en-GB" : "vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function autoResizeInput() {
    if (!msgInput) return;
    msgInput.style.height = "auto";
    msgInput.style.height = Math.min(112, Math.max(24, msgInput.scrollHeight)) + "px";
  }

  function scrollMessagesToBottom() {
    if (!msgsEl) return;
    requestAnimationFrame(function () {
      msgsEl.scrollTop = msgsEl.scrollHeight;
    });
  }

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
    if (p.attachment && p.attachment.url) {
      var rawUrl = String(p.attachment.url);
      if (rawUrl.indexOf("/api/chat/attachment/") === 0 || rawUrl.indexOf("blob:") === 0) {
        var safeUrl = esc(rawUrl);
        html +=
          '<a class="chat-att-link" href="' +
          safeUrl +
          '" target="_blank" rel="noopener noreferrer">' +
          '<img class="chat-att-img" src="' +
          safeUrl +
          '" alt="' +
          esc(t("Ảnh đính kèm trong hội thoại", "Chat photo attachment")) +
          '" loading="lazy"></a>';
      }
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
          '<button type="button" class="chat-pending-remove" data-clear-pending="photo" aria-label="' +
          esc(t("Gỡ ảnh", "Remove photo")) +
          '">×</button></span>'
      );
    }
    if (state.pendingLocation) {
      var acc = Number(state.pendingLocation.accuracy || 0);
      chips.push(
        '<span class="chat-pending-chip">' +
          "<span>" +
          esc(
            t(
              "Vị trí đã gắn" + (acc > 0 ? " (~" + acc + "m)" : ""),
              "Location attached" + (acc > 0 ? " (~" + acc + "m)" : "")
            )
          ) +
          "</span>" +
          '<button type="button" class="chat-pending-remove" data-clear-pending="location" aria-label="' +
          esc(t("Gỡ vị trí", "Remove location")) +
          '">×</button></span>'
      );
    }
    if (!chips.length) {
      pendingBar.innerHTML = "";
      pendingBar.hidden = true;
    } else {
      pendingBar.innerHTML = chips.join("");
      pendingBar.hidden = false;
    }
    if (photoBtn) photoBtn.classList.toggle("is-active", Boolean(state.pendingAttachment));
    if (locBtn) locBtn.classList.toggle("is-active", Boolean(state.pendingLocation));
  }

  function setStatusMessage(text, withZaloFallback) {
    if (!statusEl) return;
    if (withZaloFallback && state.zaloGroup) {
      statusEl.innerHTML =
        esc(text) +
        ' <a class="evchat-status-link" href="' +
        esc(state.zaloGroup) +
        '" target="_blank" rel="noopener noreferrer">' +
        esc(t("Mở Nhóm Zalo buổi gặp ↗", "Open Gathering Zalo Group ↗")) +
        "</a>";
    } else {
      statusEl.textContent = text || "";
    }
  }

  function prefillGuestFromDraft() {
    try {
      var raw = localStorage.getItem("holarise_form_draft_quick-register");
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (guestNameInput && !guestNameInput.value && parsed && parsed.full_name) {
        guestNameInput.value = String(parsed.full_name).slice(0, 80);
      }
      if (guestContactInput && !guestContactInput.value && parsed && (parsed.phone || parsed.email)) {
        guestContactInput.value = String(parsed.phone || parsed.email).slice(0, 120);
      }
    } catch {
      // Ignore storage errors in restricted WebViews
    }
  }

  function renderMessages() {
    if (!msgsEl) return;
    if (!state.messages.length) {
      var starters = isEn
        ? ["Coming solo for the first time", "Where can I park?", "I am arriving now"]
        : ["Mình đi một mình lần đầu", "Gửi xe ở đâu tiện nhất?", "Mình đang tới gần điểm hẹn"];
      msgsEl.innerHTML =
        '<div class="evchat-empty">' +
        esc(
          t(
            "Bạn cứ hỏi thoải mái về đường đi, chỗ gửi xe, hoặc chụp góc đường / gửi vị trí đang đứng — người đón bạn sẽ hỗ trợ ngay.",
            "Ask about directions, parking, or share a quick street photo or location pin — your welcoming host will help right here."
          )
        ) +
        '<div class="evchat-quick-chips">' +
        starters
          .map(function (q) {
            return '<button type="button" class="evchat-quick-chip" data-evchat-starter="' + esc(q) + '">' + esc(q) + "</button>";
          })
          .join("") +
        "</div></div>";
      return;
    }

    var prevKey = "";
    msgsEl.innerHTML = state.messages
      .map(function (m) {
        var isSys = m.senderType === "system";
        var isMine = m.senderType === "guest" || m.senderType === "member";
        var sideCls = isSys ? "is-system" : isMine ? "is-mine" : "is-staff";
        var senderKey = isSys ? "sys" : sideCls + ":" + String(m.senderName || "");
        var isGrouped = senderKey === prevKey;
        prevKey = senderKey;

        var labelHtml =
          isSys || isGrouped
            ? ""
            : '<div class="evchat-sender-label">' + esc(m.senderName || (isMine ? t("Bạn", "You") : t("Người đón bạn", "Host"))) + "</div>";
        var bodyHtml = m.body ? '<div class="evchat-body">' + esc(m.body).replace(/\n/g, "<br>") + "</div>" : "";
        var richHtml = renderRichPayload(m);
        var timeHtml = isSys
          ? ""
          : '<div class="evchat-time">' +
            esc(m._optimistic ? t("Đang gửi...", "Sending...") : formatTime(m.createdAt)) +
            "</div>";

        return (
          '<div class="evchat-msg-row ' +
          sideCls +
          (isGrouped ? " is-grouped" : "") +
          '">' +
          labelHtml +
          '<div class="evchat-bubble ' +
          sideCls +
          (m._optimistic ? " is-sending" : "") +
          '">' +
          bodyHtml +
          richHtml +
          timeHtml +
          "</div></div>"
        );
      })
      .join("");

    msgsEl.querySelectorAll("img.chat-att-img").forEach(function (img) {
      if (!img.complete) {
        img.addEventListener("load", scrollMessagesToBottom, { once: true });
      }
    });
    scrollMessagesToBottom();
  }

  function stopPolling() {
    if (state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
  }

  function startPolling() {
    stopPolling();
    if (!state.threadId || !dlg.open) return;
    state.pollTimer = setInterval(function () {
      if (document.hidden || !dlg.open || !state.threadId) return;
      pollNewMessages();
    }, 4000);
  }

  function pollNewMessages() {
    if (!state.threadId) return;
    var url = "/api/chat/messages?perspective=client&threadId=" + encodeURIComponent(state.threadId);
    if (state.lastCreatedAt) {
      url += "&since=" + encodeURIComponent(state.lastCreatedAt);
    }
    fetch(url, { credentials: "same-origin" })
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (data) {
        if (!data || !data.ok || !Array.isArray(data.messages) || !data.messages.length) return;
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
      })
      .catch(function () {});
  }

  function loadInitialThread() {
    setStatusMessage("");
    clearPending();
    msgsEl.innerHTML = '<div class="evchat-empty">' + esc(t("Đang mở hộp thoại...", "Opening conversation...")) + "</div>";

    fetch("/api/chat/threads?scope=event&eventId=" + encodeURIComponent(state.eventId), {
      credentials: "same-origin",
    })
      .then(function (r) {
        return r.json();
      })
      .then(function (data) {
        if (!data || !data.ok) {
          msgsEl.innerHTML = '<div class="evchat-empty">' + esc(t("Chưa thể tải hộp thoại lúc này.", "Could not load conversation.")) + "</div>";
          return;
        }
        state.isMember = Boolean(data.isMember);
        state.memberName = data.memberName || "";
        if (guestFieldsEl) {
          guestFieldsEl.hidden = state.isMember || Boolean(data.thread);
        }
        if (!state.isMember) prefillGuestFromDraft();

        if (data.thread && data.thread.id) {
          state.threadId = data.thread.id;
          return fetch("/api/chat/messages?perspective=client&threadId=" + encodeURIComponent(state.threadId), {
            credentials: "same-origin",
          })
            .then(function (r) {
              return r.json();
            })
            .then(function (msgData) {
              state.messages = (msgData && msgData.messages) || [];
              state.lastCreatedAt = state.messages.length
                ? state.messages[state.messages.length - 1].createdAt
                : "";
              renderMessages();
              startPolling();
            });
        }

        state.threadId = "";
        state.messages = [];
        state.lastCreatedAt = "";
        renderMessages();
      })
      .catch(function () {
        msgsEl.innerHTML = '<div class="evchat-empty">' + esc(t("Chưa tải được cuộc trò chuyện. Bạn hãy thử mở lại.", "Could not load the conversation. Please reopen it to try again.")) + "</div>";
      });
  }

  function openEventChat(triggerBtn) {
    state.eventId = (triggerBtn && triggerBtn.getAttribute("data-event-id")) || "";
    state.eventTitle = (triggerBtn && triggerBtn.getAttribute("data-event-title")) || "";
    state.zaloGroup = (triggerBtn && triggerBtn.getAttribute("data-zalo-group")) || "";
    state.companionNames = (triggerBtn && triggerBtn.getAttribute("data-companion-names")) || "";

    if (titleEl) {
      titleEl.textContent = state.eventTitle || t("Hỏi nhanh trước buổi gặp", "Ask before the gathering");
    }
    if (zaloLink) {
      zaloLink.hidden = !state.zaloGroup;
      if (zaloLink.hidden) zaloLink.removeAttribute("href");
      else zaloLink.href = state.zaloGroup;
    }
    if (subEl) {
      var hostText = state.companionNames
        ? t("Người đón: " + state.companionNames, "Host: " + state.companionNames)
        : t("Ban Điều phối HolaRise", "HolaRise Coordinator");
      subEl.textContent = hostText;
      subEl.title = hostText;
    }

    if (typeof dlg.showModal === "function" && !dlg.open) {
      dlg.showModal();
    }
    autoResizeInput();
    loadInitialThread();
  }

  if (msgsEl) {
    msgsEl.addEventListener("click", function (e) {
      var chip = e.target && e.target.closest ? e.target.closest("[data-evchat-starter]") : null;
      if (!chip || !msgInput) return;
      msgInput.value = chip.getAttribute("data-evchat-starter") || "";
      autoResizeInput();
      msgInput.focus();
    });
  }

  if (msgInput) {
    msgInput.addEventListener("input", autoResizeInput);
    msgInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        if (formEl) {
          if (typeof formEl.requestSubmit === "function") formEl.requestSubmit();
          else formEl.dispatchEvent(new Event("submit", { cancelable: true }));
        }
      }
    });
  }

  if (pendingBar) {
    pendingBar.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("[data-clear-pending]") : null;
      if (!btn) return;
      var kind = btn.getAttribute("data-clear-pending");
      if (kind === "photo") {
        if (state.pendingAttachment && state.pendingAttachment.previewUrl) {
          try {
            URL.revokeObjectURL(state.pendingAttachment.previewUrl);
          } catch {}
        }
        state.pendingAttachment = null;
        if (photoInput) photoInput.value = "";
      } else if (kind === "location") {
        state.pendingLocation = null;
      }
      renderPendingBar();
    });
  }

  if (photoBtn && photoInput) {
    photoBtn.addEventListener("click", function () {
      if (state.uploadingPhoto || state.sending) return;
      photoInput.click();
    });

    photoInput.addEventListener("change", function () {
      var file = photoInput.files && photoInput.files[0];
      if (!file) return;
      state.uploadingPhoto = true;
      photoBtn.disabled = true;
      setStatusMessage(t("Đang nén và tải ảnh lên...", "Compressing and uploading photo..."));

      compressChatImage(file)
        .then(function (packed) {
          var fd = new FormData();
          fd.append("file", packed.blob, "chat-photo.jpg");
          fd.append("perspective", "client");
          if (state.threadId) fd.append("threadId", state.threadId);
          if (packed.width) fd.append("width", String(packed.width));
          if (packed.height) fd.append("height", String(packed.height));

          var previewUrl = URL.createObjectURL(packed.blob);
          return fetch("/api/chat/attachment", {
            method: "POST",
            credentials: "same-origin",
            body: fd,
          })
            .then(function (r) {
              return r.json().then(function (data) {
                return { ok: r.ok, data: data, previewUrl: previewUrl };
              });
            })
            .then(function (res) {
              if (!res.ok || !res.data || !res.data.ok || !res.data.attachment) {
                try {
                  URL.revokeObjectURL(res.previewUrl);
                } catch {}
                setStatusMessage(
                  (res.data && res.data.message) || t("Không tải được ảnh, vui lòng thử ảnh khác.", "Could not upload photo."),
                  true
                );
                return;
              }
              if (state.pendingAttachment && state.pendingAttachment.previewUrl) {
                try {
                  URL.revokeObjectURL(state.pendingAttachment.previewUrl);
                } catch {}
              }
              state.pendingAttachment = Object.assign({}, res.data.attachment, { previewUrl: res.previewUrl });
              renderPendingBar();
              setStatusMessage(t("Đã gắn ảnh — bấm Gửi để gửi ngay.", "Photo attached — tap Send."));
              if (msgInput) msgInput.focus();
            });
        })
        .catch(function () {
          setStatusMessage(t("Không đọc được tệp ảnh này, vui lòng chọn ảnh JPG/PNG.", "Could not read this image file."));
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
      if (state.locating || state.sending) return;
      if (!navigator.geolocation) {
        setStatusMessage(
          t("Trình duyệt không hỗ trợ định vị. Bạn có thể gửi ảnh góc đường hoặc mở ", "Location is unavailable in this browser. Share a street photo or open "),
          true
        );
        return;
      }
      state.locating = true;
      locBtn.disabled = true;
      setStatusMessage(t("Đang lấy vị trí hiện tại...", "Getting your current location..."));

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
          setStatusMessage(t("Đã gắn vị trí — bấm Gửi để chia sẻ với người đón.", "Location ready — tap Send."));
        },
        function (err) {
          state.locating = false;
          locBtn.disabled = false;
          var denied = err && err.code === 1;
          setStatusMessage(
            denied
              ? t(
                  "Trình duyệt chưa cấp quyền vị trí. Bạn có thể chụp ảnh góc đường hoặc gửi định vị qua ",
                  "Location permission was blocked. Share a quick photo or send your pin via "
                )
              : t(
                  "Chưa bắt được tín hiệu GPS. Bạn có thể thử lại, chụp ảnh góc đường hoặc mở ",
                  "Could not get GPS signal. Retry, share a photo, or open "
                ),
            true
          );
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
      );
    });
  }

  if (formEl) {
    formEl.addEventListener("submit", function (e) {
      e.preventDefault();
      if (state.sending || state.uploadingPhoto) return;
      var body = String((msgInput && msgInput.value) || "").trim();
      var pendingAtt = state.pendingAttachment;
      var attachmentId = pendingAtt ? pendingAtt.id : "";
      var location = state.pendingLocation || null;

      if (!body && !attachmentId && !location) {
        setStatusMessage(t("Vui lòng nhập nội dung, chọn ảnh hoặc gắn vị trí.", "Please enter a message, attach a photo, or share your location."));
        return;
      }

      var tempId = "opt_" + Date.now();
      var optimisticMsg = {
        id: tempId,
        senderType: state.isMember ? "member" : "guest",
        senderName: state.memberName || (guestNameInput && guestNameInput.value.trim()) || t("Bạn", "You"),
        body: body,
        payload: {
          attachment: pendingAtt ? { type: "image", url: pendingAtt.previewUrl || pendingAtt.url } : undefined,
          location: location || undefined,
        },
        createdAt: new Date().toISOString(),
        _optimistic: true,
      };

      state.sending = true;
      if (sendBtn) sendBtn.disabled = true;
      if (msgInput) {
        msgInput.value = "";
        autoResizeInput();
      }
      setStatusMessage("");
      state.messages.push(optimisticMsg);
      renderMessages();

      var endpoint = state.threadId ? "/api/chat/messages" : "/api/chat/threads";
      var payload = state.threadId
        ? {
            threadId: state.threadId,
            perspective: "client",
            body: body,
            attachmentId: attachmentId || undefined,
            location: location || undefined,
          }
        : {
            kind: "event_support",
            eventId: state.eventId,
            body: body,
            attachmentId: attachmentId || undefined,
            location: location || undefined,
            guestName: guestNameInput ? guestNameInput.value.trim() : "",
            guestContact: guestContactInput ? guestContactInput.value.trim() : "",
          };

      fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
        .then(function (r) {
          return r.json().then(function (data) {
            return { ok: r.ok, data: data };
          });
        })
        .then(function (res) {
          state.messages = state.messages.filter(function (x) {
            return x.id !== tempId;
          });
          if (!res.ok || !res.data || !res.data.ok) {
            if (msgInput && body) {
              msgInput.value = body;
              autoResizeInput();
            }
            renderMessages();
            setStatusMessage(
              (res.data && res.data.message) || t("Không gửi được tin nhắn, vui lòng thử lại.", "Could not send message.")
            );
            return;
          }
          clearPending();
          setStatusMessage("");
          if (res.data.thread && res.data.thread.id) {
            state.threadId = res.data.thread.id;
            if (guestFieldsEl) guestFieldsEl.hidden = true;
          }
          if (res.data.message) {
            state.messages.push(res.data.message);
            state.lastCreatedAt = res.data.message.createdAt || state.lastCreatedAt;
          }
          renderMessages();
          startPolling();
        })
        .catch(function () {
          state.messages = state.messages.filter(function (x) {
            return x.id !== tempId;
          });
          if (msgInput && body) {
            msgInput.value = body;
            autoResizeInput();
          }
          renderMessages();
          setStatusMessage(t("Mất kết nối tạm thời, vui lòng thử lại.", "Network error, please retry."));
        })
        .finally(function () {
          state.sending = false;
          if (sendBtn) sendBtn.disabled = false;
        });
    });
  }

  dlg.addEventListener("close", function () {
    stopPolling();
    clearPending();
  });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && dlg.open && state.threadId) {
      pollNewMessages();
    }
  });

  window.__holariseOpenEventChat = openEventChat;
})();
