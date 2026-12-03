(() => {
  'use strict';

  const Util = {
    clamp: (v, min, max) => (v < min ? min : v > max ? max : v),
    rand: (min, max) => min + Math.random() * (max - min),
    randInt: (min, max) => (min + Math.random() * (max - min + 1)) | 0,
    choice: (arr) => arr[(Math.random() * arr.length) | 0],
    lerp: (a, b, t) => a + (b - a) * t,
    pad: (n, w = 6) => String(Math.max(0, n | 0)).padStart(w, '0'),

    text(c, str, x, y, o = {}) {
      c.font = `${o.size || 8}px "Press Start 2P","Courier New",monospace`;
      c.fillStyle = o.color || '#fff';
      c.textAlign = o.align || 'left';
      c.textBaseline = 'top';
      if (o.glow) {
        c.shadowColor = o.glow;
        c.shadowBlur = o.blur || 8;
      }
      c.fillText(str, x, y);
      c.shadowBlur = 0;
    },

    hsl(h, s = 100, l = 60) {
      return `hsl(${h} ${s}% ${l}%)`;
    },
  };

  window.Retro = window.Retro || {};
  window.Retro.Util = Util;
})();
