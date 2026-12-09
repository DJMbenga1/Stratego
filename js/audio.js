/* None of Us May Wake: the game's sound. FD.Audio.play(name, opt); FD.Audio.muted = true|false;
 * FD.Audio.setMenu(true|false); FD.Audio.music(floor, level); FD.Audio.musicOn = true|false. Starts on the first user
 * gesture.
 * The menu loop plays on the title, its dialogs and the expedition picker without a break, and stops only when a descent
 * (or a single fight) begins; it starts from its beginning the next time the menus are reached.
 * The sound library (js/sound/, made and chosen in the Sound Lab, owner, 8 Dec 2026): a name that is one of its sounds
 * (Lab.sounds: 'clash-win', 'sting-fight', ...) plays the version the owner chose (js/sound/picks.js); one chosen as
 * silence plays nothing; one not chosen yet plays the game's older sound it replaces (its `now`), if it has one. The
 * floor music is the library's too (one theme a floor, its level rising from the map to a fight to a master's fight),
 * unless js/sound/music-files.js names a recording for the floor.
 * The older sounds below (a tiny synth) stay for any name the library does not have. At most three of them ring at once;
 * a fight's fanfare (opt.lead) takes the voice that began first when all three are ringing, so it is never the one
 * dropped. */
(function (root) {
  'use strict';
  const FD = root.FD = root.FD || {};
  let ctx = null, master = null;
  let libOut = null, musicOut = null, sfxKit = null;   // the library's sounds and music (js/sound/), on their own chain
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

  /* ---------- The sound library (js/sound/) ---------- */
  const Lab = () => root.Lab || null;
  // The library's sounds play at the level they were made at in the Sound Lab (matched there to the older sounds and the
  // menu loop), through a limiter that should rarely act; the older sounds keep their own master gain.
  function ensureLib() {
    if (!ensure() || !Lab()) return null;
    if (libOut) return ctx;
    try {
      libOut = ctx.createDynamicsCompressor();
      libOut.threshold.value = -3; libOut.knee.value = 2; libOut.ratio.value = 12; libOut.attack.value = 0.002; libOut.release.value = 0.12;
      libOut.connect(ctx.destination);
      musicOut = ctx.createGain(); musicOut.gain.value = 1; musicOut.connect(libOut);
      const fx = ctx.createGain(); fx.gain.value = 1; fx.connect(libOut);
      sfxKit = Lab().kit(ctx, fx);
    } catch (e) { libOut = null; return null; }
    return ctx;
  }
  let byId = null;
  const libSound = id => {
    const L = Lab();
    if (!L) return null;
    if (!byId || byId.n !== L.sounds.length) { byId = { n: L.sounds.length, map: {} }; L.sounds.forEach(x => { byId.map[x.id] = x; }); }
    return byId.map[id] || null;
  };
  // The version the owner chose for a sound: 'A', 'B' or 'C'; 'silence'; or null, not chosen yet.
  function chosen(id) {
    const L = Lab(), p = L && L.PICKS && L.PICKS[id];
    if (!p) return null;
    if (p.pick === 'silence') return 'silence';
    return /^[A-C]$/.test(p.pick) ? p.pick : null;
  }
  // The library's voices: a sound already ringing is not begun again (unless opt.again), and no more than eight ring.
  const LIB_VOICES = 8;
  let libVoices = [];
  function playLib(self, s, v, opt) {
    if (!ensureLib()) return false;
    const now = ctx.currentTime;
    libVoices = libVoices.filter(x => x.end > now);
    if (libVoices.some(x => x.id === s.id) && !(opt && opt.again)) return false;
    if (libVoices.length >= LIB_VOICES && !(opt && opt.lead) && s.group !== 'stings') return false;
    const len = s.len || 1;
    libVoices.push({ id: s.id, end: now + Math.min(len, 1.5) });
    // A sting lowers the floor music while it plays, and lets it back after.
    if (s.group === 'stings' && musicOut) {
      const g = musicOut.gain;
      try { g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0.4, now + 0.25); g.setTargetAtTime(1, now + len * 0.8, 0.8); } catch (e) { /* ignore */ }
    }
    try { s.variants[v](sfxKit, now + 0.01, opt || {}); } catch (e) { return false; }
    return true;
  }

  /* ---------- The floor music ---------- */
  // The floor wanted (1 to 6, or null) and its level (0 the map and its rooms, 1 a fight, 2 a master's fight).
  const want = { floor: null, level: 0 };
  let playing = null;   // { floor, kind: 'synth', player } or { floor, kind: 'file', ... }
  const MUSIC_FADE = 1.5;

  /* ---------- The music breathes (owner, 8 Dec 2026) ----------
   * "The music in battles/map drones a bit too much, I wonder if there is a way to make it fade away and come back
   * quietly, or respond to moments of action." Both:
   * - A floor's theme plays for a while (BREATH.play), fades away (BREATH.out) and rests in silence (BREATH.rest), then
   *   comes back quietly (to BREATH.quiet over BREATH.back) and rises to its full level over BREATH.rise.
   * - In a fight the action has a heat: a clash, a fall, a master waking warm it (STIR), and it cools by half every
   *   BREATH.heatHalf seconds. The fight's drums (its Fight layer, and a master's Master layer) follow it: at their bed
   *   (BREATH.bed) in a quiet stretch, full at the height of the action. A busy fight keeps its music past its time; a
   *   clash in a rest brings it back at once (over BREATH.wake), and so does a fight beginning.
   * Numbers to tune by ear are all here. */
  const BREATH = {
    play: [80, 130],   // seconds a theme plays before it rests
    out: 12,           // seconds it takes to fade away
    rest: [25, 50],    // seconds of silence
    back: 15,          // seconds to come back to `quiet`
    quiet: 0.6,        // the level it comes back at
    rise: 45,          // seconds from `quiet` to full
    wake: 4,           // seconds to come back when the action calls it (a clash in a rest, a fight beginning)
    heatHalf: 25,      // seconds for the action's heat to halve
    hold: 0.35,        // a fight this warm keeps its music past its time (15 s at a time)
    call: 0.3,         // a rest this warm ends at once
    bed: { fight: 0.3, master: 0.5 },   // the fight's and a master's layers in a quiet stretch (1 at the height)
  };
  // How much each moment warms the action (0 to 1, the heat never above 1).
  const STIR = { move: 0.04, action: 0.12, reveal: 0.1, clash: 0.35, fall: 0.15, wake: 1, start: 0.5 };
  const mood = { phase: 'play', until: 0, heat: 0, t: 0, timer: null };
  const secsNow = () => (root.performance ? root.performance.now() : Date.now()) / 1000;
  const between = ([a, b]) => a + Math.random() * (b - a);
  // Move an audio parameter to a value from where it is now, the time constant tc (s); after, if given, on to `then`.
  function glide(param, to, tc, then) {
    if (!ctx || !param) return;
    const now = ctx.currentTime;
    try {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
      param.setTargetAtTime(to, now, Math.max(0.01, tc));
      if (then) param.setTargetAtTime(then.to, now + then.at, Math.max(0.01, then.tc));
    } catch (e) { /* ignore */ }
  }
  // The theme comes back: quietly over `secs`, then up to full over BREATH.rise; a new stretch of play begins.
  function comeBack(secs) {
    mood.phase = 'play';
    mood.until = secsNow() + between(BREATH.play);
    if (playing) playing.presence(BREATH.quiet, secs, BREATH.rise);
  }
  // A new theme (a floor, or the music turned on): it plays from the start, warm if it starts in a fight.
  function freshMood(level) {
    mood.phase = 'play'; mood.t = secsNow(); mood.until = mood.t + between(BREATH.play);
    mood.heat = level > 0 ? STIR.start : 0;
  }
  // Once a second while a theme plays: the heat cools, the layers follow it, and the theme rests and comes back.
  function breathe() {
    if (!playing) return;
    const t = secsNow(), dt = Math.max(0, t - (mood.t || t));
    mood.t = t;
    mood.heat *= Math.pow(0.5, dt / BREATH.heatHalf);
    if (mood.phase === 'play' && t >= mood.until) {
      if (playing.level > 0 && mood.heat >= BREATH.hold) mood.until = t + 15;
      else { mood.phase = 'rest'; mood.until = t + BREATH.out + between(BREATH.rest); playing.presence(0, BREATH.out); }
    } else if (mood.phase === 'rest' && t >= mood.until) comeBack(BREATH.back);
    playing.mix(mood.heat, 2);
  }
  function breathing() {
    if (mood.timer || typeof setInterval !== 'function') return;
    mood.timer = setInterval(breathe, 1000);
  }
  // A floor's recording, if js/sound/music-files.js names one: { files: [map, fight, master] (a level with none plays the
  // one below it), stems, volume }.
  function recordingFor(floor) {
    const F = FD.MUSIC_FILES || {}, spec = F['floor' + floor];
    if (!spec) return null;
    const o = typeof spec === 'string' ? { map: spec } : spec;
    if (!o.map && !o.fight && !o.master) return null;
    const files = [o.map, o.fight, o.master];
    for (let i = 1; i < 3; i++) if (!files[i]) files[i] = files[i - 1];
    for (let i = 1; i >= 0; i--) if (!files[i]) files[i] = files[i + 1];
    const volume = Math.max(0, Math.min(1, o.volume != null ? o.volume : F.volume != null ? F.volume : MENU_VOL));
    return { files, stems: !!o.stems, volume };
  }
  // Recordings fade by their elements' volume (a step every 50 ms), so a file needs no more than the menu loop does.
  function fadeEl(el, to, secs, then) {
    clearInterval(el.__fade);
    const from = el.volume, steps = Math.max(1, Math.round(secs * 20));
    let k = 0;
    el.__fade = setInterval(() => {
      k++;
      try { el.volume = Math.max(0, Math.min(1, from + (to - from) * k / steps)); } catch (e) { /* ignore */ }
      if (k >= steps) { clearInterval(el.__fade); if (then) then(); }
    }, 50);
  }
  function newEl(src) {
    try { const el = new Audio(src); el.loop = true; el.preload = 'auto'; el.volume = 0; return el; } catch (e) { return null; }
  }
  const playEl = el => { if (!el) return; const p = el.play(); if (p && typeof p.catch === 'function') p.catch(() => {}); };
  function startRecording(floor, rec, level) {
    const it = { floor, kind: 'file', rec, level, els: {}, heat: mood.heat, curve: null };
    // The breath as a curve in time (an element's volume is stepped, not scheduled): from `from` to `to` over `dur`
    // seconds from t0, then on to full over `rise`, when given. Read at any moment by presAt.
    const presAt = t => {
      const c = it.curve;
      if (!c) return 1;
      if (t < c.t0 + c.dur) return c.from + (c.to - c.from) * Math.max(0, t - c.t0) / c.dur;
      if (!c.rise) return c.to;
      const u = t - c.t0 - c.dur;
      return u >= c.rise ? 1 : c.to + (1 - c.to) * u / c.rise;
    };
    Object.defineProperty(it, 'pres', { get: () => presAt(secsNow()) });
    // An element's volume at time t: the presence over all; a fight's and a master's own stem follow the heat.
    const volAt = (src, t) => {
      const p = presAt(t);
      if (!rec.stems) return rec.volume * p;
      const i = rec.files.indexOf(src);
      if (i > it.level) return 0;
      const bed = i === 2 ? BREATH.bed.master : i === 1 ? BREATH.bed.fight : 1;
      return rec.volume * p * (bed + (1 - bed) * it.heat);
    };
    // Each element toward its volume `secs` from now (the stems all; one file, the one playing).
    it.mix = (heat, secs) => {
      it.heat = heat;
      const t = secsNow() + secs;
      if (rec.stems) { for (const src in it.els) if (it.els[src]) fadeEl(it.els[src], volAt(src, t), secs); }
      else { const el = it.src && it.els[it.src]; if (el) fadeEl(el, volAt(it.src, t), secs); }
    };
    it.presence = (p, secs, rise) => {
      it.curve = { from: it.pres, to: p, t0: secsNow(), dur: Math.max(0.05, secs), rise: rise || 0 };
      it.mix(it.heat, 1);
    };
    if (rec.stems) {
      // Stems: every level's file plays from the start together; a level fades its own in and the ones above it out.
      [...new Set(rec.files)].forEach(src => { it.els[src] = newEl(src); playEl(it.els[src]); });
      it.setLevel = (lv, secs) => {
        it.level = lv;
        for (const src in it.els) if (it.els[src]) fadeEl(it.els[src], volAt(src, secsNow() + secs), secs);
      };
    } else {
      // One file at a time: a level with a file of its own crossfades to it from its beginning.
      it.setLevel = (lv, secs) => {
        it.level = lv;
        const src = rec.files[lv];
        if (it.src === src) return;
        const old = it.src && it.els[it.src];
        if (old) fadeEl(old, 0, secs, () => old.pause());
        it.src = src;
        const el = it.els[src] || (it.els[src] = newEl(src));
        if (!el) return;
        if (el.paused) { try { el.currentTime = 0; } catch (e) { /* ignore */ } playEl(el); }
        fadeEl(el, volAt(src, secsNow() + secs), secs);
      };
    }
    it.setLevel(level, MUSIC_FADE);
    it.stop = () => { for (const src in it.els) { const el = it.els[src]; if (el) fadeEl(el, 0, MUSIC_FADE, () => el.pause()); } };
    return it;
  }
  function startSynth(floor, level) {
    const L = Lab(), track = L && L.tracks.find(t => t.floor === floor);
    if (!track || !ensureLib()) return null;
    const g = ctx.createGain(), breath = ctx.createGain();
    g.gain.value = 0;
    breath.gain.value = 1;   // the breath (BREATH): the theme's presence, apart from its own fades
    g.connect(breath); breath.connect(musicOut);
    g.gain.setTargetAtTime(1, ctx.currentTime, MUSIC_FADE / 3);
    const player = L.Player(ctx, g, track, { level, seed: (Math.random() * 1e9) | 0 }).start();
    const it = {
      floor, kind: 'synth', player, level, breath,
      // The fight's and a master's layers on the heat (the map's always whole); secs, the time to get there.
      mix(heat, secs) {
        const lay = player.L, lv = it.level;
        glide(lay.fight && lay.fight.gain.gain, lv >= 1 ? BREATH.bed.fight + (1 - BREATH.bed.fight) * heat : 0, secs / 3);
        glide(lay.master && lay.master.gain.gain, lv >= 2 ? BREATH.bed.master + (1 - BREATH.bed.master) * heat : 0, secs / 3);
      },
      presence(p, secs, rise) { glide(breath.gain, p, secs / 3, rise ? { to: 1, at: secs, tc: rise / 3 } : null); },
      setLevel(lv, secs) { it.level = lv; player.setLevel(lv, secs / 3); it.mix(mood.heat, secs); },
      stop() { player.stop(MUSIC_FADE); setTimeout(() => { try { g.disconnect(); breath.disconnect(); } catch (e) { /* ignore */ } }, (MUSIC_FADE + 3) * 1000); },
    };
    it.mix(mood.heat, 0.1);
    return it;
  }
  // Bring what plays in line with what is wanted (the floor and level, the mute, the Music setting, the menus).
  function applyMusic(self) {
    const floor = self.muted || !self.musicOn || self.menuOn ? null : want.floor;
    if (playing && playing.floor !== floor) { playing.stop(); playing = null; }
    if (!floor) return;
    if (playing) {
      if (playing.level !== want.level) {
        // A fight beginning (a level risen) is a moment of action: it warms the music and calls it back from a rest.
        if (want.level > playing.level) { mood.heat = Math.max(mood.heat, STIR.start); if (mood.phase === 'rest') comeBack(BREATH.wake); }
        playing.setLevel(want.level, MUSIC_FADE);
      }
      return;
    }
    if (!ctx || ctx.state !== 'running') { ensure(); if (!ctx || ctx.state !== 'running') return; }   // until a gesture wakes the audio
    const rec = recordingFor(floor);
    freshMood(want.level);
    playing = rec ? startRecording(floor, rec, want.level) : startSynth(floor, want.level);
    if (playing) breathing();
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
    musicOn: true,
    // opt: what a sound takes (combo: { n }; lead: a fanfare, never dropped for want of a voice). Returns whether it
    // played. A name of the library's plays the version chosen for it (above).
    play(name, opt) {
      if (this.muted) return false;
      const s = libSound(name);
      if (s) {
        const v = chosen(name);
        if (v === 'silence') return false;
        if (v && s.variants[v]) return playLib(this, s, v, opt);
        if (!s.now || !SOUNDS[s.now]) return false;
        name = s.now;
      }
      if (!SOUNDS[name]) return false;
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
    // The older sounds there are, and how long each rings (s): for tests and tools.
    names: () => Object.keys(SOUNDS),
    length: name => LEN[name] || 0.3,
    // The library's sounds (ids), and the version chosen for one ('A', 'B', 'C', 'silence' or null): for tests and tools.
    libraryNames: () => (Lab() ? Lab().sounds.map(x => x.id) : []),
    chosen,
    unlock() {
      ensure();
      tryMenu(this);
      if (ctx && ctx.state !== 'running') ctx.resume().then(() => applyMusic(this)).catch(() => {});
      else applyMusic(this);
    },
    // on: the player is in the menus (the title, its dialogs, the expedition picker), not in a descent.
    setMenu(on) {
      const was = this.menuOn;
      this.menuOn = !!on;
      if (!on) stopMenu(was);
      else tryMenu(this);
      applyMusic(this);
    },
    // The floor music: floor 1 to 6 (null for none) and its level, 0 the map and its rooms, 1 a fight, 2 a master's
    // fight. The same floor at another level changes the level (a fade); another floor fades one theme into the next.
    // It waits for a gesture to wake the audio, for the menus to be left, for the mute and the Music setting.
    music(floor, level) {
      want.floor = floor >= 1 ? floor | 0 : null;
      want.level = Math.max(0, Math.min(2, level | 0));
      applyMusic(this);
    },
    // A moment of action in a fight (STIR: 'move', 'action', 'reveal', 'clash', 'fall', 'wake'): it warms the heat the
    // fight's drums follow, and a warm enough moment calls the music back from a rest.
    stir(kind) {
      const n = typeof kind === 'number' ? kind : STIR[kind] || 0;
      if (!n || !playing) return;
      mood.heat = Math.min(1, mood.heat + n);
      if (mood.phase === 'rest' && mood.heat >= BREATH.call && playing.level > 0) comeBack(BREATH.wake);
      playing.mix(mood.heat, kind === 'wake' ? 1 : 2);
    },
    // The breath's numbers (BREATH), to tune by ear and for tests, and one breath taken now (for tests).
    breath: BREATH,
    breathe,
    // Apply the mute or the Music setting at once (the settings call it after changing either).
    refresh() { if (this.muted) stopMenu(); else tryMenu(this); applyMusic(this); },
    // What the floor music is doing: for tests and tools.
    musicState: () => ({ want: Object.assign({}, want), floor: playing ? playing.floor : null, level: playing ? playing.level : null, kind: playing ? playing.kind : null,
      phase: playing ? mood.phase : null, heat: playing ? Math.round(mood.heat * 1000) / 1000 : 0,
      presence: playing && playing.breath ? Math.round(playing.breath.gain.value * 1000) / 1000 : playing ? playing.pres : null,
      layers: playing && playing.player ? { fight: playing.player.L.fight.gain.gain.value, master: playing.player.L.master.gain.gain.value } : null }),
    // A floor's recording as js/sound/music-files.js names it ({ files: [map, fight, master], stems, volume }), or null.
    recordingFor,
    // The menu loop's volume (0 to 1): for tests and tools.
    menuVolume: () => MENU_VOL,
  };
})(typeof self !== 'undefined' ? self : this);
