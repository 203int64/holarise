(() => {
  "use strict";

  const PRESETS = [
    { id: "none", label: "Gốc", brightness: 0, contrast: 0, saturation: 0, warmth: 0, vignette: 0, mono: false, swatch: "linear-gradient(135deg,#cbd5e1,#64748b)" },
    { id: "warm_film", label: "Phim ấm", brightness: 4, contrast: 6, saturation: 8, warmth: 16, vignette: 12, mono: false, swatch: "linear-gradient(135deg,#f59e0b,#92400e)" },
    { id: "natural_clean", label: "Sáng trong", brightness: 7, contrast: 8, saturation: 6, warmth: -3, vignette: 0, mono: false, swatch: "linear-gradient(135deg,#e0f2fe,#38bdf8)" },
    { id: "cinematic_deep", label: "Điện ảnh", brightness: -4, contrast: 18, saturation: -10, warmth: 6, vignette: 24, mono: false, swatch: "linear-gradient(135deg,#1e3a34,#0f172a)" },
    { id: "golden_hour", label: "Nắng chiều", brightness: 6, contrast: 10, saturation: 14, warmth: 24, vignette: 10, mono: false, swatch: "linear-gradient(135deg,#fb923c,#b45309)" },
    { id: "forest_moss", label: "Xanh rừng", brightness: 2, contrast: 12, saturation: -4, warmth: -14, vignette: 14, mono: false, swatch: "linear-gradient(135deg,#34d399,#064e3b)" },
    { id: "mono_doc", label: "Đen trắng", brightness: 2, contrast: 16, saturation: -100, warmth: 0, vignette: 18, mono: true, swatch: "linear-gradient(135deg,#f8fafc,#18181b)" },
  ];

  const ASPECTS = [
    { id: "free", label: "Tự do", ratio: 0 },
    { id: "original", label: "Theo ảnh", ratio: -1 },
    { id: "1", label: "1:1", ratio: 1 },
    { id: "0.8", label: "4:5", ratio: 0.8 },
    { id: "1.5", label: "3:2", ratio: 1.5 },
    { id: "1.7777777777777777", label: "16:9", ratio: 16 / 9 },
    { id: "0.5625", label: "9:16", ratio: 9 / 16 },
  ];

  const MIN_CROP = 0.08;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function createDefaultState() {
    return {
      rotate90: 0,
      straighten: 0,
      flipH: false,
      flipV: false,
      aspect: "free",
      crop: { x: 0, y: 0, w: 1, h: 1 },
      preset: "none",
      brightness: 0,
      contrast: 0,
      saturation: 0,
      warmth: 0,
      vignette: 0,
      showLogo: false,
      slogan: "",
      compare: false,
      comparePos: 0.5,
      tab: "crop",
    };
  }

  function getOrientedSize(img, rotate90) {
    const natW = img.naturalWidth || img.width || 1;
    const natH = img.naturalHeight || img.height || 1;
    const quarter = ((rotate90 % 360) + 360) % 360 === 90 || ((rotate90 % 360) + 360) % 360 === 270;
    return quarter ? { w: natH, h: natW } : { w: natW, h: natH };
  }

  function getStraightenScale(w, h, deg) {
    const rad = Math.abs((deg * Math.PI) / 180);
    if (rad < 0.0001) return 1;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return Math.max((w * cos + h * sin) / w, (h * cos + w * sin) / h);
  }

  function getPresetDef(id) {
    return PRESETS.find((p) => p.id === id) || PRESETS[0];
  }

  function effectiveColor(st) {
    const p = getPresetDef(st.preset);
    return {
      brightness: clamp(p.brightness + st.brightness, -60, 60),
      contrast: clamp(p.contrast + st.contrast, -60, 60),
      saturation: p.mono ? -100 : clamp(p.saturation + st.saturation, -100, 80),
      warmth: p.mono ? 0 : clamp(p.warmth + st.warmth, -60, 60),
      vignette: clamp(p.vignette + st.vignette, 0, 80),
    };
  }

  function applyColorPixels(ctx, w, h, col) {
    if (
      col.brightness === 0 &&
      col.contrast === 0 &&
      col.saturation === 0 &&
      col.warmth === 0 &&
      col.vignette === 0
    ) {
      return;
    }
    if (col.brightness !== 0 || col.contrast !== 0 || col.saturation !== 0 || col.warmth !== 0) {
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      const gain = (1 + col.brightness / 100) * (1 + col.contrast / 100);
      const offset = (-128 * col.contrast) / 100;
      const sat = 1 + col.saturation / 100;
      const warmR = 1 + col.warmth * 0.0045;
      const warmG = 1 + col.warmth * 0.001;
      const warmB = 1 - col.warmth * 0.0048;

      for (let i = 0; i < d.length; i += 4) {
        const r0 = d[i];
        const g0 = d[i + 1];
        const b0 = d[i + 2];
        const luma = 0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0;
        let r = gain * (luma + sat * (r0 - luma)) + offset;
        let g = gain * (luma + sat * (g0 - luma)) + offset;
        let b = gain * (luma + sat * (b0 - luma)) + offset;
        d[i] = r * warmR;
        d[i + 1] = g * warmG;
        d[i + 2] = b * warmB;
      }
      ctx.putImageData(imgData, 0, 0);
    }

    if (col.vignette > 0) {
      const cx = w / 2;
      const cy = h / 2;
      const outer = Math.hypot(cx, cy);
      const inner = outer * 0.45;
      const alpha = (col.vignette / 100) * 0.72;
      const grad = ctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, `rgba(8,12,10,${alpha.toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }
  }

  let cachedLogoPromise = null;
  function loadLogoImage() {
    if (!cachedLogoPromise) {
      cachedLogoPromise = new Promise((resolve) => {
        const el = new Image();
        el.crossOrigin = "anonymous";
        el.onload = () => resolve(el);
        el.onerror = () => resolve(null);
        el.src = "/assets/images/logo-holarise.png";
      });
    }
    return cachedLogoPromise;
  }

  function drawBrandOverlay(ctx, w, h, { showLogo, slogan, logoImg }) {
    const cleanSlogan = String(slogan || "").trim();
    if (!showLogo && !cleanSlogan) return;
    const shortEdge = Math.min(w, h);
    const padX = Math.round(w * 0.032);
    const padY = Math.round(h * 0.03);
    const scrimH = Math.round(Math.max(h * 0.14, shortEdge * 0.13));
    const grad = ctx.createLinearGradient(0, h - scrimH, 0, h);
    grad.addColorStop(0, "rgba(11, 17, 15, 0)");
    grad.addColorStop(1, "rgba(11, 17, 15, 0.62)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, h - scrimH, w, scrimH);

    let logoW = 0;
    if (showLogo && logoImg && logoImg.naturalWidth > 0) {
      const targetH = Math.max(18, Math.round(shortEdge * 0.048));
      const targetW = Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * targetH);
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
      ctx.shadowBlur = Math.max(4, Math.round(targetH * 0.2));
      ctx.drawImage(logoImg, padX, h - padY - targetH, targetW, targetH);
      ctx.restore();
      logoW = targetW;
    }

    if (cleanSlogan) {
      const fontSize = Math.max(12, Math.round(shortEdge * 0.025));
      ctx.save();
      ctx.font = `600 ${fontSize}px "Be Vietnam Pro", system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
      ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
      ctx.shadowBlur = Math.max(4, Math.round(fontSize * 0.35));
      ctx.textBaseline = "bottom";
      const maxTextW = Math.max(100, w - padX * 2 - (logoW ? logoW + Math.round(w * 0.03) : 0));
      ctx.textAlign = showLogo ? "right" : "left";
      const textX = showLogo ? w - padX : padX;
      ctx.fillText(cleanSlogan, textX, h - padY - Math.round(fontSize * 0.12), maxTextW);
      ctx.restore();
    }
  }

  function drawTransformedSource(ctx, img, st, outW, outH) {
    const oriented = getOrientedSize(img, st.rotate90);
    const scaleX = outW / oriented.w;
    const scaleY = outH / oriented.h;
    const baseScale = Math.min(scaleX, scaleY);
    const strScale = getStraightenScale(oriented.w, oriented.h, st.straighten);
    const totalScale = baseScale * strScale;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.translate(outW / 2, outH / 2);
    ctx.rotate(((st.rotate90 + st.straighten) * Math.PI) / 180);
    ctx.scale(st.flipH ? -totalScale : totalScale, st.flipV ? -totalScale : totalScale);
    ctx.drawImage(img, -(img.naturalWidth || img.width) / 2, -(img.naturalHeight || img.height) / 2);
    ctx.restore();
  }

  function createStudio({ dialogEl, onOpenAi }) {
    const $ = (sel) => dialogEl.querySelector(sel);
    const stageEl = $("#studio-stage");
    const canvas = $("#photo-adjust-preview");
    const origCanvas = document.createElement("canvas");
    const cropBoxEl = $("#studio-crop-box");
    const compareLineEl = $("#studio-compare-line");
    const dimBadgeEl = $("#studio-dim-badge");
    const loadingEl = $("#photo-adjust-loading");
    const controlsEl = $("#photo-adjust-controls");
    const presetStripEl = $("#studio-presets");
    const aspectStripEl = $("#studio-aspects");

    let img = null;
    let logoImg = null;
    let st = createDefaultState();
    let rafId = 0;
    let drag = null;
    let displayRect = { w: 1, h: 1 };

    function getTargetAspectRatio() {
      if (!img) return 0;
      const spec = ASPECTS.find((a) => a.id === st.aspect);
      if (!spec || spec.ratio === 0) return 0;
      if (spec.ratio === -1) {
        const o = getOrientedSize(img, st.rotate90);
        return o.w / o.h;
      }
      return spec.ratio;
    }

    function fitCropToAspect(aspectRatio) {
      if (!img || !aspectRatio) return;
      const o = getOrientedSize(img, st.rotate90);
      const imgRatio = o.w / o.h;
      // In normalized coords, visual aspect of (w, h) is (w * o.w) / (h * o.h) = (w / h) * imgRatio
      const normRatio = aspectRatio / imgRatio;
      const cx = st.crop.x + st.crop.w / 2;
      const cy = st.crop.y + st.crop.h / 2;
      let w = st.crop.w;
      let h = w / normRatio;
      if (h > 1) {
        h = 1;
        w = h * normRatio;
      }
      if (w > 1) {
        w = 1;
        h = w / normRatio;
      }
      w = clamp(w, MIN_CROP, 1);
      h = clamp(h, MIN_CROP, 1);
      const x = clamp(cx - w / 2, 0, 1 - w);
      const y = clamp(cy - h / 2, 0, 1 - h);
      st.crop = { x, y, w, h };
    }

    function updateCropBoxDom() {
      if (!cropBoxEl) return;
      const showCrop = Boolean(img) && st.tab === "crop" && !st.compare;
      cropBoxEl.hidden = !showCrop;
      if (!showCrop) return;
      const rect = canvas.getBoundingClientRect();
      const stageRect = stageEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      displayRect = { w: rect.width, h: rect.height };
      const left = rect.left - stageRect.left + st.crop.x * rect.width;
      const top = rect.top - stageRect.top + st.crop.y * rect.height;
      cropBoxEl.style.left = `${left}px`;
      cropBoxEl.style.top = `${top}px`;
      cropBoxEl.style.width = `${st.crop.w * rect.width}px`;
      cropBoxEl.style.height = `${st.crop.h * rect.height}px`;
    }

    function updateCompareDom() {
      if (!compareLineEl) return;
      const showCmp = Boolean(img) && st.compare;
      compareLineEl.hidden = !showCmp;
      if (!showCmp) return;
      const rect = canvas.getBoundingClientRect();
      const stageRect = stageEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      compareLineEl.style.left = `${rect.left - stageRect.left + st.comparePos * rect.width}px`;
      compareLineEl.style.top = `${rect.top - stageRect.top}px`;
      compareLineEl.style.height = `${rect.height}px`;
    }

    function updateDimBadge() {
      if (!dimBadgeEl || !img) return;
      const o = getOrientedSize(img, st.rotate90);
      const rawW = Math.max(1, Math.round(o.w * st.crop.w));
      const rawH = Math.max(1, Math.round(o.h * st.crop.h));
      const scale = Math.min(1, 1280 / Math.max(rawW, rawH));
      const outW = Math.max(1, Math.round(rawW * scale));
      const outH = Math.max(1, Math.round(rawH * scale));
      dimBadgeEl.textContent = `${outW} × ${outH} px`;
      dimBadgeEl.hidden = false;
    }

    function renderFrame() {
      if (!img) return;
      const oriented = getOrientedSize(img, st.rotate90);
      const previewMax = 880;
      const isCropMode = st.tab === "crop" && !st.compare;

      if (isCropMode) {
        const scale = Math.min(1, previewMax / Math.max(oriented.w, oriented.h));
        const pw = Math.max(1, Math.round(oriented.w * scale));
        const ph = Math.max(1, Math.round(oriented.h * scale));
        canvas.width = pw;
        canvas.height = ph;
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, pw, ph);
        drawTransformedSource(ctx, img, st, pw, ph);
        applyColorPixels(ctx, pw, ph, effectiveColor(st));
        if (st.showLogo || st.slogan) {
          // Preview brand overlay inside the active crop region
          ctx.save();
          const cx = Math.round(st.crop.x * pw);
          const cy = Math.round(st.crop.y * ph);
          const cw = Math.max(1, Math.round(st.crop.w * pw));
          const ch = Math.max(1, Math.round(st.crop.h * ph));
          ctx.beginPath();
          ctx.rect(cx, cy, cw, ch);
          ctx.clip();
          ctx.translate(cx, cy);
          drawBrandOverlay(ctx, cw, ch, { showLogo: st.showLogo, slogan: st.slogan, logoImg });
          ctx.restore();
        }
      } else {
        const cropW = Math.max(1, Math.round(oriented.w * st.crop.w));
        const cropH = Math.max(1, Math.round(oriented.h * st.crop.h));
        const scale = Math.min(1, previewMax / Math.max(cropW, cropH));
        const outW = Math.max(1, Math.round(cropW * scale));
        const outH = Math.max(1, Math.round(cropH * scale));

        // Full transformed source at proportional size
        const fullW = Math.max(1, Math.round(oriented.w * scale));
        const fullH = Math.max(1, Math.round(oriented.h * scale));
        const tmp = document.createElement("canvas");
        tmp.width = fullW;
        tmp.height = fullH;
        const tctx = tmp.getContext("2d");
        drawTransformedSource(tctx, img, st, fullW, fullH);

        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext("2d");
        const sx = Math.round(st.crop.x * fullW);
        const sy = Math.round(st.crop.y * fullH);
        ctx.drawImage(tmp, sx, sy, outW, outH, 0, 0, outW, outH);

        if (st.compare) {
          // Keep original cropped copy in origCanvas
          origCanvas.width = outW;
          origCanvas.height = outH;
          origCanvas.getContext("2d").drawImage(canvas, 0, 0);
        }

        applyColorPixels(ctx, outW, outH, effectiveColor(st));
        drawBrandOverlay(ctx, outW, outH, { showLogo: st.showLogo, slogan: st.slogan, logoImg });

        if (st.compare) {
          const splitX = Math.round(outW * st.comparePos);
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, splitX, outH);
          ctx.clip();
          ctx.drawImage(origCanvas, 0, 0);
          ctx.restore();
        }
      }

      updateDimBadge();
      requestAnimationFrame(() => {
        updateCropBoxDom();
        updateCompareDom();
      });
    }

    function scheduleRender() {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(renderFrame);
    }

    function syncControlsFromState() {
      const form = $("#photo-adjust-form");
      if (!form) return;
      const setVal = (name, val, badgeSel, fmt) => {
        const el = form.elements[name];
        if (el) el.value = String(val);
        const badge = badgeSel ? $(badgeSel) : null;
        if (badge) badge.textContent = fmt ? fmt(val) : String(val);
      };
      setVal("straighten", st.straighten, "#studio-val-straighten", (v) => `${v > 0 ? "+" : ""}${v}°`);
      setVal("brightness", st.brightness, "#studio-val-brightness", (v) => `${v > 0 ? "+" : ""}${v}`);
      setVal("contrast", st.contrast, "#studio-val-contrast", (v) => `${v > 0 ? "+" : ""}${v}`);
      setVal("saturation", st.saturation, "#studio-val-saturation", (v) => `${v > 0 ? "+" : ""}${v}`);
      setVal("warmth", st.warmth, "#studio-val-warmth", (v) => `${v > 0 ? "+" : ""}${v}`);
      setVal("vignette", st.vignette, "#studio-val-vignette", (v) => `${v}%`);

      const logoChk = $("#studio-opt-logo");
      if (logoChk) logoChk.checked = Boolean(st.showLogo);
      const sloganInp = $("#studio-opt-slogan");
      if (sloganInp && sloganInp.value !== st.slogan) sloganInp.value = st.slogan;

      const cmpBtn = $("#photo-adjust-compare");
      if (cmpBtn) {
        cmpBtn.setAttribute("aria-pressed", String(st.compare));
        cmpBtn.textContent = st.compare ? "Tắt so sánh" : "So ảnh gốc";
      }

      dialogEl.querySelectorAll("[data-studio-tab]").forEach((btn) => {
        const active = btn.getAttribute("data-studio-tab") === st.tab;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", String(active));
      });
      dialogEl.querySelectorAll("[data-studio-panel]").forEach((panel) => {
        panel.hidden = panel.getAttribute("data-studio-panel") !== st.tab;
      });
      dialogEl.querySelectorAll("[data-studio-aspect]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.getAttribute("data-studio-aspect") === st.aspect);
      });
      dialogEl.querySelectorAll("[data-studio-preset]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.getAttribute("data-studio-preset") === st.preset);
      });
      const flipHBtn = $("#studio-flip-h");
      if (flipHBtn) flipHBtn.setAttribute("aria-pressed", String(st.flipH));
      const flipVBtn = $("#studio-flip-v");
      if (flipVBtn) flipVBtn.setAttribute("aria-pressed", String(st.flipV));
    }

    function buildDynamicStrips() {
      if (aspectStripEl && !aspectStripEl.childElementCount) {
        aspectStripEl.innerHTML = ASPECTS.map(
          (a) => `<button type="button" class="studio-chip" data-studio-aspect="${a.id}">${a.label}</button>`
        ).join("");
      }
      if (presetStripEl && !presetStripEl.childElementCount) {
        presetStripEl.innerHTML = PRESETS.map(
          (p) =>
            `<button type="button" class="studio-preset-btn" data-studio-preset="${p.id}">` +
            `<span class="studio-preset-dot" style="background:${p.swatch}" aria-hidden="true"></span>` +
            `<span>${p.label}</span></button>`
        ).join("");
      }
    }

    // Pointer drag for Crop Box (move + 8 handles) and Compare Divider
    function onStagePointerDown(e) {
      if (!img) return;
      const compareHandle = e.target.closest("#studio-compare-line");
      if (compareHandle && st.compare) {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        drag = { mode: "compare", rect };
        stageEl.setPointerCapture?.(e.pointerId);
        return;
      }

      const handleEl = e.target.closest("[data-crop-handle]");
      const inBox = e.target.closest("#studio-crop-box");
      if ((handleEl || inBox) && st.tab === "crop" && !st.compare) {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        drag = {
          mode: handleEl ? handleEl.getAttribute("data-crop-handle") : "move",
          startX: e.clientX,
          startY: e.clientY,
          startCrop: { ...st.crop },
          rect,
        };
        stageEl.setPointerCapture?.(e.pointerId);
      }
    }

    function onStagePointerMove(e) {
      if (!drag || !img) return;
      if (drag.mode === "compare") {
        const pct = (e.clientX - drag.rect.left) / Math.max(1, drag.rect.width);
        st.comparePos = clamp(pct, 0.05, 0.95);
        scheduleRender();
        return;
      }

      const dx = (e.clientX - drag.startX) / Math.max(1, drag.rect.width);
      const dy = (e.clientY - drag.startY) / Math.max(1, drag.rect.height);
      const c = drag.startCrop;
      let { x, y, w, h } = c;

      if (drag.mode === "move") {
        x = clamp(c.x + dx, 0, 1 - c.w);
        y = clamp(c.y + dy, 0, 1 - c.h);
        st.crop = { x, y, w: c.w, h: c.h };
        updateCropBoxDom();
        updateDimBadge();
        if (st.showLogo || st.slogan) scheduleRender();
        return;
      }

      const aspectRatio = getTargetAspectRatio();
      const o = getOrientedSize(img, st.rotate90);
      const normRatio = aspectRatio ? aspectRatio / (o.w / o.h) : 0;

      const right0 = c.x + c.w;
      const bottom0 = c.y + c.h;
      let left = c.x;
      let top = c.y;
      let right = right0;
      let bottom = bottom0;

      if (drag.mode.includes("w")) left = clamp(c.x + dx, 0, right0 - MIN_CROP);
      if (drag.mode.includes("e")) right = clamp(right0 + dx, c.x + MIN_CROP, 1);
      if (drag.mode.includes("n")) top = clamp(c.y + dy, 0, bottom0 - MIN_CROP);
      if (drag.mode.includes("s")) bottom = clamp(bottom0 + dy, c.y + MIN_CROP, 1);

      w = right - left;
      h = bottom - top;

      if (normRatio > 0) {
        const horizDominant = drag.mode === "e" || drag.mode === "w" || Math.abs(dx) >= Math.abs(dy);
        if (horizDominant) {
          h = w / normRatio;
          if (drag.mode.includes("n")) top = bottom0 - h;
          else bottom = top + h;
        } else {
          w = h * normRatio;
          if (drag.mode.includes("w")) left = right0 - w;
          else right = left + w;
        }
        // Clamp to [0..1] while preserving ratio
        if (left < 0) {
          left = 0;
          w = right - left;
          h = w / normRatio;
          if (drag.mode.includes("n")) top = bottom0 - h;
        }
        if (top < 0) {
          top = 0;
          h = bottom - top;
          w = h * normRatio;
          if (drag.mode.includes("w")) left = right0 - w;
        }
        if (left + w > 1) {
          w = 1 - left;
          h = w / normRatio;
          if (drag.mode.includes("n")) top = bottom0 - h;
        }
        if (top + h > 1) {
          h = 1 - top;
          w = h * normRatio;
          if (drag.mode.includes("w")) left = right0 - w;
        }
        if (w < MIN_CROP || h < MIN_CROP || left < -0.001 || top < -0.001) return;
      }

      st.crop = {
        x: clamp(left, 0, 1 - MIN_CROP),
        y: clamp(top, 0, 1 - MIN_CROP),
        w: clamp(w, MIN_CROP, 1),
        h: clamp(h, MIN_CROP, 1),
      };
      updateCropBoxDom();
      updateDimBadge();
      if (st.showLogo || st.slogan) scheduleRender();
    }

    function onStagePointerUp(e) {
      if (!drag) return;
      stageEl.releasePointerCapture?.(e.pointerId);
      drag = null;
      scheduleRender();
    }

    // Bind UI events once
    function bindEvents() {
      buildDynamicStrips();

      stageEl.addEventListener("pointerdown", onStagePointerDown);
      stageEl.addEventListener("pointermove", onStagePointerMove);
      stageEl.addEventListener("pointerup", onStagePointerUp);
      stageEl.addEventListener("pointercancel", onStagePointerUp);

      window.addEventListener("resize", () => {
        if (dialogEl.open && img) {
          updateCropBoxDom();
          updateCompareDom();
        }
      });

      dialogEl.addEventListener("click", (e) => {
        const tabBtn = e.target.closest("[data-studio-tab]");
        if (tabBtn) {
          st.tab = tabBtn.getAttribute("data-studio-tab") || "crop";
          st.compare = false;
          syncControlsFromState();
          scheduleRender();
          return;
        }
        const aspBtn = e.target.closest("[data-studio-aspect]");
        if (aspBtn) {
          st.aspect = aspBtn.getAttribute("data-studio-aspect") || "free";
          const ratio = getTargetAspectRatio();
          if (ratio) fitCropToAspect(ratio);
          syncControlsFromState();
          scheduleRender();
          return;
        }
        const presetBtn = e.target.closest("[data-studio-preset]");
        if (presetBtn) {
          st.preset = presetBtn.getAttribute("data-studio-preset") || "none";
          syncControlsFromState();
          scheduleRender();
          return;
        }
      });

      $("#photo-adjust-rotate")?.addEventListener("click", () => {
        st.rotate90 = (st.rotate90 + 90) % 360;
        const ratio = getTargetAspectRatio();
        if (ratio) fitCropToAspect(ratio);
        syncControlsFromState();
        scheduleRender();
      });

      $("#studio-flip-h")?.addEventListener("click", () => {
        st.flipH = !st.flipH;
        syncControlsFromState();
        scheduleRender();
      });

      $("#studio-flip-v")?.addEventListener("click", () => {
        st.flipV = !st.flipV;
        syncControlsFromState();
        scheduleRender();
      });

      $("#photo-adjust-compare")?.addEventListener("click", () => {
        st.compare = !st.compare;
        if (st.compare) st.comparePos = 0.5;
        syncControlsFromState();
        scheduleRender();
      });

      $("#photo-adjust-reset")?.addEventListener("click", () => {
        const keepTab = st.tab;
        st = createDefaultState();
        st.tab = keepTab;
        syncControlsFromState();
        scheduleRender();
      });

      $("#studio-open-ai")?.addEventListener("click", () => {
        if (typeof onOpenAi === "function") onOpenAi();
      });

      const form = $("#photo-adjust-form");
      form?.addEventListener("input", (e) => {
        const t = e.target;
        if (!t) return;
        if (t.name === "straighten") st.straighten = Number(t.value) || 0;
        else if (t.name === "brightness") st.brightness = Number(t.value) || 0;
        else if (t.name === "contrast") st.contrast = Number(t.value) || 0;
        else if (t.name === "saturation") st.saturation = Number(t.value) || 0;
        else if (t.name === "warmth") st.warmth = Number(t.value) || 0;
        else if (t.name === "vignette") st.vignette = Number(t.value) || 0;
        else if (t.id === "studio-opt-logo") st.showLogo = Boolean(t.checked);
        else if (t.id === "studio-opt-slogan") st.slogan = String(t.value || "");
        else return;
        syncControlsFromState();
        scheduleRender();
      });
    }

    bindEvents();

    return {
      async setImage(loadedImg) {
        img = loadedImg;
        st = createDefaultState();
        logoImg = await loadLogoImage();
        if (loadingEl) loadingEl.hidden = true;
        if (canvas) canvas.hidden = false;
        if (controlsEl) controlsEl.disabled = false;
        syncControlsFromState();
        scheduleRender();
      },
      clear() {
        cancelAnimationFrame(rafId);
        img = null;
        drag = null;
        if (cropBoxEl) cropBoxEl.hidden = true;
        if (compareLineEl) compareLineEl.hidden = true;
        if (dimBadgeEl) dimBadgeEl.hidden = true;
      },
      async exportFile(maxEdge = 1280) {
        if (!img) throw new Error("Chưa có ảnh để xuất.");
        const oriented = getOrientedSize(img, st.rotate90);
        const cropW = Math.max(1, Math.round(oriented.w * st.crop.w));
        const cropH = Math.max(1, Math.round(oriented.h * st.crop.h));
        const scale = Math.min(1, maxEdge / Math.max(cropW, cropH));
        const outW = Math.max(1, Math.round(cropW * scale));
        const outH = Math.max(1, Math.round(cropH * scale));

        const fullW = Math.max(1, Math.round(oriented.w * scale));
        const fullH = Math.max(1, Math.round(oriented.h * scale));
        const tmp = document.createElement("canvas");
        tmp.width = fullW;
        tmp.height = fullH;
        drawTransformedSource(tmp.getContext("2d"), img, st, fullW, fullH);

        const out = document.createElement("canvas");
        out.width = outW;
        out.height = outH;
        const ctx = out.getContext("2d");
        const sx = Math.round(st.crop.x * fullW);
        const sy = Math.round(st.crop.y * fullH);
        ctx.drawImage(tmp, sx, sy, outW, outH, 0, 0, outW, outH);

        applyColorPixels(ctx, outW, outH, effectiveColor(st));
        const logo = st.showLogo ? logoImg || (await loadLogoImage()) : null;
        drawBrandOverlay(ctx, outW, outH, { showLogo: st.showLogo, slogan: st.slogan, logoImg: logo });

        let blob = await new Promise((resolve) => out.toBlob(resolve, "image/webp", 0.92));
        if (!blob?.size || blob.size > 1.5 * 1024 * 1024) {
          ctx.globalCompositeOperation = "destination-over";
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, outW, outH);
          blob = await new Promise((resolve) => out.toBlob(resolve, "image/jpeg", 0.9));
        }
        if (!blob?.size) throw new Error("Không thể xuất bản chỉnh.");
        const ext = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg" }[blob.type] || "jpg";
        return new File([blob], `holarise-anh-da-chinh.${ext}`, { type: blob.type });
      },
    };
  }

  window.HolaPhotoStudio = { createStudio, PRESETS, ASPECTS };
})();
