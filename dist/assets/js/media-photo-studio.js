(() => {
  "use strict";

  const IDENTITY_MAT = [1, 0, 0, 0, 1, 0, 0, 0, 1];

  /**
   * 12 Trending 2025–2026 Cinema & Analog Film Simulation Presets
   * Built for Multi-Pass WebGL2 (AgX Filmic Tone Mapping + Pro-Mist Bloom + Red-Orange Halation + 3x3 Dye Matrix + Split-Toning).
   */
  const PRESETS = [
    {
      id: "none",
      label: "Gốc",
      tag: "Raw",
      exp: 0, con: 0, hi: 0, sh: 0, fade: 0, temp: 0, tint: 0, vib: 0, sat: 0,
      shTint: [0, 0, 0], hiTint: [0, 0, 0], mat: IDENTITY_MAT,
      agx: 0, bloom: 0, halation: 0, grain: 0, vig: 0, mono: false,
    },
    {
      id: "portra_400",
      label: "Portra 400",
      tag: "Kodak",
      exp: 6, con: 6, hi: -22, sh: 18, fade: 6, temp: 11, tint: 3, vib: 10, sat: 3,
      shTint: [0.018, 0.01, -0.008], hiTint: [0.042, 0.026, -0.014],
      mat: [1.03, 0.012, -0.008, -0.008, 1.01, 0.01, 0.0, 0.018, 0.96],
      agx: 0.42, bloom: 14, halation: 8, grain: 9, vig: 8, mono: false,
    },
    {
      id: "kodak_2383",
      label: "Kodak 2383",
      tag: "Cinema",
      exp: 3, con: 16, hi: -24, sh: 10, fade: 5, temp: 5, tint: -2, vib: 10, sat: 4,
      shTint: [-0.032, 0.016, 0.034], hiTint: [0.052, 0.032, -0.024],
      mat: [1.05, -0.012, -0.006, -0.008, 1.005, 0.016, -0.005, 0.025, 0.97],
      agx: 0.65, bloom: 18, halation: 24, grain: 10, vig: 14, mono: false,
    },
    {
      id: "classic_cuban",
      label: "Classic Cuban",
      tag: "Fuji 2025",
      exp: 4, con: 18, hi: -18, sh: 6, fade: 6, temp: 18, tint: -5, vib: 8, sat: -4,
      shTint: [-0.024, 0.018, 0.018], hiTint: [0.058, 0.028, -0.026],
      mat: [1.065, -0.022, -0.008, -0.006, 0.99, 0.022, 0.0, 0.034, 0.92],
      agx: 0.55, bloom: 14, halation: 14, grain: 13, vig: 14, mono: false,
    },
    {
      id: "nostalgic_neg",
      label: "Nostalgic Neg",
      tag: "Fuji GFX",
      exp: 6, con: 8, hi: -20, sh: 20, fade: 8, temp: 15, tint: 2, vib: 10, sat: -2,
      shTint: [-0.012, 0.015, 0.016], hiTint: [0.055, 0.03, -0.018],
      mat: [1.045, 0.01, -0.01, -0.006, 1.0, 0.012, -0.005, 0.022, 0.94],
      agx: 0.48, bloom: 20, halation: 10, grain: 8, vig: 10, mono: false,
    },
    {
      id: "classic_chrome",
      label: "Classic Chrome",
      tag: "Fuji",
      exp: 1, con: 16, hi: -14, sh: -6, fade: 5, temp: 3, tint: -4, vib: -6, sat: -16,
      shTint: [-0.016, 0.012, 0.022], hiTint: [0.032, 0.02, -0.01],
      mat: [1.02, -0.02, 0.0, 0.01, 0.975, 0.02, 0.0, 0.028, 0.95],
      agx: 0.45, bloom: 8, halation: 4, grain: 9, vig: 14, mono: false,
    },
    {
      id: "cinestill_800t",
      label: "CineStill 800T",
      tag: "Halation",
      exp: 0, con: 15, hi: -16, sh: 10, fade: 6, temp: -15, tint: -5, vib: 12, sat: 4,
      shTint: [-0.038, 0.016, 0.048], hiTint: [0.055, 0.02, -0.022],
      mat: [1.05, -0.02, -0.01, -0.01, 0.99, 0.022, 0.0, 0.03, 1.04],
      agx: 0.58, bloom: 26, halation: 58, grain: 14, vig: 18, mono: false,
    },
    {
      id: "leica_q3",
      label: "Leica Q3",
      tag: "Editorial",
      exp: 5, con: 12, hi: -16, sh: 12, fade: 0, temp: -1, tint: 0, vib: 11, sat: 3,
      shTint: [0, 0.004, 0.01], hiTint: [0.014, 0.012, 0.004],
      mat: [1.015, -0.004, 0.0, 0.0, 1.012, 0.004, 0.0, 0.004, 1.01],
      agx: 0.36, bloom: 8, halation: 0, grain: 3, vig: 8, mono: false,
    },
    {
      id: "promist_dream",
      label: "Pro-Mist 1/4",
      tag: "Glow",
      exp: 8, con: 4, hi: -18, sh: 22, fade: 9, temp: 10, tint: 4, vib: 6, sat: -4,
      shTint: [0.014, 0.012, 0.012], hiTint: [0.048, 0.034, 0.01],
      mat: [1.02, 0.01, 0.0, 0.0, 1.005, 0.005, 0.0, 0.01, 0.98],
      agx: 0.42, bloom: 46, halation: 14, grain: 6, vig: 8, mono: false,
    },
    {
      id: "gold_200",
      label: "Kodak Gold",
      tag: "Warm",
      exp: 5, con: 12, hi: -14, sh: 12, fade: 4, temp: 20, tint: 3, vib: 14, sat: 8,
      shTint: [0.02, 0.006, -0.018], hiTint: [0.06, 0.036, -0.028],
      mat: [1.06, 0.02, -0.02, 0.0, 1.01, -0.01, -0.01, 0.02, 0.92],
      agx: 0.45, bloom: 18, halation: 12, grain: 11, vig: 10, mono: false,
    },
    {
      id: "holalac_dawn",
      label: "Hòa Lạc Sớm",
      tag: "Signature",
      exp: 6, con: 9, hi: -22, sh: 20, fade: 5, temp: 9, tint: -2, vib: 12, sat: 3,
      shTint: [-0.012, 0.022, 0.012], hiTint: [0.048, 0.03, -0.015],
      mat: [1.03, 0.01, 0.0, 0.0, 1.022, 0.0, -0.01, 0.02, 0.96],
      agx: 0.46, bloom: 18, halation: 8, grain: 7, vig: 10, mono: false,
    },
    {
      id: "ilford_hp5",
      label: "Ilford HP5",
      tag: "B&W",
      exp: 3, con: 22, hi: -14, sh: 10, fade: 7, temp: 0, tint: 0, vib: 0, sat: -100,
      shTint: [0, 0, 0], hiTint: [0, 0, 0], mat: IDENTITY_MAT,
      agx: 0.5, bloom: 14, halation: 0, grain: 16, vig: 16, mono: true,
    },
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

  const FRAMES = [
    { id: "none", label: "Không viền" },
    { id: "thin", label: "Viền mỏng" },
    { id: "gallery", label: "Trưng bày" },
    { id: "polaroid", label: "Polaroid" },
  ];

  const TEXT_COLORS = [
    { id: "white", label: "Trắng", fill: "rgba(255, 255, 255, 0.96)", shadow: "rgba(0, 0, 0, 0.55)", scrim: "dark" },
    { id: "dark", label: "Đen", fill: "rgba(15, 23, 20, 0.92)", shadow: "rgba(255, 255, 255, 0.45)", scrim: "light" },
    { id: "gold", label: "Vàng", fill: "rgba(246, 217, 146, 0.96)", shadow: "rgba(0, 0, 0, 0.62)", scrim: "dark" },
  ];

  const MIN_CROP = 0.08;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function createDefaultState() {
    return {
      rotate90: 0,
      straighten: 0,
      flipH: false,
      flipV: false,
      aspect: "free",
      crop: { x: 0, y: 0, w: 1, h: 1 },
      frame: "none",
      preset: "none",
      presetStrength: 100,
      autoActive: false,
      autoSummary: "",
      exposure: 0,
      contrast: 0,
      highlights: 0,
      shadows: 0,
      temp: 0,
      tint: 0,
      vibrance: 0,
      saturation: 0,
      bloom: 0,
      halation: 0,
      grain: 0,
      vignette: 0,
      showLogo: true,
      textColor: "white",
      upscale2x: false,
      slogan: "",
      compare: false,
      comparePos: 0.5,
      holdOrig: false,
      tab: "crop",
    };
  }

  function getOrientedSize(img, rotate90) {
    const natW = img.naturalWidth || img.width || 1;
    const natH = img.naturalHeight || img.height || 1;
    const q = ((rotate90 % 360) + 360) % 360;
    return q === 90 || q === 270 ? { w: natH, h: natW } : { w: natW, h: natH };
  }

  function getStraightenScale(w, h, deg) {
    const rad = Math.abs((deg * Math.PI) / 180);
    if (rad < 0.0001) return 1;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    return Math.max((w * c + h * s) / w, (h * c + w * s) / h);
  }

  function getPresetDef(id) {
    return PRESETS.find((p) => p.id === id) || PRESETS[0];
  }

  function computeEffectiveParams(st) {
    const p = getPresetDef(st.preset);
    const k = p.id === "none" ? 0 : clamp(st.presetStrength / 100, 0, 1);
    const mat = IDENTITY_MAT.map((idVal, idx) => lerp(idVal, p.mat[idx], k));
    return {
      exp: clamp((st.exposure + p.exp * k) / 100, -1.2, 1.2),
      con: clamp((st.contrast + p.con * k) / 100, -0.75, 0.85),
      hi: clamp((st.highlights + p.hi * k) / 100, -0.9, 0.8),
      sh: clamp((st.shadows + p.sh * k) / 100, -0.8, 0.9),
      fade: clamp((p.fade * k) / 100, 0, 0.22),
      temp: clamp((st.temp + p.temp * k) / 100, -0.8, 0.8),
      tint: clamp((st.tint + p.tint * k) / 100, -0.6, 0.6),
      vib: clamp((st.vibrance + p.vib * k) / 100, -0.8, 0.85),
      sat: p.mono ? lerp(st.saturation / 100, -1, k) : clamp((st.saturation + p.sat * k) / 100, -1, 0.9),
      shTint: p.shTint.map((v) => v * k),
      hiTint: p.hiTint.map((v) => v * k),
      mat,
      agx: clamp(p.agx * k + (st.autoActive ? 0.25 : 0), 0, 0.85),
      bloom: clamp((st.bloom + p.bloom * k) / 100, 0, 1.2),
      halation: clamp((st.halation + p.halation * k) / 100, 0, 1.2),
      grain: clamp((st.grain + p.grain * k) / 100, 0, 0.65),
      vig: clamp((st.vignette + p.vignette * k) / 100, 0, 0.8),
      mono: p.mono ? k : 0,
    };
  }

  function isNeutralParams(u) {
    return (
      Math.abs(u.exp) < 0.001 &&
      Math.abs(u.con) < 0.001 &&
      Math.abs(u.hi) < 0.001 &&
      Math.abs(u.sh) < 0.001 &&
      Math.abs(u.fade) < 0.001 &&
      Math.abs(u.temp) < 0.001 &&
      Math.abs(u.tint) < 0.001 &&
      Math.abs(u.vib) < 0.001 &&
      Math.abs(u.sat) < 0.001 &&
      u.agx < 0.001 &&
      u.bloom < 0.001 &&
      u.halation < 0.001 &&
      u.grain < 0.001 &&
      u.vig < 0.001 &&
      u.mono < 0.001 &&
      u.shTint.every((v) => Math.abs(v) < 0.0005) &&
      u.hiTint.every((v) => Math.abs(v) < 0.0005)
    );
  }

  /* =========================================================================
     1-Click Smart Auto-Grade Analyzer (< 12ms client-side Histogram + WB)
     ========================================================================= */
  function analyzeImageForAutoGrade(img, st) {
    const sampleSize = 240;
    const oriented = getOrientedSize(img, st.rotate90);
    const scale = Math.min(1, sampleSize / Math.max(oriented.w, oriented.h));
    const sw = Math.max(16, Math.round(oriented.w * scale));
    const sh = Math.max(16, Math.round(oriented.h * scale));
    const c = document.createElement("canvas");
    c.width = sw;
    c.height = sh;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    drawTransformedSource(ctx, img, st, sw, sh);
    const data = ctx.getImageData(0, 0, sw, sh).data;

    const hist = new Uint32Array(256);
    const total = sw * sh;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let wbCount = 0;
    let clipHi = 0;
    let darkPx = 0;
    let satSum = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
      hist[lum]++;
      if (lum >= 242) clipHi++;
      if (lum <= 34) darkPx++;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      satSum += (mx - mn) / 255;
      // Midtone gray-world accumulation (skip blown highlights & crushed blacks)
      if (lum > 45 && lum < 225) {
        sumR += r;
        sumG += g;
        sumB += b;
        wbCount++;
      }
    }

    const pct = (p) => {
      const target = total * p;
      let acc = 0;
      for (let i = 0; i < 256; i++) {
        acc += hist[i];
        if (acc >= target) return i / 255;
      }
      return 1;
    };

    const p10 = pct(0.1);
    const p50 = pct(0.5);
    const p90 = pct(0.9);
    const clipHiRatio = clipHi / total;
    const darkRatio = darkPx / total;
    const avgSat = satSum / total;
    const drSpread = p90 - p10;

    // 1. Exposure: gently nudge median toward balanced 0.47 without blowing highlights
    const targetMid = clipHiRatio > 0.06 ? 0.44 : 0.49;
    let exposure = Math.round(clamp((targetMid - p50) * 72, -16, 26));
    if (clipHiRatio > 0.08 && exposure > 6) exposure = 6;

    // 2. Highlights: rescue blown projector screens / bright skies
    let highlights = -14;
    if (clipHiRatio > 0.025) {
      highlights = -Math.round(clamp(18 + clipHiRatio * 240, 18, 56));
    }

    // 3. Shadows: open dark corners cleanly
    let shadows = Math.round(clamp(8 + darkRatio * 105, 6, 38));

    // 4. Contrast: boost flat hazy photos, calm down already harsh lighting
    const contrast = Math.round(clamp((0.68 - drSpread) * 28 + 6, 2, 16));

    // 5. White balance: bounded neutralizer (prevents stripping warm golden hour)
    let temp = 0;
    let tint = 0;
    if (wbCount > total * 0.15) {
      const avgR = sumR / wbCount;
      const avgG = sumG / wbCount;
      const avgB = sumB / wbCount;
      const avgGray = (avgR + avgG + avgB) / 3 || 1;
      const warmBias = (avgR - avgB) / avgGray; // >0 means already warm/orange
      const greenBias = (avgG - (avgR + avgB) * 0.5) / avgGray; // >0 means fluorescent green
      temp = Math.round(clamp(-warmBias * 24 + 3, -16, 14));
      tint = Math.round(clamp(-greenBias * 32, -10, 12));
    }

    // 6. Skin-safe vibrance
    const vibrance = Math.round(clamp((0.26 - avgSat) * 55 + 8, 4, 18));

    // 7. Pick best signature look based on scene mood
    const isWarmIndoor = wbCount > 0 && sumR / wbCount > (sumB / wbCount) * 1.14;
    const preset = isWarmIndoor ? "portra_400" : "leica_q3";
    const presetStrength = isWarmIndoor ? 62 : 70;

    const notes = [];
    if (clipHiRatio > 0.035) notes.push("cứu vùng cháy");
    if (darkRatio > 0.16) notes.push("mở vùng tối");
    if (Math.abs(temp) >= 6 || Math.abs(tint) >= 5) notes.push("cân bằng trắng");
    if (!notes.length) notes.push("cân sáng chuẩn phim");

    return {
      preset,
      presetStrength,
      exposure,
      contrast,
      highlights,
      shadows,
      temp,
      tint,
      vibrance,
      saturation: 0,
      bloom: clipHiRatio > 0.03 ? 16 : 10,
      halation: isWarmIndoor ? 12 : 4,
      grain: 0,
      vignette: 6,
      summary: `Đã ${notes.slice(0, 2).join(" & ")}`,
    };
  }

  /* =========================================================================
     Multi-Pass WebGL2 Cinema Engine
     Pass 1: Bright-pass extraction (half-res)
     Pass 2 & 3: Separable 9-tap Gaussian Blur H/V (Pro-Mist Bloom & Halation)
     Pass 4: Master Grade (Exposure, Hi/Sh, WB, Dye Mat, AgX Filmic, Split-Tone,
             Skin-Safe Vibrance, Bloom + Red-Orange Halation, 35mm Grain, Vignette)
     ========================================================================= */
  const VERT_SRC = `#version 300 es
    in vec2 aPos;
    out vec2 vUv;
    void main() {
      vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const BRIGHT_FRAG_SRC = `#version 300 es
    precision highp float;
    uniform sampler2D uTex;
    in vec2 vUv;
    out vec4 outColor;
    void main() {
      vec3 c = texture(uTex, vUv).rgb;
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float mask = smoothstep(0.62, 0.96, lum);
      outColor = vec4(c * mask, 1.0);
    }
  `;

  const BLUR_FRAG_SRC = `#version 300 es
    precision highp float;
    uniform sampler2D uTex;
    uniform vec2 uDir;
    in vec2 vUv;
    out vec4 outColor;
    void main() {
      vec3 sum = texture(uTex, vUv).rgb * 0.227027;
      sum += texture(uTex, vUv + uDir * 1.384615).rgb * 0.316216;
      sum += texture(uTex, vUv - uDir * 1.384615).rgb * 0.316216;
      sum += texture(uTex, vUv + uDir * 3.230769).rgb * 0.070270;
      sum += texture(uTex, vUv - uDir * 3.230769).rgb * 0.070270;
      outColor = vec4(sum, 1.0);
    }
  `;

  const GRADE_FRAG_SRC = `#version 300 es
    precision highp float;
    uniform sampler2D uTex;
    uniform sampler2D uBloomTex;
    uniform float uExp, uCon, uHi, uSh, uFade, uTemp, uTint, uVib, uSat;
    uniform float uAgx, uBloom, uHalation, uGrain, uVig, uMono;
    uniform vec3 uShTint, uHiTint;
    uniform mat3 uMat;
    in vec2 vUv;
    out vec4 outColor;

    // AgX Filmic Tone Mapping (adapted from Blender AgX / dmnsgn/shaders-tone-map)
    vec3 agxDefaultContrastApprox(vec3 x) {
      vec3 x2 = x * x;
      vec3 x4 = x2 * x2;
      return + 15.5     * x4 * x2
             - 40.14    * x4 * x
             + 31.96    * x4
             - 6.868    * x2 * x
             + 0.4298   * x2
             + 0.1191   * x
             - 0.00232;
    }

    vec3 applyAgX(vec3 srgb) {
      vec3 lin = pow(max(srgb, vec3(0.0)), vec3(2.2));
      const mat3 agxMat = mat3(
        0.842479062253094, 0.0423282422610123, 0.0423756549057051,
        0.0784335999999992, 0.878468636469772, 0.0784336,
        0.0792237451477643, 0.0791661274605434, 0.879142973793104
      );
      const mat3 agxMatInv = mat3(
        1.19687900512017, -0.0528968517574562, -0.0529716355144438,
        -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
        -0.0990297440797205, -0.0989611768448433, 1.15107367264116
      );
      vec3 v = agxMat * lin;
      v = clamp(log2(max(v, vec3(1e-5))), -12.47393, 4.026069);
      v = (v - (-12.47393)) / (4.026069 - (-12.47393));
      v = agxDefaultContrastApprox(v);
      v = agxMatInv * v;
      return pow(clamp(v, 0.0, 1.0), vec3(1.0 / 2.2));
    }

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 tex = texture(uTex, vUv);
      vec3 c = tex.rgb;

      // 1. Exposure
      c *= pow(2.0, uExp * 0.85);

      // 2. Smooth Highlight Recovery & Shadow Lift
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float shMask = pow(1.0 - clamp(luma, 0.0, 1.0), 2.1);
      float hiMask = pow(clamp(luma, 0.0, 1.0), 2.0);
      c += c * (uSh * 0.58 * shMask) + vec3(uSh * 0.075 * shMask);
      // Soft shoulder highlight recovery (prevents flat grey clouds)
      c += (uHi * 0.48 * hiMask) * (0.45 + 0.55 * clamp(c, 0.0, 1.0));

      // 3. White Balance (Temp & Tint)
      c.r *= (1.0 + uTemp * 0.21 + uTint * 0.08);
      c.g *= (1.0 + uTemp * 0.025 - uTint * 0.14);
      c.b *= (1.0 - uTemp * 0.23 + uTint * 0.08);

      // 4. 3x3 Film Dye Matrix
      c = uMat * c;

      // 5. AgX Filmic Highlight Rolloff (blended for natural punch without neon clipping)
      if (uAgx > 0.001) {
        vec3 agxC = applyAgX(c * 1.12);
        c = mix(c, agxC, uAgx * 0.55);
      }

      // 6. Optical Pro-Mist Bloom & Red-Orange Film Halation
      if (uBloom > 0.001 || uHalation > 0.001) {
        vec3 glow = texture(uBloomTex, vUv).rgb;
        if (uBloom > 0.001) {
          vec3 bloomCol = glow * (uBloom * 0.46);
          c = 1.0 - (1.0 - clamp(c, 0.0, 1.0)) * (1.0 - clamp(bloomCol, 0.0, 0.85));
        }
        if (uHalation > 0.001) {
          // Film halation scatters warm red-orange light around high-contrast highlights
          float glowLum = dot(glow, vec3(0.299, 0.587, 0.114));
          vec3 halCol = vec3(1.0, 0.26, 0.06) * glowLum * (uHalation * 0.62);
          c = 1.0 - (1.0 - clamp(c, 0.0, 1.0)) * (1.0 - clamp(halCol, 0.0, 0.78));
        }
      }

      // 7. Film S-Curve Contrast + Lifted Matte Blacks
      c = (c - 0.5) * (1.0 + uCon * 0.85) + 0.5;
      c = mix(c, vec3(0.055) + c * 0.925, clamp(uFade * 2.4, 0.0, 0.48));

      // 8. Split-Toning (Shadow & Highlight tint)
      float l2 = clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
      c += uShTint * (1.0 - smoothstep(0.0, 0.62, l2));
      c += uHiTint * smoothstep(0.36, 1.0, l2);

      // 9. Skin-Safe Vibrance & Saturation
      float maxC = max(c.r, max(c.g, c.b));
      float minC = min(c.r, min(c.g, c.b));
      float satCur = maxC - minC;
      // Protect warm skin hues (R > G > B) from oversaturating into orange
      float skinWeight = smoothstep(0.0, 0.25, c.r - c.g) * smoothstep(0.0, 0.25, c.g - c.b);
      float skinGuard = 1.0 - skinWeight * 0.42;
      float vibBoost = uVib * (1.0 - satCur) * 0.88 * skinGuard;
      float lum3 = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(lum3), c, max(0.0, 1.0 + uSat + vibBoost));

      // 10. Documentary Monochrome (Ilford HP5 weighting)
      if (uMono > 0.001) {
        float bw = dot(c, vec3(0.28, 0.59, 0.13));
        c = mix(c, vec3(bw), uMono);
      }

      // 11. Organic 35mm Silver-Halide Film Grain (peaks in midtones)
      if (uGrain > 0.001) {
        float n1 = hash12(gl_FragCoord.xy * 0.73);
        float n2 = hash12(gl_FragCoord.xy * 0.73 + 17.3);
        float n = (n1 + n2 - 1.0); // triangular distribution looks softer than raw uniform noise
        float midMask = 1.0 - abs(l2 - 0.48) * 1.45;
        c += vec3(n * uGrain * 0.145 * clamp(midMask, 0.2, 1.0));
      }

      // 12. Optical Lens Vignette
      if (uVig > 0.001) {
        vec2 d = (vUv - 0.5) * vec2(1.15, 1.0);
        float dist = length(d);
        float vigFactor = smoothstep(0.36, 0.94, dist);
        c *= (1.0 - vigFactor * uVig * 0.76);
      }

      outColor = vec4(clamp(c, 0.0, 1.0), tex.a);
    }
  `;

  let sharedGl = null;
  function getWebGLGrader() {
    if (sharedGl !== null) return sharedGl;
    try {
      const glCanvas = document.createElement("canvas");
      const gl = glCanvas.getContext("webgl2", { preserveDrawingBuffer: true, premultipliedAlpha: false });
      if (!gl) {
        sharedGl = false;
        return false;
      }

      const compile = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          gl.deleteShader(s);
          return null;
        }
        return s;
      };

      const linkProg = (vsSrc, fsSrc) => {
        const vs = compile(gl.VERTEX_SHADER, vsSrc);
        const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
        if (!vs || !fs) return null;
        const p = gl.createProgram();
        gl.attachShader(p, vs);
        gl.attachShader(p, fs);
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
        return p;
      };

      const brightProg = linkProg(VERT_SRC, BRIGHT_FRAG_SRC);
      const blurProg = linkProg(VERT_SRC, BLUR_FRAG_SRC);
      const gradeProg = linkProg(VERT_SRC, GRADE_FRAG_SRC);
      if (!brightProg || !blurProg || !gradeProg) {
        sharedGl = false;
        return false;
      }

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

      const makeTex = () => {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        return t;
      };

      const srcTex = makeTex();
      const fboTexA = makeTex();
      const fboTexB = makeTex();
      const fboA = gl.createFramebuffer();
      const fboB = gl.createFramebuffer();
      let fboW = 0;
      let fboH = 0;

      const ensureFbos = (w, h) => {
        const bw = Math.max(8, Math.round(w / 2));
        const bh = Math.max(8, Math.round(h / 2));
        if (bw === fboW && bh === fboH) return { bw, bh };
        fboW = bw;
        fboH = bh;
        for (const [fbo, tex] of [[fboA, fboTexA], [fboB, fboTexB]]) {
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, bw, bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return { bw, bh };
      };

      const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
      const locBrightPos = gl.getAttribLocation(brightProg, "aPos");
      const locBlurPos = gl.getAttribLocation(blurProg, "aPos");
      const locGradePos = gl.getAttribLocation(gradeProg, "aPos");
      const uBrightTex = gl.getUniformLocation(brightProg, "uTex");
      const uBlurTex = gl.getUniformLocation(blurProg, "uTex");
      const uBlurDir = gl.getUniformLocation(blurProg, "uDir");

      const uLoc = {};
      for (const name of [
        "uTex", "uBloomTex", "uExp", "uCon", "uHi", "uSh", "uFade", "uTemp", "uTint",
        "uVib", "uSat", "uAgx", "uBloom", "uHalation", "uGrain", "uVig", "uMono",
        "uShTint", "uHiTint", "uMat",
      ]) {
        uLoc[name] = gl.getUniformLocation(gradeProg, name);
      }

      const bindQuad = (loc) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      };

      sharedGl = {
        maxTex,
        gradeToCanvas(srcCanvas, targetCtx, u) {
          const w = srcCanvas.width;
          const h = srcCanvas.height;
          if (w > maxTex || h > maxTex) return false;
          if (glCanvas.width !== w || glCanvas.height !== h) {
            glCanvas.width = w;
            glCanvas.height = h;
          }

          // Upload source photo
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, srcTex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);

          // Multi-Pass Bloom & Halation Blur (only run when bloom or halation > 0)
          const needGlow = u.bloom > 0.001 || u.halation > 0.001;
          if (needGlow) {
            const { bw, bh } = ensureFbos(w, h);
            // Pass 1: Bright extraction -> fboA
            gl.bindFramebuffer(gl.FRAMEBUFFER, fboA);
            gl.viewport(0, 0, bw, bh);
            gl.useProgram(brightProg);
            bindQuad(locBrightPos);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, srcTex);
            gl.uniform1i(uBrightTex, 0);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

            // Pass 2 & 3: 2-iteration separable blur (wide silky optical spread)
            gl.useProgram(blurProg);
            bindQuad(locBlurPos);
            gl.uniform1i(uBlurTex, 0);
            for (const spread of [1.4, 2.8]) {
              gl.bindFramebuffer(gl.FRAMEBUFFER, fboB);
              gl.bindTexture(gl.TEXTURE_2D, fboTexA);
              gl.uniform2f(uBlurDir, spread / bw, 0);
              gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

              gl.bindFramebuffer(gl.FRAMEBUFFER, fboA);
              gl.bindTexture(gl.TEXTURE_2D, fboTexB);
              gl.uniform2f(uBlurDir, 0, spread / bh);
              gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            }
          }

          // Pass 4: Master Cinema Grade -> Screen
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, w, h);
          gl.useProgram(gradeProg);
          bindQuad(locGradePos);

          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, srcTex);
          gl.uniform1i(uLoc.uTex, 0);

          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, needGlow ? fboTexA : srcTex);
          gl.uniform1i(uLoc.uBloomTex, 1);

          gl.uniform1f(uLoc.uExp, u.exp);
          gl.uniform1f(uLoc.uCon, u.con);
          gl.uniform1f(uLoc.uHi, u.hi);
          gl.uniform1f(uLoc.uSh, u.sh);
          gl.uniform1f(uLoc.uFade, u.fade);
          gl.uniform1f(uLoc.uTemp, u.temp);
          gl.uniform1f(uLoc.uTint, u.tint);
          gl.uniform1f(uLoc.uVib, u.vib);
          gl.uniform1f(uLoc.uSat, u.sat);
          gl.uniform1f(uLoc.uAgx, u.agx);
          gl.uniform1f(uLoc.uBloom, u.bloom);
          gl.uniform1f(uLoc.uHalation, u.halation);
          gl.uniform1f(uLoc.uGrain, u.grain);
          gl.uniform1f(uLoc.uVig, u.vig);
          gl.uniform1f(uLoc.uMono, u.mono);
          gl.uniform3fv(uLoc.uShTint, u.shTint);
          gl.uniform3fv(uLoc.uHiTint, u.hiTint);

          const m = u.mat;
          gl.uniformMatrix3fv(uLoc.uMat, false, [
            m[0], m[3], m[6],
            m[1], m[4], m[7],
            m[2], m[5], m[8],
          ]);

          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          targetCtx.drawImage(glCanvas, 0, 0, w, h);
          return true;
        },
      };
      return sharedGl;
    } catch {
      sharedGl = false;
      return false;
    }
  }

  function applyColorFallback2D(ctx, w, h, u) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const expMul = Math.pow(2, u.exp * 0.85);
    const conMul = 1 + u.con * 0.85;
    const fadeMix = clamp(u.fade * 2.4, 0, 0.48);
    const m = u.mat;
    const rTemp = 1 + u.temp * 0.21 + u.tint * 0.08;
    const gTemp = 1 + u.temp * 0.025 - u.tint * 0.14;
    const bTemp = 1 - u.temp * 0.23 + u.tint * 0.08;

    for (let i = 0; i < d.length; i += 4) {
      let r = (d[i] / 255) * expMul;
      let g = (d[i + 1] / 255) * expMul;
      let b = (d[i + 2] / 255) * expMul;

      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const shM = Math.pow(1 - clamp(luma, 0, 1), 2.1);
      const hiM = Math.pow(clamp(luma, 0, 1), 2.0);
      const shGain = u.sh * 0.58 * shM;
      const shOff = u.sh * 0.075 * shM;
      const hiAdd = u.hi * 0.48 * hiM;
      r = r + r * shGain + shOff + hiAdd * (0.45 + 0.55 * clamp(r, 0, 1));
      g = g + g * shGain + shOff + hiAdd * (0.45 + 0.55 * clamp(g, 0, 1));
      b = b + b * shGain + shOff + hiAdd * (0.45 + 0.55 * clamp(b, 0, 1));

      r *= rTemp;
      g *= gTemp;
      b *= bTemp;

      const mr = m[0] * r + m[1] * g + m[2] * b;
      const mg = m[3] * r + m[4] * g + m[5] * b;
      const mb = m[6] * r + m[7] * g + m[8] * b;
      r = (mr - 0.5) * conMul + 0.5;
      g = (mg - 0.5) * conMul + 0.5;
      b = (mb - 0.5) * conMul + 0.5;

      if (fadeMix > 0) {
        r = lerp(r, 0.055 + r * 0.925, fadeMix);
        g = lerp(g, 0.055 + g * 0.925, fadeMix);
        b = lerp(b, 0.055 + b * 0.925, fadeMix);
      }

      const l2 = clamp(0.2126 * r + 0.7152 * g + 0.0722 * b, 0, 1);
      const sw = 1 - clamp(l2 / 0.62, 0, 1);
      const hw = clamp((l2 - 0.36) / 0.64, 0, 1);
      r += u.shTint[0] * sw + u.hiTint[0] * hw;
      g += u.shTint[1] * sw + u.hiTint[1] * hw;
      b += u.shTint[2] * sw + u.hiTint[2] * hw;

      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const satFac = Math.max(0, 1 + u.sat + u.vib * (1 - (mx - mn)) * 0.85);
      const l3 = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = lerp(l3, r, satFac);
      g = lerp(l3, g, satFac);
      b = lerp(l3, b, satFac);

      if (u.mono > 0.001) {
        const bw = 0.28 * r + 0.59 * g + 0.13 * b;
        r = lerp(r, bw, u.mono);
        g = lerp(g, bw, u.mono);
        b = lerp(b, bw, u.mono);
      }

      d[i] = clamp(r * 255, 0, 255);
      d[i + 1] = clamp(g * 255, 0, 255);
      d[i + 2] = clamp(b * 255, 0, 255);
    }
    ctx.putImageData(imgData, 0, 0);

    if (u.vig > 0.001) {
      const cx = w / 2;
      const cy = h / 2;
      const outer = Math.hypot(cx, cy);
      const grad = ctx.createRadialGradient(cx, cy, outer * 0.4, cx, cy, outer);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, `rgba(8,12,10,${(u.vig * 0.75).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }
  }

  function applyColorGrading(canvas, ctx, u) {
    if (isNeutralParams(u)) return;
    const glGrader = getWebGLGrader();
    if (glGrader && glGrader.gradeToCanvas(canvas, ctx, u)) return;
    applyColorFallback2D(ctx, canvas.width, canvas.height, u);
  }

  let cachedLogoPromise = null;
  function loadLogoImage() {
    if (!cachedLogoPromise) {
      cachedLogoPromise = new Promise((resolve) => {
        const el = new Image();
        el.crossOrigin = "anonymous";
        el.onload = () => resolve(el);
        el.onerror = () => resolve(null);
        el.src = "/assets/images/logo-holarise.png?v=79a4756fc8";
      });
    }
    return cachedLogoPromise;
  }

  function getTextColorDef(id, lightSurface = false) {
    if (lightSurface && (!id || id === "white")) {
      return TEXT_COLORS[1];
    }
    return TEXT_COLORS.find((c) => c.id === id) || TEXT_COLORS[0];
  }

  function drawBrandOverlay(ctx, w, h, { showLogo, slogan, logoImg, textColor = "white", lightSurface = false }) {
    const cleanSlogan = String(slogan || "").trim();
    if (!showLogo && !cleanSlogan) return;
    const shortEdge = Math.min(w, h);
    const padX = Math.round(w * 0.032);
    const padY = Math.round(h * 0.028);
    const colorDef = getTextColorDef(textColor, lightSurface);

    if (!lightSurface) {
      const scrimH = Math.round(Math.max(h * 0.14, shortEdge * 0.13));
      const grad = ctx.createLinearGradient(0, h - scrimH, 0, h);
      if (colorDef.scrim === "light") {
        grad.addColorStop(0, "rgba(255, 255, 255, 0)");
        grad.addColorStop(1, "rgba(255, 255, 255, 0.42)");
      } else {
        grad.addColorStop(0, "rgba(11, 17, 15, 0)");
        grad.addColorStop(1, "rgba(11, 17, 15, 0.56)");
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, h - scrimH, w, scrimH);
    }

    let brandBlockW = 0;
    if (showLogo) {
      const targetH = Math.max(18, Math.round(shortEdge * 0.044));
      let logoW = 0;
      if (logoImg && logoImg.naturalWidth > 0) {
        logoW = Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * targetH);
        ctx.save();
        if (!lightSurface) {
          ctx.shadowColor = colorDef.shadow;
          ctx.shadowBlur = Math.max(4, Math.round(targetH * 0.2));
        }
        ctx.drawImage(logoImg, padX, h - padY - targetH, logoW, targetH);
        ctx.restore();
      }
      const gap = logoW ? Math.max(6, Math.round(targetH * 0.28)) : 0;
      const nameSize = Math.max(13, Math.round(targetH * 0.62));
      ctx.save();
      ctx.font = `700 ${nameSize}px "Be Vietnam Pro", system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = colorDef.fill;
      if (!lightSurface) {
        ctx.shadowColor = colorDef.shadow;
        ctx.shadowBlur = Math.max(4, Math.round(nameSize * 0.35));
      }
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      const nameX = padX + logoW + gap;
      const nameY = h - padY - Math.round(targetH * 0.48);
      ctx.fillText("HolaRise", nameX, nameY);
      const nameMetrics = ctx.measureText("HolaRise");
      ctx.restore();
      brandBlockW = logoW + gap + Math.ceil(nameMetrics.width);
    }

    if (cleanSlogan) {
      const fontSize = Math.max(12, Math.round(shortEdge * 0.024));
      ctx.save();
      ctx.font = `600 ${fontSize}px "Be Vietnam Pro", system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = colorDef.fill;
      if (!lightSurface) {
        ctx.shadowColor = colorDef.shadow;
        ctx.shadowBlur = Math.max(4, Math.round(fontSize * 0.35));
      }
      ctx.textBaseline = "bottom";
      const maxTextW = Math.max(100, w - padX * 2 - (brandBlockW ? brandBlockW + Math.round(w * 0.03) : 0));
      ctx.textAlign = showLogo ? "right" : "left";
      const textX = showLogo ? w - padX : padX;
      ctx.fillText(cleanSlogan, textX, h - padY - Math.round(fontSize * 0.1), maxTextW);
      ctx.restore();
    }
  }

  function wrapWithEditorialFrame(photoCanvas, frameId, { showLogo, slogan, logoImg, textColor = "white" }) {
    if (!frameId || frameId === "none") {
      drawBrandOverlay(photoCanvas.getContext("2d"), photoCanvas.width, photoCanvas.height, {
        showLogo, slogan, logoImg, textColor, lightSurface: false,
      });
      return photoCanvas;
    }
    const pw = photoCanvas.width;
    const ph = photoCanvas.height;
    const shortEdge = Math.min(pw, ph);
    let padTop = 0;
    let padSide = 0;
    let padBottom = 0;
    let bg = "#ffffff";

    if (frameId === "thin") {
      padSide = padTop = padBottom = Math.max(8, Math.round(shortEdge * 0.025));
    } else if (frameId === "gallery") {
      padSide = padTop = padBottom = Math.max(16, Math.round(shortEdge * 0.065));
      bg = "#faf9f6";
    } else if (frameId === "polaroid") {
      padSide = padTop = Math.max(12, Math.round(shortEdge * 0.045));
      padBottom = Math.max(36, Math.round(shortEdge * 0.16));
      bg = "#fbfaf7";
    }

    const framed = document.createElement("canvas");
    framed.width = pw + padSide * 2;
    framed.height = ph + padTop + padBottom;
    const fctx = framed.getContext("2d");
    fctx.fillStyle = bg;
    fctx.fillRect(0, 0, framed.width, framed.height);
    fctx.drawImage(photoCanvas, padSide, padTop, pw, ph);

    if (frameId === "polaroid" || frameId === "gallery") {
      drawBrandOverlay(fctx, framed.width, framed.height, {
        showLogo, slogan, logoImg, textColor, lightSurface: true,
      });
    } else {
      fctx.save();
      fctx.translate(padSide, padTop);
      drawBrandOverlay(fctx, pw, ph, { showLogo, slogan, logoImg, textColor, lightSurface: false });
      fctx.restore();
    }
    return framed;
  }

  function drawTransformedSource(ctx, img, st, outW, outH) {
    const oriented = getOrientedSize(img, st.rotate90);
    const baseScale = Math.min(outW / oriented.w, outH / oriented.h);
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
    const workCanvas = document.createElement("canvas");
    const cropBoxEl = $("#studio-crop-box");
    const compareLineEl = $("#studio-compare-line");
    const origPillEl = $("#studio-orig-pill");
    const stageHudEl = $("#studio-stage-hud");
    const dimBadgeEl = $("#studio-dim-badge");
    const loadingEl = $("#photo-adjust-loading");
    const controlsEl = $("#photo-adjust-controls");
    const presetStripEl = $("#studio-presets");
    const aspectStripEl = $("#studio-aspects");
    const frameStripEl = $("#studio-frames");
    const autoBtn = $("#studio-auto-grade");
    const autoLabelEl = $("#studio-auto-label");
    const autoNoteEl = $("#studio-auto-note");

    let img = null;
    let logoImg = null;
    let st = createDefaultState();
    let rafId = 0;
    let drag = null;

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
      const normRatio = aspectRatio / (o.w / o.h);
      const cx = st.crop.x + st.crop.w / 2;
      const cy = st.crop.y + st.crop.h / 2;
      let w = st.crop.w;
      let h = w / normRatio;
      if (h > 1) { h = 1; w = h * normRatio; }
      if (w > 1) { w = 1; h = w / normRatio; }
      w = clamp(w, MIN_CROP, 1);
      h = clamp(h, MIN_CROP, 1);
      st.crop = { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h };
    }

    function updateCropBoxDom() {
      if (!cropBoxEl) return;
      const showCrop = Boolean(img) && st.tab === "crop" && !st.compare && !st.holdOrig;
      cropBoxEl.hidden = !showCrop;
      if (!showCrop) return;
      const rect = canvas.getBoundingClientRect();
      const stageRect = stageEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      cropBoxEl.style.left = `${rect.left - stageRect.left + st.crop.x * rect.width}px`;
      cropBoxEl.style.top = `${rect.top - stageRect.top + st.crop.y * rect.height}px`;
      cropBoxEl.style.width = `${st.crop.w * rect.width}px`;
      cropBoxEl.style.height = `${st.crop.h * rect.height}px`;
    }

    function updateCompareDom() {
      if (!compareLineEl) return;
      const showCmp = Boolean(img) && st.compare && !st.holdOrig;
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
      if (st.upscale2x) {
        const upW = Math.round(rawW * 2);
        const upH = Math.round(rawH * 2);
        const cap = Math.min(1, 2560 / Math.max(upW, upH));
        const finalW = Math.max(rawW, Math.round(upW * cap));
        const finalH = Math.max(rawH, Math.round(upH * cap));
        dimBadgeEl.textContent = `${finalW} × ${finalH} · Nét 2×`;
      } else {
        dimBadgeEl.textContent = `${rawW} × ${rawH}`;
      }
      dimBadgeEl.hidden = false;
    }

    /**
     * Render live GPU-graded mini thumbnails of the actual loaded photo into each preset card.
     */
    function renderLivePresetThumbnails() {
      if (!img || !presetStripEl) return;
      const tw = 156;
      const th = 104;
      const baseThumb = document.createElement("canvas");
      baseThumb.width = tw;
      baseThumb.height = th;
      const bctx = baseThumb.getContext("2d");
      const natW = img.naturalWidth || img.width || 1;
      const natH = img.naturalHeight || img.height || 1;
      const coverScale = Math.max(tw / natW, th / natH);
      const dw = natW * coverScale;
      const dh = natH * coverScale;
      bctx.imageSmoothingEnabled = true;
      bctx.imageSmoothingQuality = "high";
      bctx.drawImage(img, (tw - dw) / 2, (th - dh) / 2, dw, dh);

      const scratch = document.createElement("canvas");
      scratch.width = tw;
      scratch.height = th;
      const sctx = scratch.getContext("2d");

      PRESETS.forEach((p) => {
        const thumbCanvas = presetStripEl.querySelector(`[data-studio-preset="${p.id}"] canvas.studio-preset-thumb`);
        if (!thumbCanvas) return;
        thumbCanvas.width = tw;
        thumbCanvas.height = th;
        const tctx = thumbCanvas.getContext("2d");
        sctx.drawImage(baseThumb, 0, 0);
        if (p.id !== "none") {
          const previewParams = computeEffectiveParams({
            ...createDefaultState(),
            preset: p.id,
            presetStrength: 100,
          });
          applyColorGrading(scratch, sctx, previewParams);
        }
        tctx.drawImage(scratch, 0, 0);
      });
    }

    function renderFrame() {
      if (!img) return;
      const oriented = getOrientedSize(img, st.rotate90);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const previewMax = Math.min(2048, Math.round(980 * dpr));
      const isCropMode = st.tab === "crop" && !st.compare && !st.holdOrig;
      const params = computeEffectiveParams(st);

      if (origPillEl) origPillEl.hidden = !st.holdOrig;

      if (isCropMode) {
        const scale = Math.min(1, previewMax / Math.max(oriented.w, oriented.h));
        const pw = Math.max(1, Math.round(oriented.w * scale));
        const ph = Math.max(1, Math.round(oriented.h * scale));
        canvas.width = pw;
        canvas.height = ph;
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, pw, ph);
        drawTransformedSource(ctx, img, st, pw, ph);
        applyColorGrading(canvas, ctx, params);
        if (st.upscale2x && window.HolaImageSharp?.sharpenCanvasFast) {
          window.HolaImageSharp.sharpenCanvasFast(canvas, 0.42);
        }
        if (st.showLogo || st.slogan) {
          ctx.save();
          const cx = Math.round(st.crop.x * pw);
          const cy = Math.round(st.crop.y * ph);
          const cw = Math.max(1, Math.round(st.crop.w * pw));
          const ch = Math.max(1, Math.round(st.crop.h * ph));
          ctx.beginPath();
          ctx.rect(cx, cy, cw, ch);
          ctx.clip();
          ctx.translate(cx, cy);
          drawBrandOverlay(ctx, cw, ch, { showLogo: st.showLogo, slogan: st.slogan, logoImg, textColor: st.textColor });
          ctx.restore();
        }
      } else {
        const cropW = Math.max(1, Math.round(oriented.w * st.crop.w));
        const cropH = Math.max(1, Math.round(oriented.h * st.crop.h));
        const scale = Math.min(1, previewMax / Math.max(cropW, cropH));
        const outW = Math.max(1, Math.round(cropW * scale));
        const outH = Math.max(1, Math.round(cropH * scale));
        const fullW = Math.max(1, Math.round(oriented.w * scale));
        const fullH = Math.max(1, Math.round(oriented.h * scale));

        workCanvas.width = fullW;
        workCanvas.height = fullH;
        const wctx = workCanvas.getContext("2d");
        wctx.clearRect(0, 0, fullW, fullH);
        drawTransformedSource(wctx, img, st, fullW, fullH);

        const photoCanvas = document.createElement("canvas");
        photoCanvas.width = outW;
        photoCanvas.height = outH;
        const pctx = photoCanvas.getContext("2d");
        const sx = Math.round(st.crop.x * fullW);
        const sy = Math.round(st.crop.y * fullH);
        pctx.drawImage(workCanvas, sx, sy, outW, outH, 0, 0, outW, outH);

        if (st.holdOrig) {
          canvas.width = outW;
          canvas.height = outH;
          canvas.getContext("2d").drawImage(photoCanvas, 0, 0);
        } else {
          if (st.compare) {
            origCanvas.width = outW;
            origCanvas.height = outH;
            origCanvas.getContext("2d").drawImage(photoCanvas, 0, 0);
          }

          applyColorGrading(photoCanvas, pctx, params);
          if (st.upscale2x && window.HolaImageSharp?.sharpenCanvasFast) {
            window.HolaImageSharp.sharpenCanvasFast(photoCanvas, 0.42);
          }

          if (st.compare) {
            drawBrandOverlay(pctx, outW, outH, { showLogo: st.showLogo, slogan: st.slogan, logoImg, textColor: st.textColor });
            canvas.width = outW;
            canvas.height = outH;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(photoCanvas, 0, 0);
            const splitX = Math.round(outW * st.comparePos);
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, splitX, outH);
            ctx.clip();
            ctx.drawImage(origCanvas, 0, 0);
            ctx.restore();
          } else {
            const finalCanvas = wrapWithEditorialFrame(photoCanvas, st.frame, {
              showLogo: st.showLogo, slogan: st.slogan, logoImg, textColor: st.textColor,
            });
            canvas.width = finalCanvas.width;
            canvas.height = finalCanvas.height;
            canvas.getContext("2d").drawImage(finalCanvas, 0, 0);
          }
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
      setVal("presetStrength", st.presetStrength, "#studio-val-strength", (v) => `${v}%`);
      setVal("exposure", st.exposure, "#studio-val-exposure", (v) => `${v > 0 ? "+" : ""}${v}`);
      setVal("contrast", st.contrast, "#studio-val-contrast", (v) => `${v > 0 ? "+" : ""}${v}`);
      setVal("highlights", st.highlights, "#studio-val-highlights", (v) => `${v > 0 ? "+" : ""}${v}`);
      setVal("shadows", st.shadows, "#studio-val-shadows", (v) => `${v > 0 ? "+" : ""}${v}`);
      setVal("temp", st.temp, "#studio-val-temp", (v) => `${v > 0 ? "+" : ""}${v}`);
      setVal("tint", st.tint, "#studio-val-tint", (v) => `${v > 0 ? "+" : ""}${v}`);
      setVal("vibrance", st.vibrance, "#studio-val-vibrance", (v) => `${v > 0 ? "+" : ""}${v}`);
      setVal("saturation", st.saturation, "#studio-val-saturation", (v) => `${v > 0 ? "+" : ""}${v}`);
      setVal("bloom", st.bloom, "#studio-val-bloom", (v) => `${v}%`);
      setVal("halation", st.halation, "#studio-val-halation", (v) => `${v}%`);
      setVal("grain", st.grain, "#studio-val-grain", (v) => `${v}%`);
      setVal("vignette", st.vignette, "#studio-val-vignette", (v) => `${v}%`);

      const strWrap = $("#studio-strength-wrap");
      if (strWrap) strWrap.hidden = st.preset === "none";

      if (autoBtn) {
        autoBtn.setAttribute("aria-pressed", String(st.autoActive));
        autoBtn.classList.toggle("is-active", st.autoActive);
      }
      if (autoLabelEl) {
        autoLabelEl.textContent = st.autoActive ? "Đã tự động" : "Tự động";
      }
      if (autoNoteEl) {
        autoNoteEl.textContent = st.autoSummary || "";
        autoNoteEl.hidden = !st.autoActive || !st.autoSummary;
      }

      const logoChk = $("#studio-opt-logo");
      if (logoChk) logoChk.checked = Boolean(st.showLogo);
      const sloganInp = $("#studio-opt-slogan");
      if (sloganInp && sloganInp.value !== st.slogan) sloganInp.value = st.slogan;

      const cmpBtn = $("#photo-adjust-compare");
      if (cmpBtn) {
        cmpBtn.setAttribute("aria-pressed", String(st.compare));
        cmpBtn.classList.toggle("is-active", st.compare);
        cmpBtn.textContent = st.compare ? "Tắt so sánh" : "So sánh";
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
      dialogEl.querySelectorAll("[data-studio-frame]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.getAttribute("data-studio-frame") === st.frame);
      });
      dialogEl.querySelectorAll("[data-studio-text-color]").forEach((btn) => {
        const active = btn.getAttribute("data-studio-text-color") === st.textColor;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
      dialogEl.querySelectorAll("[data-studio-preset]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.getAttribute("data-studio-preset") === st.preset);
      });
      const flipHBtn = $("#studio-flip-h");
      if (flipHBtn) flipHBtn.setAttribute("aria-pressed", String(st.flipH));
      const flipVBtn = $("#studio-flip-v");
      if (flipVBtn) flipVBtn.setAttribute("aria-pressed", String(st.flipV));
      const upBtn = $("#studio-upscale-2x");
      if (upBtn) {
        upBtn.setAttribute("aria-pressed", String(Boolean(st.upscale2x)));
        upBtn.classList.toggle("is-active", Boolean(st.upscale2x));
      }
    }

    function buildDynamicStrips() {
      if (aspectStripEl && !aspectStripEl.childElementCount) {
        aspectStripEl.innerHTML = ASPECTS.map(
          (a) => `<button type="button" class="studio-chip" data-studio-aspect="${a.id}">${a.label}</button>`
        ).join("");
      }
      if (frameStripEl && !frameStripEl.childElementCount) {
        frameStripEl.innerHTML = FRAMES.map(
          (f) => `<button type="button" class="studio-chip" data-studio-frame="${f.id}">${f.label}</button>`
        ).join("");
      }
      if (presetStripEl && !presetStripEl.childElementCount) {
        presetStripEl.innerHTML = PRESETS.map(
          (p) =>
            `<button type="button" class="studio-preset-card" data-studio-preset="${p.id}">` +
            `<canvas class="studio-preset-thumb" width="156" height="104" aria-hidden="true"></canvas>` +
            `<span class="studio-preset-meta">` +
            `<span class="studio-preset-name">${p.label}</span>` +
            `</span></button>`
        ).join("");
      }
    }

    function toggleAutoGrade() {
      if (!img) return;
      if (st.autoActive) {
        st.autoActive = false;
        st.autoSummary = "";
        st.preset = "none";
        st.presetStrength = 100;
        st.exposure = 0;
        st.contrast = 0;
        st.highlights = 0;
        st.shadows = 0;
        st.temp = 0;
        st.tint = 0;
        st.vibrance = 0;
        st.saturation = 0;
        st.bloom = 0;
        st.halation = 0;
        st.grain = 0;
        st.vignette = 0;
      } else {
        const auto = analyzeImageForAutoGrade(img, st);
        st.autoActive = true;
        st.autoSummary = auto.summary;
        st.preset = auto.preset;
        st.presetStrength = auto.presetStrength;
        st.exposure = auto.exposure;
        st.contrast = auto.contrast;
        st.highlights = auto.highlights;
        st.shadows = auto.shadows;
        st.temp = auto.temp;
        st.tint = auto.tint;
        st.vibrance = auto.vibrance;
        st.saturation = auto.saturation;
        st.bloom = auto.bloom;
        st.halation = auto.halation;
        st.grain = auto.grain;
        st.vignette = auto.vignette;
      }
      syncControlsFromState();
      scheduleRender();
    }

    function onStagePointerDown(e) {
      if (!img) return;
      if (e.target.closest("#studio-stage-hud")) return;
      const compareHandle = e.target.closest("#studio-compare-line");
      if (compareHandle && st.compare) {
        e.preventDefault();
        drag = { mode: "compare", rect: canvas.getBoundingClientRect() };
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
        st.comparePos = clamp((e.clientX - drag.rect.left) / Math.max(1, drag.rect.width), 0.05, 0.95);
        scheduleRender();
        return;
      }

      const dx = (e.clientX - drag.startX) / Math.max(1, drag.rect.width);
      const dy = (e.clientY - drag.startY) / Math.max(1, drag.rect.height);
      const c = drag.startCrop;

      if (drag.mode === "move") {
        st.crop = { x: clamp(c.x + dx, 0, 1 - c.w), y: clamp(c.y + dy, 0, 1 - c.h), w: c.w, h: c.h };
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

      let w = right - left;
      let h = bottom - top;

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
        if (left < 0) { left = 0; w = right; h = w / normRatio; if (drag.mode.includes("n")) top = bottom0 - h; }
        if (top < 0) { top = 0; h = bottom; w = h * normRatio; if (drag.mode.includes("w")) left = right0 - w; }
        if (left + w > 1) { w = 1 - left; h = w / normRatio; if (drag.mode.includes("n")) top = bottom0 - h; }
        if (top + h > 1) { h = 1 - top; w = h * normRatio; if (drag.mode.includes("w")) left = right0 - w; }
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

      // Keyboard shortcuts inside open studio: A = Auto-Grade, Space = Hold Original
      window.addEventListener("keydown", (e) => {
        if (!dialogEl.open || !img) return;
        const tag = (e.target?.tagName || "").toLowerCase();
        if (tag === "input" || tag === "textarea") return;
        if (e.code === "Space" && !e.repeat) {
          e.preventDefault();
          st.holdOrig = true;
          scheduleRender();
        } else if ((e.key === "a" || e.key === "A") && !e.metaKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault();
          toggleAutoGrade();
        }
      });

      window.addEventListener("keyup", (e) => {
        if (!dialogEl.open || !st.holdOrig) return;
        if (e.code === "Space") {
          st.holdOrig = false;
          scheduleRender();
        }
      });

      // Hold-to-Compare button
      const holdBtn = $("#studio-hold-orig");
      const startHold = (e) => {
        if (!img) return;
        e.preventDefault();
        st.holdOrig = true;
        holdBtn?.classList.add("is-active");
        scheduleRender();
      };
      const endHold = () => {
        if (!st.holdOrig) return;
        st.holdOrig = false;
        holdBtn?.classList.remove("is-active");
        scheduleRender();
      };
      holdBtn?.addEventListener("pointerdown", startHold);
      holdBtn?.addEventListener("pointerup", endHold);
      holdBtn?.addEventListener("pointerleave", endHold);
      holdBtn?.addEventListener("pointercancel", endHold);

      autoBtn?.addEventListener("click", toggleAutoGrade);

      dialogEl.addEventListener("click", (e) => {
        const tabBtn = e.target.closest("[data-studio-tab]");
        if (tabBtn) {
          st.tab = tabBtn.getAttribute("data-studio-tab") || "color";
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
        const frameBtn = e.target.closest("[data-studio-frame]");
        if (frameBtn) {
          st.frame = frameBtn.getAttribute("data-studio-frame") || "none";
          syncControlsFromState();
          scheduleRender();
          return;
        }
        const colorBtn = e.target.closest("[data-studio-text-color]");
        if (colorBtn) {
          st.textColor = colorBtn.getAttribute("data-studio-text-color") || "white";
          syncControlsFromState();
          scheduleRender();
          return;
        }
        const presetBtn = e.target.closest("[data-studio-preset]");
        if (presetBtn) {
          st.preset = presetBtn.getAttribute("data-studio-preset") || "none";
          if (st.preset !== "none" && st.presetStrength === 0) st.presetStrength = 100;
          syncControlsFromState();
          scheduleRender();
          return;
        }
      });

      // Double-click any range slider to reset to its default value (Darkroom / Lightroom standard)
      dialogEl.addEventListener("dblclick", (e) => {
        const slider = e.target.closest('input[type="range"]');
        if (!slider || !slider.name) return;
        const def = Number(slider.getAttribute("data-default") || "0");
        st[slider.name] = def;
        syncControlsFromState();
        scheduleRender();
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

      $("#studio-upscale-2x")?.addEventListener("click", () => {
        st.upscale2x = !st.upscale2x;
        syncControlsFromState();
        scheduleRender();
      });

      const form = $("#photo-adjust-form");
      form?.addEventListener("input", (e) => {
        const t = e.target;
        if (!t) return;
        const numFields = new Set([
          "straighten", "presetStrength", "exposure", "contrast",
          "highlights", "shadows", "temp", "tint", "vibrance",
          "saturation", "bloom", "halation", "grain", "vignette",
        ]);
        if (numFields.has(t.name)) st[t.name] = Number(t.value) || 0;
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
        if (stageHudEl) stageHudEl.hidden = false;
        if (controlsEl) controlsEl.disabled = false;
        syncControlsFromState();
        scheduleRender();
        // Generate live GPU thumbnails asynchronously on next idle frame
        requestAnimationFrame(() => renderLivePresetThumbnails());
      },
      clear() {
        cancelAnimationFrame(rafId);
        img = null;
        drag = null;
        st = createDefaultState();
        if (cropBoxEl) cropBoxEl.hidden = true;
        if (compareLineEl) compareLineEl.hidden = true;
        if (origPillEl) origPillEl.hidden = true;
        if (stageHudEl) stageHudEl.hidden = true;
        if (dimBadgeEl) dimBadgeEl.hidden = true;
        if (autoNoteEl) autoNoteEl.hidden = true;
      },
      /**
       * Exports the edited image using the exact same Multi-Pass WebGL2 Cinema Engine.
       * - maxEdge = 0 -> 100% full original cropped resolution (for lossless/high-res Download)
       * - maxEdge = 2560 -> Retina 2.5K web rendition (<= 4.5 MB, for Save to Album)
       */
      async exportFile(maxEdge = 2560, quality = 0.94) {
        if (!img) throw new Error("Chưa có ảnh để xuất.");
        const oriented = getOrientedSize(img, st.rotate90);
        const cropW = Math.max(1, Math.round(oriented.w * st.crop.w));
        const cropH = Math.max(1, Math.round(oriented.h * st.crop.h));
        const scale = maxEdge > 0 ? Math.min(1, maxEdge / Math.max(cropW, cropH)) : 1;
        const outW = Math.max(1, Math.round(cropW * scale));
        const outH = Math.max(1, Math.round(cropH * scale));

        // Render cropped region at native resolution (capped safely at 4096px), then downscale sharply via Pica mks2013
        const workScale = maxEdge > 0 ? Math.min(1, 4096 / Math.max(cropW, cropH)) : 1;
        const fullW = Math.max(1, Math.round(oriented.w * workScale));
        const fullH = Math.max(1, Math.round(oriented.h * workScale));
        const workCropW = Math.max(outW, Math.round(cropW * workScale));
        const workCropH = Math.max(outH, Math.round(cropH * workScale));

        const tmp = document.createElement("canvas");
        tmp.width = fullW;
        tmp.height = fullH;
        drawTransformedSource(tmp.getContext("2d"), img, st, fullW, fullH);

        const rawCropCanvas = document.createElement("canvas");
        rawCropCanvas.width = workCropW;
        rawCropCanvas.height = workCropH;
        const rctxCrop = rawCropCanvas.getContext("2d");
        rctxCrop.imageSmoothingEnabled = true;
        rctxCrop.imageSmoothingQuality = "high";
        const sx = Math.round(st.crop.x * fullW);
        const sy = Math.round(st.crop.y * fullH);
        rctxCrop.drawImage(tmp, sx, sy, workCropW, workCropH, 0, 0, workCropW, workCropH);

        let photoCanvas = (workCropW > outW || workCropH > outH) && window.HolaImageSharp?.resizeCanvasSharp
          ? await window.HolaImageSharp.resizeCanvasSharp(rawCropCanvas, outW, outH, { sharpen: true })
          : rawCropCanvas;
        let pctx = photoCanvas.getContext("2d");

        applyColorGrading(photoCanvas, pctx, computeEffectiveParams(st));
        if (st.upscale2x && window.HolaImageSharp?.upscaleAndSharpenCanvas) {
          photoCanvas = await window.HolaImageSharp.upscaleAndSharpenCanvas(photoCanvas, {
            scale: 2,
            maxEdge: maxEdge > 0 ? maxEdge : 4096,
            unsharpAmount: 95,
            unsharpRadius: 0.65,
            unsharpThreshold: 2,
          });
        }
        const logo = st.showLogo ? logoImg || (await loadLogoImage()) : null;
        let finalCanvas = wrapWithEditorialFrame(photoCanvas, st.frame, {
          showLogo: st.showLogo, slogan: st.slogan, logoImg: logo, textColor: st.textColor,
        });

        if (maxEdge > 0 && Math.max(finalCanvas.width, finalCanvas.height) > maxEdge) {
          const fScale = maxEdge / Math.max(finalCanvas.width, finalCanvas.height);
          const targetFW = Math.max(1, Math.round(finalCanvas.width * fScale));
          const targetFH = Math.max(1, Math.round(finalCanvas.height * fScale));
          if (window.HolaImageSharp?.resizeCanvasSharp) {
            finalCanvas = await window.HolaImageSharp.resizeCanvasSharp(finalCanvas, targetFW, targetFH, { sharpen: true });
          } else {
            const resized = document.createElement("canvas");
            resized.width = targetFW;
            resized.height = targetFH;
            const rctx = resized.getContext("2d");
            rctx.imageSmoothingEnabled = true;
            rctx.imageSmoothingQuality = "high";
            rctx.drawImage(finalCanvas, 0, 0, resized.width, resized.height);
            finalCanvas = resized;
          }
        }

        const maxBytes = maxEdge > 0 ? 4.5 * 1024 * 1024 : 32 * 1024 * 1024;
        const primaryMime = maxEdge === 0 ? "image/jpeg" : "image/webp";
        let blob = await new Promise((resolve) => finalCanvas.toBlob(resolve, primaryMime, quality));
        if (!blob?.size || blob.size > maxBytes) {
          const fctx = finalCanvas.getContext("2d");
          fctx.globalCompositeOperation = "destination-over";
          fctx.fillStyle = "#ffffff";
          fctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);
          blob = await new Promise((resolve) => finalCanvas.toBlob(resolve, "image/jpeg", Math.min(0.94, quality)));
        }
        if (!blob?.size) throw new Error("Không thể xuất bản chỉnh.");
        const ext = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg" }[blob.type] || "jpg";
        const suffix = maxEdge === 0 ? "fullres" : "2k";
        return new File([blob], `holarise-${st.preset || "edit"}-${suffix}.${ext}`, { type: blob.type });
      },
    };
  }

  window.HolaPhotoStudio = {
    createStudio,
    PRESETS,
    ASPECTS,
    FRAMES,
    createDefaultState,
    computeEffectiveParams,
    applyColorGrading,
    loadLogoImage,
  };
})();
