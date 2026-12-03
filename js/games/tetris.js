(() => {
  'use strict';

  const { Util } = window.Retro;

  const COLS = 10;
  const ROWS = 20;
  const CELL = 8;
  const BX = 118;
  const BY = 36;

  const SHAPES = {
    I: { m: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]], c: '#4cc9f0' },
    O: { m: [[1, 1], [1, 1]], c: '#ffd60a' },
    T: { m: [[0, 1, 0], [1, 1, 1], [0, 0, 0]], c: '#c77dff' },
    S: { m: [[0, 1, 1], [1, 1, 0], [0, 0, 0]], c: '#2ee66b' },
    Z: { m: [[1, 1, 0], [0, 1, 1], [0, 0, 0]], c: '#ff3860' },
    J: { m: [[1, 0, 0], [1, 1, 1], [0, 0, 0]], c: '#4895ef' },
    L: { m: [[0, 0, 1], [1, 1, 1], [0, 0, 0]], c: '#ff9f1c' },
  };
  const TYPES = Object.keys(SHAPES);

  function rotateCW(m) {
    return m[0].map((_, i) => m.map((r) => r[i]).reverse());
  }

  function create() {
    return {
      score: 0,
      lines: 0,
      level: 1,
      board: Array.from({ length: ROWS }, () => Array(COLS).fill(null)),
      bag: [],
      piece: null,
      next: null,
      gravT: 0,
      gravInt: 0.7,
      repL: { t: 0 },
      repR: { t: 0 },
      softT: 0,
      clearing: null,

      init() {
        this.next = this.draw();
        this.spawn();
      },

      draw() {
        if (!this.bag.length) {
          this.bag = TYPES.slice();
          for (let i = this.bag.length - 1; i > 0; i--) {
            const j = (Math.random() * (i + 1)) | 0;
            [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
          }
        }
        const t = this.bag.pop();
        return { type: t, m: SHAPES[t].m.map((r) => r.slice()), c: SHAPES[t].c, x: 3, y: 0 };
      },

      spawn() {
        this.piece = this.next;
        this.next = this.draw();
        this.piece.x = ((COLS - this.piece.m[0].length) / 2) | 0;
        this.piece.y = 0;
        this.gravT = 0;
        if (this.collide(this.piece.m, this.piece.x, this.piece.y)) {
          Retro.Engine.gameOver(this.score);
        }
      },

      collide(m, px, py) {
        for (let y = 0; y < m.length; y++) {
          for (let x = 0; x < m[y].length; x++) {
            if (!m[y][x]) continue;
            const bx = px + x;
            const by = py + y;
            if (bx < 0 || bx >= COLS || by >= ROWS) return true;
            if (by >= 0 && this.board[by][bx]) return true;
          }
        }
        return false;
      },

      update(dt) {
        if (this.clearing) {
          this.clearing.t -= dt;
          if (this.clearing.t <= 0) this.finishClear();
          return;
        }
        const I = Retro.Input;
        const p = this.piece;

        if (Retro.Input.repeat(I, 'left', this.repL, dt, 0.22, 0.05)) {
          if (!this.collide(p.m, p.x - 1, p.y)) { p.x--; Retro.Audio.sfx('move'); }
        }
        if (Retro.Input.repeat(I, 'right', this.repR, dt, 0.22, 0.05)) {
          if (!this.collide(p.m, p.x + 1, p.y)) { p.x++; Retro.Audio.sfx('move'); }
        }
        if (I.justPressed('up')) {
          const rm = rotateCW(p.m);
          let kick = 0;
          if (!this.collide(rm, p.x, p.y)) kick = 0;
          else if (!this.collide(rm, p.x - 1, p.y)) kick = -1;
          else if (!this.collide(rm, p.x + 1, p.y)) kick = 1;
          else kick = null;
          if (kick !== null) {
            p.m = rm;
            p.x += kick;
            Retro.Audio.sfx('rotate');
          }
        }

        if (I.justPressed('a')) this.hardDrop();

        if (I.isDown('down')) {
          this.softT -= dt;
          if (this.softT <= 0) {
            this.softT = 0.045;
            if (!this.collide(p.m, p.x, p.y + 1)) { p.y++; this.score += 1; }
          }
        } else {
          this.softT = 0;
        }

        this.gravT += dt;
        if (this.gravT >= this.gravInt) {
          this.gravT = 0;
          if (!this.collide(p.m, p.x, p.y + 1)) p.y++;
          else this.lock();
        }
      },

      hardDrop() {
        const p = this.piece;
        let d = 0;
        while (!this.collide(p.m, p.x, p.y + 1)) { p.y++; d++; }
        this.score += d * 2;
        Retro.Engine.shake(1.5);
        Retro.Audio.sfx('drop');
        this.lock();
      },

      lock() {
        const p = this.piece;
        for (let y = 0; y < p.m.length; y++) {
          for (let x = 0; x < p.m[y].length; x++) {
            if (p.m[y][x] && p.y + y >= 0) this.board[p.y + y][p.x + x] = p.c;
          }
        }
        const rows = [];
        for (let y = 0; y < ROWS; y++) {
          if (this.board[y].every((v) => v)) rows.push(y);
        }
        if (rows.length) {
          this.clearing = { rows, t: 0.28 };
          this.score += [0, 100, 300, 500, 800][rows.length] * this.level;
          Retro.Audio.sfx('clear');
          const E = Retro.Engine;
          for (const r of rows) E.burst(BX + COLS * CELL / 2, BY + r * CELL + 4, '#fff', 8, 70);
        } else {
          Retro.Audio.sfx('lock');
          this.spawn();
        }
      },

      finishClear() {
        const n = this.clearing.rows.length;
        for (const r of this.clearing.rows) {
          this.board.splice(r, 1);
          this.board.unshift(Array(COLS).fill(null));
        }
        this.lines += n;
        const newLevel = 1 + ((this.lines / 10) | 0);
        if (newLevel > this.level) {
          this.level = newLevel;
          Retro.Audio.sfx('levelup');
        }
        this.gravInt = Math.max(0.06, 0.7 * Math.pow(0.85, this.level - 1));
        this.clearing = null;
        this.spawn();
      },

      render(c) {
        const E = Retro.Engine;
        Util.text(c, 'SCORE', 10, 40, { color: '#5d6478' });
        Util.text(c, Util.pad(this.score), 10, 52, { color: '#4cc9f0' });
        Util.text(c, 'LINES', 10, 76, { color: '#5d6478' });
        Util.text(c, String(this.lines), 10, 88, { color: '#fff' });
        Util.text(c, 'LEVEL', 10, 112, { color: '#5d6478' });
        Util.text(c, String(this.level), 10, 124, { color: '#ffd60a' });
        Util.text(c, 'HI ' + Util.pad(E.getHigh('tetris')), 10, 224, { color: '#5d6478' });

        c.fillStyle = '#08081a';
        c.fillRect(BX, BY, COLS * CELL, ROWS * CELL);
        c.strokeStyle = '#2c3a55';
        c.strokeRect(BX + 0.5, BY + 0.5, COLS * CELL - 1, ROWS * CELL - 1);

        const cell = (x, y, col, alpha = 1) => {
          c.globalAlpha = alpha;
          c.fillStyle = col;
          c.fillRect(BX + x * CELL, BY + y * CELL, 7, 7);
          c.fillStyle = 'rgba(255,255,255,0.25)';
          c.fillRect(BX + x * CELL, BY + y * CELL, 7, 2);
          c.globalAlpha = 1;
        };

        for (let y = 0; y < ROWS; y++) {
          for (let x = 0; x < COLS; x++) {
            if (this.board[y][x]) cell(x, y, this.board[y][x]);
          }
        }

        const p = this.piece;
        if (p && !this.clearing) {
          let gy = p.y;
          while (!this.collide(p.m, p.x, gy + 1)) gy++;
          for (let y = 0; y < p.m.length; y++) {
            for (let x = 0; x < p.m[y].length; x++) {
              if (p.m[y][x] && gy + y >= 0) cell(p.x + x, gy + y, p.c, 0.18);
              if (p.m[y][x] && p.y + y >= 0) cell(p.x + x, p.y + y, p.c);
            }
          }
        }

        Util.text(c, 'NEXT', 218, 40, { color: '#5d6478' });
        const n = this.next;
        for (let y = 0; y < n.m.length; y++) {
          for (let x = 0; x < n.m[y].length; x++) {
            if (n.m[y][x]) {
              c.fillStyle = n.c;
              c.fillRect(226 + x * 8 - n.m[0].length * 4, 58 + y * 8, 7, 7);
            }
          }
        }

        Util.text(c, '↑ DREHEN  LEER: DROP', 160, 226, { align: 'center', size: 6, color: '#3a4358' });
      },
    };
  }

  window.Retro = window.Retro || {};
  window.Retro.GAMES = window.Retro.GAMES || {};
  window.Retro.GAMES.tetris = { name: 'TETRIS', color: '#4cc9f0', create };
})();
