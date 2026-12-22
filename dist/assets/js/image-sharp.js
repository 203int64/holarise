(() => {
  "use strict";

  const PICA_SRC = "/assets/vendor/pica.min.js";
  let picaLoadPromise = null;
  let picaInstance = null;

  function loadPica() {
    if (picaInstance) return Promise.resolve(picaInstance);
    if (typeof window.pica === "function") {
      picaInstance = window.pica({ features: ["js", "wasm", "ww"] });
      return Promise.resolve(picaInstance);
    }
    if (picaLoadPromise) return picaLoadPromise;

    picaLoadPromise = new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = PICA_SRC;
      script.async = true;
      script.onload = () => {
        try {
          picaInstance = typeof window.pica === "function"
            ? window.pica({ features: ["js", "wasm", "ww"] })
            : null;
        } catch {
          picaInstance = null;
        }
        resolve(picaInstance);
      };
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    });
    return picaLoadPromise;
  }

  function decodeImageSource(fileOrBlob) {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(fileOrBlob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("Không thể đọc ảnh này. Vui lòng chọn ảnh JPEG, PNG hoặc WebP."));
      };
      img.src = objectUrl;
    });
  }

  function multiStepDownscaleCanvas(source, targetW, targetH) {
    let curW = source.naturalWidth || source.width || targetW;
    let curH = source.naturalHeight || source.height || targetH;

    let current = source;
    while (curW * 0.5 > targetW && curH * 0.5 > targetH) {
      const nextW = Math.max(targetW, Math.round(curW * 0.5));
      const nextH = Math.max(targetH, Math.round(curH * 0.5));
      const step = document.createElement("canvas");
      step.width = nextW;
      step.height = nextH;
      const sctx = step.getContext("2d");
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = "high";
      sctx.drawImage(current, 0, 0, curW, curH, 0, 0, nextW, nextH);
      current = step;
      curW = nextW;
      curH = nextH;
    }

    const out = document.createElement("canvas");
    out.width = targetW;
    out.height = targetH;
    const octx = out.getContext("2d");
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = "high";
    octx.drawImage(current, 0, 0, curW, curH, 0, 0, targetW, targetH);
    return out;
  }

  async function resizeCanvasSharp(source, targetW, targetH, options = {}) {
    const srcW = source.naturalWidth || source.width || targetW;
    const srcH = source.naturalHeight || source.height || targetH;
    const outW = Math.max(1, Math.round(targetW));
    const outH = Math.max(1, Math.round(targetH));
    const isDownscale = outW < srcW || outH < srcH;
    const fillBg = options.fillBg || "";

    const dest = document.createElement("canvas");
    dest.width = outW;
    dest.height = outH;

    if (!isDownscale && srcW === outW && srcH === outH) {
      const ctx = dest.getContext("2d");
      if (fillBg) {
        ctx.fillStyle = fillBg;
        ctx.fillRect(0, 0, outW, outH);
      }
      ctx.drawImage(source, 0, 0, outW, outH);
      return dest;
    }

    let picaSource = source;
    if (fillBg && !(source instanceof HTMLCanvasElement)) {
      const tmp = document.createElement("canvas");
      tmp.width = srcW;
      tmp.height = srcH;
      const tctx = tmp.getContext("2d");
      tctx.fillStyle = fillBg;
      tctx.fillRect(0, 0, srcW, srcH);
      tctx.drawImage(source, 0, 0, srcW, srcH);
      picaSource = tmp;
    }

    const pica = await loadPica();
    if (pica && isDownscale) {
      try {
        const resizeOpts = {
          filter: "mks2013",
          alpha: !fillBg,
        };
        if (options.sharpen !== false) {
          resizeOpts.unsharpAmount = options.unsharpAmount ?? 65;
          resizeOpts.unsharpRadius = options.unsharpRadius ?? 0.6;
          resizeOpts.unsharpThreshold = options.unsharpThreshold ?? 2;
        }
        await pica.resize(picaSource, dest, resizeOpts);
        return dest;
      } catch {
        // Fall through to multi-step canvas downscale
      }
    }

    const stepped = multiStepDownscaleCanvas(picaSource, outW, outH);
    if (fillBg) {
      const ctx = dest.getContext("2d");
      ctx.fillStyle = fillBg;
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(stepped, 0, 0);
      return dest;
    }
    return stepped;
  }

  function canvasToBlob(canvas, mime, quality) {
    return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
  }

  async function encodeSharpBlob(canvas, options = {}) {
    const preferWebp = options.preferWebp !== false;
    const primaryQuality = options.quality ?? 0.92;
    const maxBytes = options.maxBytes ?? Infinity;
    const fallbackQualities = options.fallbackQualities || [0.86, 0.80, 0.74];

    let mime = preferWebp ? "image/webp" : "image/jpeg";
    let blob = await canvasToBlob(canvas, mime, primaryQuality);
    if (!blob || blob.type !== mime || !blob.size) {
      mime = "image/jpeg";
      blob = await canvasToBlob(canvas, mime, primaryQuality);
    }

    for (const q of fallbackQualities) {
      if (!blob || blob.size <= maxBytes) break;
      if (q >= primaryQuality) continue;
      blob = await canvasToBlob(canvas, mime, q);
    }

    if (!blob || !blob.size) {
      throw new Error("Không thể xuất ảnh trên trình duyệt.");
    }
    if (blob.size > maxBytes) {
      throw new Error("Ảnh vượt quá giới hạn dung lượng lưu trữ web. Hãy thử cắt gọn hoặc chọn ảnh nhẹ hơn.");
    }

    const ext = mime === "image/webp" ? "webp" : "jpg";
    return { blob, mime, ext, width: canvas.width, height: canvas.height };
  }

  async function prepareUploadImage(file, options = {}) {
    const maxEdge = options.maxEdge ?? 2048;
    const quality = options.quality ?? 0.92;
    const maxBytes = options.maxBytes ?? Infinity;
    const preferWebp = options.preferWebp !== false;

    const img = await decodeImageSource(file);
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;
    if (!width || !height) {
      throw new Error("Ảnh không hợp lệ.");
    }

    // Never upscale smaller images (fit=scale-down)
    if (maxEdge > 0 && (width > maxEdge || height > maxEdge)) {
      const ratio = Math.min(maxEdge / width, maxEdge / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = await resizeCanvasSharp(img, width, height, {
      fillBg: "#ffffff",
      sharpen: options.sharpen !== false,
    });
    return encodeSharpBlob(canvas, { preferWebp, quality, maxBytes });
  }

  async function renderAiSourceDataUrl(img, options = {}) {
    const maxEdge = options.maxEdge ?? 2048;
    const maxBytes = options.maxBytes ?? 2.75 * 1024 * 1024;
    const natW = img.naturalWidth || img.width || 1;
    const natH = img.naturalHeight || img.height || 1;
    const scale = maxEdge > 0 ? Math.min(1, maxEdge / Math.max(natW, natH)) : 1;
    const targetW = Math.max(1, Math.round(natW * scale));
    const targetH = Math.max(1, Math.round(natH * scale));

    const canvas = await resizeCanvasSharp(img, targetW, targetH, {
      fillBg: "#ffffff",
      sharpen: true,
    });

    for (const q of [0.92, 0.86, 0.80, 0.72]) {
      const dataUrl = canvas.toDataURL("image/jpeg", q);
      const approxBytes = Math.ceil((dataUrl.length - dataUrl.indexOf(",") - 1) * 0.75);
      if (approxBytes <= maxBytes) return dataUrl;
    }
    return canvas.toDataURL("image/jpeg", 0.72);
  }

  function sharpenCanvasFast(canvas, strength = 0.42) {
    const w = canvas.width;
    const h = canvas.height;
    if (w < 3 || h < 3 || strength <= 0) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const imgData = ctx.getImageData(0, 0, w, h);
    const src = imgData.data;
    const out = new Uint8ClampedArray(src);
    const k = Math.min(0.85, Math.max(0.1, strength));
    const row = w * 4;

    for (let y = 1; y < h - 1; y += 1) {
      let idx = y * row + 4;
      for (let x = 1; x < w - 1; x += 1, idx += 4) {
        for (let c = 0; c < 3; c += 1) {
          const center = src[idx + c];
          const blur =
            (src[idx - row + c] + src[idx + row + c] + src[idx - 4 + c] + src[idx + 4 + c] + center * 4) * 0.125;
          const diff = center - blur;
          // Threshold = 2 avoids amplifying flat-area sensor noise
          if (Math.abs(diff) > 2) {
            out[idx + c] = center + diff * k * 2.2;
          }
        }
      }
    }
    ctx.putImageData(new ImageData(out, w, h), 0, 0);
  }

  async function upscaleAndSharpenCanvas(source, options = {}) {
    const srcW = source.naturalWidth || source.width || 1;
    const srcH = source.naturalHeight || source.height || 1;
    const factor = options.scale ?? 2;
    const maxEdge = options.maxEdge ?? 2560;
    const desiredW = Math.round(srcW * factor);
    const desiredH = Math.round(srcH * factor);
    const capScale = maxEdge > 0 ? Math.min(1, maxEdge / Math.max(desiredW, desiredH)) : 1;
    const targetW = Math.max(srcW, Math.round(desiredW * capScale));
    const targetH = Math.max(srcH, Math.round(desiredH * capScale));

    const dest = document.createElement("canvas");
    dest.width = targetW;
    dest.height = targetH;

    const pica = await loadPica();
    if (pica) {
      try {
        await pica.resize(source, dest, {
          filter: "mks2013",
          alpha: true,
          unsharpAmount: options.unsharpAmount ?? 95,
          unsharpRadius: options.unsharpRadius ?? 0.65,
          unsharpThreshold: options.unsharpThreshold ?? 2,
        });
        return dest;
      } catch {
        // Fall back to high-quality canvas + deterministic unsharp mask
      }
    }

    const dctx = dest.getContext("2d");
    dctx.imageSmoothingEnabled = true;
    dctx.imageSmoothingQuality = "high";
    dctx.drawImage(source, 0, 0, srcW, srcH, 0, 0, targetW, targetH);
    sharpenCanvasFast(dest, 0.45);
    return dest;
  }

  window.HolaImageSharp = {
    loadPica,
    decodeImageSource,
    resizeCanvasSharp,
    sharpenCanvasFast,
    upscaleAndSharpenCanvas,
    encodeSharpBlob,
    prepareUploadImage,
    renderAiSourceDataUrl,
  };
})();
