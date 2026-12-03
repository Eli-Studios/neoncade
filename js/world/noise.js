(() => {
  'use strict';

  const SEED = 1337;
  const HALF = 150;

  function hash2(ix, iz, seed) {
    let h = (Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function smooth(t) {
    return t * t * (3 - 2 * t);
  }

  function smoothstep(a, b, x) {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function vnoise(x, z, seed) {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = smooth(x - ix), fz = smooth(z - iz);
    const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
    const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  }

  function fbm(x, z, seed, oct) {
    let v = 0, amp = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) {
      v += vnoise(x * f, z * f, seed + i * 101) * amp;
      norm += amp;
      amp *= 0.5;
      f *= 2;
    }
    return v / norm;
  }

  function ridge(x, z, seed, oct) {
    let v = 0, amp = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) {
      v += (1 - Math.abs(2 * vnoise(x * f, z * f, seed + i * 131) - 1)) * amp;
      norm += amp;
      amp *= 0.5;
      f *= 2;
    }
    return v / norm;
  }

  const ISLES = [
    { x: 12, z: -104, r: 30, h: 14 },
    { x: -104, z: 52, r: 26, h: 12 },
    { x: 100, z: 68, r: 24, h: 13 },
  ];

  function mainMask(x, z) {
    const d = Math.hypot(x, z);
    const wa = Math.atan2(z, x);
    const wobble = fbm(Math.cos(wa) * 2.2 + 31, Math.sin(wa) * 2.2 - 17, SEED + 77, 3);
    const r = 92 + (wobble - 0.5) * 50;
    const t = Math.min(1, Math.max(0, 1 - d / r));
    return smooth(Math.min(1, t * 1.7)) * Math.min(1, t * 3.2);
  }

  const HERO = { x: -36, z: -28, r: 38, h: 24 };

  function terrainHeight(x, z) {
    const m = mainMask(x, z);
    const hills = fbm(x * 0.014 + 5, z * 0.014 + 9, SEED, 5);
    const range = smoothstep(0.58, 0.95, ridge(x * 0.008 + 51, z * 0.008 - 23, SEED + 303, 4));
    let land = Math.pow(hills, 1.25) * 17 + range * 15;
    const hd = Math.hypot(x - HERO.x, z - HERO.z);
    land += smoothstep(1, 0.05, hd / HERO.r) * (HERO.h + (hills - 0.5) * 8);
    let h = land * m - 6 * (1 - m);
    for (const isl of ISLES) {
      const dd = Math.hypot(x - isl.x, z - isl.z);
      if (dd < isl.r * 1.6) {
        const k = smoothstep(1, 0.2, dd / isl.r);
        const ih = (isl.h + (fbm(x * 0.05 + 7, z * 0.05 + 3, SEED + 555, 3) - 0.5) * 5) * k;
        if (ih > h) h = ih;
      }
    }
    return h;
  }

  function slope(x, z) {
    const e = 1.2;
    const hx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
    const hz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
    return Math.hypot(hx, hz) / (2 * e);
  }

  window.Retro = window.Retro || {};
  window.Retro.WorldNoise = { SEED, HALF, hash2, fbm, terrainHeight, slope, smoothstep, ISLES, HERO };
})();
