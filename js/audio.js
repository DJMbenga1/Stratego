/* None of Us May Wake: tiny WebAudio synth for sound effects, plus a quiet loop on the title screen.
 * FD.Audio.play(name); FD.Audio.muted = true|false; FD.Audio.setMenu(true|false). Starts on the first user gesture. */
(function (root) {
  'use strict';
  const FD = root.FD = root.FD || {};
  let ctx = null, master = null;
  let menuTrack = null;
  const MENU_SRC = 'audio/the-door-that-should-not-open.mp3';
  const MENU_VOL = 0.28;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; }
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.22; master.connect(ctx.destination);
    } catch (e) { ctx = null; }
    return ctx;
  }

  function tone(freq, dur, opts) {
    opts = opts || {};
    const t0 = ctx.currentTime + (opts.delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = opts.type || 'square';
    o.frequency.setValueAtTime(freq, t0);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
    if (opts.detune) o.detune.value = opts.detune;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(opts.vol || 0.5, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function noise(dur, opts) {
    opts = opts || {};
    const t0 = ctx.currentTime + (opts.delay || 0);
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opts.cut || 900;
    const g = ctx.createGain(); g.gain.value = opts.vol || 0.6;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }

  const SOUNDS = {
    tick: () => tone(660, 0.05, { vol: 0.15 }),
    select: () => tone(440, 0.07, { vol: 0.2, to: 520 }),
    move: () => { tone(140, 0.09, { type: 'triangle', vol: 0.5 }); noise(0.05, { cut: 400, vol: 0.2 }); },
    reveal: () => { tone(220, 0.5, { type: 'sawtooth', vol: 0.18 }); tone(233, 0.5, { type: 'sawtooth', vol: 0.15, detune: 8 }); tone(330, 0.45, { type: 'triangle', vol: 0.2, delay: 0.05 }); },
    win: () => { tone(392, 0.09, { vol: 0.3 }); tone(523, 0.14, { vol: 0.3, delay: 0.08 }); },
    lose: () => { tone(160, 0.3, { type: 'sawtooth', vol: 0.35, to: 70 }); noise(0.2, { cut: 300, vol: 0.3 }); },
    trade: () => { tone(220, 0.15, { vol: 0.3 }); tone(150, 0.25, { type: 'sawtooth', vol: 0.25, delay: 0.1, to: 90 }); },
    boom: () => { noise(0.7, { cut: 500, vol: 0.9 }); tone(70, 0.5, { type: 'sine', vol: 0.6, to: 35 }); },
    gaze: () => { tone(880, 0.6, { type: 'sine', vol: 0.15, to: 440 }); tone(887, 0.6, { type: 'sine', vol: 0.12, to: 445 }); },
    lantern: () => { tone(523, 0.3, { type: 'triangle', vol: 0.25 }); tone(784, 0.4, { type: 'triangle', vol: 0.2, delay: 0.1 }); },
    sanity: () => { tone(110, 0.8, { type: 'sawtooth', vol: 0.12, detune: 30 }); tone(116, 0.8, { type: 'sawtooth', vol: 0.12 }); noise(0.6, { cut: 2500, vol: 0.08 }); },
    ambush: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { vol: 0.25, delay: i * 0.07 })); },
    victory: () => { [392, 494, 587, 784].forEach((f, i) => tone(f, 0.3, { vol: 0.25, delay: i * 0.12, type: 'triangle' })); },
    defeat: () => { [330, 294, 262, 196].forEach((f, i) => tone(f, 0.4, { vol: 0.25, delay: i * 0.16, type: 'sawtooth' })); },
    coin: () => { tone(988, 0.06, { vol: 0.2 }); tone(1319, 0.12, { vol: 0.2, delay: 0.05 }); },
    shuffle: () => { for (let i = 0; i < 6; i++) tone(200 + Math.random() * 300, 0.1, { type: 'sawtooth', vol: 0.12, delay: i * 0.06 }); },
  };

  function menuEl() {
    if (menuTrack) return menuTrack;
    try {
      menuTrack = new Audio(MENU_SRC);
      menuTrack.loop = true;
      menuTrack.preload = 'auto';
      menuTrack.volume = MENU_VOL;
    } catch (e) { menuTrack = null; }
    return menuTrack;
  }

  function stopMenu() {
    if (!menuTrack) return;
    menuTrack.pause();
  }

  function tryMenu(self) {
    if (self.muted || !self.menuOn) { stopMenu(); return; }
    const a = menuEl();
    if (!a) return;
    if (!a.paused) return;
    const p = a.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }

  FD.Audio = {
    muted: false,
    menuOn: false,
    play(name) {
      if (this.muted || !SOUNDS[name]) return;
      if (!ensure()) return;
      try { SOUNDS[name](); } catch (e) { /* ignore */ }
    },
    unlock() { ensure(); tryMenu(this); },
    setMenu(on) {
      this.menuOn = !!on;
      if (!on) stopMenu();
      else tryMenu(this);
    },
  };
})(typeof self !== 'undefined' ? self : this);
