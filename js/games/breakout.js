(() => {
  'use strict';

  const { Util } = window.Retro;

  const COLORS = ['#ff3860', '#ff9f1c', '#ffd60a', '#2ee66b', '#4cc9f0', '#c77dff', '#ff6ad5', '#8ff'];
  const PAD_Y = 224;
  const TOP = 16;

  function create() {
    const g = {
      score: 0,
      lives: 3,
      level: 1,
      speed: 120,
      pad: { x: 136, w: 48 },
      ball: { x: 158, y: 218, vx: 0, vy: 0, stuck: true },
      bricks: [],

      init() {
        this.build();
      },

      build() {
        this.bricks = [];
        const rows = Math.min(4 + this.level, 8);
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < 10; c++) {
            this.bricks.push({
              x: 2 + c * 32,
              y: 26 + r * 14,
              w: 28,
              h: 10,
              hp: this.level >= 2 && r < 2 ? 2 : 1,
              color: COLORS[r % COLORS.length],
              pts: 10 + (rows - r) * 5,
            });
          }
        }
      },

      launch() {
        const a = (-90 + Util.rand(-35, 35)) * Math.PI / 180;
        this.ball.vx = Math.cos(a) * this.speed;
        this.ball.vy = Math.sin(a) * this.speed;
        this.ball.stuck = false;
        Retro.Audio.sfx('launch');
      },

      update(dt) {
        const I = Retro.Input;
        const E = Retro.Engine;
        if (I.isDown('left')) this.pad.x -= 230 * dt;
        if (I.isDown('right')) this.pad.x += 230 * dt;
        this.pad.x = Util.clamp(this.pad.x, 0, 320 - this.pad.w);

        const b = this.ball;
        if (b.stuck) {
          b.x = this.pad.x + this.pad.w / 2 - 2;
          b.y = PAD_Y - 6;
          if (I.justPressed('a')) this.launch();
          return;
        }

        const steps = 2;
        for (let s = 0; s < steps; s++) {
          b.x += b.vx * dt / steps;
          b.y += b.vy * dt / steps;

          if (b.x < 0) { b.x = 0; b.vx = Math.abs(b.vx); Retro.Audio.sfx('bounce'); }
          if (b.x > 316) { b.x = 316; b.vx = -Math.abs(b.vx); Retro.Audio.sfx('bounce'); }
          if (b.y < TOP) { b.y = TOP; b.vy = Math.abs(b.vy); Retro.Audio.sfx('bounce'); }

          if (b.vy > 0 && b.y + 4 >= PAD_Y && b.y <= PAD_Y + 8 &&
              b.x + 4 >= this.pad.x && b.x <= this.pad.x + this.pad.w) {
            const rel = Util.clamp((b.x + 2 - (this.pad.x + this.pad.w / 2)) / (this.pad.w / 2), -1, 1);
            const ang = rel * (60 * Math.PI / 180);
            this.speed = Math.min(this.speed + 4, 215);
            b.vx = Math.sin(ang) * this.speed;
            b.vy = -Math.abs(Math.cos(ang) * this.speed);
            b.y = PAD_Y - 4;
            Retro.Audio.sfx('paddle');
          }

          for (let i = this.bricks.length - 1; i >= 0; i--) {
            const k = this.bricks[i];
            if (b.x + 4 > k.x && b.x < k.x + k.w && b.y + 4 > k.y && b.y < k.y + k.h) {
              const ox = Math.min(b.x + 4 - k.x, k.x + k.w - b.x);
              const oy = Math.min(b.y + 4 - k.y, k.y + k.h - b.y);
              if (ox < oy) b.vx = -b.vx;
              else b.vy = -b.vy;
              k.hp--;
              if (k.hp <= 0) {
                this.score += k.pts;
                E.burst(k.x + k.w / 2, k.y + k.h / 2, k.color, 10, 70);
                this.bricks.splice(i, 1);
                Retro.Audio.sfx('brick');
              } else {
                Retro.Audio.sfx('bounce');
              }
              break;
            }
          }
        }

        if (b.y > 244) {
          this.lives--;
          Retro.Audio.sfx('explode');
          E.shake(3);
          E.burst(b.x + 2, 236, '#fff', 20, 90);
          if (this.lives < 0) {
            E.gameOver(this.score);
            return;
          }
          this.speed = Math.max(120, this.speed - 20);
          b.stuck = true;
        }

        if (!this.bricks.length) {
          this.level++;
          this.score += 100;
          this.speed = Math.min(205, 120 + this.level * 12);
          Retro.Audio.sfx('levelup');
          this.build();
          b.stuck = true;
        }
      },

      render(c) {
        const E = Retro.Engine;
        Util.text(c, 'SCORE ' + Util.pad(this.score), 4, 4, { color: '#4cc9f0' });
        for (let i = 0; i < Math.max(0, this.lives); i++) {
          c.fillStyle = '#fff';
          c.fillRect(268 + i * 18, 5, 14, 4);
        }
        Util.text(c, 'HI ' + Util.pad(E.getHigh('breakout')), 160, 4, { align: 'center', color: '#5d6478' });

        for (const k of this.bricks) {
          c.fillStyle = k.color;
          c.globalAlpha = k.hp > 1 ? 1 : 0.85;
          c.fillRect(k.x, k.y, k.w, k.h);
          c.globalAlpha = 1;
          c.fillStyle = 'rgba(255,255,255,0.3)';
          c.fillRect(k.x, k.y, k.w, 2);
        }

        c.save();
        c.shadowColor = '#4cc9f0';
        c.shadowBlur = 8;
        c.fillStyle = '#e8f6ff';
        c.fillRect(this.pad.x | 0, PAD_Y, this.pad.w, 6);
        c.restore();

        const b = this.ball;
        c.save();
        c.shadowColor = '#fff';
        c.shadowBlur = 6;
        c.fillStyle = '#fff';
        c.fillRect(b.x | 0, b.y | 0, 4, 4);
        c.restore();

        if (b.stuck) {
          Util.text(c, 'A START', 160, 150, { align: 'center', size: 6, color: '#5d6478' });
        }
      },
    };
    return g;
  }

  window.Retro = window.Retro || {};
  window.Retro.GAMES = window.Retro.GAMES || {};
  window.Retro.GAMES.breakout = { name: 'BREAKOUT', color: '#ffd60a', create };
})();
