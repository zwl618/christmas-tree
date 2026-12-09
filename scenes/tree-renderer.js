// Drop-in replacement for scenes/tree-renderer.js
// Works directly with your existing index.html, styles.css, and scenes/tree-data.js (window.buildChristmasData)
(function () {
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const heartCurve = (u) => {
    const s = Math.sin(u);
    return {
      x: 16 * s * s * s,
      y: -(13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u)),
    };
  };

  const easeInOutCubic = (x) => {
    const c = x < 0 ? 0 : x > 1 ? 1 : x;
    return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
  };

  const easeOutBack = (x) => {
    const c = x < 0 ? 0 : x > 1 ? 1 : x;
    const c1 = 1.70158;
    return 1 + (c1 + 1) * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
  };

  function createChristmasRenderer(canvas, cues) {
    const W = 1280;
    const H = 720;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d", { alpha: false });
    const D = window.buildChristmasData();
    const {
      TAU, TREE_H, clamp, lerp, smoothstep, coneRadius,
      particles, stringLights, ornaments, bgStars, floorStars, snowFlakes, ribbonGlints,
    } = D;

    const rand = mulberry32(20251225);
    const VIDEO_RGB = [
      [255, 212, 165], [255, 224, 196], [255, 232, 236], [246, 234, 255],
      [255, 252, 246], [255, 102, 128], [158, 218, 255], [126, 234, 174],
    ];
    const paletteStr = VIDEO_RGB.map((c) => c.join(","));

    // 8-bucket alpha batching for 20k+ particles
    const ALPHA_BUCKETS = 8;
    const buckets = Array.from({ length: VIDEO_RGB.length * ALPHA_BUCKETS }, () => []);
    const bucketStyles = buckets.map((_, idx) => {
      const a = Math.pow(((idx % ALPHA_BUCKETS) + 1) / ALPHA_BUCKETS, 1.28);
      return `rgba(${paletteStr[Math.floor(idx / ALPHA_BUCKETS)]},${a.toFixed(4)})`;
    });
    const alphaLut = Array.from({ length: 257 }, (_, i) =>
      clamp(Math.round(Math.pow(i / 256, 1 / 1.28) * ALPHA_BUCKETS) - 1, 0, ALPHA_BUCKETS - 1)
    );

    const pushDot = (x, y, sz, alpha, tint) => {
      if (alpha < 0.032 || x < -16 || x > W + 16 || y < -16 || y > H + 16) return;
      buckets[tint * ALPHA_BUCKETS + alphaLut[Math.min(256, Math.round(clamp(alpha) * 256))]].push(x, y, sz);
    };

    const flushDots = () => {
      for (let i = 0; i < buckets.length; i++) {
        const arr = buckets[i];
        if (!arr.length) continue;
        ctx.fillStyle = bucketStyles[i];
        for (let k = 0; k < arr.length; k += 3) {
          const s = arr[k + 2];
          ctx.fillRect(arr[k] - s * 0.5, arr[k + 1] - s * 0.5, s, s);
        }
        arr.length = 0;
      }
    };

    const glowSprites = VIDEO_RGB.map((rgb) => {
      const c = document.createElement("canvas");
      c.width = c.height = 48;
      const g = c.getContext("2d");
      const gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
      gr.addColorStop(0, "rgba(255,254,250,0.98)");
      gr.addColorStop(0.22, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.82)`);
      gr.addColorStop(0.55, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.22)`);
      gr.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
      g.fillStyle = gr;
      g.fillRect(0, 0, 48, 48);
      return c;
    });

    // Pre-rendered crescent moon & violet-indigo starry nebula sky
    const moonCanvas = (() => {
      const c = document.createElement("canvas");
      c.width = c.height = 84;
      const g = c.getContext("2d");
      const gr = g.createRadialGradient(36, 47, 2, 42, 42, 23.5);
      gr.addColorStop(0, "#ffffff");
      gr.addColorStop(0.75, "#eef3ff");
      gr.addColorStop(1, "#cfdcf8");
      g.fillStyle = gr;
      g.beginPath();
      g.arc(42, 42, 23.5, 0, TAU);
      g.fill();
      g.globalCompositeOperation = "destination-out";
      g.beginPath();
      g.arc(52.5, 34.5, 20.68, 0, TAU);
      g.fill();
      return c;
    })();

    const skyCanvas = (() => {
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const g = c.getContext("2d", { alpha: false });
      const base = g.createLinearGradient(0, 0, 0, H);
      base.addColorStop(0, "#0b0e20");
      base.addColorStop(0.45, "#0d1228");
      base.addColorStop(0.82, "#090d1e");
      base.addColorStop(1, "#060914");
      g.fillStyle = base;
      g.fillRect(0, 0, W, H);
      const neb1 = g.createRadialGradient(W * 0.24, H * 0.2, 10, W * 0.24, H * 0.24, 520);
      neb1.addColorStop(0, "rgba(154,90,174,0.52)");
      neb1.addColorStop(0.45, "rgba(92,56,128,0.28)");
      neb1.addColorStop(1, "rgba(15,16,36,0)");
      g.fillStyle = neb1;
      g.fillRect(0, 0, W, H);
      const nebM = g.createRadialGradient(W * 0.84, H * 0.17, 15, W * 0.84, H * 0.18, 320);
      nebM.addColorStop(0, "rgba(136,158,218,0.3)");
      nebM.addColorStop(0.55, "rgba(68,82,142,0.14)");
      nebM.addColorStop(1, "rgba(10,14,30,0)");
      g.fillStyle = nebM;
      g.fillRect(0, 0, W, H);
      return c;
    })();

    // Per-particle cloud + heart morph target tables
    const pCount = particles.length;
    const pCloudX = new Float32Array(pCount);
    const pCloudY = new Float32Array(pCount);
    const pHeartX = new Float32Array(pCount);
    const pHeartY = new Float32Array(pCount);
    const pHeartRole = new Uint8Array(pCount);
    const pNormH = new Float32Array(pCount);
    const pIsCross = new Uint8Array(pCount);

    for (let i = 0; i < pCount; i++) {
      const p = particles[i];
      pNormH[i] = clamp(p.y / TREE_H, 0, 1);
      const cr = 18 + Math.pow(rand(), 0.62) * 440;
      pCloudX[i] = Math.cos(p.origin) * cr * (0.85 + rand() * 0.35);
      pCloudY[i] = 56 + rand() * 568;
      const pick = rand();
      if (pick < 0.52) {
        const hp = heartCurve(rand() * TAU);
        const jit = (rand() - 0.5) * 18 * Math.pow(rand(), 0.72);
        const sc = 0.965 + rand() * 0.08;
        pHeartX[i] = hp.x * 12.8 * sc + jit;
        pHeartY[i] = hp.y * 12.2 * sc + jit;
        pHeartRole[i] = 0;
      } else if (pick < 0.76) {
        const hp = heartCurve(rand() * TAU);
        const fill = Math.pow(rand(), 0.62) * 0.94;
        pHeartX[i] = hp.x * 12.8 * fill + (rand() - 0.5) * 20;
        pHeartY[i] = hp.y * 12.2 * fill + (rand() - 0.5) * 20;
        pHeartRole[i] = 1;
      } else {
        const a = rand() * TAU;
        const d = 160 + rand() * 485;
        pHeartX[i] = Math.cos(a) * d * 1.28;
        pHeartY[i] = Math.sin(a) * d * 0.82;
        pHeartRole[i] = 2;
      }
      pIsCross[i] = rand() < 0.022 ? 1 : 0;
    }

    const bokehs = Array.from({ length: 34 }, (_, idx) => ({
      x: rand() * W, y: 60 + rand() * (H - 100),
      r: idx >= 24 ? 14 + rand() * 18 : 16 + rand() * 38,
      alpha: idx >= 24 ? 0.045 + rand() * 0.05 : 0.032 + rand() * 0.06,
      vx: (rand() - 0.5) * 8, vy: -(4 + rand() * 9), phase: rand() * TAU,
      isHeart: idx >= 24,
      tint: rand() < 0.5 ? "232,198,255" : rand() < 0.8 ? "255,222,196" : "195,214,255",
    }));

    const lanterns = Array.from({ length: 24 }, () => ({
      x: (rand() < 0.5 ? rand() * 0.4 : 0.6 + rand() * 0.36) * W,
      y: 110 + rand() * (H * 0.66), scale: 0.42 + rand() * 0.5,
      vy: 5 + rand() * 9, swayAmp: 3 + rand() * 8, swayFreq: 0.6 + rand() * 0.9,
      phase: rand() * TAU, glow: 0.45 + rand() * 0.4,
    }));

    const baublePal = [
      { base: "#f2c14e", hi: "#fff2bd", dark: "#8c5c0c" },
      { base: "#ff6ea6", hi: "#ffc8de", dark: "#8c1e4a" },
      { base: "#e83c52", hi: "#ff99a8", dark: "#7a1222" },
      { base: "#6ec6ff", hi: "#d9f1ff", dark: "#1f5a8a" },
      { base: "#38c27b", hi: "#9ff2c4", dark: "#125c36" },
    ];
    const ornExtra = ornaments.map((_, idx) => {
      const a = rand() * TAU;
      const d = 225 + rand() * 340;
      return { palette: baublePal[idx % baublePal.length], burstX: Math.cos(a) * d * 1.24, burstY: Math.sin(a) * d * 0.76 - 18 };
    });

    const shootingStars = [
      { start: cues.shooting_star || 3.05, dur: 0.72, x0: 270, y0: 66, x1: 425, y1: 102, len: 138 },
      { start: 5.92, dur: 0.68, x0: 195, y0: 96, x1: 318, y1: 122, len: 112 },
      { start: 8.15, dur: 0.78, x0: 688, y0: 76, x1: 862, y1: 112, len: 158 },
    ];

    const drawSprite = (img, x, y, sz, alpha) => {
      if (alpha < 0.015 || sz <= 0.5) return;
      ctx.globalAlpha = clamp(alpha);
      ctx.drawImage(img, x - sz * 0.5, y - sz * 0.5, sz, sz);
      ctx.globalAlpha = 1;
    };

    const drawDiamondStar = (x, y, rad, alpha, color) => {
      if (alpha < 0.02) return;
      ctx.globalAlpha = clamp(alpha);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - rad, y);
      ctx.quadraticCurveTo(x - 0.72, y - 0.58, x, y - rad);
      ctx.quadraticCurveTo(x + 0.72, y - 0.58, x + rad, y);
      ctx.quadraticCurveTo(x + 0.72, y + 0.58, x, y + rad);
      ctx.quadraticCurveTo(x - 0.72, y + 0.58, x - rad, y);
      ctx.fill();
      ctx.globalAlpha = 1;
    };

    const drawSnowCrystal = (x, y, rad, rot, alpha) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.globalAlpha = clamp(alpha);
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = "#eef5ff";
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const ca = Math.cos(a), sa = Math.sin(a), tip = rad * 0.69;
        ctx.moveTo(0, 0);
        ctx.lineTo(ca * rad, sa * rad);
        ctx.moveTo(ca * tip - sa * rad * 0.2, sa * tip + ca * rad * 0.2);
        ctx.lineTo(ca * rad * 0.48, sa * rad * 0.48);
        ctx.lineTo(ca * tip + sa * rad * 0.2, sa * tip - ca * rad * 0.2);
      }
      ctx.stroke();
      ctx.restore();
    };

    const projTmp = { x: 0, y: 0, depth: 1, zCam: 0 };
    const project = (x, y, z, cam) => {
      const ct = Math.cos(cam.tilt), st = Math.sin(cam.tilt);
      const zCam = ct * z - st * (y - 220);
      const depth = 935 / Math.max(220, 935 - zCam);
      projTmp.x = cam.centerX + x * cam.scale * depth;
      projTmp.y = cam.baseY - (y * ct + z * st) * cam.scale * depth;
      projTmp.depth = depth;
      projTmp.zCam = zCam;
      return projTmp;
    };

    const drawTopStar = (x, y, igniteP, heartMix, t) => {
      if (igniteP <= 0.005) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const flash = igniteP < 0.35 ? Math.sin((igniteP / 0.35) * Math.PI) : 0;
      const sc = (0.38 + 0.62 * easeOutBack(Math.min(1, igniteP * 1.4))) * (1 + 0.06 * Math.sin(t * 5.2));
      const outerR = (102 + heartMix * 34 + flash * 42) * sc;
      const g1 = ctx.createRadialGradient(x, y, 3, x, y, outerR);
      g1.addColorStop(0, `rgba(255,255,255,${igniteP})`);
      g1.addColorStop(0.26, `rgba(255,236,248,${0.88 * igniteP})`);
      g1.addColorStop(0.52, `rgba(235,172,230,${0.42 * igniteP})`);
      g1.addColorStop(1, "rgba(180,110,210,0)");
      ctx.fillStyle = g1;
      ctx.beginPath();
      ctx.arc(x, y, outerR, 0, TAU);
      ctx.fill();

      const bw = (218 + heartMix * 112 + flash * 85) * sc;
      const bh = (9.5 + heartMix * 4.5 + flash * 4.5) * sc;
      const hg = ctx.createLinearGradient(x - bw, y, x + bw, y);
      hg.addColorStop(0, "rgba(220,185,255,0)");
      hg.addColorStop(0.22, `rgba(232,200,255,${0.38 * igniteP})`);
      hg.addColorStop(0.45, `rgba(255,245,255,${0.92 * igniteP})`);
      hg.addColorStop(0.5, `rgba(255,255,255,${igniteP})`);
      hg.addColorStop(0.55, `rgba(255,245,255,${0.92 * igniteP})`);
      hg.addColorStop(0.78, `rgba(232,200,255,${0.38 * igniteP})`);
      hg.addColorStop(1, "rgba(220,185,255,0)");
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.moveTo(x - bw, y);
      ctx.quadraticCurveTo(x, y - bh, x + bw, y);
      ctx.quadraticCurveTo(x, y + bh, x - bw, y);
      ctx.fill();

      const vh = (48 + heartMix * 24 + flash * 32) * sc;
      const vg = ctx.createLinearGradient(x, y - vh, x, y + vh);
      vg.addColorStop(0, "rgba(255,232,250,0)");
      vg.addColorStop(0.5, `rgba(255,255,255,${0.72 * igniteP})`);
      vg.addColorStop(1, "rgba(255,232,250,0)");
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.moveTo(x, y - vh);
      ctx.quadraticCurveTo(x + 5, y, x, y + vh);
      ctx.quadraticCurveTo(x - 5, y, x, y - vh);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = igniteP;
      ctx.translate(x, y);
      ctx.scale(sc, sc);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 === 0 ? 13.5 : 5.8;
        i === 0 ? ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad) : ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      const sg = ctx.createRadialGradient(0, 0, 1, 0, 0, 13.5);
      sg.addColorStop(0, "#ffffff");
      sg.addColorStop(0.55, "#ffe48f");
      sg.addColorStop(1, "#ffae52");
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.restore();
    };

    function renderAt(rawT) {
      const t = clamp(rawT, 0, cues.duration);
      const panT = easeInOutCubic((t - 6.5) / 0.98);
      const heartMix = clamp(
        easeInOutCubic((t - cues.starlight_burst) / 0.53) * (1 - easeInOutCubic((t - 6.62) / 0.83)),
        0, 1
      );
      const cam = {
        centerX: lerp(W * 0.5, 398, panT),
        baseY: 620,
        scale: 1.08 + 0.03 * smoothstep(2.8, 5.2, t) - 0.04 * panT,
        tilt: 0.132 + 0.022 * Math.sin(t * 0.42),
      };
      const treeX = cam.centerX, yBase = cam.baseY, heartCY = 370;
      const beatScale = 1 + 0.022 * Math.sin(Math.max(0, t - 6.0) * 5.2) * heartMix;
      const ribbonRaw = clamp((t - cues.ribbon_start) / (cues.star_ignite - cues.ribbon_start), 0, 1);
      const ribbonP = 0.86 * ribbonRaw + 0.14 * smoothstep(0, 1, ribbonRaw);
      const starIgnite = smoothstep(0, 1, (t - cues.star_ignite) / 0.42);
      const festiveP = smoothstep(0, 1, (t - cues.festive_bloom) / 1.15);
      const ringAlpha = smoothstep(0, 1, (t - 1.2) / 1.4);
      const rot = t * 0.42, cosR = Math.cos(rot), sinR = Math.sin(rot);

      // 1. Violet nebula sky + crescent moon
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(skyCanvas, 0, 0);
      const energy = heartMix * 0.8 + starIgnite * 0.4;
      const nebT = ctx.createRadialGradient(treeX, H * 0.45, 20, treeX, H * 0.48, 460);
      nebT.addColorStop(0, `rgba(176,114,178,${0.32 + energy * 0.2})`);
      nebT.addColorStop(0.42, `rgba(114,72,146,${0.2 + energy * 0.1})`);
      nebT.addColorStop(1, "rgba(10,13,30,0)");
      ctx.fillStyle = nebT;
      ctx.fillRect(0, 0, W, H);

      const mx = W * 0.842, my = H * 0.164;
      const mh = ctx.createRadialGradient(mx, my, 8, mx, my, 132);
      mh.addColorStop(0, "rgba(218,232,255,0.34)");
      mh.addColorStop(0.32, "rgba(164,186,238,0.15)");
      mh.addColorStop(1, "rgba(20,26,54,0)");
      ctx.fillStyle = mh;
      ctx.beginPath();
      ctx.arc(mx, my, 132, 0, TAU);
      ctx.fill();
      ctx.drawImage(moonCanvas, mx - 42, my - 42);
      const mp = 0.65 + 0.35 * Math.sin(t * 2.8);
      drawDiamondStar(mx + 30, my - 10, 5.2 * mp, 0.88, "#fff7e8");
      drawDiamondStar(mx + 18, my + 24, 3.6 * (1.2 - mp * 0.3), 0.72, "#e8f0ff");

      // 2. Bokeh circles/hearts, background stars & rising sky lanterns
      for (const b of bokehs) {
        const bx = (((b.x + b.vx * t) % (W + 120)) + W + 120) % (W + 120) - 60;
        const by = (((b.y + b.vy * t) % (H + 120)) + H + 120) % (H + 120) - 60;
        const a = b.alpha * (0.78 + 0.22 * Math.sin(t * 1.4 + b.phase));
        if (b.isHeart) {
          ctx.beginPath();
          ctx.moveTo(bx, by + b.r * 0.85);
          ctx.bezierCurveTo(bx - b.r * 1.15, by + b.r * 0.2, bx - b.r * 1.1, by - b.r * 0.85, bx, by - b.r * 0.3);
          ctx.bezierCurveTo(bx + b.r * 1.1, by - b.r * 0.85, bx + b.r * 1.15, by + b.r * 0.2, bx, by + b.r * 0.85);
          ctx.fillStyle = `rgba(${b.tint},${a})`;
          ctx.fill();
        } else {
          const g = ctx.createRadialGradient(bx, by, b.r * 0.15, bx, by, b.r);
          g.addColorStop(0, `rgba(${b.tint},${a * 0.45})`);
          g.addColorStop(0.75, `rgba(${b.tint},${a * 0.92})`);
          g.addColorStop(1, `rgba(${b.tint},0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(bx, by, b.r, 0, TAU);
          ctx.fill();
        }
      }
      for (const s of bgStars) {
        const tw = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 2.4 + s.phase));
        const rgb = VIDEO_RGB[s.tint] || VIDEO_RGB[4];
        if (s.size > 1.55) drawDiamondStar(s.x * W, s.y * H, s.size * 2.4, s.strength * tw, `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`);
        else pushDot(s.x * W, s.y * H, s.size * 1.45, s.strength * tw, s.tint);
      }
      flushDots();

      for (const l of lanterns) {
        const span = H * 0.78;
        const ly = (((l.y - l.vy * t) % span) + span) % span + 30;
        const lx = l.x + Math.sin(t * l.swayFreq + l.phase) * l.swayAmp;
        const lw = 7.2 * l.scale, lh = 10.2 * l.scale, fl = 0.85 + 0.15 * Math.sin(t * 5.2 + l.phase);
        const aura = ctx.createRadialGradient(lx, ly + lh * 0.15, 0.5, lx, ly, lw * 2.2);
        aura.addColorStop(0, `rgba(255,210,178,${0.32 * l.glow * fl})`);
        aura.addColorStop(0.5, `rgba(232,148,156,${0.1 * l.glow * fl})`);
        aura.addColorStop(1, "rgba(232,148,156,0)");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(lx, ly, lw * 2.2, 0, TAU);
        ctx.fill();
        const bg = ctx.createLinearGradient(lx, ly - lh * 0.5, lx, ly + lh * 0.5);
        bg.addColorStop(0, `rgba(232,152,160,${0.72 * fl})`);
        bg.addColorStop(0.65, `rgba(255,214,158,${0.9 * fl})`);
        bg.addColorStop(1, `rgba(255,248,224,${0.98 * fl})`);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(lx - lw * 0.5, ly - lh * 0.5);
        ctx.lineTo(lx + lw * 0.5, ly - lh * 0.5);
        ctx.lineTo(lx + lw * 0.34, ly + lh * 0.5);
        ctx.lineTo(lx - lw * 0.34, ly + lh * 0.5);
        ctx.fill();
      }

      // 3. Snowy hills + warm reflection pool + floor galaxy & concentric magic rings
      ctx.beginPath();
      ctx.moveTo(0, H); ctx.lineTo(0, H * 0.815);
      ctx.bezierCurveTo(W * 0.22, H * 0.775, W * 0.42, H * 0.825, W * 0.65, H * 0.855);
      ctx.bezierCurveTo(W * 0.82, H * 0.875, W * 0.92, H * 0.82, W, H * 0.83);
      ctx.lineTo(W, H);
      const h1 = ctx.createLinearGradient(0, H * 0.78, 0, H);
      h1.addColorStop(0, "rgba(42,46,86,0.72)"); h1.addColorStop(0.5, "rgba(18,22,46,0.88)"); h1.addColorStop(1, "rgba(9,12,26,0.98)");
      ctx.fillStyle = h1; ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, H); ctx.lineTo(0, H * 0.875);
      ctx.bezierCurveTo(W * 0.25, H * 0.84, W * 0.48, H * 0.915, W * 0.76, H * 0.87);
      ctx.bezierCurveTo(W * 0.89, H * 0.85, W * 0.96, H * 0.87, W, H * 0.885);
      ctx.lineTo(W, H);
      const h2 = ctx.createLinearGradient(0, H * 0.84, 0, H);
      h2.addColorStop(0, "rgba(30,34,68,0.78)"); h2.addColorStop(1, "rgba(7,10,22,0.98)");
      ctx.fillStyle = h2; ctx.fill();

      const warmGlow = starIgnite * 0.65 + heartMix * 0.55;
      ctx.save();
      ctx.translate(treeX, yBase + 8);
      ctx.scale(1, 0.24);
      const pool = ctx.createRadialGradient(0, 0, 8, 0, 0, 275);
      pool.addColorStop(0, `rgba(255,224,184,${0.42 + warmGlow * 0.34})`);
      pool.addColorStop(0.38, `rgba(224,158,188,${0.22 + warmGlow * 0.16})`);
      pool.addColorStop(0.72, `rgba(130,92,154,${0.09 + warmGlow * 0.07})`);
      pool.addColorStop(1, "rgba(18,20,44,0)");
      ctx.fillStyle = pool;
      ctx.beginPath(); ctx.arc(0, 0, 275, 0, TAU); ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const floorFade = 0.32 + ringAlpha * 0.68;
      for (let i = 0; i < floorStars.length; i += 2) {
        const fs = floorStars[i], ang = fs.angle + rot * 0.35, rad = fs.radius * 0.54;
        const p3 = project(Math.cos(ang) * rad, fs.height * 0.3, Math.sin(ang) * rad, cam);
        pushDot(p3.x, p3.y + 6, fs.size * 1.15 * p3.depth, fs.strength * (0.45 + 0.55 * Math.sin(t * 2.2 + fs.phase)) * floorFade * 0.58, fs.tint);
      }
      flushDots();

      if (ringAlpha > 0.01) {
        for (const [rx, ry, a, lw] of [[224, 35, 0.44, 1.55], [196, 30, 0.32, 1.2], [158, 23, 0.22, 0.95]]) {
          ctx.strokeStyle = `rgba(255,230,242,${a * ringAlpha})`;
          ctx.lineWidth = lw;
          ctx.beginPath(); ctx.ellipse(treeX, yBase + 6, rx, ry, 0, 0, TAU); ctx.stroke();
        }
      }

      // 4. Shooting stars & core tree luminescence
      for (const s of shootingStars) {
        if (t < s.start || t > s.start + s.dur) continue;
        const p = (t - s.start) / s.dur, env = Math.sin(p * Math.PI);
        const hx = lerp(s.x0, s.x1, p), hy = lerp(s.y0, s.y1, p);
        const inv = 1 / (Math.hypot(s.x1 - s.x0, s.y1 - s.y0) || 1);
        const tx = hx - (s.x1 - s.x0) * inv * s.len * (0.4 + 0.6 * env);
        const ty = hy - (s.y1 - s.y0) * inv * s.len * (0.4 + 0.6 * env);
        const gr = ctx.createLinearGradient(tx, ty, hx, hy);
        gr.addColorStop(0, "rgba(255,240,255,0)");
        gr.addColorStop(0.65, `rgba(244,224,255,${0.44 * env})`);
        gr.addColorStop(1, `rgba(255,255,255,${0.96 * env})`);
        ctx.strokeStyle = gr; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
        drawSprite(glowSprites[4], hx, hy, 22, env);
      }

      if (ribbonP > 0.08) {
        const coreA = smoothstep(0.08, 0.8, ribbonP) * (1 - heartMix * 0.82);
        for (const [gy, gr, ga] of [[yBase - 72, 215, 0.22], [yBase - 212, 165, 0.18 * clamp(ribbonP * 1.3, 0, 1)], [yBase - 360, 105, 0.16 * clamp((ribbonP - 0.35) * 1.6, 0, 1)]]) {
          if (ga <= 0.005) continue;
          const cg = ctx.createRadialGradient(treeX, gy, 6, treeX, gy, gr);
          cg.addColorStop(0, `rgba(255,232,206,${ga * coreA})`);
          cg.addColorStop(0.5, `rgba(222,158,210,${ga * 0.48 * coreA})`);
          cg.addColorStop(1, "rgba(218,152,206,0)");
          ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(treeX, gy, gr, 0, TAU); ctx.fill();
        }
      } else {
        const og = ctx.createRadialGradient(W * 0.5, H * 0.48, 20, W * 0.5, H * 0.48, 340);
        og.addColorStop(0, "rgba(232,168,188,0.24)"); og.addColorStop(0.55, "rgba(154,102,168,0.12)"); og.addColorStop(1, "rgba(154,102,168,0)");
        ctx.fillStyle = og; ctx.beginPath(); ctx.arc(W * 0.5, H * 0.48, 340, 0, TAU); ctx.fill();
      }

      // 5. Ascending 3D spiral ribbon + glints + comet head
      const ribbonAlpha = 1 - heartMix * 0.76;
      if (ribbonP > 0.002 && ribbonAlpha > 0.01) {
        const steps = 340, maxStep = Math.floor(steps * clamp(ribbonP, 0, 1));
        if (maxStep >= 2) {
          const pts = [];
          for (let i = 0; i <= maxStep; i++) {
            const h = i / steps, r = coneRadius(h) * 1.18, ang = h * 7.2 * TAU + rot;
            const pr = project(Math.cos(ang) * r, h * TREE_H, Math.sin(ang) * r, cam);
            pts.push({ sx: pr.x, sy: pr.y, d: clamp((pr.zCam / 210 + 1) * 0.5, 0, 1), h });
          }
          ctx.lineCap = "round";
          for (let i = 1; i < pts.length; i++) {
            const p0 = pts[i - 1], p1 = pts[i], d = (p0.d + p1.d) * 0.5, fb = 0.25 + 0.75 * d;
            ctx.strokeStyle = `rgba(255,206,224,${0.26 * fb * ribbonAlpha})`;
            ctx.lineWidth = (5.4 + 3.4 * d) * (1 - p1.h * 0.34);
            ctx.beginPath(); ctx.moveTo(p0.sx, p0.sy); ctx.lineTo(p1.sx, p1.sy); ctx.stroke();
            ctx.strokeStyle = `rgba(255,248,236,${0.84 * fb * ribbonAlpha * clamp((pts.length - i) / 14, 0.25, 1)})`;
            ctx.lineWidth = (1.35 + 1.1 * d) * (1 - p1.h * 0.24);
            ctx.beginPath(); ctx.moveTo(p0.sx, p0.sy); ctx.lineTo(p1.sx, p1.sy); ctx.stroke();
          }
          for (const gl of ribbonGlints) {
            if (gl.height > ribbonP) continue;
            const pt = pts[clamp(Math.floor(gl.height * steps), 0, pts.length - 1)];
            const tw = Math.pow(0.5 + 0.5 * Math.sin(t * gl.frequency * 2.2 + gl.phase), 2);
            if (tw > 0.25) drawDiamondStar(pt.sx, pt.sy, gl.size * 1.45 * tw, 0.78 * tw * ribbonAlpha, "#fff8e8");
          }
          if (ribbonP < 0.995) {
            const tip = pts[pts.length - 1];
            const hg = ctx.createRadialGradient(tip.sx, tip.sy, 1, tip.sx, tip.sy, 38);
            hg.addColorStop(0, "rgba(255,255,255,1)"); hg.addColorStop(0.25, "rgba(255,226,150,0.88)");
            hg.addColorStop(0.6, "rgba(255,160,120,0.32)"); hg.addColorStop(1, "rgba(255,140,180,0)");
            ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(tip.sx, tip.sy, 38, 0, TAU); ctx.fill();
            drawDiamondStar(tip.sx, tip.sy, 18, 0.96, "#fff8e4");
          }
        }
      }

      // 6. Luminous heart contour aura (5.55s - 6.75s)
      if (heartMix > 0.05) {
        const hA = smoothstep(0.12, 1.0, heartMix);
        const traceHeart = () => {
          ctx.beginPath();
          for (let i = 0; i <= 160; i++) {
            const hp = heartCurve((i / 160) * TAU);
            const sx = treeX + hp.x * 12.8 * beatScale, sy = heartCY + hp.y * 12.2 * beatScale;
            i === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy);
          }
          ctx.closePath();
        };
        traceHeart();
        const fg = ctx.createRadialGradient(treeX, heartCY, 10, treeX, heartCY, 230);
        fg.addColorStop(0, `rgba(240,182,230,${0.13 * hA})`);
        fg.addColorStop(0.75, `rgba(210,140,210,${0.07 * hA})`);
        fg.addColorStop(1, "rgba(180,110,200,0)");
        ctx.fillStyle = fg; ctx.fill();
        for (const [col, lw] of [[`rgba(244,178,226,${0.32 * hA})`, 22], [`rgba(255,226,242,${0.62 * hA})`, 8], [`rgba(255,250,248,${0.88 * hA})`, 2.5]]) {
          traceHeart(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke();
        }
      }

      // 7. 20k+ 3D-projected pine particles + stringLights
      const jewelBlend = festiveP * (1 - heartMix * 0.65);
      for (let i = 0; i < pCount; i++) {
        const p = particles[i];
        const gatherP = smoothstep(0, 1, (ribbonP - (pNormH[i] * 0.9 + p.delay * 0.15) + 0.24) / 0.34);
        const pr = project((p.x * cosR - p.z * sinR) * 1.12, p.y, (p.x * sinR + p.z * cosR) * 1.12, cam);
        let sx = pr.x, sy = pr.y;
        if (gatherP < 0.999) {
          sx = lerp(W * 0.5 + pCloudX[i] + Math.sin(t * 0.9 + p.origin) * 14, sx, gatherP);
          sy = lerp(pCloudY[i] + Math.cos(t * 1.05 + p.origin) * 8, sy, gatherP);
        }
        let dn = clamp((pr.zCam / 225 + 1) * 0.5, 0, 1);
        if (heartMix > 0.001) {
          sx = lerp(sx, treeX + pHeartX[i] * beatScale, heartMix);
          sy = lerp(sy, heartCY + pHeartY[i] * beatScale, heartMix);
          if (pHeartRole[i] === 0) dn = lerp(dn, 0.96, heartMix);
        }
        const tw = 0.48 + 0.52 * (p.phaseSin * Math.cos(t * p.twinkleRate) + p.phaseCos * Math.sin(t * p.twinkleRate));
        const hAtt = pHeartRole[i] === 0 ? lerp(1, 0.36, heartMix) : lerp(1, 0.68, heartMix);
        const a = p.brightness * (0.46 + 0.54 * tw) * lerp(0.48, 1.0, dn) * (0.64 + 0.36 * gatherP) * hAtt;
        if (a < 0.055) continue;
        const tintIdx = jewelBlend > 0.35 && p.jewelTint !== p.tint && (i & 3) === 0 ? p.jewelTint : p.tint;
        const sz = p.size * lerp(0.72, 1.16, dn) * pr.depth * (pHeartRole[i] === 0 ? lerp(1, 0.78, heartMix) : 1);
        if (pIsCross[i] && a > 0.35) {
          const rgb = VIDEO_RGB[tintIdx];
          drawDiamondStar(sx, sy, sz * 2.35, a, `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`);
        } else if (sz > 1.55 && a > 0.34) {
          drawSprite(glowSprites[tintIdx], sx, sy, sz * 4.5, a * 0.92);
        } else {
          pushDot(sx, sy, sz, a * 0.88, tintIdx);
        }
      }
      flushDots();

      if (festiveP > 0.01) {
        for (const l of stringLights) {
          const pr = project((l.x * cosR - l.z * sinR) * 1.12, l.y, (l.x * sinR + l.z * cosR) * 1.12, cam);
          const sx = heartMix > 0.001 ? lerp(pr.x, treeX + l.bx * l.bDist * 1.35, heartMix) : pr.x;
          const sy = heartMix > 0.001 ? lerp(pr.y, heartCY + l.by * l.bDist * 0.95, heartMix) : pr.y;
          const tw = 0.5 + 0.5 * Math.sin(t * 4.8 + l.phase);
          drawSprite(glowSprites[l.tint] || glowSprites[1], sx, sy, (8.5 + tw * 7) * festiveP * pr.depth, (0.42 + 0.58 * tw) * festiveP);
        }
      }
      ctx.restore();

      // 8. Depth-sorted 3D festive ornaments (gift cubes & glossy baubles)
      if (festiveP > 0.01) {
        const list = [];
        for (let i = 0; i < ornaments.length; i++) {
          const o = ornaments[i];
          const lb = smoothstep(0, 1, (t - (cues.festive_bloom + o.appearDelay * 0.72)) / 0.52);
          if (lb <= 0.01) continue;
          const pr = project((o.x * cosR - o.z * sinR) * 1.12, o.y, (o.x * sinR + o.z * cosR) * 1.12, cam);
          let sx = pr.x, sy = pr.y, depth = pr.zCam;
          const dn = clamp((pr.zCam / 225 + 1) * 0.5, 0, 1);
          let sc = easeOutBack(lb) * lerp(0.75, 1.15, dn) * pr.depth;
          let a = lb * lerp(0.55, 1.0, dn);
          let rAng = Math.sin(t * o.rotSpeed + o.rotPhase) * 0.28;
          if (heartMix > 0.001) {
            const ex = ornExtra[i], dr = (t - cues.starlight_burst) * 0.24;
            sx = lerp(sx, treeX + ex.burstX * Math.cos(dr) - ex.burstY * 0.14 * Math.sin(dr), heartMix);
            sy = lerp(sy, heartCY + ex.burstY + Math.sin(t * 2.1 + o.rotPhase) * 9, heartMix);
            sc = lerp(sc, (0.95 + 0.3 * Math.sin(o.rotPhase)) * lb, heartMix);
            a = lerp(a, 0.8 * lb, heartMix);
            rAng += heartMix * o.rotSpeed * (t - cues.starlight_burst) * 1.4;
            depth = lerp(depth, 80, heartMix);
          }
          list.push({ o, ex: ornExtra[i], sx, sy, sc, a, rAng, depth });
        }
        list.sort((a, b) => a.depth - b.depth);
        for (const it of list) {
          ctx.save();
          ctx.globalAlpha = clamp(it.a);
          ctx.translate(it.sx, it.sy);
          if (it.o.kind === "ball") {
            const r = it.o.size * it.sc * 0.92, c = it.ex.palette;
            const hl = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.1);
            hl.addColorStop(0, c.hi + "66"); hl.addColorStop(1, c.base + "00");
            ctx.fillStyle = hl; ctx.beginPath(); ctx.arc(0, 0, r * 2.1, 0, TAU); ctx.fill();
            const g = ctx.createRadialGradient(-r * 0.32, -r * 0.34, r * 0.1, 0, 0, r);
            g.addColorStop(0, "#ffffff"); g.addColorStop(0.28, c.hi); g.addColorStop(0.72, c.base); g.addColorStop(1, c.dark);
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
          } else {
            const s = it.o.size * it.sc * 1.42, cr = it.o.variant === "crimson";
            ctx.rotate(it.rAng);
            ctx.fillStyle = "rgba(255,225,165,0.22)"; ctx.fillRect(-s * 0.65, -s * 0.65, s * 1.3, s * 1.3);
            ctx.fillStyle = cr ? "#d93242" : "#2ca865"; ctx.fillRect(-s * 0.5, -s * 0.5, s, s);
            ctx.fillStyle = cr ? "#8f1826" : "#166139"; ctx.fillRect(s * 0.18, -s * 0.5, s * 0.32, s);
            ctx.fillStyle = "#ffe082";
            ctx.fillRect(-s * 0.12, -s * 0.5, s * 0.24, s); ctx.fillRect(-s * 0.5, -s * 0.12, s, s * 0.24);
            ctx.beginPath(); ctx.arc(0, -s * 0.52, s * 0.16, 0, TAU); ctx.fill();
          }
          ctx.restore();
        }
      }

      // 9. Top Christmas Star & foreground dendritic snowfall
      const apex = project(0, TREE_H + 6, 0, cam);
      drawTopStar(lerp(apex.x, treeX, heartMix), lerp(apex.y, 128, heartMix), starIgnite, heartMix, t);

      for (const f of snowFlakes) {
        const fy = ((f.y + f.speed * t) % 1.04) * H - 12;
        const fx = ((((f.x + Math.sin(t * 1.2 + f.phase) * f.sway) % 1) + 1) % 1) * W;
        if (f.glyph) drawSnowCrystal(fx, fy, f.size * 2.4, t * 0.55 + f.phase, f.strength * 0.82);
        else pushDot(fx, fy, f.size * 1.5, f.strength, f.tint);
      }
      flushDots();
    }

    return { renderAt };
  }

  window.createChristmasRenderer = createChristmasRenderer;
})();