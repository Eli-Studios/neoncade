(() => {
  'use strict';

  const W = 320;
  const H = 240;
  const STEP = 1 / 60;

  const Engine = {
    W, H,
    state: 'boot',
    game: null,
    gameKey: null,
    paused: false,
    score: 0,
    newHigh: false,
    goT: 0,
    shakeA: 0,
    particles: [],
    stars: [],
    toastMsg: '',
    toastT: 0,
    time: 0,
    hs: {},

    init(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.ctx.imageSmoothingEnabled = false;
      try {
        this.hs = JSON.parse(localStorage.getItem('neoncade.hs') || '{}');
      } catch (e) {
        this.hs = {};
      }
      for (let i = 0; i < 110; i++) {
        this.stars.push({ x: Math.random() * W, y: Math.random() * H, z: 0.25 + Math.random() * 0.75 });
      }
      this.last = performance.now();
      this.acc = 0;
      requestAnimationFrame((t) => this.loop(t));
    },

    getHigh(name) {
      return this.hs[name] | 0;
    },

    setHigh(name, score) {
      if (score > this.getHigh(name)) {
        this.hs[name] = score;
        try { localStorage.setItem('neoncade.hs', JSON.stringify(this.hs)); } catch (e) {}
        return true;
      }
      return false;
    },

    shake(a) {
      this.shakeA = Math.max(this.shakeA, a);
    },

    toast(msg) {
      this.toastMsg = msg;
      this.toastT = 3;
    },

    burst(x, y, color, n = 14, spd = 80) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = (0.3 + Math.random() * 0.7) * spd;
        this.particles.push({
          x, y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          t: 0,
          life: 0.35 + Math.random() * 0.4,
          color,
          size: 1 + ((Math.random() * 2) | 0),
        });
      }
    },

    startGame(key) {
      this.gameKey = key;
      this.game = Retro.GAMES[key].create();
      if (this.game.init) this.game.init();
      this.paused = false;
      this.state = 'game';
      Retro.Audio.playSong(key);
    },

    toMenu() {
      this.game = null;
      this.state = 'menu';
      Retro.Audio.playSong('menu');
    },

    gameOver(score) {
      this.score = score;
      this.newHigh = this.setHigh(this.gameKey, score);
      this.state = 'gameover';
      this.goT = 0;
      Retro.Audio.stopSong();
      Retro.Audio.sfx('gameover');
    },

    loop(t) {
      requestAnimationFrame((tt) => this.loop(tt));
      let dt = (t - this.last) / 1000;
      this.last = t;
      if (dt > 0.25) dt = 0.25;
      this.acc += dt;
      let n = 0;
      while (this.acc >= STEP && n < 5) {
        this.update(STEP);
        this.acc -= STEP;
        n++;
      }
      this.render();
    },

    update(dt) {
      this.time += dt;
      const I = Retro.Input;
      I.pollPads();

      for (const s of this.stars) {
        s.y += (8 + 42 * s.z) * dt;
        if (s.y > H) { s.y = -2; s.x = Math.random() * W; }
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.t += dt;
        if (p.t >= p.life) { this.particles.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 70 * dt;
      }
      if (this.shakeA > 0) this.shakeA = Math.max(0, this.shakeA - 26 * dt);
      if (this.toastT > 0) this.toastT -= dt;

      switch (this.state) {
        case 'boot':
          Retro.Boot.update(this, dt);
          break;
        case 'menu':
          Retro.Menu.update(this, dt);
          break;
        case 'game':
          if (I.justPressed('start')) {
            this.paused = !this.paused;
            Retro.Audio.sfx('pause');
            if (this.paused) Retro.Audio.stopSong();
            else Retro.Audio.playSong(this.gameKey);
          }
          if (!this.paused) this.game.update(dt);
          break;
        case 'gameover':
          this.goT += dt;
          if (this.goT > 0.8) {
            if (I.justPressed('a') || I.justPressed('start')) this.startGame(this.gameKey);
            else if (I.justPressed('b')) this.toMenu();
          }
          break;
      }
      I.endFrame();
    },

    render() {
      const c = this.ctx;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = '#050510';
      c.fillRect(0, 0, W, H);
      if (this.shakeA > 0.2) {
        c.setTransform(1, 0, 0, 1,
          (Math.random() * 2 - 1) * this.shakeA,
          (Math.random() * 2 - 1) * this.shakeA);
      }
      for (const s of this.stars) {
        c.fillStyle = s.z > 0.85 ? '#8ff' : s.z > 0.5 ? '#345' : '#223';
        c.fillRect(s.x | 0, s.y | 0, 1, 1);
      }
      switch (this.state) {
        case 'boot': Retro.Boot.render(this); break;
        case 'menu': Retro.Menu.render(this); break;
        case 'game':
          this.game.render(c);
          if (this.paused) this.dim();
          break;
        case 'gameover':
          this.game.render(c);
          this.renderGameOver();
          break;
      }
      for (const p of this.particles) {
        c.globalAlpha = 1 - p.t / p.life;
        c.fillStyle = p.color;
        c.fillRect(p.x | 0, p.y | 0, p.size, p.size);
      }
      c.globalAlpha = 1;
      if (this.toastT > 0) {
        const a = Math.min(1, this.toastT);
        c.globalAlpha = a;
        Retro.Util.text(c, this.toastMsg, W / 2, 12, { align: 'center', color: '#ffd60a', glow: '#ffd60a' });
        c.globalAlpha = 1;
      }
    },

    dim(alpha = 0.72) {
      const c = this.ctx;
      c.fillStyle = `rgba(2,2,10,${alpha})`;
      c.fillRect(0, 0, W, H);
    },

    renderGameOver() {
      const c = this.ctx;
      this.dim(0.75);
      Retro.Util.text(c, 'GAME OVER', W / 2, 72, { align: 'center', size: 16, color: '#ff3860', glow: '#ff3860' });
      Retro.Util.text(c, 'SCORE  ' + Retro.Util.pad(this.score), W / 2, 112, { align: 'center', color: '#fff' });
      Retro.Util.text(c, 'HI     ' + Retro.Util.pad(this.getHigh(this.gameKey)), W / 2, 130, { align: 'center', color: '#8892a8' });
      if (this.newHigh && (this.time * 3 | 0) % 2 === 0) {
        Retro.Util.text(c, 'NEUER HIGHSCORE!', W / 2, 156, { align: 'center', color: '#ffd60a', glow: '#ffd60a' });
      }
      if (this.goT > 0.8) {
        Retro.Util.text(c, 'A: NOCHMAL   B: MENÜ', W / 2, 196, { align: 'center', color: '#5d6478' });
      }
    },
  };

  window.Retro = window.Retro || {};
  window.Retro.Engine = Engine;
})();
