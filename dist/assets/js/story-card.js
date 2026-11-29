/**
 * HolaRise Social Ecosystem Client Runtime (Zero Dependencies)
 * 1. Click-to-load Lite YouTube Facade hydrator (<lite-youtube> pattern, youtube-nocookie.com)
 * 2. 1-Tap 1080x1920 (9:16) Editorial Instagram Story Card generator (Canvas 2D + QR SVG + Web Share API)
 */
(function () {
  "use strict";

  var YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;

  function initLiteYoutube() {
    var facades = document.querySelectorAll("[data-yt-facade]");
    facades.forEach(function (facade) {
      if (facade.dataset.ytBound === "1") return;
      facade.dataset.ytBound = "1";

      function activate() {
        var videoId = String(facade.getAttribute("data-yt-id") || "").trim();
        if (!YT_ID_RE.test(videoId) || facade.classList.contains("is-activated")) return;
        var title = String(facade.getAttribute("data-yt-title") || "HolaRise Video").trim();
        facade.classList.add("is-activated");

        var iframe = document.createElement("iframe");
        iframe.className = "hr-yt-iframe";
        iframe.width = "1280";
        iframe.height = "720";
        iframe.title = title;
        iframe.allow =
          "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
        iframe.allowFullscreen = true;
        iframe.referrerPolicy = "strict-origin-when-cross-origin";
        iframe.src =
          "https://www.youtube-nocookie.com/embed/" +
          encodeURIComponent(videoId) +
          "?autoplay=1&rel=0&playsinline=1";

        facade.innerHTML = "";
        facade.appendChild(iframe);
      }

      facade.addEventListener("click", function (ev) {
        if (ev.target && ev.target.closest && ev.target.closest("a.hr-yt-noscript")) {
          ev.preventDefault();
        }
        activate();
      });
    });
  }

  function showStoryToast(message) {
    var existing = document.getElementById("hr-story-toast");
    if (existing) existing.remove();
    var el = document.createElement("div");
    el.id = "hr-story-toast";
    el.className = "hr-story-toast";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.textContent = message;
    document.body.appendChild(el);
    requestAnimationFrame(function () {
      el.classList.add("is-visible");
    });
    setTimeout(function () {
      el.classList.remove("is-visible");
      setTimeout(function () {
        if (el.parentNode) el.remove();
      }, 260);
    }, 3600);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawCoverImage(ctx, img, dx, dy, dw, dh) {
    var iw = img.naturalWidth || img.width || dw;
    var ih = img.naturalHeight || img.height || dh;
    if (!iw || !ih) return;
    var scale = Math.max(dw / iw, dh / ih);
    var sw = dw / scale;
    var sh = dh / scale;
    var sx = (iw - sw) / 2;
    var sy = (ih - sh) / 2;
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  function wrapLines(ctx, text, maxWidth, maxLines) {
    var words = String(text || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    var lines = [];
    var cur = "";
    for (var i = 0; i < words.length; i++) {
      var next = cur ? cur + " " + words[i] : words[i];
      if (ctx.measureText(next).width <= maxWidth) {
        cur = next;
      } else {
        if (cur) lines.push(cur);
        cur = words[i];
        if (lines.length === maxLines - 1) {
          var rest = words.slice(i).join(" ");
          while (rest.length > 3 && ctx.measureText(rest + "…").width > maxWidth) {
            rest = rest.slice(0, -1).trim();
          }
          lines.push(rest + (words.length > i + 1 ? "…" : ""));
          return lines;
        }
      }
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    return lines;
  }

  function loadImageSafe(src) {
    return new Promise(function (resolve) {
      if (!src) return resolve(null);
      var img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = function () {
        resolve(img);
      };
      img.onerror = function () {
        resolve(null);
      };
      img.src = src;
    });
  }

  function loadSvgAsImage(svgText) {
    return new Promise(function (resolve) {
      if (!svgText || svgText.indexOf("<svg") === -1) return resolve(null);
      var blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  }

  function resolveActiveMemoryPhoto(fallbackCover) {
    // Prefer the currently visible photo in the Apple Photo Stack deck if present and not a video
    var topCard = document.querySelector("#apple-photo-deck .apple-deck-card.is-top img");
    if (topCard && topCard.currentSrc) return topCard.currentSrc;
    if (topCard && topCard.getAttribute("src")) return topCard.getAttribute("src");
    var heroImg = document.querySelector(".apple-hero-img");
    if (heroImg && heroImg.currentSrc) return heroImg.currentSrc;
    return fallbackCover || "/assets/images/og-cover.jpg";
  }

  function pillarAccentColor(pillarLabel) {
    var lower = String(pillarLabel || "").toLowerCase();
    if (lower.indexOf("green") !== -1) return "#4F9B73";
    if (lower.indexOf("connect") !== -1) return "#4C83B5";
    return "#D27B58";
  }

  async function renderMemoryStoryCanvas(opts) {
    var W = 1080;
    var H = 1920;
    var canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext("2d");
    var isEn = opts.lang === "en";
    var accent = pillarAccentColor(opts.pillar);

    // 1. Deep pine editorial backdrop
    var bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#13291E");
    bg.addColorStop(0.52, "#193628");
    bg.addColorStop(1, "#0E1D15");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle atmospheric radial pillar glow
    var glow = ctx.createRadialGradient(W * 0.82, H * 0.14, 40, W * 0.82, H * 0.14, 620);
    glow.addColorStop(0, accent + "33");
    glow.addColorStop(1, "rgba(19, 41, 30, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Outer subtle gold hairline frame
    roundRect(ctx, 44, 44, W - 88, H - 88, 44);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(214, 196, 161, 0.34)";
    ctx.stroke();

    // 2. Top Editorial Header
    ctx.fillStyle = "#D6C4A1";
    ctx.font = "600 24px -apple-system, BlinkMacSystemFont, 'Inter', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("HOLARISE  ·  @HOLARISE_ORG", 92, 134);

    // Pillar pill on top right
    var pillText = String(opts.pillar || "HolaRise").toUpperCase();
    ctx.font = "600 22px -apple-system, BlinkMacSystemFont, 'Inter', sans-serif";
    var pillW = Math.max(176, ctx.measureText(pillText).width + 52);
    roundRect(ctx, W - 92 - pillW, 96, pillW, 54, 27);
    ctx.fillStyle = "rgba(250, 248, 244, 0.10)";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = accent;
    ctx.stroke();
    ctx.fillStyle = "#FAF8F4";
    ctx.textAlign = "center";
    ctx.fillText(pillText, W - 92 - pillW / 2, 131);

    // 3. Center Photography Frame (rounded museum frame)
    var photoX = 88;
    var photoY = 196;
    var photoW = W - 176;
    var photoH = 950;
    var photoImg = await loadImageSafe(opts.photoUrl);

    ctx.save();
    roundRect(ctx, photoX, photoY, photoW, photoH, 36);
    ctx.clip();
    if (photoImg) {
      drawCoverImage(ctx, photoImg, photoX, photoY, photoW, photoH);
    } else {
      ctx.fillStyle = "#214634";
      ctx.fillRect(photoX, photoY, photoW, photoH);
    }
    // Gentle editorial bottom scrim for tactile depth
    var scrim = ctx.createLinearGradient(0, photoY + photoH - 220, 0, photoY + photoH);
    scrim.addColorStop(0, "rgba(15, 31, 23, 0)");
    scrim.addColorStop(1, "rgba(15, 31, 23, 0.56)");
    ctx.fillStyle = scrim;
    ctx.fillRect(photoX, photoY + photoH - 220, photoW, 220);
    ctx.restore();

    roundRect(ctx, photoX, photoY, photoW, photoH, 36);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(250, 248, 244, 0.22)";
    ctx.stroke();

    // 4. Headline & Field Metadata
    ctx.textAlign = "left";
    ctx.fillStyle = "#FAF8F4";
    ctx.font = "600 62px 'Lora', Georgia, 'Times New Roman', serif";
    var titleLines = wrapLines(ctx, opts.title || "HolaRise", W - 184, 3);
    var ty = photoY + photoH + 92;
    titleLines.forEach(function (line) {
      ctx.fillText(line, 92, ty);
      ty += 76;
    });

    ctx.fillStyle = "rgba(250, 248, 244, 0.80)";
    ctx.font = "400 28px -apple-system, BlinkMacSystemFont, 'Be Vietnam Pro', sans-serif";
    var metaLine = [opts.date, opts.location].filter(Boolean).join("  ·  ");
    ctx.fillText(metaLine.slice(0, 62), 92, ty + 16);

    ctx.fillStyle = "#D6C4A1";
    ctx.font = "italic 400 26px 'Lora', Georgia, serif";
    ctx.fillText("Together We Rise, Together We Serve.", 92, ty + 68);

    // 5. Bottom QR Verification Dock (Zero PII)
    var dockY = H - 318;
    var dockH = 218;
    roundRect(ctx, 88, dockY, W - 176, dockH, 30);
    ctx.fillStyle = "#FAF8F4";
    ctx.fill();

    var qrImg = await loadSvgAsImage(opts.qrSvg);
    if (qrImg) {
      ctx.drawImage(qrImg, 114, dockY + 21, 176, 176);
    }

    ctx.textAlign = "left";
    ctx.fillStyle = "#142A1F";
    ctx.font = "600 30px -apple-system, BlinkMacSystemFont, 'Inter', sans-serif";
    ctx.fillText(
      isEn ? "Scan to revisit moments" : "Quét QR xem trọn khoảnh khắc",
      320,
      dockY + 86
    );
    ctx.fillStyle = "#4A5A52";
    ctx.font = "400 24px -apple-system, BlinkMacSystemFont, 'Inter', sans-serif";
    ctx.fillText(
      isEn ? "& reserve seats for upcoming gatherings" : "& giữ chỗ miễn phí buổi gặp tiếp theo",
      320,
      dockY + 128
    );
    ctx.fillStyle = "#1E4230";
    ctx.font = "600 24px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText("holarise.org/bio", 320, dockY + 174);

    return canvas;
  }

  function deliverStoryCanvas(canvas, filename, shareTitle, isEn) {
    return new Promise(function (resolve) {
      var fallbackDownload = function () {
        var a = document.createElement("a");
        a.download = filename;
        a.href = canvas.toDataURL("image/png");
        document.body.appendChild(a);
        a.click();
        a.remove();
        showStoryToast(
          isEn
            ? "9:16 Story card saved — open Instagram Stories to post."
            : "Đã lưu thẻ Story 9:16 — mở Instagram Story để đăng ngay."
        );
        resolve({ method: "download" });
      };

      if (!canvas.toBlob) {
        fallbackDownload();
        return;
      }

      canvas.toBlob(function (blob) {
        if (!blob) {
          fallbackDownload();
          return;
        }
        try {
          var file = new File([blob], filename, { type: "image/png" });
          if (
            typeof navigator !== "undefined" &&
            typeof navigator.canShare === "function" &&
            typeof navigator.share === "function" &&
            navigator.canShare({ files: [file] })
          ) {
            navigator
              .share({
                files: [file],
                title: shareTitle,
              })
              .then(function () {
                resolve({ method: "share" });
              })
              .catch(function (err) {
                if (err && err.name === "AbortError") {
                  resolve({ method: "cancelled" });
                  return;
                }
                fallbackDownload();
              });
            return;
          }
        } catch (_err) {
          // Fall through to PNG download
        }
        fallbackDownload();
      }, "image/png");
    });
  }

  function initStoryTriggers() {
    var btns = document.querySelectorAll("[data-story-card-trigger='memory']");
    btns.forEach(function (btn) {
      if (btn.dataset.storyBound === "1") return;
      btn.dataset.storyBound = "1";

      btn.addEventListener("click", async function () {
        var labelSpan = btn.querySelector("span");
        var origText = labelSpan ? labelSpan.textContent : btn.textContent;
        var isEn = btn.getAttribute("data-story-lang") === "en";
        btn.disabled = true;
        if (labelSpan) labelSpan.textContent = isEn ? "Creating 9:16..." : "Đang tạo 9:16...";

        try {
          var qrTpl = document.getElementById("memory-story-qr");
          var qrSvg = qrTpl ? qrTpl.innerHTML.trim() : "";
          var slug = String(btn.getAttribute("data-story-slug") || "holarise").replace(/[^a-z0-9-]/gi, "");
          var title = btn.getAttribute("data-story-title") || "HolaRise";
          var canvas = await renderMemoryStoryCanvas({
            title: title,
            pillar: btn.getAttribute("data-story-pillar") || "HolaRise",
            date: btn.getAttribute("data-story-date") || "",
            location: btn.getAttribute("data-story-location") || "",
            photoUrl: resolveActiveMemoryPhoto(btn.getAttribute("data-story-cover")),
            qrSvg: qrSvg,
            lang: isEn ? "en" : "vi",
          });
          await deliverStoryCanvas(
            canvas,
            "HolaRise-Story-" + (slug || "memory") + ".png",
            title + " · HolaRise",
            isEn
          );
        } catch (_err) {
          showStoryToast(
            isEn
              ? "Could not render Story card. Please try again."
              : "Chưa xuất được thẻ Story. Vui lòng thử lại."
          );
        } finally {
          btn.disabled = false;
          if (labelSpan) labelSpan.textContent = origText;
        }
      });
    });
  }

  window.HolaStoryCard = {
    initLiteYoutube: initLiteYoutube,
    initStoryTriggers: initStoryTriggers,
    deliverStoryCanvas: deliverStoryCanvas,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      initLiteYoutube();
      initStoryTriggers();
    });
  } else {
    initLiteYoutube();
    initStoryTriggers();
  }
})();
