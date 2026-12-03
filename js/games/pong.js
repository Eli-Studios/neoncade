(() => {
  'use strict';

  const { Util } = window.Retro;

  const PW = 4;
  const PH = 36;
  const PX = 12;
  const AX = 304;
  const WIN = 7;

  function create() {
    return {
      ps: 0,
      as: 0,
      py: 102,
      ay: 102,
      bx: 158,
      by: 118,
      vx: 0,
      vy: 0,
      speed: 130,
      serveT: 1.2,
      serveDir: 1,
      rally: 0,
      aiOffset: 0,
      aiSpeed: 96,

      serve() {
        this.bx = 158;
        this.by = 118;
        this.speed = 130;
        this.rally = 0;
        const a = Util.rand(-0.5, 0.5);
        this.vx = Math.cos(a) * this.speed * this.serveDir;
        this.vy = Math.sin(a) * this.speed;
        this.aiOffset = Util.rand(-7, 7);
      },

      update(dt) {
        const I = Retro.Input;
        if (I.isDown('up')) this.py -= 175 * dt;
        if (I.isDown('down')) this.py += 175 * dt;
        this.py = Util.clamp(this.py, 16, 240 - PH - 4);

        if (this.serveT > 0) {
          this.serveT -= dt;
          if (this.serveT <= 0) this.serve();
          return;
        }

        const target = this.vx > 0 ? this.by - PH / 2 + 2 + this.aiOffset : 102;
        const d = target - this.ay;
        const max = this.aiSpeed * dt;
        this.ay += Util.clamp(d, -max, max);
        this.ay = Util.clamp(this.ay, 16, 240 - PH - 4);

        const steps = 2;
        for (let s = 0; s < steps; s++) {
          this.bx += this.vx * dt / steps;
          this.by += this.vy * dt / steps;

          if (this.by < 4) { this.by = 4; this.vy = Math.abs(this.vy); Retro.Audio.sfx('bounce'); }
          if (this.by > 231) { this.by = 231; this.vy = -Math.abs(this.vy); Retro.Audio.sfx('bounce'); }

          if (this.vx < 0 && this.bx <= PX + PW && this.bx >= PX - 6 &&
              this.by + 5 >= this.py && this.by <= this.py + PH) {
            const rel = Util.clamp((this.by + 2.5 - (this.py + PH / 2)) / (PH / 2), -1, 1);
            const ang = rel * 55 * Math.PI / 180;
            this.speed = Math.min(this.speed * 1.06, 250);
            this.vx = Math.abs(Math.cos(ang)) * this.speed;
            this.vy = Math.sin(ang) * this.speed;
            this.bx = PX + PW + 1;
            this.rally++;
            Retro.Audio.sfx('paddle');
          }

          if (this.vx > 0 && this.bx + 5 >= AX && this.bx + 5 <= AX + PW + 6 &&
              this.by + 5 >= this.ay && this.by <= this.ay + PH) {
            const rel = Util.clamp((this.by + 2.5 - (this.ay + PH / 2)) / (PH / 2), -1, 1);
            const ang = rel * 55 * Math.PI / 180;
            this.speed = Math.min(this.speed * 1.06, 250);
            this.vx = -Math.abs(Math.cos(ang)) * this.speed;
            this.vy = Math.sin(ang) * this.speed;
            this.bx = AX - 6;
            this.rally++;
            this.aiOffset = Util.rand(-7, 7);
            Retro.Audio.sfx('paddle');
          }
        }

        if (this.bx < -10) {
          this.as++;
          Retro.Audio.sfx('explode');
          Retro.Engine.shake(2.5);
          this.endPoint(1);
        } else if (this.bx > 330) {
          this.ps++;
          Retro.Audio.sfx('coin');
          Retro.Engine.burst(312, this.by, '#4cc9f0', 16, 80);
          this.endPoint(-1);
        }
      },

      endPoint(dir) {
        this.serveDir = dir;
        this.serveT = 1;
        this.vx = 0;
        this.vy = 0;
        this.bx = 158;
        this.by = 118;
        if (this.ps >= WIN || this.as >= WIN) {
          Retro.Engine.gameOver(this.ps * 100 + this.rally);
        }
      },

      render(c) {
        for (let y = 8; y < 232; y += 10) {
          c.fillStyle = '#1c2436';
          c.fillRect(159, y, 2, 5);
        }

        Util.text(c, String(this.ps), 118, 14, { align: 'center', size: 16, color: '#2ee66b', glow: '#2ee66b' });
        Util.text(c, String(this.as), 202, 14, { align: 'center', size: 16, color: '#ff3860', glow: '#ff3860' });
        Util.text(c, 'DU', 118, 36, { align: 'center', size: 6, color: '#3a4358' });
        Util.text(c, 'CPU', 202, 36, { align: 'center', size: 6, color: '#3a4358' });

        c.fillStyle = '#e8f6ff';
        c.fillRect(PX, this.py | 0, PW, PH);
        c.fillRect(AX, this.ay | 0, PW, PH);

        if (this.serveT <= 0) {
          c.save();
          c.shadowColor = '#fff';
          c.shadowBlur = 6;
          c.fillStyle = '#fff';
          c.fillRect(this.bx | 0, this.by | 0, 5, 5);
          c.restore();
        } else if ((Retro.Engine.time * 3 | 0) % 2 === 0) {
          Util.text(c, 'READY', 160, 120, { align: 'center', color: '#5d6478' });
        }

        Util.text(c, 'ERSTER AUF ' + WIN + ' PUNKTE', 160, 230, { align: 'center', size: 6, color: '#3a4358' });
      },
    };
  }

  window.Retro = window.Retro || {};
  window.Retro.GAMES = window.Retro.GAMES || {};
  window.Retro.GAMES.pong = { name: 'PONG', color: '#e8f6ff', create };
})();
