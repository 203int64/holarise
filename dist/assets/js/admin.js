/**
 * HolaRise CMS Admin Application (v2 — Unified Sole-Admin Console)
 * Vanilla ES6+, zero external dependencies, mobile-first.
 * Consolidates all CRUD, overview dashboard, 1-tap check-in, markdown live preview,
 * optional canvas cropper, Passkey setup, and accessible native <dialog> workflows.
 */
(function () {
  "use strict";

  const mediaPath = document.getElementById("auth-handoff-link").pathname;
  const SITE_ORIGIN = "https://holarise.org";

  const state = {
    user: null,
    googleEnabled: false,
    activeTab: "overview",
    setSubtab: "visuals",
    overview: null,
    regFilter: { scope: "event", eventId: "", status: "active", q: "" },
    regSeq: 0,
    regEvent: null,
    regTotal: 0,
    registrations: [],
    events: [],
    eventFilter: "all",
    eventSearch: "",
    posts: [],
    postFilter: "all",
    postSearch: "",
    reflections: [],
    refStatus: "pending",
    pendingRefsCount: 0,
    newFeedbacksCount: 0,
    feedbacks: [],
    fbFilter: { status: "", sourceKind: "", eventId: "", category: "" },
    members: [],
    memberSearch: "",
    memberFilter: "all",
    memberDeptFilter: "",
    partners: [],
    users: [],
    visuals: {},
    slugTouched: false,
    m360: { memberId: "", tab: "journey", data: null, seq: 0 },
    evCmd: { eventId: "", tab: "attendees", search: "", data: null, crewData: null, editingCrewId: "", quickMember: null, showPostTabs: false, seq: 0, crewSeq: 0 },
  };

  const TAB_TITLES = {
    "ngv-home": "Không gian NGV",
    overview: "Tổng quan",
    tasks: "Kế hoạch & Việc",
    registrations: "Đón khách",
    proposals: "Đề xuất hợp tác",
    events: "Lịch sự kiện",
    posts: "Bài viết",
    inbox: "Hộp thoại & Trao quyền",
    reflections: "Lưu bút & Cảm nhận",
    members: "Thành viên & Thẻ NGV",
    feedbacks: "Góp ý & Báo lỗi",
    analytics: "Phân tích & SEO",
    settings: "Cài đặt Hệ thống",
  };

  const TAB_GROUPS = {
    "ngv-home": "Không gian NGV",
    overview: "Điều phối chung",
    tasks: "Điều phối chung",
    events: "Sự kiện & Đón khách",
    registrations: "Sự kiện & Đón khách",
    proposals: "Sự kiện & Đón khách",
    inbox: "Sự kiện & Đón khách",
    feedbacks: "Sự kiện & Đón khách",
    posts: "Nội dung & Kho ảnh",
    reflections: "Nội dung & Kho ảnh",
    members: "Thành viên & Hệ thống",
    analytics: "Thành viên & Hệ thống",
    settings: "Thành viên & Hệ thống",
  };

  const VISUAL_SLOTS = window.riseVisualSlots || [
    { key: "hero", label: "Ảnh Hero Trang chủ", fallback: "/assets/images/hero-holarise-binh-minh.webp" },
    { key: "about", label: "Ảnh Trang Về HolaRise", fallback: "/assets/images/hero-holarise-binh-minh.webp" },
    { key: "holaheart", label: "Ảnh Đại diện HolaHeart", fallback: "/assets/images/events/holaheart-2026-11-15/07-speaker-sharing.jpg" },
    { key: "holagreen", label: "Ảnh Đại diện HolaGreen", fallback: "/assets/images/illustrations/holagreen/G03.jpg" },
    { key: "holaconnect", label: "Ảnh Đại diện HolaConnect", fallback: "/assets/images/events/holaconnect-nui-luot.webp" },
  ];

  const PILLAR_LABEL = {
    holaheart: "HolaHeart",
    holagreen: "HolaGreen",
    holaconnect: "HolaConnect",
  };

  const REG_STATUS_LABEL = {
    new: "Mới nhận",
    contacted: "Đã liên hệ",
    attended: "Đã có mặt",
    cancelled: "Đã hủy",
  };

  const SYNC_STATUS_LABEL = {
    synced: "Đã đồng bộ Sheet",
    pending: "Đang đồng bộ",
    failed: "Lỗi đồng bộ",
    skipped: "Chưa nối Sheet",
  };

  const VISIBILITY_LABEL = {
    public: "Công khai",
    members_only: "Chỉ Thành viên",
    attendees_only: "Người đã dự & được cấp",
    private: "Riêng tư (chỉ người được cấp)",
  };

  const STAGE_LABEL = {
    auto: "Tự động theo ngày",
    invite: "Ép giữ Thư mời",
    memory: "Ép Sân khấu Kỷ niệm",
  };

  const FB_CAT_LABEL = {
    "cai-thien": "Cần cải thiện",
    "dong-vien": "Lời động viên",
    "de-xuat": "Đề xuất mới",
    khac: "Khác",
  };

  const FB_SOURCE_LABEL = {
    site: "Góp ý trên web",
    bug: "Báo lỗi kỹ thuật",
    event: "Sau sự kiện",
  };

  const FB_STATUS_LABEL = {
    new: "Mới",
    read: "Đã đọc",
    resolved: "Đã xử lý",
  };

  const EVENT_PRESETS = {
    holaheart: {
      type: "HolaHeart · Giá trị sống",
      time: "19:15 – 21:15",
      location: "Quán Cafe Mây Lang Thang, Hòa Lạc",
      fee: "Miễn phí tham dự · Tự túc đồ uống",
      seats: "Mở đăng ký · 30 chỗ",
      seatCapacity: 30,
      image: "/assets/images/events/holaheart-2026-11-15/06-group-dialogue.jpg",
      filters: ["biet-on", "tu-te"],
    },
    holagreen: {
      type: "HolaGreen · Sinh thái",
      time: "07:00 – 09:00",
      location: "",
      fee: "Miễn phí",
      seats: "Mở đăng ký · 25 chỗ",
      seatCapacity: 25,
      image: "/assets/images/illustrations/holagreen/G03.jpg",
      filters: ["sach"],
    },
    holaconnect: {
      type: "HolaConnect · Kết bạn ngoài trời",
      time: "14:30 – 17:30",
      location: "Hòa Lạc – Xuân Mai",
      fee: "Miễn phí",
      seats: "Mở đăng ký · 25 chỗ",
      seatCapacity: 25,
      image: "/assets/images/events/holaconnect-nui-luot.webp",
      filters: ["se-chia", "tu-te"],
    },
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#x27;");
  }

  function slugifyVi(input) {
    return String(input || "")
      .trim()
      .replace(/[đĐ]/g, "d")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 96);
  }

  function formatVnDateTime(iso) {
    if (!iso) return "—";
    try {
      return new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  function formatKb(bytes) {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  function toast(message, kind = "default") {
    const stack = $("#toast-stack");
    if (!stack) return;
    const el = document.createElement("div");
    el.className = "toast" + (kind === "error" ? " toast--error" : kind === "success" ? " toast--success" : "");
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  function showAlert(el, msg, isSuccess = false) {
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = "";
      return;
    }
    el.hidden = false;
    el.className = "form-alert " + (isSuccess ? "is-success" : "is-error");
    el.textContent = msg;
  }

  function formatApiError(err) {
    const base = (err && err.message) || "Đã xảy ra lỗi không xác định.";
    if (err && err.fields && typeof err.fields === "object") {
      const details = Object.values(err.fields).filter(Boolean);
      if (details.length) return `${base} ${details.join(" ")}`;
    }
    return base;
  }

  async function copyText(text, successMsg = "Đã sao chép vào bộ nhớ tạm.") {
    try {
      await navigator.clipboard.writeText(text);
      toast(successMsg, "success");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      toast(successMsg, "success");
    }
  }

  async function api(url, opts = {}) {
    const headers = { Accept: "application/json", ...(opts.headers || {}) };
    let body = opts.body;
    if (body !== undefined && !(body instanceof FormData) && !(body instanceof Blob) && typeof body !== "string") {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(body);
    }
    const res = await fetch(url, {
      method: opts.method || "GET",
      headers,
      body,
      credentials: "same-origin",
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && !url.startsWith("/api/auth/")) {
      state.user = null;
      showAuthScreen({ initialized: true });
      throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
    }
    if (!res.ok || data.ok === false) {
      const msg = (data && data.error && data.error.message) || data?.message || `Lỗi máy chủ (HTTP ${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      err.code = data?.error?.code || "";
      err.fields = data?.error?.fields || null;
      throw err;
    }
    return data;
  }

  /* =========================================================================
     Native <dialog> Confirm / Prompt Helper (modern-web-guidance)
     ========================================================================= */
  function openConfirmDialog({
    title = "Xác nhận thao tác",
    message = "",
    confirmLabel = "Xác nhận",
    danger = false,
    inputLabel = "",
    inputType = "text",
    inputPlaceholder = "",
    inputValue = "",
    inputMinLength = 0,
  }) {
    const dialog = $("#confirm-dialog");
    if (!dialog) return Promise.resolve(inputLabel ? null : false);

    $("#confirm-dialog-title").textContent = title;
    $("#confirm-dialog-msg").textContent = message;
    const okBtn = $("#confirm-ok-btn");
    okBtn.textContent = confirmLabel;
    okBtn.className = `btn ${danger ? "btn--danger" : "btn--primary"}`;

    const inputWrap = $("#confirm-input-wrap");
    const inputEl = $("#confirm-input");
    const labelEl = $("#confirm-input-label");
    if (inputLabel) {
      inputWrap.hidden = false;
      labelEl.textContent = inputLabel;
      inputEl.type = inputType;
      inputEl.placeholder = inputPlaceholder;
      inputEl.value = inputValue;
      inputEl.required = true;
      inputEl.minLength = inputMinLength;
    } else {
      inputWrap.hidden = true;
      inputEl.required = false;
      inputEl.value = "";
    }

    return new Promise((resolve) => {
      const onClose = () => {
        const result = dialog.returnValue;
        dialog.returnValue = "";
        dialog.removeEventListener("close", onClose);
        if (result !== "confirm") {
          resolve(inputLabel ? null : false);
          return;
        }
        resolve(inputLabel ? inputEl.value.trim() : true);
      };
      dialog.addEventListener("close", onClose);
      dialog.showModal();
      if (inputLabel) {
        inputEl.focus();
      } else {
        $("#confirm-cancel-btn")?.focus();
      }
    });
  }

  /* =========================================================================
     Modern Web Guidance: ARIA Sync, Safari Light-Dismiss & Sub-tabs
     ========================================================================= */
  function initFormValidationSync() {
    const announcer = $("#aria-announcer");
    const flagged = new WeakSet();
    const supportsUserInvalid = window.CSS && CSS.supports && CSS.supports("selector(:user-invalid)");

    const linkError = (el, shown) => {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const ids = (el.getAttribute("aria-describedby") || "")
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
      else el.removeAttribute("aria-describedby");
    };

    const syncAria = (el, announce = false) => {
      if (!el || !el.matches || !el.matches("input, select, textarea")) return;
      const isInvalid = supportsUserInvalid
        ? el.matches(":user-invalid")
        : el.classList.contains("user-invalid-fallback");
      if (isInvalid) {
        el.setAttribute("aria-invalid", "true");
        linkError(el, true);
        flagged.add(el);
        if (announce && announcer && el.dataset.error) {
          const errEl = document.getElementById(el.dataset.error);
          if (errEl) {
            announcer.textContent = "";
            setTimeout(() => {
              announcer.textContent = errEl.textContent.trim();
            }, 250);
          }
        }
      } else if (flagged.has(el) || el.getAttribute("aria-invalid") !== "true") {
        el.setAttribute("aria-invalid", "false");
        linkError(el, false);
        flagged.delete(el);
      }
    };

    $$("input, select, textarea").forEach((el) => {
      if (!el.hasAttribute("aria-invalid")) el.setAttribute("aria-invalid", "false");
    });

    document.addEventListener(
      "blur",
      (e) => {
        const el = e.target;
        if (!supportsUserInvalid && el.matches?.("input, select, textarea") && el.value) {
          el.classList.toggle("user-invalid-fallback", !el.validity.valid);
        }
        syncAria(el, true);
      },
      true
    );

    document.addEventListener("input", (e) => {
      const el = e.target;
      if (!supportsUserInvalid && el.classList?.contains("user-invalid-fallback")) {
        el.classList.toggle("user-invalid-fallback", !el.validity.valid);
      }
      if (el.hasAttribute?.("aria-invalid")) syncAria(el, false);
    });

    document.addEventListener(
      "invalid",
      (e) => {
        if (!supportsUserInvalid) e.target.classList.add("user-invalid-fallback");
        syncAria(e.target, false);
      },
      true
    );
  }

  function initDialogs() {
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    $$("dialog.cms-dialog").forEach((dialog) => {
      if (!("closedBy" in HTMLDialogElement.prototype) && dialog.getAttribute("closedby") === "any") {
        let pressedOutside = false;
        dialog.addEventListener("pointerdown", (e) => {
          pressedOutside = isOutside(e, dialog);
        });
        dialog.addEventListener("pointerup", (e) => {
          if (pressedOutside && isOutside(e, dialog)) dialog.close();
          pressedOutside = false;
        });
      }
      $$("[data-close-dialog]", dialog).forEach((btn) => {
        btn.addEventListener("click", () => dialog.close());
      });
    });
  }

  function initPasswordToggles() {
    $$("[data-pw-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const input = document.getElementById(btn.getAttribute("data-pw-toggle"));
        if (!input) return;
        const showing = input.type === "text";
        input.type = showing ? "password" : "text";
        btn.setAttribute("aria-pressed", String(!showing));
        btn.setAttribute("aria-label", showing ? "Hiện mật khẩu" : "Ẩn mật khẩu");
        btn.textContent = showing ? "Hiện" : "Ẩn";
      });
    });
  }

  /* =========================================================================
     Unified Image Upload Pipeline & Optional <canvas> Cropper
     (Preserves Google Drive uncompressed originals & event subfolders!)
     ========================================================================= */
  let cachedMediaStorage = null;
  async function getMediaStorageInfo() {
    if (cachedMediaStorage) return cachedMediaStorage;
    try {
      const info = await api("/api/admin/media", { method: "GET" });
      cachedMediaStorage = {
        driveConfigured: Boolean(info?.driveConfigured),
        storage: info?.storage || "media_kv",
      };
    } catch {
      cachedMediaStorage = { driveConfigured: false, storage: "media_kv" };
    }
    return cachedMediaStorage;
  }

  async function compressImageToJpeg(file, maxWidth = 2048, quality = 0.92, maxBytes = Infinity) {
    if (window.HolaImageSharp?.prepareUploadImage) {
      return window.HolaImageSharp.prepareUploadImage(file, {
        maxEdge: maxWidth,
        quality,
        maxBytes,
        preferWebp: true,
      });
    }

    const bitmap = await new Promise((resolve, reject) => {
      const img = new Image();
      const objUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objUrl);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        reject(new Error("Không thể đọc ảnh này. Vui lòng chọn ảnh JPG/PNG/WebP."));
      };
      img.src = objUrl;
    });

    let width = bitmap.naturalWidth || bitmap.width;
    let height = bitmap.naturalHeight || bitmap.height;
    if (width > maxWidth || height > maxWidth) {
      const ratio = Math.min(maxWidth / width, maxWidth / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);

    const encode = (mime, q) => new Promise((resolve) => canvas.toBlob(resolve, mime, q));
    let mime = "image/webp";
    let blob = await encode(mime, quality);
    if (!blob || blob.type !== mime || !blob.size) {
      mime = "image/jpeg";
      blob = await encode(mime, quality);
    }
    for (const lowerQuality of [0.86, 0.80, 0.74]) {
      if (!blob || blob.size <= maxBytes) break;
      blob = await encode(mime, lowerQuality);
    }
    if (!blob || !blob.size || blob.size > maxBytes) {
      throw new Error("Không thể tạo ảnh web đủ nhẹ. Hãy thử ảnh có kích thước nhỏ hơn.");
    }
    return { blob, width, height, ext: mime === "image/webp" ? "webp" : "jpg" };
  }

  function detectUploadSubfolder(category) {
    if (category === "su-kien") {
      const title = ($("#ev-title")?.value || "")
        .replace(/[\\/:*?"<>|\r\n]+/g, "-")
        .replace(/\s+/g, " ")
        .trim();
      const dateMatch = ($("#ev-date")?.value || "").trim().match(/^(\d{4}-\d{2}-\d{2})/);
      if (dateMatch && title) return `${dateMatch[1]} - ${title}`.slice(0, 120);
      if (title) return title.slice(0, 120);
    }
    return "";
  }

  async function uploadImageAsset({ file, category = "khac", forceBlob = false, maxWidth = 2048 }) {
    const storageInfo = await getMediaStorageInfo();
    const form = new FormData();
    form.append("category", category);
    const subfolder = detectUploadSubfolder(category);
    if (subfolder) form.append("subfolder", subfolder);
    const maxBytes = 1.45 * 1024 * 1024;

    if (storageInfo.driveConfigured) {
      form.append("file", file, file.name || (forceBlob ? "cropped.webp" : "upload.jpg"));
      if (forceBlob && file.size > 0 && file.size <= maxBytes) {
        // Single-pass: cropped file is already sharply rendered and within KV limit; never re-compress
        form.append("webFile", file, file.name || "cropped.webp");
        form.append("preferWebUrl", "1");
      } else {
        try {
          const { blob: webBlob, ext } = await compressImageToJpeg(file, maxWidth, 0.92, maxBytes);
          if (webBlob && webBlob.size > 0 && webBlob.size <= maxBytes) {
            form.append("webFile", webBlob, `web.${ext || "webp"}`);
            form.append("preferWebUrl", "1");
          }
        } catch {
          // Best-effort: Drive thumbnail proxy will still resize on the fly
        }
      }
    } else if (forceBlob && file.size > 0 && file.size <= maxBytes) {
      form.append("file", file, file.name || "cropped.webp");
    } else {
      const { blob, ext } = await compressImageToJpeg(file, maxWidth, 0.92, maxBytes);
      form.append("file", blob, `upload.${ext || "webp"}`);
    }
    return api("/api/admin/media", { method: "POST", body: form });
  }

  // Keep session-local original File per target input so manual cropping cuts from the uncompressed source (0 double-compression)
  const rawUploadFiles = new Map();

  function initImageUploaders() {
    $$("input[type='file'][data-upload-target]").forEach((fileInput) => {
      const targetId = fileInput.getAttribute("data-upload-target");
      const urlInput = document.getElementById(targetId);
      const previewImg = document.getElementById(fileInput.getAttribute("data-preview-target"));
      const metaEl = document.getElementById(fileInput.getAttribute("data-meta-target"));
      const category = fileInput.getAttribute("data-upload-category") || "khac";

      if (urlInput && previewImg) {
        urlInput.addEventListener("input", () => {
          const v = urlInput.value.trim();
          if (targetId === "post-image") updatePostCover();
          else if (v.startsWith("/") || v.startsWith("https://")) previewImg.src = v;
        });
      }

      async function handleUploadFile(file) {
        if (!file || fileInput.disabled) return;
        const postSession = targetId === "post-image" ? postEditor : null;
        if (postSession && !hasPermission("media.upload")) return;
        if (targetId) rawUploadFiles.set(targetId, file);
        fileInput.disabled = true;
        if (metaEl) metaEl.textContent = "Đang tải lên (nét 2K)...";
        try {
          const data = await uploadImageAsset({ file, category });
          if (postSession && postSession !== postEditor) return;
          if (urlInput) urlInput.value = data.url;
          if (postSession) updatePostCover();
          else if (previewImg) previewImg.src = data.url;
          if (metaEl) {
            metaEl.textContent =
              data.storage === "google_drive"
                ? `Đã lưu ảnh gốc Drive (${formatKb(data.size)}) · Nét 2K`
                : `Đã tải lên (${formatKb(data.size)}) · Nét 2K`;
          }
          toast("Đã tải ảnh lên sắc nét.", "success");
        } catch (err) {
          if (postSession && postSession !== postEditor) return;
          if (metaEl) metaEl.textContent = `Lỗi tải ảnh: ${err.message}`;
          toast(err.message, "error");
        } finally {
          if (!postSession || postSession === postEditor) {
            fileInput.disabled = false;
            fileInput.value = "";
          }
        }
      }

      fileInput.addEventListener("change", () => {
        const file = fileInput.files && fileInput.files[0];
        handleUploadFile(file);
      });

      const hostDialog = fileInput.closest("dialog");
      if (hostDialog && !hostDialog.dataset.pasteBound) {
        hostDialog.dataset.pasteBound = "1";
        hostDialog.addEventListener("paste", (e) => {
          const cb = e.clipboardData;
          if (!cb) return;
          let imgFile = null;
          for (const item of Array.from(cb.items || [])) {
            if (item.kind === "file" && /^image\//i.test(item.type || "")) {
              imgFile = item.getAsFile();
              break;
            }
          }
          if (!imgFile) {
            for (const f of Array.from(cb.files || [])) {
              if (/^image\//i.test(f.type || "")) {
                imgFile = f;
                break;
              }
            }
          }
          if (!imgFile) return;
          e.preventDefault();
          if (targetId === "post-image" && e.target.id === "post-content") {
            if (hasPermission("media.upload")) queuePostPhoto(imgFile);
            else toast("Hãy dán đường dẫn ảnh công khai.", "error");
            return;
          }
          handleUploadFile(imgFile);
        });
      }
    });
  }

  /* Optional Native <canvas> Cropper (1-Pass Sharp Export from Original File) */
  const cropState = {
    img: null,
    rawFile: null,
    objectUrl: "",
    onSkipUpload: null,
    ratio: 16 / 9,
    rotation: 0,
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    dragging: false,
    startX: 0,
    startY: 0,
    targetInput: null,
    previewImg: null,
    metaEl: null,
    category: "giao-dien",
  };

  function cleanupCropObjectUrl() {
    if (cropState.objectUrl) {
      URL.revokeObjectURL(cropState.objectUrl);
      cropState.objectUrl = "";
    }
  }

  function drawCropCanvas() {
    const canvas = $("#crop-canvas");
    if (!canvas || !cropState.img) return;
    const img = cropState.img;
    const rotRad = (cropState.rotation * Math.PI) / 180;
    const swapped = cropState.rotation % 180 !== 0;
    const natW = swapped ? img.naturalHeight : img.naturalWidth;
    const natH = swapped ? img.naturalWidth : img.naturalHeight;
    const ratio = cropState.ratio > 0 ? cropState.ratio : natW / Math.max(1, natH);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const logicalW = 960;
    const logicalH = Math.max(1, Math.round(logicalW / ratio));
    canvas.width = Math.round(logicalW * dpr);
    canvas.height = Math.round(logicalH * dpr);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, logicalW, logicalH);

    const coverScale = Math.max(logicalW / natW, logicalH / natH) * cropState.zoom;
    const drawW = img.naturalWidth * coverScale;
    const drawH = img.naturalHeight * coverScale;

    ctx.save();
    ctx.translate(logicalW / 2 + cropState.offsetX, logicalH / 2 + cropState.offsetY);
    ctx.rotate(rotRad);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo((logicalW / 3) * i, 0);
      ctx.lineTo((logicalW / 3) * i, logicalH);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, (logicalH / 3) * i);
      ctx.lineTo(logicalW, (logicalH / 3) * i);
      ctx.stroke();
    }
    ctx.restore();
  }

  function openCropper({
    src = "",
    rawFile = null,
    onSkipUpload = null,
    targetInput,
    previewImg,
    metaEl,
    category = "giao-dien",
    defaultRatio = 16 / 9,
  }) {
    const dialog = $("#image-crop-dialog");
    if (!dialog || (!src && !rawFile)) return;
    showAlert($("#crop-alert"), "");
    cleanupCropObjectUrl();
    const loadSrc = rawFile ? (cropState.objectUrl = URL.createObjectURL(rawFile)) : src;
    const img = new Image();
    if (!rawFile) img.crossOrigin = "anonymous";
    img.onload = () => {
      cropState.img = img;
      cropState.rawFile = rawFile || null;
      cropState.onSkipUpload = typeof onSkipUpload === "function" ? onSkipUpload : null;
      cropState.rotation = 0;
      cropState.zoom = 1;
      cropState.offsetX = 0;
      cropState.offsetY = 0;
      cropState.ratio = Number(defaultRatio) >= 0 ? Number(defaultRatio) : 16 / 9;
      cropState.targetInput = targetInput;
      cropState.previewImg = previewImg;
      cropState.metaEl = metaEl;
      cropState.category = category;
      if ($("#crop-zoom")) $("#crop-zoom").value = "1";
      const skipBtn = $("#crop-skip-btn");
      if (skipBtn) skipBtn.hidden = !cropState.onSkipUpload;
      $$("[data-crop-ratio]").forEach((b) => {
        const match = Math.abs(Number(b.dataset.cropRatio) - cropState.ratio) < 0.05;
        b.classList.toggle("btn--primary", match);
        b.classList.toggle("btn--outline", !match);
      });
      drawCropCanvas();
      dialog.showModal();
    };
    img.onerror = () => {
      cleanupCropObjectUrl();
      toast("Không thể mở ảnh này để căn khung (ảnh ngoài chưa bật CORS).", "error");
    };
    img.src = loadSrc;
  }

  function initCropperControls() {
    const canvas = $("#crop-canvas");
    $("#image-crop-dialog")?.addEventListener("close", cleanupCropObjectUrl);

    $$("[data-crop-ratio]").forEach((btn) => {
      btn.addEventListener("click", () => {
        cropState.ratio = Number(btn.dataset.cropRatio) || 0;
        cropState.offsetX = 0;
        cropState.offsetY = 0;
        $$("[data-crop-ratio]").forEach((b) => {
          b.classList.toggle("btn--primary", b === btn);
          b.classList.toggle("btn--outline", b !== btn);
        });
        drawCropCanvas();
      });
    });

    $("#crop-rotate-btn")?.addEventListener("click", () => {
      cropState.rotation = (cropState.rotation + 90) % 360;
      cropState.offsetX = 0;
      cropState.offsetY = 0;
      drawCropCanvas();
    });

    $("#crop-zoom")?.addEventListener("input", (e) => {
      cropState.zoom = Number(e.target.value) || 1;
      drawCropCanvas();
    });

    if (canvas) {
      canvas.addEventListener("pointerdown", (e) => {
        canvas.setPointerCapture(e.pointerId);
        cropState.dragging = true;
        const rect = canvas.getBoundingClientRect();
        const scaleX = 960 / Math.max(1, rect.width);
        cropState.startX = e.clientX * scaleX - cropState.offsetX;
        cropState.startY = e.clientY * scaleX - cropState.offsetY;
      });
      canvas.addEventListener("pointermove", (e) => {
        if (!cropState.dragging) return;
        const rect = canvas.getBoundingClientRect();
        const scaleX = 960 / Math.max(1, rect.width);
        cropState.offsetX = e.clientX * scaleX - cropState.startX;
        cropState.offsetY = e.clientY * scaleX - cropState.startY;
        drawCropCanvas();
      });
      const endDrag = () => {
        cropState.dragging = false;
      };
      canvas.addEventListener("pointerup", endDrag);
      canvas.addEventListener("pointercancel", endDrag);
    }

    $("#crop-skip-btn")?.addEventListener("click", async () => {
      const skipFn = cropState.onSkipUpload;
      $("#image-crop-dialog")?.close();
      if (skipFn) await skipFn();
    });

    $("#crop-confirm-btn")?.addEventListener("click", async () => {
      const btn = $("#crop-confirm-btn");
      const alertEl = $("#crop-alert");
      if (!canvas || !cropState.img) return;
      btn.disabled = true;
      btn.textContent = "Đang cắt sắc nét & tải lên...";
      showAlert(alertEl, "");
      try {
        const img = cropState.img;
        const swapped = cropState.rotation % 180 !== 0;
        const natW = swapped ? img.naturalHeight : img.naturalWidth;
        const natH = swapped ? img.naturalWidth : img.naturalHeight;
        const ratio = cropState.ratio > 0 ? cropState.ratio : natW / Math.max(1, natH);
        const logicalW = 960;
        const logicalH = Math.max(1, Math.round(logicalW / ratio));

        // Compute true source-pixel crop dimensions without upscaling smaller sources
        const baseCoverScale = Math.max(logicalW / natW, logicalH / natH) * cropState.zoom;
        const nativeCropW = Math.round(logicalW / baseCoverScale);
        const nativeCropH = Math.round(logicalH / baseCoverScale);
        const maxEdge = 2048;
        const finalScale = Math.min(1, maxEdge / Math.max(nativeCropW, nativeCropH, 1));
        const exportW = Math.max(1, Math.round(nativeCropW * finalScale));
        const exportH = Math.max(1, Math.round(nativeCropH * finalScale));

        // Render crop at native resolution (capped at 4096px) then downscale sharply via Pica mks2013
        const workScale = Math.min(1, 4096 / Math.max(nativeCropW, nativeCropH, 1));
        const workW = Math.max(exportW, Math.round(nativeCropW * workScale));
        const workH = Math.max(exportH, Math.round(nativeCropH * workScale));
        const workFactor = workW / logicalW;

        const workCanvas = document.createElement("canvas");
        workCanvas.width = workW;
        workCanvas.height = workH;
        const wctx = workCanvas.getContext("2d");
        wctx.imageSmoothingEnabled = true;
        wctx.imageSmoothingQuality = "high";
        wctx.fillStyle = "#FFFFFF";
        wctx.fillRect(0, 0, workW, workH);
        const coverScale = Math.max(workW / natW, workH / natH) * cropState.zoom;
        const drawW = img.naturalWidth * coverScale;
        const drawH = img.naturalHeight * coverScale;
        wctx.save();
        wctx.translate(workW / 2 + cropState.offsetX * workFactor, workH / 2 + cropState.offsetY * workFactor);
        wctx.rotate((cropState.rotation * Math.PI) / 180);
        wctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
        wctx.restore();

        const sharpCanvas = window.HolaImageSharp?.resizeCanvasSharp
          ? await window.HolaImageSharp.resizeCanvasSharp(workCanvas, exportW, exportH, { fillBg: "#ffffff", sharpen: true })
          : workCanvas;

        const encoded = window.HolaImageSharp?.encodeSharpBlob
          ? await window.HolaImageSharp.encodeSharpBlob(sharpCanvas, {
              preferWebp: true,
              quality: 0.92,
              maxBytes: 1.45 * 1024 * 1024,
            })
          : {
              blob: await new Promise((resolve) => sharpCanvas.toBlob(resolve, "image/webp", 0.92)),
              mime: "image/webp",
              ext: "webp",
            };
        if (!encoded?.blob) throw new Error("Không thể xuất ảnh đã cắt.");

        const file = new File([encoded.blob], `cropped.${encoded.ext}`, { type: encoded.mime });
        const data = await uploadImageAsset({ file, category: cropState.category, forceBlob: true });
        if (cropState.targetInput) cropState.targetInput.value = data.url;
        if (cropState.previewImg) cropState.previewImg.src = data.url;
        if (cropState.targetInput?.id === "post-image") updatePostCover();
        const reset = cropState.targetInput?.closest("[data-visual-slot]")?.querySelector("[data-visual-reset]");
        if (reset) reset.hidden = false;
        if (cropState.metaEl) {
          cropState.metaEl.textContent = `Đã cắt sắc nét (${exportW}×${exportH}px · ${formatKb(encoded.blob.size)}) và tải lên.`;
        }
        toast("Đã cắt khung sắc nét & tải ảnh lên!", "success");
        $("#image-crop-dialog")?.close();
      } catch (err) {
        showAlert(alertEl, formatApiError(err));
      } finally {
        btn.disabled = false;
        btn.textContent = "Cắt & Lưu";
      }
    });
  }

  /* =========================================================================
     State Renderers (Skeleton / Empty / Error)
     ========================================================================= */
  function renderSkeleton(container, count = 3) {
    if (!container) return;
    container.innerHTML = `<div class="skeleton-list">${Array.from({ length: count })
      .map(
        () =>
          `<div class="sk-row"><div class="sk sk-title"></div><div class="sk sk-line"></div><div class="sk sk-line sk-short"></div></div>`
      )
      .join("")}</div>`;
  }

  function captureContainerUi(container) {
    if (!container) return null;
    const dialog = container.closest("dialog");
    const scroller = container.closest(".dialog-body, .admin-main") || container;
    const detailsState = {};
    $$("details", container).forEach((d, idx) => {
      const key = d.dataset.detailsKey || d.id || `idx:${idx}`;
      detailsState[key] = Boolean(d.open);
    });
    return {
      winY: window.scrollY || 0,
      scroller,
      scrollerTop: scroller ? scroller.scrollTop : 0,
      dialogTop: dialog ? dialog.scrollTop : 0,
      detailsState,
    };
  }

  function restoreContainerUi(container, snap, { keepDetails = true } = {}) {
    if (!container || !snap) return;
    if (keepDetails && snap.detailsState) {
      $$("details", container).forEach((d, idx) => {
        if (d.dataset.forceOpen === "1") return;
        const key = d.dataset.detailsKey || d.id || `idx:${idx}`;
        if (Object.prototype.hasOwnProperty.call(snap.detailsState, key)) {
          d.open = snap.detailsState[key];
        }
      });
    }
    const applyScroll = () => {
      if (snap.scroller && snap.scroller.isConnected) {
        snap.scroller.scrollTop = snap.scrollerTop;
      }
      const dialog = container.closest("dialog");
      if (dialog && dialog.open) {
        dialog.scrollTop = snap.dialogTop;
      } else {
        window.scrollTo({ top: snap.winY, behavior: "instant" });
      }
    };
    applyScroll();
    requestAnimationFrame(applyScroll);
  }

  function renderPreservingUi(container, renderFn, opts = {}) {
    const snap = captureContainerUi(container);
    renderFn();
    restoreContainerUi(container, snap, opts);
  }

  function renderErrorState(container, msg, retryAction) {
    if (!container) return;
    container.innerHTML = `<div class="state-box">
      <h3>Không tải được dữ liệu</h3>
      <p>${esc(msg)}</p>
      <button class="btn btn--outline" type="button" data-retry="${esc(retryAction)}">Thử lại</button>
    </div>`;
  }

  function renderEmptyState(container, title, desc, ctaLabel = "", ctaAction = "") {
    if (!container) return;
    container.innerHTML = `<div class="state-box">
      <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--ink-muted);" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="7" y1="9" x2="17" y2="9"/><line x1="7" y1="13" x2="13" y2="13"/></svg>
      <h3>${esc(title)}</h3>
      <p>${esc(desc)}</p>
      ${ctaLabel ? `<button class="btn btn--primary" type="button" data-empty-cta="${esc(ctaAction)}">${esc(ctaLabel)}</button>` : ""}
    </div>`;
  }

  /* =========================================================================
     Auth Flow & Multi-Role Shell Entry
     ========================================================================= */
  let handoffRedirectTimer = null;

  const OAUTH_ERROR_MESSAGES = {
    google_not_staff:
      "Email Google này chưa thuộc Ban điều hành hoặc chưa có ca trực sự kiện. Nếu bạn là CTV/Thành viên, hãy đăng nhập tại /tham-gia/ — hoặc chọn đúng Gmail đã nhận thư mời / liên hệ Chủ nhiệm.",
    account_disabled: "Tài khoản này hiện đang bị tạm khóa. Vui lòng liên hệ Chủ nhiệm.",
    google_cancelled: "Bạn đã hủy đăng nhập Google.",
    google_not_configured: "Đăng nhập Google chưa được cấu hình trên máy chủ. Hãy dùng Email & Mật khẩu.",
    google_state_invalid: "Phiên xác thực Google đã hết hạn. Vui lòng thử lại.",
    google_token_failed: "Không thể kết nối máy chủ Google lúc này. Vui lòng thử lại sau.",
    google_email_unavailable: "Tài khoản Google chưa xác minh địa chỉ email hợp lệ.",
    google_exchange_error: "Đã xảy ra lỗi khi đăng nhập Google. Vui lòng thử lại hoặc dùng Email & Mật khẩu.",
  };

  function isInAppWebView() {
    const ua = navigator.userAgent || "";
    return /Zalo|FBAN|FBAV|Messenger|Instagram|Line\/|MicroMessenger/i.test(ua);
  }

  function clearHandoffTimer() {
    if (handoffRedirectTimer) {
      clearTimeout(handoffRedirectTimer);
      handoffRedirectTimer = null;
    }
  }

  function showAuthScreen({ initialized = true, forbiddenMsg = "", handoffUser = null, authError = "" } = {}) {
    clearHandoffTimer();
    $$("dialog[open]").forEach((d) => d.close());
    $("#boot-loader").hidden = true;
    $("#admin-shell").hidden = true;
    $("#auth-screen").hidden = false;

    const signinBox = $("#auth-signin-box");
    const inviteBox = $("#auth-invite-box");
    const handoffBox = $("#auth-handoff-box");
    const forbiddenBox = $("#auth-forbidden-box");
    const bootForm = $("#bootstrap-form");

    if (signinBox) signinBox.hidden = true;
    if (inviteBox) inviteBox.hidden = true;
    if (handoffBox) handoffBox.hidden = true;
    if (forbiddenBox) forbiddenBox.hidden = true;
    if (bootForm) bootForm.hidden = true;

    if (handoffUser) {
      if (handoffBox) handoffBox.hidden = false;
      const roleName = handoffUser.roleLabel || handoffUser.roleShortLabel || "CTV Hình ảnh";
      if ($("#auth-handoff-badge")) $("#auth-handoff-badge").textContent = roleName;
      if ($("#auth-handoff-title")) {
        $("#auth-handoff-title").textContent = `Xin chào ${handoffUser.name || "bạn"}`;
      }
      if ($("#auth-handoff-msg")) {
        $("#auth-handoff-msg").textContent = `Tài khoản ${handoffUser.email} thuộc vai trò ${roleName}. Không gian làm việc của bạn nằm tại Cổng Ban Hình Ảnh (/media/) — đang tự chuyển trong giây lát...`;
      }
      handoffRedirectTimer = setTimeout(() => {
        window.location.replace(mediaPath);
      }, 1500);
    } else if (forbiddenMsg) {
      if (forbiddenBox) forbiddenBox.hidden = false;
      if ($("#auth-forbidden-msg")) $("#auth-forbidden-msg").textContent = forbiddenMsg;
    } else if (initialized) {
      if (signinBox) signinBox.hidden = false;
      const inWebView = isInAppWebView();
      const showGoogle = Boolean(state.googleEnabled) && !inWebView;
      const showWebViewNote = Boolean(state.googleEnabled) && inWebView;
      const pkSupported = Boolean(window.HolaPasskey?.isSupported?.());

      if ($("#btn-google-login")) $("#btn-google-login").hidden = !showGoogle;
      if ($("#auth-webview-note")) $("#auth-webview-note").hidden = !showWebViewNote;
      if ($("#btn-passkey-login")) $("#btn-passkey-login").hidden = !pkSupported;
      if ($("#auth-quick-wrap")) {
        $("#auth-quick-wrap").hidden = !showGoogle && !showWebViewNote && !pkSupported;
      }
      if (authError) {
        showAlert($("#login-alert"), OAUTH_ERROR_MESSAGES[authError] || "Đăng nhập Google không thành công. Vui lòng thử lại.");
      }
    } else {
      if (bootForm) bootForm.hidden = false;
    }
  }

  function handleAuthenticatedUser(user, isSoleAdmin, statusPayload = {}) {
    if (!user) {
      showAuthScreen({ initialized: true });
      return;
    }
    const canonicalRole = user.canonicalRole || user.role;
    const canAccessManager =
      Boolean(isSoleAdmin) ||
      Boolean(statusPayload.canAccessManager) ||
      Boolean(user.canAccessManager) ||
      ["event_ops", "content_editor", "content_ctv", "media_manager", "editor"].includes(canonicalRole);
    const canAccessMedia =
      Boolean(statusPayload.canAccessMedia) ||
      Boolean(user.canAccessMedia) ||
      canonicalRole === "media" ||
      canonicalRole === "media_ctv";

    if (!canAccessManager && canAccessMedia) {
      enterNgvShell(
        {
          ...user,
          canonicalRole: "ngv",
          roleShortLabel: user.roleShortLabel || "NGV",
          ngvDepartment: user.department || "Ban Hình Ảnh",
          canAccessMedia: true,
          permissions: ["ngv.workspace", "media.upload"],
        },
        statusPayload
      );
      return;
    }
    if (!canAccessManager) {
      showAuthScreen({
        initialized: true,
        forbiddenMsg: `Tài khoản ${user.email} chưa được cấp vai trò trong HolaRise Manager. Hãy liên hệ Chủ nhiệm để kiểm tra phân quyền.`,
      });
      return;
    }
    const perms = Array.isArray(statusPayload.permissions)
      ? statusPayload.permissions
      : Array.isArray(user.permissions)
        ? user.permissions
        : isSoleAdmin
          ? ["*"]
          : [];
    enterAdminShell(user, Boolean(isSoleAdmin), perms, statusPayload);
  }

  function openAccountSecurityDialog() {
    const dialog = $("#account-security-dialog");
    if (!dialog || !state.user) return;
    const u = state.user;
    const roleLabel = u.roleLabel || u.roleShortLabel || (state.isSoleAdmin ? "Chủ nhiệm · Quản trị chính" : u.role || "Thành viên Ban");
    const profileEl = $("#acct-sec-profile");
    if (profileEl) {
      profileEl.innerHTML = `
        <div>
          <strong>${esc(u.name || "Thành viên Ban")}</strong>
          <span>${esc(u.email || "")}${u.department ? ` · ${esc(u.department)}` : ""}</span>
        </div>
        <span class="acct-sec-role-pill">${esc(roleLabel)}</span>
      `;
    }
    const pkBtn = $("#btn-acct-setup-passkey");
    const pkHint = $("#acct-passkey-hint");
    const pkSupported = Boolean(window.HolaPasskey?.isSupported?.());
    if (pkBtn) {
      pkBtn.disabled = !pkSupported;
      pkBtn.textContent = u.hasPasskey ? "Thêm thiết bị Passkey" : "Kích hoạt Passkey";
    }
    if (pkHint) {
      pkHint.textContent = !pkSupported
        ? "Trình duyệt hoặc WebView hiện tại chưa hỗ trợ Passkey. Hãy mở /admin/ bằng Safari hoặc Chrome để kích hoạt."
        : u.hasPasskey
          ? "Tài khoản của bạn đã có Passkey. Bạn có thể đăng ký thêm trên thiết bị này để vào nhanh bằng 1 chạm."
          : "Bật Face ID, Touch ID hoặc Windows Hello trên thiết bị này để mở /admin/ trong 1 chạm không cần gõ mật khẩu.";
    }
    showAlert($("#acct-passkey-alert"), "");
    showAlert($("#acct-cp-alert"), "");
    $("#acct-change-pw-form")?.reset();
    if (!dialog.open) dialog.showModal();
  }

  function enterNgvShell(ngvUser, statusPayload = {}) {
    state.user = ngvUser;
    state.isSoleAdmin = false;
    state.permissions = Array.isArray(ngvUser.permissions) ? ngvUser.permissions : ["ngv.workspace"];
    $("#boot-loader").hidden = true;
    $("#auth-screen").hidden = true;
    $("#admin-shell").hidden = false;

    $("#sidebar-user-name").textContent = ngvUser.name || "Người Giúp Việc";
    const metaParts = [ngvUser.memberCode ? `NGV · ${ngvUser.memberCode}` : "Người Giúp Việc", ngvUser.department || ""].filter(Boolean);
    $("#sidebar-user-meta").textContent = metaParts.join(" · ");

    window.__holariseManager?.applyRoleShell(ngvUser, state.permissions, false, statusPayload);
    window.__holariseNgv?.setUser(ngvUser);
    switchTab("ngv-home", false);
  }

  function enterAdminShell(user, isSoleAdmin = false, permissions = [], statusPayload = {}) {
    state.user = user;
    state.isSoleAdmin = Boolean(isSoleAdmin);
    state.permissions = permissions;
    $("#boot-loader").hidden = true;
    $("#auth-screen").hidden = true;
    $("#admin-shell").hidden = false;

    const roleDisplay = user.roleShortLabel || user.roleLabel || (isSoleAdmin ? "Chủ nhiệm" : user.role || "Thành viên Ban");
    $("#sidebar-user-name").textContent = user.name || "Thành viên Ban";
    $("#sidebar-user-meta").textContent = `${roleDisplay}${user.department ? ` · ${user.department}` : ""} · ${user.email}`;

    window.__holariseManager?.applyRoleShell(user, permissions, isSoleAdmin, statusPayload);

    const params = new URLSearchParams(window.location.search);
    const rawInitialTab = params.get("tab");
    const initialSubtab = params.get("subtab");
    // Backwards-compatible soft redirects for legacy URLs (?tab=community|timeline|team)
    let initialTab = rawInitialTab;
    let initialWorkSubtab = null;
    let initialSetSubtab = null;
    if (rawInitialTab === "community") {
      if (initialSubtab === "members") initialTab = "members";
      else if (initialSubtab === "feedbacks") initialTab = "feedbacks";
      else initialTab = "reflections";
    } else if (rawInitialTab === "timeline") {
      initialTab = "tasks";
      initialWorkSubtab = "timeline";
    } else if (rawInitialTab === "team") {
      initialTab = "settings";
      initialSetSubtab = "team";
    } else if (rawInitialTab === "settings" && ["visuals", "team", "audit", "integrations", "security"].includes(initialSubtab || "")) {
      initialSetSubtab = initialSubtab;
    } else if (rawInitialTab === "tasks" && ["tasks", "timeline"].includes(initialSubtab || "")) {
      initialWorkSubtab = initialSubtab;
    }
    const initialScope = initialTab === "proposals" ? "proposals" :
      ["other", "history"].includes(params.get("scope")) ? params.get("scope") : "event";
    const initialFilter = {
      scope: initialScope, eventId: params.get("eventId") || "", activity: params.get("activity") || "",
      status: params.get("status") || "", q: params.get("q") || "", source: params.get("source") || "",
    };

    const safeInitialTab = window.__holariseManager
      ? window.__holariseManager.getFirstAllowedTab(TAB_TITLES[initialTab] ? initialTab : "overview")
      : TAB_TITLES[initialTab]
        ? initialTab
        : "overview";
    if (initialSetSubtab) {
      state.setSubtab = initialSetSubtab;
      switchSubtab("data-set-subtab", "data-set-panel", state.setSubtab);
    }
    if (initialWorkSubtab) {
      window.__holariseManager?.switchWorkSubtab?.(initialWorkSubtab, false);
    }
    const redirected = rawInitialTab === "community" || rawInitialTab === "timeline" || rawInitialTab === "team";
    switchTab(safeInitialTab, redirected, initialFilter);
    if (state.activeTab === "posts" && params.get("new") === "story" && hasPermission("posts.draft")) {
      syncUrlParams();
      openPostDialog(null, true);
    }
    window.__holariseNgv?.setUser(user);
    window.__holariseNgv?.probeHasShifts?.().then((has) => {
      if (has) window.__holariseManager?.enableStaffNgvTab?.(true);
    });
  }

  function syncUrlParams() {
    const params = new URLSearchParams();
    params.set("tab", state.activeTab);
    if (isRegistrationTab(state.activeTab)) {
      const { scope, eventId, activity, status, source } = state.regFilter;
      if (scope === "history" || scope === "other") params.set("scope", scope);
      if (eventId) params.set("eventId", eventId);
      if (activity) params.set("activity", activity);
      if (status && (status !== "active" || scope === "history")) params.set("status", status);
      if (source) params.set("source", source);
    } else if (state.activeTab === "settings" && state.setSubtab && state.setSubtab !== "visuals") {
      params.set("subtab", state.setSubtab);
    }
    history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
  }

  function setBadgeCount(ids, count) {
    const n = Number(count || 0);
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.hidden = n <= 0;
      el.textContent = String(n);
    });
  }

  function syncCommunityBadges() {
    setBadgeCount(["badge-pending-refs", "badge-pending-refs-mobile"], Number(state.pendingRefsCount || 0));
    setBadgeCount(["badge-new-feedbacks"], Number(state.newFeedbacksCount || 0));
  }

  function switchTab(tab, updateUrl = true, filter = {}) {
    if (tab === "community") tab = "reflections";
    if (tab === "timeline") {
      tab = "tasks";
      window.__holariseManager?.switchWorkSubtab?.("timeline", false);
    }
    if (tab === "team") {
      tab = "settings";
      state.setSubtab = "team";
      switchSubtab("data-set-subtab", "data-set-panel", "team");
    }
    if (window.__holariseManager && !window.__holariseManager.canAccessTab(tab)) {
      tab = window.__holariseManager.getFirstAllowedTab("overview");
    }
    clearTimeout(receptionTimer);
    state.regSeq++;
    if (isRegistrationTab(tab)) {
      const scope = tab === "proposals" ? "proposals" : filter.scope || "event";
      const forEvent = scope === "event" || scope === "history";
      const fallback = scope === "event" || (scope === "history" && filter.status === "active") ? "active" : "";
      const status = filter.status && Object.hasOwn(REG_STATUS_LABEL, filter.status)
        && (forEvent || filter.status !== "attended") ? filter.status : fallback;
      state.regFilter = { scope, status, q: filter.q || "", eventId: forEvent ? filter.eventId || "" : "",
        activity: forEvent ? filter.activity || "" : "", source: filter.source || "" };
      state.regEvent = null;
      state.registrations = [];
      $("#reg-search").value = state.regFilter.q;
      $("#reg-event").hidden = $("#reg-toolbar").hidden = $("#reg-stats").hidden = true;
      renderReceptionHeading();
    }
    state.activeTab = tab;
    const navTab = tab === "registrations" && ["history", "other"].includes(state.regFilter.scope) ? "events" : tab;
    $$("[data-tab]").forEach(btn => btn.classList.toggle("is-active", btn.dataset.tab === navTab));
    $("#btn-mobile-more")?.classList.toggle("is-active", tab === "proposals");
    $$("[data-panel]").forEach((panel) => {
      panel.hidden = panel.getAttribute("data-panel") !== (tab === "proposals" ? "registrations" : tab);
    });
    const tabTitle = isRegistrationTab(tab) ? $("#reg-title").textContent : TAB_TITLES[tab] || "HolaRise Manager";
    if ($("#mobile-page-title")) {
      const shortTitles = {
        events: "Sự kiện", tasks: "Công việc", inbox: "Hộp thoại",
        reflections: "Lưu bút", members: "Thành viên", feedbacks: "Góp ý", analytics: "Phân tích", settings: "Cài đặt"
      };
      $("#mobile-page-title").textContent = shortTitles[tab] || tabTitle;
    }
    if ($("#desktop-page-title")) {
      $("#desktop-page-title").textContent = tabTitle;
    }
    if ($("#desktop-page-group")) {
      $("#desktop-page-group").textContent = TAB_GROUPS[tab] || "HolaRise Manager";
    }
    document.title = `${tabTitle} · HolaRise Manager`;
    if (updateUrl) syncUrlParams();

    if (tab === "ngv-home") window.__holariseNgv?.open(state.user);
    else if (tab === "overview") loadOverview({ silent: Boolean(state.overview) });
    else if (tab === "tasks") {
      const isTimelineView = document.getElementById("subtab-work-timeline")?.getAttribute("aria-selected") === "true";
      if (isTimelineView) window.__holariseManager?.loadTimeline({ silent: true });
      else window.__holariseManager?.loadTasks({ silent: true });
    }
    else if (isRegistrationTab(tab)) loadRegistrations();
    else if (tab === "events") loadEvents({ silent: state.events.length > 0 });
    else if (tab === "posts") {
      $("#btn-new-story").hidden = !hasPermission("posts.draft");
      loadPosts({ silent: state.posts.length > 0 });
    }
    else if (tab === "inbox") window.__holariseAdminDesk?.open();
    else if (tab === "reflections") loadAdminReflections({ silent: state.reflections.length > 0 });
    else if (tab === "members") loadAdminMembers({ silent: state.members.length > 0 });
    else if (tab === "feedbacks") loadAdminFeedbacks({ silent: state.feedbacks.length > 0 });
    else if (tab === "analytics") window.__holariseAnalytics?.open();
    else if (tab === "settings") loadSettings();
    if (tab !== "inbox") window.__holariseAdminDesk?.pause();
    if (tab !== "ngv-home") window.__holariseNgv?.pause();
  }
  window.__holariseSwitchTab = switchTab;
  window.__holariseOpenEventCrew = (eventId) => {
    if (eventId) openEventCommand(eventId, "crew");
  };

  function switchSubtab(attr, panelAttr, value) {
    $$(`[${attr}]`).forEach((tabBtn) => {
      const active = tabBtn.getAttribute(attr) === value;
      tabBtn.setAttribute("aria-selected", String(active));
      if (active) {
        tabBtn.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      }
    });
    $$(`[${panelAttr}]`).forEach((panel) => {
      panel.hidden = panel.getAttribute(panelAttr) !== value;
    });
  }

  /* =========================================================================
     TAB 0: OVERVIEW DASHBOARD
     ========================================================================= */
  async function loadOverview({ silent = false } = {}) {
    const box = $("#overview-container");
    const isSilent = Boolean(silent && state.overview && box && box.children.length);
    if (!isSilent) renderSkeleton(box, 3);
    try {
      const data = await api("/api/admin/overview");
      state.overview = data;

      setBadgeCount(["badge-new-regs", "badge-new-regs-mobile"], data.registrations?.new || 0);
      setBadgeCount(["badge-proposals"], data.proposalCount);
      state.pendingRefsCount = Number(data.reflections?.pending || 0);
      state.newFeedbacksCount = Number(data.feedbacks?.new || 0);
      syncCommunityBadges();
      setBadgeCount(["badge-pending-photos"], data.media?.pendingPhotoCount || 0);
      setBadgeCount(["badge-unread-chat"], data.chat?.unreadThreads || 0);
      setBadgeCount(["badge-open-tasks", "badge-open-tasks-mobile"], data.tasks?.open || 0);

      const mgr = window.__holariseManager;
      const can = (p) => (!mgr ? true : mgr.hasPerm(p));
      const isSuper = !mgr ? true : mgr.isEffectiveSuperAdmin();

      const newRegs = Number(data.registrations?.new || 0);
      const pendingRefs = Number(data.reflections?.pending || 0);
      const pendingPhotos = Number(data.media?.pendingPhotoCount || 0);
      const pendingPosts = Number(data.posts?.pending_review || 0);
      const openTasks = Number(data.tasks?.open || 0);
      const overdueTasks = Number(data.tasks?.overdue || 0);
      const upcomingEvents = data.events?.upcoming || [];
      const recentRegs = data.recentRegistrations || [];
      const integ = data.integrations || {};

      const upcomingHtml = upcomingEvents.length
        ? `<div class="overview-list">${upcomingEvents
            .map((ev) => {
              const booked = Number(ev.webBookedCount || 0) + Number(ev.externalBooked || 0);
              const seatText = ev.seatCapacity > 0 ? `${booked} / ${ev.seatCapacity} chỗ` : `${ev.webBookedCount || 0} đơn web`;
              const url = `${SITE_ORIGIN}/su-kien/${ev.slug || ev.id}/`;
              return `<div class="overview-row">
                <div class="overview-row-main">
                  <strong>${esc(ev.title)}</strong>
                  <span class="overview-row-sub">${esc(ev.dateDisplay || ev.date)} · ${esc(ev.time || "")} · ${esc(seatText)}</span>
                </div>
                <div class="btn-row">
                  ${can("events.write") ? `<button class="btn btn--primary btn--sm" type="button" data-event-command="${esc(ev.id)}">Điều hành</button>` : ""}
                  <button class="btn btn--outline btn--sm" type="button" data-copy-url="${esc(url)}">Copy link</button>
                </div>
              </div>`;
            })
            .join("")}</div>`
        : `<p class="page-sub">Chưa có sự kiện sắp diễn ra nào đang công khai.</p>`;

      const recentRegsHtml = recentRegs.length
        ? `<div class="overview-list">${recentRegs
            .map((r) => {
              const digits = phoneDigits(r.phone);
              return `<div class="overview-row">
                <div class="overview-row-main">
                  <strong>${esc(r.full_name)} <span class="badge badge--${esc(r.status)}">${esc(REG_STATUS_LABEL[r.status] || r.status)}</span></strong>
                  <span class="overview-row-sub">${esc(r.activity_title)} · ${esc(formatVnDateTime(r.created_at))}</span>
                </div>
                <div class="btn-row">
                  ${digits ? `<a class="btn btn--ghost btn--sm" href="https://zalo.me/${esc(digits)}" target="_blank" rel="noopener">Zalo ↗</a>` : ""}
                  <button class="btn btn--outline btn--sm" type="button" data-go-tab="registrations" data-event-id="${esc(r.event_id)}" data-reg-id="${esc(r.id)}" data-go-status="${esc(r.status)}">Mở đơn</button>
                </div>
              </div>`;
            })
            .join("")}</div>`
        : `<p class="page-sub">Chưa có đơn đăng ký nào.</p>`;

      const kpiCards = [];
      if (can("tasks.read")) {
        kpiCards.push(`<button class="kpi-card ${overdueTasks > 0 ? "kpi-card--warn" : ""}" type="button" data-go-tab="tasks">
          <span class="kpi-label">Nhiệm vụ đang mở</span>
          <strong class="kpi-value">${openTasks}</strong>
          <span class="kpi-foot">${overdueTasks > 0 ? `${overdueTasks} quá hạn` : `${Number(data.tasks?.mine || 0)} giao cho bạn`}</span>
        </button>`);
      }
      if (can("registrations.read")) {
        kpiCards.push(`<button class="kpi-card ${newRegs > 0 ? "kpi-card--accent" : ""}" type="button" data-go-tab="registrations" data-go-status="new">
          <span class="kpi-label">Đăng ký mới</span>
          <strong class="kpi-value">${newRegs}</strong>
          <span class="kpi-foot">${esc(data.receptionEvent?.title || "Chưa có sự kiện sắp tới")}</span>
        </button>`);
      }
      if (can("events.read")) {
        kpiCards.push(`<button class="kpi-card" type="button" data-go-tab="events">
          <span class="kpi-label">Sự kiện tới</span>
          <strong class="kpi-value">${data.events?.upcomingCount || 0}</strong>
          <span class="kpi-foot">${data.events?.pastCount || 0} đã tổ chức</span>
        </button>`);
      }
      if (can("posts.read") && !can("registrations.read")) {
        kpiCards.push(`<button class="kpi-card ${pendingPosts > 0 ? "kpi-card--warn" : ""}" type="button" data-go-tab="posts">
          <span class="kpi-label">Bài chờ duyệt</span>
          <strong class="kpi-value">${pendingPosts}</strong>
          <span class="kpi-foot">${Number(data.posts?.published || 0)} đã đăng · ${Number(data.posts?.draft || 0)} nháp</span>
        </button>`);
      }
      const newFeedbacks = Number(data.feedbacks?.new || 0);
      const totalReviewQueue =
        (can("posts.read") ? pendingPosts : 0) +
        (can("reflections.read") ? pendingRefs + newFeedbacks : 0) +
        (can("media.read") ? pendingPhotos : 0);
      if (can("media.read") || can("reflections.read")) {
        const destTab =
          pendingPosts > 0 && can("posts.read")
            ? "posts"
            : pendingRefs > 0 && can("reflections.read")
              ? "reflections"
              : newFeedbacks > 0 && can("reflections.read")
                ? "feedbacks"
                : "timeline";
        const queueParts = [
          can("posts.read") ? `${pendingPosts} bài` : "",
          can("media.read") ? `${pendingPhotos} ảnh` : "",
          can("reflections.read") ? `${pendingRefs} lưu bút` : "",
          can("reflections.read") && newFeedbacks > 0 ? `${newFeedbacks} góp ý` : "",
        ].filter(Boolean);
        kpiCards.push(`<button class="kpi-card ${totalReviewQueue > 0 ? "kpi-card--warn" : ""}" type="button" data-go-tab="${destTab}">
          <span class="kpi-label">Chờ duyệt &amp; Phản hồi</span>
          <strong class="kpi-value">${totalReviewQueue}</strong>
          <span class="kpi-foot">${queueParts.join(" · ")}</span>
        </button>`);
      }

      const rightPanelHtml = can("registrations.read")
        ? `<section class="panel-box">
            <div class="panel-box-head panel-box-head--row">
              <h2>${esc(data.receptionEvent?.title || "Đón khách")}</h2>
              <button class="btn btn--ghost btn--sm" type="button" data-go-tab="registrations">Đón khách →</button>
            </div>
            ${recentRegsHtml}
          </section>`
        : `<section class="panel-box">
            <div class="panel-box-head">
              <h2>Bắt đầu nhanh</h2>
            </div>
            <div class="btn-row" style="flex-wrap:wrap;">
              ${can("timeline.read") ? '<button class="btn btn--primary btn--sm" type="button" data-go-tab="timeline">Mở Timeline</button>' : ""}
              ${can("tasks.read") ? '<button class="btn btn--outline btn--sm" type="button" data-go-tab="tasks">Nhiệm vụ của tôi</button>' : ""}
              ${can("posts.draft") ? '<button class="btn btn--outline btn--sm" type="button" data-go-tab="posts">Bài viết</button>' : ""}
              ${can("media.read") ? `<a class="btn btn--outline btn--sm" href="${mediaPath}">Kho ảnh</a>` : ""}
            </div>
          </section>`;

      const charts = data.charts || {};
      const trendSeries = Array.isArray(charts.registrationTrend30d) ? charts.registrationTrend30d : [];
      const eventPerf = Array.isArray(charts.eventPerformance) ? charts.eventPerformance : [];
      const taskBreak = charts.taskBreakdown || {};
      const regStatus = charts.registrationStatus || null;
      const showTrendChart = can("registrations.read") && trendSeries.length > 0;
      const showDonutChart = can("tasks.read") || (can("registrations.read") && Boolean(regStatus));
      const showEventChart = can("events.read") && can("registrations.read") && eventPerf.length > 0;
      if (!state.overviewChartDays) state.overviewChartDays = 30;
      if (!state.overviewDonutMode) state.overviewDonutMode = can("tasks.read") ? "tasks" : "registrations";

      const overviewChartsHtml =
        showTrendChart || showDonutChart || showEventChart
          ? `<div class="ov-charts-grid ${showTrendChart && showDonutChart ? "ov-charts-grid--split" : ""}">
              ${
                showTrendChart
                  ? `<section class="panel-box ov-chart-card">
                      <div class="panel-box-head panel-box-head--row">
                        <div>
                          <h2>Nhịp Đăng ký &amp; Check-in</h2>
                          <p class="ov-chart-sub">Dữ liệu thực từ D1 theo ngày (không tính đơn hủy).</p>
                        </div>
                        <div class="pill-group" role="group" aria-label="Khoảng thời gian biểu đồ đăng ký">
                          <button class="pill-btn ${state.overviewChartDays === 7 ? "is-active" : ""}" type="button" data-ov-days="7">7N</button>
                          <button class="pill-btn ${state.overviewChartDays === 14 ? "is-active" : ""}" type="button" data-ov-days="14">14N</button>
                          <button class="pill-btn ${state.overviewChartDays === 30 ? "is-active" : ""}" type="button" data-ov-days="30">30N</button>
                        </div>
                      </div>
                      <div class="ov-chart-stage">
                        <canvas id="ov-chart-trend" aria-label="Biểu đồ nhịp đăng ký và check-in"></canvas>
                      </div>
                    </section>`
                  : ""
              }
              ${
                showDonutChart
                  ? `<section class="panel-box ov-chart-card">
                      <div class="panel-box-head panel-box-head--row">
                        <div>
                          <h2 id="ov-donut-title">${state.overviewDonutMode === "tasks" ? "Sức khỏe Nhiệm vụ" : "Phễu Trạng thái Đơn"}</h2>
                          <p class="ov-chart-sub" id="ov-donut-sub">${state.overviewDonutMode === "tasks" ? `${Number(data.tasks?.total || 0)} đầu việc đang theo dõi` : `${Number(data.registrations?.all || 0)} đơn đăng ký sự kiện`}</p>
                        </div>
                        ${
                          can("tasks.read") && can("registrations.read")
                            ? `<div class="pill-group" role="group" aria-label="Chuyển góc nhìn biểu đồ tròn">
                                <button class="pill-btn ${state.overviewDonutMode === "tasks" ? "is-active" : ""}" type="button" data-ov-donut="tasks">Việc</button>
                                <button class="pill-btn ${state.overviewDonutMode === "registrations" ? "is-active" : ""}" type="button" data-ov-donut="registrations">Đơn</button>
                              </div>`
                            : ""
                        }
                      </div>
                      <div class="ov-chart-stage ov-chart-stage--donut">
                        <canvas id="ov-chart-donut" aria-label="Biểu đồ phân bổ trạng thái"></canvas>
                      </div>
                    </section>`
                  : ""
              }
            </div>
            ${
              showEventChart
                ? `<section class="panel-box ov-chart-card ov-chart-card--wide">
                    <div class="panel-box-head panel-box-head--row">
                      <div>
                        <h2>Hiệu suất Sự kiện: Sức chứa · Giữ chỗ · Có mặt thật</h2>
                        <p class="ov-chart-sub">Đối chiếu sức chứa, lượt giữ chỗ và check-in thực tế các sự kiện gần nhất.</p>
                      </div>
                      <button class="btn btn--ghost btn--sm" type="button" data-go-tab="events">Quản lý sự kiện →</button>
                    </div>
                    <div class="ov-chart-stage ov-chart-stage--bar">
                      <canvas id="ov-chart-events" aria-label="Biểu đồ hiệu suất các sự kiện"></canvas>
                    </div>
                  </section>`
                : ""
            }`
          : "";

      const mountOverviewCharts = () => {
        const engine = window.__holariseCharts;
        if (!engine) return;
        const trendCanvas = $("#ov-chart-trend", box);
        if (trendCanvas && showTrendChart) {
          engine.renderOverviewTrend(trendCanvas, trendSeries, state.overviewChartDays).catch(() => {});
        }
        const donutCanvas = $("#ov-chart-donut", box);
        if (donutCanvas && showDonutChart) {
          const isTaskMode = state.overviewDonutMode === "tasks" && can("tasks.read");
          const cfg = isTaskMode
            ? {
                labels: ["Chờ làm", "Đang làm", "Quá hạn", "Hoàn thành"],
                values: [taskBreak.todo || 0, taskBreak.inProgress || 0, taskBreak.overdue || 0, taskBreak.done || 0],
                colors: [engine.PALETTE.stone, engine.PALETTE.info, engine.PALETTE.danger, engine.PALETTE.forest],
                unit: "việc",
              }
            : {
                labels: ["Đơn mới", "Đã liên hệ", "Đã dự", "Đã hủy"],
                values: [regStatus?.new || 0, regStatus?.contacted || 0, regStatus?.attended || 0, regStatus?.cancelled || 0],
                colors: [engine.PALETTE.sunrise, engine.PALETTE.info, engine.PALETTE.forest, engine.PALETTE.stone],
                unit: "đơn",
              };
          engine.renderDoughnut("overview-donut", donutCanvas, cfg).catch(() => {});
        }
        const eventsCanvas = $("#ov-chart-events", box);
        if (eventsCanvas && showEventChart) {
          engine.renderEventPerformance(eventsCanvas, eventPerf).catch(() => {});
        }
      };

      const renderOv = () => {
        box.innerHTML = `
          <div class="overview-kpis">${kpiCards.slice(0, 4).join("")}</div>
          ${overviewChartsHtml}
          <div class="overview-grid">
            <section class="panel-box">
              <div class="panel-box-head panel-box-head--row">
                <h2>Sự kiện sắp tới</h2>
                ${can("events.read") ? '<button class="btn btn--ghost btn--sm" type="button" data-go-tab="events">Tất cả →</button>' : ""}
              </div>
              ${upcomingHtml}
            </section>
            ${rightPanelHtml}
          </div>
        `;

        box.querySelectorAll("[data-ov-days]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const days = Number(btn.getAttribute("data-ov-days") || 30);
            state.overviewChartDays = days;
            box.querySelectorAll("[data-ov-days]").forEach((b) => b.classList.toggle("is-active", b === btn));
            const canvas = $("#ov-chart-trend", box);
            if (canvas) window.__holariseCharts?.renderOverviewTrend(canvas, trendSeries, days).catch(() => {});
          });
        });

        box.querySelectorAll("[data-ov-donut]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const mode = btn.getAttribute("data-ov-donut") || "tasks";
            state.overviewDonutMode = mode;
            box.querySelectorAll("[data-ov-donut]").forEach((b) => b.classList.toggle("is-active", b === btn));
            const titleEl = $("#ov-donut-title", box);
            const subEl = $("#ov-donut-sub", box);
            if (titleEl) titleEl.textContent = mode === "tasks" ? "Sức khỏe Nhiệm vụ" : "Phễu Trạng thái Đơn";
            if (subEl) {
              subEl.textContent =
                mode === "tasks"
                  ? `${Number(data.tasks?.total || 0)} đầu việc đang theo dõi`
                  : `${Number(data.registrations?.all || 0)} đơn đăng ký sự kiện`;
            }
            mountOverviewCharts();
          });
        });

        mountOverviewCharts();
      };
      if (isSilent) renderPreservingUi(box, renderOv);
      else renderOv();
    } catch (err) {
      if (!isSilent) renderErrorState(box, err.message, "overview");
      else toast(err.message, "error");
    }
  }

  /* =========================================================================
     TAB 1: REGISTRATIONS & 1-TAP CHECK-IN
     ========================================================================= */
  let receptionTimer;
  const isRegistrationTab = tab => tab === "registrations" || tab === "proposals";
  const phoneDigits = phone => String(phone || "").includes("@") ? "" : String(phone || "").replace(/\D/g, "");
  const eventWhen = ev => [ev.date?.split("-").reverse().join("/"), ev.time].filter(Boolean).join(" · ");

  function registrationParams() {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(state.regFilter)) {
      if (value) params.set(key, value);
    }
    // Pin actions and exports to the list on screen, but keep automatic selection on reload.
    if (state.regEvent) params.set("eventId", state.regEvent.id);
    return params;
  }

  function renderReceptionHeading() {
    const { scope } = state.regFilter;
    const titles = { event: "Đón khách", history: "Lịch sử đăng ký", proposals: "Đề xuất hợp tác", other: "Đơn chưa gắn sự kiện" };
    const descriptions = {
      proposals: "Liên hệ từ các cá nhân, câu lạc bộ, trường học và tổ chức muốn hợp tác với HolaRise.",
      other: "Các đơn chưa xác định được sự kiện được lưu tại đây để đối chiếu.",
    };
    $("#reg-title").textContent = titles[scope];
    $("#reg-summary").textContent = descriptions[scope] || "";
    $("#reg-summary").hidden = !descriptions[scope];
    $("#reg-events-link").hidden = !["history", "other"].includes(scope);
  }

  function renderReceptionFilters(data) {
    const { scope, status } = state.regFilter;
    const ev = data.event;
    const history = scope === "history";
    const forEvent = scope === "event" || history;
    const selector = $("#reg-event-filter");
    const choices = !history && scope === "event" ? data.events : [];
    $("#reg-event").hidden = !ev && !choices.length;
    $("#reg-event-name").textContent = ev?.title || "Chọn một sự kiện khác";
    $("#reg-phase").textContent = history ? "Lịch sử" : ev?.ongoing ? "Đang diễn ra" : "Sắp diễn ra";
    $("#reg-phase").hidden = !ev;
    $("#reg-date").textContent = ev ? eventWhen(ev) : "";
    $("#reg-event-choice").hidden = !choices.length || (choices.length === 1 && !!ev);
    selector.replaceChildren(...choices.map(item => new Option(
      eventWhen(item) + " · " + item.title, item.id, false, ev?.id === item.id)));
    if (!ev) selector.selectedIndex = -1;

    const show = !forEvent || !!ev;
    const stats = $("#reg-stats");
    stats.hidden = $("#reg-toolbar").hidden = !show;
    $("#btn-export-csv").disabled = !show || !data.total;
    setBadgeCount(["badge-new-regs", "badge-new-regs-mobile"], data.badges.new);
    setBadgeCount(["badge-proposals"], data.badges.proposals);
    if (!show) return;
    const tabs = forEvent
      ? [["active", "Đã đăng ký"], ["attended", "Đã có mặt"], ["cancelled", "Đã hủy"]]
      : [["", "Tất cả"], ["new", "Mới nhận"], ["contacted", "Đã liên hệ"], ["cancelled", "Đã đóng"]];
    if (history) tabs.unshift(["", "Tất cả"]);
    if (forEvent && ["new", "contacted"].includes(status)) tabs.splice(1, 0, [status, REG_STATUS_LABEL[status]]);
    const previous = stats.contains(document.activeElement);
    stats.innerHTML = tabs.map(([key, label]) =>
      `<button class="stat-chip${status === key ? " is-active" : ""}" type="button" data-reg-status="${key}" aria-pressed="${status === key}">
        <span class="stat-label">${label}</span><strong class="stat-num">${data.counts[key || "all"]}</strong>
      </button>`).join("");
    if (previous) stats.querySelector(".is-active")?.focus({ preventScroll: true });
  }

  function renderRegistrationsTable() {
    const box = $("#regs-container");
    const { scope, q, status } = state.regFilter;
    const proposals = scope === "proposals";
    const reception = scope === "event";
    const canWrite = (reception || proposals) && hasPermission("registrations.write");
    $("#regs-pagination").hidden = state.registrations.length >= state.regTotal;
    $("#regs-pagination-meta").textContent = `Đã tải ${state.registrations.length} / ${state.regTotal}`;
    if (!state.registrations.length) {
      if ((reception || scope === "history") && !state.regEvent) {
        const selected = state.regFilter.eventId || state.regFilter.activity;
        renderEmptyState(box, selected ? "Sự kiện này không có trong danh sách" : "Chưa có sự kiện sắp tới",
          "Bạn có thể xem lại danh sách khách của từng buổi trong mục Sự kiện.");
        box.firstElementChild.insertAdjacentHTML("beforeend",
          '<button type="button" class="btn btn--outline" data-go-tab="events" data-past>Xem sự kiện đã kết thúc</button>');
      } else {
        const filtered = q || (status && status !== "active");
        renderEmptyState(box, filtered ? "Không có kết quả phù hợp" : proposals ? "Chưa có đề xuất hợp tác"
          : scope === "other" ? "Không có đơn cần đối chiếu" : "Chưa có người đăng ký",
          filtered ? "Thử đổi từ khóa hoặc chọn trạng thái khác." : "");
      }
      return;
    }
    const unit = proposals ? "đề xuất" : "đơn";
    box.innerHTML = `<div tabindex="0" role="region" aria-labelledby="reg-table-caption" class="table-wrapper">
      <table class="cms-table">
        <caption id="reg-table-caption">Hiển thị ${state.registrations.length} / ${state.regTotal} ${unit} · Mới nhất trước</caption>
        <thead><tr>
          <th>${proposals ? "Người liên hệ" : "Người đăng ký"}</th>
          <th>Liên hệ</th><th>Trạng thái</th><th>Thao tác</th>
        </tr></thead>
        <tbody>${state.registrations.map(r => {
          const digits = phoneDigits(r.phone);
          const statusLabel = proposals || scope === "other"
            ? ({ cancelled: "Đã đóng", attended: "Cần đối chiếu" })[r.status] : "";
          return `<tr>
            <th scope="row">${esc(r.full_name)}
              ${r.organization ? `<span class="cell-sub">${esc(r.organization)}</span>` : ""}
              ${scope === "other" ? `<span class="cell-sub">${esc(r.activity_title)}</span>` : ""}
              <span class="cell-sub">${esc(formatVnDateTime(r.created_at))}</span>
            </th>
            <td>
              ${digits ? `<a class="quick-link" href="tel:${digits}">${esc(r.phone)}</a> · <a class="quick-link" href="https://zalo.me/${digits}" target="_blank" rel="noopener">Zalo ↗</a>` : esc(r.phone)}
              ${r.email && r.email !== r.phone ? `<span class="cell-sub">${esc(r.email)}</span>` : ""}
            </td>
            <td>
              <span class="badge badge--${esc(r.status)}">${esc(statusLabel || REG_STATUS_LABEL[r.status])}</span>
              ${r.admin_note ? `<span class="cell-sub">${esc(r.admin_note)}</span>` : ""}
            </td>
            <td><div class="reg-quick-actions">
              ${canWrite && reception && ["new", "contacted"].includes(r.status) ? `<button class="btn btn--primary btn--sm" type="button" data-quick-reg-status="${esc(r.id)}" data-next-status="attended">Check-in</button>` : ""}
              ${canWrite && proposals && r.status === "new" ? `<button class="btn btn--primary btn--sm" type="button" data-quick-reg-status="${esc(r.id)}" data-next-status="contacted">Đã liên hệ</button>` : ""}
              <button class="btn btn--outline btn--sm" type="button" data-open-reg="${esc(r.id)}">Chi tiết</button>
            </div></td>
          </tr>`;
        }).join("")}</tbody>
      </table>
    </div>`;
  }

  async function loadRegistrations(append = false, { silent = false, preserveLoadedCount = false } = {}) {
    if (!isRegistrationTab(state.activeTab)) return;
    const seq = ++state.regSeq;
    const box = $("#regs-container");
    const qs = registrationParams();
    const limit = preserveLoadedCount ? Math.max(50, state.registrations.length) : 50;
    qs.set("limit", String(limit));
    qs.set("offset", String(append ? state.registrations.length : 0));
    $("#btn-load-more-regs").disabled = $("#btn-export-csv").disabled = true;
    if (!append && !silent) {
      $("#regs-pagination").hidden = true;
      renderSkeleton(box, 3);
    }
    try {
      const data = await api(`/api/admin/registrations?${qs}`);
      if (seq !== state.regSeq) return;
      const filter = state.regFilter;
      if (data.scope !== filter.scope && !(filter.activity && data.scope === "history")) {
        throw new Error("Vui lòng tải lại trang để cập nhật danh sách.");
      }
      if (data.event) {
        filter.scope = data.scope;
        if (filter.activity) {
          filter.eventId = data.event.id;
          filter.activity = "";
        }
        renderReceptionHeading();
        syncUrlParams();
      }
      state.registrations = append && (!state.regEvent || state.regEvent.id === data.event?.id)
        ? [...state.registrations, ...data.items] : data.items;
      state.regEvent = data.event;
      state.regTotal = data.total;
      renderReceptionFilters(data);
      if (silent) renderPreservingUi(box, renderRegistrationsTable);
      else renderRegistrationsTable();
      clearTimeout(receptionTimer);
      const delay = Date.parse(data.event?.endIso) - Date.now();
      if (filter.scope === "event" && delay > 0 && delay < 2147483000) {
        receptionTimer = setTimeout(() => {
          $("#reg-dialog").close();
          switchTab("registrations");
          toast("Buổi gặp đã kết thúc. Danh sách khách được lưu trong mục Sự kiện.");
        }, delay + 500);
      }
    } catch (err) {
      if (seq !== state.regSeq) return;
      $("#regs-pagination").hidden = $("#reg-stats").hidden = true;
      renderErrorState(box, err.message, state.activeTab);
    } finally {
      if (seq === state.regSeq) $("#btn-load-more-regs").disabled = false;
    }
  }

  function openRegDialog(id) {
    const reg = state.registrations.find((r) => r.id === id);
    if (!reg) return;
    $("#reg-detail-id").value = reg.id;
    $("#reg-detail-id").dataset.original = reg.status;
    const { scope } = state.regFilter;
    const forEvent = scope === "event" || scope === "history";
    const admin = window.__holariseManager.isEffectiveSuperAdmin();
    $("#reg-dialog-title").textContent = scope === "proposals" ? "Đề xuất hợp tác" : "Chi tiết đơn đăng ký";
    const status = $("#reg-detail-status");
    status.replaceChildren(...Object.entries(REG_STATUS_LABEL)
      .filter(([key]) => key !== "attended" || forEvent && reg.status !== "cancelled")
      .map(([key, label]) => new Option(!forEvent && key === "cancelled" ? "Đã đóng" : label, key)));
    if (!forEvent && reg.status === "attended") status.add(new Option("Cần đối chiếu", "attended"));
    status.value = reg.status;
    status.disabled = scope === "history" || scope === "other";
    $("#btn-delete-reg").hidden = !admin || status.disabled;
    $("#btn-reg-to-member").hidden = !hasPermission("members.write") || scope !== "event";
    $("#reg-detail-note").value = reg.admin_note || "";
    showAlert($("#reg-detail-alert"), "");

    const digits = phoneDigits(reg.phone);
    $("#reg-detail-meta").innerHTML = `
      <dt>Mã đơn</dt><dd><code>${esc(reg.id)}</code></dd>
      <dt>Thời gian gửi</dt><dd>${esc(formatVnDateTime(reg.created_at))}</dd>
      <dt>Họ và tên</dt><dd><strong>${esc(reg.full_name)}</strong></dd>
      <dt>SĐT / Zalo</dt><dd>${esc(reg.phone)} ${digits ? `· <a class="quick-link" href="https://zalo.me/${esc(digits)}" target="_blank" rel="noopener">Mở Zalo ↗</a>` : ""}</dd>
      <dt>Email</dt><dd>${reg.email ? esc(reg.email) : "—"}</dd>
      <dt>${forEvent ? "Sự kiện" : "Nội dung"}</dt><dd>${esc(state.regEvent?.title || reg.activity_title)}${reg.role && reg.role !== reg.activity_title ? ` (${esc(reg.role)})` : ""}</dd>
      <dt>Đơn vị / Trường</dt><dd>${reg.organization ? esc(reg.organization) : "—"}</dd>
      <dt>Lời nhắn</dt><dd style="white-space:pre-wrap;">${reg.note ? esc(reg.note) : "—"}</dd>
      <dt>Đồng bộ Sheet</dt><dd><span class="badge badge--${esc(reg.sync_status)}">${esc(SYNC_STATUS_LABEL[reg.sync_status] || reg.sync_status)}</span>${reg.sync_error ? ` — ${esc(reg.sync_error)}` : ""}</dd>
    `;

    const shotWrap = $("#reg-bug-shot-wrap");
    if (reg.bug_screenshot_url) {
      shotWrap.hidden = false;
      $("#reg-bug-shot-link").href = reg.bug_screenshot_url;
      $("#reg-bug-shot-img").src = reg.bug_screenshot_url;
    } else {
      shotWrap.hidden = true;
    }

    $("#reg-dialog").showModal();
  }

  /* =========================================================================
     TAB 2: EVENTS
     ========================================================================= */
  function getEventEffectiveKind(ev) {
    if (!ev) return "upcoming";
    if (ev.effectiveKind === "past" || ev.effectiveKind === "upcoming") return ev.effectiveKind;
    const override = String(ev.stageOverride || "auto").toLowerCase();
    if (override === "memory") return "past";
    if (override === "invite") return "upcoming";
    if (ev.kind === "past") return "past";
    const dateStr = String(ev.date || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      const todayVn = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Ho_Chi_Minh",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
      if (dateStr < todayVn) return "past";
    }
    return "upcoming";
  }

  function renderEventsList() {
    const box = $("#events-container");
    const q = state.eventSearch.trim().toLowerCase();
    const filtered = state.events.filter((ev) => {
      const effectiveKind = ev.receptionFinished ? "past" : getEventEffectiveKind(ev);
      if (state.eventFilter === "upcoming" && (!ev.canReceiveGuests || ev.ongoing)) return false;
      if (state.eventFilter === "ongoing" && !ev.ongoing) return false;
      if (state.eventFilter === "past" && (ev.status !== "published" || effectiveKind !== "past")) return false;
      if (state.eventFilter === "draft" && ev.status !== "draft") return false;
      if (q) {
        const hay = `${ev.title} ${ev.location} ${ev.type} ${ev.dateDisplay}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      renderEmptyState(
        box,
        state.events.length ? "Không tìm thấy sự kiện phù hợp" : "Chưa có sự kiện nào",
        state.events.length
          ? "Thử đổi bộ lọc hoặc từ khóa tìm kiếm."
          : "Tạo buổi Workshop hoặc Chiến dịch đầu tiên để mở giữ chỗ trên website.",
        state.events.length ? "" : "+ Đăng sự kiện mới",
        "new-event"
      );
      return;
    }

    box.innerHTML = `<div class="item-list">${filtered
      .map((ev) => {
        const effectiveKind = ev.receptionFinished ? "past" : getEventEffectiveKind(ev);
        const phase = ev.closureReason === "cancelled" ? "Đã hủy" : ev.closureReason === "postponed" ? "Tạm hoãn"
          : ev.ongoing ? "Đang diễn ra" : effectiveKind === "past" ? "Đã kết thúc" : "Sắp diễn ra";
        const slug = ev.slug || ev.id;
        const invitePath = `/su-kien/${slug}/`;
        const inviteFullUrl = `${SITE_ORIGIN}${invitePath}`;
        const webBooked = Number(ev.webBookedCount || 0);
        const totalBooked = webBooked + Number(ev.externalBooked || 0);
        const isFull = ev.seatCapacity > 0 && totalBooked >= ev.seatCapacity;
        const seatLabel =
          ev.seatCapacity > 0
            ? `${totalBooked} / ${ev.seatCapacity} chỗ (${webBooked} web)`
            : `${webBooked} đơn web`;

        return `<article class="item-row">
          <img class="item-thumb" src="${esc(ev.image)}" alt="${esc(ev.imageAlt || ev.title)}" loading="lazy">
          <div class="item-body">
            <div class="item-meta">
              <span class="badge badge--${effectiveKind === "upcoming" ? "new" : "past"}">${phase}</span>
              <span class="badge badge--${esc(ev.status)}">${ev.status === "published" ? "Công khai" : "Nháp"}</span>
              ${ev.rsvpClosed ? `<span class="badge badge--cancelled">Khóa giữ chỗ</span>` : ""}
              ${ev.stageOverride === "memory" ? `<span class="badge badge--attended">Ép Kỷ niệm</span>` : ev.stageOverride === "invite" ? `<span class="badge badge--pending">Ép Thư mời</span>` : ""}
              <span class="event-seat-pill ${isFull ? "is-full" : ""}">${esc(seatLabel)}</span>
              <span>${esc(ev.dateDisplay || ev.date)}</span>
              ${ev.time ? `<span>· ${esc(ev.time)}</span>` : ""}
              ${ev.zaloGroupUrl ? `<span>· Zalo riêng</span>` : ""}
            </div>
            <h3>${esc(ev.title)}</h3>
            <p class="item-excerpt">${esc(ev.location || "")}${ev.summary ? ` — ${esc(ev.summary)}` : ""}</p>
          </div>
          <div class="item-actions">
            ${hasPermission("registrations.read") && (ev.canReceiveGuests || ev.status === "published" || webBooked) ?
              `<button class="btn btn--primary btn--sm" type="button" data-go-tab="registrations" data-event-id="${esc(ev.id)}" data-reg-scope="${ev.canReceiveGuests ? "event" : "history"}">${ev.canReceiveGuests ? "Đón khách" : "Danh sách khách"}</button>` : ""}
            <button class="btn btn--outline btn--sm" type="button" data-event-command="${esc(ev.id)}">Điều hành</button>
            ${ev.status === "published" ? `<button class="btn btn--outline btn--sm" type="button" data-copy-url="${esc(inviteFullUrl)}">Copy link</button>` : ""}
            <details class="action-menu">
              <summary class="btn btn--ghost btn--sm" aria-label="Thao tác khác">⋯</summary>
              <div class="action-menu-popover">
                ${ev.status === "published" ? `<button type="button" class="action-menu-item" data-invite-personal="${esc(inviteFullUrl)}" data-invite-title="${esc(ev.title)}">Mời theo tên Zalo</button>` : ""}
                ${ev.status === "published" ? `<a class="action-menu-item" href="${esc(invitePath)}" target="_blank" rel="noopener">Mở trang sự kiện ↗</a>` : ""}
                <button type="button" class="action-menu-item" data-edit-event="${esc(ev.id)}">Chỉnh sửa thông tin</button>
                <button type="button" class="action-menu-item" data-dup-event="${esc(ev.id)}">Nhân bản sự kiện</button>
                <button type="button" class="action-menu-item is-danger" data-delete-event="${esc(ev.id)}">Xóa sự kiện</button>
              </div>
            </details>
          </div>
        </article>`;
      })
      .join("")}</div>`;
  }

  // Capture before switchTab normalizes the URL. Never reopen on list refresh.
  let requestedEdit = new URLSearchParams(location.search).get("edit");
  async function loadEvents({ silent = false } = {}) {
    const box = $("#events-container");
    const isSilent = Boolean(silent && state.events.length > 0 && box && box.children.length);
    if (!isSilent) renderSkeleton(box, 3);
    try {
      const data = await api("/api/admin/events?limit=150");
      state.events = data.items || [];
      if (isSilent) renderPreservingUi(box, renderEventsList);
      else renderEventsList();
      if (requestedEdit && state.activeTab === "events" && window.__holariseManager?.hasPerm("events.write")) {
        const id = requestedEdit;
        requestedEdit = null;
        try {
          const event = state.events.find(item => item.id === id) ||
            (await api("/api/admin/events/" + encodeURIComponent(id))).item;
          if (event && state.activeTab === "events") openEventDialog(event);
        } catch (err) {
          toast(err.message, "error");
        }
      }
    } catch (err) {
      if (!isSilent) renderErrorState(box, err.message, "events");
      else toast(err.message, "error");
    }
  }

  function openEventDialog(ev = null) {
    const form = $("#event-form");
    form.reset();
    showAlert($("#ev-alert"), "");
    $("#event-dialog-title").textContent = ev && ev.id ? "Chỉnh sửa sự kiện" : "Đăng sự kiện mới";

    $("#ev-id").value = ev ? ev.id || "" : "";
    $("#ev-kind").value = ev ? getEventEffectiveKind(ev) : "upcoming";
    $("#ev-status").value = ev ? ev.status || "published" : "published";
    $("#ev-sort-order").value = ev ? Number(ev.sortOrder || 0) : 0;
    $("#ev-title").value = ev ? ev.title || "" : "";
    $("#ev-title-en").value = ev ? ev.titleEn || "" : "";
    const typeSelect = $("#ev-type");
    typeSelect.querySelector("[data-saved-type]")?.remove();
    const savedType = ev?.type || "HolaHeart · Giá trị sống";
    if (!Array.from(typeSelect.options).some((option) => option.value === savedType)) {
      const option = new Option(savedType, savedType);
      option.dataset.savedType = "";
      typeSelect.add(option);
    }
    typeSelect.value = savedType;
    $("#ev-date").value = ev && /^\d{4}-\d{2}-\d{2}$/.test(ev.date) ? ev.date : "";
    $("#ev-date-display").value = ev ? ev.dateDisplay || "" : "";
    $("#ev-time").value = ev?.time || "";
    $("#ev-location").value = ev?.location || "";
    $("#ev-fee").value = ev?.fee || "";
    $("#ev-zalo-url").value = ev ? ev.zaloGroupUrl || "" : "";
    if ($("#ev-youtube-url")) $("#ev-youtube-url").value = ev ? ev.youtubeUrl || "" : "";

    const savedAudioUrl = ev ? String(ev.reelAudioUrl || "").trim() : "";
    const savedAudioTitle = ev ? String(ev.reelAudioTitle || "").trim() : "";
    const isPresetAudio =
      savedAudioUrl === "" ||
      savedAudioUrl === "preset:holaheart" ||
      savedAudioUrl === "preset:holagreen" ||
      savedAudioUrl === "preset:holaconnect" ||
      savedAudioUrl === "preset:silent";
    if ($("#ev-reel-audio-mode")) {
      $("#ev-reel-audio-mode").value = isPresetAudio ? savedAudioUrl : "custom";
    }
    if ($("#ev-reel-audio-title")) {
      $("#ev-reel-audio-title").value = savedAudioTitle;
    }
    if ($("#ev-reel-audio-url")) {
      $("#ev-reel-audio-url").value = isPresetAudio ? "" : savedAudioUrl;
    }
    if ($("#ev-reel-custom-wrap")) {
      $("#ev-reel-custom-wrap").hidden = isPresetAudio;
    }
    const evAudioPreview = $("#ev-reel-audio-preview");
    const evAudioPlayerWrap = $("#ev-reel-audio-player-wrap");
    if (evAudioPreview) {
      evAudioPreview.pause();
      if (!isPresetAudio && savedAudioUrl) {
        evAudioPreview.src = savedAudioUrl;
        if (evAudioPlayerWrap) evAudioPlayerWrap.hidden = false;
      } else {
        evAudioPreview.removeAttribute("src");
        if (evAudioPlayerWrap) evAudioPlayerWrap.hidden = true;
      }
    }
    if ($("#ev-reel-audio-status")) {
      $("#ev-reel-audio-status").textContent = "Hỗ trợ MP3, M4A, OGG, WAV (tối đa 15 MB qua Drive hoặc 8 MB qua KV).";
    }
    $("#ev-seats").value = ev ? ev.seats || "" : "";
    $("#ev-seat-capacity").value = ev ? Number(ev.seatCapacity || 0) : 0;
    $("#ev-external-booked").value = ev ? Number(ev.externalBooked || 0) : 0;
    $("#ev-show-seat-bar").checked = ev ? Boolean(ev.showSeatBar) : false;
    $("#ev-summary").value = ev ? ev.summary || "" : "";
    $("#ev-summary-en").value = ev ? ev.summaryEn || "" : "";
    $("#ev-highlights").value = ev && Array.isArray(ev.highlights) ? ev.highlights.join("\n") : "";
    $("#ev-participants").value = ev ? ev.participants || "" : "";

    const imgUrl = ev && ev.image ? ev.image : "/assets/images/events/holaheart-2026-11-15/07-speaker-sharing.jpg";
    $("#ev-image").value = imgUrl;
    $("#ev-image-preview").src = imgUrl;
    $("#ev-image-alt").value = ev ? ev.imageAlt || "" : "";
    $("#ev-image-meta").textContent = "Tải ảnh trực tiếp lên Google Drive, chọn từ Album sự kiện hoặc bấm Cắt khung nếu cần.";

    state.editingEventAlbumId = ev?.album?.id || "";
    const pickBtn = $("#btn-ev-pick-album");
    if (pickBtn) {
      const count = Number(ev?.album?.photoCount || 0);
      pickBtn.textContent = count > 0 ? `Chọn ảnh thật từ Album (${count})` : "Chọn ảnh thật từ Album";
    }
    const pickerBox = $("#ev-album-picker");
    if (pickerBox) {
      pickerBox.hidden = true;
      pickerBox.innerHTML = "";
    }

    const filters = new Set(ev?.filters || []);
    $$('input[name="filters"]', form).forEach((cb) => {
      cb.checked = filters.has(cb.value);
    });

    $("#event-dialog").showModal();
  }

  /* =========================================================================
     TAB 3: POSTS & SAFE MARKDOWN LIVE PREVIEW
     ========================================================================= */
  const STORY_CATEGORY = "Chuyện chúng mình";
  const hasPermission = (key) => window.__holariseManager?.hasPerm(key) ?? (state.isSoleAdmin || state.permissions.includes(key));
  const isStory = () => $("#post-category").value === STORY_CATEGORY;
  // Keep the preview in sync with isPostImageUrl in functions/_lib/validation.js.
  function postImagePath(url) {
    if (!url || url.length > 500 || url.includes("..")) return false;
    if (/^\/api\/media\/drive\/[a-zA-Z0-9_-]{10,128}$/.test(url)) return true;
    const key = url.match(/^\/api\/media\/([a-zA-Z0-9._-]{6,96})$/);
    if (key) return !/^(vid|aud)-|\.(mp4|webm|mov|mp3|m4a|ogg|wav|svg|html)$/i.test(key[1]);
    return /^\/assets\/images\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:jpe?g|png|webp|avif)$/i.test(url);
  }
  let postEditor = null;

  function updatePostCover() {
    const preview = $("#post-image-preview");
    const url = $("#post-image").value.trim();
    const valid = postImagePath(url) || (!isStory() && /^(?:https:\/\/|\/assets\/)/.test(url));
    preview.hidden = !valid;
    if (valid) preview.src = url;
    else preview.removeAttribute("src");
    $('[data-open-crop="post-image"]').hidden = !valid || !hasPermission("media.upload");
  }

  function updatePostFields() {
    const story = isStory();
    const status = $("#post-status").value;
    const id = $("#post-id").value;
    $("#post-location-field").hidden = !story;
    $("#post-filters").hidden = story;
    $("#post-review-note-field").hidden = !hasPermission("posts.publish") || (status !== "changes_requested" && !$("#post-review-note").value);
    $("#post-dialog-title").textContent = story ? (id ? "Sửa chuyện" : "Viết chuyện") : (id ? "Chỉnh sửa bài viết" : "Viết bài mới");
    $('#post-form button[type="submit"]').textContent = {
      draft: "Lưu nháp", pending_review: "Gửi duyệt", changes_requested: "Gửi góp ý", published: postEditor?.published ? "Cập nhật bài" : "Đăng bài",
    }[status] || "Lưu bài viết";
    updatePostCover();
    if (!$("#post-preview-pane").hidden) renderPostPreview();
  }

  // Keep files only in this dialog until the writer confirms the captions.
  function clearPostPhotos() {
    for (const img of $$("#post-photo-list img")) {
      if (img.src.startsWith("blob:")) URL.revokeObjectURL(img.src);
    }
    $("#post-photo-list").replaceChildren();
    $("#post-photo-message").textContent = "";
    $("#post-photo-queue").hidden = true;
  }

  function queuePostPhoto(file = null) {
    if (!postEditor || postEditor.uploading || postEditor.saving) return;
    const list = $("#post-photo-list");
    const row = document.createElement("div");
    row.className = "post-photo-row";
    row.innerHTML = `<img alt="" hidden><div>
      ${file ? "" : '<input data-photo-url type="text" maxlength="500" aria-label="Đường dẫn ảnh" placeholder="Đường dẫn ảnh công khai trên HolaRise">'}
      <input data-photo-caption type="text" aria-label="Chú thích ảnh" maxlength="240" placeholder="Chú thích ảnh" required>
      </div><button type="button" class="btn btn--ghost btn--sm">Bỏ ảnh</button>`;
    const img = $("img", row);
    if (file) {
      row.photoFile = file;
      img.src = URL.createObjectURL(file);
      img.hidden = false;
    } else {
      const input = $("[data-photo-url]", row);
      input.addEventListener("input", () => {
        const url = input.value.trim();
        img.hidden = !postImagePath(url);
        if (!img.hidden) img.src = url;
        else img.removeAttribute("src");
      });
    }
    $("button", row).addEventListener("click", () => {
      if (file) URL.revokeObjectURL(img.src);
      row.remove();
      if (!list.children.length) clearPostPhotos();
    });
    $("#post-photo-queue").hidden = false;
    list.append(row);
    if (list.children.length === 1) $("input", row).focus();
  }

  const postPhotoControls = "#post-photo-queue :is(button,input), .post-photo-tools button, #post-tab-preview, #post-form [type=submit], #post-form [data-md-insert]";

  async function insertPostPhotos() {
    const editor = postEditor;
    const rows = $$("#post-photo-list .post-photo-row");
    if (!editor || !rows.length || editor.uploading || editor.saving) return;
    const msg = $("#post-photo-message");
    for (const row of rows) {
      const caption = $("[data-photo-caption]", row);
      const url = $("[data-photo-url]", row);
      if (url && !postImagePath(url.value.trim())) {
        msg.textContent = "Dán đường dẫn ảnh bắt đầu bằng /api/media/ hoặc /assets/images/.";
        url.focus();
        return;
      }
      if (!caption.value.trim() || /[\[\]]/.test(caption.value)) {
        msg.textContent = "Thêm chú thích cho từng ảnh, không dùng dấu ngoặc vuông.";
        caption.focus();
        return;
      }
    }
    const ta = $("#post-content");
    const buttons = $$(postPhotoControls);
    editor.uploading = true;
    ta.readOnly = true;
    buttons.forEach(el => el.disabled = true);
    try {
      const lines = [];
      for (const row of rows) {
        if (row.photoFile && !row.uploadedUrl) {
          msg.textContent = `Đang tải ảnh ${lines.length+1}/${rows.length}…`;
          const result = await uploadImageAsset({ file: row.photoFile, category: "bai-viet" });
          if (editor !== postEditor) return;
          if (!postImagePath(result.url)) throw new Error("Ảnh chưa có đường dẫn hợp lệ. Bạn hãy thử lại.");
          row.uploadedUrl = result.url;
        }
        const url = row.uploadedUrl || $("[data-photo-url]", row).value.trim();
        lines.push(`![${$("[data-photo-caption]", row).value.trim()}](${url})`);
      }
      const offset = ta.selectionEnd ?? ta.value.length;
      const insert = (offset ? "\n\n" : "") + lines.join("\n\n") + "\n\n";
      if (ta.value.length + insert.length > ta.maxLength) throw new Error("Hãy rút ngắn bài trước khi chèn ảnh.");
      ta.setRangeText(insert, offset, offset, "end");
      clearPostPhotos();
      ta.focus();
      updatePostWordCount();
    } catch (err) {
      if (editor === postEditor) msg.textContent = formatApiError(err);
    } finally {
      if (editor === postEditor) {
        editor.uploading = false;
        ta.readOnly = false;
        buttons.forEach(el => el.disabled = false);
      }
    }
  }

  function renderSafeMarkdownPreview(rawText) {
    const lines = String(rawText || "")
      .split(/\r?\n\s*\r?\n|\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!lines.length) {
      return `<p style="color:var(--ink-muted);">Chưa có nội dung để xem trước.</p>`;
    }

    const formatInline = (line) =>
      esc(line)
        .replace(
          /\[([^\[\]]+)\]\((\/(?:[a-z0-9_-][a-z0-9/_-]*)?(?:#[a-z0-9_-]+)?)\)/g,
          '<a href="$2" target="_blank" rel="noopener">$1</a>'
        )
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

    const out = [];
    let inList = false;
    const closeList = () => {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
    };
    for (const line of lines) {
      if (line.startsWith("- ")) {
        if (!inList) {
          out.push("<ul>");
          inList = true;
        }
        out.push(`<li>${formatInline(line.slice(2).trim())}</li>`);
        continue;
      }
      closeList();
      const photo = line.match(/^!\[([^\[\]]{1,240})\]\(([^)]+)\)$/);
      if (photo && photo[1].trim() && postImagePath(photo[2])) {
        const caption = esc(photo[1].trim());
        out.push(`<figure><img src="${esc(photo[2])}" alt="${caption}"><figcaption>${caption}</figcaption></figure>`);
      } else if (line.startsWith("![")) {
        out.push("<p>Kiểm tra lại chú thích và đường dẫn ảnh.</p>");
      } else if (line.startsWith("### ")) out.push(`<h3>${formatInline(line.slice(4).trim())}</h3>`);
      else if (line.startsWith("## ")) out.push(`<h2>${formatInline(line.slice(3).trim())}</h2>`);
      else if (line.startsWith("> ")) out.push(`<blockquote>${formatInline(line.slice(2).trim())}</blockquote>`);
      else out.push(`<p>${formatInline(line)}</p>`);
    }
    closeList();
    return out.join("\n");
  }

  function updatePostWordCount() {
    const text = ($("#post-content")?.value || "").trim();
    const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
    const mins = Math.max(1, Math.round(words / 180));
    const el = $("#post-word-count");
    if (el) el.textContent = `${words} từ · ~${mins} phút đọc`;
  }

  function renderPostPreview() {
    const preview = $("#post-preview-pane");
    const cover = $("#post-image-preview");
    const details = [$("#post-author").value.trim(), isStory() && $("#post-location").value.trim(), $("#post-date").value.split("-").reverse().join("/")].filter(Boolean);
    preview.innerHTML = `<h2>${esc($("#post-title").value)}</h2>
      <p class="field-hint">${esc(details.join(" · "))}</p>
      ${cover.hidden ? "" : `<img src="${esc(cover.src)}" alt="${esc($("#post-image-alt").value)}">`}
      ${isStory() ? `<p><strong>${esc($("#post-excerpt").value)}</strong></p>` : ""}
      ${renderSafeMarkdownPreview($("#post-content").value)}`;
  }

  function setPostEditorMode(mode) {
    switchSubtab("data-post-mode", "data-post-editor-pane", mode);
    if (mode === "preview") {
      renderPostPreview();
      $("#post-preview-pane").scrollTop = 0;
    }
  }

  function renderPostsList() {
    const box = $("#posts-container");
    const q = state.postSearch.trim().toLowerCase();
    const filtered = state.posts.filter((p) => {
      if (state.postFilter !== "all" && p.status !== state.postFilter) return false;
      if (q) {
        const hay = `${p.title} ${p.slug} ${p.category} ${p.author}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      renderEmptyState(
        box,
        state.posts.length ? "Không tìm thấy bài viết phù hợp" : "Chưa có bài viết nào",
        state.posts.length
          ? "Thử đổi bộ lọc hoặc từ khóa tìm kiếm."
          : "Chọn Viết chuyện để lưu lại một hoạt động bằng hình ảnh và lời kể.",
        "",
        ""
      );
      return;
    }

    const POST_STATUS_LABEL = {
      published: "Công khai",
      pending_review: "Chờ duyệt",
      changes_requested: "Cần sửa lại",
      draft: "Nháp",
    };

    box.innerHTML = `<div class="item-list">${filtered
      .map(
        (p) => `<article class="item-row">
          ${p.image ? `<img class="item-thumb" src="${esc(p.image)}" alt="${esc(p.imageAlt || p.title)}" loading="lazy">` : '<span class="item-thumb post-no-image">Chưa có ảnh</span>'}
          <div class="item-body">
            <div class="item-meta">
              <span class="badge badge--${p.status === "published" ? "published" : p.status === "changes_requested" ? "cancelled" : p.status === "pending_review" ? "new" : "draft"}">${esc(POST_STATUS_LABEL[p.status] || p.status)}</span>
              <span>${esc(p.category)}</span>
              <span>· ${esc(p.dateDisplay)}</span>
              <span>· ${esc(p.readTime || "")}</span>
            </div>
            <h3>${esc(p.title)}</h3>
            <p class="item-excerpt">${esc(p.excerpt)}</p>
            ${p.reviewNote ? `<p class="item-excerpt" style="color:#b45309;font-weight:500;">Góp ý duyệt: ${esc(p.reviewNote)}</p>` : ""}
          </div>
          <div class="item-actions">
            ${p.status === "published" ? `<button class="btn btn--outline btn--sm" type="button" data-copy-url="${esc(`${SITE_ORIGIN}/hanh-trinh/${p.slug}/`)}">Sao chép liên kết</button>` : ""}
            ${p.status === "published" ? `<a class="btn btn--ghost btn--sm" href="/hanh-trinh/${esc(p.slug)}/" target="_blank" rel="noopener">Xem ↗</a>` : ""}
            ${p.status !== "published" || hasPermission("posts.publish") ? `<button class="btn btn--outline btn--sm" type="button" data-edit-post="${esc(p.id)}">${p.status === "pending_review" && hasPermission("posts.publish") ? "Xem và duyệt" : "Sửa"}</button>` : ""}
            ${window.__holariseManager?.isEffectiveSuperAdmin() ? `<button class="btn btn--danger-ghost btn--sm" type="button" data-delete-post="${esc(p.id)}">Xóa</button>` : ""}
          </div>
        </article>`
      )
      .join("")}</div>`;
  }

  async function loadPosts({ silent = false } = {}) {
    const box = $("#posts-container");
    const isSilent = Boolean(silent && state.posts.length > 0 && box && box.children.length);
    if (!isSilent) renderSkeleton(box, 3);
    try {
      const data = await api("/api/admin/posts?limit=150");
      state.posts = data.items || [];
      if (isSilent) renderPreservingUi(box, renderPostsList);
      else renderPostsList();
    } catch (err) {
      if (!isSilent) renderErrorState(box, err.message, "posts");
      else toast(err.message, "error");
    }
  }

  function openPostDialog(post = null, story = false) {
    if (!hasPermission("posts.draft") || $("#post-dialog").open) return;
    const form = $("#post-form");
    form.reset();
    clearPostPhotos();
    postEditor = { published: post?.status === "published", uploading: false, saving: false };
    const canUpload = hasPermission("media.upload");
    $("#post-image-file").hidden = $("#post-choose-images").hidden = !canUpload;
    $("#post-image-file").disabled = false;
    $("#post-content").readOnly = false;
    $$(postPhotoControls).forEach(el => el.disabled = false);
    showAlert($("#post-alert"), "");
    state.slugTouched = Boolean(post);

    $("#post-id").value = post ? post.id : "";
    $("#post-title").value = post ? post.title : "";
    $("#post-slug").value = post ? post.slug : "";
    const canPublish = hasPermission("posts.publish");
    $("#post-status").value = post
      ? (!canPublish && post.status === "changes_requested" ? "draft" : post.status)
      : story ? "draft" : canPublish ? "published" : "pending_review";
    const category = $("#post-category");
    category.querySelector("[data-existing-category]")?.remove();
    if (post?.category && !Array.from(category.options).some(opt => opt.value === post.category)) {
      const option = new Option(post.category, post.category);
      option.dataset.existingCategory = "1";
      category.add(option);
    }
    category.value = post?.category || (story ? STORY_CATEGORY : "HolaGreen · Sạch");
    $("#post-slug").readOnly = postEditor.published;
    $("#post-location").value = post?.location || "";
    $("#post-date").value = post?.date || new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
    $("#post-author").value = post?.author || (story ? "HolaRise" : "Ban Điều Phối HolaRise");
    $("#post-excerpt").value = post ? post.excerpt : "";
    $("#post-content").value = post && Array.isArray(post.content) ? post.content.join("\n\n") : "";
    $("#post-image").value = post?.image || "";
    $("#post-image-alt").value = post ? post.imageAlt || "" : "";
    if ($("#post-youtube-url")) $("#post-youtube-url").value = post ? post.youtubeUrl || "" : "";
    $("#post-image-meta").textContent = canUpload
      ? "Chọn ảnh ngang đã được phép công khai. Bạn có thể thêm ảnh bìa sau khi lưu nháp."
      : "Dán đường dẫn ảnh của HolaRise hoặc để người duyệt bổ sung ảnh bìa.";

    const filters = new Set(post?.filters || []);
    $$('input[name="filters"]', form).forEach((cb) => {
      cb.checked = filters.has(cb.value);
    });

    const noteInput = $("#post-review-note");
    const noteBanner = $("#post-review-note-banner");
    if (noteInput) noteInput.value = post?.reviewNote || "";
    if (noteBanner) {
      if (post?.reviewNote) {
        noteBanner.textContent = `Góp ý từ người duyệt (${post.reviewedBy || "Ban Nội Dung"}): ${post.reviewNote}`;
        noteBanner.hidden = false;
      } else {
        noteBanner.hidden = true;
      }
    }

    setPostEditorMode("write");
    updatePostWordCount();
    updatePostFields();
    $("#post-dialog").showModal();
    form.scrollTop = 0;
    $("#post-title").focus({ preventScroll: true });
  }

  /* =========================================================================
     TABS 4A / 4B / 4C: REFLECTIONS, MEMBERS & FEEDBACKS (INDEPENDENT MODULES)
     ========================================================================= */
  function renderAdminReflectionsList() {
    const box = $("#reflections-admin-container");
    if (!box) return;
    if (!state.reflections.length) {
      renderEmptyState(
        box,
        "Chưa có lưu bút nào trong mục này",
        "Khi thành viên gửi cảm nhận hoặc bạn nhập mới, nội dung sẽ hiển thị tại đây để duyệt và ghim Trang chủ.",
        "+ Nhập cảm nhận",
        "new-reflection"
      );
      return;
    }

    box.innerHTML = `<div class="item-list">${state.reflections
      .map((rf) => {
        const photos =
          Array.isArray(rf.photoUrls) && rf.photoUrls.length
            ? rf.photoUrls
            : rf.photoUrl
              ? [rf.photoUrl]
              : [];
        const thumbsHtml = photos.length
          ? `<div class="admin-ref-thumbs">${photos
              .map((u, idx) => {
                const isVid = /[?&]kind=video\b|\.(mp4|mov|webm)(?:[?#]|$)/i.test(String(u || ""));
                return isVid
                  ? `<a href="${esc(u)}" target="_blank" rel="noopener" title="Xem video ${idx + 1}"><video class="item-thumb" src="${esc(u)}" muted playsinline preload="metadata"></video></a>`
                  : `<a href="${esc(u)}" target="_blank" rel="noopener" title="Xem ảnh ${idx + 1}"><img class="item-thumb" src="${esc(u)}" alt="Ảnh ${idx + 1} lưu bút của ${esc(rf.authorName)}" loading="lazy"></a>`;
              })
              .join("")}</div>`
          : "";
        const codePart = rf.authorMemberCode ? ` (${esc(rf.authorMemberCode)})` : "";
        const isCommunity = rf.kind === "community";
        return `<article class="item-row">
          ${thumbsHtml}
          <div class="item-body">
            <div class="item-meta">
              <span class="badge badge--${rf.status === "approved" ? "published" : rf.status === "rejected" ? "cancelled" : "pending"}">${
                rf.status === "approved" ? "Đã duyệt" : rf.status === "rejected" ? "Đã ẩn" : "Chờ duyệt"
              }</span>
              ${isCommunity && rf.isFeaturedHome ? `<span class="badge badge--attended">Ghim Trang chủ</span>` : ""}
              <span>${esc(rf.authorName)}${codePart}</span>
              <span>· ${esc(rf.participantRole)}</span>
              ${rf.authorOrg ? `<span>· ${esc(rf.authorOrg)}</span>` : ""}
              ${rf.activitySlug ? `<span>· Bài: <code>${esc(rf.activitySlug)}</code></span>` : ""}
            </div>
            ${rf.pullQuote ? `<h3>“${esc(rf.pullQuote)}”</h3>` : ""}
            <p class="item-excerpt">${esc(rf.content)}</p>
          </div>
          <div class="item-actions">
            ${rf.status !== "approved" ? `<button class="btn btn--primary btn--sm" type="button" data-mod-ref="${esc(rf.id)}" data-mod-status="approved">Duyệt</button>` : ""}
            ${rf.status !== "rejected" ? `<button class="btn btn--outline btn--sm" type="button" data-mod-ref="${esc(rf.id)}" data-mod-status="rejected">Ẩn</button>` : ""}
            ${isCommunity ? `<button class="btn btn--ghost btn--sm" type="button" data-pin-ref="${esc(rf.id)}" data-pinned="${rf.isFeaturedHome ? "1" : "0"}">${rf.isFeaturedHome ? "Bỏ ghim" : "Ghim"}</button>` : ""}
            <button class="btn btn--outline btn--sm" type="button" data-edit-ref="${esc(rf.id)}">Sửa</button>
            <button class="btn btn--danger-ghost btn--sm" type="button" data-delete-ref="${esc(rf.id)}">Xóa</button>
          </div>
        </article>`;
      })
      .join("")}</div>`;
  }

  async function loadAdminReflections({ silent = false } = {}) {
    const box = $("#reflections-admin-container");
    if (!box) return;
    const isSilent = Boolean(silent && box.children.length);
    if (!isSilent) renderSkeleton(box, 2);
    try {
      const qs = new URLSearchParams();
      if (state.refStatus) qs.set("status", state.refStatus);
      const data = await api(`/api/admin/reflections?${qs.toString()}`);
      state.reflections = data.items || [];
      if (data.counts && typeof data.counts.pending !== "undefined") {
        state.pendingRefsCount = Number(data.counts.pending || 0);
        syncCommunityBadges();
      }
      if (isSilent) renderPreservingUi(box, renderAdminReflectionsList);
      else renderAdminReflectionsList();
    } catch (err) {
      if (!isSilent) renderErrorState(box, err.message, "reflections");
      else toast(err.message, "error");
    }
  }

  function openReflectionDialog(item = null) {
    const form = $("#reflection-editor-form");
    form.reset();
    showAlert($("#reflection-editor-alert"), "");
    const isMemberKind = Boolean(item && item.kind === "member");

    $("#reflection-dialog-title").textContent = item ? "Chỉnh sửa cảm nhận" : "Nhập cảm nhận từ người tham gia";
    $("#ref-id").value = item?.id || "";
    $("#ref-kind").value = item?.kind || "community";
    $("#ref-author").value = item?.authorName || "";
    $("#ref-role").value = item?.participantRole || "Thành viên tham dự";
    $("#ref-org").value = item?.authorOrg || "";
    $("#ref-slug").value = item?.activitySlug || "";
    $("#ref-quote").value = item?.pullQuote || "";
    $("#ref-content").value = item?.content || "";
    $("#ref-photo").value = item?.photoUrl || "";
    $("#ref-photo-preview").src = item?.photoUrl || "/assets/images/logo-mark.png?v=79a4756fc8";
    $("#ref-status").value = item?.status || "approved";
    $("#ref-featured").checked = item ? Boolean(item.isFeaturedHome) : true;
    $("#ref-admin-note").value = item?.adminNote || "";

    $("#ref-member-readonly-note").hidden = !isMemberKind;
    $("#ref-admin-note-field").hidden = !isMemberKind;
    $("#ref-photo-field").hidden = isMemberKind;
    $("#ref-featured-wrap").hidden = isMemberKind;
    ["ref-author", "ref-role", "ref-org", "ref-slug", "ref-quote", "ref-content"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = isMemberKind;
    });

    $("#reflection-dialog").showModal();
  }

  function renderMembersKpiStrip() {
    const strip = $("#members-kpi-strip");
    if (!strip) return;
    const all = state.members || [];
    const totalCount = all.length;
    const ngvCount = all.filter((m) => m.isNgv).length;
    const mediaCount = all.filter((m) => m.canAccessMediaPortal).length;
    const teamCount = all.filter((m) => m.isPublicTeam).length;
    strip.innerHTML = `
      <button type="button" class="mbr-kpi-card ${state.memberFilter === "all" && !state.memberDeptFilter ? "is-active" : ""}" data-member-filter="all">
        <span class="mbr-kpi-label">Tổng thành viên</span>
        <strong class="mbr-kpi-val">${totalCount}</strong>
      </button>
      <button type="button" class="mbr-kpi-card mbr-kpi-card--ngv ${state.memberFilter === "ngv" ? "is-active" : ""}" data-member-filter="ngv">
        <span class="mbr-kpi-label">★ Người Giúp Việc (NGV)</span>
        <strong class="mbr-kpi-val">${ngvCount}</strong>
      </button>
      <button type="button" class="mbr-kpi-card ${state.memberFilter === "media" ? "is-active" : ""}" data-member-filter="media">
        <span class="mbr-kpi-label">Mở Kho Ảnh /media/</span>
        <strong class="mbr-kpi-val">${mediaCount}</strong>
      </button>
      <button type="button" class="mbr-kpi-card ${state.memberFilter === "team" ? "is-active" : ""}" data-member-filter="team">
        <span class="mbr-kpi-label">Đội ngũ công khai</span>
        <strong class="mbr-kpi-val">${teamCount}</strong>
      </button>
    `;
  }

  function renderAdminMembersList() {
    const box = $("#members-admin-container");
    if (!box) return;
    renderMembersKpiStrip();

    const all = state.members || [];
    const filtered = all.filter((m) => {
      if (state.memberFilter === "ngv" && !m.isNgv) return false;
      if (state.memberFilter === "standard" && m.isNgv) return false;
      if (state.memberFilter === "team" && !m.isPublicTeam) return false;
      if (state.memberFilter === "media" && !m.canAccessMediaPortal) return false;
      if (state.memberFilter === "inactive" && m.isActive) return false;
      if (state.memberDeptFilter) {
        const deptTokens = String(m.ngvDepartment || "")
          .split(/[,;]+/)
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        if (!deptTokens.includes(state.memberDeptFilter.toLowerCase())) {
          return false;
        }
      }
      return true;
    });

    if (!filtered.length) {
      renderEmptyState(
        box,
        all.length ? "Không có thành viên khớp bộ lọc" : "Chưa có thành viên phù hợp",
        all.length
          ? "Hãy đổi bộ lọc trạng thái/Ban hoặc xóa từ khóa tìm kiếm để xem toàn bộ danh bạ."
          : "Thành viên đăng ký Thẻ Thành Viên Hola tại /tham-gia/ hoặc được thêm trực tiếp sẽ hiển thị tại đây.",
        all.length ? "" : "+ Thêm thành viên",
        all.length ? "" : "new-member"
      );
      return;
    }

    const mgr = window.__holariseManager;
    const canWriteMembers = !mgr ? true : mgr.hasPerm("members.write") || mgr.hasPerm("members.capabilities");
    const canGrantAccess = !mgr ? true : canWriteMembers || mgr.hasPerm("members.album_grant");
    const canDeleteMembers = !mgr ? true : mgr.hasPerm("members.write");

    box.innerHTML = `<div class="mbr-dir-list">${filtered
      .map((m) => {
        const contactParts = [m.phoneDisplay, m.email].filter(Boolean);
        const contact = contactParts.join(" · ") || "Chưa có liên hệ";
        const initial = String(m.name || "H").trim().slice(0, 1).toUpperCase();
        const avatarHtml = m.avatarUrl
          ? `<img class="mbr-avatar-img" src="${esc(m.avatarUrl)}" alt="" loading="lazy">`
          : `<span class="mbr-avatar-fallback">${esc(initial)}</span>`;
        const statsParts = [
          `${m.registrationCount || 0} buổi`,
          m.reflectionCount ? `${m.reflectionCount} lưu bút` : "",
          m.crewShiftCount ? `${m.crewShiftCount} ca trực` : "",
          m.albumGrantCount ? `${m.albumGrantCount} album` : "",
        ].filter(Boolean);

        const deptBadges = String(m.ngvDepartment || "")
          .split(/[,;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((dp) => `<span class="mbr-pill mbr-pill--ngv">${esc(dp)}</span>`)
          .join("");
        return `<article class="mbr-dir-row${m.isNgv ? " is-ngv" : ""}${!m.isActive ? " is-inactive" : ""}">
          <div class="mbr-avatar${m.isNgv ? " is-ngv" : ""}" aria-hidden="true">
            ${avatarHtml}
            ${m.isNgv ? '<span class="mbr-avatar-star" title="Người Giúp Việc (NGV)">★</span>' : ""}
          </div>
          <div class="mbr-dir-main">
            <div class="mbr-dir-head">
              <strong class="mbr-dir-name">${esc(m.name)}</strong>
              <code class="mbr-code">${esc(m.memberCode)}</code>
              ${m.isNgv ? `<span class="mbr-pill mbr-pill--ngv">★ NGV</span>${deptBadges}` : `<span class="mbr-pill">Thành viên</span>`}
              ${m.roleTitle ? `<span class="mbr-pill mbr-pill--role">${esc(m.roleTitle)}</span>` : ""}
              ${m.managerRoleLabel ? `<span class="mbr-pill mbr-pill--mgr">Quản trị: ${esc(m.managerRoleLabel)}</span>` : ""}
              ${m.canAccessMediaPortal ? `<span class="mbr-pill mbr-pill--media">Kho /media/</span>` : ""}
              ${m.isPublicTeam ? `<span class="mbr-pill">Đội ngũ web</span>` : ""}
              ${!m.isActive ? `<span class="badge badge--cancelled">Đã khóa</span>` : ""}
            </div>
            <div class="mbr-dir-meta">
              <span>${esc(contact)}</span>
              ${m.organization ? `<span>· ${esc(m.organization)}</span>` : ""}
              <span>· ${esc(statsParts.join(" · "))}</span>
            </div>
          </div>
          <div class="mbr-dir-actions">
            ${
              canGrantAccess
                ? `<button class="btn ${m.isNgv ? "btn--outline" : "btn--primary"} btn--sm" type="button" data-member-360="${esc(m.id)}" data-member-360-tab="ngv">${m.isNgv ? "Phân quyền NGV" : "★ Gán thẻ NGV"}</button>`
                : ""
            }
            <button class="btn btn--ghost btn--sm" type="button" data-member-360="${esc(m.id)}" data-member-360-tab="journey">Hồ sơ</button>
            <details class="action-menu">
              <summary class="btn btn--outline btn--sm action-menu-trigger" aria-label="Thao tác khác cho ${esc(m.name)}">⋯</summary>
              <div class="action-menu-pop">
                ${canWriteMembers ? `<button type="button" data-edit-member="${esc(m.id)}">Sửa thông tin</button>` : ""}
                <a href="/tv/${encodeURIComponent(m.memberCode)}" target="_blank" rel="noopener noreferrer">Xem Thẻ công khai ↗</a>
                <button type="button" data-member-360="${esc(m.id)}" data-member-360-tab="security">Phiên &amp; Bảo mật</button>
                ${canWriteMembers ? `<button type="button" data-toggle-member="${esc(m.id)}" data-active="${m.isActive ? "1" : "0"}">${m.isActive ? "Khóa tài khoản" : "Mở khóa tài khoản"}</button>` : ""}
                ${canDeleteMembers ? `<button type="button" class="is-danger" data-delete-member="${esc(m.id)}">Xóa thành viên</button>` : ""}
              </div>
            </details>
          </div>
        </article>`;
      })
      .join("")}</div>`;
  }

  async function loadAdminMembers({ silent = false } = {}) {
    const box = $("#members-admin-container");
    if (!box) return;
    const isSilent = Boolean(silent && state.members.length > 0 && box.children.length);
    if (!isSilent) renderSkeleton(box, 2);
    try {
      const qs = new URLSearchParams();
      if (state.memberSearch) qs.set("q", state.memberSearch);
      const data = await api(`/api/admin/members?${qs.toString()}`);
      state.members = data.items || [];
      if (isSilent) renderPreservingUi(box, renderAdminMembersList);
      else renderAdminMembersList();
    } catch (err) {
      if (!isSilent) renderErrorState(box, err.message, "members");
      else toast(err.message, "error");
    }
  }

  function openMemberDialog(item = null) {
    const form = $("#member-editor-form");
    form.reset();
    showAlert($("#member-editor-alert"), "");
    $("#member-dialog-title").textContent = item && item.id ? "Cập nhật thành viên / Đội ngũ" : "Thêm thành viên / Đội ngũ";
    $("#mem-id").value = item?.id || "";
    $("#mem-name").value = item?.name || "";
    $("#mem-role-title").value = item?.roleTitle || "";
    $("#mem-phone").value = item?.phoneDisplay || item?.phone || "";
    $("#mem-email").value = item?.email || "";
    $("#mem-org").value = item?.organization || "";
    $("#mem-pillar").value = item?.pillarChoice || "holaheart";
    $("#mem-bio").value = item?.bio || "";
    $("#mem-notes").value = item?.notes || "";
    $("#mem-avatar").value = item?.avatarUrl || "";
    $("#mem-avatar-preview").src = item?.avatarUrl || "/assets/images/logo-mark.png?v=79a4756fc8";
    $("#mem-public-team").checked = Boolean(item?.isPublicTeam);
    $("#member-dialog").showModal();
  }

  function renderFeedbackCards(items, ctx = "global") {
    return `<div class="item-list">${items
      .map((fb) => {
        const badgeCls = fb.status === "resolved" ? "published" : fb.status === "read" ? "past" : "pending";
        const srcCls = fb.sourceKind === "bug" ? "pending" : fb.sourceKind === "event" ? "published" : "new";
        const sourceLabel = FB_SOURCE_LABEL[fb.sourceKind] || "Góp ý trên web";
        const topicLabel = fb.topicLabel || FB_CAT_LABEL[fb.category] || fb.category;
        const authorLine = fb.isAnonymous
          ? "Ẩn danh (bảo mật)"
          : `${fb.authorName || "Thành viên"}${fb.authorContact ? ` · ${fb.authorContact}` : ""}`;
        const contextHtml =
          fb.sourceKind === "event"
            ? ctx === "global"
              ? `<span>${esc(fb.eventTitle)}</span>`
              : ""
            : fb.pageUrl
              ? `<a class="quick-link" href="${esc(fb.pageUrl)}" target="_blank" rel="noopener">${esc(fb.pageUrl)} ↗</a>`
              : "";
        const attachHtml = fb.attachmentUrl
          ? `<div style="margin-top:10px;">
              <a href="${esc(fb.attachmentUrl)}" target="_blank" rel="noopener" style="display:inline-block;border:1px solid var(--line);border-radius:8px;overflow:hidden;max-width:260px;">
                <img src="${esc(fb.attachmentUrl)}" alt="Ảnh đính kèm từ người góp ý" style="display:block;width:100%;max-height:170px;object-fit:cover;">
              </a>
            </div>`
          : "";
        const diagHtml = fb.diagnostics
          ? `<details style="margin-top:8px;font-size:12px;color:var(--muted);">
              <summary style="cursor:pointer;">Ngữ cảnh kỹ thuật</summary>
              <pre style="margin:6px 0 0;padding:8px 10px;background:var(--surface-2, #f5f5f2);border-radius:8px;white-space:pre-wrap;font-size:11.5px;overflow:auto;">${esc(fb.diagnostics)}</pre>
            </details>`
          : "";
        return `<article class="item-row">
          <div class="item-body">
            <div class="item-meta">
              <span class="badge badge--${badgeCls}">${esc(FB_STATUS_LABEL[fb.status] || fb.status)}</span>
              <span class="badge badge--${srcCls}">${esc(sourceLabel)}</span>
              <span class="badge badge--new">${esc(topicLabel)}</span>
              ${contextHtml}
              <span>· ${esc(authorLine)}</span>
              <span>· ${esc(formatVnDateTime(fb.createdAt))}</span>
            </div>
            <p class="item-excerpt" style="color:var(--ink);white-space:pre-wrap;">${esc(fb.content)}</p>
            ${attachHtml}
            ${diagHtml}
            ${fb.adminNote ? `<p class="cell-sub" style="margin-top:6px;">Ghi chú nội bộ: ${esc(fb.adminNote)}</p>` : ""}
          </div>
          <div class="item-actions">
            ${fb.status === "new" ? `<button class="btn btn--outline btn--sm" type="button" data-fb-status-set="${esc(fb.id)}" data-next-status="read" data-fb-ctx="${esc(ctx)}">Đã đọc</button>` : ""}
            ${fb.status !== "resolved" ? `<button class="btn btn--primary btn--sm" type="button" data-fb-status-set="${esc(fb.id)}" data-next-status="resolved" data-fb-ctx="${esc(ctx)}">Đã xử lý</button>` : ""}
            <button class="btn btn--ghost btn--sm" type="button" data-fb-note="${esc(fb.id)}" data-current-note="${esc(fb.adminNote || "")}" data-fb-ctx="${esc(ctx)}">Ghi chú</button>
            <button class="btn btn--danger-ghost btn--sm" type="button" data-fb-delete="${esc(fb.id)}" data-fb-ctx="${esc(ctx)}">Xóa</button>
          </div>
        </article>`;
      })
      .join("")}</div>`;
  }

  function renderAdminFeedbacksList() {
    const box = $("#feedbacks-admin-container");
    if (!box) return;
    if (!state.feedbacks.length) {
      renderEmptyState(
        box,
        "Chưa có góp ý nào trong bộ lọc này",
        "Mọi góp ý trên web, báo lỗi kỹ thuật và góp ý sau sự kiện sẽ tập trung gọn tại đây (kèm thông báo email về Ban Điều Phối)."
      );
      return;
    }
    box.innerHTML = renderFeedbackCards(state.feedbacks, "global");
  }

  async function loadAdminFeedbacks({ silent = false } = {}) {
    const box = $("#feedbacks-admin-container");
    if (!box) return;
    const isSilent = Boolean(silent && box.children.length);
    if (!isSilent) renderSkeleton(box, 2);
    try {
      const qs = new URLSearchParams();
      if (state.fbFilter.status) qs.set("status", state.fbFilter.status);
      if (state.fbFilter.sourceKind) qs.set("sourceKind", state.fbFilter.sourceKind);
      if (state.fbFilter.eventId) qs.set("eventId", state.fbFilter.eventId);
      if (state.fbFilter.category) qs.set("category", state.fbFilter.category);
      const data = await api(`/api/admin/event-feedback?${qs.toString()}`);
      state.feedbacks = data.items || [];
      if (data.counts && typeof data.counts.new !== "undefined") {
        state.newFeedbacksCount = Number(data.counts.new || 0);
        syncCommunityBadges();
      }

      const evSel = $("#fb-event-filter");
      if (evSel && Array.isArray(data.events)) {
        const cur = state.fbFilter.eventId;
        evSel.innerHTML =
          `<option value="">Tất cả sự kiện</option>` +
          data.events
            .map(
              (ev) =>
                `<option value="${esc(ev.eventId)}"${ev.eventId === cur ? " selected" : ""}>${esc(ev.eventTitle)} (${ev.count})</option>`
            )
            .join("");
      }

      if (isSilent) renderPreservingUi(box, renderAdminFeedbacksList);
      else renderAdminFeedbacksList();
    } catch (err) {
      if (!isSilent) renderErrorState(box, err.message, "feedbacks");
      else toast(err.message, "error");
    }
  }

  /* =========================================================================
     DIALOG 10: MEMBER 360 DEEP CONTROL & MEDIA ACCESS
     ========================================================================= */
  function setM360Tab(tab) {
    state.m360.tab = tab;
    $$("[data-m360-tab]").forEach((btn) => {
      btn.setAttribute("aria-selected", String(btn.getAttribute("data-m360-tab") === tab));
    });
    renderMember360Content();
  }

  async function openMember360(memberId, tab = "journey", { silent = false } = {}) {
    const dialog = $("#member-360-dialog");
    const box = $("#m360-content");
    if (!dialog || !box) return;
    const sameMember = state.m360.memberId === memberId && Boolean(state.m360.data);
    const isSilent = Boolean(silent && sameMember);
    const reqSeq = ++state.m360.seq;
    state.m360.memberId = memberId;
    state.m360.tab = tab;
    $$("[data-m360-tab]").forEach((btn) => {
      btn.setAttribute("aria-selected", String(btn.getAttribute("data-m360-tab") === tab));
    });
    if (!isSilent) {
      state.m360.data = null;
      $("#m360-title").textContent = "Đang tải hồ sơ Thành viên...";
      $("#m360-subtitle").textContent = "—";
      renderSkeleton(box, 3);
    }
    if (!dialog.open) dialog.showModal();

    try {
      const data = await api(`/api/admin/members/${encodeURIComponent(memberId)}`);
      if (reqSeq !== state.m360.seq) return;
      state.m360.data = data;
      const m = data.member;
      $("#m360-title").textContent = `${m.name} (${m.memberCode})`;
      $("#m360-subtitle").textContent = [
        m.roleTitle || "Thành viên Hola",
        m.phoneDisplay || m.email || "Chưa có liên hệ",
        m.organization || "Hòa Lạc",
      ]
        .filter(Boolean)
        .join(" · ");
      if (isSilent) renderPreservingUi(box, renderMember360Content);
      else renderMember360Content();
    } catch (err) {
      if (reqSeq !== state.m360.seq) return;
      if (!isSilent) {
        box.innerHTML = `<div class="state-box"><h3>Không tải được hồ sơ</h3><p>${esc(err.message)}</p></div>`;
      } else {
        toast(err.message, "error");
      }
    }
  }

  function renderMember360Content() {
    const box = $("#m360-content");
    const data = state.m360.data;
    if (!box || !data) return;
    const m = data.member;
    const tab = state.m360.tab;

    if (tab === "journey") {
      const events = (data.events || []).filter(ev => ev.canReceiveGuests);
      const regs = data.registrations || [];
      const refs = data.reflections || [];
      const photos = data.photos || [];

      const assignHtml = !events.length || !hasPermission("registrations.write") ? "" : `<div class="deep-card">
        <h3>Gán sự kiện &amp; Chấm công thủ công</h3>
        <form id="m360-assign-form" class="inline-assign-bar">
          <div class="field">
            <label for="m360-assign-event">Chọn sự kiện</label>
            <select id="m360-assign-event" required>
              <option value="">— Chọn sự kiện —</option>
              ${events.map((ev) => `<option value="${esc(ev.id)}">${esc(ev.title)} (${esc(ev.dateDisplay || ev.date)})</option>`).join("")}
            </select>
          </div>
          <div class="field" style="max-width:190px;">
            <label for="m360-assign-status">Trạng thái</label>
            <select id="m360-assign-status">
              <option value="attended">Đã tham gia (Check-in)</option>
              <option value="contacted">Đã liên hệ</option>
              <option value="new">Mới nhận</option>
            </select>
          </div>
          <button class="btn btn--primary btn--sm" type="submit" style="min-height:40px;">Gán vào sự kiện</button>
        </form>
      </div>`;

      const regsHtml = regs.length
        ? `<div class="item-list">${regs
            .map(
              (r) => `<div class="user-row">
                <div>
                  <strong>${esc(r.event_title || r.activity_title)}</strong>
                  <span class="badge badge--${esc(r.status)}">${esc(REG_STATUS_LABEL[r.status] || r.status)}</span>
                  <span class="cell-sub">${esc(r.date_display || r.event_date || "")} · Mã đơn <code>${esc(r.id)}</code>${r.admin_note ? ` · ${esc(r.admin_note)}` : ""}</span>
                </div>
                <div class="item-actions">
                  ${r.canReceiveGuests && hasPermission("registrations.write") && ["new", "contacted"].includes(r.status) ? `<button class="btn btn--primary btn--sm" type="button" data-m360-checkin-reg="${esc(r.id)}">Check-in</button>` : ""}
                  ${r.canReceiveGuests && hasPermission("registrations.write") ? `<button class="btn btn--danger-ghost btn--sm" type="button" data-m360-remove-reg="${esc(r.id)}">Gỡ</button>` : ""}
                </div>
              </div>`
            )
            .join("")}</div>`
        : `<p class="page-sub">Thành viên chưa có lịch sử đăng ký hoặc check-in sự kiện nào.</p>`;

      const refsHtml = refs.length
        ? `<div class="item-list">${refs
            .map(
              (rf) => `<div class="user-row">
                <div>
                  <strong>${rf.pullQuote ? `“${esc(rf.pullQuote)}”` : esc(rf.activitySlug || "Lưu bút thành viên")}</strong>
                  <span class="badge badge--${rf.status === "approved" ? "published" : rf.status === "rejected" ? "cancelled" : "pending"}">${rf.status === "approved" ? "Đã duyệt" : rf.status === "rejected" ? "Đã ẩn" : "Chờ duyệt"}</span>
                  <span class="cell-sub">${esc((rf.content || "").slice(0, 160))}${(rf.content || "").length > 160 ? "…" : ""} · ${esc(formatVnDateTime(rf.createdAt))}</span>
                </div>
              </div>`
            )
            .join("")}</div>`
        : `<p class="page-sub">Chưa gửi lưu bút cảm nhận nào.</p>`;

      const photosHtml = photos.length
        ? `<div class="photo-strip-mini">${photos
            .map(
              (p) => `<a class="photo-strip-card" href="${esc(p.url)}" target="_blank" rel="noopener">
                <img src="${esc(p.url)}" alt="${esc(p.caption || p.album_title || "Ảnh thành viên góp")}" loading="lazy">
                <span class="photo-strip-cap">${esc(p.album_title || "Album")} · ${p.approval_status === "pending" ? "Chờ duyệt" : "Đã duyệt"}</span>
              </a>`
            )
            .join("")}</div>`
        : `<p class="page-sub">Chưa đóng góp ảnh kỷ niệm nào.</p>`;

      box.innerHTML = `<div class="deep-section">
        ${assignHtml}
        <div class="deep-card">
          <h3>Lịch sử tham dự sự kiện (${regs.length})</h3>
          ${regsHtml}
        </div>
        <div class="deep-card">
          <h3>Lưu bút đã gửi (${refs.length})</h3>
          ${refsHtml}
        </div>
        <div class="deep-card">
          <h3>Ảnh đã đóng góp (${photos.length})</h3>
          ${photosHtml}
        </div>
      </div>`;
      return;
    }

    if (tab === "ngv" || tab === "media") {
      const ngv = data.ngvAccess || {};
      const ma = data.mediaAccess || {};
      const albums = ma.albums || [];
      const isNgv = Boolean(ngv.isNgv ?? m.isNgv);
      const deptVal = ngv.ngvDepartment || m.ngvDepartment || "";
      const selectedDepts = new Set(
        deptVal
          .split(/[,;]+/)
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      );
      const roleVal = ngv.roleTitle ?? m.roleTitle ?? "";
      const selectedRoles = new Set(
        roleVal
          .split(/[,·;]+/)
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      );
      const mgrRoles = Array.isArray(ngv.managerRoles)
        ? ngv.managerRoles
        : ngv.managerRole
          ? [ngv.managerRole]
          : [];
      const mgrRoleSet = new Set(mgrRoles);
      const canManageMgr = Boolean(ngv.canManageManagerRole);
      const depts = Array.isArray(ngv.departments) && ngv.departments.length
        ? ngv.departments
        : ["Ban Sự Kiện", "Ban Nội Dung", "Ban Hình Ảnh", "Ban Đối Ngoại", "Ban Hậu Cần", "Ban Lễ Tân & Đón Khách", "Ban Điều Hành"];
      const rolePresets = [
        "Trưởng ban",
        "Điều phối viên",
        "Thành viên Ban",
        "MC / Dẫn chương trình",
        "CTV Đón khách",
        "CTV Hình ảnh",
      ];
      const rolesCatalog = Array.isArray(ngv.rolesCatalog) ? ngv.rolesCatalog : [];
      const crewShifts = Array.isArray(ngv.crewShifts) ? ngv.crewShifts : [];
      const hasEmail = Boolean(m.email);

      const mgrCheckCards = canManageMgr
        ? `<div class="ngv-perm-group">
            <div class="ngv-perm-group-head">
              <h4>Cấp quyền chuyên môn trên <code>/admin/</code> <span class="ngv-perm-tag">Chọn nhiều · Chỉ Chủ nhiệm</span></h4>
              <p>Không tick mục nào = chỉ mở <strong>Không gian NGV cá nhân</strong>. Tick 1 hoặc nhiều Ban bên dưới để gộp quyền điều hành tương ứng trên <code>/admin/</code>.</p>
            </div>
            ${!hasEmail ? `<div class="form-alert" style="margin-bottom:8px;">Thành viên này chưa có Email. Hãy bấm <strong>Sửa thông tin</strong> thêm Email trước khi cấp vai quản trị Ban.</div>` : ""}
            <div class="ngv-role-radio-grid">
              ${rolesCatalog
                .map(
                  (r) => `<label class="ngv-role-radio${mgrRoleSet.has(r.code) ? " is-selected" : ""}${!hasEmail ? " is-disabled" : ""}">
                    <input type="checkbox" name="managerRoles" value="${esc(r.code)}" ${mgrRoleSet.has(r.code) ? "checked" : ""} ${!hasEmail ? "disabled" : ""}>
                    <div>
                      <strong>${esc(r.label)} <span class="mbr-pill">${esc(r.department)}</span></strong>
                      <span>${esc(r.summary)}</span>
                    </div>
                  </label>`
                )
                .join("")}
            </div>
          </div>`
        : "";

      const shiftsHtml = crewShifts.length
        ? `<div class="deep-card">
            <h3>Ca trực sự kiện đang giữ (${crewShifts.length})</h3>
            <div class="ngv-mini-shifts">
              ${crewShifts
                .map(
                  (s) => `<div class="ngv-mini-shift-row">
                    <div>
                      ${s.isLead ? '<span class="mbr-pill mbr-pill--ngv">★ Trưởng ban</span> ' : ""}
                      <strong>${esc(s.roleTitle)}</strong> · ${esc(s.eventTitle)}
                      ${s.eventDate ? `<span class="cell-sub">(${esc(s.eventDate)}${s.callTime ? ` · ${esc(s.callTime)}` : ""})</span>` : ""}
                    </div>
                    <div class="ngv-mini-caps">
                      ${s.canCheckin ? '<span class="mbr-pill">Check-in</span>' : ""}
                      ${s.canCompanion ? '<span class="mbr-pill">Đón khách</span>' : ""}
                      ${s.canOverview ? '<span class="mbr-pill">Điều phối</span>' : ""}
                      ${s.canMedia ? '<span class="mbr-pill mbr-pill--media">Media 7d</span>' : ""}
                    </div>
                  </div>`
                )
                .join("")}
            </div>
          </div>`
        : "";

      box.innerHTML = `<form id="m360-ngv-form" class="deep-section">
        <div class="ngv-perm-hero${isNgv ? " is-active" : ""}" id="m360-ngv-hero">
          <div class="ngv-perm-hero-main">
            <div class="ngv-perm-hero-kicker">Thẻ Người Giúp Việc (NGV)</div>
            <h3>${isNgv ? "Đã kích hoạt Thẻ NGV · Mở cổng /admin/" : "Chưa gắn Thẻ NGV (Thành viên thường)"}</h3>
            <p>Khi bật Thẻ NGV, thành viên được chào đón tại <strong>Không gian NGV trên <code>/admin/</code></strong> (thấy Ban đóng góp, sự kiện và đầu việc sắp tới), vẫn tuân thủ bảo mật Zero-PII.</p>
          </div>
          <label class="ngv-switch" aria-label="Bật hoặc tắt Thẻ Người Giúp Việc (NGV)">
            <input type="checkbox" id="m360-is-ngv" ${isNgv ? "checked" : ""}>
            <span class="ngv-switch-track"></span>
            <span class="ngv-switch-text">${isNgv ? "Đang là NGV" : "Gán thẻ NGV"}</span>
          </label>
        </div>

        <div id="m360-ngv-config-body" class="ngv-perm-config" ${isNgv ? "" : "hidden"}>
          <div class="deep-card">
            <h3>Ban đóng góp &amp; Vai trò <span class="cell-sub" style="font-weight:500;">(chạm để chọn nhiều)</span></h3>
            <div class="ngv-field-stack">
              <div class="field">
                <label for="m360-ngv-dept">Chọn 1 hoặc nhiều Ban đóng góp</label>
                <div class="ngv-chip-row" role="group" aria-label="Chọn nhiều Ban đóng góp">
                  ${depts
                    .map(
                      (dp) =>
                        `<button type="button" class="ngv-chip${selectedDepts.has(dp.toLowerCase()) ? " is-selected" : ""}" data-ngv-dept-chip="${esc(dp)}">${selectedDepts.has(dp.toLowerCase()) ? "✓ " : ""}${esc(dp)}</button>`
                    )
                    .join("")}
                </div>
                <input id="m360-ngv-dept" name="ngvDepartment" type="text" value="${esc(deptVal)}" placeholder="VD: Ban Sự Kiện, Ban Hình Ảnh..." maxlength="240">
              </div>

              <div class="field">
                <label for="m360-role-title">Chọn 1 hoặc nhiều Vai trò hiển thị</label>
                <div class="ngv-chip-row" role="group" aria-label="Chọn nhiều vai trò">
                  ${rolePresets
                    .map(
                      (rp) =>
                        `<button type="button" class="ngv-chip${selectedRoles.has(rp.toLowerCase()) ? " is-selected" : ""}" data-ngv-role-chip="${esc(rp)}">${selectedRoles.has(rp.toLowerCase()) ? "✓ " : ""}${esc(rp)}</button>`
                    )
                    .join("")}
                </div>
                <input id="m360-role-title" name="roleTitle" type="text" value="${esc(roleVal)}" placeholder="VD: Điều phối viên · CTV Hình ảnh..." maxlength="180">
              </div>
            </div>
          </div>

          ${mgrCheckCards}
        </div>

        <div class="deep-card">
          <h3>Quyền mở rộng &amp; Kho Tư Liệu</h3>
          <div class="ngv-toggle-list">
            <label class="ngv-toggle-row">
              <div>
                <strong>Cổng Kho Ảnh &amp; Video (<code>/media/</code>)</strong>
                <span>Cho phép vào kho tư liệu nội bộ để tải ảnh, video gốc vào hàng chờ duyệt Safeguarding.</span>
              </div>
              <input type="checkbox" id="m360-media-portal" ${ma.canAccessMediaPortal ? "checked" : ""}>
            </label>
            <label class="ngv-toggle-row">
              <div>
                <strong>Xem mọi Album nội bộ / riêng tư</strong>
                <span>Mở toàn bộ kho ảnh nội bộ, gồm các album đặt chế độ Riêng tư hoặc Người đã dự.</span>
              </div>
              <input type="checkbox" id="m360-view-all-media" ${ma.canViewAllMedia ? "checked" : ""}>
            </label>
            <label class="ngv-toggle-row">
              <div>
                <strong>Hiển thị trong Đội ngũ công khai</strong>
                <span>Xuất hiện cùng vai trò &amp; giới thiệu ngắn trên mục Đội ngũ của website.</span>
              </div>
              <input type="checkbox" id="m360-public-team" ${m.isPublicTeam ? "checked" : ""}>
            </label>
          </div>

          ${
            albums.length
              ? `<details class="ngv-albums-fold">
                  <summary>Cấp quyền theo từng Album cụ thể (${albums.filter((a) => a.granted).length} / ${albums.length} album)</summary>
                  <div class="grant-grid" style="margin-top:10px;">${albums
                    .map(
                      (a) => `<label class="grant-item">
                        <input type="checkbox" name="albumIds" value="${esc(a.id)}" ${a.granted ? "checked" : ""}>
                        <span>
                          <strong>${esc(a.title)}</strong>
                          <span class="cell-sub">${esc(a.dateDisplay || a.eventDate || "")} · ${a.photoCount} ảnh · <span class="badge badge--${a.visibility === "public" ? "published" : "pending"}">${esc(VISIBILITY_LABEL[a.visibility] || a.visibility)}</span></span>
                        </span>
                      </label>`
                    )
                    .join("")}</div>
                </details>`
              : ""
          }
        </div>

        ${shiftsHtml}

        <div class="ngv-perm-footer">
          <div class="ngv-perm-footer-left">
            <label class="ngv-send-mail-check">
              <input type="checkbox" id="m360-send-email" ${hasEmail ? "checked" : "disabled"}>
              <span>${
                hasEmail
                  ? `Gửi thư thông báo Thẻ NGV kèm hướng dẫn vào <code>/admin/</code> tới <strong>${esc(m.email)}</strong>`
                  : "Thành viên chưa có Email — sẽ chỉ lưu quyền trên hệ thống (không gửi thư)."
              }</span>
            </label>
            ${hasEmail ? `<button type="button" class="btn btn--ghost btn--sm" id="btn-m360-preview-email">Xem trước mẫu thư sẽ gửi</button>` : ""}
          </div>
          <button class="btn btn--primary" type="submit">Lưu &amp; Áp dụng phân quyền</button>
        </div>
        <div id="m360-email-preview-box" class="ngv-email-preview" hidden></div>
      </form>`;
      return;
    }

    if (tab === "security") {
      const sec = data.security || {};
      box.innerHTML = `<div class="deep-section">
        <div class="mini-kpi-row">
          <div class="mini-kpi"><span>Trạng thái</span><strong>${m.isActive ? "Hoạt động" : "Đã khóa"}</strong></div>
          <div class="mini-kpi"><span>Phiên đang mở</span><strong>${Number(sec.activeSessionCount || 0)}</strong></div>
          <div class="mini-kpi"><span>Passkey (Face ID)</span><strong>${Number(sec.passkeyCount || 0)}</strong></div>
          <div class="mini-kpi"><span>Đăng nhập gần nhất</span><strong style="font-size:0.9rem;">${esc(formatVnDateTime(sec.lastLoginAt))}</strong></div>
        </div>
        <div class="deep-card">
          <h3>Can thiệp phiên &amp; tài khoản</h3>
          <p class="page-sub" style="margin-bottom:12px;">Thu hồi phiên sẽ lập tức đẩy thành viên ra khỏi mọi điện thoại/trình duyệt đang đăng nhập (bao gồm phiên <code>/media/</code> Chỉ xem).</p>
          <div class="btn-row">
            <button class="btn btn--danger btn--sm" type="button" data-m360-revoke-sessions="${esc(m.id)}">Đăng xuất toàn bộ thiết bị</button>
            <button class="btn btn--outline btn--sm" type="button" data-m360-toggle-active="${esc(m.id)}" data-active="${m.isActive ? "1" : "0"}">${m.isActive ? "Khóa tài khoản" : "Mở khóa tài khoản"}</button>
            <button class="btn btn--outline btn--sm" type="button" data-reset-member-pw="${esc(m.id)}">Cấp mật khẩu tạm</button>
            <button class="btn btn--outline btn--sm" type="button" data-m360-edit-profile="${esc(m.id)}">Sửa hồ sơ cơ bản</button>
            <a class="btn btn--ghost btn--sm" href="/tv/${encodeURIComponent(m.memberCode)}" target="_blank" rel="noopener noreferrer">Mở Thẻ &amp; QR ↗</a>
          </div>
        </div>
      </div>`;
    }
  }

  /* =========================================================================
     DIALOG 11: EVENT COMMAND CENTER (DEEP EVENT CONTROL)
     ========================================================================= */
  function setEvCmdTab(tab) {
    state.evCmd.tab = tab;
    $$("[data-evcmd-tab]").forEach((btn) => {
      btn.setAttribute("aria-selected", String(btn.getAttribute("data-evcmd-tab") === tab));
    });
    renderEventCommandContent();
  }

  let evCmdCrewSyncTimer = null;

  function scheduleEvCmdCrewSync(eventId) {
    if (evCmdCrewSyncTimer) clearTimeout(evCmdCrewSyncTimer);
    evCmdCrewSyncTimer = setTimeout(() => {
      if (state.evCmd.eventId === eventId && $("#event-command-dialog")?.open) {
        openEventCommand(eventId, state.evCmd.tab, { silent: true, scope: "crew" });
      }
    }, 350);
  }

  function isEventPostStage(ev) {
    if (!ev) return false;
    if (ev.stageOverride === "memory" || ev.kind === "past") return true;
    if (ev.stageOverride === "invite") return false;
    const todayVn = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
    return Boolean(ev.date && /^\d{4}-\d{2}-\d{2}$/.test(ev.date) && ev.date < todayVn);
  }

  function syncEvCmdTabVisibility(ev) {
    const showPost = Boolean(state.evCmd.showPostTabs || isEventPostStage(ev));
    const mediaTab = $("#evcmd-tab-media");
    const fbTab = $("#evcmd-tab-feedbacks");
    if (mediaTab) mediaTab.hidden = !showPost;
    if (fbTab) fbTab.hidden = !showPost;
    if (!showPost && (state.evCmd.tab === "media" || state.evCmd.tab === "feedbacks")) {
      state.evCmd.tab = "attendees";
      $$("[data-evcmd-tab]").forEach((btn) => {
        btn.setAttribute("aria-selected", String(btn.getAttribute("data-evcmd-tab") === "attendees"));
      });
    }
  }

  async function openEventCommand(eventId, tab = "attendees", { silent = false, scope = "both" } = {}) {
    if (!hasPermission("registrations.read") && ["attendees", "email"].includes(tab)) tab = "crew";
    $("#evcmd-tab-attendees").hidden = $("#evcmd-tab-email").hidden = !hasPermission("registrations.read");
    const dialog = $("#event-command-dialog");
    const box = $("#evcmd-content");
    if (!dialog || !box) return;
    const sameEvent = state.evCmd.eventId === eventId && Boolean(state.evCmd.data);
    const isSilent = Boolean(silent && sameEvent);
    const reqSeq = scope === "crew" ? ++state.evCmd.crewSeq : ++state.evCmd.seq;
    if (!sameEvent) state.evCmd.showPostTabs = false;
    state.evCmd.eventId = eventId;
    state.evCmd.tab = tab;
    $$("[data-evcmd-tab]").forEach((btn) => {
      btn.setAttribute("aria-selected", String(btn.getAttribute("data-evcmd-tab") === tab));
    });
    if (!isSilent) {
      state.evCmd.search = "";
      state.evCmd.data = null;
      state.evCmd.crewData = null;
      state.evCmd.editingCrewId = "";
      state.evCmd.quickMember = null;
      $("#evcmd-title").textContent = "Đang tải Trung tâm điều hành...";
      $("#evcmd-subtitle").textContent = "—";
      renderSkeleton(box, 3);
    }
    if (!dialog.open) dialog.showModal();

    try {
      const fetchCmd = !isSilent || scope === "both" || scope === "command";
      const fetchCrew = !isSilent || scope === "both" || scope === "crew";
      const [cmdRes, crewRes] = await Promise.allSettled([
        fetchCmd ? api(`/api/admin/events/${encodeURIComponent(eventId)}/command`) : Promise.resolve(state.evCmd.data),
        fetchCrew ? api(`/api/admin/events/${encodeURIComponent(eventId)}/crew`) : Promise.resolve(state.evCmd.crewData),
      ]);
      if (scope === "crew" ? reqSeq !== state.evCmd.crewSeq : reqSeq !== state.evCmd.seq) return;
      if (fetchCmd && cmdRes.status !== "fulfilled") throw cmdRes.reason;
      if (fetchCrew && scope === "crew" && crewRes.status !== "fulfilled") throw crewRes.reason;

      if (fetchCmd && cmdRes.status === "fulfilled" && cmdRes.value) {
        state.evCmd.data = cmdRes.value;
      }
      if (fetchCrew && crewRes.status === "fulfilled") {
        state.evCmd.crewData = crewRes.value;
      }

      const ev = state.evCmd.data?.event;
      if (ev) {
        syncEvCmdTabVisibility(ev);
        $("#evcmd-tab-attendees").textContent = ev.canReceiveGuests ? "Đón khách" : "Danh sách khách";
        $("#evcmd-title").textContent = ev.title;
        $("#evcmd-subtitle").textContent = [
          ev.dateDisplay || ev.date,
          ev.time,
          ev.location,
          !ev.canReceiveGuests ? "Không đón khách" : ev.rsvpClosed ? "Đang khóa giữ chỗ" : "Đang mở giữ chỗ",
          STAGE_LABEL[ev.stageOverride || "auto"],
        ]
          .filter(Boolean)
          .join(" · ");
      }
      if (isSilent) renderPreservingUi(box, renderEventCommandContent);
      else renderEventCommandContent();
    } catch (err) {
      if (scope === "crew" ? reqSeq !== state.evCmd.crewSeq : reqSeq !== state.evCmd.seq) return;
      if (!isSilent) {
        box.innerHTML = `<div class="state-box"><h3>Không tải được dữ liệu sự kiện</h3><p>${esc(err.message)}</p></div>`;
      } else {
        toast(err.message, "error");
      }
    }
  }

  function renderEventCommandContent() {
    const box = $("#evcmd-content");
    const data = state.evCmd.data;
    if (!box || !data) return;
    const ev = data.event;
    const stats = data.stats || {};
    const tab = state.evCmd.tab;
    const isSuper = !window.__holariseManager || window.__holariseManager.isEffectiveSuperAdmin();
    const canWriteEv = !window.__holariseManager || window.__holariseManager.hasPerm("events.write");

    if (tab === "attendees") {
      const q = (state.evCmd.search || "").trim().toLowerCase();
      const regs = (data.registrations || []).filter((r) => {
        if (!q) return true;
        return `${r.full_name} ${r.phone} ${r.email} ${r.organization} ${r.id}`.toLowerCase().includes(q);
      });
      const members = data.members || [];
      const scope = ev.canReceiveGuests ? "event" : "history";
      const canReceive = ev.canReceiveGuests && hasPermission("registrations.write");
      const csvUrl = `/api/admin/registrations/export?scope=${scope}&eventId=${encodeURIComponent(ev.id)}&q=${encodeURIComponent(q)}`;
      const invitePath = `/su-kien/${ev.slug || ev.id}/`;

      box.innerHTML = `<div class="deep-section">
        <div class="mini-kpi-row">
          <div class="mini-kpi"><span>Tổng đơn</span><strong>${Number(stats.total || 0)}</strong></div>
          <div class="mini-kpi"><span>Mới nhận</span><strong>${Number(stats.new || 0)}</strong></div>
          <div class="mini-kpi"><span>Đã liên hệ</span><strong>${Number(stats.contacted || 0)}</strong></div>
          <div class="mini-kpi"><span>Đã Check-in</span><strong>${Number(stats.attended || 0)}</strong></div>
        </div>

        ${canReceive ? `<form id="evcmd-qr-form" class="deep-card" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <strong style="font-size:0.86rem;white-space:nowrap;">Check-in nhanh mã Thẻ / QR:</strong>
          <input id="evcmd-qr-input" type="text" placeholder="Nhập hoặc quét mã HR-YYMMDD-STT..." style="flex:1 1 200px;min-height:36px;padding:6px 10px;border:1px solid var(--line-strong);border-radius:8px;background:#fff;">
          <button class="btn btn--primary btn--sm" type="submit">Check-in QR</button>
          <span id="evcmd-qr-status" class="cell-sub" style="flex:1 1 100%;margin:0;" hidden></span>
        </form>` : ""}

        <div class="btn-row" style="justify-content:space-between;">
          <input id="evcmd-attendee-search" type="search" value="${esc(state.evCmd.search)}" placeholder="Tìm nhanh tên, SĐT, trường..." style="flex:1 1 220px;min-height:38px;padding:6px 12px;border:1px solid var(--line-strong);border-radius:10px;background:#fff;">
          <div class="btn-row">
            <button class="btn btn--outline btn--sm" type="button" data-go-tab="registrations" data-event-id="${esc(ev.id)}" data-reg-scope="${scope}">Xem đầy đủ</button>
            ${isSuper ? `<a class="btn btn--outline btn--sm" href="${esc(csvUrl)}">Xuất CSV</a>` : ""}
            <a class="btn btn--ghost btn--sm" href="${esc(invitePath)}" target="_blank" rel="noopener">Mở trang sự kiện ↗</a>
          </div>
        </div>

        ${canReceive ? `<details class="deep-card" data-details-key="add-attendee">
          <summary style="cursor:pointer;font-weight:700;font-size:0.9rem;">+ Thêm khách tại cửa / Gán thành viên vào sự kiện</summary>
          <form id="evcmd-add-attendee-form" class="admin-form" style="margin-top:12px;">
            <div class="form-row-2">
              <div class="field">
                <label for="evcmd-add-member">Chọn Thành viên sẵn có (tùy chọn)</label>
                <select id="evcmd-add-member">
                  <option value="">— Hoặc nhập khách walk-in bên dưới —</option>
                  ${members.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.memberCode)} · ${esc(m.phoneDisplay || m.email || "—")})</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label for="evcmd-add-status">Trạng thái check-in</label>
                <select id="evcmd-add-status">
                  <option value="attended">Đã tham gia (Check-in)</option>
                  <option value="contacted">Đã liên hệ</option>
                  <option value="new">Mới nhận</option>
                </select>
              </div>
            </div>
            <div class="form-row-3">
              <div class="field">
                <label for="evcmd-add-name">Họ và tên (nếu khách mới)</label>
                <input id="evcmd-add-name" type="text" placeholder="Nguyễn Minh Anh">
              </div>
              <div class="field">
                <label for="evcmd-add-phone">SĐT / Zalo</label>
                <input id="evcmd-add-phone" type="tel" placeholder="09xx...">
              </div>
              <div class="field">
                <label for="evcmd-add-org">Trường / Đơn vị</label>
                <input id="evcmd-add-org" type="text" placeholder="ĐH FPT / KCNC Hòa Lạc">
              </div>
            </div>
            <button class="btn btn--primary btn--sm" type="submit">Lưu người tham dự</button>
          </form>
        </details>` : ""}

        <div class="deep-card">
          <h3>Danh sách khách (${regs.length})</h3>
          ${
            regs.length
              ? `<div class="item-list">${regs
                  .map((r) => {
                    const digits = phoneDigits(r.phone);
                    return `<div class="user-row">
                      <div>
                        <strong>${esc(r.full_name)}</strong>
                        <span class="badge badge--${esc(r.status)}">${esc(REG_STATUS_LABEL[r.status] || r.status)}</span>
                        <span class="cell-sub">${esc(r.phone)}${r.organization ? ` · ${esc(r.organization)}` : ""}${r.admin_note ? ` · ${esc(r.admin_note)}` : ""}</span>
                      </div>
                      <div class="item-actions">
                        ${digits ? `<a class="btn btn--ghost btn--sm" href="https://zalo.me/${esc(digits)}" target="_blank" rel="noopener">Zalo ↗</a>` : ""}
                        ${canReceive && r.status === "new" ? `<button class="btn btn--outline btn--sm" type="button" data-evcmd-reg-status="${esc(r.id)}" data-next-status="contacted">Đã liên hệ</button>` : ""}
                        ${canReceive && ["new", "contacted"].includes(r.status) ? `<button class="btn btn--primary btn--sm" type="button" data-evcmd-reg-status="${esc(r.id)}" data-next-status="attended">Check-in</button>` : ""}
                        ${canReceive && r.status !== "cancelled" ? `<button class="btn btn--danger-ghost btn--sm" type="button" data-evcmd-reg-status="${esc(r.id)}" data-next-status="cancelled">Hủy</button>` : ""}
                      </div>
                    </div>`;
                  })
                  .join("")}</div>`
              : `<p class="page-sub">Không có khách phù hợp với bộ lọc hiện tại.</p>`
          }
        </div>
      </div>`;
      return;
    }

    if (tab === "crew") {
      const crewData = state.evCmd.crewData;
      if (!crewData) {
        box.innerHTML = `<div class="state-box"><h3>Chưa tải được bảng phân vai</h3><p>Hãy bấm Làm mới hoặc mở lại sự kiện.</p></div>`;
        return;
      }
      const brief = crewData.brief || {};
      const crewList = crewData.crew || [];
      const templates = crewData.templates || [];
      const profile = crewData.audienceProfile || { stats: {}, byOrganization: [], byRole: [] };
      const pStats = profile.stats || {};
      const assignees = crewData.assignees || { members: [], staff: [] };
      const editingItem = state.evCmd.editingCrewId
        ? crewList.find((c) => c.id === state.evCmd.editingCrewId) || null
        : null;
      const quickMem = state.evCmd.quickMember;

      const crewStatusBadge = (c) => {
        if (c.status === "done") return '<span class="badge badge--published">Xong ca</span>';
        if (c.status === "checked_in") return '<span class="badge badge--attended">Đã có mặt</span>';
        return '<span class="badge badge--new">Chưa điểm danh</span>';
      };

      const orgChips = (profile.byOrganization || [])
        .map((o) => `<span class="mgr-chip">${esc(o.label)}: <strong>${o.count}</strong></span>`)
        .join("");
      const roleChips = (profile.byRole || [])
        .map((r) => `<span class="mgr-chip">${esc(r.label)}: <strong>${r.count}</strong></span>`)
        .join("");

      const memberOpts = (assignees.members || [])
        .map(
          (m) =>
            `<option value="member:${esc(m.id)}" ${editingItem?.assigneeType === "member" && editingItem?.assigneeId === m.id ? "selected" : ""}>[CTV] ${esc(m.name)}${m.memberCode ? ` (${esc(m.memberCode)})` : ""}${m.phoneDisplay ? ` · ${esc(m.phoneDisplay)}` : ""}</option>`
        )
        .join("");
      const staffOpts = (assignees.staff || [])
        .map(
          (s) =>
            `<option value="staff:${esc(s.id)}" ${editingItem?.assigneeType === "staff" && editingItem?.assigneeId === s.id ? "selected" : ""}>[Ban] ${esc(s.name)} (${esc(s.department || s.role)})</option>`
        )
        .join("");

      const editingChecklistText = editingItem
        ? (editingItem.checklist || []).map((i) => i.text).join("\n")
        : "";

      const renderStationCrewRow = (c) => {
        const caps = [];
        if (c.canCheckin) caps.push('<span class="mgr-chip">Check-in (che SĐT)</span>');
        if (c.canCompanion) caps.push('<span class="mgr-chip">Đón khách</span>');
        if (c.canOverview) caps.push('<span class="mgr-chip">Điều phối đội</span>');
        if (c.canMedia) caps.push('<span class="mgr-chip">Kho /media/</span>');
        if (!caps.length) caps.push('<span class="mgr-chip">Zero PII</span>');
        const timeTxt = [c.callTime, c.endTime].filter(Boolean).join(" – ");
        return `<div class="crew-roster-card ${c.isLead ? "is-lead-card" : ""}" data-crew-card="${esc(c.id)}">
          <div class="crew-roster-head">
            <div>
              ${c.isLead ? '<span class="badge badge--lead">★ Trưởng ban</span> ' : ""}
              <strong>${esc(c.assigneeName)}</strong>
              ${c.assigneeCode ? `<span class="cell-sub" style="display:inline;margin-left:6px;">${esc(c.assigneeCode)}</span>` : ""}
              ${c.roleTemplate === "custom" ? `<span class="mgr-chip" style="margin-left:6px;">${esc(c.roleTitle)}</span>` : ""}
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;align-items:center;">
                ${crewStatusBadge(c)}
                ${timeTxt ? `<span class="mgr-chip">⏰ ${esc(timeTxt)}</span>` : ""}
                <span class="mgr-chip">Việc: <strong data-crew-progress="${esc(c.id)}">${c.checklistDone}/${c.checklistTotal}</strong></span>
                ${caps.join("")}
              </div>
              ${c.note ? `<p class="cell-sub" style="margin:6px 0 0;">Ghi chú: ${esc(c.note)}</p>` : ""}
            </div>
            ${
              canWriteEv
                ? `<div class="item-actions">
                    <button type="button" class="btn btn--${c.isLead ? "primary" : "ghost"} btn--sm" data-evcmd-crew-lead="${esc(c.id)}" data-is-lead="${c.isLead ? "1" : "0"}">${c.isLead ? "★ Trưởng ban" : "☆ Đặt Trưởng ban"}</button>
                    ${c.status !== "checked_in" ? `<button type="button" class="btn btn--outline btn--sm" data-evcmd-crew-arrived="${esc(c.id)}">Đã có mặt</button>` : ""}
                    <button type="button" class="btn btn--outline btn--sm" data-evcmd-crew-edit="${esc(c.id)}">Sửa</button>
                    <button type="button" class="btn btn--danger-ghost btn--sm" data-evcmd-crew-delete="${esc(c.id)}">Gỡ</button>
                  </div>`
                : ""
            }
          </div>
          ${
            (c.checklist || []).length
              ? `<div class="crew-checklist-preview">${c.checklist
                  .map(
                    (it) => `<label class="crew-chk-row ${it.done ? "is-done" : ""}">
                      <input type="checkbox" data-evcmd-crew-toggle="${esc(c.id)}" data-item-id="${esc(it.id)}" ${it.done ? "checked" : ""} ${canWriteEv ? "" : "disabled"}>
                      <span>${esc(it.text)}</span>
                    </label>`
                  )
                  .join("")}</div>`
              : ""
          }
        </div>`;
      };

      const allPeoplePool = [
        ...(assignees.members || []).map((m) => ({
          type: "member",
          id: m.id,
          name: m.name,
          sub: [m.memberCode, m.phoneDisplay].filter(Boolean).join(" · "),
          group: "CTV",
        })),
        ...(assignees.staff || []).map((s) => ({
          type: "staff",
          id: s.id,
          name: s.name,
          sub: s.department || s.role || "Ban",
          group: "Ban",
        })),
      ];

      const knownTplCodes = new Set(templates.map((t) => t.code));
      const customCrewList = crewList
        .filter((c) => !knownTplCodes.has(c.roleTemplate))
        .sort((a, b) => Number(b.isLead) - Number(a.isLead));

      const stationCardsHtml = templates
        .map((tpl, idx) => {
          const assigned = crewList
            .filter((c) => c.roleTemplate === tpl.code)
            .sort((a, b) => Number(b.isLead) - Number(a.isLead));
          const assignedKeys = new Set(assigned.map((c) => `${c.assigneeType}:${c.assigneeId}`));
          const availablePeople = allPeoplePool.filter((p) => !assignedKeys.has(`${p.type}:${p.id}`));
          const hasLead = assigned.some((c) => c.isLead);
          const permTags = [];
          if (tpl.canCheckin) permTags.push("DS Check-in (che SĐT)");
          if (tpl.canCompanion) permTags.push("Đón khách");
          if (tpl.canOverview) permTags.push("Chân dung khách & Đội");
          if (tpl.canMedia) permTags.push("Kho /media/ (7 ngày)");
          if (!permTags.length) permTags.push("Đọc Kịch bản · Zero PII");

          return `<section class="crew-station-box">
            <div class="crew-station-top">
              <div>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                  <span class="badge badge--${assigned.length ? "published" : "new"}">${idx + 1}. ${esc(tpl.title)}</span>
                  <span class="mgr-chip">⏰ ${esc(tpl.callTime)} – ${esc(tpl.endTime)}</span>
                  <span class="cell-sub" style="display:inline;">${esc(permTags.join(" · "))}</span>
                </div>
                <p class="cell-sub" style="margin:6px 0 0;">${esc(tpl.summary || "")}</p>
              </div>
              <span class="badge badge--${assigned.length ? "attended" : "contacted"}">${assigned.length ? `${assigned.length} người${hasLead ? " · Có Trưởng ban" : ""}` : "Chưa phân người"}</span>
            </div>

            ${
              canWriteEv
                ? `<details class="crew-multi-picker" data-details-key="pick-${esc(tpl.code)}" ${assigned.length === 0 ? "open" : ""}>
                    <summary>${assigned.length ? `+ Thêm người vào ${esc(tpl.title)}` : `Chọn 1 hoặc nhiều người vào ${esc(tpl.title)}`}</summary>
                    <form class="crew-multi-form" data-evcmd-quick-assign="${esc(tpl.code)}">
                      ${
                        availablePeople.length
                          ? `<div class="crew-pick-list">
                              ${availablePeople
                                .map((p) => {
                                  const val = `${p.type}:${p.id}`;
                                  return `<div class="crew-pick-row">
                                    <label class="crew-pick-main">
                                      <input type="checkbox" name="pick" value="${esc(val)}">
                                      <span><strong>${esc(p.name)}</strong> <small class="cell-sub" style="display:inline;">[${esc(p.group)}${p.sub ? ` · ${esc(p.sub)}` : ""}]</small></span>
                                    </label>
                                    <label class="crew-pick-lead" title="Đánh dấu Trưởng ban">
                                      <input type="checkbox" name="lead" value="${esc(val)}">
                                      <span>★ Trưởng ban</span>
                                    </label>
                                  </div>`;
                                })
                                .join("")}
                            </div>`
                          : `<p class="cell-sub" style="margin:4px 0;">Tất cả thành viên hiện có đã nằm trong ban này (bấm "Tạo nhanh tài khoản CTV" ở trên để thêm người mới).</p>`
                      }
                      <div class="crew-quick-assign-row" style="margin-top:8px;">
                        <label style="font-size:0.82rem;color:var(--muted);">Giờ đến:</label>
                        <input type="text" class="crew-qa-call" value="${esc(tpl.callTime)}" placeholder="18:30" aria-label="Giờ có mặt" style="width:92px;">
                        <button type="submit" class="btn btn--primary btn--sm" ${availablePeople.length ? "" : "disabled"}>+ Gán người đã chọn vào ban</button>
                      </div>
                    </form>
                  </details>`
                : ""
            }

            ${assigned.length ? `<div class="item-list" style="margin-top:8px;">${assigned.map(renderStationCrewRow).join("")}</div>` : ""}
          </section>`;
        })
        .join("");

      box.innerHTML = `<div class="deep-section">
        <div class="deep-card">
          <div class="panel-box-head panel-box-head--row" style="margin-bottom:10px;">
            <div>
              <h3 style="margin:0;">Điều hành Đội hình 5 Vai &amp; Chân dung khách hôm nay</h3>
              <span class="cell-sub">Chọn người vào từng vai bên dưới — hệ thống tự mở đúng quyền &amp; Checklist trên điện thoại CTV.</span>
            </div>
            <div class="btn-row">
              ${canWriteEv && crewList.length ? `<button type="button" class="btn btn--outline btn--sm" data-evcmd-crew-notify-all>✉️ Gửi thư phân vai</button>` : ""}
              <button type="button" class="btn btn--primary btn--sm" data-evcmd-crew-copy-zalo>📋 Copy gửi Zalo</button>
            </div>
          </div>
          <div class="mini-kpi-row">
            <div class="mini-kpi"><span>Tổng đăng ký</span><strong>${Number(pStats.total || 0)}</strong></div>
            <div class="mini-kpi"><span>Đã Check-in</span><strong>${Number(pStats.attended || 0)}</strong></div>
            <div class="mini-kpi"><span>Đi lần đầu</span><strong>${Number(profile.firstTimersCount || 0)}</strong></div>
            <div class="mini-kpi"><span>Đã phân vai</span><strong>${crewList.length} CTV</strong></div>
          </div>
          ${orgChips ? `<div style="margin-top:10px;"><span class="cell-sub" style="display:block;margin-bottom:4px;">Theo trường / đơn vị:</span><div class="btn-row" style="gap:6px;flex-wrap:wrap;">${orgChips}</div></div>` : ""}
          ${roleChips ? `<div style="margin-top:8px;"><span class="cell-sub" style="display:block;margin-bottom:4px;">Nhóm đối tượng:</span><div class="btn-row" style="gap:6px;flex-wrap:wrap;">${roleChips}</div></div>` : ""}
        </div>

        ${
          canWriteEv
            ? `<details class="deep-card" data-details-key="quick-member" ${quickMem ? 'open data-force-open="1"' : ""}>
                <summary style="cursor:pointer;font-weight:700;font-size:0.9rem;">+ CTV chưa có trong danh sách? Tạo nhanh tài khoản CTV (10 giây)</summary>
                <form id="evcmd-quick-member-form" class="admin-form" style="margin-top:10px;">
                  <div class="form-row-3">
                    <div class="field">
                      <label for="evcmd-qm-name">Họ tên CTV *</label>
                      <input id="evcmd-qm-name" type="text" required minlength="2" placeholder="Nguyễn Ngọc Ánh">
                    </div>
                    <div class="field">
                      <label for="evcmd-qm-phone">SĐT / Zalo *</label>
                      <input id="evcmd-qm-phone" type="tel" required placeholder="09xx...">
                    </div>
                    <div class="field">
                      <label for="evcmd-qm-org">Trường / Đơn vị</label>
                      <input id="evcmd-qm-org" type="text" placeholder="ĐH FPT / ĐHQGHN">
                    </div>
                  </div>
                  <button class="btn btn--primary btn--sm" type="submit">Tạo tài khoản CTV ngay</button>
                </form>
                ${
                  quickMem
                    ? `<div class="form-alert is-success" style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                        <span>Đã tạo <strong>${esc(quickMem.name)}</strong> (${esc(quickMem.memberCode)}) · SĐT: <code>${esc(quickMem.loginIdentifier)}</code> · MK tạm: <code>${esc(quickMem.tempPassword)}</code></span>
                        <button type="button" class="btn btn--primary btn--sm" data-evcmd-copy-qm>Copy gửi Zalo</button>
                      </div>`
                    : ""
                }
              </details>`
            : ""
        }

        <div class="crew-station-grid">${stationCardsHtml}</div>

        ${
          customCrewList.length
            ? `<div class="deep-card">
                <h3>Vai tùy chỉnh khác (${customCrewList.length})</h3>
                <div class="item-list">${customCrewList.map(renderStationCrewRow).join("")}</div>
              </div>`
            : ""
        }

        ${
          canWriteEv
            ? `<details class="deep-card" data-details-key="custom-crew" ${editingItem ? 'open data-force-open="1"' : ""}>
                <summary style="cursor:pointer;font-weight:700;font-size:0.9rem;">${editingItem ? `✏️ Đang sửa phân vai: ${esc(editingItem.assigneeName)} (${esc(editingItem.roleTitle)})` : "+ Tùy chỉnh chi tiết / Thêm vai tự đặt khác"}</summary>
                <div style="margin-top:12px;">
                  ${editingItem ? `<div style="margin-bottom:10px;"><button type="button" class="btn btn--ghost btn--sm" data-evcmd-crew-cancel-edit>← Hủy sửa</button></div>` : ""}
                  <div class="btn-row" style="gap:6px;flex-wrap:wrap;margin-bottom:12px;">
                    ${templates
                      .map(
                        (tpl) =>
                          `<button type="button" class="btn btn--outline btn--sm" data-evcmd-crew-tpl="${esc(tpl.code)}">${esc(tpl.title)}</button>`
                      )
                      .join("")}
                  </div>
                  <form id="evcmd-crew-form" class="admin-form">
                    <input type="hidden" id="evcmd-crew-id" value="${esc(editingItem?.id || "")}">
                    <input type="hidden" id="evcmd-crew-tpl" value="${esc(editingItem?.roleTemplate || "custom")}">
                    <div class="form-row-2">
                      <div class="field">
                        <label for="evcmd-crew-assignee">Người phụ trách (CTV hoặc Ban) *</label>
                        <select id="evcmd-crew-assignee" ${editingItem ? "disabled" : ""} required>
                          <option value="">— Chọn CTV / Thành viên —</option>
                          ${memberOpts ? `<optgroup label="CTV / Thành viên (/tham-gia/)">${memberOpts}</optgroup>` : ""}
                          ${staffOpts ? `<optgroup label="Ban chuyên môn (/admin)">${staffOpts}</optgroup>` : ""}
                        </select>
                      </div>
                      <div class="field">
                        <label for="evcmd-crew-title">Tên vị trí / Ban trực *</label>
                        <input id="evcmd-crew-title" type="text" required minlength="2" maxlength="120" value="${esc(editingItem?.roleTitle || "")}" placeholder="VD: Nhạc mộc / Âm thanh, Hỗ trợ Diễn giả...">
                      </div>
                    </div>
                    <div class="form-row-3">
                      <div class="field">
                        <label for="evcmd-crew-call">Giờ có mặt (Call Time)</label>
                        <input id="evcmd-crew-call" type="text" maxlength="40" value="${esc(editingItem?.callTime || "")}" placeholder="18:30">
                      </div>
                      <div class="field">
                        <label for="evcmd-crew-end">Giờ hết ca</label>
                        <input id="evcmd-crew-end" type="text" maxlength="40" value="${esc(editingItem?.endTime || "")}" placeholder="21:45">
                      </div>
                      <div class="field">
                        <label for="evcmd-crew-note">Ghi chú phân khu (tùy chọn)</label>
                        <input id="evcmd-crew-note" type="text" maxlength="300" value="${esc(editingItem?.note || "")}" placeholder="VD: Trực bàn cửa vào / Đầu ngõ 2...">
                      </div>
                    </div>
                    <fieldset class="chip-fieldset">
                      <legend>4 Công tắc quyền công cụ tự mở cho ca này (chuẩn Nghị định 13)</legend>
                      <div style="display:grid;gap:8px;margin-top:8px;">
                        <label class="check-chip"><input type="checkbox" id="evcmd-crew-checkin" ${editingItem?.canCheckin ? "checked" : ""}><span><strong>Mở Danh sách Check-in (che 6 số đầu SĐT + Quét QR + Walk-in)</strong> — Dành cho Lễ tân / Điều phối, tự khóa sau 24h.</span></label>
                        <label class="check-chip"><input type="checkbox" id="evcmd-crew-companion" ${editingItem?.canCompanion ? "checked" : ""}><span><strong>Hiện ở mục Người đón khách &amp; Hộp thoại sự kiện</strong> — Hỗ trợ khách đi một mình.</span></label>
                        <label class="check-chip"><input type="checkbox" id="evcmd-crew-overview" ${editingItem?.canOverview ? "checked" : ""}><span><strong>Bảng Điều phối toàn đội &amp; Chân dung khách (Zero-PII)</strong> — Xem đối tượng tham dự &amp; tiến độ checklist các ban.</span></label>
                        <label class="check-chip"><input type="checkbox" id="evcmd-crew-media" ${editingItem?.canMedia ? "checked" : ""}><span><strong>Mở Kho Ảnh /media/</strong> — Tải ảnh vào hàng chờ duyệt Safeguarding.</span></label>
                      </div>
                    </fieldset>
                    <div class="field">
                      <label for="evcmd-crew-checklist">Phần việc cần làm (mỗi dòng 1 đầu việc — CTV bấm tick trên điện thoại)</label>
                      <textarea id="evcmd-crew-checklist" rows="4" placeholder="18:30 · Chuẩn bị bàn lễ tân...&#10;18:45 · Đón khách &amp; điểm danh...">${esc(editingChecklistText)}</textarea>
                    </div>
                    <div class="btn-row">
                      <button class="btn btn--primary btn--sm" type="submit">${editingItem ? "Lưu cập nhật vai" : "+ Gán vai tùy chỉnh"}</button>
                    </div>
                  </form>
                </div>
              </details>`
            : ""
        }

        <details class="deep-card" data-details-key="brief" ${brief.programOutline ? "" : "open"}>
          <summary style="cursor:pointer;font-weight:700;font-size:0.9rem;">📋 Nội dung &amp; Kịch bản buổi gặp (hiển thị cho MC &amp; toàn đội trên điện thoại)</summary>
          <form id="evcmd-brief-form" class="admin-form" style="margin-top:12px;">
            <div class="btn-row" style="margin-bottom:6px;">
              <button type="button" class="btn btn--outline btn--sm" data-evcmd-fill-brief-tpl>Điền mẫu kịch bản buổi gặp</button>
            </div>
            <div class="field">
              <label for="evcmd-brief-outline">Mạch chương trình / Kịch bản theo mốc giờ (MC đọc trực tiếp trên app)</label>
              <textarea id="evcmd-brief-outline" rows="5" maxlength="6000" placeholder="19:15 · Mở vòng tròn...&#10;19:30 · Chia sẻ chính...&#10;21:10 · Tổng kết &amp; mời Lưu bút...">${esc(brief.programOutline || "")}</textarea>
            </div>
            <div class="form-row-2">
              <div class="field">
                <label for="evcmd-brief-speaker">Lưu ý nội dung, Diễn giả &amp; An toàn tâm lý</label>
                <textarea id="evcmd-brief-speaker" rows="3" maxlength="3000" placeholder="Không gian đồng đẳng, không ép phát biểu, chủ đề trọng tâm...">${esc(brief.speakerNotes || "")}</textarea>
              </div>
              <div class="field">
                <label for="evcmd-brief-meeting">Điểm tập trung CTV &amp; Gửi xe</label>
                <textarea id="evcmd-brief-meeting" rows="3" maxlength="600" placeholder="VD: Đầu ngõ 2 TTGDQP, có mặt sớm theo ca để brief nhanh...">${esc(brief.meetingPoint || "")}</textarea>
              </div>
            </div>
            ${canWriteEv ? `<div><button class="btn btn--primary btn--sm" type="submit">Lưu nội dung &amp; kịch bản</button></div>` : ""}
          </form>
        </details>
      </div>`;
      return;
    }

    if (tab === "lifecycle") {
      const savedAudioUrl = String(ev.reelAudioUrl || "").trim();
      const savedAudioTitle = String(ev.reelAudioTitle || "").trim();
      const isPresetMode =
        savedAudioUrl === "" ||
        savedAudioUrl === "preset:holaheart" ||
        savedAudioUrl === "preset:holagreen" ||
        savedAudioUrl === "preset:holaconnect" ||
        savedAudioUrl === "preset:silent";
      const audioMode = isPresetMode ? savedAudioUrl : "custom";
      const customAudioUrl = isPresetMode ? "" : savedAudioUrl;

      box.innerHTML = `<form id="evcmd-lifecycle-form" class="deep-section">
        <div class="deep-card">
          <h3>Trạng thái Sân khấu &amp; Khóa giữ chỗ</h3>
          <div class="form-row-2">
            <div class="field">
              <label for="evcmd-stage-override">Chế độ hiển thị trang <code>/su-kien/${esc(ev.slug || ev.id)}/</code></label>
              <select id="evcmd-stage-override">
                <option value="auto" ${(ev.stageOverride || "auto") === "auto" ? "selected" : ""}>Tự động theo ngày diễn ra</option>
                <option value="invite" ${ev.stageOverride === "invite" ? "selected" : ""}>Ép giữ giao diện Thư mời &amp; Giữ chỗ</option>
                <option value="memory" ${ev.stageOverride === "memory" ? "selected" : ""}>Ép mở Sân khấu Kỷ niệm (Album &amp; Lưu bút)</option>
              </select>
            </div>
            <div class="field">
              <label for="evcmd-status">Trạng thái công khai</label>
              <select id="evcmd-status">
                <option value="published" ${ev.status === "published" ? "selected" : ""}>Công khai trên website</option>
                <option value="draft" ${ev.status === "draft" ? "selected" : ""}>Lưu nháp (ẩn)</option>
              </select>
            </div>
          </div>
          <label class="field" for="evcmd-availability">Tình trạng buổi gặp</label>
          <select class="input" id="evcmd-availability">
            <option value="" ${!ev.rsvpClosed ? "selected" : ""}>Mở giữ chỗ theo sức chứa</option>
            <option value="closed" ${ev.rsvpClosed && !ev.closureReason ? "selected" : ""}>Đóng giữ chỗ</option>
            <option value="postponed" ${ev.closureReason === "postponed" ? "selected" : ""}>Tạm hoãn</option>
            <option value="cancelled" ${ev.closureReason === "cancelled" ? "selected" : ""}>Đã hủy</option>
          </select>
          ${
            !isEventPostStage(ev) && !state.evCmd.showPostTabs
              ? `<div style="margin-top:12px;padding-top:10px;border-top:1px dashed var(--line);display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span class="cell-sub" style="margin:0;">Các mục hậu kỳ (<strong>Kho ảnh</strong> &amp; <strong>Góp ý sau buổi</strong>) đang tự ẩn vì sự kiện chưa diễn ra.</span>
                  <button type="button" class="btn btn--ghost btn--sm" data-evcmd-reveal-post-tabs>Mở trước mục hậu kỳ</button>
                </div>`
              : ""
          }
        </div>

        <div class="deep-card">
          <h3>Nhạc nền Thước phim Kỷ niệm (Apple Photos Reel)</h3>
          <p class="page-sub" style="margin:0 0 12px;">Tùy biến bản nhạc riêng cho sự kiện này khi khách bấm "Phát thước phim kỷ niệm".</p>
          <div class="form-row-2">
            <div class="field">
              <label for="evcmd-reel-audio-mode">Chế độ nhạc nền</label>
              <select id="evcmd-reel-audio-mode">
                <option value="" ${audioMode === "" ? "selected" : ""}>Tự động theo trụ cột (Piano trầm ấm)</option>
                <option value="preset:holaheart" ${audioMode === "preset:holaheart" ? "selected" : ""}>Preset · HolaHeart (Fmaj9 ấm áp)</option>
                <option value="preset:holagreen" ${audioMode === "preset:holagreen" ? "selected" : ""}>Preset · HolaGreen (Gmaj9 rừng thông)</option>
                <option value="preset:holaconnect" ${audioMode === "preset:holaconnect" ? "selected" : ""}>Preset · HolaConnect (Cmaj9 tươi sáng)</option>
                <option value="preset:silent" ${audioMode === "preset:silent" ? "selected" : ""}>Tắt nhạc mặc định (Khách tự bật nếu muốn)</option>
                <option value="custom" ${audioMode === "custom" ? "selected" : ""}>Nhạc riêng (Tải file MP3/M4A/OGG/WAV hoặc dán link)</option>
              </select>
            </div>
            <div class="field">
              <label for="evcmd-reel-audio-title">Tên bản nhạc hiển thị trên thước phim (tùy chọn)</label>
              <input id="evcmd-reel-audio-title" type="text" maxlength="120" value="${esc(savedAudioTitle)}" placeholder="VD: Chiều rừng thông · Acoustic">
            </div>
          </div>
          <div id="evcmd-reel-custom-wrap" style="margin-top:12px;${audioMode === "custom" ? "" : "display:none;"}">
            <div class="field">
              <label for="evcmd-reel-audio-url">Đường dẫn tệp nhạc (MP3, M4A, OGG, WAV)</label>
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                <input id="evcmd-reel-audio-url" type="text" maxlength="500" value="${esc(customAudioUrl)}" placeholder="/api/media/... hoặc https://..." style="flex:1 1 240px;">
                <label class="btn btn--outline btn--sm" style="cursor:pointer;margin:0;white-space:nowrap;">
                  Tải tệp nhạc lên
                  <input id="evcmd-reel-audio-file" type="file" accept=".mp3,.m4a,.ogg,.wav,audio/mpeg,audio/mp4,audio/ogg,audio/wav" hidden>
                </label>
              </div>
              <small id="evcmd-reel-audio-status" class="cell-sub" style="display:block;margin-top:6px;">Hỗ trợ MP3, M4A, OGG, WAV (tối đa 15 MB qua Google Drive hoặc 8 MB qua KV).</small>
            </div>
            <div id="evcmd-reel-audio-player-wrap" style="margin-top:10px;${customAudioUrl ? "" : "display:none;"}">
              <audio id="evcmd-reel-audio-preview" controls preload="none" src="${esc(customAudioUrl)}" style="width:100%;height:40px;"></audio>
            </div>
          </div>
        </div>

        <div class="deep-card">
          <h3>Sức chứa &amp; Thanh hiển thị chỗ trống</h3>
          <div class="form-row-2">
            <div class="field">
              <label for="evcmd-seat-cap">Tổng sức chứa (0 = không giới hạn)</label>
              <input id="evcmd-seat-cap" type="number" min="0" max="5000" value="${Number(ev.seatCapacity || 0)}">
            </div>
            <div class="field">
              <label for="evcmd-ext-booked">Số chỗ đăng ký ngoài web</label>
              <input id="evcmd-ext-booked" type="number" min="0" max="5000" value="${Number(ev.externalBooked || 0)}">
            </div>
          </div>
          <label class="check-chip" style="margin-top:12px;">
            <input type="checkbox" id="evcmd-show-seat-bar" ${ev.showSeatBar ? "checked" : ""}>
            <span>Hiển thị thanh chỗ còn lại trên trang Thư mời</span>
          </label>
        </div>

        <div class="dialog-foot" style="padding:0;border:0;">
          <button class="btn btn--primary" type="submit">Lưu cấu hình điều hành</button>
        </div>
      </form>`;
      return;
    }

    if (tab === "media") {
      const alb = data.album;
      if (!alb) {
        box.innerHTML = `<div class="state-box">
          <h3>Sự kiện này chưa gắn Album ảnh</h3>
          <p>Bạn có thể tạo Album mới và tải ảnh gốc từ Ban Hình Ảnh tại cổng <code>/media/</code>.</p>
          <a class="btn btn--primary" href="${mediaPath}">Mở kho ảnh</a>
        </div>`;
        return;
      }

      const granted = alb.grantedMembers || [];
      const grantedSet = new Set(granted.map((g) => g.memberId));
      const availableMembers = (data.members || []).filter((m) => !grantedSet.has(m.id));

      box.innerHTML = `<div class="deep-section">
        <div class="mini-kpi-row">
          <div class="mini-kpi"><span>Tổng ảnh</span><strong>${alb.photoCount}</strong></div>
          <div class="mini-kpi"><span>Đã duyệt</span><strong>${alb.approvedCount}</strong></div>
          <div class="mini-kpi"><span>Chờ duyệt</span><strong>${alb.pendingCount}</strong></div>
          <div class="mini-kpi"><span>Quyền xem</span><strong style="font-size:0.9rem;">${esc(VISIBILITY_LABEL[alb.visibility] || alb.visibility)}</strong></div>
        </div>

        <form id="evcmd-album-form" class="deep-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
            <h3 style="margin:0;">Album gắn kết: ${esc(alb.title)}</h3>
            <a class="btn btn--outline btn--sm" href="${mediaPath}?album=${encodeURIComponent(alb.id)}">Quản lý ảnh</a>
          </div>
          <input type="hidden" id="evcmd-album-id" value="${esc(alb.id)}">
          <div class="form-row-2">
            <div class="field">
              <label for="evcmd-album-vis">Quyền xem Album &amp; Ảnh gốc (bảo vệ cả Edge Proxy)</label>
              <select id="evcmd-album-vis">
                <option value="public" ${alb.visibility === "public" ? "selected" : ""}>Công khai (ai có link cũng xem được)</option>
                <option value="members_only" ${alb.visibility === "members_only" ? "selected" : ""}>Chỉ Thành viên đăng nhập</option>
                <option value="attendees_only" ${alb.visibility === "attendees_only" ? "selected" : ""}>Người đã đăng ký / dự buổi &amp; người được cấp quyền</option>
                <option value="private" ${alb.visibility === "private" ? "selected" : ""}>Riêng tư tuyệt đối (chỉ Quản trị &amp; thành viên được cấp)</option>
              </select>
            </div>
            <div class="field">
              <label for="evcmd-album-status">Trạng thái Album</label>
              <select id="evcmd-album-status">
                <option value="published" ${alb.status === "published" ? "selected" : ""}>Xuất bản</option>
                <option value="draft" ${alb.status === "draft" ? "selected" : ""}>Ẩn (Nháp)</option>
              </select>
            </div>
          </div>
          <div style="margin-top:12px;">
            <button class="btn btn--primary btn--sm" type="submit">Lưu quyền xem Album</button>
          </div>
        </form>

        <div class="deep-card">
          <h3>Thành viên được cấp quyền xem riêng (${granted.length})</h3>
          <form id="evcmd-grant-member-form" class="inline-assign-bar" style="margin-bottom:12px;">
            <div class="field">
              <label for="evcmd-grant-member-select">Thêm thành viên được phép xem album này</label>
              <select id="evcmd-grant-member-select" required>
                <option value="">— Chọn thành viên —</option>
                ${availableMembers.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.memberCode)})</option>`).join("")}
              </select>
            </div>
            <button class="btn btn--outline btn--sm" type="submit" style="min-height:40px;">+ Cấp quyền xem</button>
          </form>
          ${
            granted.length
              ? `<div class="item-list">${granted
                  .map(
                    (g) => `<div class="user-row">
                      <div>
                        <strong>${esc(g.name)}</strong>
                        <span class="cell-sub"><code>${esc(g.memberCode)}</code>${g.phoneDisplay ? ` · ${esc(g.phoneDisplay)}` : ""} · Cấp lúc ${esc(formatVnDateTime(g.grantedAt))}</span>
                      </div>
                      <div class="item-actions">
                        <button class="btn btn--danger-ghost btn--sm" type="button" data-evcmd-revoke-member="${esc(g.memberId)}" data-album-id="${esc(alb.id)}">Thu hồi</button>
                      </div>
                    </div>`
                  )
                  .join("")}</div>`
              : `<p class="page-sub">Chưa cấp quyền riêng cho thành viên nào (chế độ quyền xem chung phía trên vẫn đang áp dụng).</p>`
          }
        </div>
      </div>`;
      return;
    }

    if (tab === "feedbacks") {
      const fbs = data.feedbacks || [];
      box.innerHTML = fbs.length
        ? renderFeedbackCards(fbs, "evcmd")
        : `<div class="state-box"><h3>Chưa có góp ý nào cho sự kiện này</h3><p>Góp ý gửi từ Sân khấu Kỷ niệm của buổi gặp sẽ xuất hiện trực tiếp tại đây.</p></div>`;
      return;
    }

    if (tab === "email") {
      const provider = data.emailProvider || {};
      const logs = data.emailLogs || [];
      const activeEmailSet = new Set();
      const attendedEmailSet = new Set();
      for (const r of data.registrations || []) {
        const em = String(r.email || "").trim().toLowerCase();
        if (!em || !em.includes("@") || r.status === "cancelled") continue;
        activeEmailSet.add(em);
        if (r.status === "attended") attendedEmailSet.add(em);
      }
      const defaultAlbumUrl =
        (data.album && data.album.driveUrl) || `${SITE_ORIGIN}/su-kien/${ev.slug || ev.id}/`;
      const defaultTestEmail = (state.user && state.user.email) || "phungsu@holarise.org";
      const tplLabels = {
        rsvp_confirm: "Xác nhận giữ chỗ",
        event_reminder: "Nhắc trước giờ G",
        event_thankyou: "Cảm ơn & Album",
        test_preview: "Bản test",
      };
      const statusBadge = (s) => {
        if (s === "sent") return `<span class="badge badge--attended">Đã gửi</span>`;
        if (s === "failed") return `<span class="badge badge--cancelled">Lỗi</span>`;
        return `<span class="badge badge--pending">Bỏ qua</span>`;
      };

      box.innerHTML = `<div class="deep-section">
        <div class="deep-card">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
            <h3 style="margin:0;">Trạng thái kênh gửi Email</h3>
            <span class="badge ${provider.canSendToGuests ? "badge--attended" : "badge--pending"}">${esc(provider.label || "Chưa cấu hình")}</span>
          </div>
          <p class="page-sub" style="margin:0;">
            Khách giữ chỗ có email: <strong>${activeEmailSet.size}</strong> · Đã check-in có email: <strong>${attendedEmailSet.size}</strong> · Thư xác nhận giữ chỗ tự động gửi ngay khi khách RSVP có điền email.
          </p>
        </div>

        <form id="evcmd-email-form" class="deep-card admin-form">
          <h3>Soạn &amp; Gửi thư cho khách sự kiện</h3>
          <div class="form-row-2">
            <div class="field">
              <label for="evcmd-email-tpl">Loại thư</label>
              <select id="evcmd-email-tpl">
                <option value="event_reminder" ${getEventEffectiveKind(ev) === "upcoming" ? "selected" : ""}>Thư nhắc trước giờ G</option>
                <option value="event_thankyou" ${getEventEffectiveKind(ev) === "past" ? "selected" : ""}>Thư cảm ơn &amp; mở Kho ảnh sau buổi</option>
              </select>
            </div>
            <div class="field">
              <label for="evcmd-email-audience">Đối tượng nhận</label>
              <select id="evcmd-email-audience">
                <option value="active">Tất cả khách giữ chỗ có email (${activeEmailSet.size})</option>
                <option value="attended">Chỉ khách đã check-in có email (${attendedEmailSet.size})</option>
              </select>
            </div>
          </div>
          <div class="form-row-2">
            <div class="field">
              <label for="evcmd-email-lang">Ngôn ngữ thư</label>
              <select id="evcmd-email-lang">
                <option value="vi">Tiếng Việt</option>
                <option value="en">English</option>
              </select>
            </div>
            <div class="field">
              <label for="evcmd-email-test-to">Email nhận bản test</label>
              <input id="evcmd-email-test-to" type="email" value="${esc(defaultTestEmail)}" placeholder="phungsu@holarise.org">
            </div>
          </div>
          <div class="field">
            <label for="evcmd-email-album-url">Link Kho ảnh / Kỷ niệm (dùng cho Thư cảm ơn)</label>
            <input id="evcmd-email-album-url" type="url" value="${esc(defaultAlbumUrl)}" placeholder="https://holarise.org/su-kien/...">
          </div>
          <div class="field">
            <label for="evcmd-email-note">Lời nhắn thêm từ Ban Điều Phối (tùy chọn)</label>
            <textarea id="evcmd-email-note" rows="3" placeholder="Ví dụ: Gửi xe miễn phí ngay cổng quán, trời Hòa Lạc tối hơi lạnh bạn nhớ mang áo khoác mỏng."></textarea>
          </div>
          <div id="evcmd-email-alert" class="form-alert" hidden></div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
            <button class="btn btn--outline btn--sm" type="button" data-evcmd-email-action="preview">Xem trước nội dung</button>
            <button class="btn btn--outline btn--sm" type="button" data-evcmd-email-action="test">Gửi bản test</button>
            <button class="btn btn--primary btn--sm" type="button" data-evcmd-email-action="send_all">Gửi cho khách sự kiện</button>
          </div>
          <div id="evcmd-email-preview-wrap" hidden style="margin-top:14px;border:1px solid var(--line-strong);border-radius:10px;overflow:hidden;background:#FAF8F4;">
            <div style="padding:10px 14px;background:#F5F1E8;border-bottom:1px solid var(--line-strong);font-size:13px;">
              <strong>Tiêu đề:</strong> <span id="evcmd-email-preview-subject">—</span>
              <span id="evcmd-email-preview-meta" class="cell-sub" style="margin-left:8px;"></span>
            </div>
            <iframe id="evcmd-email-preview-frame" title="Xem trước email" sandbox="" style="width:100%;height:420px;border:0;background:#FAF8F4;"></iframe>
          </div>
        </form>

        <div class="deep-card">
          <h3>Lịch sử gửi Email (${logs.length})</h3>
          ${
            logs.length
              ? `<div class="table-wrap"><table class="data-table">
                  <thead><tr><th>Thời gian</th><th>Người nhận</th><th>Loại thư</th><th>Kênh</th><th>Trạng thái</th></tr></thead>
                  <tbody>${logs
                    .map(
                      (l) => `<tr>
                        <td><span class="cell-sub">${esc(formatVnDateTime(l.createdAt))}</span></td>
                        <td><strong>${esc(l.recipientName || "—")}</strong><span class="cell-sub">${esc(l.recipientEmail)}</span></td>
                        <td>${esc(tplLabels[l.templateType] || l.templateType)}</td>
                        <td><code>${esc(l.provider || "none")}</code></td>
                        <td>${statusBadge(l.status)}${l.errorMessage ? `<span class="cell-sub" style="display:block;color:#b42318;">${esc(l.errorMessage.slice(0, 90))}</span>` : ""}</td>
                      </tr>`
                    )
                    .join("")}</tbody>
                </table></div>`
              : `<p class="page-sub" style="margin:0;">Chưa có email nào được gửi cho sự kiện này.</p>`
          }
        </div>
      </div>`;
    }
  }

  /* =========================================================================
     TAB 5: VISUALS, PARTNERS, INTEGRATIONS & SECURITY
     ========================================================================= */
  function getVisualSlotData(visuals, key) {
    const v = visuals && typeof visuals === "object" ? visuals : {};
    if (window.riseVisualSlots) return v.rise?.[key] || {};
    if (key === "hero" || key === "about") {
      return {
        url: v[`${key}Image`] || "",
        alt: v[`${key}ImageAlt`] || "",
        altEn: v[`${key}ImageAltEn`] || "",
        isIllustration: Boolean(v[`${key}IsIllustration`]),
      };
    }
    const p = v.pillars && v.pillars[key] ? v.pillars[key] : {};
    return { url: p.image || "", alt: p.imageAlt || "", altEn: p.imageAltEn || "", isIllustration: Boolean(p.isIllustration) };
  }

  function frameControls(slot, cur) {
    const hero = slot.key === "hero";
    const defaults = hero ? { x: 62, y: 38, mx: 73, my: 50 } : {};
    return `<select aria-label="Xem trước khung ảnh" data-frame-device>
      <option value="">Máy tính</option><option value="m">Điện thoại</option>
    </select>` + ["", "m"].map(prefix => `
      <div data-frame="${prefix}" ${prefix ? "hidden" : ""} ${cur[prefix+"x"] != null ? "data-adjusted" : ""}>
        ${["x","y"].map((axis, i) => {
          const name = prefix + axis;
          const original = defaults[name] ?? 50;
          return `<label>${i ? "Dọc" : "Ngang"}
            <input data-axis="${name}" type="range" min="0" max="100" data-default="${original}" value="${cur[name] ?? original}">
          </label>`;
        }).join("")}
      </div>`).join("");
  }

  function previewFrame(card) {
    const device = card.querySelector("[data-frame-device]")?.value;
    if (device == null) return;
    card.classList.toggle("phone-frame", device === "m");
    for (const group of card.querySelectorAll("[data-frame]")) {
      group.hidden = group.dataset.frame !== device;
      if (group.hidden) continue;
      const [x, y] = group.querySelectorAll("input");
      card.querySelector("img").style.objectPosition = x.value + "% " + y.value + "%";
    }
  }

  function sharedPhoto(slot) {
    if (!slot.group || slot.key.startsWith("asset-")) return null;
    const name = slot.fallback.split("/").pop().split(".")[0];
    return state.visuals.rise?.["asset-" + name];
  }

  function renderVisualsEditor() {
    const grid = $("#visuals-editor-grid");
    if (!grid) return;
    grid.replaceChildren();
    const pages = $("#visual-page");
    if (window.riseVisualSlots) {
      $("#visual-page-field").hidden = false;
      $("#box-visuals .panel-box-head p").textContent = "Dùng ảnh chụp thực tế. Căn khung riêng cho máy tính và điện thoại. Bản tiếng Việt và tiếng Anh dùng chung ảnh.";
      const selected = pages.value;
      const groups = [...new Set(VISUAL_SLOTS.map(slot => slot.group))];
      pages.replaceChildren(...groups.map(name => new Option(name, name)));
      pages.value = selected || groups[0];
      pages.onchange = () => showVisualGroup(pages.value);
    }
    showVisualGroup(pages.value);
    $("#btn-save-visuals").disabled = false;
  }

  // Mount each group once, keeping drafts when switching between pages.
  function showVisualGroup(group) {
    const grid = $("#visuals-editor-grid");
    for (const card of grid.children) card.hidden = card.dataset.group !== group;
    $("#visual-page-hint").textContent = !group ? "" : group === "Ảnh dùng chung"
      ? "Áp dụng ở mọi vị trí dùng ảnh này, trừ nơi đã thay ảnh riêng."
      : "Ảnh bìa hoạt động, bài viết và ảnh trong kho được sửa tại từng mục tương ứng.";
    if (grid.querySelector("article:not([hidden])")) return;
    const slots = VISUAL_SLOTS.filter(slot => (slot.group || "") === group);
    grid.insertAdjacentHTML("beforeend", slots.map((slot, index) => {
      const cur = getVisualSlotData(state.visuals, slot.key);
      const shared = sharedPhoto(slot);
      const src = cur.url || shared?.url || slot.fallback;
      const isCustom = Boolean(slot.group ? Object.keys(cur).length : cur.url && cur.url !== slot.fallback);
      return `<article class="visual-slot-card" data-visual-slot="${esc(slot.key)}" data-group="${esc(group)}">
        <div class="visual-slot-media">
          <img id="vis-prev-${esc(slot.key)}" src="${esc(src)}" alt="Xem trước ${esc(slot.label)}" loading="lazy">
          <span class="visual-slot-badge ${isCustom ? "is-custom" : ""}">${isCustom ? "Đã chỉnh" : "Mặc định"}</span>
        </div>
        <div class="visual-slot-body">
          <div class="visual-slot-bar">
            <strong>${group ? (index+1) + ". " : ""}${esc(slot.label)}</strong>
            <div class="visual-slot-actions">
              <label class="btn btn--outline btn--sm visual-pick-btn">
                <span>Thay ảnh</span>
                <input type="file" accept="image/*" class="visually-hidden" data-visual-upload="${esc(slot.key)}">
              </label>
              <button class="btn btn--ghost btn--sm" type="button" data-open-crop="vis-url-${esc(slot.key)}" data-crop-preview="vis-prev-${esc(slot.key)}" data-crop-meta="vis-meta-${esc(slot.key)}" data-crop-category="giao-dien" data-default-ratio="1.7778">Cắt khung</button>
              <button class="btn btn--ghost btn--sm" type="button" data-visual-reset="${esc(slot.key)}" ${isCustom ? "" : "hidden"}>Mặc định</button>
            </div>
          </div>
          <div class="upload-meta visual-slot-meta" id="vis-meta-${esc(slot.key)}"></div>
          ${group ? frameControls(slot, cur) : ""}
          <details class="visual-slot-more">
            <summary>Mô tả ảnh &amp; tùy chọn nâng cao</summary>
            <div class="visual-slot-more-body">
              <div class="field">
                <label for="vis-alt-${esc(slot.key)}">Mô tả ảnh tiếng Việt</label>
                <input type="text" maxlength="240" id="vis-alt-${esc(slot.key)}" value="${esc(cur.alt || "")}" placeholder="Mô tả ngắn gọn nội dung ảnh">
              </div>
              <div class="field">
                <label for="vis-alt-en-${esc(slot.key)}">Mô tả ảnh tiếng Anh</label>
                <input type="text" maxlength="240" id="vis-alt-en-${esc(slot.key)}" value="${esc(cur.altEn || "")}" placeholder="Mô tả ngắn bằng tiếng Anh">
              </div>
              <div class="field">
                <label for="vis-url-${esc(slot.key)}">Đường dẫn ảnh</label>
                <input type="text" id="vis-url-${esc(slot.key)}" value="${esc(cur.url || "")}" placeholder="${esc(slot.fallback)}" autocorrect="off" autocapitalize="none" spellcheck="false">
              </div>
              <label class="check-chip" ${group ? "hidden" : ""}>
                <input type="checkbox" id="vis-real-${esc(slot.key)}" ${cur.isIllustration ? "" : "checked"}>
                <span>Ảnh chụp thật (ẩn nhãn Ảnh định hướng)</span>
              </label>
            </div>
          </details>
        </div>
      </article>`;
    }).join(""));
    for (const card of grid.querySelectorAll("article:not([hidden])")) previewFrame(card);
  }

  function renderPartnersList() {
    const box = $("#partners-container");
    if (!box) return;
    if (!state.partners.length) {
      renderEmptyState(
        box,
        "Chưa công bố đối tác nào",
        "Trang web sẽ tự ẩn dải đối tác cho tới khi bạn thêm và bật hiển thị ít nhất một đơn vị đồng hành.",
        "+ Thêm đối tác đầu tiên",
        "new-partner"
      );
      return;
    }

    box.innerHTML = `<div class="item-list">${state.partners
      .map(
        (p) => `<article class="item-row">
          ${p.logoUrl ? `<img class="item-thumb" src="${esc(p.logoUrl)}" alt="${esc(p.name)}" loading="lazy">` : ""}
          <div class="item-body">
            <div class="item-meta">
              <span class="badge badge--${p.isActive ? "published" : "draft"}">${p.isActive ? "Đang hiển thị" : "Đang ẩn"}</span>
              <span>${esc(p.role || "Đơn vị Đồng hành")}</span>
            </div>
            <h3>${esc(p.name)}</h3>
            ${p.websiteUrl ? `<p class="item-excerpt">${esc(p.websiteUrl)}</p>` : ""}
          </div>
          <div class="item-actions">
            <button class="btn btn--outline btn--sm" type="button" data-toggle-partner="${esc(p.id)}">${p.isActive ? "Ẩn" : "Hiện"}</button>
            <button class="btn btn--outline btn--sm" type="button" data-edit-partner="${esc(p.id)}">Sửa</button>
            <button class="btn btn--danger-ghost btn--sm" type="button" data-delete-partner="${esc(p.id)}">Xóa</button>
          </div>
        </article>`
      )
      .join("")}</div>`;
  }

  function openPartnerDialog(partner = null) {
    const form = $("#partner-form");
    form.reset();
    showAlert($("#partner-alert"), "");
    $("#partner-dialog-title").textContent = partner ? "Chỉnh sửa đối tác đồng hành" : "Thêm đối tác đồng hành";
    $("#pn-id").value = partner ? partner.id : "";
    $("#pn-name").value = partner ? partner.name : "";
    $("#pn-role").value = partner ? partner.role || "Không gian Đồng hành" : "Không gian Đồng hành";
    $("#pn-website").value = partner ? partner.websiteUrl || "" : "";
    $("#pn-logo").value = partner ? partner.logoUrl || "" : "";
    $("#pn-logo-preview").src = partner && partner.logoUrl ? partner.logoUrl : "/assets/images/logo-mark.png?v=79a4756fc8";
    $("#pn-logo-meta").textContent = "Chọn ảnh logo PNG/JPG gọn nhẹ (tùy chọn).";
    $("#pn-active").checked = partner ? Boolean(partner.isActive) : true;
    $("#partner-dialog").showModal();
  }

  async function savePartnersList(nextList, successMsg) {
    const res = await api("/api/admin/partners", { method: "PUT", body: { items: nextList } });
    state.partners = res.items || [];
    renderPartnersList();
    if (successMsg) toast(successMsg, "success");
  }

  /* =========================================================================
     COMMAND PALETTE (Cmd/Ctrl + K — Zero-Dependency Native <dialog>)
     ========================================================================= */
  function initCommandPalette() {
    const dialog = $("#cmdk-dialog");
    const input = $("#cmdk-input");
    const listEl = $("#cmdk-list");
    const openBtn = $("#btn-open-cmdk");
    if (!dialog || !input || !listEl) return;

    const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "");
    const kbdHint = $("#cmdk-kbd-hint");
    if (kbdHint && !isMac) kbdHint.textContent = "Ctrl+K";

    let items = [];
    let activeIdx = 0;

    function normText(s) {
      return String(s || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D")
        .toLowerCase();
    }

    function buildCommandItems() {
      const mgr = window.__holariseManager;
      const canTab = (t) => (!mgr ? true : mgr.canAccessTab(t));
      const canPerm = (p) => (!mgr ? true : mgr.hasPerm(p));
      const isSuper = !mgr ? true : mgr.isEffectiveSuperAdmin();
      const out = [];

      const navEntries = [
        { tab: "overview", label: "Tổng quan", hint: "Điều hành · 4 KPI", kw: "tong quan dashboard kpi" },
        { tab: "tasks", label: "Kế hoạch & Nhiệm vụ", hint: "Danh sách việc 4 Ban", kw: "nhiem vu viec task" },
        { tab: "timeline", label: "Timeline & Mốc sự kiện", hint: "Kế hoạch · Đếm ngược", kw: "timeline moc lich trinh" },
        { tab: "events", label: "Lịch sự kiện", hint: "Sự kiện & Đón khách", kw: "su kien event lich" },
        { tab: "registrations", label: "Đón khách", hint: "Sự kiện & Đón khách", kw: "don dang ky check in khach" },
        { tab: "proposals", label: "Đề xuất hợp tác", hint: "Liên hệ đối tác", kw: "doi tac hop tac" },
        { tab: "inbox", label: "Hộp thoại Đồng hành", hint: "Chat khách & thành viên", kw: "hop thoai chat tin nhan" },
        { tab: "feedbacks", label: "Góp ý & Báo lỗi", hint: "Phản hồi web & sự kiện", kw: "gop y bao loi bug feedback" },
        { tab: "posts", label: "Bài viết Hành trình", hint: "Nội dung & Kho ảnh", kw: "bai viet hanh trinh blog" },
        { tab: "reflections", label: "Lưu bút & Cảm nhận", hint: "Kiểm duyệt công khai", kw: "luu but cam nhan reflection" },
        { tab: "members", label: "Thành viên & Quyền Media", hint: "Danh bạ 360°", kw: "thanh vien member the media" },
        { tab: "analytics", label: "Phân tích, Tốc độ & SEO Hub", hint: "Chủ nhiệm · Analytics", kw: "phan tich seo analytics cwv" },
        { tab: "settings", sub: "visuals", label: "Cài đặt · Giao diện & Đối tác", hint: "Ảnh web & đối tác", kw: "cai dat anh giao dien doi tac" },
        { tab: "settings", sub: "team", label: "Cài đặt · Nhân sự & Phân quyền", hint: "4 Ban & lời mời 48h", kw: "phan quyen nhan su doi ngu 4 ban" },
        { tab: "settings", sub: "audit", label: "Cài đặt · Nhật ký thao tác", hint: "Audit Log", kw: "nhat ky audit log" },
        { tab: "settings", sub: "integrations", label: "Cài đặt · Kết nối & API", hint: "Sheets, Drive, Gemini AI", kw: "sheets drive gemini api key webhook" },
        { tab: "settings", sub: "security", label: "Cài đặt · Bảo mật cá nhân", hint: "Passkey & Mật khẩu", kw: "bao mat passkey mat khau" },
      ];

      navEntries.forEach((n) => {
        const permTab = n.tab === "timeline" ? "tasks" : n.tab;
        if (!canTab(permTab)) return;
        out.push({
          group: "Điều hướng",
          label: n.label,
          hint: n.hint,
          search: normText(`${n.label} ${n.hint} ${n.kw}`),
          run: () => {
            if (n.tab === "settings" && n.sub) {
              state.setSubtab = n.sub;
              switchSubtab("data-set-subtab", "data-set-panel", n.sub);
              switchTab("settings");
            } else {
              switchTab(n.tab);
            }
          },
        });
      });

      if (canPerm("media.read")) {
        out.push({
          group: "Điều hướng",
          label: "Mở Cổng Kho Ảnh (/media/) ↗",
          hint: "Ban Hình Ảnh · Safeguarding",
          search: normText("kho anh media portal safeguarding album"),
          run: () => {
            window.location.href = mediaPath;
          },
        });
      }

      out.push({
        group: "Tài khoản",
        label: "Tài khoản & Bảo mật cá nhân",
        hint: "Đổi mật khẩu · Face ID / Passkey",
        search: normText("tai khoan bao mat doi mat khau passkey face id touch id"),
        run: () => openAccountSecurityDialog(),
      });

      if (canPerm("events.write")) {
        out.push({
          group: "Thao tác nhanh",
          label: "+ Đăng sự kiện mới",
          hint: "Mở trình tạo sự kiện",
          search: normText("tao dang su kien moi new event"),
          run: () => openEventDialog(null),
        });
      }
      if (canPerm("posts.draft")) {
        out.push({
          group: "Thao tác nhanh",
          label: "+ Viết bài Hành trình mới",
          hint: "Mở trình soạn thảo bài viết",
          search: normText("viet bai moi hanh trinh new post"),
          run: () => openPostDialog(null),
        });
      }
      if (canPerm("tasks.write")) {
        out.push({
          group: "Thao tác nhanh",
          label: "+ Giao nhiệm vụ mới",
          hint: "Phân công cho 4 Ban / CTV",
          search: normText("giao nhiem vu viec moi new task"),
          run: () => {
            switchTab("tasks");
            $("#btn-new-task")?.click();
          },
        });
      }
      if (canPerm("members.write") || canPerm("members.capabilities")) {
        out.push({
          group: "Thao tác nhanh",
          label: "+ Thêm thành viên mới",
          hint: "Tạo Thẻ Thành Viên Hola",
          search: normText("them thanh vien moi new member"),
          run: () => openMemberDialog(null),
        });
      }
      if (isSuper) {
        out.push({
          group: "Thao tác nhanh",
          label: "+ Mời nhân sự Ban qua link 48h",
          hint: "Cài đặt · Nhân sự & Phân quyền",
          search: normText("moi nhan su ban invite link 48h"),
          run: () => {
            state.setSubtab = "team";
            switchSubtab("data-set-subtab", "data-set-panel", "team");
            switchTab("settings");
            $("#btn-new-invite")?.click();
          },
        });
      }

      (state.events || []).slice(0, 12).forEach((ev) => {
        out.push({
          group: "Sự kiện",
          label: ev.title || ev.slug,
          hint: `${ev.dateDisplay || ev.date || ""} · Điều hành`,
          search: normText(`${ev.title} ${ev.slug} ${ev.location || ""}`),
          run: () => openEventCommand(ev.id, "attendees"),
        });
      });

      (state.members || []).slice(0, 15).forEach((m) => {
        out.push({
          group: "Thành viên",
          label: `${m.name} (${m.memberCode})`,
          hint: m.phoneDisplay || m.email || m.organization || "Hồ sơ 360°",
          search: normText(`${m.name} ${m.memberCode} ${m.phoneDisplay || ""} ${m.email || ""} ${m.organization || ""}`),
          run: () => openMember360(m.id, "journey"),
        });
      });

      return out;
    }

    function renderList() {
      const q = normText(input.value.trim());
      const all = buildCommandItems();
      items = q ? all.filter((it) => it.search.includes(q)).slice(0, 14) : all.slice(0, 12);
      if (activeIdx >= items.length) activeIdx = 0;

      if (!items.length) {
        listEl.innerHTML = `<div class="cmdk-empty">Không tìm thấy mục nào khớp “${esc(input.value.trim())}”.</div>`;
        return;
      }

      let lastGroup = "";
      listEl.innerHTML = items
        .map((it, idx) => {
          const groupHtml =
            it.group !== lastGroup ? `<div class="cmdk-group-label">${esc(it.group)}</div>` : "";
          lastGroup = it.group;
          return `${groupHtml}<button type="button" class="cmdk-item ${idx === activeIdx ? "is-active" : ""}" role="option" aria-selected="${idx === activeIdx}" data-cmdk-idx="${idx}">
            <span class="cmdk-item-label">${esc(it.label)}</span>
            <span class="cmdk-item-hint">${esc(it.hint)}</span>
          </button>`;
        })
        .join("");
    }

    function openPalette() {
      window.__holariseManager?.closeMobileDrawer?.();
      input.value = "";
      activeIdx = 0;
      renderList();
      if (!dialog.open) dialog.showModal();
      input.focus();
    }

    function executeIdx(idx) {
      const item = items[idx];
      if (!item) return;
      dialog.close();
      item.run();
    }

    openBtn?.addEventListener("click", openPalette);
    $("#btn-open-cmdk-top")?.addEventListener("click", openPalette);
    $("#btn-open-cmdk-mobile")?.addEventListener("click", openPalette);

    // Safari / WebKit fallback for <dialog closedby="any"> light-dismiss
    if (typeof HTMLDialogElement !== "undefined" && !("closedBy" in HTMLDialogElement.prototype)) {
      const isOutsideDialog = (e, dlg) => {
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      $$('dialog[closedby="any"]').forEach((dlg) => {
        let pressedOutside = false;
        dlg.addEventListener("pointerdown", (e) => {
          pressedOutside = isOutsideDialog(e, dlg);
        });
        dlg.addEventListener("pointerup", (e) => {
          if (pressedOutside && isOutsideDialog(e, dlg)) {
            dlg.close();
          }
          pressedOutside = false;
        });
      });
    }

    // Keyboard navigation (ArrowLeft / ArrowRight / Home / End) for all subtab bars
    $$('.subtab-bar[role="tablist"]').forEach((tablist) => {
      tablist.addEventListener("keydown", (e) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
        const tabs = $$('[role="tab"]:not([hidden])', tablist);
        if (!tabs.length) return;
        const idx = tabs.indexOf(document.activeElement);
        if (idx === -1) return;
        e.preventDefault();
        let next = idx;
        if (e.key === "ArrowRight") next = (idx + 1) % tabs.length;
        else if (e.key === "ArrowLeft") next = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = tabs.length - 1;
        tabs[next].focus();
        tabs[next].click();
      });
    });

    // Sync collapsible filter folds: open on desktop, folded on mobile for airy above-the-fold view
    const desktopMq = window.matchMedia("(min-width: 769px)");
    const syncFilterFolds = () => {
      $$("details.mobile-filter-fold").forEach((d) => {
        d.open = desktopMq.matches;
      });
    };
    syncFilterFolds();
    desktopMq.addEventListener?.("change", syncFilterFolds);

    input.addEventListener("input", () => {
      activeIdx = 0;
      renderList();
    });

    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (items.length) {
          activeIdx = (activeIdx + 1) % items.length;
          renderList();
          listEl.querySelector(".cmdk-item.is-active")?.scrollIntoView({ block: "nearest" });
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (items.length) {
          activeIdx = (activeIdx - 1 + items.length) % items.length;
          renderList();
          listEl.querySelector(".cmdk-item.is-active")?.scrollIntoView({ block: "nearest" });
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        executeIdx(activeIdx);
      }
    });

    listEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cmdk-idx]");
      if (!btn) return;
      executeIdx(Number(btn.getAttribute("data-cmdk-idx")));
    });

    document.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        if ($("#admin-shell")?.hidden) return;
        e.preventDefault();
        if (dialog.open) dialog.close();
        else openPalette();
      }
    });
  }

  function renderAiApiConfig(cfg) {
    const healthEl = $("#ai-api-health");
    const listEl = $("#ai-api-slots-list");
    const slots = Array.isArray(cfg?.slots) ? cfg.slots : [];
    const count = Number(cfg?.keyCount || slots.length || 0);
    if (healthEl) {
      healthEl.innerHTML = `
        <span class="health-pill ${count > 0 ? "is-ok" : "is-warn"}"><span class="health-dot"></span>Gemini API Pool: ${count > 0 ? `${count} khóa đang hoạt động` : "Chưa có khóa nào"}</span>
        <span class="health-pill is-ok"><span class="health-dot"></span>Model: ${esc(cfg?.model || "gemini-nano-banana-2.1")}</span>
        <span class="health-pill is-ok"><span class="health-dot"></span>Mặc định: ${esc(cfg?.defaultImageSize || "2K")} · ${esc(cfg?.defaultAspectRatio === "auto" ? "Giữ tỉ lệ gốc" : cfg?.defaultAspectRatio || "auto")}</span>
      `;
    }
    if (listEl) {
      if (slots.length === 0) {
        listEl.innerHTML = '<p class="field-hint">Chưa có khóa Gemini nào được gắn. Dán khóa vào ô bên dưới để kích hoạt AI Studio trên <code>/media/</code>.</p>';
      } else {
        listEl.innerHTML = slots
          .map(
            (s) => `
            <div class="user-row" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border:1px solid var(--line,rgba(11,17,15,0.1));border-radius:10px;margin-bottom:8px;background:#fff;">
              <div style="min-width:0;">
                <strong style="display:block;font-size:0.88rem;">${esc(s.label)}</strong>
                <span style="font-size:0.78rem;color:var(--muted,#5c6b64);">${esc(s.masked || "")} · ${s.source === "admin" ? "Lưu trong Admin (D1)" : `Cloudflare Env (${esc(s.source)})`}</span>
              </div>
              ${
                s.removable
                  ? `<button class="btn btn--outline btn--sm" type="button" data-remove-ai-key="${esc(s.id)}">Xóa</button>`
                  : '<span class="field-hint" style="margin:0;">Env</span>'
              }
            </div>`
          )
          .join("");
      }
    }
    if ($("#ai-def-model")) $("#ai-def-model").value = cfg?.model || "gemini-nano-banana-2.1";
    if ($("#ai-def-fallback-model")) $("#ai-def-fallback-model").value = cfg?.fallbackModel || "";
    if ($("#ai-def-size")) $("#ai-def-size").value = cfg?.defaultImageSize || "2K";
    if ($("#ai-def-ratio")) $("#ai-def-ratio").value = cfg?.defaultAspectRatio || "auto";
    if ($("#ai-def-slogan")) $("#ai-def-slogan").value = cfg?.defaultSlogan ?? "Together We Rise, Together We Serve.";
  }

  async function loadSettings() {
    const [vRes, pRes, sRes, mInfo, aiRes] = await Promise.allSettled([
      api("/api/admin/visuals"),
      api("/api/admin/partners"),
      api("/api/admin/settings"),
      getMediaStorageInfo(),
      api("/api/admin/ai-config"),
    ]);

    if (vRes.status === "fulfilled") {
      state.visuals = vRes.value.visuals || {};
      state.visualRevision = vRes.value.revision;
      renderVisualsEditor();
    }
    if (vRes.status !== "fulfilled") showAlert($("#visuals-alert"), "Chưa tải được ảnh. Bạn thử tải lại trang nhé.");
    if (pRes.status === "fulfilled") {
      state.partners = pRes.value.items || [];
      renderPartnersList();
    } else {
      renderErrorState($("#partners-container"), pRes.reason?.message || "Lỗi tải đối tác", "settings");
    }
    if (sRes.status === "fulfilled") {
      const s = sRes.value.settings || {};
      $("#set-notify-email").value = s.notify_email || "";
      $("#set-webhook-url").value = s.gas_webhook_url || "";
      $("#set-webhook-secret").value = "";
      $("#set-secret-hint").textContent = s.has_webhook_secret
        ? "Đã lưu mã bí mật. Để trống nếu giữ nguyên, hoặc nhập mã mới để thay thế."
        : "Nhập mã trùng với WEBHOOK_SECRET bạn đặt trong Google Apps Script.";
      const driveOk = mInfo.status === "fulfilled" && mInfo.value?.driveConfigured;
      const healthEl = $("#integration-health");
      if (healthEl) {
        healthEl.innerHTML = `
          <span class="health-pill ${driveOk ? "is-ok" : "is-warn"}"><span class="health-dot"></span>Google Drive: ${driveOk ? "Đang hoạt động (ảnh gốc)" : "Đang dùng MEDIA_KV"}</span>
          <span class="health-pill ${s.resend_configured ? "is-ok" : "is-warn"}"><span class="health-dot"></span>Resend · ${s.resend_configured ? "Đã có khóa gửi thư" : "Chưa có khóa gửi thư"}</span>
          <span class="health-pill ${s.gas_webhook_url ? "is-ok" : "is-warn"}"><span class="health-dot"></span>Apps Script: ${s.gas_webhook_url ? "Đã cấu hình URL" : "Chưa cấu hình"}</span>
          <span class="health-pill ${s.has_webhook_secret ? "is-ok" : "is-warn"}"><span class="health-dot"></span>Webhook Secret: ${s.has_webhook_secret ? "Đã bảo vệ" : "Chưa đặt"}</span>
        `;
      }
    }
    if (aiRes.status === "fulfilled") {
      renderAiApiConfig(aiRes.value);
    }
    if (state.setSubtab === "team" || state.setSubtab === "audit") {
      window.__holariseManager?.loadTeamAndAudit();
    }
  }

  /* =========================================================================
     Event Binding & Submissions
     ========================================================================= */
  function bindEvents() {
    // Primary navigation
    $$("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
    });

    // Sub-tabs
    $$("[data-set-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.setSubtab = btn.getAttribute("data-set-subtab");
        switchSubtab("data-set-subtab", "data-set-panel", state.setSubtab);
        syncUrlParams();
        if (state.setSubtab === "team" || state.setSubtab === "audit") {
          window.__holariseManager?.loadTeamAndAudit();
        }
      });
    });

    // Command Palette (Cmd/Ctrl + K — Linear/Twenty-style instant navigation)
    initCommandPalette();
    $$("[data-post-mode]").forEach((btn) => {
      btn.addEventListener("click", () => setPostEditorMode(btn.getAttribute("data-post-mode")));
    });

    // Logout
    const handleLogout = async () => {
      clearHandoffTimer();
      try {
        await api("/api/auth/logout", { method: "POST" });
      } finally {
        state.user = null;
        window.__holariseNgv?.pause?.();
        showAuthScreen({ initialized: true });
        toast("Đã đăng xuất an toàn.");
      }
    };
    $("#btn-logout")?.addEventListener("click", handleLogout);
    $("#btn-forbidden-logout")?.addEventListener("click", handleLogout);
    $("#btn-handoff-logout")?.addEventListener("click", handleLogout);
    $("#btn-invite-back-login")?.addEventListener("click", () => {
      history.replaceState(null, "", window.location.pathname);
      showAuthScreen({ initialized: true });
    });
    $("#btn-open-account-security")?.addEventListener("click", () => {
      window.__holariseManager?.closeMobileDrawer?.();
      if (state.user?.canonicalRole === "ngv") {
        window.location.href = "/tham-gia/";
        return;
      }
      openAccountSecurityDialog();
    });

    // Auth: Passkey Login
    $("#btn-passkey-login")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      const alertEl = $("#passkey-alert");
      showAlert(alertEl, "");
      if (!window.HolaPasskey?.isSupported?.()) {
        showAlert(alertEl, "Thiết bị này chưa hỗ trợ sinh trắc học. Vui lòng đăng nhập bằng Email và Mật khẩu ở trên.");
        return;
      }
      const span = btn.querySelector("span") || btn;
      const prev = span.textContent;
      btn.disabled = true;
      span.textContent = "Đang xác thực...";
      try {
        const res = await window.HolaPasskey.loginWithPasskey("");
        toast(`Chào mừng trở lại, ${res.user.name}!`, "success");
        handleAuthenticatedUser(res.user, Boolean(res.isSoleAdmin), res);
      } catch (err) {
        if (!err?.cancelled) {
          showAlert(alertEl, err?.message || "Đăng nhập sinh trắc học không thành công.");
        }
      } finally {
        btn.disabled = false;
        span.textContent = prev;
      }
    });

    // Auth: Email + Password Login
    $("#login-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const btn = form.querySelector('button[type="submit"]');
      const alertEl = $("#login-alert");
      showAlert(alertEl, "");
      if (!form.checkValidity()) {
        form.querySelector(":invalid")?.focus();
        showAlert(alertEl, "Vui lòng nhập email và mật khẩu hợp lệ.");
        return;
      }
      btn.disabled = true;
      btn.textContent = "Đang đăng nhập...";
      try {
        const res = await api("/api/auth/login", {
          method: "POST",
          body: {
            email: $("#login-email").value.trim(),
            password: $("#login-password").value,
          },
        });
        form.reset();
        if (res.ngvWorkspace && res.ngvUser) {
          enterNgvShell(res.ngvUser, res);
        } else {
          handleAuthenticatedUser(res.user, Boolean(res.isSoleAdmin), res);
        }
      } catch (err) {
        showAlert(alertEl, formatApiError(err));
      } finally {
        btn.disabled = false;
        btn.textContent = "Đăng nhập";
      }
    });

    // Auth: Bootstrap (empty DB)
    $("#bootstrap-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const btn = form.querySelector('button[type="submit"]');
      const alertEl = $("#boot-alert");
      showAlert(alertEl, "");
      if (!form.checkValidity()) {
        form.querySelector(":invalid")?.focus();
        showAlert(alertEl, "Vui lòng điền đầy đủ họ tên, email và mật khẩu tối thiểu 8 ký tự.");
        return;
      }
      btn.disabled = true;
      btn.textContent = "Đang khởi tạo...";
      try {
        const res = await api("/api/auth/bootstrap", {
          method: "POST",
          body: {
            name: $("#boot-name").value.trim(),
            email: $("#boot-email").value.trim(),
            password: $("#boot-password").value,
          },
        });
        toast("Khởi tạo Quản trị chính thành công!", "success");
        const st = await api("/api/auth/status");
        handleAuthenticatedUser(st.user || res.user, Boolean(st.isSoleAdmin), st);
      } catch (err) {
        showAlert(alertEl, formatApiError(err));
      } finally {
        btn.disabled = false;
        btn.textContent = "Tạo tài khoản Quản trị chính";
      }
    });

    // Overview quick refresh & actions
    $("#btn-refresh-overview")?.addEventListener("click", () => loadOverview({ silent: true }));
    $$("[data-quick-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.getAttribute("data-quick-action");
        if (act === "new-event") openEventDialog(null);
        else if (act === "new-post") openPostDialog(null);
      });
    });

    // Registrations filters, pagination & export
    $("#reg-stats").addEventListener("click", e => {
      const chip = e.target.closest("[data-reg-status]");
      if (!chip) return;
      state.regFilter.status = chip.dataset.regStatus;
      syncUrlParams();
      loadRegistrations();
    });
    $("#reg-event-filter").addEventListener("change", e => {
      switchTab("registrations", true, { eventId: e.target.value });
    });
    $("#reg-filter-form").addEventListener("submit", e => {
      e.preventDefault();
      state.regFilter.q = $("#reg-search").value.trim();
      syncUrlParams();
      loadRegistrations();
    });
    $("#reg-search").addEventListener("input", e => {
      if (!e.target.value && state.regFilter.q) $("#reg-filter-form").requestSubmit();
    });
    $("#btn-refresh-regs").addEventListener("click", () => loadRegistrations(false, { silent: true, preserveLoadedCount: true }));
    $("#btn-load-more-regs").addEventListener("click", () => loadRegistrations(true));
    $("#btn-export-csv").addEventListener("click", () => {
      window.location.href = `/api/admin/registrations/export?${registrationParams()}`;
    });

    // Registration detail modal submit / convert to member / resync / delete
    $("#reg-detail-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = $("#reg-detail-id").value;
      const btn = e.currentTarget.querySelector('button[type="submit"]');
      const alertEl = $("#reg-detail-alert");
      showAlert(alertEl, "");
      btn.disabled = true;
      btn.textContent = "Đang lưu...";
      try {
        await api(`/api/admin/registrations/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: {
            status: $("#reg-detail-status").disabled ? undefined : $("#reg-detail-status").value,
            expectedStatus: $("#reg-detail-id").dataset.original,
            admin_note: $("#reg-detail-note").value.trim(),
          },
        });
        $("#reg-dialog").close();
        toast("Đã lưu cập nhật.", "success");
        loadRegistrations(false, { silent: true, preserveLoadedCount: true });
      } catch (err) {
        showAlert(alertEl, formatApiError(err));
      } finally {
        btn.disabled = false;
        btn.textContent = "Lưu cập nhật";
      }
    });

    $("#btn-reg-to-member")?.addEventListener("click", () => {
      const id = $("#reg-detail-id").value;
      const reg = state.registrations.find((r) => r.id === id);
      if (!reg) return;
      $("#reg-dialog").close();
      openMemberDialog({
        name: reg.full_name,
        phoneDisplay: reg.phone,
        email: reg.email,
        organization: reg.organization,
        notes: `Chuyển từ đơn ${reg.id} (${reg.activity_title})`,
      });
    });

    $("#btn-resync-reg")?.addEventListener("click", async () => {
      const id = $("#reg-detail-id").value;
      const btn = $("#btn-resync-reg");
      btn.disabled = true;
      btn.textContent = "Đang đồng bộ...";
      try {
        const res = await api(`/api/admin/registrations/${encodeURIComponent(id)}/resync`, { method: "POST" });
        if (res.sync_status === "synced") toast("Đã đồng bộ Google Sheets.", "success");
        else if (res.sync_status === "skipped") toast("Chưa cấu hình URL Google Apps Script trong mục Cài đặt.", "error");
        else toast(res.sync_error || "Đồng bộ thất bại.", "error");
        $("#reg-dialog").close();
        loadRegistrations(false, { silent: true, preserveLoadedCount: true });
      } catch (err) {
        toast(formatApiError(err), "error");
      } finally {
        btn.disabled = false;
        btn.textContent = "Đồng bộ lại Sheet";
      }
    });

    $("#btn-delete-reg")?.addEventListener("click", async () => {
      const id = $("#reg-detail-id").value;
      const ok = await openConfirmDialog({
        title: "Xóa đơn đăng ký",
        message: `Xóa vĩnh viễn đơn đăng ký ${id}? Thao tác này không thể hoàn tác.`,
        confirmLabel: "Xóa đơn",
        danger: true,
      });
      if (!ok) return;
      try {
        await api(`/api/admin/registrations/${encodeURIComponent(id)}`, { method: "DELETE" });
        $("#reg-dialog").close();
        toast("Đã xóa đơn đăng ký.");
        state.registrations = state.registrations.filter((r) => r.id !== id);
        renderPreservingUi($("#regs-container"), renderRegistrationsTable);
        loadRegistrations(false, { silent: true, preserveLoadedCount: true });
      } catch (err) {
        toast(err.message, "error");
      }
    });

    // Events filter, search, presets & submit
    $("#btn-refresh-events")?.addEventListener("click", () => loadEvents({ silent: true }));
    $("#btn-new-event")?.addEventListener("click", () => openEventDialog(null));
    $$("[data-ev-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.eventFilter = btn.getAttribute("data-ev-filter");
        $$("[data-ev-filter]").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderEventsList();
      });
    });
    $("#event-search")?.addEventListener("input", (e) => {
      state.eventSearch = e.target.value || "";
      renderEventsList();
    });
    $$("[data-ev-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = EVENT_PRESETS[btn.getAttribute("data-ev-preset")];
        if (!p) return;
        $("#ev-type").value = p.type;
        $("#ev-time").value = p.time;
        $("#ev-location").value = p.location;
        $("#ev-fee").value = p.fee;
        $("#ev-seats").value = p.seats;
        $("#ev-seat-capacity").value = p.seatCapacity;
        $("#ev-image").value = p.image;
        $("#ev-image-preview").src = p.image;
        const set = new Set(p.filters);
        $$('input[name="filters"]', $("#event-form")).forEach((cb) => {
          cb.checked = set.has(cb.value);
        });
        toast("Đã điền mẫu. Hãy kiểm tra giờ và điểm hẹn.", "success");
      });
    });

    async function renderEventAlbumPicker(selectedAlbumId = "") {
      const box = $("#ev-album-picker");
      if (!box) return;
      box.innerHTML = `<p class="ev-album-picker-empty">Đang tải ảnh từ Kho Ảnh...</p>`;

      try {
        const albumsRes = await api("/api/admin/albums?limit=100");
        const albums = Array.isArray(albumsRes?.items) ? albumsRes.items : [];
        if (albums.length === 0) {
          box.innerHTML = `<p class="ev-album-picker-empty">Chưa có album ảnh nào. Bạn có thể tải trực tiếp ảnh từ máy ở ô trên.</p>`;
          return;
        }

        const preferredId =
          selectedAlbumId ||
          state.editingEventAlbumId ||
          (albums.find((a) => Number(a.photoCount || 0) > 0) || albums[0]).id;
        const activeAlbumMeta = albums.find((a) => a.id === preferredId) || albums[0];

        const detail = await api(`/api/admin/albums/${encodeURIComponent(activeAlbumMeta.id)}`);
        const album = detail?.album || activeAlbumMeta;
        const allPhotos = Array.isArray(detail?.photos) ? detail.photos : [];
        const imagePhotos = allPhotos.filter((p) => p.mediaType !== "video");
        const approvedPhotos = imagePhotos.filter((p) => (p.approvalStatus || "approved") === "approved");
        const pendingCount = imagePhotos.filter((p) => p.approvalStatus === "pending").length;

        const isPublished = (album.status || "published") === "published";
        const isPublicVis = (album.visibility || "public") === "public";
        const isAlbumPublic = isPublished && isPublicVis;
        const currentImg = ($("#ev-image")?.value || "").trim();

        const optionsHtml = albums
          .map((a) => {
            const count = Number(a.photoCount || 0);
            const tag = a.id === state.editingEventAlbumId ? " ★ Album sự kiện này" : "";
            return `<option value="${esc(a.id)}" ${a.id === album.id ? "selected" : ""}>${esc(a.title || a.slug)} (${count} ảnh)${tag}</option>`;
          })
          .join("");

        let noticeHtml = "";
        if (!isAlbumPublic) {
          const reasonText = !isPublished
            ? "Album này đang ở trạng thái <strong>Nháp</strong>."
            : "Album này đang giới hạn quyền xem (không Công khai).";
          noticeHtml = `<div class="ev-album-picker-notice">
            <span>${reasonText} Mở Công khai album để ảnh thật hiển thị hợp lệ làm ảnh bìa sự kiện.</span>
            <button class="btn btn--primary btn--sm" type="button" data-ev-publish-album="${esc(album.id)}">Mở Công khai Album này</button>
          </div>`;
        }

        const gridHtml = approvedPhotos.length
          ? `<div class="ev-album-picker-grid">${approvedPhotos
              .map((p) => {
                const chosenUrl = p.displayUrl || p.url;
                const thumbUrl = chosenUrl.startsWith("/api/media/drive/") ? `${chosenUrl}?w=320` : chosenUrl;
                const isSelected = currentImg === chosenUrl || currentImg === p.url;
                return `<button type="button" class="ev-album-thumb ${isSelected ? "is-selected" : ""}" data-ev-pick-url="${esc(chosenUrl)}" data-ev-pick-alt="${esc(p.alt || p.caption || "")}" title="${esc(p.caption || p.alt || "Chọn làm ảnh bìa")}">
                  <img src="${esc(thumbUrl)}" alt="${esc(p.alt || p.caption || "Ảnh thực tế")}" loading="lazy">
                </button>`;
              })
              .join("")}</div>`
          : `<p class="ev-album-picker-empty">Album này chưa có ảnh nào đã duyệt${pendingCount > 0 ? ` (đang có ${pendingCount} ảnh chờ duyệt trong Kho Ảnh)` : ""}.</p>`;

        const footerNote = pendingCount > 0 && approvedPhotos.length > 0
          ? `<p class="ev-album-picker-empty">Đang ẩn ${pendingCount} ảnh chờ duyệt (chỉ ảnh đã duyệt mới được dùng làm ảnh bìa công khai).</p>`
          : "";

        box.innerHTML = `
          <div class="ev-album-picker-head">
            <select id="ev-album-picker-select" aria-label="Chọn album ảnh">${optionsHtml}</select>
            <button class="btn btn--ghost btn--sm" type="button" id="btn-ev-picker-close">Đóng</button>
          </div>
          ${noticeHtml}
          ${gridHtml}
          ${footerNote}
        `;
      } catch (err) {
        box.innerHTML = `<p class="ev-album-picker-empty">Không tải được danh sách ảnh: ${esc(err.message)}</p>`;
      }
    }

    $("#btn-ev-pick-album")?.addEventListener("click", () => {
      const box = $("#ev-album-picker");
      if (!box) return;
      if (!box.hidden) {
        box.hidden = true;
        return;
      }
      box.hidden = false;
      renderEventAlbumPicker(state.editingEventAlbumId);
    });

    $("#ev-album-picker")?.addEventListener("change", (e) => {
      const sel = e.target.closest("#ev-album-picker-select");
      if (sel) {
        renderEventAlbumPicker(sel.value);
      }
    });

    $("#ev-album-picker")?.addEventListener("click", async (e) => {
      if (e.target.closest("#btn-ev-picker-close")) {
        const box = $("#ev-album-picker");
        if (box) box.hidden = true;
        return;
      }

      const pubBtn = e.target.closest("[data-ev-publish-album]");
      if (pubBtn) {
        const albumId = pubBtn.getAttribute("data-ev-publish-album");
        if (!confirm("Chuyển album này sang trạng thái Công khai để dùng ảnh làm ảnh bìa sự kiện?")) return;
        pubBtn.disabled = true;
        pubBtn.textContent = "Đang mở...";
        try {
          await api(`/api/admin/albums/${encodeURIComponent(albumId)}`, {
            method: "PUT",
            body: { status: "published", visibility: "public" },
          });
          toast("Đã chuyển album sang Công khai.", "success");
          await renderEventAlbumPicker(albumId);
        } catch (err) {
          toast(err.message, "error");
          pubBtn.disabled = false;
          pubBtn.textContent = "Mở Công khai Album này";
        }
        return;
      }

      const thumbBtn = e.target.closest("[data-ev-pick-url]");
      if (thumbBtn) {
        const chosenUrl = thumbBtn.getAttribute("data-ev-pick-url") || "";
        const chosenAlt = thumbBtn.getAttribute("data-ev-pick-alt") || "";
        if (!chosenUrl) return;
        $("#ev-image").value = chosenUrl;
        $("#ev-image-preview").src = chosenUrl;
        if (chosenAlt && !$("#ev-image-alt").value.trim()) {
          $("#ev-image-alt").value = chosenAlt;
        }
        $("#ev-image-meta").textContent = "Đã chọn ảnh thật từ Album — bấm Lưu & Cập nhật ngay để áp dụng.";
        const box = $("#ev-album-picker");
        if (box) box.hidden = true;
        toast("Đã chọn ảnh bìa từ Album.", "success");
      }
    });

    $("#event-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const btn = form.querySelector('button[type="submit"]');
      const alertEl = $("#ev-alert");
      showAlert(alertEl, "");

      const id = $("#ev-id").value.trim();
      const filters = $$('input[name="filters"]:checked', form).map((cb) => cb.value);
      const highlights = $("#ev-highlights")
        .value.split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 6);

      const evAudioMode = $("#ev-reel-audio-mode")?.value || "";
      const evCustomAudioUrl = ($("#ev-reel-audio-url")?.value || "").trim();
      if (evAudioMode === "custom" && !evCustomAudioUrl) {
        showAlert(alertEl, "Vui lòng tải tệp nhạc lên hoặc dán đường dẫn nhạc hợp lệ.");
        $("#ev-reel-audio-url")?.focus();
        return;
      }
      const reelAudioUrl = evAudioMode === "custom" ? evCustomAudioUrl : evAudioMode;
      const reelAudioTitle = ($("#ev-reel-audio-title")?.value || "").trim();

      const body = {
        kind: $("#ev-kind").value,
        status: $("#ev-status").value,
        sortOrder: Number($("#ev-sort-order").value || 0),
        title: $("#ev-title").value.trim(),
        titleEn: $("#ev-title-en").value.trim(),
        type: $("#ev-type").value,
        date: $("#ev-date").value.trim(),
        dateDisplay: $("#ev-date-display").value.trim(),
        time: $("#ev-time").value.trim(),
        location: $("#ev-location").value.trim(),
        fee: $("#ev-fee").value.trim(),
        zaloGroupUrl: $("#ev-zalo-url").value.trim(),
        youtubeUrl: $("#ev-youtube-url")?.value?.trim() || "",
        reelAudioUrl,
        reelAudioTitle,
        seats: $("#ev-seats").value.trim(),
        seatCapacity: Number($("#ev-seat-capacity").value || 0),
        externalBooked: Number($("#ev-external-booked").value || 0),
        showSeatBar: Boolean($("#ev-show-seat-bar").checked),
        summary: $("#ev-summary").value.trim(),
        summaryEn: $("#ev-summary-en").value.trim(),
        highlights,
        participants: $("#ev-participants").value.trim(),
        image: $("#ev-image").value.trim(),
        imageAlt: $("#ev-image-alt").value.trim(),
        filters,
      };

      btn.disabled = true;
      btn.textContent = "Đang lưu...";
      try {
        if (id) {
          await api(`/api/admin/events/${encodeURIComponent(id)}`, { method: "PUT", body });
          toast(body.status === "draft" ? "Đã lưu bản nháp." : "Đã cập nhật sự kiện trên website.", "success");
        } else {
          await api("/api/admin/events", { method: "POST", body });
          toast(body.status === "draft" ? "Đã lưu bản nháp." : "Đã xuất bản sự kiện.", "success");
        }
        $("#event-dialog").close();
        if (state.activeTab === "events") loadEvents({ silent: true });
        else if (state.activeTab === "overview") loadOverview({ silent: true });
      } catch (err) {
        showAlert(alertEl, formatApiError(err));
      } finally {
        btn.disabled = false;
        btn.textContent = "Lưu & Cập nhật ngay";
      }
    });

    // Posts filter, search, Markdown toolbar & submit
    $("#btn-refresh-posts")?.addEventListener("click", () => loadPosts({ silent: true }));
    $("#btn-new-post")?.addEventListener("click", () => openPostDialog(null));
    $("#btn-new-story")?.addEventListener("click", () => openPostDialog(null, true));
    $("#post-status").addEventListener("change", updatePostFields);
    $("#post-category").addEventListener("change", () => {
      if (isStory() && !$("#post-id").value) $("#post-status").value = "draft";
      updatePostFields();
    });
    $("#post-dialog").addEventListener("close", () => {
      postEditor = null;
      clearPostPhotos();
    });
    $("#post-choose-images").addEventListener("click", () => $("#post-inline-files").click());
    $("#post-inline-files").addEventListener("change", (e) => {
      if (hasPermission("media.upload")) {
        for (const file of e.target.files) {
          if (file.type.startsWith("image/")) queuePostPhoto(file);
          else toast("Bạn hãy chọn tệp ảnh.", "error");
        }
      }
      e.target.value = "";
    });
    $("#post-add-url").addEventListener("click", () => queuePostPhoto());
    $("#post-insert-images").addEventListener("click", insertPostPhotos);
    $("#post-form").addEventListener("input", () => {
      if (!$("#post-preview-pane").hidden) renderPostPreview();
    });
    $$("[data-post-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.postFilter = btn.getAttribute("data-post-filter");
        $$("[data-post-filter]").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderPostsList();
      });
    });
    $("#post-search")?.addEventListener("input", (e) => {
      state.postSearch = e.target.value || "";
      renderPostsList();
    });
    $("#post-title")?.addEventListener("input", () => {
      if (!state.slugTouched) $("#post-slug").value = slugifyVi($("#post-title").value);
    });
    $("#post-slug")?.addEventListener("input", () => {
      state.slugTouched = true;
    });
    $("#post-content")?.addEventListener("input", updatePostWordCount);

    $$("[data-md-insert]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ta = $("#post-content");
        if (!ta) return;
        const kind = btn.getAttribute("data-md-insert");
        const start = ta.selectionStart ?? ta.value.length;
        const end = ta.selectionEnd ?? start;
        const selected = ta.value.slice(start, end);
        const snippets = {
          h2: `\n\n## ${selected || "Tiêu đề mục"}\n\n`,
          h3: `\n\n### ${selected || "Tiểu mục"}\n\n`,
          bold: `**${selected || "từ khóa nổi bật"}**`,
          quote: `\n\n> ${selected || "Trích dẫn ngắn từ buổi gặp"}\n\n`,
          list: `\n- ${selected || "Ý đầu tiên"}\n- Ý thứ hai\n`,
          link: `[${selected || "Xem lịch hoạt động"}](/lich-hoat-dong/)`,
        };
        const insert = snippets[kind] || "";
        ta.setRangeText(insert, start, end, "end");
        ta.focus();
        updatePostWordCount();
      });
    });

    $("#post-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const btn = form.querySelector('button[type="submit"]');
      const alertEl = $("#post-alert");
      showAlert(alertEl, "");

      const editor = postEditor;
      if (!editor || editor.saving || editor.uploading) return;
      if ($("#post-image-file").disabled) {
        showAlert(alertEl, "Ảnh bìa đang tải lên. Vui lòng chờ một chút.");
        return;
      }
      if (!$("#post-photo-queue").hidden) {
        setPostEditorMode("write");
        $("#post-photo-message").textContent = "Chèn hoặc bỏ ảnh đã chọn trước khi lưu bài.";
        $("#post-insert-images").focus();
        return;
      }
      const id = $("#post-id").value.trim();
      const filters = $$('input[name="filters"]:checked', form).map((cb) => cb.value);
      const body = {
        title: $("#post-title").value.trim(),
        slug: $("#post-slug").value.trim(),
        status: $("#post-status").value,
        category: $("#post-category").value,
        categorySlug: isStory() ? "chuyen-chung-minh" : undefined,
        location: isStory() ? $("#post-location").value.trim() : "",
        date: $("#post-date").value.trim(),
        author: $("#post-author").value.trim(),
        image: $("#post-image").value.trim(),
        imageAlt: $("#post-image-alt").value.trim(),
        youtubeUrl: $("#post-youtube-url")?.value?.trim() || "",
        excerpt: $("#post-excerpt").value.trim(),
        content: $("#post-content").value,
        reviewNote: $("#post-review-note")?.value?.trim() || "",
        filters: isStory() ? [] : filters,
      };

      editor.saving = true;
      btn.disabled = true;
      btn.textContent = "Đang lưu…";
      try {
        const result = await api(id ? `/api/admin/posts/${encodeURIComponent(id)}` : "/api/admin/posts", {
          method: id ? "PUT" : "POST", body,
        });
        const status = result.item?.status || body.status;
        toast({
          draft: "Đã lưu bản nháp.", pending_review: "Đã gửi bài để duyệt.",
          changes_requested: "Đã gửi góp ý.", published: editor.published ? "Đã cập nhật bài viết." : "Đã đăng bài lên Hành trình.",
        }[status], "success");
        if (postEditor === editor) $("#post-dialog").close();
        if (state.activeTab === "posts") loadPosts({ silent: true });
        else if (state.activeTab === "overview") loadOverview({ silent: true });
      } catch (err) {
        if (postEditor !== editor) return;
        showAlert(alertEl, formatApiError(err));
        alertEl.focus();
      } finally {
        editor.saving = false;
        if (postEditor === editor) {
          btn.disabled = false;
          updatePostFields();
        }
      }
    });

    // Independent modules: Reflections, Members & Feedbacks
    $("#btn-refresh-reflections")?.addEventListener("click", () => loadAdminReflections({ silent: true }));
    $("#btn-refresh-members")?.addEventListener("click", () => loadAdminMembers({ silent: true }));
    $("#panel-members")?.addEventListener("click", (e) => {
      const fBtn = e.target.closest("[data-member-filter]");
      if (!fBtn) return;
      state.memberFilter = fBtn.getAttribute("data-member-filter") || "all";
      if (state.memberFilter === "all") {
        state.memberDeptFilter = "";
        if ($("#member-dept-filter")) $("#member-dept-filter").value = "";
      }
      $$("[data-member-filter]", $("#panel-members")).forEach((b) => {
        b.classList.toggle("is-active", b.getAttribute("data-member-filter") === state.memberFilter);
      });
      renderAdminMembersList();
    });
    $("#member-dept-filter")?.addEventListener("change", (e) => {
      state.memberDeptFilter = e.target.value || "";
      if (state.memberDeptFilter && state.memberFilter === "standard") {
        state.memberFilter = "all";
      }
      renderAdminMembersList();
    });
    $("#member-360-dialog")?.addEventListener("change", (e) => {
      if (e.target && e.target.id === "m360-is-ngv") {
        const checked = Boolean(e.target.checked);
        const cfg = $("#m360-ngv-config-body");
        const hero = $("#m360-ngv-hero");
        if (cfg) cfg.hidden = !checked;
        if (hero) {
          hero.classList.toggle("is-active", checked);
          const h3 = hero.querySelector("h3");
          if (h3) h3.textContent = checked ? "Đã kích hoạt Thẻ NGV · Mở cổng /admin/" : "Chưa gắn Thẻ NGV (Thành viên thường)";
          const swTxt = hero.querySelector(".ngv-switch-text");
          if (swTxt) swTxt.textContent = checked ? "Đang là NGV" : "Gán thẻ NGV";
        }
      }
      if (e.target && e.target.name === "managerRoles") {
        const lbl = e.target.closest(".ngv-role-radio");
        if (lbl) lbl.classList.toggle("is-selected", Boolean(e.target.checked));
      }
    });
    $("#member-360-dialog")?.addEventListener("click", (e) => {
      const deptChip = e.target.closest("[data-ngv-dept-chip]");
      if (deptChip) {
        const val = deptChip.getAttribute("data-ngv-dept-chip") || "";
        const inp = $("#m360-ngv-dept");
        const list = (inp?.value || "")
          .split(/[,;]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        const idx = list.findIndex((x) => x.toLowerCase() === val.toLowerCase());
        if (idx >= 0) list.splice(idx, 1);
        else list.push(val);
        if (inp) inp.value = list.join(", ");
        const activeSet = new Set(list.map((x) => x.toLowerCase()));
        $$("[data-ngv-dept-chip]", $("#member-360-dialog")).forEach((c) => {
          const label = c.getAttribute("data-ngv-dept-chip") || "";
          const on = activeSet.has(label.toLowerCase());
          c.classList.toggle("is-selected", on);
          c.textContent = `${on ? "✓ " : ""}${label}`;
        });
        return;
      }
      const roleChip = e.target.closest("[data-ngv-role-chip]");
      if (roleChip) {
        const val = roleChip.getAttribute("data-ngv-role-chip") || "";
        const inp = $("#m360-role-title");
        const list = (inp?.value || "")
          .split(/[,·;]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        const idx = list.findIndex((x) => x.toLowerCase() === val.toLowerCase());
        if (idx >= 0) list.splice(idx, 1);
        else list.push(val);
        if (inp) inp.value = list.join(" · ");
        const activeSet = new Set(list.map((x) => x.toLowerCase()));
        $$("[data-ngv-role-chip]", $("#member-360-dialog")).forEach((c) => {
          const label = c.getAttribute("data-ngv-role-chip") || "";
          const on = activeSet.has(label.toLowerCase());
          c.classList.toggle("is-selected", on);
          c.textContent = `${on ? "✓ " : ""}${label}`;
        });
        return;
      }
      const prevBtn = e.target.closest("#btn-m360-preview-email");
      if (prevBtn) {
        const box = $("#m360-email-preview-box");
        const m = state.m360.data?.member;
        if (!box || !m) return;
        if (!box.hidden) {
          box.hidden = true;
          prevBtn.textContent = "Xem trước mẫu thư sẽ gửi";
          return;
        }
        const depts = ($("#m360-ngv-dept")?.value || "")
          .split(/[,;]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        const roleTxt = ($("#m360-role-title")?.value || "").trim();
        const mgrLabels = $$('input[name="managerRoles"]:checked', $("#member-360-dialog"))
          .map((cb) => cb.closest("label")?.querySelector("strong")?.childNodes?.[0]?.textContent?.trim() || cb.value)
          .filter(Boolean);
        const mediaOn = Boolean($("#m360-media-portal")?.checked);
        const viewAllOn = Boolean($("#m360-view-all-media")?.checked);
        const banPills = (depts.length ? depts : ["Đội ngũ Người Giúp Việc"])
          .map((b) => `<span class="mbr-pill mbr-pill--ngv">★ ${esc(b)}</span>`)
          .join(" ");
        const perks = [
          `<strong>Không gian NGV cá nhân tại holarise.org/admin/</strong> — lời chào, Ban đóng góp, sự kiện &amp; đầu việc sắp tới`,
          ...(mgrLabels.length ? [`<strong>Quyền điều hành chuyên môn:</strong> ${esc(mgrLabels.join(" · "))}`] : []),
          ...(mediaOn ? [`<strong>Cổng Kho Tư Liệu /media/</strong> — tải ảnh/video vào hàng chờ duyệt`] : []),
          ...(viewAllOn ? [`<strong>Xem toàn bộ Album nội bộ</strong>`] : []),
        ];
        box.innerHTML = `
          <div class="ngv-ep-head">
            <img src="/assets/images/favicon-96.png?v=79a4756fc8" width="28" height="28" alt="HolaRise">
            <div>
              <div class="ngv-ep-kicker">HOLARISE · CỘNG ĐỒNG THANH NIÊN HOÀ LẠC</div>
              <div class="ngv-ep-sub">Tiêu đề: [HolaRise] Trao Thẻ Người Giúp Việc (NGV) · ${esc((depts.length ? depts : ["NGV"]).join(" · "))}</div>
            </div>
          </div>
          <div class="ngv-ep-body">
            <h4>Chào ${esc(m.name)}, cảm ơn bạn đã cùng HolaRise giữ nhịp</h4>
            <p><strong>${esc(state.user?.name || "Ban Điều Hành HolaRise")}</strong> vừa chính thức trao Thẻ Người Giúp Việc (NGV) cho tài khoản của bạn.</p>
            <div class="ngv-ep-card">
              <div class="ngv-ep-card-kicker">THẺ NGƯỜI GIÚP VIỆC · ${esc(m.memberCode)}</div>
              <div class="ngv-ep-card-name">${esc(m.name)}</div>
              ${roleTxt ? `<div class="ngv-ep-card-role">${esc(roleTxt)}</div>` : ""}
              <div class="ngv-ep-card-pills">${banPills}</div>
            </div>
            <ul class="ngv-ep-list">${perks.map((p) => `<li>✓ ${p}</li>`).join("")}</ul>
            <div class="ngv-ep-cta">Vào Không gian NGV trên /admin/ →</div>
            <p class="ngv-ep-note">Đăng nhập bằng đúng email <strong>${esc(m.email)}</strong> qua Google (Chrome/Safari) hoặc Email/SĐT + Mật khẩu trong Zalo.</p>
          </div>
        `;
        box.hidden = false;
        prevBtn.textContent = "Ẩn xem trước thư";
      }
    });
    $("#btn-refresh-feedbacks")?.addEventListener("click", () => loadAdminFeedbacks({ silent: true }));
    $("#btn-new-reflection")?.addEventListener("click", () => openReflectionDialog(null));
    $("#btn-new-member")?.addEventListener("click", () => openMemberDialog(null));

    $$("[data-ref-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.refStatus = btn.getAttribute("data-ref-status") || "";
        $$("[data-ref-status]").forEach((b) => b.classList.toggle("is-active", b === btn));
        loadAdminReflections();
      });
    });

    // Community: Event Feedbacks filters
    $$("[data-fb-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.fbFilter.status = btn.getAttribute("data-fb-status") || "";
        $$("[data-fb-status]").forEach((b) => b.classList.toggle("is-active", b === btn));
        loadAdminFeedbacks();
      });
    });
    $("#fb-source-filter")?.addEventListener("change", (e) => {
      state.fbFilter.sourceKind = e.target.value || "";
      loadAdminFeedbacks();
    });
    $("#fb-event-filter")?.addEventListener("change", (e) => {
      state.fbFilter.eventId = e.target.value || "";
      loadAdminFeedbacks();
    });
    $("#fb-cat-filter")?.addEventListener("change", (e) => {
      state.fbFilter.category = e.target.value || "";
      loadAdminFeedbacks();
    });

    // Member 360 & Event Command Center sub-tabs & dynamic forms
    $$("[data-m360-tab]").forEach((btn) => {
      btn.addEventListener("click", () => setM360Tab(btn.getAttribute("data-m360-tab")));
    });
    $$("[data-evcmd-tab]").forEach((btn) => {
      btn.addEventListener("click", () => setEvCmdTab(btn.getAttribute("data-evcmd-tab")));
    });

    document.addEventListener("input", (e) => {
      if (e.target && e.target.id === "evcmd-attendee-search") {
        state.evCmd.search = e.target.value || "";
        const cursor = e.target.selectionStart ?? state.evCmd.search.length;
        renderEventCommandContent();
        const nextInput = $("#evcmd-attendee-search");
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange?.(cursor, cursor);
        }
      }
    });

    document.addEventListener("submit", async (e) => {
      const form = e.target;
      if (!form) return;

      const quickRoleCode = form.getAttribute?.("data-evcmd-quick-assign");
      if (quickRoleCode && state.evCmd.eventId) {
        e.preventDefault();
        const tpl = (state.evCmd.crewData?.templates || []).find((t) => t.code === quickRoleCode);
        const callEl = form.querySelector(".crew-qa-call");
        const btn = form.querySelector('button[type="submit"]');
        const pickedVals = $$('input[name="pick"]:checked', form).map((cb) => cb.value);
        const leadSet = new Set($$('input[name="lead"]:checked', form).map((cb) => cb.value));
        // Auto-include anyone checked as Lead even if admin forgot to tick their main box
        leadSet.forEach((v) => {
          if (!pickedVals.includes(v)) pickedVals.push(v);
        });
        if (!tpl || pickedVals.length === 0) {
          toast("Hãy đánh dấu ít nhất 1 CTV hoặc Thành viên để gán vào ban này.", "error");
          return;
        }
        const assignees = pickedVals.map((val) => {
          const [type, id] = val.split(":");
          return { type: type || "member", id: id || "", isLead: leadSet.has(val) };
        });
        if (btn) btn.disabled = true;
        try {
          await api(`/api/admin/events/${encodeURIComponent(state.evCmd.eventId)}/crew`, {
            method: "POST",
            body: {
              action: "assign",
              assignees,
              roleTemplate: tpl.code,
              roleTitle: tpl.title,
              callTime: (callEl?.value || tpl.callTime || "").trim(),
              endTime: tpl.endTime || "",
              checklist: tpl.checklist || [],
              canCheckin: Boolean(tpl.canCheckin),
              canCompanion: Boolean(tpl.canCompanion),
              canOverview: Boolean(tpl.canOverview),
              canMedia: Boolean(tpl.canMedia),
            },
          });
          toast(`Đã phân ${assignees.length} người vào "${tpl.title}"!`, "success");
          await openEventCommand(state.evCmd.eventId, "crew", { silent: true, scope: "crew" });
        } catch (err) {
          toast(formatApiError(err), "error");
        } finally {
          if (btn) btn.disabled = false;
        }
        return;
      }

      if (!form.id) return;

      if (form.id === "m360-assign-form") {
        e.preventDefault();
        const eventId = $("#m360-assign-event")?.value || "";
        const status = $("#m360-assign-status")?.value || "attended";
        if (!eventId) {
          toast("Vui lòng chọn sự kiện cần gán.", "error");
          return;
        }
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          await api(`/api/admin/members/${encodeURIComponent(state.m360.memberId)}/actions`, {
            method: "POST",
            body: { action: "assign_event", eventId, status },
          });
          toast("Đã gán thành viên vào sự kiện!", "success");
          await openMember360(state.m360.memberId, "journey", { silent: true });
          if (state.activeTab === "members") loadAdminMembers({ silent: true });
        } catch (err) {
          toast(formatApiError(err), "error");
        } finally {
          if (btn) btn.disabled = false;
        }
        return;
      }

      if (form.id === "m360-ngv-form") {
        e.preventDefault();
        const btn = form.querySelector('button[type="submit"]');
        const isNgv = Boolean($("#m360-is-ngv")?.checked);
        const ngvDepartment = ($("#m360-ngv-dept")?.value || "").trim();
        const roleTitle = ($("#m360-role-title")?.value || "").trim();
        const isPublicTeam = Boolean($("#m360-public-team")?.checked);
        const canViewAllMedia = Boolean($("#m360-view-all-media")?.checked);
        const canAccessMediaPortal = Boolean($("#m360-media-portal")?.checked);
        const sendEmail = Boolean($("#m360-send-email")?.checked);
        const albumIds = $$('input[name="albumIds"]:checked', form).map((cb) => cb.value);
        const mgrCheckboxes = $$('input[name="managerRoles"]', form);
        const payload = {
          action: "set_ngv_access",
          isNgv,
          ngvDepartment,
          roleTitle,
          isPublicTeam,
          canViewAllMedia,
          canAccessMediaPortal,
          albumIds,
          sendEmail,
        };
        if (mgrCheckboxes.length > 0) {
          payload.managerRoles = mgrCheckboxes.filter((cb) => cb.checked).map((cb) => cb.value);
        }
        if (btn) {
          btn.disabled = true;
          btn.textContent = "Đang áp dụng...";
        }
        try {
          const res = await api(`/api/admin/members/${encodeURIComponent(state.m360.memberId)}/actions`, {
            method: "POST",
            body: payload,
          });
          toast(res.message || "Đã cập nhật Thẻ NGV và phân quyền!", "success");
          await openMember360(state.m360.memberId, "ngv", { silent: true });
          if (state.activeTab === "members") loadAdminMembers({ silent: true });
        } catch (err) {
          toast(formatApiError(err), "error");
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.textContent = "Lưu & Áp dụng phân quyền";
          }
        }
        return;
      }

      if (form.id === "evcmd-qr-form") {
        e.preventDefault();
        const inputEl = $("#evcmd-qr-input");
        const statusEl = $("#evcmd-qr-status");
        const rawCode = (inputEl?.value || "").trim();
        if (!rawCode || !state.evCmd.eventId) return;
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          const res = await api("/api/member/checkin", {
            method: "POST",
            body: { eventId: state.evCmd.eventId, qrCode: rawCode, allowWalkIn: true },
          });
          if (inputEl) inputEl.value = "";
          toast(
            `✓ Đã check-in ${res.fullName || res.memberCode}${res.isFirstTime ? " (Lần đầu tham dự!)" : ""}`,
            "success"
          );
          await openEventCommand(state.evCmd.eventId, "attendees", { silent: true, scope: "command" });
          $("#evcmd-qr-input")?.focus();
        } catch (err) {
          if (statusEl) {
            statusEl.hidden = false;
            statusEl.textContent = formatApiError(err);
          }
          toast(formatApiError(err), "error");
        } finally {
          if (btn) btn.disabled = false;
        }
        return;
      }

      if (form.id === "evcmd-brief-form") {
        e.preventDefault();
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          await api(`/api/admin/events/${encodeURIComponent(state.evCmd.eventId)}/crew`, {
            method: "POST",
            body: {
              action: "save_brief",
              programOutline: ($("#evcmd-brief-outline")?.value || "").trim(),
              speakerNotes: ($("#evcmd-brief-speaker")?.value || "").trim(),
              meetingPoint: ($("#evcmd-brief-meeting")?.value || "").trim(),
            },
          });
          toast("Đã lưu Kịch bản & Nội dung buổi gặp cho MC và toàn đội!", "success");
          await openEventCommand(state.evCmd.eventId, "crew", { silent: true, scope: "crew" });
        } catch (err) {
          toast(formatApiError(err), "error");
        } finally {
          if (btn) btn.disabled = false;
        }
        return;
      }

      if (form.id === "evcmd-quick-member-form") {
        e.preventDefault();
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          const res = await api(`/api/admin/events/${encodeURIComponent(state.evCmd.eventId)}/crew`, {
            method: "POST",
            body: {
              action: "quick_create_member",
              name: ($("#evcmd-qm-name")?.value || "").trim(),
              phone: ($("#evcmd-qm-phone")?.value || "").trim(),
              organization: ($("#evcmd-qm-org")?.value || "").trim(),
            },
          });
          state.evCmd.quickMember = res.existing
            ? null
            : {
                name: res.member?.name,
                memberCode: res.member?.memberCode,
                loginIdentifier: res.loginIdentifier,
                tempPassword: res.tempPassword,
              };
          toast(res.message || `Đã tạo tài khoản CTV ${res.member?.name}!`, "success");
          await openEventCommand(state.evCmd.eventId, "crew", { silent: true, scope: "crew" });
          const sel = $("#evcmd-crew-assignee");
          if (sel && res.member?.id) sel.value = `member:${res.member.id}`;
        } catch (err) {
          toast(formatApiError(err), "error");
        } finally {
          if (btn) btn.disabled = false;
        }
        return;
      }

      if (form.id === "evcmd-crew-form") {
        e.preventDefault();
        const btn = form.querySelector('button[type="submit"]');
        const crewId = ($("#evcmd-crew-id")?.value || "").trim();
        const rawAssignee = $("#evcmd-crew-assignee")?.value || "";
        const [assigneeType, assigneeId] = rawAssignee.split(":");
        const payload = {
          crewId,
          roleTemplate: $("#evcmd-crew-tpl")?.value || "custom",
          roleTitle: ($("#evcmd-crew-title")?.value || "").trim(),
          callTime: ($("#evcmd-crew-call")?.value || "").trim(),
          endTime: ($("#evcmd-crew-end")?.value || "").trim(),
          note: ($("#evcmd-crew-note")?.value || "").trim(),
          checklistText: ($("#evcmd-crew-checklist")?.value || "").trim(),
          canCheckin: Boolean($("#evcmd-crew-checkin")?.checked),
          canCompanion: Boolean($("#evcmd-crew-companion")?.checked),
          canOverview: Boolean($("#evcmd-crew-overview")?.checked),
          canMedia: Boolean($("#evcmd-crew-media")?.checked),
        };
        if (btn) btn.disabled = true;
        try {
          if (crewId) {
            await api(`/api/admin/events/${encodeURIComponent(state.evCmd.eventId)}/crew`, {
              method: "PATCH",
              body: payload,
            });
            toast("Đã cập nhật phân vai CTV!", "success");
          } else {
            await api(`/api/admin/events/${encodeURIComponent(state.evCmd.eventId)}/crew`, {
              method: "POST",
              body: {
                action: "assign",
                assigneeType: assigneeType || "member",
                assigneeId: assigneeId || "",
                ...payload,
              },
            });
            toast("Đã phân vai CTV & tự động mở đúng quyền!", "success");
          }
          state.evCmd.editingCrewId = "";
          await openEventCommand(state.evCmd.eventId, "crew", { silent: true, scope: "crew" });
        } catch (err) {
          toast(formatApiError(err), "error");
        } finally {
          if (btn) btn.disabled = false;
        }
        return;
      }

      if (form.id === "evcmd-add-attendee-form") {
        e.preventDefault();
        const btn = form.querySelector('button[type="submit"]');
        const payload = {
          action: "add_attendee",
          memberId: $("#evcmd-add-member")?.value || "",
          fullName: ($("#evcmd-add-name")?.value || "").trim(),
          phone: ($("#evcmd-add-phone")?.value || "").trim(),
          organization: ($("#evcmd-add-org")?.value || "").trim(),
          status: $("#evcmd-add-status")?.value || "attended",
        };
        if (btn) btn.disabled = true;
        try {
          await api(`/api/admin/events/${encodeURIComponent(state.evCmd.eventId)}/command`, {
            method: "POST",
            body: payload,
          });
          toast("Đã thêm người tham dự vào sự kiện!", "success");
          await openEventCommand(state.evCmd.eventId, "attendees", { silent: true, scope: "command" });
          if (state.activeTab === "events") loadEvents({ silent: true });
        } catch (err) {
          toast(formatApiError(err), "error");
        } finally {
          if (btn) btn.disabled = false;
        }
        return;
      }

      if (form.id === "evcmd-lifecycle-form") {
        e.preventDefault();
        const btn = form.querySelector('button[type="submit"]');
        const audioMode = $("#evcmd-reel-audio-mode")?.value || "";
        const customUrl = ($("#evcmd-reel-audio-url")?.value || "").trim();
        const reelAudioUrl = audioMode === "custom" ? customUrl : audioMode;
        const reelAudioTitle = ($("#evcmd-reel-audio-title")?.value || "").trim();
        if (audioMode === "custom" && !customUrl) {
          toast("Vui lòng tải tệp nhạc lên hoặc dán đường dẫn nhạc hợp lệ.", "error");
          $("#evcmd-reel-audio-url")?.focus();
          return;
        }
        if (btn) {
          btn.disabled = true;
          btn.textContent = "Đang lưu...";
        }
        try {
          await api(`/api/admin/events/${encodeURIComponent(state.evCmd.eventId)}/command`, {
            method: "PATCH",
            body: {
              stageOverride: $("#evcmd-stage-override")?.value || "auto",
              rsvpClosed: Boolean($("#evcmd-availability").value),
              closureReason: $("#evcmd-availability").value === "closed" ? "" : $("#evcmd-availability").value,
              status: $("#evcmd-status")?.value || "published",
              seatCapacity: Number($("#evcmd-seat-cap")?.value || 0),
              externalBooked: Number($("#evcmd-ext-booked")?.value || 0),
              showSeatBar: Boolean($("#evcmd-show-seat-bar")?.checked),
              reelAudioUrl,
              reelAudioTitle,
            },
          });
          toast("Đã cập nhật vòng đời, nhạc nền & cấu hình sự kiện!", "success");
          await openEventCommand(state.evCmd.eventId, "lifecycle", { silent: true, scope: "command" });
          if (state.activeTab === "events") loadEvents({ silent: true });
          else if (state.activeTab === "overview") loadOverview({ silent: true });
        } catch (err) {
          toast(formatApiError(err), "error");
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.textContent = "Lưu cấu hình điều hành";
          }
        }
        return;
      }

      if (form.id === "evcmd-album-form") {
        e.preventDefault();
        const btn = form.querySelector('button[type="submit"]');
        const albumId = $("#evcmd-album-id")?.value || "";
        if (!albumId) return;
        if (btn) btn.disabled = true;
        try {
          await api(`/api/admin/events/${encodeURIComponent(state.evCmd.eventId)}/command`, {
            method: "PATCH",
            body: {
              albumId,
              albumVisibility: $("#evcmd-album-vis")?.value || "public",
              albumStatus: $("#evcmd-album-status")?.value || "published",
            },
          });
          toast("Đã lưu quyền xem & trạng thái Album!", "success");
          await openEventCommand(state.evCmd.eventId, "media", { silent: true, scope: "command" });
        } catch (err) {
          toast(formatApiError(err), "error");
        } finally {
          if (btn) btn.disabled = false;
        }
        return;
      }

      if (form.id === "evcmd-grant-member-form") {
        e.preventDefault();
        const memberId = $("#evcmd-grant-member-select")?.value || "";
        const albumId = state.evCmd.data?.album?.id || "";
        if (!memberId || !albumId) {
          toast("Vui lòng chọn thành viên cần cấp quyền.", "error");
          return;
        }
        try {
          await api(`/api/admin/events/${encodeURIComponent(state.evCmd.eventId)}/command`, {
            method: "POST",
            body: { action: "grant_album_member", albumId, memberId },
          });
          toast("Đã cấp quyền xem Album cho thành viên!", "success");
          await openEventCommand(state.evCmd.eventId, "media", { silent: true, scope: "command" });
        } catch (err) {
          toast(formatApiError(err), "error");
        }
      }
    });

    $("#member-search-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      state.memberSearch = ($("#member-search-input")?.value || "").trim();
      loadAdminMembers();
    });

    $("#member-editor-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = e.currentTarget.querySelector('button[type="submit"]');
      const alertEl = $("#member-editor-alert");
      showAlert(alertEl, "");
      const id = ($("#mem-id").value || "").trim();
      const payload = {
        name: $("#mem-name").value.trim(),
        roleTitle: $("#mem-role-title").value.trim(),
        phone: $("#mem-phone").value.trim(),
        email: $("#mem-email").value.trim(),
        organization: $("#mem-org").value.trim(),
        pillarChoice: $("#mem-pillar").value,
        bio: $("#mem-bio").value.trim(),
        notes: $("#mem-notes").value.trim(),
        avatarUrl: $("#mem-avatar").value.trim(),
        isPublicTeam: $("#mem-public-team").checked,
      };
      btn.disabled = true;
      btn.textContent = "Đang lưu...";
      try {
        if (id) {
          await api(`/api/admin/members/${encodeURIComponent(id)}`, { method: "PATCH", body: payload });
          toast("Đã cập nhật hồ sơ thành viên!", "success");
        } else {
          await api("/api/admin/members", { method: "POST", body: payload });
          toast("Đã thêm thành viên mới!", "success");
        }
        $("#member-dialog").close();
        if (state.activeTab === "members") loadAdminMembers({ silent: true });
      } catch (err) {
        showAlert(alertEl, formatApiError(err));
      } finally {
        btn.disabled = false;
        btn.textContent = "Lưu thành viên";
      }
    });

    $("#reflection-editor-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = e.currentTarget.querySelector('button[type="submit"]');
      const alertEl = $("#reflection-editor-alert");
      showAlert(alertEl, "");
      const id = ($("#ref-id").value || "").trim();
      const kind = $("#ref-kind").value || "community";

      const payload =
        kind === "member"
          ? {
              status: $("#ref-status").value,
              adminNote: $("#ref-admin-note").value.trim(),
            }
          : {
              authorName: $("#ref-author").value.trim(),
              participantRole: $("#ref-role").value.trim(),
              authorOrg: $("#ref-org").value.trim(),
              activitySlug: $("#ref-slug").value.trim(),
              pullQuote: $("#ref-quote").value.trim(),
              content: $("#ref-content").value.trim(),
              photoUrl: $("#ref-photo").value.trim(),
              status: $("#ref-status").value,
              isFeaturedHome: $("#ref-featured").checked,
            };

      btn.disabled = true;
      btn.textContent = "Đang lưu...";
      try {
        if (id) {
          await api(`/api/admin/reflections/${encodeURIComponent(id)}`, { method: "PATCH", body: payload });
          toast("Đã cập nhật cảm nhận!", "success");
        } else {
          await api("/api/admin/reflections", { method: "POST", body: payload });
          toast("Đã lưu cảm nhận mới!", "success");
        }
        $("#reflection-dialog").close();
        loadAdminReflections({ silent: true });
      } catch (err) {
        showAlert(alertEl, formatApiError(err));
      } finally {
        btn.disabled = false;
        btn.textContent = "Lưu cảm nhận";
      }
    });

    // Settings: Visuals upload, reset & save
    document.addEventListener("change", async (e) => {
      const input = e.target.closest("input[data-visual-upload]");
      if (!input) return;
      const slot = input.getAttribute("data-visual-upload");
      const file = input.files && input.files[0];
      if (!file) return;
      const metaEl = document.getElementById(`vis-meta-${slot}`);
      const urlEl = document.getElementById(`vis-url-${slot}`);
      const prevEl = document.getElementById(`vis-prev-${slot}`);
      if (urlEl?.id) rawUploadFiles.set(urlEl.id, file);
      if (metaEl) metaEl.textContent = "Đang tải lên (nét 2K)...";
      input.disabled = true;
      try {
        const up = await uploadImageAsset({ file, category: "giao-dien" });
        if (urlEl) urlEl.value = up.url;
        if (prevEl) prevEl.src = up.url;
        const resetBtn = document.querySelector(`button[data-visual-reset="${slot}"]`);
        if (resetBtn) resetBtn.hidden = false;
        if (metaEl) {
          metaEl.textContent = `Đã tải lên (${formatKb(up.size)}). Bấm Lưu để áp dụng.`;
        }
        toast("Đã tải ảnh lên sắc nét.", "success");
      } catch (err) {
        if (metaEl) metaEl.textContent = `Lỗi: ${err.message}`;
        toast(err.message, "error");
      } finally {
        input.disabled = false;
        input.value = "";
      }
    });

    // Event Command Center: Per-event custom soundtrack mode, file upload & live preview
    document.addEventListener("change", async (e) => {
      const modeSelect = e.target.closest("#evcmd-reel-audio-mode");
      if (modeSelect) {
        const customWrap = $("#evcmd-reel-custom-wrap");
        const isCustom = modeSelect.value === "custom";
        if (customWrap) customWrap.style.display = isCustom ? "" : "none";
        if (!isCustom) {
          const prev = $("#evcmd-reel-audio-preview");
          if (prev && typeof prev.pause === "function") prev.pause();
        }
        return;
      }

      const audioFileInput = e.target.closest("#evcmd-reel-audio-file");
      if (!audioFileInput) return;
      const file = audioFileInput.files && audioFileInput.files[0];
      if (!file) return;
      const statusEl = $("#evcmd-reel-audio-status");
      const urlInput = $("#evcmd-reel-audio-url");
      const titleInput = $("#evcmd-reel-audio-title");
      const playerWrap = $("#evcmd-reel-audio-player-wrap");
      const previewEl = $("#evcmd-reel-audio-preview");

      if (statusEl) statusEl.textContent = "Đang tải tệp nhạc lên máy chủ...";
      audioFileInput.disabled = true;
      try {
        const form = new FormData();
        form.append("category", "su-kien");
        const evTitle = String(state.evCmd.data?.event?.title || "").trim();
        if (evTitle) form.append("subfolder", evTitle.slice(0, 100));
        form.append("file", file, file.name || "soundtrack.mp3");
        const up = await api("/api/admin/media", { method: "POST", body: form });
        if (urlInput) urlInput.value = up.url || "";
        if (titleInput && !titleInput.value.trim() && file.name) {
          titleInput.value = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 120);
        }
        if (previewEl && up.url) {
          previewEl.src = up.url;
          if (playerWrap) playerWrap.style.display = "";
        }
        if (statusEl) {
          statusEl.textContent = `Đã tải lên thành công (${formatKb(up.size)}). Bấm “Lưu cấu hình điều hành” để áp dụng.`;
        }
        toast("Đã tải tệp nhạc lên — bấm Lưu để gắn vào sự kiện!", "success");
      } catch (err) {
        if (statusEl) statusEl.textContent = `Lỗi tải nhạc: ${err.message}`;
        toast(formatApiError(err), "error");
      } finally {
        audioFileInput.disabled = false;
        audioFileInput.value = "";
      }
    });

    document.addEventListener("input", (e) => {
      const urlInput = e.target.closest("#evcmd-reel-audio-url");
      if (!urlInput) return;
      const val = urlInput.value.trim();
      const playerWrap = $("#evcmd-reel-audio-player-wrap");
      const previewEl = $("#evcmd-reel-audio-preview");
      const ok = val.startsWith("/") || val.startsWith("https://");
      if (previewEl) {
        if (ok) {
          previewEl.src = val;
        } else {
          previewEl.pause();
          previewEl.removeAttribute("src");
        }
      }
      if (playerWrap) playerWrap.style.display = ok ? "" : "none";
    });

    $("#event-command-dialog")?.addEventListener("close", () => {
      const prev = $("#evcmd-reel-audio-preview");
      if (prev && typeof prev.pause === "function") prev.pause();
    });

    // Event Edit Modal (#event-dialog): Per-event music mode, file upload & live preview
    $("#ev-reel-audio-mode")?.addEventListener("change", (e) => {
      const isCustom = e.currentTarget.value === "custom";
      const wrap = $("#ev-reel-custom-wrap");
      if (wrap) wrap.hidden = !isCustom;
      if (!isCustom) {
        const prev = $("#ev-reel-audio-preview");
        if (prev && typeof prev.pause === "function") prev.pause();
      }
    });

    $("#ev-reel-audio-url")?.addEventListener("input", (e) => {
      const val = e.currentTarget.value.trim();
      const wrap = $("#ev-reel-audio-player-wrap");
      const prev = $("#ev-reel-audio-preview");
      const ok = val.startsWith("/") || val.startsWith("https://");
      if (prev) {
        if (ok) prev.src = val;
        else {
          prev.pause();
          prev.removeAttribute("src");
        }
      }
      if (wrap) wrap.hidden = !ok;
    });

    $("#ev-reel-audio-file")?.addEventListener("change", async (e) => {
      const input = e.currentTarget;
      const file = input.files && input.files[0];
      if (!file) return;
      const statusEl = $("#ev-reel-audio-status");
      const urlEl = $("#ev-reel-audio-url");
      const titleEl = $("#ev-reel-audio-title");
      const wrap = $("#ev-reel-audio-player-wrap");
      const prev = $("#ev-reel-audio-preview");
      if (statusEl) statusEl.textContent = "Đang tải tệp nhạc lên máy chủ...";
      input.disabled = true;
      try {
        const form = new FormData();
        form.append("category", "su-kien");
        const evTitle = ($("#ev-title")?.value || "").trim();
        if (evTitle) form.append("subfolder", evTitle.slice(0, 100));
        form.append("file", file, file.name || "soundtrack.mp3");
        const up = await api("/api/admin/media", { method: "POST", body: form });
        if (urlEl) urlEl.value = up.url || "";
        if (titleEl && !titleEl.value.trim() && file.name) {
          titleEl.value = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 120);
        }
        if (prev && up.url) {
          prev.src = up.url;
          if (wrap) wrap.hidden = false;
        }
        if (statusEl) statusEl.textContent = `Đã tải nhạc lên thành công (${formatKb(up.size)}). Bấm Lưu để áp dụng.`;
        toast("Đã tải tệp nhạc lên — bấm Lưu để gắn vào sự kiện!", "success");
      } catch (err) {
        if (statusEl) statusEl.textContent = `Lỗi tải nhạc: ${err.message}`;
        toast(formatApiError(err), "error");
      } finally {
        input.disabled = false;
        input.value = "";
      }
    });

    $("#event-dialog")?.addEventListener("close", () => {
      const prev = $("#ev-reel-audio-preview");
      if (prev && typeof prev.pause === "function") prev.pause();
    });

    $("#visuals-editor-grid")?.addEventListener("input", (e) => {
      const card = e.target.closest("[data-visual-slot]");
      if (!card) return;
      if (e.target.matches("[data-axis]")) e.target.closest("[data-frame]").dataset.adjusted = "";
      if (!e.target.matches("[data-frame-device], [data-visual-upload]")) {
        card.querySelector("[data-visual-reset]").hidden = false;
        showAlert($("#visuals-alert"), "");
      }
      previewFrame(card);
    });

    $("#visuals-editor-grid")?.addEventListener("click", (e) => {
      const resetBtn = e.target.closest("button[data-visual-reset]");
      if (!resetBtn) return;
      const slotKey = resetBtn.getAttribute("data-visual-reset");
      const slot = VISUAL_SLOTS.find((s) => s.key === slotKey);
      if (!slot) return;
      const urlEl = document.getElementById(`vis-url-${slotKey}`);
      const prevEl = document.getElementById(`vis-prev-${slotKey}`);
      const metaEl = document.getElementById(`vis-meta-${slotKey}`);
      if (urlEl) urlEl.value = "";
      const card = resetBtn.closest("article");
      for (const range of card.querySelectorAll("[data-axis]")) range.value = range.dataset.default;
      for (const frame of card.querySelectorAll("[data-frame]")) delete frame.dataset.adjusted;
      for (const alt of card.querySelectorAll('[id^="vis-alt-"]')) alt.value = "";
      previewFrame(card);
      if (prevEl) prevEl.src = sharedPhoto(slot)?.url || slot.fallback;
      if (metaEl) metaEl.textContent = "Đã khôi phục ảnh mặc định. Bấm lưu để áp dụng.";
      showAlert($("#visuals-alert"), "");
      resetBtn.hidden = true;
    });

    $("#visuals-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("#btn-save-visuals");
      const alertEl = $("#visuals-alert");
      showAlert(alertEl, "");
      if (document.querySelector("[data-visual-upload]:disabled")) {
        showAlert(alertEl, "Bạn chờ ảnh tải lên xong rồi lưu nhé.");
        return;
      }
      const payload = window.riseVisualSlots ? { rise: { ...state.visuals.rise }, revision: state.visualRevision } : { pillars: {} };
      VISUAL_SLOTS.forEach((slot) => {
        const card = document.querySelector(`[data-visual-slot="${slot.key}"]`);
        if (!card) return;
        const rawUrl = document.getElementById(`vis-url-${slot.key}`).value.trim();
        const url = rawUrl || slot.fallback;
        const previous = getVisualSlotData(state.visuals, slot.key);
        const currentAlt = (document.getElementById(`vis-alt-${slot.key}`)?.value || "").trim();
        const currentAltEn = (document.getElementById(`vis-alt-en-${slot.key}`)?.value || "").trim();
        const alt = url !== (previous.url || slot.fallback) && currentAlt === previous.alt ? "" : currentAlt;
        const altEn = url !== (previous.url || slot.fallback) && currentAltEn === previous.altEn ? "" : currentAltEn;
        if (slot.group) {
          const photo = { url: rawUrl, alt, altEn };
          for (const input of card.querySelectorAll("[data-adjusted] input")) photo[input.dataset.axis] = Number(input.value);
          payload.rise[slot.key] = photo;
          return;
        }
        const isReal = Boolean(document.getElementById(`vis-real-${slot.key}`)?.checked);
        if (slot.key === "hero" || slot.key === "about") {
          payload[`${slot.key}Image`] = url;
          payload[`${slot.key}ImageAlt`] = alt;
          payload[`${slot.key}ImageAltEn`] = altEn;
          payload[`${slot.key}IsIllustration`] = !isReal;
        } else {
          payload.pillars[slot.key] = { image: url, imageAlt: alt, imageAltEn: altEn, isIllustration: !isReal };
        }
      });
      btn.disabled = true;
      btn.textContent = "Đang lưu...";
      try {
        const res = await api("/api/admin/visuals", { method: "PUT", body: payload });
        state.visuals = res.visuals || {};
        state.visualRevision = res.revision;
        renderVisualsEditor();
        showAlert(alertEl, "Đã lưu ảnh. Trang công khai có thể mất khoảng một phút để cập nhật.", true);
      } catch (err) {
        showAlert(alertEl, formatApiError(err));
      } finally {
        btn.disabled = false;
        btn.textContent = "Lưu hình ảnh giao diện";
      }
    });

    // Settings: Partners
    $("#btn-new-partner")?.addEventListener("click", () => openPartnerDialog(null));
    $("#partner-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = e.currentTarget.querySelector('button[type="submit"]');
      const alertEl = $("#partner-alert");
      showAlert(alertEl, "");
      const id = $("#pn-id").value.trim();
      const item = {
        id: id || undefined,
        name: $("#pn-name").value.trim(),
        role: $("#pn-role").value,
        websiteUrl: $("#pn-website").value.trim(),
        logoUrl: $("#pn-logo").value.trim(),
        isActive: $("#pn-active").checked,
      };
      const next = id
        ? state.partners.map((p) => (p.id === id ? { ...p, ...item } : p))
        : [...state.partners, item];
      btn.disabled = true;
      btn.textContent = "Đang lưu...";
      try {
        await savePartnersList(next, id ? "Đã cập nhật đối tác!" : "Đã thêm đối tác đồng hành!");
        $("#partner-dialog").close();
      } catch (err) {
        showAlert(alertEl, formatApiError(err));
      } finally {
        btn.disabled = false;
        btn.textContent = "Lưu đối tác";
      }
    });

    // Settings: AI API Keys & Defaults
    $("#ai-key-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = e.currentTarget.querySelector('button[type="submit"]');
      const alertEl = $("#ai-key-alert");
      showAlert(alertEl, "");
      btn.disabled = true;
      btn.textContent = "Đang lưu...";
      try {
        const res = await api("/api/admin/ai-config", {
          method: "POST",
          body: {
            action: "add_key",
            label: $("#ai-key-label")?.value.trim() || "",
            apiKeys: $("#ai-key-input")?.value.trim() || "",
          },
        });
        if ($("#ai-key-label")) $("#ai-key-label").value = "";
        if ($("#ai-key-input")) $("#ai-key-input").value = "";
        showAlert(alertEl, `Đã thêm ${res.added || 0} khóa API (tổng cộng ${res.keyCount || 0} khóa đang hoạt động).`, true);
        loadSettings();
      } catch (err) {
        showAlert(alertEl, formatApiError(err));
      } finally {
        btn.disabled = false;
        btn.textContent = "+ Thêm API Key";
      }
    });

    $("#ai-api-slots-list")?.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-remove-ai-key]");
      if (!btn) return;
      const keyId = btn.getAttribute("data-remove-ai-key");
      const alertEl = $("#ai-key-alert");
      btn.disabled = true;
      btn.textContent = "Đang xóa...";
      try {
        await api("/api/admin/ai-config", {
          method: "POST",
          body: { action: "remove_key", keyId },
        });
        showAlert(alertEl, "Đã xóa khóa API khỏi Admin.", true);
        loadSettings();
      } catch (err) {
        showAlert(alertEl, formatApiError(err));
        btn.disabled = false;
        btn.textContent = "Xóa";
      }
    });

    $("#ai-defaults-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = e.currentTarget.querySelector('button[type="submit"]');
      const alertEl = $("#ai-defaults-alert");
      showAlert(alertEl, "");
      btn.disabled = true;
      btn.textContent = "Đang lưu...";
      try {
        const res = await api("/api/admin/ai-config", {
          method: "POST",
          body: {
            action: "save_defaults",
            model: $("#ai-def-model")?.value.trim() || "",
            fallbackModel: $("#ai-def-fallback-model")?.value.trim() || "",
            defaultImageSize: $("#ai-def-size")?.value || "2K",
            defaultAspectRatio: $("#ai-def-ratio")?.value || "auto",
            defaultSlogan: $("#ai-def-slogan")?.value ?? "",
          },
        });
        renderAiApiConfig(res);
        showAlert(alertEl, "Đã lưu cấu hình AI mặc định.", true);
      } catch (err) {
        showAlert(alertEl, formatApiError(err));
      } finally {
        btn.disabled = false;
        btn.textContent = "Lưu cấu hình AI mặc định";
      }
    });

    // Settings: GAS Webhook
    $("#settings-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = e.currentTarget.querySelector('button[type="submit"]');
      const alertEl = $("#settings-alert");
      showAlert(alertEl, "");
      btn.disabled = true;
      btn.textContent = "Đang lưu...";
      try {
        await api("/api/admin/settings", {
          method: "PUT",
          body: {
            notify_email: $("#set-notify-email").value.trim(),
            gas_webhook_url: $("#set-webhook-url").value.trim(),
            gas_webhook_secret: $("#set-webhook-secret").value.trim(),
          },
        });
        $("#set-webhook-secret").value = "";
        showAlert(alertEl, "Đã lưu cài đặt email và Google Sheets.", true);
        loadSettings();
      } catch (err) {
        showAlert(alertEl, formatApiError(err));
      } finally {
        btn.disabled = false;
        btn.textContent = "Lưu cài đặt";
      }
    });

    $("#btn-test-webhook")?.addEventListener("click", async () => {
      const btn = $("#btn-test-webhook");
      const alertEl = $("#settings-alert");
      showAlert(alertEl, "");
      btn.disabled = true;
      btn.textContent = "Đang kiểm tra...";
      try {
        const res = await api("/api/admin/settings/test-webhook", { method: "POST" });
        showAlert(alertEl, res.message, true);
      } catch (err) {
        showAlert(alertEl, formatApiError(err));
      } finally {
        btn.disabled = false;
        btn.textContent = "Kiểm tra Google Sheets";
      }
    });

    // Shared Passkey setup & Self-service password change (Settings + Account Security Dialog)
    async function runPasskeySetup(btn, alertEl) {
      showAlert(alertEl, "");
      if (!window.HolaPasskey?.isSupported?.()) {
        showAlert(alertEl, "Trình duyệt hoặc thiết bị này chưa hỗ trợ WebAuthn Passkey.");
        return;
      }
      const prevLabel = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Đang kích hoạt...";
      try {
        await window.HolaPasskey.registerPasskey();
        if (state.user) state.user.hasPasskey = true;
        showAlert(alertEl, "Đã kích hoạt Face ID / Passkey cho thiết bị này thành công!", true);
        toast("Đã bật đăng nhập sinh trắc học!", "success");
      } catch (err) {
        if (!err?.cancelled) {
          showAlert(alertEl, err?.message || "Không thể kích hoạt sinh trắc học.");
        }
      } finally {
        btn.disabled = false;
        btn.textContent = prevLabel;
      }
    }

    async function runChangeOwnPassword(form, currentInput, newInput, alertEl) {
      const btn = form.querySelector('button[type="submit"]');
      showAlert(alertEl, "");
      if (!form.checkValidity()) {
        form.querySelector(":invalid")?.focus();
        showAlert(alertEl, "Vui lòng nhập mật khẩu hiện tại và mật khẩu mới (tối thiểu 8 ký tự).");
        return;
      }
      btn.disabled = true;
      btn.textContent = "Đang cập nhật...";
      try {
        const res = await api("/api/auth/change-password", {
          method: "POST",
          body: {
            currentPassword: currentInput.value,
            newPassword: newInput.value,
          },
        });
        form.reset();
        showAlert(alertEl, res.message, true);
        toast("Đã cập nhật mật khẩu thành công!", "success");
      } catch (err) {
        showAlert(alertEl, formatApiError(err));
      } finally {
        btn.disabled = false;
        btn.textContent = "Cập nhật mật khẩu";
      }
    }

    $("#btn-setup-passkey")?.addEventListener("click", (e) => {
      runPasskeySetup(e.currentTarget, $("#passkey-setup-alert"));
    });
    $("#btn-acct-setup-passkey")?.addEventListener("click", (e) => {
      runPasskeySetup(e.currentTarget, $("#acct-passkey-alert"));
    });

    $("#change-pw-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      runChangeOwnPassword(e.currentTarget, $("#cp-current"), $("#cp-new"), $("#cp-alert"));
    });
    $("#acct-change-pw-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      runChangeOwnPassword(e.currentTarget, $("#acct-cp-current"), $("#acct-cp-new"), $("#acct-cp-alert"));
    });

    // Settings: Create media-only user
    $("#btn-new-media-user")?.addEventListener("click", () => {
      $("#media-user-form").reset();
      showAlert($("#user-alert"), "");
      $("#media-user-dialog").showModal();
    });
    $("#media-user-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = e.currentTarget.querySelector('button[type="submit"]');
      const alertEl = $("#user-alert");
      showAlert(alertEl, "");
      btn.disabled = true;
      btn.textContent = "Đang tạo...";
      try {
        const selectedRole = $("#u-role")?.value || "media_ctv";
        const selectedDept = $("#u-department")?.value || "";
        await api("/api/admin/users", {
          method: "POST",
          body: {
            name: $("#u-name").value.trim(),
            email: $("#u-email").value.trim(),
            role: selectedRole,
            department: selectedDept,
            password: $("#u-password").value,
          },
        });
        $("#media-user-dialog").close();
        toast("Đã cấp tài khoản thành viên Ban.", "success");
        window.__holariseManager?.loadTeamAndAudit({ silent: true });
      } catch (err) {
        showAlert(alertEl, formatApiError(err));
      } finally {
        btn.disabled = false;
        btn.textContent = "Cấp tài khoản";
      }
    });

    // Global delegated checkbox change for inline crew checklist toggling (0ms optimistic + rollback)
    document.addEventListener("change", async (e) => {
      const chk = e.target?.closest?.("input[data-evcmd-crew-toggle]");
      if (!chk || !state.evCmd.eventId) return;
      const crewId = chk.getAttribute("data-evcmd-crew-toggle");
      const itemId = chk.getAttribute("data-item-id");
      const nextDone = Boolean(chk.checked);
      const eventId = state.evCmd.eventId;

      const crewObj = (state.evCmd.crewData?.crew || []).find((c) => c.id === crewId);
      const itemObj = crewObj ? (crewObj.checklist || []).find((it) => it.id === itemId) : null;
      const prevDone = itemObj ? Boolean(itemObj.done) : !nextDone;

      const applyItemUi = (doneVal) => {
        chk.checked = doneVal;
        const lbl = chk.closest(".crew-chk-row");
        if (lbl) lbl.classList.toggle("is-done", doneVal);
        if (itemObj) itemObj.done = doneVal;
        if (crewObj) {
          crewObj.checklistDone = (crewObj.checklist || []).filter((it) => it.done).length;
          const progEl = document.querySelector(`[data-crew-progress="${CSS.escape(crewId)}"]`);
          if (progEl) progEl.textContent = `${crewObj.checklistDone}/${crewObj.checklistTotal}`;
        }
      };

      applyItemUi(nextDone);
      try {
        await api(`/api/admin/events/${encodeURIComponent(eventId)}/crew`, {
          method: "PATCH",
          body: { crewId, toggleItemId: itemId, done: nextDone },
        });
        scheduleEvCmdCrewSync(eventId);
      } catch (err) {
        applyItemUi(prevDone);
        toast(err.message, "error");
      }
    });

    // Global delegated click handler
    document.addEventListener("click", async (e) => {
      const btn = e.target.closest(
        "button[data-go-tab], button[data-copy-url], button[data-invite-personal], button[data-open-crop], button[data-quick-reg-status], button[data-open-reg], button[data-event-command], button[data-dup-event], button[data-edit-event], button[data-delete-event], button[data-edit-post], button[data-delete-post], button[data-mod-ref], button[data-pin-ref], button[data-edit-ref], button[data-delete-ref], button[data-fb-status-set], button[data-fb-note], button[data-fb-delete], button[data-member-360], button[data-m360-checkin-reg], button[data-m360-remove-reg], button[data-m360-revoke-sessions], button[data-m360-toggle-active], button[data-m360-edit-profile], button[data-evcmd-reg-status], button[data-evcmd-revoke-member], button[data-evcmd-email-action], button[data-evcmd-crew-tpl], button[data-evcmd-crew-edit], button[data-evcmd-crew-cancel-edit], button[data-evcmd-crew-delete], button[data-evcmd-crew-arrived], button[data-evcmd-crew-lead], button[data-evcmd-reveal-post-tabs], button[data-evcmd-crew-notify-all], button[data-evcmd-crew-copy-zalo], button[data-evcmd-fill-brief-tpl], button[data-evcmd-copy-qm], button[data-edit-member], button[data-toggle-member], button[data-reset-member-pw], button[data-delete-member], button[data-toggle-partner], button[data-edit-partner], button[data-delete-partner], button[data-toggle-user], button[data-reset-user-pw], button[data-delete-user], button[data-retry], button[data-empty-cta]"
      );
      if (!btn) return;
      const parentMenu = btn.closest("details.action-menu");
      if (parentMenu) parentMenu.removeAttribute("open");

      const m360Id = btn.getAttribute("data-member-360");
      if (m360Id) {
        const preferredTab = btn.getAttribute("data-member-360-tab") || "journey";
        openMember360(m360Id, preferredTab);
        return;
      }

      if (btn.dataset.eventCommand) {
        const targetTab = btn.getAttribute("data-event-command-tab") || "attendees";
        openEventCommand(btn.dataset.eventCommand, targetTab);
        return;
      }

      if (btn.dataset.evcmdCrewTpl) {
        const code = btn.dataset.evcmdCrewTpl;
        const tpl = (state.evCmd.crewData?.templates || []).find((t) => t.code === code);
        if (tpl) {
          if ($("#evcmd-crew-tpl")) $("#evcmd-crew-tpl").value = tpl.code;
          if ($("#evcmd-crew-title")) $("#evcmd-crew-title").value = tpl.title;
          if ($("#evcmd-crew-call")) $("#evcmd-crew-call").value = tpl.callTime || "";
          if ($("#evcmd-crew-end")) $("#evcmd-crew-end").value = tpl.endTime || "";
          if ($("#evcmd-crew-checkin")) $("#evcmd-crew-checkin").checked = Boolean(tpl.canCheckin);
          if ($("#evcmd-crew-companion")) $("#evcmd-crew-companion").checked = Boolean(tpl.canCompanion);
          if ($("#evcmd-crew-overview")) $("#evcmd-crew-overview").checked = Boolean(tpl.canOverview);
          if ($("#evcmd-crew-media")) $("#evcmd-crew-media").checked = Boolean(tpl.canMedia);
          if ($("#evcmd-crew-checklist")) $("#evcmd-crew-checklist").value = (tpl.checklist || []).join("\n");
          toast(`Đã điền mẫu "${tpl.title}" — bạn có thể chỉnh tự do trước khi gán.`, "success");
        }
        return;
      }

      if (btn.hasAttribute("data-evcmd-fill-brief-tpl")) {
        const def = state.evCmd.crewData?.defaultBriefTemplate;
        if (def) {
          if ($("#evcmd-brief-outline")) $("#evcmd-brief-outline").value = def.programOutline || "";
          if ($("#evcmd-brief-speaker")) $("#evcmd-brief-speaker").value = def.speakerNotes || "";
          if ($("#evcmd-brief-meeting")) $("#evcmd-brief-meeting").value = def.meetingPoint || "";
          toast("Đã điền mẫu kịch bản — hãy chỉnh khớp giờ buổi gặp rồi bấm Lưu.", "success");
        }
        return;
      }

      if (btn.hasAttribute("data-evcmd-crew-notify-all")) {
        if (!state.evCmd.eventId) return;
        const ok = await openConfirmDialog({
          title: "Gửi thư phân vai & kịch bản cho đội CTV",
          message: "Hệ thống sẽ gửi email chi tiết vai trò, giờ có mặt, đồng đội cùng ban và kịch bản tới tất cả CTV có email trong sự kiện này.",
          confirmLabel: "Gửi thư ngay",
        });
        if (!ok) return;
        btn.disabled = true;
        try {
          const res = await api(`/api/admin/events/${encodeURIComponent(state.evCmd.eventId)}/crew`, {
            method: "POST",
            body: { action: "notify_all" },
          });
          toast(res.message || `Đã gửi ${res.sentCount || 0} thư phân vai.`, res.sentCount > 0 ? "success" : "info");
        } catch (err) {
          toast(formatApiError(err), "error");
        } finally {
          btn.disabled = false;
        }
        return;
      }

      if (btn.hasAttribute("data-evcmd-crew-copy-zalo")) {
        const txt = state.evCmd.crewData?.zaloRosterText || "";
        if (txt) await copyText(txt, "Đã copy Bảng phân vai — dán thẳng vào Nhóm Zalo CTV!");
        return;
      }

      if (btn.hasAttribute("data-evcmd-copy-qm") && state.evCmd.quickMember) {
        const qm = state.evCmd.quickMember;
        const msg = [
          `Chào ${qm.name}, tài khoản CTV HolaRise của bạn đã sẵn sàng:`,
          `• Đăng nhập tại: ${SITE_ORIGIN}/tham-gia/#hop-thoai`,
          `• Tài khoản (SĐT/Email): ${qm.loginIdentifier}`,
          `• Mật khẩu tạm: ${qm.tempPassword}`,
          "Đăng nhập xong mở mục Hộp thoại & Ca trực để xem lịch trực, kịch bản và check-in nhé!",
        ].join("\n");
        await copyText(msg, "Đã copy thông tin đăng nhập CTV gửi Zalo!");
        return;
      }

      if (btn.dataset.evcmdCrewEdit) {
        state.evCmd.editingCrewId = btn.dataset.evcmdCrewEdit;
        renderPreservingUi($("#evcmd-content"), renderEventCommandContent);
        $("#evcmd-crew-title")?.focus();
        return;
      }

      if (btn.hasAttribute("data-evcmd-crew-cancel-edit")) {
        state.evCmd.editingCrewId = "";
        renderPreservingUi($("#evcmd-content"), renderEventCommandContent);
        return;
      }

      if (btn.hasAttribute("data-evcmd-reveal-post-tabs")) {
        state.evCmd.showPostTabs = true;
        syncEvCmdTabVisibility(state.evCmd.data?.event);
        renderPreservingUi($("#evcmd-content"), renderEventCommandContent);
        toast("Đã mở mục Kho ảnh & Góp ý sau buổi.", "success");
        return;
      }

      if (btn.dataset.evcmdCrewLead) {
        const crewId = btn.dataset.evcmdCrewLead;
        const eventId = state.evCmd.eventId;
        const nextLead = btn.getAttribute("data-is-lead") !== "1";
        const crewObj = (state.evCmd.crewData?.crew || []).find((c) => c.id === crewId);
        const prevLead = crewObj ? Boolean(crewObj.isLead) : !nextLead;
        if (crewObj) {
          crewObj.isLead = nextLead;
          renderPreservingUi($("#evcmd-content"), renderEventCommandContent);
        }
        try {
          await api(`/api/admin/events/${encodeURIComponent(eventId)}/crew`, {
            method: "PATCH",
            body: { crewId, isLead: nextLead },
          });
          toast(nextLead ? "Đã đặt làm ★ Trưởng ban!" : "Đã bỏ nhãn Trưởng ban.", "success");
          openEventCommand(eventId, "crew", { silent: true, scope: "crew" });
        } catch (err) {
          if (crewObj) {
            crewObj.isLead = prevLead;
            renderPreservingUi($("#evcmd-content"), renderEventCommandContent);
          }
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.evcmdCrewArrived) {
        const crewId = btn.dataset.evcmdCrewArrived;
        const eventId = state.evCmd.eventId;
        const crewObj = (state.evCmd.crewData?.crew || []).find((c) => c.id === crewId);
        const prevStatus = crewObj ? crewObj.status : "assigned";
        if (crewObj) {
          crewObj.status = "checked_in";
          renderPreservingUi($("#evcmd-content"), renderEventCommandContent);
        }
        try {
          await api(`/api/admin/events/${encodeURIComponent(eventId)}/crew`, {
            method: "PATCH",
            body: { crewId, status: "checked_in" },
          });
          toast("Đã đánh dấu CTV có mặt tại điểm hẹn!", "success");
          openEventCommand(eventId, "crew", { silent: true, scope: "crew" });
        } catch (err) {
          if (crewObj) {
            crewObj.status = prevStatus;
            renderPreservingUi($("#evcmd-content"), renderEventCommandContent);
          }
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.evcmdCrewDelete) {
        const crewId = btn.dataset.evcmdCrewDelete;
        const eventId = state.evCmd.eventId;
        const ok = await openConfirmDialog({
          title: "Gỡ phân vai CTV",
          message: "Gỡ phân công này khỏi đội hình sự kiện? (Các quyền tự động cấp cho buổi này sẽ được thu hồi tương ứng.)",
          confirmLabel: "Gỡ phân vai",
          danger: true,
        });
        if (!ok) return;
        const prevCrew = state.evCmd.crewData?.crew ? [...state.evCmd.crewData.crew] : null;
        if (state.evCmd.crewData?.crew) {
          state.evCmd.crewData.crew = state.evCmd.crewData.crew.filter((c) => c.id !== crewId);
          renderPreservingUi($("#evcmd-content"), renderEventCommandContent);
        }
        try {
          await api(
            `/api/admin/events/${encodeURIComponent(eventId)}/crew?crewId=${encodeURIComponent(crewId)}`,
            { method: "DELETE" }
          );
          toast("Đã gỡ phân vai CTV.", "success");
          openEventCommand(eventId, "crew", { silent: true, scope: "crew" });
        } catch (err) {
          if (prevCrew && state.evCmd.crewData) {
            state.evCmd.crewData.crew = prevCrew;
            renderPreservingUi($("#evcmd-content"), renderEventCommandContent);
          }
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.m360CheckinReg) {
        const regId = btn.dataset.m360CheckinReg;
        const reg = (state.m360.data?.registrations || []).find((r) => r.id === regId);
        const prevStatus = reg ? reg.status : null;
        if (reg) {
          reg.status = "attended";
          renderPreservingUi($("#m360-content"), renderMember360Content);
        }
        try {
          await api(`/api/admin/registrations/${encodeURIComponent(regId)}`, {
            method: "PATCH",
            body: { status: "attended" },
          });
          toast("Đã check-in tham gia sự kiện!", "success");
          openMember360(state.m360.memberId, "journey", { silent: true });
        } catch (err) {
          if (reg && prevStatus !== null) {
            reg.status = prevStatus;
            renderPreservingUi($("#m360-content"), renderMember360Content);
          }
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.m360RemoveReg) {
        const regId = btn.dataset.m360RemoveReg;
        const ok = await openConfirmDialog({
          title: "Gỡ lịch sử tham dự",
          message: `Xóa bản ghi đăng ký ${regId} khỏi hành trình thành viên?`,
          confirmLabel: "Gỡ bản ghi",
          danger: true,
        });
        if (!ok) return;
        const prevRegs = state.m360.data?.registrations ? [...state.m360.data.registrations] : null;
        if (state.m360.data?.registrations) {
          state.m360.data.registrations = state.m360.data.registrations.filter((r) => r.id !== regId);
          renderPreservingUi($("#m360-content"), renderMember360Content);
        }
        try {
          await api(`/api/admin/members/${encodeURIComponent(state.m360.memberId)}/actions`, {
            method: "POST",
            body: { action: "remove_registration", registrationId: regId },
          });
          toast("Đã gỡ lịch sử đăng ký.");
          openMember360(state.m360.memberId, "journey", { silent: true });
          if (state.activeTab === "members") loadAdminMembers({ silent: true });
        } catch (err) {
          if (prevRegs && state.m360.data) {
            state.m360.data.registrations = prevRegs;
            renderPreservingUi($("#m360-content"), renderMember360Content);
          }
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.m360RevokeSessions) {
        const ok = await openConfirmDialog({
          title: "Đăng xuất toàn bộ thiết bị",
          message: "Thu hồi ngay mọi phiên đăng nhập của thành viên này trên điện thoại và máy tính?",
          confirmLabel: "Đăng xuất ngay",
          danger: true,
        });
        if (!ok) return;
        try {
          const res = await api(`/api/admin/members/${encodeURIComponent(btn.dataset.m360RevokeSessions)}/actions`, {
            method: "POST",
            body: { action: "revoke_sessions" },
          });
          toast(res.message || "Đã thu hồi toàn bộ phiên đăng nhập.", "success");
          openMember360(state.m360.memberId, "security", { silent: true });
        } catch (err) {
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.m360ToggleActive) {
        const nextActive = btn.dataset.active !== "1";
        const prevActive = state.m360.data?.member ? Boolean(state.m360.data.member.isActive) : !nextActive;
        if (state.m360.data?.member) {
          state.m360.data.member.isActive = nextActive;
          renderPreservingUi($("#m360-content"), renderMember360Content);
        }
        try {
          await api(`/api/admin/members/${encodeURIComponent(btn.dataset.m360ToggleActive)}`, {
            method: "PATCH",
            body: { isActive: nextActive },
          });
          toast(nextActive ? "Đã mở khóa tài khoản thành viên." : "Đã khóa tài khoản thành viên.");
          openMember360(state.m360.memberId, "security", { silent: true });
          if (state.activeTab === "members") loadAdminMembers({ silent: true });
        } catch (err) {
          if (state.m360.data?.member) {
            state.m360.data.member.isActive = prevActive;
            renderPreservingUi($("#m360-content"), renderMember360Content);
          }
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.m360EditProfile) {
        const m = state.m360.data?.member || state.members.find((x) => x.id === btn.dataset.m360EditProfile);
        $("#member-360-dialog")?.close();
        if (m) openMemberDialog(m);
        return;
      }

      if (btn.dataset.evcmdRegStatus) {
        const regId = btn.dataset.evcmdRegStatus;
        const nextStatus = btn.dataset.nextStatus;
        const eventId = state.evCmd.eventId;
        const reg = (state.evCmd.data?.registrations || []).find((r) => r.id === regId);
        const prevStatus = reg ? reg.status : null;
        const prevStats = state.evCmd.data?.stats ? { ...state.evCmd.data.stats } : null;
        if (reg && prevStatus !== nextStatus) {
          reg.status = nextStatus;
          if (state.evCmd.data?.stats) {
            if (prevStatus && typeof state.evCmd.data.stats[prevStatus] === "number") {
              state.evCmd.data.stats[prevStatus] = Math.max(0, state.evCmd.data.stats[prevStatus] - 1);
            }
            if (typeof state.evCmd.data.stats[nextStatus] === "number") {
              state.evCmd.data.stats[nextStatus] += 1;
            }
          }
          renderPreservingUi($("#evcmd-content"), renderEventCommandContent);
        }
        try {
          await api(`/api/admin/registrations/${encodeURIComponent(regId)}`, {
            method: "PATCH",
            body: { status: nextStatus },
          });
          toast(
            nextStatus === "attended"
              ? "Đã check-in tham gia!"
              : nextStatus === "contacted"
                ? "Đã đánh dấu Đã liên hệ."
                : "Đã cập nhật trạng thái đơn.",
            "success"
          );
          openEventCommand(eventId, "attendees", { silent: true, scope: "command" });
          if (state.activeTab === "events") loadEvents({ silent: true });
        } catch (err) {
          if (reg && prevStatus !== null) {
            reg.status = prevStatus;
            if (prevStats && state.evCmd.data) state.evCmd.data.stats = prevStats;
            renderPreservingUi($("#evcmd-content"), renderEventCommandContent);
          }
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.evcmdRevokeMember) {
        const memberId = btn.dataset.evcmdRevokeMember;
        const albumId = btn.dataset.albumId;
        const prevGranted = state.evCmd.data?.album?.grantedMembers ? [...state.evCmd.data.album.grantedMembers] : null;
        if (state.evCmd.data?.album?.grantedMembers) {
          state.evCmd.data.album.grantedMembers = state.evCmd.data.album.grantedMembers.filter(
            (g) => g.memberId !== memberId
          );
          renderPreservingUi($("#evcmd-content"), renderEventCommandContent);
        }
        try {
          await api(`/api/admin/events/${encodeURIComponent(state.evCmd.eventId)}/command`, {
            method: "POST",
            body: { action: "revoke_album_member", albumId, memberId },
          });
          toast("Đã thu hồi quyền xem Album của thành viên.");
          openEventCommand(state.evCmd.eventId, "media", { silent: true, scope: "command" });
        } catch (err) {
          if (prevGranted && state.evCmd.data?.album) {
            state.evCmd.data.album.grantedMembers = prevGranted;
            renderPreservingUi($("#evcmd-content"), renderEventCommandContent);
          }
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.evcmdEmailAction) {
        const mode = btn.dataset.evcmdEmailAction;
        if (!state.evCmd.eventId) return;
        const templateType = $("#evcmd-email-tpl")?.value || "event_reminder";
        const audience = $("#evcmd-email-audience")?.value || "active";
        const lang = $("#evcmd-email-lang")?.value || "vi";
        const testEmail = ($("#evcmd-email-test-to")?.value || "").trim();
        const albumUrl = ($("#evcmd-email-album-url")?.value || "").trim();
        const customNote = ($("#evcmd-email-note")?.value || "").trim();
        const alertEl = $("#evcmd-email-alert");
        showAlert(alertEl, "");

        if (mode === "send_all") {
          const tplName = templateType === "event_thankyou" ? "Thư cảm ơn & Kho ảnh" : "Thư nhắc trước giờ G";
          if (!confirm(`Xác nhận gửi "${tplName}" cho toàn bộ khách đủ điều kiện của sự kiện này? (Hệ thống tự động bỏ qua người đã nhận trước đó)`)) {
            return;
          }
        }

        btn.disabled = true;
        try {
          const res = await api(`/api/admin/events/${encodeURIComponent(state.evCmd.eventId)}/send-email`, {
            method: "POST",
            body: { mode, templateType, audience, lang, testEmail, albumUrl, customNote },
          });
          if (mode === "preview" && res.preview) {
            const wrap = $("#evcmd-email-preview-wrap");
            const subj = $("#evcmd-email-preview-subject");
            const meta = $("#evcmd-email-preview-meta");
            const frame = $("#evcmd-email-preview-frame");
            if (subj) subj.textContent = res.preview.subject || "";
            if (meta) {
              meta.textContent = `(${res.pendingCount} khách sẽ nhận · ${res.alreadySentCount} đã gửi trước đó)`;
            }
            if (frame) frame.srcdoc = res.preview.html || "";
            if (wrap) wrap.hidden = false;
          } else {
            toast(res.message || "Đã hoàn tất gửi email.", "success");
            await openEventCommand(state.evCmd.eventId, "email", { silent: true, scope: "command" });
          }
        } catch (err) {
          showAlert(alertEl, formatApiError(err));
          toast(formatApiError(err), "error");
        } finally {
          btn.disabled = false;
        }
        return;
      }

      if (btn.dataset.fbStatusSet) {
        const id = btn.dataset.fbStatusSet;
        const nextStatus = btn.dataset.nextStatus;
        const ctx = btn.dataset.fbCtx || "global";
        const fbGlobal = state.feedbacks.find((x) => x.id === id);
        const fbEv = (state.evCmd.data?.feedbacks || []).find((x) => x.id === id);
        const prevStatus = (fbGlobal || fbEv)?.status || null;
        const prevNewCount = state.newFeedbacksCount;
        if (fbGlobal) fbGlobal.status = nextStatus;
        if (fbEv) fbEv.status = nextStatus;
        if (prevStatus === "new" && nextStatus !== "new") {
          state.newFeedbacksCount = Math.max(0, state.newFeedbacksCount - 1);
          syncCommunityBadges();
        }
        if (ctx === "evcmd" && state.evCmd.eventId) renderPreservingUi($("#evcmd-content"), renderEventCommandContent);
        if (state.activeTab === "feedbacks") renderPreservingUi($("#feedbacks-admin-container"), renderAdminFeedbacksList);
        try {
          await api(`/api/admin/event-feedback/${encodeURIComponent(id)}`, {
            method: "PATCH",
            body: { status: nextStatus },
          });
          toast(nextStatus === "resolved" ? "Đã đánh dấu Đã xử lý góp ý." : "Đã đánh dấu Đã đọc góp ý.", "success");
          if (ctx === "evcmd" && state.evCmd.eventId) openEventCommand(state.evCmd.eventId, "feedbacks", { silent: true, scope: "command" });
          if (state.activeTab === "feedbacks") loadAdminFeedbacks({ silent: true });
        } catch (err) {
          if (prevStatus !== null) {
            if (fbGlobal) fbGlobal.status = prevStatus;
            if (fbEv) fbEv.status = prevStatus;
            state.newFeedbacksCount = prevNewCount;
            syncCommunityBadges();
            if (ctx === "evcmd" && state.evCmd.eventId) renderPreservingUi($("#evcmd-content"), renderEventCommandContent);
            if (state.activeTab === "feedbacks") renderPreservingUi($("#feedbacks-admin-container"), renderAdminFeedbacksList);
          }
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.fbNote) {
        const id = btn.dataset.fbNote;
        const ctx = btn.dataset.fbCtx || "global";
        const note = await openConfirmDialog({
          title: "Ghi chú nội bộ cho góp ý",
          message: "Ghi chú này chỉ hiển thị trong trang Quản trị, không công khai ra ngoài.",
          confirmLabel: "Lưu ghi chú",
          inputLabel: "Ghi chú điều phối",
          inputValue: btn.dataset.currentNote || "",
          inputPlaceholder: "Ví dụ: Đã trao đổi với MC để điều chỉnh âm thanh...",
        });
        if (note === null) return;
        try {
          await api(`/api/admin/event-feedback/${encodeURIComponent(id)}`, {
            method: "PATCH",
            body: { adminNote: note },
          });
          toast("Đã lưu ghi chú nội bộ.", "success");
          if (ctx === "evcmd" && state.evCmd.eventId) openEventCommand(state.evCmd.eventId, "feedbacks", { silent: true, scope: "command" });
          if (state.activeTab === "feedbacks") loadAdminFeedbacks({ silent: true });
        } catch (err) {
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.fbDelete) {
        const id = btn.dataset.fbDelete;
        const ctx = btn.dataset.fbCtx || "global";
        const ok = await openConfirmDialog({
          title: "Xóa góp ý sự kiện",
          message: "Xóa vĩnh viễn góp ý này khỏi hộp thư Ban Điều Phối?",
          confirmLabel: "Xóa góp ý",
          danger: true,
        });
        if (!ok) return;
        const prevGlobal = [...state.feedbacks];
        const prevEv = state.evCmd.data?.feedbacks ? [...state.evCmd.data.feedbacks] : null;
        state.feedbacks = state.feedbacks.filter((x) => x.id !== id);
        if (state.evCmd.data?.feedbacks) {
          state.evCmd.data.feedbacks = state.evCmd.data.feedbacks.filter((x) => x.id !== id);
        }
        if (ctx === "evcmd" && state.evCmd.eventId) renderPreservingUi($("#evcmd-content"), renderEventCommandContent);
        if (state.activeTab === "feedbacks") renderPreservingUi($("#feedbacks-admin-container"), renderAdminFeedbacksList);
        try {
          await api(`/api/admin/event-feedback/${encodeURIComponent(id)}`, { method: "DELETE" });
          toast("Đã xóa góp ý.");
          if (ctx === "evcmd" && state.evCmd.eventId) openEventCommand(state.evCmd.eventId, "feedbacks", { silent: true, scope: "command" });
          if (state.activeTab === "feedbacks") loadAdminFeedbacks({ silent: true });
        } catch (err) {
          state.feedbacks = prevGlobal;
          if (prevEv && state.evCmd.data) state.evCmd.data.feedbacks = prevEv;
          if (ctx === "evcmd" && state.evCmd.eventId) renderPreservingUi($("#evcmd-content"), renderEventCommandContent);
          if (state.activeTab === "feedbacks") renderPreservingUi($("#feedbacks-admin-container"), renderAdminFeedbacksList);
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.goTab) {
        let targetTab = btn.dataset.goTab;
        if (isRegistrationTab(targetTab)) {
          btn.closest("dialog")?.close();
          switchTab(targetTab, true, { eventId: btn.dataset.eventId, scope: btn.dataset.regScope,
            status: btn.dataset.goStatus, q: btn.dataset.regId });
          return;
        }
        if (targetTab === "events" && btn.dataset.past !== undefined) {
          state.eventSearch = $("#event-search").value = "";
          $('[data-ev-filter="past"]').click();
        }
        if (targetTab === "community") {
          const sub = btn.dataset.goSubtab || "";
          targetTab = sub === "members" ? "members" : sub === "feedbacks" ? "feedbacks" : "reflections";
        }
        switchTab(targetTab);
        return;
      }

      if (btn.dataset.copyUrl) {
        copyText(btn.dataset.copyUrl, "Đã sao chép đường dẫn để dán vào Zalo.");
        return;
      }

      if (btn.dataset.invitePersonal) {
        const name = await openConfirmDialog({
          title: "Tạo link Thư mời cá nhân hóa",
          message: `Nhập tên người nhận cho sự kiện “${btn.dataset.inviteTitle || ""}” để gắn vào thẻ preview Zalo (?gui=...).`,
          confirmLabel: "Tạo & Sao chép link",
          inputLabel: "Tên người nhận",
          inputPlaceholder: "Ví dụ: Minh Anh",
        });
        if (name) {
          const url = `${btn.dataset.invitePersonal}?gui=${encodeURIComponent(name)}`;
          copyText(url, `Đã sao chép link mời riêng cho ${name}.`);
        }
        return;
      }

      if (btn.dataset.openCrop) {
        const targetInput = document.getElementById(btn.dataset.openCrop);
        const previewImg = document.getElementById(btn.dataset.cropPreview);
        const metaEl = document.getElementById(btn.dataset.cropMeta);
        const cachedRaw = targetInput?.id ? rawUploadFiles.get(targetInput.id) || null : null;
        const src = (targetInput && targetInput.value.trim()) || (previewImg && previewImg.src) || "";
        if (!src && !cachedRaw) {
          toast("Chọn ảnh trước khi cắt.", "error");
          return;
        }
        openCropper({
          src,
          rawFile: cachedRaw,
          targetInput,
          previewImg,
          metaEl,
          category: btn.dataset.cropCategory || "giao-dien",
          defaultRatio: Number(btn.dataset.defaultRatio || 16 / 9),
        });
        return;
      }

      if (btn.dataset.quickRegStatus) {
        const id = btn.dataset.quickRegStatus;
        const nextStatus = btn.dataset.nextStatus;
        const reg = state.registrations.find((r) => r.id === id);
        if (!reg || btn.disabled) return;
        const filter = state.regFilter;
        btn.disabled = true;
        try {
          await api(`/api/admin/registrations/${encodeURIComponent(id)}`, {
            method: "PATCH",
            body: { status: nextStatus, expectedStatus: reg.status },
          });
          toast(nextStatus === "attended" ? "Đã ghi nhận khách có mặt." : "Đã ghi nhận liên hệ.", "success");
        } catch (err) {
          toast(err.message, "error");
        } finally {
          btn.disabled = false;
          if (isRegistrationTab(state.activeTab) && filter === state.regFilter) {
            loadRegistrations(false, { silent: true, preserveLoadedCount: true });
          }
        }
        return;
      }

      if (btn.dataset.openReg) {
        openRegDialog(btn.dataset.openReg);
        return;
      }

      if (btn.dataset.dupEvent) {
        const ev = state.events.find((x) => x.id === btn.dataset.dupEvent);
        if (ev) {
          openEventDialog({ ...ev, id: "", title: `${ev.title} (Mới)` });
          $("#event-dialog-title").textContent = "Nhân bản lịch sự kiện";
        }
        return;
      }
      if (btn.dataset.editEvent) {
        const ev = state.events.find((x) => x.id === btn.dataset.editEvent);
        if (ev) openEventDialog(ev);
        return;
      }
      if (btn.dataset.deleteEvent) {
        const ev = state.events.find((x) => x.id === btn.dataset.deleteEvent);
        if (!ev) return;
        const ok = await openConfirmDialog({
          title: "Xóa sự kiện",
          message: `Xóa vĩnh viễn sự kiện “${ev.title}”?`,
          confirmLabel: "Xóa sự kiện",
          danger: true,
        });
        if (!ok) return;
        const prevEvents = [...state.events];
        state.events = state.events.filter((x) => x.id !== ev.id);
        renderPreservingUi($("#events-container"), renderEventsList);
        try {
          await api(`/api/admin/events/${encodeURIComponent(ev.id)}`, { method: "DELETE" });
          toast("Đã xóa sự kiện.");
          loadEvents({ silent: true });
        } catch (err) {
          state.events = prevEvents;
          renderPreservingUi($("#events-container"), renderEventsList);
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.editPost) {
        const p = state.posts.find((x) => x.id === btn.dataset.editPost);
        if (p) openPostDialog(p);
        return;
      }
      if (btn.dataset.deletePost) {
        const p = state.posts.find((x) => x.id === btn.dataset.deletePost);
        if (!p) return;
        const ok = await openConfirmDialog({
          title: "Xóa bài viết",
          message: `Xóa vĩnh viễn bài viết “${p.title}”?`,
          confirmLabel: "Xóa bài",
          danger: true,
        });
        if (!ok) return;
        const prevPosts = [...state.posts];
        state.posts = state.posts.filter((x) => x.id !== p.id);
        renderPreservingUi($("#posts-container"), renderPostsList);
        try {
          await api(`/api/admin/posts/${encodeURIComponent(p.id)}`, { method: "DELETE" });
          toast("Đã xóa bài viết.");
          loadPosts({ silent: true });
        } catch (err) {
          state.posts = prevPosts;
          renderPreservingUi($("#posts-container"), renderPostsList);
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.modRef) {
        const refId = btn.dataset.modRef;
        const nextStatus = btn.dataset.modStatus;
        const prevRefs = [...state.reflections];
        const prevPending = state.pendingRefsCount;
        const rf = state.reflections.find((x) => x.id === refId);
        const prevStatus = rf ? rf.status : null;
        if (rf) {
          rf.status = nextStatus;
          if (prevStatus === "pending" && nextStatus !== "pending") {
            state.pendingRefsCount = Math.max(0, state.pendingRefsCount - 1);
            syncCommunityBadges();
          }
          if (state.refStatus && state.refStatus !== nextStatus) {
            state.reflections = state.reflections.filter((x) => x.id !== refId);
          }
          renderPreservingUi($("#reflections-admin-container"), renderAdminReflectionsList);
        }
        try {
          await api(`/api/admin/reflections/${encodeURIComponent(refId)}`, {
            method: "PATCH",
            body: { status: nextStatus },
          });
          toast(nextStatus === "approved" ? "Đã duyệt và xuất bản lưu bút!" : "Đã ẩn lưu bút.", "success");
          loadAdminReflections({ silent: true });
        } catch (err) {
          if (rf && prevStatus !== null) rf.status = prevStatus;
          state.reflections = prevRefs;
          state.pendingRefsCount = prevPending;
          syncCommunityBadges();
          renderPreservingUi($("#reflections-admin-container"), renderAdminReflectionsList);
          toast(err.message, "error");
        }
        return;
      }
      if (btn.dataset.pinRef) {
        const refId = btn.dataset.pinRef;
        const nextPinned = btn.dataset.pinned !== "1";
        const rf = state.reflections.find((x) => x.id === refId);
        const prevPinned = rf ? Boolean(rf.isFeaturedHome) : !nextPinned;
        if (rf) {
          rf.isFeaturedHome = nextPinned;
          renderPreservingUi($("#reflections-admin-container"), renderAdminReflectionsList);
        }
        try {
          await api(`/api/admin/reflections/${encodeURIComponent(refId)}`, {
            method: "PATCH",
            body: { isFeaturedHome: nextPinned },
          });
          toast(nextPinned ? "Đã ghim ra Trang chủ." : "Đã bỏ ghim khỏi Trang chủ.", "success");
          loadAdminReflections({ silent: true });
        } catch (err) {
          if (rf) {
            rf.isFeaturedHome = prevPinned;
            renderPreservingUi($("#reflections-admin-container"), renderAdminReflectionsList);
          }
          toast(err.message, "error");
        }
        return;
      }
      if (btn.dataset.editRef) {
        const rf = state.reflections.find((x) => x.id === btn.dataset.editRef);
        if (rf) openReflectionDialog(rf);
        return;
      }
      if (btn.dataset.deleteRef) {
        const refId = btn.dataset.deleteRef;
        const ok = await openConfirmDialog({
          title: "Xóa cảm nhận",
          message: "Xóa vĩnh viễn lưu bút / cảm nhận này và ảnh đính kèm?",
          confirmLabel: "Xóa",
          danger: true,
        });
        if (!ok) return;
        const prevRefs = [...state.reflections];
        state.reflections = state.reflections.filter((x) => x.id !== refId);
        renderPreservingUi($("#reflections-admin-container"), renderAdminReflectionsList);
        try {
          await api(`/api/admin/reflections/${encodeURIComponent(refId)}`, { method: "DELETE" });
          toast("Đã xóa cảm nhận.");
          loadAdminReflections({ silent: true });
        } catch (err) {
          state.reflections = prevRefs;
          renderPreservingUi($("#reflections-admin-container"), renderAdminReflectionsList);
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.editMember) {
        const m = state.members.find((x) => x.id === btn.dataset.editMember);
        if (m) openMemberDialog(m);
        return;
      }
      if (btn.dataset.toggleMember) {
        const memId = btn.dataset.toggleMember;
        const nextActive = btn.dataset.active !== "1";
        const m = state.members.find((x) => x.id === memId);
        const prevActive = m ? Boolean(m.isActive) : !nextActive;
        if (m) {
          m.isActive = nextActive;
          renderPreservingUi($("#members-admin-container"), renderAdminMembersList);
        }
        try {
          await api(`/api/admin/members/${encodeURIComponent(memId)}`, {
            method: "PATCH",
            body: { isActive: nextActive },
          });
          toast(nextActive ? "Đã mở khóa Thẻ Thành Viên." : "Đã khóa Thẻ Thành Viên.");
          loadAdminMembers({ silent: true });
        } catch (err) {
          if (m) {
            m.isActive = prevActive;
            renderPreservingUi($("#members-admin-container"), renderAdminMembersList);
          }
          toast(err.message, "error");
        }
        return;
      }
      if (btn.dataset.resetMemberPw) {
        const newPw = await openConfirmDialog({
          title: "Cấp mật khẩu tạm cho Thành viên",
          message: "Nhập mật khẩu tạm mới (tối thiểu 6 ký tự). Phiên đăng nhập cũ của thành viên sẽ tự đăng xuất.",
          confirmLabel: "Cập nhật mật khẩu",
          inputLabel: "Mật khẩu tạm mới",
          inputType: "password",
          inputPlaceholder: "Tối thiểu 6 ký tự",
          inputMinLength: 6,
        });
        if (!newPw || newPw.length < 6) return;
        try {
          await api(`/api/admin/members/${encodeURIComponent(btn.dataset.resetMemberPw)}`, {
            method: "PATCH",
            body: { resetPassword: newPw },
          });
          toast("Đã cấp mật khẩu tạm cho thành viên.", "success");
        } catch (err) {
          toast(err.message, "error");
        }
        return;
      }
      if (btn.dataset.deleteMember) {
        const memId = btn.dataset.deleteMember;
        const ok = await openConfirmDialog({
          title: "Xóa tài khoản thành viên",
          message: "Xóa vĩnh viễn tài khoản thành viên này và các lưu bút liên quan?",
          confirmLabel: "Xóa thành viên",
          danger: true,
        });
        if (!ok) return;
        const prevMembers = [...state.members];
        state.members = state.members.filter((x) => x.id !== memId);
        renderPreservingUi($("#members-admin-container"), renderAdminMembersList);
        try {
          await api(`/api/admin/members/${encodeURIComponent(memId)}`, { method: "DELETE" });
          toast("Đã xóa tài khoản thành viên.");
          loadAdminMembers({ silent: true });
        } catch (err) {
          state.members = prevMembers;
          renderPreservingUi($("#members-admin-container"), renderAdminMembersList);
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.editPartner) {
        const pn = state.partners.find((x) => x.id === btn.dataset.editPartner);
        if (pn) openPartnerDialog(pn);
        return;
      }
      if (btn.dataset.togglePartner) {
        const next = state.partners.map((x) =>
          x.id === btn.dataset.togglePartner ? { ...x, isActive: !x.isActive } : x
        );
        try {
          await savePartnersList(next, "Đã cập nhật trạng thái đối tác.");
        } catch (err) {
          toast(err.message, "error");
        }
        return;
      }
      if (btn.dataset.deletePartner) {
        const pn = state.partners.find((x) => x.id === btn.dataset.deletePartner);
        if (!pn) return;
        const ok = await openConfirmDialog({
          title: "Xóa đối tác",
          message: `Xóa đối tác “${pn.name}” khỏi danh sách?`,
          confirmLabel: "Xóa đối tác",
          danger: true,
        });
        if (!ok) return;
        try {
          await savePartnersList(
            state.partners.filter((x) => x.id !== pn.id),
            "Đã xóa đối tác."
          );
        } catch (err) {
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.toggleUser) {
        const nextActive = btn.dataset.active !== "1";
        try {
          await api(`/api/admin/users/${encodeURIComponent(btn.dataset.toggleUser)}`, {
            method: "PATCH",
            body: { is_active: nextActive },
          });
          toast(nextActive ? "Đã mở khóa tài khoản." : "Đã khóa tài khoản.");
          loadSettings();
        } catch (err) {
          toast(err.message, "error");
        }
        return;
      }
      if (btn.dataset.resetUserPw) {
        const newPw = await openConfirmDialog({
          title: "Đặt lại mật khẩu Ban Hình Ảnh",
          message: "Nhập mật khẩu mới (tối thiểu 8 ký tự). Các phiên đang mở của tài khoản này sẽ bị đăng xuất.",
          confirmLabel: "Đặt lại mật khẩu",
          inputLabel: "Mật khẩu mới",
          inputType: "password",
          inputPlaceholder: "Tối thiểu 8 ký tự",
          inputMinLength: 8,
        });
        if (!newPw || newPw.length < 8) return;
        try {
          await api(`/api/admin/users/${encodeURIComponent(btn.dataset.resetUserPw)}`, {
            method: "PATCH",
            body: { newPassword: newPw },
          });
          toast("Đã đặt lại mật khẩu tài khoản.", "success");
        } catch (err) {
          toast(err.message, "error");
        }
        return;
      }
      if (btn.dataset.deleteUser) {
        const ok = await openConfirmDialog({
          title: "Xóa tài khoản Ban Hình Ảnh",
          message: "Xóa vĩnh viễn tài khoản này khỏi hệ thống?",
          confirmLabel: "Xóa tài khoản",
          danger: true,
        });
        if (!ok) return;
        try {
          await api(`/api/admin/users/${encodeURIComponent(btn.dataset.deleteUser)}`, { method: "DELETE" });
          toast("Đã xóa tài khoản.");
          loadSettings();
        } catch (err) {
          toast(err.message, "error");
        }
        return;
      }

      if (btn.dataset.retry) {
        if (isRegistrationTab(btn.dataset.retry)) loadRegistrations();
        else switchTab(btn.dataset.retry, false);
      } else if (btn.dataset.emptyCta === "new-event") {
        openEventDialog(null);
      } else if (btn.dataset.emptyCta === "new-post") {
        openPostDialog(null);
      } else if (btn.dataset.emptyCta === "new-partner") {
        openPartnerDialog(null);
      } else if (btn.dataset.emptyCta === "new-member") {
        openMemberDialog(null);
      } else if (btn.dataset.emptyCta === "new-reflection") {
        openReflectionDialog(null);
      }
    });
  }

  async function boot() {
    initFormValidationSync();
    initDialogs();
    initPasswordToggles();
    initImageUploaders();
    initCropperControls();
    bindEvents();

    try {
      const params = new URLSearchParams(window.location.search);
      const inviteParam = params.get("invite");
      const authError = params.get("auth_error") || "";
      if (authError) {
        params.delete("auth_error");
        const cleanQs = params.toString();
        history.replaceState(null, "", `${window.location.pathname}${cleanQs ? `?${cleanQs}` : ""}`);
      }
      if (inviteParam && window.__holariseManager?.openInviteOnboarding) {
        await window.__holariseManager.openInviteOnboarding(inviteParam, (res) => {
          handleAuthenticatedUser(res.user, Boolean(res.isSoleAdmin), res);
        });
        return;
      }
      const status = await api("/api/auth/status");
      state.googleEnabled = Boolean(status.googleEnabled);
      if (status.authenticated && status.user) {
        handleAuthenticatedUser(status.user, Boolean(status.isSoleAdmin), status);
      } else if (status.ngvWorkspace && status.ngvUser) {
        enterNgvShell(status.ngvUser, status);
      } else {
        showAuthScreen({ initialized: Boolean(status.initialized), authError });
      }
    } catch (err) {
      $("#boot-loader").innerHTML = `<div class="auth-card">
        <h2 style="margin:0 0 8px;">Chưa kết nối được API CMS</h2>
        <p style="margin:0 0 16px;color:var(--ink-secondary);">${esc(err.message)}. Trang /admin cần chạy trên Cloudflare Pages có gắn D1.</p>
        <a class="btn btn--outline" href="/">← Về trang chủ</a>
      </div>`;
    }
  }

  boot();
})();
