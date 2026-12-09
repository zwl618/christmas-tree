// Deterministic 3D-projected Canvas renderer faithfully recreating nobody-r/christmas-tree
(function () {
    function createChristmasRenderer(canvas, cues) {
      const W = 1280;
      const H = 720;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d", { alpha: false });
      const D = window.buildChristmasData();
      const {
        TAU,
        TREE_H,
        PALETTE_RGB,
        clamp,
        lerp,
        smoothstep,
        coneRadius,
        ribbonAngle,
        particles,
        stringLights,
        ornaments,
        bgStars,
        floorStars,
        snowFlakes,
        ribbonGlints,
      } = D;
  
      const paletteStr = PALETTE_RGB.map((c) => c.join(","));
      const ALPHA_BUCKETS = 8;
      const buckets = Array.from({ length: PALETTE_RGB.length * ALPHA_BUCKETS }, () => []);
      const bucketStyles = buckets.map((_, idx) => {
        const cIdx = Math.floor(idx / ALPHA_BUCKETS);
        const a = Math.pow(((idx % ALPHA_BUCKETS) + 1) / ALPHA_BUCKETS, 1.28);
        return `rgba(${paletteStr[cIdx]},${a.toFixed(4)})`;
      });
      const alphaLut = Array.from({ length: 257 }, (_, i) =>
        clamp(Math.round(Math.pow(i / 256, 1 / 1.28) * ALPHA_BUCKETS) - 1, 0, ALPHA_BUCKETS - 1)
      );
  
      function pushDot(x, y, sz, alpha, tint) {
        if (alpha < 0.032 || x < -16 || x > W + 16 || y < -16 || y > H + 16) return;
        const bi = alphaLut[Math.min(256, Math.round(clamp(alpha) * 256))];
        buckets[tint * ALPHA_BUCKETS + bi].push(x, y, sz);
      }
  
      function flushDots() {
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
      }
  
      function makeGlowSprite(rgbIdx) {
        const c = document.createElement("canvas");
        c.width = c.height = 96;
        const g = c.getContext("2d");
        const grad = g.createRadialGradient(48, 48, 0, 48, 48, 48);
        grad.addColorStop(0, "rgba(255,252,244,0.95)");
        grad.addColorStop(0.11, `rgba(${paletteStr[rgbIdx]},0.72)`);
        grad.addColorStop(0.28, `rgba(${paletteStr[rgbIdx]},0.24)`);
        grad.addColorStop(0.58, `rgba(${paletteStr[rgbIdx]},0.055)`);
        grad.addColorStop(1, `rgba(${paletteStr[rgbIdx]},0)`);
        g.fillStyle = grad;
        g.fillRect(0, 0, 96, 96);
        return c;
      }
  
      const glowAmber = makeGlowSprite(0);
      const glowCream = makeGlowSprite(4);
      const glowCrimson = makeGlowSprite(5);
      const glowIce = makeGlowSprite(6);
  
      function drawEllipseGrad(target, x, y, rx, ry, stops) {
        target.save();
        target.translate(x, y);
        target.scale(rx, ry);
        const gr = target.createRadialGradient(0, 0, 0, 0, 0, 1);
        for (const [stop, color] of stops) gr.addColorStop(stop, color);
        target.fillStyle = gr;
        target.fillRect(-1, -1, 2, 2);
        target.restore();
      }
  
      // Pre-render midnight sky + subtle golden aurora rays
      const skyCanvas = document.createElement("canvas");
      skyCanvas.width = W;
      skyCanvas.height = H;
      const sctx = skyCanvas.getContext("2d", { alpha: false });
      const skyGrad = sctx.createLinearGradient(0, 0, W * 0.22, H);
      skyGrad.addColorStop(0, "#141a2e");
      skyGrad.addColorStop(0.52, "#0c1122");
      skyGrad.addColorStop(1, "#070b18");
      sctx.fillStyle = skyGrad;
      sctx.fillRect(0, 0, W, H);
      for (const [fx, rot, fw, alphaHex] of [
        [0.18, -0.37, 0.13, "38"],
        [0.31, -0.23, 0.12, "2c"],
        [0.44, -0.15, 0.18, "24"],
        [0.69, 0.31, 0.15, "2e"],
        [0.82, 0.16, 0.21, "24"],
      ]) {
        sctx.save();
        sctx.translate(W * fx, H * 0.12);
        sctx.rotate(rot);
        drawEllipseGrad(sctx, 0, 0, Math.max(54, W * fw), H * 0.58, [
          [0, `#d9a95c${alphaHex}`],
          [0.5, "#b0803a1c"],
          [1, "#b0803a00"],
        ]);
        sctx.restore();
      }
  
      function drawSprite(img, x, y, sz, alpha) {
        if (alpha < 0.015 || sz <= 0.5) return;
        ctx.globalAlpha = clamp(alpha);
        ctx.drawImage(img, x - sz * 0.5, y - sz * 0.5, sz, sz);
        ctx.globalAlpha = 1;
      }
  
      function drawDiamondStar(x, y, rad, alpha, color) {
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
      }
  
      function drawFivePointStar(x, y, outerR, innerR, spinY, alpha) {
        if (alpha < 0.02) return;
        const squash = 0.52 + 0.48 * Math.abs(Math.cos(spinY));
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(squash, 1);
        ctx.globalAlpha = clamp(alpha);
        const gr = ctx.createRadialGradient(0, -outerR * 0.18, 0, 0, 0, outerR);
        gr.addColorStop(0, "#fffdf5");
        gr.addColorStop(0.45, "#ffd98a");
        gr.addColorStop(1, "#e59e3d");
        ctx.fillStyle = gr;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const rr = i % 2 === 0 ? outerR : innerR;
          const a = (i / 10) * TAU - Math.PI / 2;
          const px = Math.cos(a) * rr;
          const py = Math.sin(a) * rr;
          i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(255,248,225,0.85)";
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.restore();
        ctx.globalAlpha = 1;
      }
  
      function drawSnowCrystal(x, y, rad, rot, alpha) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.globalAlpha = clamp(alpha);
        ctx.lineWidth = 0.75;
        ctx.strokeStyle = "#fff1e0";
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const tip = rad * 0.69;
          ctx.moveTo(0, 0);
          ctx.lineTo(ca * rad, sa * rad);
          ctx.moveTo(ca * tip - sa * rad * 0.2, sa * tip + ca * rad * 0.2);
          ctx.lineTo(ca * rad * 0.48, sa * rad * 0.48);
          ctx.lineTo(ca * tip + sa * rad * 0.2, sa * tip - ca * rad * 0.2);
        }
        ctx.stroke();
        ctx.restore();
        ctx.globalAlpha = 1;
      }
  
      function getCamera(t) {
        const panT = smoothstep(6.35, 7.35, t);
        const centerX = lerp(W * 0.5, 400, panT);
        const burstPulse =
          smoothstep(cues.starlight_burst - 0.1, cues.starlight_peak, t) *
          (1 - smoothstep(cues.starlight_peak, cues.tree_reform + 0.25, t));
        const zoom = 1.07 + 0.055 * smoothstep(2.8, 5.2, t) - 0.11 * burstPulse - 0.03 * panT;
        const baseY = lerp(632, 622, smoothstep(3.2, 5.4, t)) + 8 * panT;
        const tilt = 0.128 + 0.03 * Math.sin(t * 0.42);
        return { centerX, baseY, scale: zoom, tilt, burstPulse };
      }
  
      const projTmp = { x: 0, y: 0, depth: 1, zCam: 0 };
      function project(x, y, z, cam) {
        const ct = Math.cos(cam.tilt);
        const st = Math.sin(cam.tilt);
        const zCam = ct * z - st * (y - 220);
        const depth = 935 / Math.max(220, 935 - zCam);
        projTmp.x = cam.centerX + x * cam.scale * depth;
        projTmp.y = cam.baseY - (y * ct + z * st) * cam.scale * depth;
        projTmp.depth = depth;
        projTmp.zCam = zCam;
        return projTmp;
      }
  
      function drawShootingStar(t, startT, dur, x0, y0, x1, y1, scale) {
        if (t < startT || t > startT + dur) return;
        const u = (t - startT) / dur;
        const sx = lerp(x0, x1, u);
        const sy = lerp(y0, y1, u);
        const tailLen = 135 * Math.sin(Math.PI * u);
        const dx = x1 - x0;
        const dy = y1 - y0;
        const inv = 1 / Math.hypot(dx, dy);
        const tx = sx - dx * inv * tailLen;
        const ty = sy - dy * inv * tailLen;
        const gr = ctx.createLinearGradient(sx, sy, tx, ty);
        gr.addColorStop(0, "rgba(255,244,218,0.92)");
        gr.addColorStop(0.24, "rgba(255,216,138,0.48)");
        gr.addColorStop(1, "rgba(255,216,138,0)");
        ctx.strokeStyle = gr;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        drawSprite(glowCream, sx, sy, 22 * scale, Math.sin(Math.PI * u));
      }
  
      function drawOrnamentItem(item, alpha) {
        const { sx, sy, sr, kind, variant, rot } = item;
        ctx.save();
        ctx.globalAlpha = clamp(alpha);
        if (kind === "ball") {
          const gr = ctx.createRadialGradient(sx - sr * 0.32, sy - sr * 0.34, sr * 0.08, sx, sy, sr);
          gr.addColorStop(0, "#fffbe8");
          gr.addColorStop(0.32, "#ffd97d");
          gr.addColorStop(0.76, "#c98b2e");
          gr.addColorStop(1, "#6b4110");
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, TAU);
          ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.85)";
          ctx.beginPath();
          ctx.arc(sx - sr * 0.34, sy - sr * 0.34, sr * 0.22, 0, TAU);
          ctx.fill();
        } else {
          ctx.translate(sx, sy);
          ctx.rotate(rot);
          const half = sr * 0.92;
          const faceColor = variant === "crimson" ? "#c23b4b" : "#2f7554";
          const hiColor = variant === "crimson" ? "#e85d6d" : "#449c73";
          const gr = ctx.createLinearGradient(-half, -half, half, half);
          gr.addColorStop(0, hiColor);
          gr.addColorStop(1, faceColor);
          ctx.fillStyle = gr;
          ctx.fillRect(-half, -half, half * 2, half * 2);
          ctx.fillStyle = "#ffd98a";
          ctx.fillRect(-half * 0.2, -half, half * 0.4, half * 2);
          ctx.fillRect(-half, -half * 0.2, half * 2, half * 0.4);
          ctx.strokeStyle = "rgba(255,244,216,0.4)";
          ctx.lineWidth = 0.7;
          ctx.strokeRect(-half, -half, half * 2, half * 2);
        }
        ctx.restore();
      }
  
      function renderAt(t) {
        const cam = getCamera(t);
        const S = cam.scale;
        const rot = t * 0.28;
        const cosR = Math.cos(rot);
        const sinR = Math.sin(rot);
        const festiveMix = smoothstep(cues.festive_bloom - 0.3, cues.festive_bloom + 1.25, t);
        const burst = cam.burstPulse;
        const breath = 1 + 0.012 * Math.sin(t * 2.1) + 0.04 * burst;
        const introVis = 0.62 + 0.38 * smoothstep(0, 0.55, t);
  
        // 1. Midnight sky + moving warm tree atmosphere halo
        ctx.globalCompositeOperation = "source-over";
        ctx.drawImage(skyCanvas, 0, 0);
        drawEllipseGrad(ctx, cam.centerX, cam.baseY - 255 * S, 390 * S * (1 + 0.28 * burst), 385 * S, [
          [0, "rgba(78,60,28,0.82)"],
          [0.42, "rgba(50,37,15,0.58)"],
          [0.74, "rgba(32,22,7,0.32)"],
          [1, "rgba(32,22,7,0)"],
        ]);
        drawEllipseGrad(ctx, cam.centerX, cam.baseY + 4 * S, 480 * S, 96 * S, [
          [0, "rgba(128,94,34,0.68)"],
          [0.44, "rgba(77,58,21,0.38)"],
          [1, "rgba(44,31,8,0)"],
        ]);
  
        if (festiveMix > 0.05) {
          const tb = project(0, 12, 0, cam);
          const tw = 15 * S * tb.depth;
          const th = 36 * S * tb.depth;
          ctx.globalAlpha = festiveMix * (1 - burst * 0.7) * 0.85;
          ctx.fillStyle = "#4d311e";
          ctx.fillRect(tb.x - tw * 0.5, tb.y - th * 0.5, tw, th);
          ctx.globalAlpha = 1;
        }
  
        ctx.globalCompositeOperation = "lighter";
  
        // 2. Background stars + shooting stars
        for (let i = 0; i < bgStars.length; i++) {
          const st = bgStars[i];
          const sx = st.x * W;
          const sy = st.y * H;
          const tw = 0.72 + 0.28 * Math.sin(t * 1.6 + st.phase);
          pushDot(sx, sy, st.size * S, tw * st.strength, st.tint);
          if (st.size > 1.85 && tw > 0.8) {
            drawSprite(glowCream, sx, sy, st.size * 8.5 * S, tw * st.strength * 0.48);
          }
        }
        flushDots();
        drawShootingStar(t, cues.shooting_star, 1.15, W * 0.22, H * 0.08, W * 0.72, H * 0.26, S);
        drawShootingStar(t, 8.25, 1.1, W * 0.56, H * 0.09, W * 0.92, H * 0.22, S * 0.85);
  
        // 3. Golden galaxy floor & concentric orbital rings
        const floorSpin = t * 0.13;
        const floorAlpha = 0.52 + 0.48 * smoothstep(0.0, 1.8, t);
        for (let i = 0; i < floorStars.length; i++) {
          const fs = floorStars[i];
          const a = fs.angle + floorSpin * (1.85 - fs.radius * 0.002) + fs.radius * 0.0088;
          const rr = fs.radius + 9 * Math.sin(a * 2 + fs.phase);
          const p = project(Math.cos(a) * rr, fs.height, Math.sin(a) * rr, cam);
          const tw = (0.64 + 0.36 * Math.sin(t * 2.6 + fs.phase)) * fs.strength;
          const wave = 0.46 + 0.54 * Math.pow(0.5 + 0.5 * Math.cos(rr * 0.082 - a * 1.6), 2);
          const falloff = Math.max(0.18, 1 - fs.radius / 640);
          pushDot(p.x, p.y, fs.size * S * p.depth, tw * wave * falloff * floorAlpha, fs.tint);
        }
        flushDots();
  
        const fp = project(0, 1, 0, cam);
        for (let k = 0; k < 8; k++) {
          const rx = (102 + k * 30) * S;
          const a0 = floorSpin * (1.8 - k * 0.13) + k * 1.73;
          ctx.strokeStyle = `rgba(255,208,132,${(0.32 / (1 + k * 0.26)) * floorAlpha})`;
          ctx.lineWidth = (0.9 - k * 0.045) * S;
          ctx.beginPath();
          ctx.ellipse(fp.x, fp.y + k * 1.7 * S, rx, rx * 0.185, 0, a0, a0 + 0.84 + k * 0.052);
          ctx.stroke();
        }
        if (festiveMix > 0.02) {
          const ringPulse = 0.28 + 0.08 * Math.sin(t * 2.4);
          drawEllipseGrad(ctx, fp.x, fp.y + 3 * S, 245 * S, 48 * S, [
            [0, `rgba(255,212,132,${(0.24 * festiveMix).toFixed(3)})`],
            [0.55, `rgba(255,198,108,${(0.14 * festiveMix).toFixed(3)})`],
            [0.82, `rgba(255,190,96,${(0.05 * festiveMix).toFixed(3)})`],
            [1, "rgba(255,190,96,0)"],
          ]);
          ctx.strokeStyle = `rgba(255,222,155,${(ringPulse * 0.72 * festiveMix).toFixed(3)})`;
          ctx.lineWidth = 1.6 * S;
          ctx.beginPath();
          ctx.ellipse(fp.x, fp.y + 2 * S, 198 * S, 36.5 * S, 0, 0, TAU);
          ctx.stroke();
          ctx.strokeStyle = `rgba(255,204,122,${(ringPulse * 0.32 * festiveMix).toFixed(3)})`;
          ctx.lineWidth = 4.5 * S;
          ctx.beginPath();
          ctx.ellipse(fp.x, fp.y + 2 * S, 198 * S, 36.5 * S, 0, 0, TAU);
          ctx.stroke();
        }
  
        // 4. Golden 4.25-turn spiral ribbon
        const ribbonProg = smoothstep(cues.ribbon_start, cues.star_ignite + 0.08, t);
        const ribbonVis = ribbonProg * (1 - burst * 0.72);
        if (ribbonVis > 0.01) {
          const steps = Math.ceil(420 * ribbonProg);
          for (const isFront of [false, true]) {
            ctx.beginPath();
            let started = false;
            for (let i = 0; i <= steps; i++) {
              const u = i / 420;
              const ang = ribbonAngle(u, rot);
              const rad = coneRadius(u) * 1.036;
              const zz = Math.sin(ang) * rad;
              if ((zz >= 0) !== isFront) {
                started = false;
                continue;
              }
              const p = project(Math.cos(ang) * rad, u * TREE_H + 3, zz, cam);
              if (started) ctx.lineTo(p.x, p.y);
              else ctx.moveTo(p.x, p.y);
              started = true;
            }
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            for (const [lw, col] of [
              [14, "rgba(255,196,110,0.042)"],
              [6.2, "rgba(255,214,140,0.13)"],
              [2.6, "rgba(255,228,170,0.29)"],
              [1.0, "rgba(255,245,222,0.52)"],
            ]) {
              ctx.globalAlpha = (isFront ? 0.92 : 0.44) * Math.min(1, ribbonProg * 2.8) * (1 - burst * 0.72);
              ctx.lineWidth = lw * S;
              ctx.strokeStyle = col;
              ctx.stroke();
            }
            ctx.globalAlpha = 1;
          }
          if (ribbonProg < 0.995) {
            const ang = ribbonAngle(ribbonProg, rot);
            const rad = coneRadius(ribbonProg) * 1.036;
            const hp = project(Math.cos(ang) * rad, ribbonProg * TREE_H + 3, Math.sin(ang) * rad, cam);
            const headA = Math.sin(Math.PI * ribbonProg) * 0.96;
            drawSprite(glowAmber, hp.x, hp.y, 112 * S, headA);
            drawDiamondStar(hp.x, hp.y, 12 * S, headA, "#fff6e4");
          }
        }
  
        // 5. Golden + Jewel Tree Particles
        const sinTw = Math.sin(t * 2.8);
        const cosTw = Math.cos(t * 2.8);
        const coalDone = t >= 3.25;
        for (let i = 0; i < particles.length; i++) {
          const pt = particles[i];
          let px = (pt.x * cosR - pt.z * sinR) * breath;
          let pz = (pt.x * sinR + pt.z * cosR) * breath;
          const tw = pt.phaseSin * cosTw + pt.phaseCos * sinTw;
          let py = pt.y + tw * (pt.kind >= 2 ? 0.75 : 1.45);
          let vis = introVis;
  
          if (!coalDone) {
            const st = clamp(pt.y / TREE_H) * 0.65 + pt.delay * 0.82;
            const cProg = smoothstep(st - 0.55, st + 1.55, t);
            const swirlA = pt.origin + (t + 0.8) * (1.15 + 0.55 * pt.delay);
            const swirlR = (1 - cProg) * pt.distance * (0.78 + cProg * 0.24);
            px = px * cProg + Math.cos(swirlA) * swirlR;
            pz = pz * cProg + Math.sin(swirlA) * swirlR * 0.62;
            py = lerp(225 + pt.lift * 0.72, py, cProg);
            vis = (0.42 + 0.58 * cProg) * introVis;
          }
  
          if (burst > 0.001) {
            const bScale = burst * pt.bDist;
            px += pt.bx * bScale;
            py += pt.by * bScale * 0.82;
            pz += pt.bz * bScale;
          }
  
          const p = project(px, py, pz, cam);
          const isFoliage = pt.kind >= 2;
          const depthFade =
            pt.kind === 3
              ? clamp(0.82 + pz / 320, 0.36, 1.15)
              : clamp((isFoliage ? 0.78 : 0.7) + pz / 250, 0.38, 1.16);
          const flicker = isFoliage ? 0.9 + 0.1 * tw : 0.75 + 0.25 * tw;
          const sz = pt.size * S * (1 + 0.28 * burst) * p.depth;
          const useTint = festiveMix > 0.35 && (i & 3) === 0 ? pt.jewelTint : pt.tint;
          pushDot(p.x, p.y, sz, pt.brightness * flicker * depthFade * vis * (1 + 0.22 * burst), useTint);
        }
        flushDots();
  
        // 6. 5-turn twinkling jewel string light bulbs
        if (festiveMix > 0.02) {
          for (let i = 0; i < stringLights.length; i++) {
            const sl = stringLights[i];
            let lx = (sl.x * cosR - sl.z * sinR) * breath;
            let lz = (sl.x * sinR + sl.z * cosR) * breath;
            let ly = sl.y;
            if (burst > 0.001) {
              lx += sl.bx * burst * sl.bDist;
              ly += sl.by * burst * sl.bDist;
              lz += sl.bz * burst * sl.bDist;
            }
            const p = project(lx, ly, lz, cam);
            const pulse = 0.52 + 0.48 * Math.sin(t * 4.4 + sl.phase);
            const depthA = clamp(0.68 + lz / 290, 0.3, 1.0);
            const a = festiveMix * pulse * depthA;
            const sprite = sl.tint === 5 ? glowCrimson : sl.tint === 6 ? glowIce : glowAmber;
            drawSprite(sprite, p.x, p.y, (13.5 + 4.5 * pulse) * S * p.depth, a * 0.72);
            pushDot(p.x, p.y, 2.7 * S * p.depth, a, sl.tint);
          }
          flushDots();
        }
  
        // 7. Depth-sorted 3D festive ornaments
        if (festiveMix > 0.03) {
          const sorted = [];
          for (let i = 0; i < ornaments.length; i++) {
            const o = ornaments[i];
            const oa = smoothstep(cues.festive_bloom - 0.2 + o.appearDelay * 0.5, cues.festive_bloom + 0.65 + o.appearDelay * 0.5, t);
            if (oa < 0.02) continue;
            let ox = (o.x * cosR - o.z * sinR) * breath;
            let oz = (o.x * sinR + o.z * cosR) * breath;
            let oy = o.y;
            if (burst > 0.001) {
              ox += o.bx * burst * o.bDist;
              oy += o.by * burst * o.bDist * 0.85;
              oz += o.bz * burst * o.bDist;
            }
            const p = project(ox, oy, oz, cam);
            sorted.push({
              sx: p.x,
              sy: p.y,
              zCam: p.zCam,
              sr: o.size * S * p.depth * (0.7 + 0.3 * oa) * (1 + 0.18 * burst),
              kind: o.kind,
              variant: o.variant,
              rot: o.rotPhase + t * o.rotSpeed,
              alpha: oa * clamp(0.75 + oz / 280, 0.38, 1.0),
            });
          }
          sorted.sort((a, b) => a.zCam - b.zCam);
          ctx.globalCompositeOperation = "source-over";
          for (let i = 0; i < sorted.length; i++) {
            drawOrnamentItem(sorted[i], sorted[i].alpha);
          }
          ctx.globalCompositeOperation = "lighter";
        }
  
        // 8. Diamond ribbon glints
        const glintVis = smoothstep(1.2, 2.9, t) * (1 - burst * 0.55);
        for (let i = 0; i < ribbonGlints.length; i++) {
          const rg = ribbonGlints[i];
          const spark = Math.pow(0.5 + 0.5 * Math.sin(t * rg.frequency + rg.phase), 9);
          if (spark * glintVis < 0.14) continue;
          const ang = ribbonAngle(rg.height, rot);
          const rad = coneRadius(rg.height) * 1.04;
          const zz = Math.sin(ang) * rad;
          const p = project(Math.cos(ang) * rad, rg.height * TREE_H + 3, zz, cam);
          const a = spark * glintVis * clamp(0.7 + zz / 260, 0.28, 1.0);
          const sz = rg.size * S;
          drawSprite(rg.phase > 3 ? glowAmber : glowCream, p.x, p.y, sz * 6.2, a * 0.68);
          drawDiamondStar(p.x, p.y, sz, a * 0.88, "#fff6e4");
        }
  
        // 9. Radiant Crown Star Topper
        const starVis = smoothstep(cues.star_ignite - 0.35, cues.star_ignite + 0.65, t);
        if (starVis > 0.01) {
          const sp = project(0, TREE_H + 25 + burst * 28, 4, cam);
          const starPulse = 0.84 + 0.16 * Math.sin(t * 3.1) + 0.35 * burst;
          const sz = 19 * S * (0.65 + 0.35 * starVis);
          drawSprite(glowAmber, sp.x, sp.y, sz * 11.5 * starPulse, starVis * 0.66);
          drawSprite(glowCream, sp.x, sp.y, sz * 4.8 * starPulse, starVis * 0.92);
          ctx.save();
          ctx.translate(sp.x, sp.y);
          ctx.rotate(Math.PI / 4);
          drawDiamondStar(0, 0, sz * 0.82 * starPulse, starVis * 0.52, "#ffe1a8");
          ctx.restore();
          drawDiamondStar(sp.x, sp.y, sz * 1.15 * starPulse, starVis * 0.94, "#fff6e4");
          ctx.globalCompositeOperation = "source-over";
          drawFivePointStar(sp.x, sp.y, 16 * S * starVis, 6.8 * S * starVis, t * 1.3, starVis * 0.95);
          ctx.globalCompositeOperation = "lighter";
        }
  
        // 10. Falling 6-pointed crystalline snowflakes + glowing snow bokeh
        for (let i = 0; i < snowFlakes.length; i++) {
          const sf = snowFlakes[i];
          const yFrac = (sf.y + t * sf.speed) % 1;
          const sway = Math.sin(t * 0.85 + sf.phase);
          const sx = W * ((sf.x + sway * sf.sway + 1) % 1);
          const sy = yFrac * (H + 36) - 18;
          const fade = smoothstep(0, 0.08, yFrac) * (1 - smoothstep(0.91, 1, yFrac));
          const a = fade * sf.strength * (0.82 + 0.18 * sway);
          if (sf.glyph) {
            drawSnowCrystal(sx, sy, (2.7 + sf.size) * S, t * 0.28 + sf.phase, a * 0.78);
          } else {
            pushDot(sx, sy, sf.size * S, a, sf.tint);
            if (sf.size > 2.2) {
              drawSprite(glowAmber, sx, sy, 16 * S, a * 0.25);
            }
          }
        }
        flushDots();
  
        ctx.globalCompositeOperation = "source-over";
      }
  
      return { renderAt };
    }
  
    window.createChristmasRenderer = createChristmasRenderer;
  })();