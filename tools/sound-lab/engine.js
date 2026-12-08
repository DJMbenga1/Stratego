/* Sound Lab engine: instruments, rooms (reverb), a step sequencer, a loudness meter, and the registries the floor music
 * (music.js) and the proposed effects (sfx-*.js) fill. A prototype for listening before anything goes into the game:
 * nothing here is loaded by index.html at the repository's root.
 *
 * Every instrument takes an explicit start time and a destination, so one recipe plays live or renders offline
 * (Lab.render, used by measure.js). Instruments are bound to a kit: Lab.kit(ctx, dest) gives one; kit.sub() gives a
 * kit on its own gain (a music layer), with rooms of its own so a layer's reverb fades with the layer.
 *
 * Common options of an instrument (o): vol (peak, 0 to 1), pan (-1 to 1), verb (a room: 'room', 'hall', 'chapel',
 * 'salt', 'engine', 'vault'), wet (send to that room, 0 to 1), dest (another node), attack, release (s). */
(function (root) {
  'use strict';
  const Lab = root.Lab = root.Lab || {};
  Lab.tracks = [];   // floor music (Lab.track)
  Lab.sounds = [];   // effects and stings (Lab.sound)
  // The groups the effects are shown in, in order.
  Lab.GROUPS = [
    { id: 'stings', name: 'Stings', blurb: 'Short pieces of music at the turning points of a descent.' },
    { id: 'interface', name: 'Interface', blurb: 'Buttons, dialogs, pages, the expedition wheel, settings.' },
    { id: 'map', name: 'The map and its rooms', blurb: 'Travelling the floor and entering each kind of room.' },
    { id: 'arrange', name: 'Arrange and deploy', blurb: 'Setting the lineup and the board before a fight.' },
    { id: 'board', name: 'The board', blurb: 'Choosing and moving pieces, turns, the horrors thinking.' },
    { id: 'clash', name: 'The clash', blurb: 'Attacks and their outcomes, each rule of the clash its own sound.' },
    { id: 'knowing', name: 'Finding out', blurb: 'Reveals, the Probe, disguises, the Eyes in the Wall.' },
    { id: 'conditions', name: 'Conditions and objectives', blurb: 'Pressure, the Manuscript, the Shelves, the Breach, the Breaking.' },
    { id: 'expeditions', name: 'The expeditions', blurb: 'Each expedition’s doctrine and signature, in its own voice.' },
    { id: 'sanity', name: 'Sanity and the mind', blurb: 'Losing and paying sanity, Lucid and Shaken, rout.' },
    { id: 'growth', name: 'Spoils and growth', blurb: 'Silver, relics by rarity, abilities, ranks, recruits.' },
    { id: 'occult', name: 'The occult', blurb: 'Mutations, rites, pacts, the Reading Room, boons.' },
    { id: 'horrors', name: 'The horrors and their masters', blurb: 'The horrors’ voices, each master’s waking and twists.' },
  ];

  /* ---------- Pitch and chance ---------- */
  const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  Lab.hz = m => 440 * Math.pow(2, (m - 69) / 12);                       // MIDI note to Hz
  Lab.midi = s => {                                                      // 'C#4' to MIDI
    const m = /^([A-G])([#b]?)(-?\d)$/.exec(s);
    if (!m) throw new Error('bad note ' + s);
    return 12 * (+m[3] + 1) + LETTER[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  };
  Lab.note = s => Lab.hz(Lab.midi(s));
  Lab.SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
    phrygian: [0, 1, 3, 5, 7, 8, 10], locrian: [0, 1, 3, 5, 6, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11],
    whole: [0, 2, 4, 6, 8, 10], pent: [0, 3, 5, 7, 10],
  };
  // The MIDI note of a scale degree (0 = the root; negative and past the octave allowed).
  Lab.deg = (rootMidi, scale, d) => {
    const s = Lab.SCALES[scale] || scale, n = s.length, o = Math.floor(d / n);
    return rootMidi + 12 * o + s[((d % n) + n) % n];
  };
  // A seeded random source (mulberry32): music varies from loop to loop yet renders the same for a seed.
  Lab.rng = seed => {
    let a = seed >>> 0;
    const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.pick = arr => arr[Math.floor(f() * arr.length)];
    f.chance = p => f() < p;
    f.range = (lo, hi) => lo + (hi - lo) * f();
    return f;
  };

  /* The Congregation's hymn (README: "Long, long, the water at the stair, / And short the step we take, / And fall, and
   * fall, and fall asleep, / That none of us may wake."): an original tune in common metre, the descent's leitmotif.
   * Semitones from the tonic of a minor key, and beats; four lines of eight beats, 32 in all. Line 2 ends open (on the
   * 2nd), line 4 closes through the leading tone. */
  Lab.HYMN = [
    [7, 1], [7, 1], [5, 1], [3, 1], [5, 1], [7, 1], [3, 1], [2, 1],       // Long, long, the water at the stair,
    [0, 1], [3, 1], [5, 1], [7, 1], [5, 2], [2, 2],                       // And short the step we take,
    [7, 1], [8, 1], [7, 1], [5, 1], [3, 1], [2, 1], [3, 1], [0, 1],       // And fall, and fall, and fall asleep,
    [0, 1], [3, 1], [2, 1], [0, 1], [-1, 2], [0, 2],                      // That none of us may wake.
  ];
  // The hymn's chords under each pair of beats (root semitones from the tonic, minor key), 16 in all.
  Lab.HYMN_CHORDS = [0, 0, 8, 3, 5, 0, 7, 7, 0, 8, 5, 7, 0, 5, 7, 0];

  /* ---------- Rooms ---------- */
  // name: [seconds, decay power (higher dies faster), brightness (0 dark to 1 bright), pre-delay s]
  const ROOMS = {
    room: [1.1, 3.2, 0.45, 0.005], hall: [2.8, 2.6, 0.5, 0.015], chapel: [6.5, 2.0, 0.4, 0.03],
    salt: [4.2, 2.4, 0.85, 0.02], engine: [2.2, 2.8, 0.3, 0.01], vault: [10, 1.6, 0.2, 0.05],
  };
  const irCache = new WeakMap(), noiseCache = new WeakMap(), pluckCache = new WeakMap();
  function impulse(ctx, name) {
    let byName = irCache.get(ctx);
    if (!byName) irCache.set(ctx, byName = {});
    if (byName[name]) return byName[name];
    const [secs, power, bright, pre] = ROOMS[name] || ROOMS.room;
    const sr = ctx.sampleRate, len = Math.floor(sr * (secs + pre)), buf = ctx.createBuffer(2, len, sr);
    const rnd = Lab.rng(name.length * 7919 + 13), skip = Math.floor(pre * sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = skip; i < len; i++) {
        const x = (i - skip) / (len - skip), env = Math.pow(1 - x, power);
        // A one-pole low-pass that closes as the tail goes on: a darker room loses its highs faster.
        const a = 0.05 + 0.9 * bright * (1 - x * 0.8);
        lp += a * ((rnd() * 2 - 1) - lp);
        d[i] = lp * env;
      }
    }
    return (byName[name] = buf);
  }
  function whiteNoise(ctx) {
    let b = noiseCache.get(ctx);
    if (b) return b;
    const len = ctx.sampleRate * 3, rnd = Lab.rng(99);
    b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = rnd() * 2 - 1;
    noiseCache.set(ctx, b);
    return b;
  }

  /* ---------- The kit ---------- */
  Lab.kit = function (ctx, dest) {
    const k = { ctx, dest, rooms: {} };
    const wetIn = name => {
      if (k.rooms[name]) return k.rooms[name];
      const conv = ctx.createConvolver();
      conv.buffer = impulse(ctx, name);
      conv.connect(k.dest);
      return (k.rooms[name] = conv);
    };
    k.room = wetIn;
    // A kit on its own gain into this one (a music layer): its rooms are its own.
    k.sub = (gain) => {
      const g = ctx.createGain();
      g.gain.value = gain == null ? 1 : gain;
      g.connect(k.dest);
      const s = Lab.kit(ctx, g);
      s.gain = g;
      return s;
    };
    // Send a voice out: pan, then dry to the destination and wet to a room.
    function route(node, o) {
      let n = node;
      if (o.pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); n.connect(p); n = p; }
      n.connect(o.dest || k.dest);
      if (o.verb && o.wet) { const s = ctx.createGain(); s.gain.value = o.wet; n.connect(s); s.connect(wetIn(o.verb)); }
      return n;
    }
    k.route = route;
    // An envelope on a gain: attack, then either a percussive fall (exp, the default) or a hold and a release (o.hold).
    function env(param, t, dur, o) {
      const vol = o.vol == null ? 0.3 : o.vol, a = o.attack == null ? 0.004 : o.attack;
      // Silent from now, not only from t: a gain is 1 until its first event, and a source started a sample early
      // (t built by adding steps) would pass that sample at full volume.
      param.value = 0.0001;
      param.setValueAtTime(0.0001, t);
      if (a > 0.02) param.linearRampToValueAtTime(vol, t + a);
      else param.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + Math.max(a, 0.001));
      if (o.hold) {
        const r = Math.min(o.release == null ? 0.3 : o.release, Math.max(0.01, dur - a));
        param.setValueAtTime(vol, Math.max(t + a, t + dur - r));
        param.linearRampToValueAtTime(0.0001, t + dur);
      } else {
        param.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, a + 0.01));
      }
    }
    k.env = env;
    const end = (src, t) => { try { src.stop(t + 0.05); } catch (e) { /* ignore */ } };

    // A plain oscillator. o.type, o.to (glide to Hz by the end, or o.glide s), o.detune (cents), o.vib { rate, depth
    // cents, delay }, o.cutoff (a low-pass), o.q.
    k.tone = (f, t, dur, o) => {
      o = o || {};
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(f, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || dur));
      if (o.detune) osc.detune.value = o.detune;
      if (o.vib) {
        const lfo = ctx.createOscillator(), lg = ctx.createGain();
        lfo.frequency.value = o.vib.rate || 5;
        lg.gain.setValueAtTime(0, t);
        lg.gain.linearRampToValueAtTime(o.vib.depth || 8, t + (o.vib.delay || 0.2));
        lfo.connect(lg); lg.connect(osc.detune);
        lfo.start(t); end(lfo, t + dur);
      }
      let n = osc;
      if (o.cutoff) { const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = o.cutoff; f2.Q.value = o.q || 0.7; osc.connect(f2); n = f2; }
      n.connect(g);
      env(g.gain, t, dur, o);
      route(g, o);
      osc.start(t); end(osc, t + dur);
      return osc;
    };
    // Filtered noise. o.filter ('lowpass' | 'bandpass' | 'highpass'), o.freq, o.to (sweep), o.q.
    k.noise = (t, dur, o) => {
      o = o || {};
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = whiteNoise(ctx); src.loop = true;
      f.type = o.filter || 'lowpass';
      f.frequency.setValueAtTime(o.freq || 1200, t);
      if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || dur));
      f.Q.value = o.q == null ? 0.7 : o.q;
      src.connect(f); f.connect(g);
      env(g.gain, t, dur, o);
      route(g, o);
      src.start(t, (o.seed == null ? Math.random() : o.seed) * 2); end(src, t + dur);
      return f;
    };
    // A plucked string (Karplus-Strong), cached. o.decay (s), o.bright (0 to 1: the pick's brightness), o.damp
    // (0.990 to 0.9995: how long it rings).
    k.pluck = (f, t, o) => {
      o = o || {};
      const dur = o.decay || 1.6, bright = o.bright == null ? 0.6 : o.bright, damp = o.damp || 0.996;
      let byKey = pluckCache.get(ctx);
      if (!byKey) pluckCache.set(ctx, byKey = {});
      const key = [f.toFixed(2), dur, bright, damp].join('|');
      let buf = byKey[key];
      if (!buf) {
        const sr = ctx.sampleRate, len = Math.floor(sr * dur), N = Math.max(2, Math.round(sr / f));
        buf = ctx.createBuffer(1, len, sr);
        const d = buf.getChannelData(0), rnd = Lab.rng(Math.round(f * 100));
        let lp = 0;
        for (let i = 0; i < N && i < len; i++) { lp += (0.15 + 0.85 * bright) * ((rnd() * 2 - 1) - lp); d[i] = lp; }
        for (let i = N; i < len; i++) d[i] = damp * 0.5 * (d[i - N] + d[i - N - 1 < 0 ? 0 : i - N - 1]);
        let peak = 0;
        for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(d[i]));
        if (peak > 0) for (let i = 0; i < len; i++) d[i] /= peak;
        byKey[key] = buf;
      }
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = buf;
      g.gain.value = o.vol == null ? 0.3 : o.vol;
      src.connect(g);
      route(g, o);
      src.start(t);
      return src;
    };
    // A struck bell: inharmonic partials, the low ones ringing longest. o.decay (s), o.kind ('church' | 'hand' |
    // 'glass' | 'box': a music box's tine).
    const BELLS = {
      church: [[0.5, 0.5, 1], [1, 1, 0.8], [1.2, 0.45, 0.6], [1.5, 0.3, 0.45], [2, 0.5, 0.4], [2.5, 0.2, 0.25], [3, 0.18, 0.2], [4.2, 0.1, 0.12]],
      hand: [[1, 1, 1], [2.76, 0.4, 0.45], [5.4, 0.2, 0.2], [8.93, 0.1, 0.1]],
      glass: [[1, 1, 1], [2.32, 0.35, 0.7], [4.25, 0.2, 0.45], [6.63, 0.12, 0.3]],
      box: [[1, 1, 1], [3.9, 0.25, 0.25], [9.2, 0.08, 0.08]],
    };
    k.bell = (f, t, o) => {
      o = o || {};
      const dur = o.decay || 3, parts = BELLS[o.kind || 'church'], vol = o.vol == null ? 0.25 : o.vol;
      const g = ctx.createGain(); g.gain.value = 1;
      route(g, o);
      for (const [ratio, amp, life] of parts) {
        const fr = f * ratio;
        if (fr > ctx.sampleRate / 2.2) continue;
        const osc = ctx.createOscillator(), pg = ctx.createGain();
        osc.frequency.value = fr;
        osc.detune.value = (ratio * 37) % 7 - 3;   // a little beating, the same each strike
        pg.gain.value = 0.0001;
        pg.gain.setValueAtTime(0.0001, t);
        pg.gain.exponentialRampToValueAtTime(vol * amp, t + 0.003);
        pg.gain.exponentialRampToValueAtTime(0.0001, t + dur * life);
        osc.connect(pg); pg.connect(g);
        osc.start(t); end(osc, t + dur * life);
      }
      return g;
    };
    // A held pad: detuned saws (o.type) under one low-pass that opens over the attack. o.cutoff, o.detune (cents),
    // o.voices (per note, default 2), o.attack, o.release (default slow).
    k.pad = (freqs, t, dur, o) => {
      o = o || {};
      const lp = ctx.createBiquadFilter(), g = ctx.createGain();
      lp.type = 'lowpass'; lp.Q.value = o.q || 0.8;
      const cut = o.cutoff || 1200, a = o.attack == null ? 1.2 : o.attack;
      lp.frequency.setValueAtTime(cut * 0.4, t);
      lp.frequency.linearRampToValueAtTime(cut, t + a);
      lp.connect(g);
      env(g.gain, t, dur, Object.assign({ attack: a, release: 1.5, hold: true }, o, { attack: a }));
      route(g, o);
      const voices = o.voices || 2, det = o.detune == null ? 9 : o.detune, per = 1 / Math.sqrt(freqs.length * voices);
      for (const f of freqs) for (let v = 0; v < voices; v++) {
        const osc = ctx.createOscillator(), vg = ctx.createGain();
        osc.type = o.type || 'sawtooth';
        osc.frequency.value = f;
        osc.detune.value = voices === 1 ? 0 : -det + (2 * det * v) / (voices - 1);
        vg.gain.value = per;
        osc.connect(vg); vg.connect(lp);
        osc.start(t); end(osc, t + dur);
      }
      return lp;
    };
    // A pipe organ: drawbars (16', 8', 4', 2 2/3', 2') as sines, a breath of chiff at the start. o.stops: amplitudes.
    k.organ = (freqs, t, dur, o) => {
      o = o || {};
      const stops = o.stops || [0.45, 1, 0.5, 0.25, 0.2], ratios = [0.5, 1, 2, 3, 4];
      const g = ctx.createGain();
      env(g.gain, t, dur, Object.assign({ attack: 0.06, release: 0.4, hold: true }, o));
      route(g, o);
      const per = 1 / Math.sqrt(freqs.length) / 2.2;
      for (const f of freqs) {
        ratios.forEach((r, i) => {
          if (!stops[i] || f * r > ctx.sampleRate / 2.2) return;
          const osc = ctx.createOscillator(), sg = ctx.createGain();
          osc.frequency.value = f * r; osc.detune.value = (i % 2 ? 2 : -2);
          sg.gain.value = stops[i] * per;
          osc.connect(sg); sg.connect(g);
          osc.start(t); end(osc, t + dur);
        });
        if (o.chiff !== false) k.noise(t, 0.08, { filter: 'bandpass', freq: f * 3, q: 6, vol: (o.vol || 0.3) * 0.15, dest: g });
      }
      return g;
    };
    // Voices: saws through the formants of a vowel (o.vowel 'a' | 'e' | 'o' | 'u'), with a slow vibrato.
    const VOWELS = { a: [[800, 1], [1150, 0.5], [2900, 0.25]], e: [[400, 1], [1600, 0.35], [2700, 0.25]], o: [[450, 1], [800, 0.6], [2830, 0.15]], u: [[325, 1], [700, 0.3], [2530, 0.1]] };
    k.choir = (freqs, t, dur, o) => {
      o = o || {};
      const g = ctx.createGain(), sum = ctx.createGain();
      sum.gain.value = 1;
      env(g.gain, t, dur, Object.assign({ attack: 0.8, release: 1.2, hold: true }, o));
      for (const [ff, amp] of VOWELS[o.vowel || 'a']) {
        const bp = ctx.createBiquadFilter(), bg = ctx.createGain();
        bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = 9;
        bg.gain.value = amp * 4;
        sum.connect(bp); bp.connect(bg); bg.connect(g);
      }
      route(g, o);
      const per = 1 / Math.sqrt(freqs.length * 2);
      for (const f of freqs) for (let v = 0; v < 2; v++) {
        const osc = ctx.createOscillator(), vg = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
        osc.type = 'sawtooth'; osc.frequency.value = f; osc.detune.value = v ? 7 : -7;
        lfo.frequency.value = 4.6 + v * 0.7; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(14, t + 0.9);
        lfo.connect(lg); lg.connect(osc.detune);
        vg.gain.value = per;
        osc.connect(vg); vg.connect(sum);
        osc.start(t); lfo.start(t); end(osc, t + dur); end(lfo, t + dur);
      }
      return g;
    };
    // A drop of water: a sine that leaps up, short.
    k.drip = (t, o) => {
      o = o || {};
      const f = o.freq || 900;
      k.tone(f, t, 0.09, Object.assign({}, o, { to: f * 2.4, glide: 0.035, vol: o.vol == null ? 0.12 : o.vol }));
    };
    // A thump: a sine that falls (a kick, a heartbeat, a piston, a door). o.freq (where it lands), o.decay.
    k.thump = (t, o) => {
      o = o || {};
      const f = o.freq || 55, dur = o.decay || 0.35;
      k.tone(f * (o.punch || 2.6), t, dur, Object.assign({}, o, { to: f, glide: Math.min(0.06, dur / 3), vol: o.vol == null ? 0.5 : o.vol }));
    };
    // A click: a short, bright tick of noise (a latch, a key, a pawn on wood). o.freq.
    k.click = (t, o) => {
      o = o || {};
      k.noise(t, o.decay || 0.018, Object.assign({ filter: 'bandpass', freq: 3000, q: 2, vol: 0.2 }, o));
    };
    // Struck metal: inharmonic partials through a high-pass (a gear, an anvil, a chain link). o.freq, o.decay.
    k.metal = (t, o) => {
      o = o || {};
      const f = o.freq || 420, dur = o.decay || 0.5, vol = o.vol == null ? 0.18 : o.vol;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = f * 0.8;
      route(hp, o);
      [[1, 1, 1], [2.31, 0.7, 0.7], [3.87, 0.5, 0.45], [5.13, 0.35, 0.3], [7.2, 0.25, 0.2]].forEach(([r, a, l]) =>
        k.tone(f * r, t, dur * l, { type: r === 1 ? 'square' : 'sine', vol: vol * a, dest: hp }));
      k.noise(t, 0.02, { filter: 'highpass', freq: 3000, vol: vol * 0.6, dest: hp });
      return hp;
    };
    // Wind: noise through a band that wanders between o.lo and o.hi Hz.
    k.wind = (t, dur, o) => {
      o = o || {};
      const lo = o.lo || 250, hi = o.hi || 900, steps = Math.max(2, Math.round(dur / 1.5)), rnd = Lab.rng(o.seed || 7);
      const f = k.noise(t, dur, Object.assign({ filter: 'bandpass', freq: lo, q: o.q || 1.6, attack: Math.min(2, dur / 3), release: Math.min(2, dur / 3), hold: true, vol: 0.1 }, o));
      for (let i = 1; i <= steps; i++) f.frequency.linearRampToValueAtTime(lo + (hi - lo) * rnd(), t + (dur * i) / steps);
      return f;
    };
    // Paper: a page turned or a card slid (noise in the upper band, its loudness flickering). o.bright (Hz).
    k.paper = (t, dur, o) => {
      o = o || {};
      const g = ctx.createGain(), rnd = Lab.rng(o.seed || 3);
      g.gain.value = 0;
      g.gain.setValueAtTime(0, t);
      const steps = Math.max(4, Math.round(dur * 60));
      for (let i = 0; i <= steps; i++) {
        const x = i / steps, shape = Math.sin(Math.PI * Math.min(1, x * 1.2));
        g.gain.setValueAtTime(shape * (0.4 + 0.6 * rnd()), t + x * dur);
      }
      g.gain.setValueAtTime(0, t + dur + 0.005);
      route(g, o);
      k.noise(t, dur + 0.02, { filter: 'bandpass', freq: o.bright || 3800, q: 0.9, vol: o.vol == null ? 0.2 : o.vol, attack: 0.002, hold: true, release: 0.01, dest: g });
      return g;
    };
    // A creak: a train of irregular clicks through a resonance (wood, a hinge, a rope). o.freq (resonance), o.rate
    // (clicks a second), o.to (rate by the end).
    k.creak = (t, dur, o) => {
      o = o || {};
      const sr = ctx.sampleRate, len = Math.floor(sr * dur), buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
      const rnd = Lab.rng(o.seed || 11), r0 = o.rate || 40, r1 = o.to || r0;
      let next = 0;
      for (let i = 0; i < len; i++) {
        if (i >= next) { d[i] = 0.6 + 0.4 * rnd(); const r = r0 + (r1 - r0) * (i / len); next = i + Math.floor(sr / r * (0.7 + 0.6 * rnd())); }
      }
      const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = buf; bp.type = 'bandpass'; bp.frequency.value = o.freq || 900; bp.Q.value = o.q || 8;
      src.connect(bp); bp.connect(g);
      env(g.gain, t, dur, Object.assign({ attack: 0.03, release: 0.08, hold: true, vol: 0.4 }, o));
      route(g, o);
      src.start(t);
      return g;
    };
    return k;
  };

  /* ---------- Registries ---------- */
  /* A floor's music. def: { id, floor, name, key, tempo (beats a minute), mood, layers: { map, fight, master } (what
   * each adds, in words), setup(L, rnd) → state, step(L, t, i, s) } where L = { map, fight, master } (sub-kits; each
   * level adds its layer to the ones below), t the step's time, i the step (a sixteenth note, counting from 0), s the
   * state; s.level is 0 (map), 1 (fight) or 2 (master) and s.beat the length of a beat in seconds. */
  // A later definition with the same id replaces the earlier in its place (a second round of proposals, in its own
  // file, replaces what the owner sent back); def.round says which round it is (1 when not given).
  const put = (list, def) => {
    def.round = def.round || 1;
    const i = list.findIndex(x => x.id === def.id);
    if (i >= 0) list[i] = def; else list.push(def);
    return def;
  };
  Lab.track = def => put(Lab.tracks, def);
  /* An effect or a sting. def: { group, id, name, when (where it would play), now (the game's sound it replaces, or
   * null where the game is silent), variants: { A: (k, t, opt) => {}, B: ... }, len (s, how long the longest rings),
   * notes (the idea, in a line) }. */
  Lab.sound = def => put(Lab.sounds, def);

  /* ---------- Playing ---------- */
  const LAYERS = ['map', 'fight', 'master'];
  // A track playing on a context: schedules sixteenths ahead of the clock (live) or all at once (offline).
  Lab.Player = function (ctx, dest, track, opts) {
    opts = opts || {};
    const root = Lab.kit(ctx, dest);
    const L = {};
    LAYERS.forEach((n, i) => { L[n] = root.sub(i === 0 ? 1 : 0); });
    const rnd = Lab.rng(opts.seed || track.floor * 1000 + 7);
    const s = Object.assign({ level: opts.level || 0, beat: 60 / track.tempo, rnd }, track.setup ? track.setup(L, rnd) || {} : {});
    const stepDur = s.beat / 4;
    let i = 0, next = (opts.at != null ? opts.at : ctx.currentTime) + 0.1, timer = null;
    const self = {
      track, state: s, L,
      setLevel(level, fade) {
        s.level = level;
        const now = ctx.currentTime, tc = fade == null ? 0.6 : fade;
        LAYERS.forEach((n, j) => {
          const target = j === 0 || j <= level ? 1 : 0;
          if (tc <= 0) L[n].gain.gain.setValueAtTime(target, now);
          else L[n].gain.gain.setTargetAtTime(target, now, tc);
        });
      },
      scheduleUntil(until) {
        while (next < until) {
          try { track.step(L, next, i, s); } catch (e) { console.error(track.id, e); }
          i++; next += stepDur;
        }
      },
      start() {
        self.setLevel(s.level, 0);
        self.scheduleUntil(ctx.currentTime + 0.3);
        timer = setInterval(() => self.scheduleUntil(ctx.currentTime + 0.3), 50);
        return self;
      },
      stop(fade) {
        clearInterval(timer); timer = null;
        const now = ctx.currentTime, f = fade == null ? 1.2 : fade;
        root.dest.gain && root.dest.gain.setTargetAtTime(0, now, f / 3);
        LAYERS.forEach(n => L[n].gain.gain.setTargetAtTime(0, now, f / 3));
      },
    };
    return self;
  };

  /* Render offline: a track for secs at a level, or a sound's variant. Returns the AudioBuffer (48 kHz stereo). */
  Lab.render = async function (what, secs, opts) {
    opts = opts || {};
    const ctx = new OfflineAudioContext(2, Math.ceil(48000 * secs), 48000);
    const out = ctx.createGain();
    out.gain.value = opts.gain == null ? 1 : opts.gain;
    out.connect(ctx.destination);
    if (what.step) {
      const p = Lab.Player(ctx, out, what, { level: opts.level || 0, at: 0, seed: opts.seed });
      p.setLevel(opts.level || 0, 0);
      p.scheduleUntil(secs);
    } else {
      const k = Lab.kit(ctx, out);
      what.variants[opts.variant || 'A'](k, 0.05, opts.opt || {});
    }
    return ctx.startRendering();
  };

  /* Loudness (ITU-R BS.1770, K-weighted, gated) of a 48 kHz buffer, with its peak and length of sound. */
  Lab.measure = function (buf) {
    const sr = buf.sampleRate, chans = [];
    for (let c = 0; c < buf.numberOfChannels; c++) chans.push(buf.getChannelData(c));
    const biquad = (x, b, a) => {
      const y = new Float32Array(x.length);
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = 0; i < x.length; i++) { const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
      return y;
    };
    // A second-order Butterworth high-pass (RBJ), run twice: 24 dB an octave below fc.
    const hp = (x, fc) => {
      const w = 2 * Math.PI * fc / sr, c = Math.cos(w), al = Math.sin(w) / (2 * Math.SQRT1_2), a0 = 1 + al;
      const b = [(1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0], a = [1, -2 * c / a0, (1 - al) / a0];
      return biquad(biquad(x, b, a), b, a);
    };
    const L = z => -0.691 + 10 * Math.log10(z);
    // Integrated (gated) and momentary (loudest 100 ms) loudness of some channels.
    const loud = src => {
      const kw = src.map(x => biquad(biquad(x, [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585]),
        [1, -2, 1], [1, -1.99004745483398, 0.99007225036621]));
      const block = Math.floor(0.4 * sr), hop = Math.floor(0.1 * sr), blocks = [];
      for (let s = 0; s + block <= buf.length; s += hop) {
        let sum = 0;
        for (const y of kw) { let m = 0; for (let i = s; i < s + block; i++) m += y[i] * y[i]; sum += m / block; }
        blocks.push(sum);
      }
      let gated = blocks.filter(z => L(z) > -70), lufs = -Infinity;
      if (gated.length) {
        const rel = L(gated.reduce((a, b) => a + b, 0) / gated.length) - 10;
        gated = gated.filter(z => L(z) > rel);
        if (gated.length) lufs = L(gated.reduce((a, b) => a + b, 0) / gated.length);
      }
      // Short sounds have too few blocks for the gate: their loudest 100 ms stands in (momentary peak).
      let momentary = -Infinity;
      const mb = Math.floor(0.1 * sr);
      for (let s = 0; s + mb <= buf.length; s += Math.floor(mb / 2)) {
        let sum = 0;
        for (const y of kw) { let m = 0; for (let i = s; i < s + mb; i++) m += y[i] * y[i]; sum += m / mb; }
        momentary = Math.max(momentary, L(sum));
      }
      return { lufs, momentary };
    };
    const { lufs, momentary } = loud(chans);
    // What a phone or laptop speaker gives back (little below 250 Hz), and what lies above 2 kHz (whine and shrillness).
    const phone = loud(chans.map(x => hp(x, 250)));
    const bright = loud(chans.map(x => hp(x, 2000)));
    let peak = 0, bad = false, last = 0;
    for (const x of chans) for (let i = 0; i < x.length; i++) {
      const v = Math.abs(x[i]);
      if (!Number.isFinite(v)) bad = true;
      else { if (v > peak) peak = v; if (v > 0.001) last = Math.max(last, i); }
    }
    return {
      lufs, momentary, peakDb: 20 * Math.log10(peak || 1e-9), sounding: last / sr, bad,
      phone: phone.lufs, phoneM: phone.momentary, bright: bright.lufs, brightM: bright.momentary,
    };
  };
})(typeof self !== 'undefined' ? self : this);
