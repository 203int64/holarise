(() => {
  "use strict";

  const IDENTITY_MAT = [1, 0, 0, 0, 1, 0, 0, 0, 1];

  /**
   * 12+ World-Class Film Simulation Presets
   * Modeled with physically-inspired 3x3 dye matrices, highlight roll-off,
   * split-toning (shadows/highlights), lifted matte blacks, and organic grain.
   */
  const PRESETS = [
    {
      id: "none",
      label: "Gốc",
      group: "all",
      swatch: "linear-gradient(135deg,#cbd5e1,#64748b)",
      exp: 0, con: 0, hi: 0, sh: 0, fade: 0, temp: 0, tint: 0, vib: 0, sat: 0,
      shTint: [0, 0, 0], hiTint: [0, 0, 0], mat: IDENTITY_MAT, grain: 0, vig: 0, mono: false,
    },
    {
      id: "portra_400",
      label: "Portra 400",
      group: "kodak",
      swatch: "linear-gradient(135deg,#f6c89f,#b56b45)",
      exp: 6, con: 6, hi: -18, sh: 16, fade: 6, temp: 12, tint: 4, vib: 8, sat: 4,
      shTint: [0.02, 0.01, -0.01], hiTint: [0.04, 0.025, -0.015],
      mat: [1.03, 0.01, -0.01, -0.01, 1.01, 0.01, 0.0, 0.02, 0.96],
      grain: 10, vig: 8, mono: false,
    },
    {
      id: "gold_200",
      label: "Kodak Gold",
      group: "kodak",
      swatch: "linear-gradient(135deg,#f59e0b,#92400e)",
      exp: 5, con: 12, hi: -10, sh: 10, fade: 4, temp: 22, tint: 3, vib: 14, sat: 10,
      shTint: [0.02, 0.005, -0.02], hiTint: [0.06, 0.035, -0.03],
      mat: [1.06, 0.02, -0.02, 0.0, 1.01, -0.01, -0.01, 0.02, 0.92],
      grain: 12, vig: 10, mono: false,
    },
    {
      id: "classic_chrome",
      label: "Classic Chrome",
      group: "fuji",
      swatch: "linear-gradient(135deg,#5a746c,#273633)",
      exp: 0, con: 18, hi: -12, sh: -10, fade: 5, temp: 4, tint: -4, vib: -8, sat: -16,
      shTint: [-0.015, 0.01, 0.02], hiTint: [0.03, 0.02, -0.01],
      mat: [1.02, -0.02, 0.0, 0.01, 0.97, 0.02, 0.0, 0.03, 0.95],
      grain: 9, vig: 14, mono: false,
    },
    {
      id: "classic_neg",
      label: "Classic Neg",
      group: "fuji",
      swatch: "linear-gradient(135deg,#c96f4b,#1e403d)",
      exp: 2, con: 22, hi: -14, sh: -8, fade: 4, temp: 6, tint: -2, vib: 6, sat: -4,
      shTint: [-0.025, 0.018, 0.025], hiTint: [0.045, 0.015, -0.02],
      mat: [1.06, -0.03, 0.0, -0.01, 0.98, 0.03, 0.0, 0.04, 0.93],
      grain: 11, vig: 14, mono: false,
    },
    {
      id: "velvia_50",
      label: "Fuji Velvia",
      group: "fuji",
      swatch: "linear-gradient(135deg,#10b981,#065f46)",
      exp: 2, con: 18, hi: -8, sh: -4, fade: 0, temp: -2, tint: 4, vib: 28, sat: 18,
      shTint: [-0.01, 0.0, 0.02], hiTint: [0.02, 0.01, 0.0],
      mat: [1.04, -0.02, 0.0, -0.01, 1.05, -0.02, 0.0, -0.01, 1.03],
      grain: 5, vig: 8, mono: false,
    },
    {
      id: "eterna",
      label: "Fuji Eterna",
      group: "fuji",
      swatch: "linear-gradient(135deg,#64748b,#1e293b)",
      exp: 4, con: -10, hi: -24, sh: 22, fade: 10, temp: -4, tint: -5, vib: -6, sat: -18,
      shTint: [-0.02, 0.015, 0.025], hiTint: [0.02, 0.015, 0.0],
      mat: [0.98, 0.02, 0.0, 0.0, 1.0, 0.01, 0.0, 0.02, 0.98],
      grain: 8, vig: 10, mono: false,
    },
    {
      id: "cinestill_800t",
      label: "CineStill 800T",
      group: "cinema",
      swatch: "linear-gradient(135deg,#38bdf8,#b45309)",
      exp: 0, con: 16, hi: -10, sh: 8, fade: 6, temp: -16, tint: -6, vib: 12, sat: 4,
      shTint: [-0.04, 0.015, 0.05], hiTint: [0.055, 0.02, -0.025],
      mat: [1.05, -0.02, -0.01, -0.01, 0.99, 0.02, 0.0, 0.03, 1.04],
      grain: 15, vig: 18, mono: false,
    },
    {
      id: "leica_natural",
      label: "Leica Natural",
      group: "editorial",
      swatch: "linear-gradient(135deg,#e2e8f0,#334155)",
      exp: 6, con: 10, hi: -10, sh: 10, fade: 0, temp: -2, tint: 0, vib: 10, sat: 4,
      shTint: [0, 0, 0.008], hiTint: [0.01, 0.01, 0.005],
      mat: [1.01, 0.0, 0.0, 0.0, 1.01, 0.0, 0.0, 0.0, 1.01],
      grain: 3, vig: 6, mono: false,
    },
    {
      id: "vsco_a6",
      label: "VSCO A6",
      group: "editorial",
      swatch: "linear-gradient(135deg,#e7dfd3,#7c6f64)",
      exp: 8, con: 6, hi: -16, sh: 14, fade: 12, temp: 8, tint: 2, vib: -4, sat: -10,
      shTint: [0.015, 0.01, 0.005], hiTint: [0.03, 0.022, 0.0],
      mat: [1.01, 0.01, 0.0, 0.0, 1.0, 0.0, 0.0, 0.01, 0.97],
      grain: 8, vig: 8, mono: false,
    },
    {
      id: "agfa_vista",
      label: "Agfa Vista",
      group: "kodak",
      swatch: "linear-gradient(135deg,#fb7185,#be123c)",
      exp: 6, con: 14, hi: -8, sh: 8, fade: 3, temp: 8, tint: 10, vib: 16, sat: 10,
      shTint: [0.015, -0.01, 0.015], hiTint: [0.04, 0.01, 0.01],
      mat: [1.05, 0.01, -0.01, -0.01, 0.98, 0.01, 0.02, -0.01, 1.01],
      grain: 11, vig: 10, mono: false,
    },
    {
      id: "ilford_hp5",
      label: "Ilford HP5",
      group: "bw",
      swatch: "linear-gradient(135deg,#f8fafc,#18181b)",
      exp: 2, con: 20, hi: -10, sh: 8, fade: 7, temp: 0, tint: 0, vib: 0, sat: -100,
      shTint: [0, 0, 0], hiTint: [0, 0, 0],
      mat: IDENTITY_MAT,
      grain: 16, vig: 16, mono: true,
    },
    {
      id: "holalac_dawn",
      label: "Hòa Lạc Sớm",
      group: "editorial",
      swatch: "linear-gradient(135deg,#fde68a,#165841)",
      exp: 6, con: 8, hi: -18, sh: 18, fade: 5, temp: 10, tint: -2, vib: 12, sat: 4,
      shTint: [-0.01, 0.02, 0.01], hiTint: [0.045, 0.028, -0.015],
      mat: [1.03, 0.01, 0.0, 0.0, 1.02, 0.0, -0.01, 0.02, 0.96],
      grain: 7, vig: 10, mono: false,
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
      exposure: 0,
      contrast: 0,
      highlights: 0,
      shadows: 0,
      temp: 0,
      tint: 0,
      vibrance: 0,
      saturation: 0,
      grain: 0,
      vignette: 0,
      showLogo: false,
      slogan: "",
      compare: false,
      comparePos: 0.5,
      tab: "color",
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
      hi: clamp((st.highlights + p.hi * k) / 100, -0.8, 0.8),
      sh: clamp((st.shadows + p.sh * k) / 100, -0.8, 0.8),
      fade: clamp((p.fade * k) / 100, 0, 0.22),
      temp: clamp((st.temp + p.temp * k) / 100, -0.8, 0.8),
      tint: clamp((st.tint + p.tint * k) / 100, -0.6, 0.6),
      vib: clamp((st.vibrance + p.vib * k) / 100, -0.8, 0.8),
      sat: p.mono ? lerp(st.saturation / 100, -1, k) : clamp((st.saturation + p.sat * k) / 100, -1, 0.9),
      shTint: p.shTint.map((v) => v * k),
      hiTint: p.hiTint.map((v) => v * k),
      mat,
      grain: clamp((st.grain + p.grain * k) / 100, 0, 0.6),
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
      u.grain < 0.001 &&
      u.vig < 0.001 &&
      u.mono < 0.001 &&
      u.shTint.every((v) => Math.abs(v) < 0.0005) &&
      u.hiTint.every((v) => Math.abs(v) < 0.0005)
    );
  }

  /* =========================================================================
     WebGL2 Single-Pass GPU Color Grading Engine (inspired by mini-gl & fujilab)
     ========================================================================= */
  const VERT_SRC = `#version 300 es
    in vec2 aPos;
    out vec2 vUv;
    void main() {
      vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const FRAG_SRC = `#version 300 es
    precision highp float;
    uniform sampler2D uTex;
    uniform float uExp, uCon, uHi, uSh, uFade, uTemp, uTint, uVib, uSat, uGrain, uVig, uMono;
    uniform vec3 uShTint, uHiTint;
    uniform mat3 uMat;
    in vec2 vUv;
    out vec4 outColor;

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

      // 2. Highlights & Shadows (smooth luma-weighted recovery)
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float shMask = pow(1.0 - clamp(luma, 0.0, 1.0), 2.2);
      float hiMask = pow(clamp(luma, 0.0, 1.0), 2.2);
      c += c * (uSh * 0.55 * shMask) + vec3(uSh * 0.08 * shMask);
      c += (uHi * 0.45 * hiMask) * (1.0 - 0.35 * (1.0 - clamp(c, 0.0, 1.0)));

      // 3. Temperature & Tint
      c.r *= (1.0 + uTemp * 0.22 + uTint * 0.08);
      c.g *= (1.0 + uTemp * 0.03 - uTint * 0.14);
      c.b *= (1.0 - uTemp * 0.24 + uTint * 0.08);

      // 4. 3x3 Film Dye Matrix
      c = uMat * c;

      // 5. Film Contrast + Lifted Matte Blacks (Fade)
      c = (c - 0.5) * (1.0 + uCon * 0.85) + 0.5;
      c = mix(c, vec3(0.06) + c * 0.92, clamp(uFade * 2.5, 0.0, 0.5));

      // 6. Split-Toning (Shadow & Highlight tint)
      float l2 = clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
      c += uShTint * (1.0 - smoothstep(0.0, 0.65, l2));
      c += uHiTint * smoothstep(0.35, 1.0, l2);

      // 7. Vibrance & Saturation
      float maxC = max(c.r, max(c.g, c.b));
      float minC = min(c.r, min(c.g, c.b));
      float satCur = maxC - minC;
      float vibBoost = uVib * (1.0 - satCur) * 0.85;
      float lum3 = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(lum3), c, max(0.0, 1.0 + uSat + vibBoost));

      // 8. Documentary Monochrome (Ilford HP5 channel weighting)
      if (uMono > 0.001) {
        float bw = dot(c, vec3(0.28, 0.59, 0.13));
        c = mix(c, vec3(bw), uMono);
      }

      // 9. Organic Film Grain (stronger in midtones)
      if (uGrain > 0.001) {
        float n = (hash12(gl_FragCoord.xy * 0.75) - 0.5) * 2.0;
        float midMask = 1.0 - abs(l2 - 0.5) * 1.4;
        c += vec3(n * uGrain * 0.14 * clamp(midMask, 0.25, 1.0));
      }

      // 10. Soft Optical Vignette
      if (uVig > 0.001) {
        vec2 d = (vUv - 0.5) * vec2(1.15, 1.0);
        float dist = length(d);
        float vigFactor = smoothstep(0.38, 0.92, dist);
        c *= (1.0 - vigFactor * uVig * 0.75);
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
      const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
      const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) {
        sharedGl = false;
        return false;
      }
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        sharedGl = false;
        return false;
      }
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const locPos = gl.getAttribLocation(prog, "aPos");
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;

      const uLoc = {};
      for (const name of [
        "uTex", "uExp", "uCon", "uHi", "uSh", "uFade", "uTemp", "uTint",
        "uVib", "uSat", "uGrain", "uVig", "uMono", "uShTint", "uHiTint", "uMat",
      ]) {
        uLoc[name] = gl.getUniformLocation(prog, name);
      }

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
          gl.viewport(0, 0, w, h);
          gl.useProgram(prog);
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.enableVertexAttribArray(locPos);
          gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);
          gl.uniform1i(uLoc.uTex, 0);

          gl.uniform1f(uLoc.uExp, u.exp);
          gl.uniform1f(uLoc.uCon, u.con);
          gl.uniform1f(uLoc.uHi, u.hi);
          gl.uniform1f(uLoc.uSh, u.sh);
          gl.uniform1f(uLoc.uFade, u.fade);
          gl.uniform1f(uLoc.uTemp, u.temp);
          gl.uniform1f(uLoc.uTint, u.tint);
          gl.uniform1f(uLoc.uVib, u.vib);
          gl.uniform1f(uLoc.uSat, u.sat);
          gl.uniform1f(uLoc.uGrain, u.grain);
          gl.uniform1f(uLoc.uVig, u.vig);
          gl.uniform1f(uLoc.uMono, u.mono);
          gl.uniform3fv(uLoc.uShTint, u.shTint);
          gl.uniform3fv(uLoc.uHiTint, u.hiTint);
          // GLSL mat3 is column-major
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
    const fadeMix = clamp(u.fade * 2.5, 0, 0.5);
    const m = u.mat;
    const rTemp = 1 + u.temp * 0.22 + u.tint * 0.08;
    const gTemp = 1 + u.temp * 0.03 - u.tint * 0.14;
    const bTemp = 1 - u.temp * 0.24 + u.tint * 0.08;

    for (let i = 0; i < d.length; i += 4) {
      let r = (d[i] / 255) * expMul;
      let g = (d[i + 1] / 255) * expMul;
      let b = (d[i + 2] / 255) * expMul;

      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const shM = Math.pow(1 - clamp(luma, 0, 1), 2.2);
      const hiM = Math.pow(clamp(luma, 0, 1), 2.2);
      const shGain = u.sh * 0.55 * shM;
      const shOff = u.sh * 0.08 * shM;
      const hiAdd = u.hi * 0.45 * hiM;
      r = r + r * shGain + shOff + hiAdd * (1 - 0.35 * (1 - clamp(r, 0, 1)));
      g = g + g * shGain + shOff + hiAdd * (1 - 0.35 * (1 - clamp(g, 0, 1)));
      b = b + b * shGain + shOff + hiAdd * (1 - 0.35 * (1 - clamp(b, 0, 1)));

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
        r = lerp(r, 0.06 + r * 0.92, fadeMix);
        g = lerp(g, 0.06 + g * 0.92, fadeMix);
        b = lerp(b, 0.06 + b * 0.92, fadeMix);
      }

      const l2 = clamp(0.2126 * r + 0.7152 * g + 0.0722 * b, 0, 1);
      const sw = 1 - clamp(l2 / 0.65, 0, 1);
      const hw = clamp((l2 - 0.35) / 0.65, 0, 1);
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
      const grad = ctx.createRadialGradient(cx, cy, outer * 0.42, cx, cy, outer);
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
        el.src = "/assets/images/logo-holarise.png";
      });
    }
    return cachedLogoPromise;
  }

  function drawBrandOverlay(ctx, w, h, { showLogo, slogan, logoImg, lightSurface = false }) {
    const cleanSlogan = String(slogan || "").trim();
    if (!showLogo && !cleanSlogan) return;
    const shortEdge = Math.min(w, h);
    const padX = Math.round(w * 0.032);
    const padY = Math.round(h * 0.028);

    if (!lightSurface) {
      const scrimH = Math.round(Math.max(h * 0.14, shortEdge * 0.13));
      const grad = ctx.createLinearGradient(0, h - scrimH, 0, h);
      grad.addColorStop(0, "rgba(11, 17, 15, 0)");
      grad.addColorStop(1, "rgba(11, 17, 15, 0.58)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, h - scrimH, w, scrimH);
    }

    let logoW = 0;
    if (showLogo && logoImg && logoImg.naturalWidth > 0) {
      const targetH = Math.max(18, Math.round(shortEdge * 0.046));
      const targetW = Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * targetH);
      ctx.save();
      if (!lightSurface) {
        ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
        ctx.shadowBlur = Math.max(4, Math.round(targetH * 0.2));
      }
      ctx.drawImage(logoImg, padX, h - padY - targetH, targetW, targetH);
      ctx.restore();
      logoW = targetW;
    }

    if (cleanSlogan) {
      const fontSize = Math.max(12, Math.round(shortEdge * 0.024));
      ctx.save();
      ctx.font = `600 ${fontSize}px "Be Vietnam Pro", system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = lightSurface ? "rgba(16, 25, 21, 0.82)" : "rgba(255, 255, 255, 0.94)";
      if (!lightSurface) {
        ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
        ctx.shadowBlur = Math.max(4, Math.round(fontSize * 0.35));
      }
      ctx.textBaseline = "bottom";
      const maxTextW = Math.max(100, w - padX * 2 - (logoW ? logoW + Math.round(w * 0.03) : 0));
      ctx.textAlign = showLogo ? "right" : "left";
      const textX = showLogo ? w - padX : padX;
      ctx.fillText(cleanSlogan, textX, h - padY - Math.round(fontSize * 0.1), maxTextW);
      ctx.restore();
    }
  }

  function wrapWithEditorialFrame(photoCanvas, frameId, { showLogo, slogan, logoImg }) {
    if (!frameId || frameId === "none") {
      drawBrandOverlay(photoCanvas.getContext("2d"), photoCanvas.width, photoCanvas.height, {
        showLogo, slogan, logoImg, lightSurface: false,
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
        showLogo, slogan, logoImg, lightSurface: true,
      });
    } else {
      fctx.save();
      fctx.translate(padSide, padTop);
      drawBrandOverlay(fctx, pw, ph, { showLogo, slogan, logoImg, lightSurface: false });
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
    const dimBadgeEl = $("#studio-dim-badge");
    const loadingEl = $("#photo-adjust-loading");
    const controlsEl = $("#photo-adjust-controls");
    const presetStripEl = $("#studio-presets");
    const aspectStripEl = $("#studio-aspects");
    const frameStripEl = $("#studio-frames");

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
      const showCrop = Boolean(img) && st.tab === "crop" && !st.compare;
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
      const glTag = getWebGLGrader() ? "GPU" : "2D";
      dimBadgeEl.textContent = `${rawW} × ${rawH} px · ${glTag}`;
      dimBadgeEl.hidden = false;
    }

    function renderFrame() {
      if (!img) return;
      const oriented = getOrientedSize(img, st.rotate90);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const previewMax = Math.min(2048, Math.round(920 * dpr));
      const isCropMode = st.tab === "crop" && !st.compare;
      const params = computeEffectiveParams(st);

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
          drawBrandOverlay(ctx, cw, ch, { showLogo: st.showLogo, slogan: st.slogan, logoImg });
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

        if (st.compare) {
          origCanvas.width = outW;
          origCanvas.height = outH;
          origCanvas.getContext("2d").drawImage(photoCanvas, 0, 0);
        }

        applyColorGrading(photoCanvas, pctx, params);

        if (st.compare) {
          drawBrandOverlay(pctx, outW, outH, { showLogo: st.showLogo, slogan: st.slogan, logoImg });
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
            showLogo: st.showLogo, slogan: st.slogan, logoImg,
          });
          canvas.width = finalCanvas.width;
          canvas.height = finalCanvas.height;
          canvas.getContext("2d").drawImage(finalCanvas, 0, 0);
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
      setVal("grain", st.grain, "#studio-val-grain", (v) => `${v}%`);
      setVal("vignette", st.vignette, "#studio-val-vignette", (v) => `${v}%`);

      const strWrap = $("#studio-strength-wrap");
      if (strWrap) strWrap.hidden = st.preset === "none";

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
      dialogEl.querySelectorAll("[data-studio-frame]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.getAttribute("data-studio-frame") === st.frame);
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
      if (frameStripEl && !frameStripEl.childElementCount) {
        frameStripEl.innerHTML = FRAMES.map(
          (f) => `<button type="button" class="studio-chip" data-studio-frame="${f.id}">${f.label}</button>`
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

    function onStagePointerDown(e) {
      if (!img) return;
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
        const numFields = new Set([
          "straighten", "presetStrength", "exposure", "contrast",
          "highlights", "shadows", "temp", "tint", "vibrance",
          "saturation", "grain", "vignette",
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
      /**
       * Exports the edited image.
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

        const fullW = Math.max(1, Math.round(oriented.w * scale));
        const fullH = Math.max(1, Math.round(oriented.h * scale));
        const tmp = document.createElement("canvas");
        tmp.width = fullW;
        tmp.height = fullH;
        drawTransformedSource(tmp.getContext("2d"), img, st, fullW, fullH);

        const photoCanvas = document.createElement("canvas");
        photoCanvas.width = outW;
        photoCanvas.height = outH;
        const pctx = photoCanvas.getContext("2d");
        const sx = Math.round(st.crop.x * fullW);
        const sy = Math.round(st.crop.y * fullH);
        pctx.drawImage(tmp, sx, sy, outW, outH, 0, 0, outW, outH);

        applyColorGrading(photoCanvas, pctx, computeEffectiveParams(st));
        const logo = st.showLogo ? logoImg || (await loadLogoImage()) : null;
        let finalCanvas = wrapWithEditorialFrame(photoCanvas, st.frame, {
          showLogo: st.showLogo, slogan: st.slogan, logoImg: logo,
        });

        // Respect maxEdge even after adding editorial frame padding
        if (maxEdge > 0 && Math.max(finalCanvas.width, finalCanvas.height) > maxEdge) {
          const fScale = maxEdge / Math.max(finalCanvas.width, finalCanvas.height);
          const resized = document.createElement("canvas");
          resized.width = Math.max(1, Math.round(finalCanvas.width * fScale));
          resized.height = Math.max(1, Math.round(finalCanvas.height * fScale));
          const rctx = resized.getContext("2d");
          rctx.imageSmoothingEnabled = true;
          rctx.imageSmoothingQuality = "high";
          rctx.drawImage(finalCanvas, 0, 0, resized.width, resized.height);
          finalCanvas = resized;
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

  window.HolaPhotoStudio = { createStudio, PRESETS, ASPECTS, FRAMES };
})();
