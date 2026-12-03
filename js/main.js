(() => {
  'use strict';

  const { Util } = window.Retro;

  const BOOT_LINES = [
    'NEONCADE BIOS v2.4',
    '(C) 1987 NEON SYSTEMS',
    '',
    'CPU ......... Z80A 3.58MHZ  OK',
    'RAM TEST .... 64K           OK',
    'SOUND CHIP .. AY-3-8910     OK',
    'GPU ......... NEON-320      OK',
    'CARTRIDGES .. 4 GEFUNDEN',
    '',
    'SYSTEM BEREIT.',
  ];

  const Retro = window.Retro;
  const E = Retro.Engine;
  const I = Retro.Input;
  const A = Retro.Audio;

  Retro.Boot = {
    ci: 0,
    li: 0,
    t: 0,
    done: 0,

    update(e, dt) {
      if (I.justPressed('a') || I.justPressed('start')) {
        this.finish(e);
        return;
      }
      if (this.done) {
        this.done -= dt;
        if (this.done <= 0) this.finish(e);
        return;
      }
      this.t += dt;
      while (this.t > 0.014 && !this.done) {
        this.t -= 0.014;
        const line = BOOT_LINES[this.li];
        if (this.ci < line.length) {
          this.ci++;
        } else {
          this.li++;
          this.ci = 0;
          if (this.li >= BOOT_LINES.length) this.done = 0.9;
        }
      }
    },

    finish(e) {
      if (e.state !== 'boot') return;
      e.toMenu();
    },

    render(e) {
      const c = e.ctx;
      for (let i = 0; i <= this.li && i < BOOT_LINES.length; i++) {
        const str = i < this.li ? BOOT_LINES[i] : BOOT_LINES[i].slice(0, this.ci);
        Util.text(c, str, 16, 16 + i * 14, { size: 7, color: i < 2 ? '#ffd60a' : '#4f4' });
      }
      if ((e.time * 2.5 | 0) % 2 === 0 && !this.done) {
        Util.text(c, '_', 16 + this.ci * 6, 16 + this.li * 14, { size: 7, color: '#4f4' });
      }
      if (this.done) {
        Util.text(c, 'START...', 160, 214, { align: 'center', color: '#4cc9f0' });
      } else {
        Util.text(c, 'TASTE ZUM ÜBERSPRINGEN', 160, 214, { align: 'center', size: 6, color: '#3a4358' });
      }
    },
  };

  Retro.Menu = {
    sel: 0,

    items() {
      return Object.keys(Retro.GAMES);
    },

    update(e, dt) {
      const keys = this.items();
      const move = (d) => {
        this.sel = (this.sel + d + keys.length + 1) % (keys.length + 1);
        A.sfx('move');
      };
      if (I.repeat(I, 'up', this.upS || (this.upS = {}), dt, 0.3, 0.1)) move(-1);
      if (I.repeat(I, 'down', this.downS || (this.downS = {}), dt, 0.3, 0.1)) move(1);

      if (I.justPressed('a') || I.justPressed('start')) {
        if (this.sel < keys.length) {
          A.sfx('coin');
          e.startGame(keys[this.sel]);
        } else {
          const mute = !A.muted;
          A.setMuted(mute);
          updateMuteLabel();
          if (!mute) A.sfx('coin');
          else A.stopSong();
        }
      }
    },

    render(e) {
      const c = e.ctx;
      const keys = this.items();
      const hue = (e.time * 60) % 360;
      Util.text(c, 'NEONCADE', 160, 34, {
        align: 'center', size: 20, color: Util.hsl(hue), glow: Util.hsl(hue), blur: 12,
      });
      Util.text(c, 'RETRO ARCADE', 160, 62, { align: 'center', size: 6, color: '#5d6478' });

      for (let i = 0; i < keys.length; i++) {
        const g = Retro.GAMES[keys[i]];
        const y = 96 + i * 22;
        const selected = i === this.sel;
        const col = selected ? g.color : '#4a5268';
        const pulse = selected ? 1 + Math.sin(e.time * 6) * 0.5 : 0;
        c.fillStyle = col;
        c.fillRect(96, y + 2, 6, 6);
        Util.text(c, g.name, 112, y, {
          size: 8, color: col, glow: selected ? col : null, blur: 4 + pulse * 4,
        });
        if (selected) {
          const x = 82 + Math.sin(e.time * 5) * 2;
          Util.text(c, '>', x, y, { color: col, glow: col });
        }
      }

      const soundY = 96 + keys.length * 22;
      const soundSel = this.sel === keys.length;
      Util.text(c, 'SOUND: ' + (A.muted ? 'AUS' : 'AN'), 112, soundY, {
        size: 8, color: soundSel ? '#ffd60a' : '#4a5268',
      });
      if (soundSel) Util.text(c, '>', 96, soundY, { color: '#ffd60a' });

      if (this.sel < keys.length) {
        Util.text(c, 'HI ' + Util.pad(e.getHigh(keys[this.sel])), 160, 208, {
          align: 'center', color: '#8892a8',
        });
      }
      Util.text(c, '↑↓ WÄHLEN   A START', 160, 226, { align: 'center', size: 6, color: '#3a4358' });
    },
  };

  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown',
    'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'KeyB', 'KeyA'];
  let konamiIdx = 0;

  function updateMuteLabel() {
    const el = document.getElementById('mute-label');
    if (el) el.textContent = A.muted ? 'Sound: Aus' : 'Sound: An';
  }

  function init() {
    if (matchMedia('(pointer: coarse)').matches) {
      document.body.classList.add('coarse');
    }

    I.init();
    E.init(document.getElementById('game'));

    Retro.onGesture = () => {
      A.resume();
      if (E.state === 'menu' && !A.timer) A.playSong('menu');
    };

    window.addEventListener('keydown', (ev) => {
      if (ev.code === 'KeyM') {
        A.setMuted(!A.muted);
        updateMuteLabel();
        if (!A.muted) A.sfx('coin');
        return;
      }
      if (ev.code === KONAMI[konamiIdx]) {
        konamiIdx++;
        if (konamiIdx === KONAMI.length) {
          konamiIdx = 0;
          document.body.classList.toggle('no-crt');
          A.sfx('coin');
          E.toast(document.body.classList.contains('no-crt') ? 'CRT AUS' : 'CRT AN');
        }
      } else {
        konamiIdx = ev.code === KONAMI[0] ? 1 : 0;
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) A.suspend();
      else A.resume();
    });

    for (const btn of document.querySelectorAll('.tb')) {
      const action = btn.dataset.action;
      btn.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        if (Retro.onGesture) Retro.onGesture();
        I.touchDown(action);
      });
      btn.addEventListener('pointerup', () => I.touchUp(action));
      btn.addEventListener('pointercancel', () => I.touchUp(action));
      btn.addEventListener('pointerleave', () => I.touchUp(action));
      btn.addEventListener('contextmenu', (ev) => ev.preventDefault());
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
