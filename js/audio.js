/* None of Us May Wake: tiny WebAudio synth for sound effects, plus a quiet loop in the menus.
 * FD.Audio.play(name, opt); FD.Audio.muted = true|false; FD.Audio.setMenu(true|false). Starts on the first user gesture.
 * The menu loop plays on the title, its dialogs and the expedition picker without a break, and stops only when a descent
 * (or a single fight) begins; it starts from its beginning the next time the menus are reached.
 * No audio files but the title loop: every effect is made here. At most three effects ring at once; a fight's fanfare
 * (opt.lead) takes the voice that began first when all three are ringing, so it is never the one dropped. */
(function (root) {
  'use strict';
  const FD = root.FD = root.FD || {};
  let ctx = null, master = null;
  let bus = null;   // the voice a sound is being made on now (its own gain into master, so it can be hushed)
  const out = () => bus || master;
  let menuTrack = null;
  const MENU_SRC = 'audio/the-door-that-should-not-open.mp3';
  const MENU_VOL = 0.14;   // half what it was (owner, 8 Dec 2026)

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
    o.connect(g); g.connect(out());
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
    src.connect(f); f.connect(g); g.connect(out());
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

    /* Gratification (js/ui.js, "Gratification"): what happened on the board, said in a breath. Quieter than the sounds
     * above; each under 0.6 s but the master's fall and the fight's end. Played only from events the player saw. */
    // A lower rank beats a higher one, or a trap decides a clash: a brass stab that rises.
    upset: () => { tone(330, 0.08, { vol: 0.12 }); tone(494, 0.16, { type: 'triangle', vol: 0.16, delay: 0.07, to: 554 }); },
    // The fight's first fall: a bright pluck when a horror falls first, a dull knock when one of yours does.
    'blood-yours': () => { tone(587, 0.06, { vol: 0.1 }); tone(880, 0.2, { type: 'triangle', vol: 0.14, delay: 0.05 }); },
    'blood-theirs': () => { tone(196, 0.24, { type: 'triangle', vol: 0.18, to: 147 }); noise(0.12, { cut: 450, vol: 0.1 }); },
    // A supported attack: two voices together, a fifth apart.
    support: () => { tone(392, 0.16, { type: 'triangle', vol: 0.12 }); tone(587, 0.2, { type: 'triangle', vol: 0.1, delay: 0.04 }); },
    // A probe's answer: two soft knocks on wood (the same whatever it answers).
    probe: () => { tone(880, 0.04, { type: 'sine', vol: 0.12 }); tone(660, 0.07, { type: 'sine', vol: 0.1, delay: 0.09 }); },
    // A tactical swap: two cards slid past each other.
    swap: () => { noise(0.05, { cut: 1800, vol: 0.1 }); noise(0.06, { cut: 2400, vol: 0.09, delay: 0.08 }); tone(330, 0.05, { type: 'triangle', vol: 0.06, delay: 0.04 }); },
    // A decline: a soft step down.
    decline: () => { tone(440, 0.08, { type: 'triangle', vol: 0.1 }); tone(330, 0.14, { type: 'triangle', vol: 0.1, delay: 0.07 }); },
    // Pressure: the archive's clock strikes once at the warning, twice at the first group, three times at the second,
    // and a low chord when both books are shown.
    'pressure-1': () => { tone(196, 0.22, { type: 'triangle', vol: 0.14 }); },
    'pressure-2': () => { for (let i = 0; i < 2; i++) tone(185, 0.18, { type: 'triangle', vol: 0.14, delay: i * 0.15 }); },
    'pressure-3': () => { for (let i = 0; i < 3; i++) tone(175, 0.15, { type: 'triangle', vol: 0.15, delay: i * 0.13 }); },
    'pressure-4': () => { tone(131, 0.5, { type: 'sawtooth', vol: 0.07 }); tone(139, 0.5, { type: 'sawtooth', vol: 0.06 }); tone(196, 0.45, { type: 'triangle', vol: 0.1, delay: 0.04 }); },
    // The Forbidden Manuscript read: a page turns, and a chime that does not quite agree with itself.
    manuscript: () => { noise(0.08, { cut: 3000, vol: 0.07 }); tone(659, 0.4, { type: 'sine', vol: 0.09, delay: 0.05 }); tone(698, 0.38, { type: 'sine', vol: 0.07, delay: 0.07 }); },
    // The Shifting Shelves: wood dragged over stone.
    shelves: () => { noise(0.3, { cut: 350, vol: 0.16 }); tone(98, 0.3, { type: 'sawtooth', vol: 0.05, to: 82 }); },
    // A Breach arrival: a short brass call for yours, a low warning for theirs.
    'breach-yours': () => { tone(392, 0.12, { type: 'sawtooth', vol: 0.07 }); tone(523, 0.22, { type: 'sawtooth', vol: 0.07, delay: 0.1 }); },
    'breach-theirs': () => { tone(233, 0.32, { type: 'sawtooth', vol: 0.07, to: 220 }); tone(247, 0.32, { type: 'sawtooth', vol: 0.05 }); },
    // The Breaking near: something cracks.
    'breaking-near': () => { noise(0.05, { cut: 2600, vol: 0.12 }); noise(0.05, { cut: 2200, vol: 0.1, delay: 0.09 }); tone(147, 0.26, { type: 'triangle', vol: 0.12, to: 110, delay: 0.05 }); },
    // A combo: a bell that rises with the count (two semitones a step), as high as an ear still finds pleasant.
    combo: o => {
      const n = Math.max(2, (o && o.n) || 2), f = Math.min(1568, 523 * Math.pow(2, (n - 2) / 6));
      tone(f, 0.12, { type: 'triangle', vol: 0.12 }); tone(f * 1.5, 0.2, { type: 'triangle', vol: 0.08, delay: 0.06 });
    },
    // A master's fall: a longer fanfare, rising to a held chord.
    'master-fall': () => {
      [392, 523, 659, 784].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.14, delay: i * 0.09 }));
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.7, { type: 'triangle', vol: 0.09, delay: 0.38 + i * 0.02 }));
    },
    // A flawless win: a bright, quick shimmer.
    flawless: () => { [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.18, { type: 'sine', vol: 0.07, delay: i * 0.06 })); },
    // The fight's end: a heavy book shut.
    'fight-end': () => { noise(0.09, { cut: 600, vol: 0.22 }); tone(110, 0.22, { type: 'sine', vol: 0.22, to: 65 }); },

    /* Significance (owner, 7 Dec 2026; js/ui.js, "Significance"): an ability's name as it acts, a rank stepping in a
     * clash, an extra action given, and the rare feats. Quieter still; each under half a second but the feats. */
    // An ability or a relic acts: a soft chime (minor), two brass notes (major), a shimmer over a low note (rare).
    ability: () => { tone(784, 0.1, { type: 'sine', vol: 0.06 }); tone(1175, 0.14, { type: 'sine', vol: 0.045, delay: 0.04 }); },
    'ability-major': () => { tone(523, 0.1, { type: 'triangle', vol: 0.09 }); tone(784, 0.18, { type: 'triangle', vol: 0.08, delay: 0.06 }); },
    'ability-rare': () => { [659, 988, 1319].forEach((f, i) => tone(f, 0.2, { type: 'sine', vol: 0.055, delay: i * 0.05 })); tone(196, 0.36, { type: 'triangle', vol: 0.08 }); },
    // A rank steps up in a clash (a tick that climbs with each step, o.n), or down.
    'rank-up': o => { const f = Math.min(1397, 440 * Math.pow(2, (((o && o.n) || 1) - 1) / 4)); tone(f, 0.08, { vol: 0.05, to: f * 1.12 }); },
    'rank-down': () => { tone(392, 0.12, { type: 'triangle', vol: 0.07, to: 294 }); },
    // A tag in the clash that decides it (Ironclad, a tie won, the strike): a struck plate.
    verdict: () => { tone(330, 0.05, { vol: 0.07 }); tone(659, 0.16, { type: 'triangle', vol: 0.07, delay: 0.03 }); },
    // An extra action given: a short bugle call.
    extra: () => { [392, 523, 659].forEach((f, i) => tone(f, i === 2 ? 0.2 : 0.08, { type: 'triangle', vol: 0.08, delay: i * 0.07 })); },
    // The feats: an assassination (a blade's whisper and a fall), a heroic defence (a held brass chord), the fallen
    // risen (a rising, unquiet organ), a win against the odds (a climbing call), two or more at a stroke (two heavy blows).
    'feat-assassin': () => { noise(0.06, { cut: 4200, vol: 0.1 }); tone(1760, 0.24, { type: 'sine', vol: 0.06, to: 880 }); tone(110, 0.32, { type: 'triangle', vol: 0.12, delay: 0.08, to: 82 }); },
    'feat-heroic': () => { [196, 247, 294].forEach(f => tone(f, 0.55, { type: 'sawtooth', vol: 0.035 })); [392, 494, 587].forEach((f, i) => tone(f, 0.5, { type: 'triangle', vol: 0.06, delay: 0.06 + i * 0.03 })); },
    'feat-risen': () => { tone(220, 0.6, { type: 'sine', vol: 0.08, to: 440 }); tone(223, 0.6, { type: 'sine', vol: 0.06, to: 446 }); tone(659, 0.45, { type: 'triangle', vol: 0.045, delay: 0.2 }); },
    'feat-odds': () => { [392, 494, 587, 784].forEach((f, i) => tone(f, i === 3 ? 0.3 : 0.1, { type: 'triangle', vol: 0.08, delay: i * 0.06 })); },
    'feat-stroke': () => { noise(0.1, { cut: 700, vol: 0.16 }); noise(0.1, { cut: 600, vol: 0.14, delay: 0.13 }); tone(98, 0.34, { type: 'sine', vol: 0.16, to: 65, delay: 0.02 }); },
  };
  // How long each sound rings (s), for the voices below; a sound not listed counts as 0.3 s.
  const LEN = { tick: 0.05, select: 0.07, move: 0.1, reveal: 0.5, win: 0.22, lose: 0.3, trade: 0.35, boom: 0.7, gaze: 0.6, lantern: 0.5,
    sanity: 0.8, ambush: 0.4, victory: 0.66, defeat: 0.88, coin: 0.17, shuffle: 0.4,
    upset: 0.23, 'blood-yours': 0.25, 'blood-theirs': 0.24, support: 0.24, probe: 0.16, swap: 0.14, decline: 0.21,
    'pressure-1': 0.22, 'pressure-2': 0.33, 'pressure-3': 0.41, 'pressure-4': 0.5, manuscript: 0.45, shelves: 0.3,
    'breach-yours': 0.32, 'breach-theirs': 0.32, 'breaking-near': 0.31, combo: 0.26, 'master-fall': 1.15, flawless: 0.36, 'fight-end': 0.22,
    ability: 0.18, 'ability-major': 0.24, 'ability-rare': 0.36, 'rank-up': 0.08, 'rank-down': 0.12, verdict: 0.19, extra: 0.34,
    'feat-assassin': 0.4, 'feat-heroic': 0.62, 'feat-risen': 0.65, 'feat-odds': 0.48, 'feat-stroke': 0.36 };
  // Never more than three sounds at once: a fourth is dropped, and one already ringing is not started again (merged),
  // unless it is asked again on purpose (opt.again: a chain's count, a rank's steps, each a beat after the last).
  // A lead sound (a fight's fanfare) is not dropped: the voice that began first, not itself a lead, is hushed for it.
  const VOICES = 3;
  let voices = [];
  function hush(v) {
    if (!v.bus) return;
    try { const t = ctx.currentTime; v.bus.gain.setValueAtTime(v.bus.gain.value, t); v.bus.gain.linearRampToValueAtTime(0, t + 0.03); } catch (e) { /* ignore */ }
  }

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

  // Pause the loop: a mute keeps its place, leaving the menus rewinds it.
  function stopMenu(rewind) {
    if (!menuTrack) return;
    menuTrack.pause();
    if (rewind) { try { menuTrack.currentTime = 0; } catch (e) { /* ignore */ } }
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
    // opt: what a sound takes (combo: { n }; lead: a fanfare, never dropped for want of a voice). Returns whether it
    // played.
    play(name, opt) {
      if (this.muted || !SOUNDS[name]) return false;
      if (!ensure()) return false;
      const now = ctx.currentTime, lead = !!(opt && opt.lead);
      voices = voices.filter(v => v.end > now);
      if (voices.some(v => v.name === name) && !(opt && opt.again)) return false;
      if (voices.length >= VOICES) {
        const i = lead ? voices.findIndex(v => !v.lead) : -1;
        if (i < 0) return false;
        hush(voices[i]);
        voices.splice(i, 1);
      }
      const v = { name, lead, end: now + (LEN[name] || 0.3), bus: null };
      try { v.bus = ctx.createGain(); v.bus.connect(master); } catch (e) { v.bus = null; }
      voices.push(v);
      bus = v.bus;
      try { SOUNDS[name](opt); } catch (e) { /* ignore */ } finally { bus = null; }
      return true;
    },
    // The sounds ringing now (names, the first begun first): for tests and tools.
    ringing() { const now = ctx ? ctx.currentTime : 0; return voices.filter(v => v.end > now).map(v => v.name); },
    // The sounds there are, and how long each rings (s): for tests and tools.
    names: () => Object.keys(SOUNDS),
    length: name => LEN[name] || 0.3,
    unlock() { ensure(); tryMenu(this); },
    // on: the player is in the menus (the title, its dialogs, the expedition picker), not in a descent.
    setMenu(on) {
      const was = this.menuOn;
      this.menuOn = !!on;
      if (!on) stopMenu(was);
      else tryMenu(this);
    },
    // The menu loop's volume (0 to 1): for tests and tools.
    menuVolume: () => MENU_VOL,
  };
})(typeof self !== 'undefined' ? self : this);
