(() => {
  'use strict';

  const { Util } = window.Retro;

  const CELL = 8;
  const COLS = 40;
  const ROWS = 27;
  const OY = 16;

  function create() {
    return {
      score: 0,
      snake: [{ x: 20, y: 13 }, { x: 19, y: 13 }, { x: 18, y: 13 }],
      dir: { x: 1, y: 0 },
      queue: [],
      food: null,
      tick: 0.13,
      t: 0,
      grow: 0,

      init() {
        this.placeFood();
      },

      placeFood() {
        let p;
        do {
          p = { x: Util.randInt(0, COLS - 1), y: Util.randInt(0, ROWS - 1) };
        } while (this.snake.some((s) => s.x === p.x && s.y === p.y));
        this.food = p;
      },

      update(dt) {
        const I = Retro.Input;
        let d = null;
        if (I.justPressed('up') && this.dir.y === 0) d = { x: 0, y: -1 };
        else if (I.justPressed('down') && this.dir.y === 0) d = { x: 0, y: 1 };
        else if (I.justPressed('left') && this.dir.x === 0) d = { x: -1, y: 0 };
        else if (I.justPressed('right') && this.dir.x === 0) d = { x: 1, y: 0 };
        if (d && this.queue.length < 2 && !this.queue.some((q) => q.x === d.x && q.y === d.y)) {
          this.queue.push(d);
        }

        this.t += dt;
        while (this.t >= this.tick) {
          this.t -= this.tick;
          this.step();
        }
      },

      step() {
        if (this.queue.length) this.dir = this.queue.shift();
        const h = { x: this.snake[0].x + this.dir.x, y: this.snake[0].y + this.dir.y };
        const E = Retro.Engine;
        if (h.x < 0 || h.x >= COLS || h.y < 0 || h.y >= ROWS ||
            this.snake.some((s) => s.x === h.x && s.y === h.y)) {
          Retro.Audio.sfx('explode');
          E.shake(3);
          E.burst(h.x * CELL + 4, OY + h.y * CELL + 4, '#2ee66b', 24, 110);
          E.gameOver(this.score);
          return;
        }
        this.snake.unshift(h);
        if (h.x === this.food.x && h.y === this.food.y) {
          this.score += 10;
          this.grow += 2;
          this.tick = Math.max(0.055, this.tick * 0.965);
          Retro.Audio.sfx('eat');
          E.burst(h.x * CELL + 4, OY + h.y * CELL + 4, '#ff3860', 10, 60);
          this.placeFood();
        }
        if (this.grow > 0) this.grow--;
        else this.snake.pop();
      },

      render(c) {
        const E = Retro.Engine;
        Util.text(c, 'SCORE ' + Util.pad(this.score), 4, 4, { color: '#2ee66b' });
        Util.text(c, 'HI ' + Util.pad(E.getHigh('snake')), 316, 4, { align: 'right', color: '#5d6478' });

        c.fillStyle = '#070713';
        c.fillRect(0, OY, 320, ROWS * CELL);
        c.fillStyle = '#0a0a1a';
        for (let y = 0; y < ROWS; y++) {
          for (let x = 0; x < COLS; x++) {
            if ((x + y) % 2 === 0) c.fillRect(x * CELL, OY + y * CELL, CELL, CELL);
          }
        }

        const pulse = 1 + Math.sin(E.time * 8) * 0.5;
        c.save();
        c.shadowColor = '#ff3860';
        c.shadowBlur = 6 * pulse;
        c.fillStyle = '#ff3860';
        c.fillRect(this.food.x * CELL + 1, OY + this.food.y * CELL + 1, 6, 6);
        c.restore();

        for (let i = this.snake.length - 1; i >= 0; i--) {
          const s = this.snake[i];
          c.fillStyle = i === 0 ? '#aaffcc' : i % 2 === 0 ? '#2ee66b' : '#23c95a';
          c.fillRect(s.x * CELL, OY + s.y * CELL, 7, 7);
        }

        c.strokeStyle = '#1c2a3a';
        c.strokeRect(0.5, OY + 0.5, 320 - 1, ROWS * CELL - 1);
      },
    };
  }

  window.Retro = window.Retro || {};
  window.Retro.GAMES = window.Retro.GAMES || {};
  window.Retro.GAMES.snake = { name: 'SNAKE', color: '#2ee66b', create };
})();
