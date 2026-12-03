(() => {
  'use strict';

  const KEYS = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'a', KeyX: 'a',
    KeyZ: 'b', KeyC: 'b',
    Enter: 'start', Escape: 'start', KeyP: 'start',
  };

  const PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

  const PAD_MAP = [[12, 'up'], [13, 'down'], [14, 'left'], [15, 'right'], [0, 'a'], [1, 'b'], [9, 'start']];

  const Input = {
    down: new Set(),
    pressed: new Set(),
    padDown: new Set(),
    touch: new Set(),
    hasPad: false,

    init() {
      window.addEventListener('keydown', (e) => {
        if (Retro.onGesture) Retro.onGesture();
        const a = KEYS[e.code];
        if (!a) return;
        if (PREVENT.has(e.code)) e.preventDefault();
        if (!e.repeat && !this.down.has(a)) this.pressed.add(a);
        this.down.add(a);
      });
      window.addEventListener('keyup', (e) => {
        const a = KEYS[e.code];
        if (a) this.down.delete(a);
      });
      window.addEventListener('blur', () => this.down.clear());
      window.addEventListener('gamepadconnected', () => { this.hasPad = true; });
      window.addEventListener('gamepaddisconnected', () => { this.hasPad = false; });
    },

    pollPads() {
      if (!navigator.getGamepads) return;
      const now = new Set();
      for (const p of navigator.getGamepads()) {
        if (!p) continue;
        for (const [i, a] of PAD_MAP) {
          if (p.buttons[i] && p.buttons[i].pressed) now.add(a);
        }
        const ax = p.axes[0] || 0;
        const ay = p.axes[1] || 0;
        if (ax < -0.5) now.add('left');
        if (ax > 0.5) now.add('right');
        if (ay < -0.5) now.add('up');
        if (ay > 0.5) now.add('down');
      }
      for (const a of now) {
        if (!this.padDown.has(a)) this.pressed.add(a);
      }
      this.padDown = now;
    },

    isDown(a) {
      return this.down.has(a) || this.padDown.has(a) || this.touch.has(a);
    },

    justPressed(a) {
      return this.pressed.has(a);
    },

    touchDown(a) {
      if (!this.touch.has(a)) this.pressed.add(a);
      this.touch.add(a);
    },

    touchUp(a) {
      this.touch.delete(a);
    },

    endFrame() {
      this.pressed.clear();
    },

    repeat(input, action, state, dt, first, rest) {
      if (input.justPressed(action)) {
        state.t = first;
        return true;
      }
      if (input.isDown(action)) {
        state.t -= dt;
        if (state.t <= 0) {
          state.t = rest;
          return true;
        }
      }
      return false;
    },
  };

  window.Retro = window.Retro || {};
  window.Retro.Input = Input;
})();
