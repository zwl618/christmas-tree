// Deterministic seeded geometry & palette derived from nobody-r/christmas-tree
(function () {
    const TAU = Math.PI * 2;
    const TREE_H = 453;
    const TIERS = 11;
    const RIBBON_TURNS = 4.25;
    const RIBBON_PHASE = 0.42;
  
    // 5 warm champagne gold stops (from Qz) + 3 festive jewel accents (from ez)
    const PALETTE_RGB = [
      [255, 190, 100], // 0: deep amber gold
      [255, 208, 130], // 1: warm gold
      [255, 224, 160], // 2: champagne gold
      [255, 238, 200], // 3: soft cream gold
      [255, 248, 230], // 4: starlight white-gold
      [255, 96, 108],  // 5: festive crimson (#ff5964 lifted for bloom)
      [159, 216, 255], // 6: frost ice blue (#9fd8ff)
      [136, 232, 174], // 7: pine emerald glint
    ];
  
    const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
    const lerp = (a, b, t) => a + (b - a) * t;
    const smoothstep = (a, b, x) => {
      const t = clamp((x - a) / (b - a));
      return t * t * (3 - 2 * t);
    };
  
    function coneRadius(r) {
      return 180 * Math.pow(1 - clamp(r), 1.14) + 2;
    }
  
    function tierRadius(r, theta) {
      const ripple = 0.01 * Math.sin(theta * 5 + r * 40) + 0.006 * Math.sin(theta * 9 - r * 63);
      const tierPos = clamp((r + ripple) * TIERS, 0, TIERS - 0.001);
      const tierIndex = Math.floor(tierPos);
      const scallop = 1 - (tierPos % 1) * 0.26;
      const lobes =
        0.96 +
        0.044 * Math.cos(7 * theta + tierIndex * 2.38) +
        0.027 * Math.cos(13 * theta - tierIndex * 1.52);
      return coneRadius(r) * scallop * lobes;
    }
  
    function ribbonAngle(r, rotOffset) {
      return r * TAU * RIBBON_TURNS + rotOffset + RIBBON_PHASE;
    }
  
    function buildChristmasData() {
      let seed = 1225;
      function rand() {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      }
      const gauss = () => rand() + rand() + rand() - 1.5;
      const pickWeighted = (weights) => {
        let r = rand();
        for (let i = 0; i < weights.length; i++) {
          r -= weights[i];
          if (r < 0) return i;
        }
        return weights.length - 1;
      };
  
      const particles = [];
      function addParticle(theta, rad, y, kind, brightness, size, tint) {
        const ph = rand() * TAU;
        const dx = (rand() - 0.5) * 2;
        const dy = (rand() - 0.5) * 1.65;
        const dz = (rand() - 0.5) * 2;
        const dl = Math.hypot(dx, dy, dz) || 1;
        const jr = rand();
        let jewelTint = tint;
        if (jr < 0.14) jewelTint = 5;
        else if (jr < 0.21) jewelTint = 6;
        else if (jr < 0.25) jewelTint = 7;
  
        particles.push({
          x: Math.cos(theta) * rad,
          z: Math.sin(theta) * rad,
          y,
          kind,
          brightness,
          size,
          tint,
          jewelTint,
          phaseSin: Math.sin(ph),
          phaseCos: Math.cos(ph),
          delay: rand() * 0.85,
          origin: rand() * TAU,
          distance: 230 + rand() * 360,
          lift: (rand() - 0.5) * 520,
          bx: dx / dl,
          by: dy / dl,
          bz: dz / dl,
          bDist: 165 + rand() * 270,
          twinkleRate: 2.1 + rand() * 2.4,
        });
      }
  
      // 1. Inner warm volume core
      for (let i = 0; i < 2900; i++) {
        const r = Math.pow(rand(), 1.65);
        const th = rand() * TAU;
        const rad = tierRadius(r, th) * (0.14 + 0.84 * Math.sqrt(rand()));
        addParticle(th, rad, r * TREE_H + gauss() * 8, 0, 0.16 + rand() * 0.34, 0.72 + Math.pow(rand(), 2) * 1.45, pickWeighted([0.38, 0.36, 0.17, 0.085, 0.005]));
      }
  
      // 2. Dense sculpted pine foliage particles
      for (let i = 0; i < 10200; i++) {
        const r = Math.pow(rand(), 1.46);
        const th = rand() * TAU;
        const c1 = 0.5 + 0.5 * Math.cos(th * 7 + r * 89);
        const c2 = 0.5 + 0.5 * Math.cos(th * 3 - r * 36 + 1.1) * Math.sin(th * 8 + r * 83);
        const rad = tierRadius(r, th) * (0.65 + 0.37 * Math.pow(rand(), 0.57)) + gauss() * 6.5;
        const y = r * TREE_H + gauss() * (7.5 - 2.8 * r);
        const sz = 0.65 + Math.pow(rand(), 2.2) * (1.72 + c1 * 0.66);
        const br = (0.26 + 0.56 * rand()) * (0.72 + 0.32 * c2 + 0.12 * c1);
        addParticle(th, rad, y, 2, br, sz, pickWeighted([0.02, 0.12, 0.31, 0.53, 0.02]));
      }
  
      // 3. 11 luminous scalloped tier ridges
      for (let tier = 0; tier < TIERS; tier++) {
        const tr = tier / TIERS;
        const count = Math.round(210 + 1020 * Math.pow(1 - tr, 1.62));
        for (let j = 0; j < count; j++) {
          const th = rand() * TAU;
          const lobe = Math.cos(th * (tier < 5 ? 7 : 5) + tier * 2.38);
          const r = (tier + 0.18 + lobe * 0.105 + gauss() * 0.17 + Math.pow(rand(), 2) * 0.17) / TIERS;
          const rad = tierRadius(r, th) * (0.56 + 0.48 * Math.pow(rand(), 0.58)) + gauss() * (4.2 - 2.1 * tr);
          const y = r * TREE_H + gauss() * (7.0 - tr * 3.4);
          const br = (0.5 + rand() * 0.4) * (0.86 + lobe * 0.12);
          const sz = 0.96 + Math.pow(rand(), 2.22) * (1.84 - tr * 0.45);
          addParticle(th, rad, y, 3, br, sz, pickWeighted([0.008, 0.03, 0.22, 0.73, 0.012]));
        }
      }
  
      // 4. Spiral ribbon stardust sheath
      for (let i = 0; i < 1250; i++) {
        const r = Math.pow(rand(), 1.28);
        const th = ribbonAngle(r, 0) + gauss() * 0.42;
        const rad = coneRadius(r) * 1.04 + gauss() * (6.5 - 2.8 * r);
        addParticle(th, rad, r * TREE_H + gauss() * 7 + 3, 1, 0.36 + rand() * 0.54, 0.68 + Math.pow(rand(), 2.55) * 1.5, pickWeighted([0.03, 0.11, 0.21, 0.33, 0.32]));
      }
  
      // 5. 5-turn twinkling string light garland (faithful to ez JP)
      const stringLights = [];
      const LIGHT_COUNT = 220;
      for (let i = 0; i < LIGHT_COUNT; i++) {
        const u = i / LIGHT_COUNT;
        const y = (0.04 + u * 0.91) * TREE_H;
        const rad = coneRadius(u * 0.93) * 1.05 + 4;
        const th = u * 5.0 * TAU + 0.9;
        const cr = rand();
        const tint = cr < 0.66 ? 1 : cr < 0.88 ? 5 : 6;
        const dx = Math.cos(th);
        const dz = Math.sin(th);
        stringLights.push({
          x: dx * rad,
          y,
          z: dz * rad,
          phase: rand() * TAU,
          tint,
          bx: dx * 0.9,
          by: (rand() - 0.45) * 0.8,
          bz: dz * 0.9,
          bDist: 170 + rand() * 190,
        });
      }
  
      // 6. 3D Festive Ornaments: crimson/emerald gift cubes + metallic gold baubles (faithful to ez ZP)
      const ornaments = [];
      for (let i = 0; i < 96; i++) {
        const isBox = i < 42;
        const r = 0.06 + Math.pow(rand(), 1.18) * 0.82;
        const th = rand() * TAU;
        const rad = tierRadius(r, th) * (0.76 + rand() * 0.26);
        const y = r * TREE_H;
        const dx = Math.cos(th);
        const dz = Math.sin(th);
        const variant = isBox ? (rand() > 0.48 ? "crimson" : "emerald") : "gold";
        ornaments.push({
          kind: isBox ? "box" : "ball",
          variant,
          x: dx * rad,
          y,
          z: dz * rad,
          size: isBox ? 7.2 + rand() * 4.8 : 5.4 + rand() * 4.2,
          rotPhase: rand() * TAU,
          rotSpeed: (isBox ? 0.55 : 0.35) + rand() * 0.7,
          bx: dx * (0.75 + rand() * 0.4),
          by: (rand() - 0.42) * 0.95,
          bz: dz * (0.75 + rand() * 0.4),
          bDist: 165 + rand() * 230,
          appearDelay: r * 0.55 + rand() * 0.35,
        });
      }
  
      // 7. Background midnight stars
      const bgStars = Array.from({ length: 260 }, () => ({
        x: rand(),
        y: rand() * 0.88,
        phase: rand() * TAU,
        size: 0.55 + Math.pow(rand(), 4.6) * 1.85,
        strength: 0.24 + rand() * 0.6,
        tint: pickWeighted([0.12, 0.14, 0.22, 0.3, 0.22]),
      }));
  
      // 8. Elliptical golden galaxy floor particles
      const floorStars = Array.from({ length: 2100 }, () => ({
        angle: rand() * TAU,
        radius: 24 + 540 * Math.pow(rand(), 1.14),
        height: -12 + 20 * rand() + Math.pow(rand(), 5) * 12,
        size: 0.42 + Math.pow(rand(), 2.9) * 1.65,
        phase: rand() * TAU,
        strength: 0.14 + 0.54 * rand(),
        tint: pickWeighted([0.28, 0.31, 0.22, 0.16, 0.03]),
      }));
  
      // 9. Falling crystalline snowflakes + soft bokeh
      const snowFlakes = Array.from({ length: 250 }, (_, idx) => ({
        x: rand(),
        y: rand(),
        phase: rand() * TAU,
        speed: 0.024 + Math.pow(rand(), 1.55) * 0.068,
        sway: 0.01 + 0.026 * rand(),
        size: 0.68 + Math.pow(rand(), 2.5) * 2.4,
        strength: 0.32 + rand() * 0.45,
        glyph: idx < 26,
        tint: idx % 7 === 0 ? 6 : idx % 5 === 0 ? 2 : 4,
      }));
  
      // 10. Ribbon diamond glints
      const ribbonGlints = Array.from({ length: 42 }, () => ({
        height: rand() * 0.92,
        phase: rand() * TAU,
        frequency: 1.15 + rand() * 2.5,
        size: 2.3 + rand() * 5.1,
      }));
  
      return {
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
      };
    }
  
    window.buildChristmasData = buildChristmasData;
  })();