(() => {
  'use strict';

  const A = Retro.Audio;
  const I = Retro.Input;
  const N = Retro.WorldNoise;
  const G = Retro.WorldGL;
  const { M4, Gen } = G;

  const canvas = document.getElementById('game');
  const gl = canvas.getContext('webgl2', { antialias: true });

  const els = {
    boot: document.getElementById('boot'),
    pause: document.getElementById('pause'),
    win: document.getElementById('win'),
    winTime: document.getElementById('win-time'),
    winBest: document.getElementById('win-best'),
    count: document.getElementById('hud-count'),
    timer: document.getElementById('hud-timer'),
    compass: document.getElementById('compass-arrow'),
    dist: document.getElementById('compass-dist'),
    minimap: document.getElementById('minimap'),
    toast: document.getElementById('toast'),
    glide: document.getElementById('glide-fx'),
    err: document.getElementById('webgl-error'),
  };

  if (!gl) {
    els.err.classList.add('show');
    els.boot.classList.add('hidden');
    return;
  }

  const HALF = N.HALF;
  const DAY_LEN = 240;
  const FOV = 60 * Math.PI / 180;
  const NEAR = 0.3;
  const FAR = 1000;
  const FOG_DENSITY = 0.0038;
  const GRAVITY = -24;
  const JUMP_V = 10;
  const WALK = 8.5;
  const SPRINT = 13;
  const SWIM = 4.5;
  const GLIDE_SINK = -2.3;
  const GLIDE_SPEED = 13;

  const WATER_DEEP = [0.020, 0.11, 0.22];
  const WATER_SHALLOW = [0.09, 0.42, 0.48];

  function shiftVerts(m, dx, dy, dz) {
    for (let i = 0; i < m.verts.length; i += 6) {
      m.verts[i] += dx;
      m.verts[i + 1] += dy;
      m.verts[i + 2] += dz;
    }
    return m;
  }

  function mulChain(...mats) {
    const out = M4.create();
    for (const m of mats) M4.multiply(out, out, m);
    return out;
  }

  function terrainColor(h, sl, x, z) {
    const v = N.hash2(Math.round(x * 2), Math.round(z * 2), 999) * 0.12 - 0.06;
    let c;
    if (h < 0.45) {
      const deep = Math.min(1, Math.max(0, -h / 5));
      c = [0.80 * (1 - deep * 0.55), 0.74 * (1 - deep * 0.5), 0.54 * (1 - deep * 0.3)];
    } else if (h < 1.4) {
      const t = (h - 0.45) / 0.95;
      c = [0.80 + (0.24 - 0.80) * t, 0.74 + (0.62 - 0.74) * t, 0.54 + (0.33 - 0.54) * t];
    } else {
      const t = Math.min(1, (h - 1.4) / 14);
      c = [0.24 - 0.08 * t, 0.62 - 0.18 * t, 0.33 - 0.10 * t];
    }
    const rockT = Math.min(1, Math.max(0, (sl - 0.55) / 0.5)) + Math.min(1, Math.max(0, (h - 16) / 6)) * 0.7;
    const rk = Math.min(1, rockT);
    c = [c[0] + (0.47 - c[0]) * rk, c[1] + (0.44 - c[1]) * rk, c[2] + (0.50 - c[2]) * rk];
    const snowT = Math.min(1, Math.max(0, (h - 21 - v * 10) / 4));
    c = [c[0] + (0.92 - c[0]) * snowT, c[1] + (0.94 - c[1]) * snowT, c[2] + (0.97 - c[2]) * snowT];
    return [Math.min(1, Math.max(0, c[0] + v)), Math.min(1, Math.max(0, c[1] + v)), Math.min(1, Math.max(0, c[2] + v))];
  }

  function findSpawn() {
    let best = null;
    let bestScore = Infinity;
    for (let x = -95; x <= 95; x++) {
      for (let z = 30; z <= 95; z++) {
        const h = N.terrainHeight(x, z);
        if (h < 0.9 || h > 2.6) continue;
        const s = N.slope(x, z);
        if (s > 0.5) continue;
        const score = Math.abs(x) * 0.5 + (95 - z) + s * 20;
        if (score < bestScore) {
          bestScore = score;
          best = { x, z, h };
        }
      }
    }
    return best || { x: 0, z: 60, h: Math.max(0.5, N.terrainHeight(0, 60)) };
  }

  function findPeaks(minH, count, minDist, avoid) {
    const cands = [];
    for (let x = -148; x <= 148; x += 2) {
      for (let z = -148; z <= 148; z += 2) {
        const h = N.terrainHeight(x, z);
        if (h < minH) continue;
        let isMax = true;
        for (const [dx, dz] of [[5, 0], [-5, 0], [0, 5], [0, -5]]) {
          if (N.terrainHeight(x + dx, z + dz) > h) { isMax = false; break; }
        }
        if (isMax) cands.push({ x, z, h });
      }
    }
    cands.sort((a, b) => b.h - a.h);
    const out = [];
    for (const c of cands) {
      if (out.every((p) => Math.hypot(p.x - c.x, p.z - c.z) > minDist) &&
          avoid.every((p) => Math.hypot(p.x - c.x, p.z - c.z) > minDist)) {
        out.push(c);
        if (out.length >= count) break;
      }
    }
    return out;
  }

  function findBeachSpot(avoid) {
    for (let r = 96; r >= 58; r -= 1) {
      for (let a = 0; a < 360; a += 1) {
        const rad = a * Math.PI / 180;
        const x = Math.cos(rad) * r;
        const z = Math.sin(rad) * r;
        const h = N.terrainHeight(x, z);
        if (h > 0.7 && h < 1.9 && N.slope(x, z) < 0.55 &&
            avoid.every((p) => Math.hypot(p.x - x, p.z - z) > 25)) {
          return { x, z, h };
        }
      }
    }
    return null;
  }

  const spawn = findSpawn();
  const isleSpots = N.ISLES.map((isl) => {
    let best = { x: isl.x, z: isl.z, h: N.terrainHeight(isl.x, isl.z) };
    for (let dx = -isl.r * 0.5; dx <= isl.r * 0.5; dx += 2) {
      for (let dz = -isl.r * 0.5; dz <= isl.r * 0.5; dz += 2) {
        const x = isl.x + dx, z = isl.z + dz;
        const h = N.terrainHeight(x, z);
        if (h > best.h) best = { x, z, h };
      }
    }
    return best;
  });
  const summit = findPeaks(16, 1, 999, [])[0];
  const extraPeak = findPeaks(13, 1, 40, [summit, spawn, ...isleSpots]).find((p) => Math.hypot(p.x - summit.x, p.z - summit.z) > 45) || null;
  const beachSpot = findBeachSpot([spawn, summit]);
  const tutorialSpot = (() => {
    const dx = spawn.x, dz = spawn.z;
    const l = Math.hypot(dx, dz) || 1;
    const x = spawn.x - (dx / l) * 7, z = spawn.z - (dz / l) * 7;
    return { x, z, h: N.terrainHeight(x, z) };
  })();

  const crystalSpots = [tutorialSpot, summit, ...isleSpots, ...(extraPeak ? [extraPeak] : []), ...(beachSpot ? [beachSpot] : [])].slice(0, 7);
  while (crystalSpots.length < 7) crystalSpots.push({ x: spawn.x + crystalSpots.length * 9, z: spawn.z - 20, h: N.terrainHeight(spawn.x + crystalSpots.length * 9, spawn.z - 20) });

  const crystals = crystalSpots.map((s, i) => ({
    x: s.x, z: s.z, y: Math.max(s.h, 0.3) + 1.4,
    got: false, phase: i * 1.31,
  }));

  const player = {
    x: spawn.x, y: spawn.h, z: spawn.z,
    vx: 0, vy: 0, vz: 0,
    yaw: Math.atan2(-spawn.x, -spawn.z),
    grounded: true, gliding: false, swimming: false,
    walkPhase: 0, squash: 0, coyote: 0, bodyPitch: 0,
  };

  const cam = { yaw: player.yaw + Math.PI, pitch: 0.38, dist: 8.5, drag: false, dragTimer: 0 };

  const day = { t: 0.26, sunDir: [0, 1, 0], dayF: 1, duskF: 0, nightF: 0, fov: FOV };

  const state = {
    mode: 'boot', playT: 0, collected: 0, crystalSpin: 0,
    glideHintDone: false,
  };

  const sky = G.createProgram(gl, G.SKY_VS, G.SKY_FS);
  const main = G.createProgram(gl, G.MAIN_VS, G.MAIN_FS);
  const water = G.createProgram(gl, G.WATER_VS, G.WATER_FS);
  const part = G.createProgram(gl, G.PART_VS, G.PART_FS);

  const skyTri = new Float32Array([-1, -1, 3, -1, -1, 3]);
  const skyVao = gl.createVertexArray();
  gl.bindVertexArray(skyVao);
  const skyVbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyVbo);
  gl.bufferData(gl.ARRAY_BUFFER, skyTri, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
  gl.bindVertexArray(null);

  function buildTerrain() {
    const GRID = 160;
    const step = (HALF * 2) / GRID;
    const verts = new Float32Array((GRID + 1) * (GRID + 1) * 6);
    let vi = 0;
    for (let iz = 0; iz <= GRID; iz++) {
      for (let ix = 0; ix <= GRID; ix++) {
        const x = -HALF + ix * step;
        const z = -HALF + iz * step;
        const h = N.terrainHeight(x, z);
        const sl = N.slope(x, z);
        const c = terrainColor(h, sl, x, z);
        verts[vi++] = x; verts[vi++] = h; verts[vi++] = z;
        verts[vi++] = c[0]; verts[vi++] = c[1]; verts[vi++] = c[2];
      }
    }
    const idx = new Uint16Array(GRID * GRID * 6);
    let ii = 0;
    for (let iz = 0; iz < GRID; iz++) {
      for (let ix = 0; ix < GRID; ix++) {
        const a = iz * (GRID + 1) + ix;
        const b = a + 1;
        const c = a + GRID + 1;
        const d = c + 1;
        const flip = (ix + iz) % 2 === 0;
        if (flip) {
          idx[ii++] = a; idx[ii++] = c; idx[ii++] = b;
          idx[ii++] = b; idx[ii++] = c; idx[ii++] = d;
        } else {
          idx[ii++] = a; idx[ii++] = c; idx[ii++] = d;
          idx[ii++] = a; idx[ii++] = d; idx[ii++] = b;
        }
      }
    }
    return G.createMesh(gl, verts, idx);
  }

  const terrainMesh = buildTerrain();

  const waterMesh = (() => {
    const GRID = 110;
    const SIZE = 900;
    const step = SIZE / GRID;
    const verts = new Float32Array((GRID + 1) * (GRID + 1) * 6);
    let vi = 0;
    for (let iz = 0; iz <= GRID; iz++) {
      for (let ix = 0; ix <= GRID; ix++) {
        verts[vi++] = -SIZE / 2 + ix * step;
        verts[vi++] = 0;
        verts[vi++] = -SIZE / 2 + iz * step;
        verts[vi++] = 0.1; verts[vi++] = 0.3; verts[vi++] = 0.4;
      }
    }
    const idx = new Uint16Array(GRID * GRID * 6);
    let ii = 0;
    for (let iz = 0; iz < GRID; iz++) {
      for (let ix = 0; ix < GRID; ix++) {
        const a = iz * (GRID + 1) + ix;
        idx[ii++] = a; idx[ii++] = a + GRID + 1; idx[ii++] = a + 1;
        idx[ii++] = a + 1; idx[ii++] = a + GRID + 1; idx[ii++] = a + GRID + 2;
      }
    }
    return G.createMesh(gl, verts, idx);
  })();

  function scatterProps() {
    const trees = [];
    const rocks = [];
    const colliders = [];
    for (let x = -140; x <= 140; x += 2.5) {
      for (let z = -140; z <= 140; z += 2.5) {
        const h = N.terrainHeight(x, z);
        if (h < 0.9) continue;
        const sl = N.slope(x, z);
        const r = N.hash2(Math.round(x), Math.round(z), 4242);
        const cl = N.fbm(x * 0.02 + 3, z * 0.02 - 8, N.SEED + 400, 2);
        const nearCrystal = crystals.some((c) => Math.hypot(c.x - x, c.z - z) < 5) ||
          Math.hypot(spawn.x - x, spawn.z - z) < 7;
        if (h < 12 && sl < 0.5 && cl > 0.52 && r > 0.62 && !nearCrystal && trees.length < 320) {
          const s = 1.6 + r * 2.2;
          trees.push(x, h - 0.2, z, s, Math.cos(r * 40), Math.sin(r * 40), 0.8 + N.hash2(Math.round(x * 3), Math.round(z * 3), 71) * 0.4, 0);
          colliders.push({ x, z, r: 0.55 * s });
        } else if ((sl > 0.55 || h > 13) && r > 0.72 && rocks.length < 150) {
          const s = 0.6 + r * 1.9;
          rocks.push(x, h - s * 0.35, z, s, Math.cos(r * 33), Math.sin(r * 33), 0.75 + r * 0.5, 0);
          if (s > 1.1) colliders.push({ x, z, r: 0.7 * s });
        }
      }
    }
    return {
      treeMesh: G.createMesh(gl, treeData.verts, treeData.indices, { instances: new Float32Array(trees) }),
      rockMesh: G.createMesh(gl, rockData.verts, rockData.indices, { instances: new Float32Array(rocks) }),
      treeCount: trees.length / 8,
      rockCount: rocks.length / 8,
      colliders,
      treeXZ: (() => {
        const out = [];
        for (let i = 0; i < trees.length; i += 8) out.push(trees[i], trees[i + 2]);
        return out;
      })(),
    };
  }

  const treeData = (() => {
    const trunk = Gen.cylinder(0.14, 0.2, 1.3, 6, [0.36, 0.24, 0.16], [0.42, 0.29, 0.19]);
    const c1 = shiftVerts(Gen.cone(1.05, 1.7, 7, [0.13, 0.42, 0.24], [0.20, 0.55, 0.30]), 0, 1.1, 0);
    const c2 = shiftVerts(Gen.cone(0.75, 1.4, 7, [0.16, 0.48, 0.27], [0.24, 0.62, 0.34]), 0, 2.1, 0);
    const verts = new Float32Array(trunk.verts.length + c1.verts.length + c2.verts.length);
    verts.set(trunk.verts, 0);
    verts.set(c1.verts, trunk.verts.length);
    verts.set(c2.verts, trunk.verts.length + c1.verts.length);
    const idx = new Uint16Array(trunk.indices.length + c1.indices.length + c2.indices.length);
    idx.set(trunk.indices, 0);
    idx.set(c1.indices, trunk.indices.length);
    idx.set(c2.indices, trunk.indices.length + c1.indices.length);
    return { verts, indices: idx };
  })();

  const rockData = Gen.rock(1, (a, b, c) => N.hash2(Math.round(a * 37), Math.round(b * 53 + c * 91), 8123));

  const props = scatterProps();

  const cloudMesh = (() => {
    const m = Gen.rock(1, () => 0.5);
    for (let i = 0; i < m.verts.length; i += 6) m.verts[i + 1] *= 0.4;
    return G.createMesh(gl, m.verts, m.indices, { instances: new Float32Array([]) });
  })();

  const cloudState = [];
  for (let i = 0; i < 16; i++) {
    cloudState.push({
      x: -220 + N.hash2(i, 1, 55) * 440,
      y: 46 + N.hash2(i, 2, 55) * 22,
      z: -220 + N.hash2(i, 3, 55) * 440,
      s: 7 + N.hash2(i, 4, 55) * 9,
      v: 1 + N.hash2(i, 5, 55) * 1.5,
    });
  }

  const crystalGeo = Gen.octa(0.55, 1.05, 0.55, [1.0, 0.35, 0.9], [1.0, 0.72, 0.98]);
  const crystalMesh = G.createMesh(gl, crystalGeo.verts, crystalGeo.indices);
  const pillarMesh = G.createMesh(gl, Gen.quad([0, 0, 0]).verts, Gen.quad([0, 0, 0]).indices);
  const shadowMesh = G.createMesh(gl, Gen.disc(14, [0.05, 0.05, 0.08]).verts, Gen.disc(14, [0, 0, 0]).indices);

  const charParts = (() => {
    const body = G.createMesh(gl, Gen.box(0.6, 0.55, 0.38, [0.06, 0.38, 0.44], [0.10, 0.52, 0.58]).verts, Gen.box(0.6, 0.55, 0.38, [1, 1, 1], [1, 1, 1]).indices);
    const head = G.createMesh(gl, shiftVerts(Gen.box(0.46, 0.4, 0.44, [0.88, 0.9, 0.94], [0.95, 0.96, 1]), 0, 0.48, 0).verts, shiftVerts(Gen.box(0.46, 0.4, 0.44, [1, 1, 1], [1, 1, 1]), 0, 0.48, 0).indices);
    const visor = G.createMesh(gl, shiftVerts(Gen.box(0.34, 0.13, 0.06, [0, 0, 0]), 0, 0.52, -0.235).verts, shiftVerts(Gen.box(0.34, 0.13, 0.06, [1, 1, 1]), 0, 0.52, -0.235).indices);
    const antenna = G.createMesh(gl, shiftVerts(Gen.box(0.07, 0.26, 0.07, [0.15, 0.75, 0.85]), 0, 0.78, 0.05).verts, shiftVerts(Gen.box(0.07, 0.26, 0.07, [1, 1, 1]), 0, 0.78, 0.05).indices);
    const scarf = G.createMesh(gl, shiftVerts(Gen.box(0.52, 0.1, 0.4, [0.95, 0.3, 0.8]), 0, 0.2, 0.05).verts, shiftVerts(Gen.box(0.52, 0.1, 0.4, [1, 1, 1]), 0, 0.2, 0.05).indices);
    const legL = G.createMesh(gl, shiftVerts(Gen.box(0.18, 0.5, 0.18, [0.10, 0.13, 0.20]), 0, -0.5, 0).verts, shiftVerts(Gen.box(0.18, 0.5, 0.18, [1, 1, 1]), 0, -0.5, 0).indices);
    const legR = G.createMesh(gl, shiftVerts(Gen.box(0.18, 0.5, 0.18, [0.10, 0.13, 0.20]), 0, -0.5, 0).verts, shiftVerts(Gen.box(0.18, 0.5, 0.18, [1, 1, 1]), 0, -0.5, 0).indices);
    const armL = G.createMesh(gl, shiftVerts(Gen.box(0.14, 0.46, 0.14, [0.08, 0.30, 0.36]), 0, -0.46, 0).verts, shiftVerts(Gen.box(0.14, 0.46, 0.14, [1, 1, 1]), 0, -0.46, 0).indices);
    const armR = G.createMesh(gl, shiftVerts(Gen.box(0.14, 0.46, 0.14, [0.08, 0.30, 0.36]), 0, -0.46, 0).verts, shiftVerts(Gen.box(0.14, 0.46, 0.14, [1, 1, 1]), 0, -0.46, 0).indices);
    return { body, head, visor, antenna, scarf, legL, legR, armL, armR };
  })();

  const MAX_PARTS = 700;
  const partVerts = new Float32Array(MAX_PARTS * 7);
  const partMesh = (() => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, partVerts.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    gl.bindVertexArray(null);
    return { vao, vbo, count: 0 };
  })();

  const particles = [];
  function spawnParticle(x, y, z, vx, vy, vz, r, g, b, size, life, grav) {
    if (particles.length >= MAX_PARTS) particles.shift();
    particles.push({ x, y, z, vx, vy, vz, r, g, b, size, life, maxLife: life, grav });
  }

  function burst(x, y, z, n, hue) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const b = Math.random() * Math.PI - Math.PI / 2;
      const sp = 3 + Math.random() * 7;
      const mag = Math.random() < 0.6;
      spawnParticle(x, y, z,
        Math.cos(a) * Math.cos(b) * sp, Math.sin(b) * sp + 2, Math.sin(a) * Math.cos(b) * sp,
        mag ? 1 : 0.3, mag ? 0.4 : 0.85, mag ? 0.95 : 1,
        0.28 + Math.random() * 0.3, 0.7 + Math.random() * 0.5, -9);
    }
  }

  function splash(x, z) {
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1.5 + Math.random() * 3.5;
      spawnParticle(x, 0.2, z, Math.cos(a) * sp, 3 + Math.random() * 4, Math.sin(a) * sp,
        0.65, 0.85, 0.95, 0.22 + Math.random() * 0.2, 0.5 + Math.random() * 0.4, -14);
    }
  }

  const fireflies = [];
  for (let i = 0; i < 60; i++) {
    const t = props.treeXZ.length > 1 ? props.treeXZ[(i * 2) % (props.treeXZ.length - 1)] : spawn.x;
    const t2 = props.treeXZ.length > 1 ? props.treeXZ[(i * 2 + 1) % (props.treeXZ.length - 1)] : spawn.z;
    fireflies.push({
      cx: t, cz: t2,
      x: t, y: 1.5, z: t2,
      p1: Math.random() * 10, p2: Math.random() * 10,
    });
  }

  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerp3(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function mixCol(a, b, t) { return lerp3(a, b, t); }

  function dayColors() {
    const th = day.t * Math.PI * 2;
    const elev = Math.sin(th);
    day.sunDir = [Math.cos(th) * 0.55, elev, 0.42];
    const l = Math.hypot(...day.sunDir);
    day.sunDir = day.sunDir.map((v) => v / l);
    day.dayF = N.smoothstep(-0.1, 0.14, elev);
    day.duskF = Math.exp(-Math.pow(elev * 3.6, 2)) * N.smoothstep(-0.25, -0.05, elev);
    day.nightF = 1 - N.smoothstep(-0.14, 0.05, elev);

    const zenNight = [0.035, 0.05, 0.14], zenDay = [0.20, 0.46, 0.86];
    const horNight = [0.07, 0.09, 0.19], horDay = [0.66, 0.82, 0.95];
    const dusk = [0.98, 0.52, 0.30];
    let zen = mixCol(zenNight, zenDay, day.dayF);
    let hor = mixCol(horNight, horDay, day.dayF);
    hor = mixCol(hor, dusk, day.duskF * 0.75);
    zen = mixCol(zen, [0.42, 0.28, 0.46], day.duskF * 0.4);
    day.zenith = zen;
    day.horizon = hor;
    day.fog = hor;
    const sunI = 0.12 + 0.88 * day.dayF;
    day.sunColor = [1.05 * sunI * (1 - day.duskF * 0.25) + day.duskF * 0.25, 0.92 * sunI * (1 - day.duskF * 0.45) + day.duskF * 0.12, 0.78 * sunI * (1 - day.duskF * 0.6)];
    day.ambient = mixCol([0.10, 0.12, 0.22], [0.42, 0.47, 0.55], day.dayF);
    day.sunTint = mixCol([1, 0.85, 0.6], [1, 0.97, 0.9], day.dayF);
    day.cloudCol = mixCol(mixCol([0.10, 0.12, 0.20], [1, 1, 1], day.dayF), [1.0, 0.62, 0.45], day.duskF * 0.7);
    day.moonI = day.nightF;
  }

  function updateDay(dt) {
    day.t = (day.t + dt / DAY_LEN) % 1;
    dayColors();
  }

  function updatePlayer(dt) {
    const p = player;
    const fwd = [Math.sin(cam.yaw), 0, Math.cos(cam.yaw)];
    const right = [-Math.cos(cam.yaw), 0, Math.sin(cam.yaw)];
    let ix = 0, iz = 0;
    if (I.isDown('up')) iz += 1;
    if (I.isDown('down')) iz -= 1;
    if (I.isDown('left')) ix -= 1;
    if (I.isDown('right')) ix += 1;
    const sprint = shiftDown ? SPRINT : WALK;
    let mx = fwd[0] * iz + right[0] * ix;
    let mz = fwd[2] * iz + right[2] * ix;
    const ml = Math.hypot(mx, mz);
    const moving = ml > 0.01;
    if (moving) { mx /= ml; mz /= ml; }

    const groundH = N.terrainHeight(p.x, p.z);
    p.swimming = groundH < -0.5 && p.y < 0.45;

    const speedCap = p.swimming ? SWIM : (p.gliding ? GLIDE_SPEED : sprint);
    const rate = p.grounded || p.swimming ? 11 : 3.6;
    const tx = moving ? mx * speedCap : 0;
    const tz = moving ? mz * speedCap : 0;
    const k = 1 - Math.exp(-rate * dt);
    p.vx += (tx - p.vx) * k;
    p.vz += (tz - p.vz) * k;

    if (p.swimming) {
      p.y = lerp(p.y, 0.12 + Math.sin(state.playT * 2.5) * 0.06, 1 - Math.exp(-8 * dt));
      p.vy = 0;
      p.grounded = false;
      p.gliding = false;
      if (I.justPressed('a')) { p.vy = 6; p.y = 0.3; A.sfx('bounce'); }
    } else {
      if (p.grounded && p.vy <= 0 && p.y - groundH < 0.6) {
        p.y = groundH;
      }
      if (p.grounded) p.coyote = 0.12;
      else p.coyote = Math.max(0, p.coyote - dt);
      if (I.justPressed('a') && (p.grounded || p.coyote > 0)) {
        p.vy = JUMP_V;
        p.grounded = false;
        p.coyote = 0;
        p.squash = -0.25;
        A.sfx('launch');
      }
      p.gliding = !p.grounded && I.isDown('a') && p.vy < 0;
      p.vy += GRAVITY * dt * (p.gliding ? 0.45 : 1);
      if (p.gliding) p.vy = Math.max(p.vy, GLIDE_SINK);
      p.y += p.vy * dt;
      if (p.y <= groundH) {
        if (!p.grounded) {
          p.squash = Math.min(0.35, -p.vy * 0.035);
          if (p.vy < -14) A.sfx('drop');
          else if (p.vy < -3) A.sfx('bounce');
          if (groundH < -0.5 && p.vy < -4) splash(p.x, p.z);
        }
        p.y = groundH;
        p.vy = 0;
        p.grounded = true;
      } else {
        p.grounded = false;
      }
    }

    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.x = Math.max(-HALF + 4, Math.min(HALF - 4, p.x));
    p.z = Math.max(-HALF + 4, Math.min(HALF - 4, p.z));

    for (const c of props.colliders) {
      const dx = p.x - c.x, dz = p.z - c.z;
      const d = Math.hypot(dx, dz);
      const min = c.r + 0.42;
      if (d < min && d > 0.001) {
        const push = (min - d) / d;
        p.x += dx * push;
        p.z += dz * push;
      }
    }

    if (moving) {
      const targetYaw = Math.atan2(mx, mz);
      let d = targetYaw - p.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      p.yaw += d * (1 - Math.exp(-12 * dt));
      p.walkPhase += Math.hypot(p.vx, p.vz) * dt * 1.6;
    }

    p.squash = lerp(p.squash, 0, 1 - Math.exp(-9 * dt));
    const targetPitch = p.gliding ? 0.4 : (p.grounded ? 0 : 0.15);
    p.bodyPitch = lerp(p.bodyPitch, targetPitch, 1 - Math.exp(-8 * dt));

    if (p.gliding && !state.glideHintDone) {
      state.glideHintDone = true;
      showToast('GLEITEN — LOSLASSEN ZUM LANDEN');
    }
    if (p.gliding && Math.random() < dt * 40) {
      spawnParticle(p.x - Math.sin(p.yaw) * 0.5, p.y + 0.6, p.z - Math.cos(p.yaw) * 0.5,
        -p.vx * 0.25, -p.vy * 0.2, -p.vz * 0.25, 0.45, 0.8, 1, 0.14 + Math.random() * 0.12, 0.4, 0);
    }
  }

  function updateCamera(dt, instant) {
    const moving = I.isDown('up') || I.isDown('down') || I.isDown('left') || I.isDown('right');
    if (!cam.drag && moving && cam.dragTimer <= 0) {
      let d = player.yaw - cam.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      cam.yaw += d * (1 - Math.exp(-1.6 * dt));
    }
    if (keyTurn.left) cam.yaw += 2.4 * dt;
    if (keyTurn.right) cam.yaw -= 2.4 * dt;
    if (navigator.getGamepads) {
      const pad = navigator.getGamepads()[0];
      if (pad) {
        const ax = pad.axes[2] || 0;
        const ay = pad.axes[3] || 0;
        if (Math.abs(ax) > 0.18) cam.yaw -= ax * 3.2 * dt;
        if (Math.abs(ay) > 0.18) cam.pitch += ay * 2.2 * dt;
      }
    }
    cam.dragTimer = Math.max(0, cam.dragTimer - dt);
    cam.pitch = Math.max(-0.12, Math.min(1.15, cam.pitch));
    cam.dist = lerp(cam.dist, cam.targetDist || 8.5, 1 - Math.exp(-8 * dt));
  }

  function collectCheck() {
    for (const c of crystals) {
      if (c.got) continue;
      const d = Math.hypot(c.x - player.x, c.z - player.z);
      const dy = Math.abs(c.y - player.y - 1);
      if (d < 1.9 && dy < 2.4) {
        c.got = true;
        state.collected++;
        burst(c.x, c.y, c.z, 30);
        A.sfx('coin');
        showToast(`KRISTALL ${state.collected}/7 GEFUNDEN`);
        els.count.textContent = `◆ ${state.collected}/7`;
        if (state.collected >= 7) win();
      }
    }
  }

  function fmtTime(t) {
    const m = (t / 60) | 0;
    const s = t % 60 | 0;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function win() {
    state.mode = 'win';
    A.sfx('levelup');
    els.winTime.textContent = `ZEIT ${fmtTime(state.playT)}`;
    let best = null;
    try {
      best = parseFloat(localStorage.getItem('skyward_best'));
      if (!best || state.playT < best) {
        localStorage.setItem('skyward_best', String(state.playT));
        best = state.playT;
      }
    } catch (e) { best = state.playT; }
    els.winBest.textContent = `BESTZEIT ${fmtTime(best)}`;
    els.win.classList.remove('hidden');
  }

  function resetGame() {
    state.playT = 0;
    state.collected = 0;
    for (const c of crystals) c.got = false;
    player.x = spawn.x; player.y = spawn.h; player.z = spawn.z;
    player.vx = player.vy = player.vz = 0;
    player.yaw = Math.atan2(-spawn.x, -spawn.z);
    cam.yaw = player.yaw + Math.PI;
    els.count.textContent = '◆ 0/7';
    state.mode = 'play';
    els.win.classList.add('hidden');
    showToast('FOLGE DEN LICHTSÄULEN');
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove('show');
    void els.toast.offsetWidth;
    els.toast.classList.add('show');
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
    if (day.nightF > 0.25) {
      for (const f of fireflies) {
        f.p1 += dt * 0.7;
        f.p2 += dt * 0.53;
        f.x = f.cx + Math.sin(f.p1) * 3.2;
        f.z = f.cz + Math.cos(f.p2) * 3.2;
        f.y = N.terrainHeight(f.x, f.z) + 1.1 + Math.sin(f.p1 * 1.7) * 0.8;
        if (Math.random() < dt * 2.2) {
          spawnParticle(f.x, f.y, f.z, 0, 0.15, 0, 0.95, 1, 0.55, 0.16, 0.9, 0);
        }
      }
    }
  }

  function drawParticles(viewProj, camPos) {
    let n = 0;
    for (const p of particles) {
      if (n >= MAX_PARTS) break;
      const o = n * 7;
      partVerts[o] = p.x;
      partVerts[o + 1] = p.y;
      partVerts[o + 2] = p.z;
      const f = p.life / p.maxLife;
      partVerts[o + 3] = p.r * f;
      partVerts[o + 4] = p.g * f;
      partVerts[o + 5] = p.b * f;
      partVerts[o + 6] = p.size * (0.5 + f * 0.5);
      n++;
    }
    if (!n) return;
    gl.useProgram(part.prog);
    gl.uniformMatrix4fv(part.uni.u_viewProj, false, viewProj);
    gl.uniform1f(part.uni.u_pointScale, canvas.height * 0.5 / Math.tan(day.fov / 2));
    gl.bindVertexArray(partMesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, partMesh.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, partVerts, 0, n * 7);
    gl.drawArrays(gl.POINTS, 0, n);
    gl.bindVertexArray(null);
  }

  function setLightUniforms(pr) {
    gl.uniform3fv(pr.uni.u_sunDir, day.sunDir);
    gl.uniform3fv(pr.uni.u_sunColor, day.sunColor);
    gl.uniform3fv(pr.uni.u_ambient, day.ambient);
    gl.uniform3fv(pr.uni.u_fogColor, day.fog);
    gl.uniform1f(pr.uni.u_fogDensity, FOG_DENSITY);
  }

  function drawMeshStd(mesh, model, opts = {}) {
    gl.uniformMatrix4fv(main.uni.u_model, false, model);
    gl.uniform1f(main.uni.u_alpha, opts.alpha ?? 1);
    gl.uniform1f(main.uni.u_emissive, opts.emissive ?? 0);
    if (opts.emissColor) gl.uniform3fv(main.uni.u_emissColor, opts.emissColor);
    if (mesh.instVbo) {
      gl.bindVertexArray(mesh.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0, mesh.instCount);
    } else {
      gl.bindVertexArray(mesh.vao);
      gl.vertexAttrib4f(2, 0, 0, 0, 1);
      gl.vertexAttrib4f(3, 1, 0, 1, 1);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
  }

  const viewProj = M4.create();
  const view = M4.create();
  const proj = M4.create();
  const camPos = [0, 0, 0];
  const camFwd = [0, 0, 1];
  const camRight = [1, 0, 0];
  const camUp = [0, 1, 0];
  let identity;

  function render() {
    const target = [player.x, player.y + 1.7, player.z];
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    camPos[0] = target[0] - Math.sin(cam.yaw) * cp * cam.dist;
    camPos[1] = target[1] + sp * cam.dist;
    camPos[2] = target[2] - Math.cos(cam.yaw) * cp * cam.dist;
    const minCamY = N.terrainHeight(camPos[0], camPos[2]) + 0.5;
    if (camPos[1] < minCamY) camPos[1] = minCamY;

    camFwd[0] = target[0] - camPos[0];
    camFwd[1] = target[1] - camPos[1];
    camFwd[2] = target[2] - camPos[2];
    const fl = Math.hypot(...camFwd) || 1;
    camFwd[0] /= fl; camFwd[1] /= fl; camFwd[2] /= fl;
    camRight[0] = -camFwd[2];
    camRight[1] = 0;
    camRight[2] = camFwd[0];
    const rl = Math.hypot(camRight[0], camRight[1], camRight[2]) || 1;
    camRight[0] /= rl; camRight[1] /= rl; camRight[2] /= rl;
    camUp[0] = camRight[1] * camFwd[2] - camRight[2] * camFwd[1];
    camUp[1] = camRight[2] * camFwd[0] - camRight[0] * camFwd[2];
    camUp[2] = camRight[0] * camFwd[1] - camRight[1] * camFwd[0];

    const aspect = canvas.width / canvas.height;
    M4.perspective(proj, day.fov, aspect, NEAR, FAR);
    M4.lookAt(view, camPos, target, [0, 1, 0]);
    M4.multiply(viewProj, proj, view);
    if (!identity) identity = M4.create();

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(day.fog[0], day.fog[1], day.fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    gl.disable(gl.BLEND);
    gl.depthMask(false);
    gl.useProgram(sky.prog);
    gl.bindVertexArray(skyVao);
    gl.uniform3fv(sky.uni.u_fwd, camFwd);
    gl.uniform3fv(sky.uni.u_right, camRight);
    gl.uniform3fv(sky.uni.u_up, camUp);
    gl.uniform2f(sky.uni.u_tan, Math.tan(day.fov / 2) * aspect, Math.tan(day.fov / 2));
    gl.uniform3fv(sky.uni.u_sunDir, day.sunDir);
    gl.uniform3fv(sky.uni.u_zenith, day.zenith);
    gl.uniform3fv(sky.uni.u_horizon, day.horizon);
    gl.uniform3fv(sky.uni.u_sunTint, day.sunTint);
    gl.uniform3fv(sky.uni.u_cloudCol, day.cloudCol);
    gl.uniform1f(sky.uni.u_night, day.nightF);
    gl.uniform1f(sky.uni.u_time, state.playT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.depthMask(true);

    gl.useProgram(main.prog);
    gl.uniformMatrix4fv(main.uni.u_viewProj, false, viewProj);
    gl.uniform3fv(main.uni.u_camPos, camPos);
    gl.uniform3f(main.uni.u_emissColor, 1, 1, 1);
    setLightUniforms(main);

    drawMeshStd(terrainMesh, identity);
    drawMeshStd(props.treeMesh, identity);
    drawMeshStd(props.rockMesh, identity);
    drawMeshStd(cloudMesh, identity);

    state.crystalSpin += 0.016;
    for (const c of crystals) {
      if (c.got) continue;
      const bob = Math.sin(state.crystalSpin * 1.4 + c.phase) * 0.25;
      const pulse = 0.5 + 0.3 * Math.sin(state.crystalSpin * 2.2 + c.phase);
      const m = M4.compose(M4.create(), c.x, c.y + bob, c.z, state.crystalSpin + c.phase, 0, 0, 1, 1, 1);
      drawMeshStd(crystalMesh, m, { emissive: pulse + day.nightF * 0.35, emissColor: [1, 0.42, 0.92] });
      const pm = M4.compose(M4.create(), c.x, Math.max(c.y - 1.4, 0), c.z, cam.yaw, 0, 0, 1.3, 70, 1);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      drawMeshStd(pillarMesh, pm, {
        alpha: 0.10 + day.nightF * 0.16 + Math.sin(state.crystalSpin * 3 + c.phase) * 0.03,
        emissive: 1, emissColor: [1, 0.35, 0.9],
      });
      gl.disable(gl.BLEND);
      gl.depthMask(true);
    }

    const bodyM = M4.compose(M4.create(), player.x, player.y, player.z, player.yaw, player.bodyPitch, 0,
      1 + player.squash * 0.5, 1 - player.squash, 1 + player.squash * 0.5);
    const swing = Math.sin(player.walkPhase) * (player.grounded ? 0.85 : 0.3);
    const legSwing = player.gliding ? 0.9 : swing;
    const armSwing = player.gliding ? -2.4 : -swing * 0.8;
    const off = (x, y, z) => M4.compose(M4.create(), x, y, z, 0, 0, 0, 1, 1, 1);
    const swingM = (a) => M4.compose(M4.create(), 0, 0, 0, 0, a, 0, 1, 1, 1);
    drawMeshStd(charParts.body, mulChain(bodyM, off(0, 0.82, 0)));
    drawMeshStd(charParts.head, mulChain(bodyM, off(0, 0.82, 0)));
    drawMeshStd(charParts.visor, mulChain(bodyM, off(0, 0.82, 0)), { emissive: 0.9, emissColor: [1, 0.35, 0.9] });
    drawMeshStd(charParts.antenna, mulChain(bodyM, off(0, 0.82, 0)), { emissive: 0.7, emissColor: [0.3, 0.9, 1] });
    drawMeshStd(charParts.scarf, mulChain(bodyM, off(0, 0.82, 0)));
    drawMeshStd(charParts.legL, mulChain(bodyM, off(0.16, 0.56, 0), swingM(legSwing)));
    drawMeshStd(charParts.legR, mulChain(bodyM, off(-0.16, 0.56, 0), swingM(-legSwing)));
    drawMeshStd(charParts.armL, mulChain(bodyM, off(0.38, 1.06, 0), swingM(armSwing)));
    drawMeshStd(charParts.armR, mulChain(bodyM, off(-0.38, 1.06, 0), swingM(-armSwing)));

    const groundH = N.terrainHeight(player.x, player.z);
    const shadowScale = Math.max(0.4, 1 - (player.y - groundH) * 0.08);
    if (groundH > -0.3 && !player.swimming) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      const sm = M4.compose(M4.create(), player.x, groundH + 0.07, player.z, cam.yaw, 0, 0, shadowScale * 1.15, 1, shadowScale * 1.15);
      drawMeshStd(shadowMesh, sm, { alpha: 0.34 * shadowScale });
      gl.disable(gl.BLEND);
      gl.depthMask(true);
    }

    gl.useProgram(water.prog);
    gl.uniformMatrix4fv(water.uni.u_viewProj, false, viewProj);
    gl.uniform1f(water.uni.u_time, state.playT);
    gl.uniform3fv(water.uni.u_camPos, camPos);
    setLightUniforms(water);
    const wAmb = [day.ambient[0] * 0.9, day.ambient[1] * 0.9, day.ambient[2] * 1.05];
    gl.uniform3fv(water.uni.u_ambient, wAmb);
    const wf = 0.25 + 0.75 * day.dayF;
    gl.uniform3f(water.uni.u_deep, WATER_DEEP[0] * wf, WATER_DEEP[1] * wf, WATER_DEEP[2] * (0.5 + wf * 0.5));
    gl.uniform3f(water.uni.u_shallow, WATER_SHALLOW[0] * wf, WATER_SHALLOW[1] * wf, WATER_SHALLOW[2] * (0.5 + wf * 0.5));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindVertexArray(waterMesh.vao);
    gl.drawElements(gl.TRIANGLES, waterMesh.count, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
    gl.depthMask(true);

    gl.blendFunc(gl.ONE, gl.ONE);
    drawParticles(viewProj, camPos);
    gl.disable(gl.BLEND);
  }

  function updateClouds(dt) {
    const data = new Float32Array(cloudState.length * 8);
    cloudState.forEach((c, i) => {
      c.x += c.v * dt;
      if (c.x > 240) c.x = -240;
      const o = i * 8;
      data[o] = c.x; data[o + 1] = c.y; data[o + 2] = c.z; data[o + 3] = c.s;
      data[o + 4] = 1; data[o + 5] = 0;
      data[o + 6] = 0.88 + (i % 5) * 0.03; data[o + 7] = 0;
    });
    G.updateInstances(gl, cloudMesh, data);
  }

  const mapCtx = els.minimap.getContext('2d');
  const mapBase = document.createElement('canvas');
  mapBase.width = 150;
  mapBase.height = 150;
  (() => {
    const ctx = mapBase.getContext('2d');
    const img = ctx.createImageData(150, 150);
    for (let py = 0; py < 150; py++) {
      for (let px = 0; px < 150; px++) {
        const x = (px / 149) * 300 - 150;
        const z = (py / 149) * 300 - 150;
        const h = N.terrainHeight(x, z);
        const sl = h > 0.2 ? N.slope(x, z) : 0;
        let c;
        if (h < 0.1) {
          const d = Math.min(1, -h / 5);
          c = [20 - d * 10, 60 - d * 30, 110 - d * 40];
        } else {
          const t = terrainColor(h, sl, x, z);
          c = [t[0] * 255, t[1] * 255, t[2] * 255];
        }
        const o = (py * 150 + px) * 4;
        img.data[o] = c[0];
        img.data[o + 1] = c[1];
        img.data[o + 2] = c[2];
        img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  })();

  function drawMinimap() {
    const s = 148 / 300;
    mapCtx.imageSmoothingEnabled = true;
    mapCtx.clearRect(0, 0, 148, 148);
    mapCtx.drawImage(mapBase, 0, 0, 148, 148);
    const w2m = (x, z) => [(x + 150) * s, (z + 150) * s];
    for (const c of crystals) {
      const [mx, my] = w2m(c.x, c.z);
      mapCtx.fillStyle = c.got ? 'rgba(120,120,140,0.5)' : '#ff5ae0';
      if (!c.got) {
        mapCtx.shadowColor = '#ff5ae0';
        mapCtx.shadowBlur = 4 + Math.sin(state.crystalSpin * 3) * 2;
      }
      mapCtx.beginPath();
      mapCtx.arc(mx, my, 2.2, 0, 7);
      mapCtx.fill();
      mapCtx.shadowBlur = 0;
    }
    const [px, py] = w2m(player.x, player.z);
    mapCtx.save();
    mapCtx.translate(px, py);
    mapCtx.rotate(Math.PI - cam.yaw);
    mapCtx.fillStyle = '#fff';
    mapCtx.beginPath();
    mapCtx.moveTo(0, -4.5);
    mapCtx.lineTo(3.2, 3.5);
    mapCtx.lineTo(0, 1.8);
    mapCtx.lineTo(-3.2, 3.5);
    mapCtx.closePath();
    mapCtx.fill();
    mapCtx.restore();
  }

  function updateHud(dt) {
    els.timer.textContent = fmtTime(state.playT);
    let best = null;
    let bd = Infinity;
    for (const c of crystals) {
      if (c.got) continue;
      const d = Math.hypot(c.x - player.x, c.z - player.z);
      if (d < bd) { bd = d; best = c; }
    }
    if (best) {
      const ang = -(Math.atan2(best.x - player.x, best.z - player.z) - cam.yaw);
      els.compass.style.transform = `rotate(${ang}rad)`;
      els.dist.textContent = `${Math.round(bd)}m`;
    } else {
      els.dist.textContent = '';
    }
    drawMinimap();
  }

  let shiftDown = false;
  const keyTurn = { left: false, right: false };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') shiftDown = true;
    if (e.code === 'KeyQ') keyTurn.left = true;
    if (e.code === 'KeyE') keyTurn.right = true;
    if (e.code === 'KeyM') {
      A.setMuted(!A.muted);
      showToast(A.muted ? 'TON AUS' : 'TON AN');
    }
    if (e.code === 'KeyC') {
      document.body.classList.toggle('no-crt');
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') shiftDown = false;
    if (e.code === 'KeyQ') keyTurn.left = false;
    if (e.code === 'KeyE') keyTurn.right = false;
  });

  let dragPrev = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (state.mode === 'boot') { startGame(); return; }
    if (state.mode !== 'play') return;
    cam.drag = true;
    dragPrev = [e.clientX, e.clientY];
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!cam.drag || !dragPrev) return;
    cam.yaw -= (e.clientX - dragPrev[0]) * 0.0045;
    cam.pitch += (e.clientY - dragPrev[1]) * 0.0045;
    dragPrev = [e.clientX, e.clientY];
    cam.dragTimer = 1.5;
  });
  const endDrag = () => { cam.drag = false; dragPrev = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    cam.targetDist = Math.max(3.5, Math.min(16, (cam.targetDist || 8.5) + e.deltaY * 0.01));
  }, { passive: false });

  function startGame() {
    A.resume();
    A.playSong('menu');
    state.mode = 'play';
    els.boot.classList.add('hidden');
    showToast('FOLGE DEN LICHTSÄULEN');
  }

  function togglePause() {
    if (state.mode === 'play') {
      state.mode = 'pause';
      els.pause.classList.remove('hidden');
      A.sfx('pause');
    } else if (state.mode === 'pause') {
      state.mode = 'play';
      els.pause.classList.add('hidden');
      A.sfx('pause');
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) A.suspend();
    else A.resume();
  });

  window.Retro.onGesture = () => A.resume();

  els.boot.addEventListener('pointerdown', () => { if (state.mode === 'boot') startGame(); });
  els.pause.addEventListener('pointerdown', () => { if (state.mode === 'pause') togglePause(); });
  els.win.addEventListener('pointerdown', () => { if (state.mode === 'win') resetGame(); });

  for (const btn of document.querySelectorAll('.tb')) {
    const action = btn.dataset.action;
    btn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      if (state.mode === 'boot') { startGame(); return; }
      I.touchDown(action);
    });
    btn.addEventListener('pointerup', () => I.touchUp(action));
    btn.addEventListener('pointercancel', () => I.touchUp(action));
    btn.addEventListener('pointerleave', () => I.touchUp(action));
    btn.addEventListener('contextmenu', (ev) => ev.preventDefault());
  }

  const STEP = 1 / 60;
  let acc = 0;
  let lastT = 0;

  function stepGame(dt) {
    if (state.mode === 'boot') {
      updateDay(dt);
      if (I.justPressed('start')) startGame();
      return;
    }
    if (state.mode === 'pause') {
      if (I.justPressed('start')) togglePause();
      return;
    }
    if (I.justPressed('start')) {
      if (state.mode === 'win') resetGame();
      else togglePause();
      return;
    }
    if (state.mode === 'play') {
      state.playT += dt;
      updateDay(dt);
      updatePlayer(dt);
      updateCamera(dt);
      collectCheck();
    }
    updateParticles(dt);
    updateClouds(dt);
    updateHud(dt);
    els.glide.classList.toggle('show', state.mode === 'play' && player.gliding);
  }

  function frame(t) {
    const dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : STEP;
    lastT = t;
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 4) {
      stepGame(STEP);
      acc -= STEP;
      steps++;
    }
    render();
    I.endFrame();
    requestAnimationFrame(frame);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }
  window.addEventListener('resize', resize);
  resize();

  els.count.textContent = '◆ 0/7';
  dayColors();
  updateClouds(0);
  requestAnimationFrame(frame);
})();
