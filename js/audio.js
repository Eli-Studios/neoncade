(() => {
  'use strict';

  const SEMI = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };

  function freq(note) {
    const m = /^([A-G]#?)(\d)$/.exec(note);
    if (!m) return 0;
    const midi = (parseInt(m[2], 10) + 1) * 12 + SEMI[m[1]];
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  const SONGS = {
    menu: {
      bpm: 100,
      leadType: 'triangle',
      bass: ['C2', 0, 0, 0, 'G1', 0, 0, 0, 'A1', 0, 0, 0, 'E2', 0, 'D2', 0],
      lead: ['C4', 'E4', 'G4', 0, 'B4', 0, 'G4', 0, 'A4', 'C5', 'E5', 0, 'D5', 0, 'B4', 0],
      hat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1],
    },
    snake: {
      bpm: 116,
      leadType: 'square',
      bass: ['A1', 0, 'A1', 0, 'C2', 0, 'A1', 0, 'F1', 0, 'F1', 0, 'E1', 0, 'G1', 0],
      lead: ['A3', 0, 'C4', 'E4', 0, 'A4', 0, 'G4', 'E4', 0, 'C4', 0, 'D4', 'E4', 0, 0],
      hat: [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1],
    },
    tetris: {
      bpm: 144,
      leadType: 'square',
      bass: ['E2', 0, 'E3', 0, 'E2', 0, 'E3', 0, 'A1', 0, 'A2', 0, 'A1', 0, 'A2', 0],
      lead: ['E5', 'B4', 'C5', 'D5', 'C5', 'B4', 'A4', 'A4', 'C5', 'E5', 'D5', 'C5', 'B4', 0, 'B4', 'C5'],
      hat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    },
    breakout: {
      bpm: 132,
      leadType: 'square',
      bass: ['G1', 0, 'G2', 0, 'D2', 0, 'G1', 0, 'A#1', 0, 'A#2', 0, 'F2', 0, 'D2', 0],
      lead: ['G4', 0, 'A#4', 'C5', 0, 'D5', 0, 'C5', 'A#4', 0, 'G4', 'A#4', 0, 'F4', 0, 0],
      hat: [1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 1],
    },
    pong: {
      bpm: 96,
      leadType: 'triangle',
      bass: ['D2', 0, 0, 0, 'A1', 0, 0, 0, 'F2', 0, 0, 0, 'G1', 0, 0, 0],
      lead: ['D4', 0, 'F4', 0, 'A4', 0, 'F4', 0, 'D4', 0, 'G4', 0, 'A4', 0, 0, 0],
      hat: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
    },
  };

  const Audio = {
    ctx: null,
    master: null,
    muted: false,
    songName: null,
    song: null,
    step: 0,
    nextT: 0,
    timer: null,

    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    },

    resume() {
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().then(() => {
          if (this.songName && !this.timer) this.playSong(this.songName);
        }).catch(() => {});
      }
    },

    suspend() {
      if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
    },

    setMuted(m) {
      this.muted = m;
      if (this.master) this.master.gain.value = m ? 0 : 0.5;
    },

    tone(o) {
      if (!this.ctx || this.muted) return;
      const t = o.when || this.ctx.currentTime;
      const dur = o.dur || 0.1;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = o.type || 'square';
      osc.frequency.setValueAtTime(Math.max(1, o.f0), t);
      if (o.f1 && o.f1 !== o.f0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1), t + dur);
      }
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(o.vol || 0.15, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    },

    noise(o) {
      if (!this.ctx || this.muted) return;
      const t = o.when || this.ctx.currentTime;
      const len = Math.max(64, (this.ctx.sampleRate * (o.dur || 0.1)) | 0);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(o.vol || 0.1, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (o.dur || 0.1));
      if (o.f) {
        const f = this.ctx.createBiquadFilter();
        f.type = 'highpass';
        f.frequency.value = o.f;
        src.connect(f).connect(g);
      } else {
        src.connect(g);
      }
      g.connect(this.master);
      src.start(t);
      src.stop(t + (o.dur || 0.1) + 0.03);
    },

    sfx(name) {
      this.resume();
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      switch (name) {
        case 'move':    this.tone({ f0: 220, dur: 0.035, vol: 0.07, when: t }); break;
        case 'rotate':  this.tone({ f0: 330, f1: 494, dur: 0.06, vol: 0.1, when: t }); break;
        case 'eat':     this.tone({ f0: 440, f1: 880, dur: 0.08, vol: 0.14, when: t }); break;
        case 'bounce':  this.tone({ f0: 523, f1: 392, dur: 0.05, vol: 0.11, when: t }); break;
        case 'paddle':  this.tone({ f0: 659, f1: 523, dur: 0.05, vol: 0.12, when: t }); break;
        case 'brick':   this.tone({ f0: 784, f1: 1175, dur: 0.06, vol: 0.11, when: t }); break;
        case 'launch':  this.tone({ f0: 330, f1: 660, dur: 0.1, vol: 0.12, when: t }); break;
        case 'drop':
          this.tone({ f0: 196, f1: 98, dur: 0.08, vol: 0.14, when: t });
          this.noise({ dur: 0.06, vol: 0.08, when: t, f: 2500 });
          break;
        case 'lock':
          this.tone({ f0: 165, f1: 110, dur: 0.07, vol: 0.12, when: t });
          break;
        case 'clear':
          [523, 659, 784, 1047].forEach((f, i) =>
            this.tone({ f0: f, dur: 0.09, vol: 0.11, when: t + i * 0.055 }));
          break;
        case 'levelup':
          [392, 523, 659, 784, 1047].forEach((f, i) =>
            this.tone({ type: 'triangle', f0: f, dur: 0.12, vol: 0.13, when: t + i * 0.07 }));
          break;
        case 'coin':
          this.tone({ f0: 988, dur: 0.07, vol: 0.13, when: t });
          this.tone({ f0: 1319, dur: 0.28, vol: 0.13, when: t + 0.07 });
          break;
        case 'explode':
          this.noise({ dur: 0.35, vol: 0.2, when: t, f: 500 });
          this.tone({ type: 'sawtooth', f0: 110, f1: 40, dur: 0.3, vol: 0.16, when: t });
          break;
        case 'gameover':
          [392, 330, 262, 196].forEach((f, i) =>
            this.tone({ type: 'triangle', f0: f, dur: 0.22, vol: 0.14, when: t + i * 0.17 }));
          break;
        case 'pause': this.tone({ f0: 660, f1: 440, dur: 0.1, vol: 0.1, when: t }); break;
      }
    },

    playSong(name) {
      this.resume();
      this.init();
      if (!this.ctx) return;
      this.stopSong();
      this.song = SONGS[name];
      this.songName = name;
      if (!this.song) return;
      this.step = 0;
      this.nextT = this.ctx.currentTime + 0.08;
      this.timer = setInterval(() => this.scheduler(), 25);
    },

    stopSong() {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      this.song = null;
      this.songName = null;
    },

    scheduler() {
      if (!this.song || this.muted) return;
      const sd = 30 / this.song.bpm;
      while (this.nextT < this.ctx.currentTime + 0.14) {
        const s = this.step % 16;
        const w = this.nextT;
        const b = this.song.bass[s];
        if (b) this.tone({ type: 'square', f0: freq(b), dur: sd * 0.9, vol: 0.085, when: w });
        const l = this.song.lead[s];
        if (l) this.tone({ type: this.song.leadType, f0: freq(l), dur: sd * 0.85, vol: 0.065, when: w });
        if (this.song.hat[s]) this.noise({ dur: 0.03, vol: 0.035, when: w, f: 6000 });
        this.step++;
        this.nextT += sd;
      }
    },
  };

  window.Retro = window.Retro || {};
  window.Retro.Audio = Audio;
})();
