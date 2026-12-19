(() => {
  "use strict";

  const LAYOUTS = [
    {
      id: "strip4",
      label: "4-Cut Hàn Quốc",
      slots: 4,
      width: 660,
      height: 1920,
      cols: 1,
      rows: 4,
      padX: 38,
      padTop: 42,
      padBottom: 176,
      gapX: 0,
      gapY: 22,
      sprockets: false,
    },
    {
      id: "grid2x2",
      label: "Lưới 2×2",
      slots: 4,
      width: 1200,
      height: 1500,
      cols: 2,
      rows: 2,
      padX: 46,
      padTop: 48,
      padBottom: 190,
      gapX: 24,
      gapY: 24,
      sprockets: false,
    },
    {
      id: "strip3",
      label: "Phim 35mm (3 ảnh)",
      slots: 3,
      width: 680,
      height: 1600,
      cols: 1,
      rows: 3,
      padX: 64,
      padTop: 44,
      padBottom: 168,
      gapX: 0,
      gapY: 26,
      sprockets: true,
    },
    {
      id: "polaroid",
      label: "Polaroid",
      slots: 1,
      width: 1080,
      height: 1320,
      cols: 1,
      rows: 1,
      padX: 60,
      padTop: 60,
      padBottom: 240,
      gapX: 0,
      gapY: 0,
      sprockets: false,
    },
  ];

  const THEMES = [
    { id: "cream", label: "Kem sữa", bg: "#fbfaf6", ink: "#18221e", sub: "rgba(24,34,30,0.56)", slotBg: "#eceae2", swatch: "#fbfaf6", dark: false },
    { id: "noir", label: "Đen nhám", bg: "#131615", ink: "#f2f5f3", sub: "rgba(242,245,243,0.58)", slotBg: "#1e2321", swatch: "#131615", dark: true },
    { id: "forest", label: "Rừng Hòa Lạc", bg: "#143d2e", ink: "#f6f2e9", sub: "rgba(246,242,233,0.65)", slotBg: "#1d4f3d", swatch: "#143d2e", dark: true },
    { id: "blush", label: "Hồng phấn", bg: "#f8e4e8", ink: "#4a202c", sub: "rgba(74,32,44,0.58)", slotBg: "#eed2d8", swatch: "#f8e4e8", dark: false },
    { id: "matcha", label: "Xanh bơ", bg: "#e4eee7", ink: "#1b3a2b", sub: "rgba(27,58,43,0.58)", slotBg: "#d2e2d7", swatch: "#e4eee7", dark: false },
    { id: "vintage", label: "Be phim", bg: "#efe6d5", ink: "#3d2f1e", sub: "rgba(61,47,30,0.58)", slotBg: "#e3d6be", swatch: "#efe6d5", dark: false },
    { id: "midnight", label: "Xanh đêm", bg: "#182236", ink: "#edf2fb", sub: "rgba(237,242,251,0.58)", slotBg: "#23314d", swatch: "#182236", dark: true },
    { id: "butter", label: "Vàng nắng", bg: "#f7edd4", ink: "#3d3012", sub: "rgba(61,48,18,0.58)", slotBg: "#ebe0c0", swatch: "#f7edd4", dark: false },
  ];

  const FILTER_IDS = [
    "none",
    "portra_400",
    "classic_cuban",
    "kodak_2383",
    "nostalgic_neg",
    "cinestill_800t",
    "promist_dream",
    "holalac_dawn",
    "ilford_hp5",
  ];

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function formatDateStamp(date = new Date()) {
    const dd = String(date.getDate()).padStart(2, "0");
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const yyyy = date.getFullYear();
    return `${dd}.${mm}.${yyyy}`;
  }

  function loadImageFromUrl(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Không tải được ảnh vào Photobooth."));
      img.src = url;
    });
  }

  function createPhotobooth({ dialogEl, loadPhoto }) {
    const $ = (sel) => dialogEl.querySelector(sel);
    const previewCanvas = $("#pb-preview");
    const cameraBoxEl = $("#pb-camera-box");
    const videoEl = $("#pb-video");
    const countdownEl = $("#pb-countdown");
    const flashEl = $("#pb-flash");
    const slotBadgeEl = $("#pb-slot-badge");
    const statusNoteEl = $("#pb-status-note");
    const alertEl = $("#pb-alert");
    const layoutsEl = $("#pb-layouts");
    const slotsBarEl = $("#pb-slots-bar");
    const albumPickerEl = $("#pb-album-picker");
    const themesEl = $("#pb-themes");
    const filtersEl = $("#pb-filters");
    const captionInp = $("#pb-caption");
    const dateChk = $("#pb-opt-date");
    const logoChk = $("#pb-opt-logo");
    const roundedChk = $("#pb-opt-rounded");
    const cameraToggleBtn = $("#pb-camera-toggle");
    const cameraLabelEl = $("#pb-camera-label");
    const randomBtn = $("#pb-random-fill");
    const mirrorBtn = $("#pb-mirror-btn");
    const snapAutoBtn = $("#pb-snap-auto");
    const snapOneBtn = $("#pb-snap-one");
    const downloadBtn = $("#pb-download-btn");
    const shareBtn = $("#pb-share-btn");

    const studioApi = () => window.HolaPhotoStudio || null;

    let albumPhotos = [];
    let logoImg = null;
    let stream = null;
    let shooting = false;
    let rafId = 0;

    const st = {
      layoutId: "strip4",
      themeId: "cream",
      presetId: "portra_400",
      caption: "HolaRise · Cộng đồng Thanh niên Hoà Lạc",
      showDate: true,
      showLogo: true,
      rounded: true,
      mirror: true,
      cameraOn: false,
      activeSlot: 0,
      slots: [null, null, null, null], // Array of { img, thumbUrl, label }
    };

    function getLayout() {
      return LAYOUTS.find((l) => l.id === st.layoutId) || LAYOUTS[0];
    }

    function getTheme() {
      return THEMES.find((t) => t.id === st.themeId) || THEMES[0];
    }

    function setAlert(msg) {
      if (!alertEl) return;
      alertEl.textContent = msg || "";
      alertEl.hidden = !msg;
    }

    function getFilledCount() {
      const n = getLayout().slots;
      let count = 0;
      for (let i = 0; i < n; i++) if (st.slots[i]?.img) count++;
      return count;
    }

    function findNextEmptySlot() {
      const n = getLayout().slots;
      if (!st.slots[st.activeSlot]?.img) return st.activeSlot;
      for (let i = 0; i < n; i++) if (!st.slots[i]?.img) return i;
      return st.activeSlot % n;
    }

    function stopCamera() {
      shooting = false;
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
      if (videoEl) videoEl.srcObject = null;
      st.cameraOn = false;
      if (cameraBoxEl) cameraBoxEl.hidden = true;
      if (countdownEl) countdownEl.hidden = true;
      if (cameraToggleBtn) {
        cameraToggleBtn.setAttribute("aria-pressed", "false");
        cameraToggleBtn.classList.remove("is-active");
      }
      if (cameraLabelEl) cameraLabelEl.textContent = "Chụp Camera";
    }

    async function startCamera() {
      setAlert("");
      if (!navigator.mediaDevices?.getUserMedia) {
        setAlert("Trình duyệt này không hỗ trợ mở Camera. Bạn có thể chọn ảnh từ Album hoặc từ máy.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false,
        });
        videoEl.srcObject = stream;
        await videoEl.play();
        st.cameraOn = true;
        if (cameraBoxEl) cameraBoxEl.hidden = false;
        videoEl.classList.toggle("is-mirrored", st.mirror);
        if (cameraToggleBtn) {
          cameraToggleBtn.setAttribute("aria-pressed", "true");
          cameraToggleBtn.classList.add("is-active");
        }
        if (cameraLabelEl) cameraLabelEl.textContent = "Tắt Camera";
      } catch {
        setAlert("Chưa cấp quyền Camera hoặc không tìm thấy máy ảnh.");
        stopCamera();
      }
    }

    function triggerFlash() {
      if (!flashEl) return;
      flashEl.classList.remove("is-flashing");
      void flashEl.offsetWidth;
      flashEl.classList.add("is-flashing");
    }

    function captureVideoFrame() {
      if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) return null;
      const c = document.createElement("canvas");
      c.width = videoEl.videoWidth;
      c.height = videoEl.videoHeight;
      const ctx = c.getContext("2d");
      if (st.mirror) {
        ctx.translate(c.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(videoEl, 0, 0, c.width, c.height);
      triggerFlash();
      return { img: c, thumbUrl: c.toDataURL("image/jpeg", 0.72), label: "Camera" };
    }

    async function runCountdown(seconds = 3) {
      if (!countdownEl) return;
      countdownEl.hidden = false;
      for (let s = seconds; s >= 1; s--) {
        if (!st.cameraOn) break;
        countdownEl.textContent = String(s);
        await new Promise((r) => setTimeout(r, 780));
      }
      countdownEl.hidden = true;
    }

    async function shootOne() {
      if (!st.cameraOn || shooting) return;
      shooting = true;
      await runCountdown(3);
      if (st.cameraOn) {
        const snap = captureVideoFrame();
        if (snap) {
          const idx = findNextEmptySlot();
          st.slots[idx] = snap;
          st.activeSlot = (idx + 1) % getLayout().slots;
          syncUI();
          scheduleRender();
        }
      }
      shooting = false;
    }

    async function shootSequence() {
      if (!st.cameraOn || shooting) return;
      shooting = true;
      const total = getLayout().slots;
      st.activeSlot = 0;
      for (let i = 0; i < total; i++) {
        if (!st.cameraOn) break;
        await runCountdown(3);
        if (!st.cameraOn) break;
        const snap = captureVideoFrame();
        if (snap) {
          st.slots[i] = snap;
          st.activeSlot = Math.min(total - 1, i + 1);
          syncUI();
          scheduleRender();
        }
        if (i < total - 1) await new Promise((r) => setTimeout(r, 420));
      }
      shooting = false;
      if (getFilledCount() === total) stopCamera();
    }

    /**
     * Render the full-resolution Photobooth strip/grid canvas with GPU WebGL2 film grading.
     */
    function renderStripCanvas(targetCanvas, scale = 1) {
      const layout = getLayout();
      const theme = getTheme();
      const W = Math.round(layout.width * scale);
      const H = Math.round(layout.height * scale);
      targetCanvas.width = W;
      targetCanvas.height = H;
      const ctx = targetCanvas.getContext("2d");

      // 1. Frame background
      ctx.fillStyle = theme.bg;
      ctx.fillRect(0, 0, W, H);

      // Subtle paper grain / hairline edge
      ctx.strokeStyle = theme.dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)";
      ctx.lineWidth = Math.max(1, Math.round(2 * scale));
      ctx.strokeRect(1, 1, W - 2, H - 2);

      // Optional 35mm film sprocket holes on left & right rails
      if (layout.sprockets) {
        const holeW = Math.round(18 * scale);
        const holeH = Math.round(26 * scale);
        const step = Math.round(52 * scale);
        ctx.fillStyle = theme.dark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.14)";
        for (let y = Math.round(26 * scale); y < H - Math.round(26 * scale); y += step) {
          drawRoundedRectPath(ctx, Math.round(18 * scale), y, holeW, holeH, Math.round(5 * scale));
          ctx.fill();
          drawRoundedRectPath(ctx, W - Math.round(18 * scale) - holeW, y, holeW, holeH, Math.round(5 * scale));
          ctx.fill();
        }
      }

      // 2. Compute photo slot geometry
      const padX = Math.round(layout.padX * scale);
      const padTop = Math.round(layout.padTop * scale);
      const padBottom = Math.round(layout.padBottom * scale);
      const gapX = Math.round(layout.gapX * scale);
      const gapY = Math.round(layout.gapY * scale);
      const availW = W - padX * 2 - gapX * (layout.cols - 1);
      const availH = H - padTop - padBottom - gapY * (layout.rows - 1);
      const slotW = Math.round(availW / layout.cols);
      const slotH = Math.round(availH / layout.rows);
      const cornerR = st.rounded ? Math.round(14 * scale) : 0;

      const api = studioApi();
      const gradeParams =
        api && st.presetId !== "none"
          ? api.computeEffectiveParams({
              ...api.createDefaultState(),
              preset: st.presetId,
              presetStrength: 88,
            })
          : null;

      // Scratch canvas for per-slot WebGL2 grading
      const slotCanvas = document.createElement("canvas");
      slotCanvas.width = slotW;
      slotCanvas.height = slotH;
      const sctx = slotCanvas.getContext("2d");

      for (let i = 0; i < layout.slots; i++) {
        const col = i % layout.cols;
        const row = Math.floor(i / layout.cols);
        const x = padX + col * (slotW + gapX);
        const y = padTop + row * (slotH + gapY);
        const slot = st.slots[i];

        ctx.save();
        if (cornerR > 0) {
          drawRoundedRectPath(ctx, x, y, slotW, slotH, cornerR);
          ctx.clip();
        }

        if (slot?.img) {
          const src = slot.img;
          const sw = src.naturalWidth || src.width || 1;
          const sh = src.naturalHeight || src.height || 1;
          const cover = Math.max(slotW / sw, slotH / sh);
          const dw = sw * cover;
          const dh = sh * cover;

          sctx.clearRect(0, 0, slotW, slotH);
          sctx.imageSmoothingEnabled = true;
          sctx.imageSmoothingQuality = "high";
          sctx.drawImage(src, (slotW - dw) / 2, (slotH - dh) / 2, dw, dh);

          if (gradeParams && api?.applyColorGrading) {
            api.applyColorGrading(slotCanvas, sctx, gradeParams);
          }
          ctx.drawImage(slotCanvas, x, y, slotW, slotH);
        } else {
          ctx.fillStyle = theme.slotBg;
          ctx.fillRect(x, y, slotW, slotH);
          // Empty slot indicator
          ctx.fillStyle = theme.sub;
          ctx.font = `600 ${Math.round(24 * scale)}px "Be Vietnam Pro", system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(`Ô ảnh ${i + 1}`, x + slotW / 2, y + slotH / 2);
        }
        ctx.restore();
      }

      // 3. Editorial Photobooth Footer (Logo + Caption + Film Date Stamp)
      const footerTop = H - padBottom;
      const footerCenterY = footerTop + Math.round(padBottom * 0.5);
      const caption = String(st.caption || "").trim();

      if (st.showLogo && logoImg && logoImg.naturalWidth > 0) {
        const targetH = Math.round((layout.id === "grid2x2" ? 44 : 36) * scale);
        const targetW = Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * targetH);
        const logoY = caption
          ? footerTop + Math.round(padBottom * 0.22)
          : footerCenterY - Math.round(targetH / 2);
        ctx.save();
        if (theme.dark) ctx.filter = "brightness(1.85) contrast(1.05)";
        ctx.drawImage(logoImg, Math.round((W - targetW) / 2), logoY, targetW, targetH);
        ctx.restore();
      }

      if (caption) {
        ctx.save();
        ctx.fillStyle = theme.ink;
        ctx.font = `600 ${Math.round((layout.id === "grid2x2" ? 30 : 24) * scale)}px "Be Vietnam Pro", system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const capY = st.showLogo
          ? footerTop + Math.round(padBottom * 0.62)
          : footerTop + Math.round(padBottom * 0.44);
        ctx.fillText(caption, W / 2, capY, W - padX * 2);
        ctx.restore();
      }

      if (st.showDate) {
        ctx.save();
        ctx.fillStyle = theme.sub;
        ctx.font = `600 ${Math.round((layout.id === "grid2x2" ? 20 : 17) * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(formatDateStamp(), W / 2, H - Math.round(padBottom * 0.17));
        ctx.restore();
      }
    }

    function scheduleRender() {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (!previewCanvas) return;
        renderStripCanvas(previewCanvas, 0.5);
      });
    }

    function syncUI() {
      const layout = getLayout();
      const filled = getFilledCount();
      if (slotBadgeEl) slotBadgeEl.textContent = `${filled} / ${layout.slots} ảnh`;
      if (downloadBtn) downloadBtn.disabled = filled === 0;
      if (shareBtn) shareBtn.hidden = filled === 0 || !navigator.share;
      if (randomBtn) randomBtn.hidden = albumPhotos.length === 0;
      if (statusNoteEl) {
        statusNoteEl.textContent =
          filled === layout.slots
            ? "Đã đủ ảnh — sẵn sàng tải dải Photobooth sắc nét"
            : `Còn thiếu ${layout.slots - filled} ô ảnh — chạm ảnh trong album hoặc bật Camera`;
      }

      layoutsEl?.querySelectorAll("[data-pb-layout]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.getAttribute("data-pb-layout") === st.layoutId);
      });
      themesEl?.querySelectorAll("[data-pb-theme]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.getAttribute("data-pb-theme") === st.themeId);
      });
      filtersEl?.querySelectorAll("[data-pb-filter]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.getAttribute("data-pb-filter") === st.presetId);
      });

      if (slotsBarEl) {
        slotsBarEl.innerHTML = Array.from({ length: layout.slots }, (_, idx) => {
          const item = st.slots[idx];
          const active = idx === st.activeSlot ? " is-active" : "";
          const thumb = item?.thumbUrl
            ? `<img src="${item.thumbUrl}" alt="Ô ${idx + 1}">`
            : `<span>${idx + 1}</span>`;
          const clearBtn = item?.img
            ? `<span class="pb-slot-del" data-pb-del="${idx}" title="Xóa ô ${idx + 1}">×</span>`
            : "";
          return `<button type="button" class="pb-slot-pill${active}" data-pb-slot="${idx}">${thumb}${clearBtn}</button>`;
        }).join("");
      }
    }

    function renderAlbumPicker() {
      if (!albumPickerEl) return;
      if (!albumPhotos.length) {
        albumPickerEl.innerHTML = `<div class="pb-picker-empty">Mở một Album để chọn nhanh ảnh có sẵn, hoặc bấm <strong>Chụp Camera</strong> / <strong>+ Từ máy</strong>.</div>`;
        return;
      }
      albumPickerEl.innerHTML = albumPhotos
        .slice(0, 60)
        .map(
          (p) =>
            `<button type="button" class="pb-pick-thumb" data-pb-photo-id="${p.id}" title="${(p.caption || "Chọn ảnh").replace(/"/g, "&quot;")}">` +
            `<img src="${p.displayUrl || p.url}" alt="" loading="lazy">` +
            `</button>`
        )
        .join("");
    }

    function buildStaticControls() {
      if (layoutsEl && !layoutsEl.childElementCount) {
        layoutsEl.innerHTML = LAYOUTS.map(
          (l) => `<button type="button" class="studio-chip" data-pb-layout="${l.id}">${l.label}</button>`
        ).join("");
      }
      if (themesEl && !themesEl.childElementCount) {
        themesEl.innerHTML = THEMES.map(
          (t) =>
            `<button type="button" class="pb-theme-btn" data-pb-theme="${t.id}" title="${t.label}">` +
            `<span class="pb-theme-swatch" style="background:${t.swatch}"></span>` +
            `<span>${t.label}</span></button>`
        ).join("");
      }
      if (filtersEl && !filtersEl.childElementCount) {
        const presets = studioApi()?.PRESETS || [];
        filtersEl.innerHTML = FILTER_IDS.map((id) => {
          const def = presets.find((p) => p.id === id);
          const label = def ? def.label : id;
          return `<button type="button" class="studio-chip" data-pb-filter="${id}">${label}</button>`;
        }).join("");
      }
    }

    async function addPhotoToActiveSlot(photo) {
      setAlert("");
      const idx = findNextEmptySlot();
      try {
        const img = typeof loadPhoto === "function"
          ? await loadPhoto(photo)
          : await loadImageFromUrl(photo.displayUrl || photo.url);
        st.slots[idx] = { img, thumbUrl: photo.displayUrl || photo.url, label: photo.caption || "" };
        st.activeSlot = (idx + 1) % getLayout().slots;
        syncUI();
        scheduleRender();
      } catch (err) {
        setAlert(err?.message || "Không mở được ảnh này vào Photobooth.");
      }
    }

    async function fillRandomFromAlbum() {
      if (!albumPhotos.length) return;
      setAlert("");
      const total = getLayout().slots;
      const pool = [...albumPhotos].sort(() => Math.random() - 0.5).slice(0, total);
      for (let i = 0; i < pool.length; i++) {
        try {
          const p = pool[i];
          const img = typeof loadPhoto === "function"
            ? await loadPhoto(p)
            : await loadImageFromUrl(p.displayUrl || p.url);
          st.slots[i] = { img, thumbUrl: p.displayUrl || p.url, label: p.caption || "" };
        } catch {
          // Skip unloadable item
        }
      }
      syncUI();
      scheduleRender();
    }

    async function exportBlob() {
      const out = document.createElement("canvas");
      renderStripCanvas(out, 1);
      const blob = await new Promise((resolve) => out.toBlob(resolve, "image/png", 0.96));
      if (!blob?.size) throw new Error("Không xuất được ảnh Photobooth.");
      return blob;
    }

    function bindEvents() {
      buildStaticControls();

      dialogEl.addEventListener("close", stopCamera);

      cameraToggleBtn?.addEventListener("click", () => {
        if (st.cameraOn) stopCamera();
        else startCamera();
      });

      mirrorBtn?.addEventListener("click", () => {
        st.mirror = !st.mirror;
        mirrorBtn.setAttribute("aria-pressed", String(st.mirror));
        videoEl?.classList.toggle("is-mirrored", st.mirror);
      });

      snapOneBtn?.addEventListener("click", shootOne);
      snapAutoBtn?.addEventListener("click", shootSequence);
      randomBtn?.addEventListener("click", fillRandomFromAlbum);

      $("#pb-clear-slots")?.addEventListener("click", () => {
        st.slots = [null, null, null, null];
        st.activeSlot = 0;
        syncUI();
        scheduleRender();
      });

      $("#pb-file-input")?.addEventListener("change", async (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = "";
        for (const file of files) {
          const objUrl = URL.createObjectURL(file);
          try {
            const img = await loadImageFromUrl(objUrl);
            const idx = findNextEmptySlot();
            st.slots[idx] = { img, thumbUrl: objUrl, label: file.name };
            st.activeSlot = (idx + 1) % getLayout().slots;
          } catch {
            URL.revokeObjectURL(objUrl);
          }
        }
        syncUI();
        scheduleRender();
      });

      dialogEl.addEventListener("click", (e) => {
        const del = e.target.closest("[data-pb-del]");
        if (del) {
          e.stopPropagation();
          const idx = Number(del.getAttribute("data-pb-del"));
          st.slots[idx] = null;
          st.activeSlot = idx;
          syncUI();
          scheduleRender();
          return;
        }
        const slotBtn = e.target.closest("[data-pb-slot]");
        if (slotBtn) {
          st.activeSlot = Number(slotBtn.getAttribute("data-pb-slot")) || 0;
          syncUI();
          return;
        }
        const layBtn = e.target.closest("[data-pb-layout]");
        if (layBtn) {
          st.layoutId = layBtn.getAttribute("data-pb-layout") || "strip4";
          st.activeSlot = Math.min(st.activeSlot, getLayout().slots - 1);
          syncUI();
          scheduleRender();
          return;
        }
        const themeBtn = e.target.closest("[data-pb-theme]");
        if (themeBtn) {
          st.themeId = themeBtn.getAttribute("data-pb-theme") || "cream";
          syncUI();
          scheduleRender();
          return;
        }
        const fltBtn = e.target.closest("[data-pb-filter]");
        if (fltBtn) {
          st.presetId = fltBtn.getAttribute("data-pb-filter") || "none";
          syncUI();
          scheduleRender();
          return;
        }
        const pickBtn = e.target.closest("[data-pb-photo-id]");
        if (pickBtn) {
          const pid = pickBtn.getAttribute("data-pb-photo-id");
          const photo = albumPhotos.find((p) => p.id === pid);
          if (photo) addPhotoToActiveSlot(photo);
        }
      });

      captionInp?.addEventListener("input", () => {
        st.caption = captionInp.value;
        scheduleRender();
      });
      dateChk?.addEventListener("change", () => {
        st.showDate = Boolean(dateChk.checked);
        scheduleRender();
      });
      logoChk?.addEventListener("change", () => {
        st.showLogo = Boolean(logoChk.checked);
        scheduleRender();
      });
      roundedChk?.addEventListener("change", () => {
        st.rounded = Boolean(roundedChk.checked);
        scheduleRender();
      });

      downloadBtn?.addEventListener("click", async () => {
        setAlert("");
        try {
          const blob = await exportBlob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `holarise-photobooth-${st.layoutId}.png`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1500);
        } catch (err) {
          setAlert(err?.message || "Chưa thể tải dải ảnh.");
        }
      });

      shareBtn?.addEventListener("click", async () => {
        setAlert("");
        try {
          const blob = await exportBlob();
          const file = new File([blob], `holarise-photobooth-${st.layoutId}.png`, { type: "image/png" });
          await navigator.share({ files: [file], title: st.caption || "HolaRise Photobooth" });
        } catch (err) {
          if (err?.name !== "AbortError") setAlert("Không thể chia sẻ trực tiếp, hãy dùng nút Tải dải ảnh PNG.");
        }
      });
    }

    bindEvents();

    return {
      async open({ photos = [], albumTitle = "" } = {}) {
        albumPhotos = photos.filter((p) => p.mediaType !== "video");
        logoImg = await studioApi()?.loadLogoImage?.();
        st.caption = albumTitle ? albumTitle.slice(0, 60) : "HolaRise · Cộng đồng Thanh niên Hoà Lạc";
        if (captionInp) captionInp.value = st.caption;
        setAlert("");
        renderAlbumPicker();
        syncUI();
        if (!dialogEl.open) dialogEl.showModal();
        scheduleRender();
      },
    };
  }

  window.HolaPhotobooth = { createPhotobooth, LAYOUTS, THEMES };
})();
