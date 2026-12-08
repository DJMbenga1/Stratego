/* Sound Lab, round 2: sanity, growth, the occult and the horrors. The owner's picks and notes (8 Dec 2026) are in
 * picks.js; a definition here replaces the round-1 definition with the same id (engine.js, Lab.sound and Lab.track).
 *
 * The owner sent these twelve back ("None: try again") and asked for effects "more realistic, less 8-bit sounding,
 * more haunting". So every body here is physical: a short burst of noise rung through a bank of resonances (wood,
 * stone, bone, iron, brass, china: modal synthesis), footsteps with a heel and grit, breath and whisper through the
 * shapes of a mouth, a voice through its formants, plucked strings (Karplus-Strong), muffled bells, friction (stone
 * and iron grinding), wind, cloth and paper, and the kit's rooms. A tone sits under a few, low and soft; none is a beep.
 *
 * Levels follow round 1's tiers (a momentary loudness of about −36 routine, −31 action, −28 signature, −24 a master's
 * waking): TRIM holds each variant's measured correction to its tier, LEN its measured length. */
(function (root) {
  'use strict';
  const Lab = root.Lab;
  const db = x => Math.pow(10, x / 20);
  const M = s => Lab.midi(s), H = s => Lab.note(s), hz = Lab.hz;
  const TIER = { routine: -36, action: -31, signature: -28, wake: -24 };
  // Measured corrections (dB) to each variant's tier, and lengths (s); filled from an offline render.
  const TRIM = {
    'san-shaken:A': 0.6, 'san-shaken:B': 5.1, 'san-shaken:C': -1.4, 'san-rout:A': 2.5, 'san-rout:B': 1.1,
    'san-rout:C': 2.8, 'san-stare:A': 1.1, 'san-stare:B': -8, 'san-stare:C': 3.4, 'grow-rank:A': -3.8,
    'grow-rank:B': -0.8, 'grow-rank:C': 0.2, 'grow-recruit:A': -0.5, 'grow-recruit:B': 1.9, 'grow-recruit:C': 0.4,
    'grow-dismiss:A': -3.4, 'grow-dismiss:B': -2.4, 'grow-dismiss:C': -4.3, 'grow-spoils:A': 1.8,
    'grow-spoils:B': 1.6, 'grow-spoils:C': 1.6, 'occ-changed:A': 1.3, 'occ-changed:B': 5.9, 'occ-changed:C': 5.9,
    'hor-wake-follower:A': 5.9, 'hor-wake-follower:B': 10, 'hor-wake-follower:C': 5.6, 'hor-wake-mourner:A': 5.7,
    'hor-wake-mourner:B': 0.3, 'hor-wake-mourner:C': 3.1, 'hor-wake-mare:A': 4.2, 'hor-wake-mare:B': 1.9,
    'hor-wake-mare:C': 6.2, 'hor-twist-climb:A': 0.7, 'hor-twist-climb:B': 5.3, 'hor-twist-climb:C': -3.3
  };
  const LEN = {
    'san-shaken': 1.5, 'san-rout': 1.9, 'san-stare': 0.7, 'grow-rank': 1.4, 'grow-recruit': 1.3, 'grow-dismiss': 1.5,
    'grow-spoils': 1.3, 'occ-changed': 1.8, 'hor-wake-follower': 4.0, 'hor-wake-mourner': 4.2, 'hor-wake-mare': 3.8,
    'hor-twist-climb': 1.8
  };
  Lab.sfx2c = { TRIM, LEN, TIER };

  function S(def) {
    const variants = {};
    for (const [v, fn] of Object.entries(def.variants)) variants[v] = (k, t, o) => {
      const tr = Lab.noTrim ? 0 : TRIM[def.id + ':' + v] || 0;
      fn(tr ? k.sub(db(tr)) : k, t, o || {});
    };
    return Lab.sound(Object.assign({}, def, { round: 2, variants, target: TIER[def.tier], len: LEN[def.id] || def.len }));
  }

  /* ---------- Parts ---------- */
  // Every part takes o.vol on one scale: 0.1 is about −40 LUFS at its loudest moment (measured offline: UNIT holds each
  // part's correction in dB), so a sound's parts are balanced by their vols and its tier set by TRIM.
  const UNIT = {
    brass: -16.6, iron: -17.3, link: -19.8, china: -22.6, wood: -11.1, stone: -7.3, bone: -13.3, hide: -10.9,
    breath: -8, voice: -18.3, toll: -19.1, grind: 3.8, wet: 5.6, pluck: -15, paper: -3.3, hum: -15, drone: -14.5,
    wind: 1.9, quill: -6.3, thud: 10, creak: 21.6, heart: -41.2, step: 0,
  };
  const u = (part, v) => (v == null ? 0.1 : v) * db(UNIT[part] || 0);
  // Where a burst of noise starts in the kit's noise buffer: from its time, so a render repeats exactly.
  const sd = (t, x) => ((t * 7.919 + (x || 0) * 0.6180339) % 1 + 1) % 1;
  // A gain routed where o says (pan, room, dest): the parts of one sound play into it.
  function bus(k, o, gain) {
    const g = k.ctx.createGain();
    g.gain.value = gain == null ? 1 : gain;
    k.route(g, o || {});
    return g;
  }
  function lowpass(k, f, o) {
    const lp = k.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = f; lp.Q.value = 0.6;
    k.route(lp, o || {});
    return lp;
  }
  // Scattered small events over a span: fn(at, i, r).
  function scatter(k, t, dur, n, seed, fn) {
    const r = Lab.rng(seed);
    for (let i = 0; i < n; i++) fn(t + dur * Math.pow(r(), 1.3), i, r);
  }
  // A bank of resonances [Hz, seconds it rings, amplitude] fed from inp, into out.
  function bank(ctx, modes, inp, out) {
    for (const [f, d, a] of modes) {
      if (f > ctx.sampleRate / 2.4) continue;
      const bp = ctx.createBiquadFilter(), g = ctx.createGain();
      const q = Math.max(1.5, Math.PI * f * d / 4.6);
      bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      g.gain.value = a * Math.min(40, 6 * q / Math.sqrt(f));   // a narrow band passes less of the burst: lift it
      inp.connect(bp); bp.connect(g); g.connect(out);
    }
  }
  // A mallet's blow: a smooth pulse o.exc seconds wide (a soft heel is wide, a knuckle on bone narrow), cached.
  const pulses = new WeakMap();
  function pulse(ctx, w) {
    let byW = pulses.get(ctx);
    if (!byW) pulses.set(ctx, byW = {});
    const key = w.toFixed(4);
    if (byW[key]) return byW[key];
    const n = Math.max(2, Math.round(ctx.sampleRate * w)), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.sin(Math.PI * i / (n - 1)) ** 2;
    return (byW[key] = buf);
  }
  // Modal synthesis: a mallet's pulse (o.exc s wide) and a little grit of noise (low-passed at o.hard Hz) ring a bank
  // of resonances. The body of every knock, strike and step here. o.vol is raw here; hit() puts it on the common scale.
  function modal(k, t, modes, o) {
    o = o || {};
    const ctx = k.ctx, inp = ctx.createGain(), out = bus(k, o, o.vol == null ? 0.3 : o.vol), w = o.exc || 0.006;
    bank(ctx, modes, inp, out);
    const src = ctx.createBufferSource(), pg = ctx.createGain();
    src.buffer = pulse(ctx, w); pg.gain.value = 0.004 / w;   // the same blow's energy whatever its width
    src.connect(pg); pg.connect(inp); src.start(t);
    k.noise(t, Math.max(w, 0.003), { filter: 'lowpass', freq: o.hard || 3000, q: 0.7, vol: 0.25 * pg.gain.value, attack: 0.0005, dest: inp, seed: o.seed == null ? sd(t, modes[0][0]) : o.seed });
    return out;
  }
  // Materials: the resonances of a thing struck, from its lowest mode f.
  const MAT = {
    wood: f => [[f, 0.12, 1], [f * 2.3, 0.08, 0.6], [f * 4.1, 0.05, 0.35], [f * 6.6, 0.03, 0.15]],
    stone: f => [[f, 0.05, 1], [f * 1.8, 0.04, 0.7], [f * 3.4, 0.03, 0.4], [f * 5.9, 0.02, 0.15]],
    bone: f => [[f, 0.09, 1], [f * 2.24, 0.06, 0.6], [f * 3.9, 0.045, 0.35], [f * 6.1, 0.03, 0.15]],
    iron: f => [[f, 0.9, 1], [f * 2.32, 0.6, 0.55], [f * 4.25, 0.4, 0.3], [f * 6.63, 0.25, 0.15]],
    brass: f => [[f, 1.0, 1], [f * 2.0, 0.7, 0.45], [f * 2.76, 0.5, 0.4], [f * 5.4, 0.25, 0.12]],
    china: f => [[f, 0.3, 1], [f * 2.6, 0.2, 0.45], [f * 4.8, 0.12, 0.15]],
    link: f => [[f, 0.08, 1], [f * 2.7, 0.05, 0.4], [f * 5.1, 0.03, 0.15]],
    hide: f => [[f, 0.1, 1], [f * 1.6, 0.07, 0.6], [f * 2.3, 0.05, 0.4]],   // a drum's skin
  };
  // How hard each is struck (the mallet pulse's width, s): narrow enough to ring its upper modes, so a small speaker
  // hears it. o.soft gives a softer blow (a heel, a padded paw).
  const HARD = { wood: 0.0009, stone: 0.0012, bone: 0.0005, iron: 0.0003, brass: 0.0003, china: 0.00025, link: 0.0002, hide: 0.0012 };
  const hit = (k, t, mat, f, o) => modal(k, t, MAT[mat](f), Object.assign({}, o, { exc: (o && o.soft) || HARD[mat], vol: u(mat, o && o.vol) }));
  // A blow's weight: low-passed noise, short (a body landing, a door's thud). o.freq the low-pass.
  const thud = (k, t, dur, o) => k.noise(t, dur, Object.assign({ filter: 'lowpass', freq: 400, attack: 0.003, seed: sd(t, 1) }, o, { vol: u('thud', o && o.vol) }));
  // A creak: stick and slip, an irregular train of impulses ringing a body (o.mat, wood by default, from o.freq),
  // slowing from o.rate to o.to a second: a hinge, a board, a rope, a joint.
  function creak(k, t, dur, o) {
    o = o || {};
    const ctx = k.ctx, sr = ctx.sampleRate, len = Math.max(1, Math.floor(sr * dur)), buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
    const rnd = Lab.rng(o.seed || 11), r0 = o.rate || 30, r1 = o.to || r0;
    let next = 0;
    for (let i = 0; i < len; i++) if (i >= next) {
      d[i] = (rnd() < 0.5 ? -1 : 1) * (0.5 + 0.5 * rnd());
      next = i + Math.floor(sr / (r0 + (r1 - r0) * (i / len)) * (0.75 + 0.5 * rnd()));
    }
    const src = ctx.createBufferSource(), inp = ctx.createGain(), out = bus(k, o, 1);
    src.buffer = buf; src.connect(inp);
    bank(ctx, MAT[o.mat || 'wood'](o.freq || 300), inp, out);
    k.env(out.gain, t, dur, { attack: 0.03, hold: true, release: Math.min(0.1, dur * 0.3), vol: u('creak', o.vol) * 300 / (o.freq || 300) });
    src.start(t);
    return out;
  }
  // A footstep: the heel's weight, the floor's ring, grit under the sole. o.floor 'stone' | 'wood', o.f its pitch.
  function step(k, t, o) {
    o = o || {};
    const v = o.vol == null ? 0.1 : o.vol, b = bus(k, o, db(UNIT.step));
    thud(k, t, 0.05, { freq: 520, vol: v * 0.7, dest: b });
    hit(k, t, o.floor === 'wood' ? 'wood' : 'stone', o.f || (o.floor === 'wood' ? 150 : 130), { vol: v * 0.8, soft: 0.002, hard: 1600, dest: b });
    k.noise(t + 0.012, 0.035, { filter: 'bandpass', freq: o.grit || 1600, q: 1.2, vol: u('thud', v) * 0.2, attack: 0.003, dest: b, seed: sd(t, 2) });
  }
  // Breath through a mouth's shape ('h' open, 'u' rounded, 'a' a gasp, 'n' through the nose). o.dir 'in' rises
  // and stops short; 'out' starts at once and dies away. o.size scales the mouth (a bigger creature is lower).
  const MOUTH = {
    h: [[560, 4, 1], [1250, 5, 0.55], [2300, 6, 0.2]], u: [[330, 6, 1], [760, 6, 0.5], [2200, 7, 0.12]],
    a: [[760, 6, 1], [1200, 7, 0.6], [2400, 8, 0.2]], n: [[270, 5, 1], [900, 5, 0.3], [2000, 6, 0.08]],
  };
  function breath(k, t, dur, o) {
    o = o || {};
    const ctx = k.ctx, inp = ctx.createGain(), out = bus(k, o), inn = o.dir === 'in';
    for (const [f, q, a] of MOUTH[o.shape || 'h']) {
      const bp = ctx.createBiquadFilter(), g = ctx.createGain();
      bp.type = 'bandpass'; bp.frequency.value = f * (o.size || 1); bp.Q.value = q; g.gain.value = a * 2.2;
      inp.connect(bp); bp.connect(g); g.connect(out);
    }
    k.noise(t, dur, {
      filter: 'lowpass', freq: inn ? 1600 : 2600, to: inn ? 3000 : 1100, q: 0.5, vol: u('breath', o.vol),
      attack: inn ? dur * 0.75 : Math.min(0.05, dur * 0.2), hold: true, release: inn ? 0.04 : dur * 0.7, dest: inp, seed: o.seed == null ? sd(t, 3) : o.seed,
    });
  }
  // A heartbeat: lub and dub, each a soft blow with a body a small speaker still gives.
  function heart(k, t, v, o) {
    const b = bus(k, o, u('heart', v));
    modal(k, t, [[52, 0.16, 1], [104, 0.1, 0.6], [300, 0.05, 0.6]], { vol: 60, exc: 0.003, hard: 700, dest: b });
    k.noise(t, 0.06, { filter: 'lowpass', freq: 500, vol: 0.5, attack: 0.004, dest: b, seed: sd(t, 4) });
    modal(k, t + 0.19, [[60, 0.12, 1], [120, 0.08, 0.6], [340, 0.04, 0.5]], { vol: 42, exc: 0.0025, hard: 800, dest: b });
  }
  // A bell muffled by stone or distance: its partials under a low-pass, the clapper's thud.
  function toll(k, f, t, o) {
    o = o || {};
    const v = u('toll', o.vol), lp = lowpass(k, o.lp || 1400, o);
    k.bell(f, t, { kind: o.kind || 'church', decay: o.decay || 2, vol: v, dest: lp });
    k.noise(t, 0.03, { filter: 'lowpass', freq: 700, vol: v * 0.5, attack: 0.002, dest: lp, seed: sd(t, 5) });
  }
  // A voice: two saws a few cents apart and a breath through a vowel's formants, its pitch following pts
  // ([[seconds from t, Hz], ...]), a slow vibrato coming in. Low and inside the mouth: under 2.4 kHz.
  const VOX = {
    a: [[750, 9, 1], [1150, 11, 0.55], [2600, 13, 0.15]], o: [[450, 9, 1], [800, 11, 0.6], [2700, 13, 0.1]],
    u: [[330, 9, 1], [720, 11, 0.35], [2400, 13, 0.06]], e: [[420, 9, 1], [1700, 11, 0.35], [2500, 13, 0.15]],
  };
  function voice(k, t, dur, pts, o) {
    o = o || {};
    const ctx = k.ctx, inp = ctx.createGain(), lp = ctx.createBiquadFilter(), out = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = o.lp || 2400; lp.Q.value = 0.5;
    for (const [f, q, a] of VOX[o.vowel || 'o']) {
      const bp = ctx.createBiquadFilter(), g = ctx.createGain();
      bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; g.gain.value = a * 5;
      inp.connect(bp); bp.connect(g); g.connect(lp);
    }
    lp.connect(out);
    const at = o.attack == null ? 0.25 : o.attack, rel = o.release == null ? 0.5 : o.release;
    k.env(out.gain, t, dur, { vol: u('voice', o.vol), attack: at, hold: true, release: rel });
    k.route(out, o);
    for (let v = 0; v < 2; v++) {
      const osc = ctx.createOscillator(), og = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      osc.type = 'sawtooth'; osc.detune.value = v ? 8 : -5;
      osc.frequency.setValueAtTime(pts[0][1], t);
      for (const [d, f] of pts.slice(1)) osc.frequency.exponentialRampToValueAtTime(f, t + d);
      lfo.frequency.value = (o.vibRate || 4.6) + v * 0.35;
      lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(o.vib == null ? 16 : o.vib, t + Math.min(0.7, dur * 0.5));
      lfo.connect(lg); lg.connect(osc.detune);
      og.gain.value = 0.5;
      osc.connect(og); og.connect(inp);
      osc.start(t); lfo.start(t); osc.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
    }
    if (o.breath) k.noise(t, dur, { filter: 'highpass', freq: 500, vol: o.breath, attack: at, hold: true, release: rel, dest: inp });
    return out;
  }
  // Voices humming (the kit's choir) and a held low drone (the kit's pad), on the common scale.
  const hum = (k, freqs, t, dur, o) => k.choir(freqs, t, dur, Object.assign({ vowel: 'u', attack: 0.4, release: 0.5 }, o, { vol: u('hum', o && o.vol) }));
  const drone = (k, freqs, t, dur, o) => k.pad(freqs, t, dur, Object.assign({ cutoff: 400, detune: 10, attack: 0.6, release: 0.6 }, o, { vol: u('drone', o && o.vol) }));
  const wind = (k, t, dur, o) => k.wind(t, dur, Object.assign({}, o, { vol: u('wind', o && o.vol) }));
  const paper = (k, t, dur, o) => k.paper(t, dur, Object.assign({}, o, { vol: u('paper', o && o.vol) }));
  // Friction: noise through a resonance, its loudness juddering (stick and slip): stone dragged, a hinge, rust.
  function grind(k, t, dur, o) {
    o = o || {};
    const ctx = k.ctx, g = ctx.createGain(), rnd = Lab.rng(o.seed || 5), v = u('grind', o.vol);
    g.gain.value = 0; g.gain.setValueAtTime(0, t);
    const n = Math.max(4, Math.round(dur * (o.rate || 22)));
    for (let i = 1; i <= n; i++) {
      const x = i / n, sh = Math.sin(Math.PI * Math.min(1, x * 1.05));
      g.gain.linearRampToValueAtTime(Math.max(0, sh) * (0.3 + 0.7 * rnd()), t + x * dur);
    }
    g.gain.linearRampToValueAtTime(0, t + dur + 0.02);
    k.route(g, o);
    k.noise(t, dur + 0.03, { filter: 'bandpass', freq: o.freq || 600, to: o.to, q: o.q || 3, vol: v, attack: 0.002, hold: true, release: 0.01, dest: g });
    if (o.body) k.noise(t, dur + 0.03, { filter: 'lowpass', freq: 260, vol: v * o.body, attack: 0.002, hold: true, release: 0.01, dest: g });
    return g;
  }
  // Something wet shifting: a resonant band falling, with the slow give of tissue.
  function wet(k, t, dur, o) {
    o = o || {};
    const v = u('wet', o.vol), f = o.freq || 380, b = bus(k, o);
    k.noise(t, dur, { filter: 'bandpass', freq: f, to: f * 0.6, q: 5, vol: v, attack: 0.03, hold: true, release: dur * 0.5, dest: b });
    creak(k, t, dur, { mat: 'hide', freq: f * 0.8, rate: o.rate || 14, to: (o.rate || 14) * 0.6, vol: (o.vol == null ? 0.1 : o.vol) * 0.4, dest: b });
  }
  // A kitbag or a sack set down: cloth, and the weight inside.
  function bag(k, t, v, o) {
    const b = bus(k, o);
    paper(k, t, 0.12, { bright: 900, vol: v * 0.6, dest: b });
    thud(k, t + 0.05, 0.12, { freq: 380, vol: v * 0.5, dest: b });
    hit(k, t + 0.05, 'hide', 160, { vol: v, hard: 700, dest: b });
  }
  // A quill's scratches on paper, soft.
  function quill(k, t, n, v, o, seed) {
    const r = Lab.rng(seed || 77), b = bus(k, o);
    let at = t;
    for (let i = 0; i < n; i++) {
      const d = 0.05 + r() * 0.07;
      k.noise(at, d, { filter: 'bandpass', freq: 2400 + r() * 900, q: 2.5, vol: u('quill', v) * (0.6 + 0.4 * r()), attack: 0.008, hold: true, release: 0.02, dest: b });
      at += d + 0.02 + r() * 0.03;
    }
  }
  const pluck = (k, t, m, v, o) => k.pluck(hz(m), t, Object.assign({ decay: 1.0, bright: 0.35, damp: 0.994, verb: 'room', wet: 0.25 }, o || {}, { vol: u('pluck', v) }));
  Lab.sfx2c.parts = { bus, modal, MAT, hit, thud, creak, step, breath, heart, toll, voice, hum, drone, wind, paper, grind, wet, bag, quill, pluck, scatter, UNIT };

  /* ======================= Sanity and the mind ======================= */
  S({ group: 'sanity', id: 'san-shaken', name: 'Shaken', tier: 'action', now: null, len: 1.3,
    when: 'Sanity falls under the Shaken line (a quarter).',
    notes: 'A: a breath caught, let out in shudders, the heart quick. B: a cup rattling on its saucer in a shaking hand. C: the floor lurches, grit falls, a gasp.',
    variants: {
      A: (k, t) => {
        breath(k, t, 0.28, { dir: 'in', shape: 'h', vol: 0.3 });
        [[0.36, 0.15], [0.54, 0.12], [0.69, 0.14], [0.86, 0.36]].forEach(([d, l], i) => breath(k, t + d, l, { shape: 'u', vol: 0.26 * (1 - i * 0.12) }));
        [0, 0.4, 0.78].forEach((d, i) => heart(k, t + 0.08 + d, 0.2 - i * 0.02));
      },
      B: (k, t) => {
        const r = Lab.rng(301);
        let at = t;
        for (let i = 0; i < 14; i++) {
          hit(k, at, 'china', 940 + r() * 90, { vol: 0.12 * (0.5 + 0.5 * r()) * (i < 10 ? 1 : 1 - (i - 9) * 0.18), hard: 3500, pan: -0.25, verb: 'room', wet: 0.15 });
          at += 0.045 + r() * 0.04;
        }
        hit(k, t + 0.98, 'china', 960, { vol: 0.22, hard: 3500, pan: -0.25, verb: 'room', wet: 0.2 });
        breath(k, t + 0.15, 0.45, { shape: 'h', vol: 0.08, dir: 'in' });
      },
      C: (k, t) => {
        k.noise(t, 0.9, { filter: 'lowpass', freq: 200, vol: 0.1, attack: 0.05, hold: true, release: 0.6, seed: 0.3 });
        grind(k, t, 0.6, { freq: 340, q: 1.5, vol: 0.22, rate: 30, seed: 7, body: 0.5 });
        scatter(k, t + 0.25, 0.8, 12, 303, (at, i, r) => hit(k, at, 'stone', 480 + r() * 600, { vol: 0.05 + r() * 0.06, hard: 3000, pan: r() * 1.6 - 0.8 }));
        breath(k, t + 0.1, 0.22, { dir: 'in', shape: 'a', vol: 0.25 });
      },
    } });

  S({ group: 'sanity', id: 'san-rout', name: 'Rout', tier: 'signature', now: null, len: 1.5,
    when: 'A small army routs (C.routLines): the line breaks and runs.',
    notes: 'A: running feet scatter, a blade dropped clattering, panting. B: the line’s drum stops mid-roll, a shield falls, steps run off. C: voices cry out far off and break, feet scatter, wind.',
    variants: {
      A: (k, t) => {
        const r = Lab.rng(311);
        for (let i = 0; i < 14; i++) {
          const far = i / 14;
          step(k, t + i * 0.075 + r() * 0.04, { vol: 0.3 * (1 - far * 0.6), pan: (r() * 2 - 1) * (0.3 + far * 0.6), verb: 'room', wet: 0.15 + far * 0.35, f: 115 + r() * 30 });
        }
        [0, 0.12, 0.2].forEach((d, i) => hit(k, t + 0.3 + d, 'iron', 470, { vol: 0.25 * (1 - i * 0.3), hard: 3000, pan: 0.3 }));
        [0.05, 0.42, 0.8].forEach((d, i) => breath(k, t + d, 0.16, { shape: 'h', vol: 0.14 - i * 0.02, dir: i % 2 ? 'in' : 'out' }));
      },
      B: (k, t) => {
        const drum = (at, v) => { const b = bus(k, { verb: 'room', wet: 0.2 }); hit(k, at, 'hide', 185, { vol: v, dest: b }); k.noise(at, 0.1, { filter: 'bandpass', freq: 1700, q: 0.8, vol: v * 0.3, attack: 0.002, dest: b, seed: (at * 3.1) % 1 }); };
        for (let i = 0; i < 13; i++) drum(t + i * 0.042, 0.25 * (i % 2 ? 0.7 : 1) * (0.7 + 0.3 * i / 13));
        [0, 0.16, 0.27, 0.34, 0.39, 0.42].forEach((d, i) => hit(k, t + 0.62 + d, 'wood', 150, { vol: 0.35 * Math.pow(0.65, i) }));
        for (let i = 0; i < 6; i++) step(k, t + 0.75 + i * 0.12, { vol: 0.22 * (1 - i * 0.13), pan: 0.4 + i * 0.08, verb: 'room', wet: 0.2 + i * 0.08 });
      },
      C: (k, t) => {
        [[M('D4'), -0.5], [M('A3'), 0.45], [M('F4'), 0]].forEach(([m, p], i) => voice(k, t + i * 0.09, 0.75, [[0, hz(m)], [0.22, hz(m) * 1.06], [0.75, hz(m) * 0.72]], { vowel: 'a', vol: 0.15, attack: 0.05, release: 0.4, breath: 0.03, pan: p, verb: 'room', wet: 0.4 }));
        scatter(k, t + 0.3, 0.9, 10, 321, (at, i, r) => step(k, at, { vol: 0.15 + r() * 0.08, pan: r() * 2 - 1, verb: 'room', wet: 0.35 }));
        wind(k, t + 0.3, 1.0, { lo: 220, hi: 650, vol: 0.12, seed: 3 });
      },
    } });

  S({ group: 'sanity', id: 'san-stare', name: 'The stare’s cost', tier: 'routine', now: 'sanity', len: 0.9,
    when: 'An Eye in the Wall stares at a piece of yours beside it: the sanity it costs.',
    notes: 'A: a wet eyelid opens close by. B: stone grinds as an eye turns in the wall. C: a held breath, then a whisper at your ear.',
    variants: {
      A: (k, t) => {
        k.noise(t, 0.14, { filter: 'bandpass', freq: 420, to: 1050, q: 7, vol: 0.6, attack: 0.012, seed: 0.41 });
        k.noise(t + 0.13, 0.06, { filter: 'bandpass', freq: 900, q: 6, vol: 0.3, attack: 0.004, seed: 0.77 });
        wet(k, t + 0.05, 0.35, { freq: 520, vol: 0.12, rate: 20 });
      },
      B: (k, t) => {
        grind(k, t, 0.45, { freq: 520, q: 2.5, vol: 0.3, rate: 26, body: 0.6, seed: 21 });
        hit(k, t + 0.47, 'stone', 260, { vol: 0.15, verb: 'room', wet: 0.2 });
      },
      C: (k, t) => {
        breath(k, t, 0.22, { shape: 'a', vol: 0.2, pan: 0.65, dir: 'out' });
        breath(k, t + 0.24, 0.34, { shape: 'u', vol: 0.18, pan: 0.65, dir: 'out' });
      },
    } });

  /* ======================= Spoils and growth ======================= */
  S({ group: 'growth', id: 'grow-rank', name: 'A rank gained', tier: 'action', now: 'coin', len: 1.0,
    when: 'A piece is raised a rank (a veteran’s third kill, the Trader’s promotion, a rite).',
    notes: 'A: a stamp struck into the brass badge, twice; the plate rings. B: heels come to attention, a low bell answers. C: plucked strings step up a fourth over a low hum.',
    variants: {
      A: (k, t) => {
        [0, 0.2].forEach((d, i) => {
          hit(k, t + d, 'brass', 760, { vol: 0.25 + i * 0.1, hard: 3200, verb: 'room', wet: 0.2 });
          thud(k, t + d, 0.03, { freq: 900, vol: 0.15 });
        });
      },
      B: (k, t) => {
        step(k, t, { vol: 0.22, f: 140 });
        step(k, t + 0.09, { vol: 0.28, f: 130 });
        toll(k, H('G3'), t + 0.22, { decay: 1.2, vol: 0.3, lp: 1800, verb: 'room', wet: 0.3 });
      },
      C: (k, t) => {
        [[M('D3'), 0], [M('G3'), 0.13], [M('D4'), 0.26]].forEach(([m, d]) => pluck(k, t + d, m, 0.25));
        hum(k, [M('D3'), M('A3')].map(hz), t + 0.1, 0.8, { vol: 0.1, attack: 0.3, release: 0.35 });
      },
    } });

  S({ group: 'growth', id: 'grow-recruit', name: 'A recruit joins', tier: 'action', now: 'select', len: 1.2,
    when: 'A recruit joins the army (a Recruit room, a draft, a boon).',
    notes: 'A: a heavy door, boots on stone, a kitbag dropped. B: mail settles on a shoulder, a low murmured oath. C: a name written on the roll, the seal pressed, a bell.',
    variants: {
      A: (k, t) => {
        creak(k, t, 0.3, { freq: 520, rate: 45, to: 14, vol: 0.22 });
        hit(k, t + 0.3, 'wood', 95, { vol: 0.3, verb: 'room', wet: 0.2 });
        [0.42, 0.6, 0.78].forEach(d => step(k, t + d, { vol: 0.25 }));
        bag(k, t + 0.95, 0.25);
      },
      B: (k, t) => {
        scatter(k, t, 0.3, 16, 331, (at, i, r) => hit(k, at, 'link', 1500 + r() * 700, { vol: 0.06, hard: 3200 }));
        paper(k, t, 0.3, { bright: 1100, vol: 0.15 });
        voice(k, t + 0.35, 0.6, [[0, hz(M('A2'))], [0.6, hz(M('G2'))]], { vowel: 'o', vol: 0.22, attack: 0.08, release: 0.25, breath: 0.03, verb: 'room', wet: 0.2 });
      },
      C: (k, t) => {
        quill(k, t, 5, 0.2, {}, 341);
        hit(k, t + 0.55, 'hide', 120, { vol: 0.25 });
        toll(k, H('G3'), t + 0.58, { decay: 1.0, vol: 0.2, lp: 1600, verb: 'room', wet: 0.3 });
      },
    } });

  S({ group: 'growth', id: 'grow-dismiss', name: 'A piece dismissed', tier: 'routine', now: 'coin', len: 1.2,
    when: 'A piece is dismissed from the army.',
    notes: 'A: footsteps walk off into the dark, a far door shuts. B: a coat drawn on, a kitbag lifted, a sigh. C: a name struck from the roll, a low string falling.',
    variants: {
      A: (k, t) => {
        [0, 0.2, 0.4, 0.6].forEach((d, i) => step(k, t + d, { vol: 0.25 * (1 - i * 0.2), pan: 0.15 * i, verb: 'room', wet: 0.15 + i * 0.12 }));
        hit(k, t + 0.85, 'wood', 90, { vol: 0.12, pan: 0.5, verb: 'room', wet: 0.5 });
      },
      B: (k, t) => {
        paper(k, t, 0.35, { bright: 1000, vol: 0.2 });
        bag(k, t + 0.4, 0.15);
        breath(k, t + 0.55, 0.45, { shape: 'u', vol: 0.15 });
      },
      C: (k, t) => {
        k.noise(t, 0.16, { filter: 'bandpass', freq: 2600, to: 1900, q: 2.5, vol: 0.1, attack: 0.01, hold: true, release: 0.03, seed: 0.13 });
        pluck(k, t + 0.2, M('G3'), 0.25);
        pluck(k, t + 0.38, M('D3'), 0.22, { damp: 0.99, bright: 0.25 });
      },
    } });

  S({ group: 'growth', id: 'grow-spoils', name: 'The spoils', tier: 'action', now: null, len: 1.3,
    when: 'The Spoils screen opens after a won fight.',
    notes: 'A: an old chest’s lid creaks up, coins shift inside. B: a satchel unbuckled, things clink inside, a low bell. C: a cloth drawn off the spoils, low handbells in a chord.',
    variants: {
      A: (k, t) => {
        creak(k, t, 0.45, { freq: 420, rate: 34, to: 12, vol: 0.25 });
        hit(k, t + 0.47, 'wood', 120, { vol: 0.2 });
        scatter(k, t + 0.5, 0.4, 9, 361, (at, i, r) => hit(k, at, 'link', 1900 + r() * 600, { vol: 0.06 + r() * 0.05, hard: 3200 }));
      },
      B: (k, t) => {
        hit(k, t, 'link', 1300, { vol: 0.15, hard: 3000 });
        creak(k, t + 0.04, 0.15, { freq: 700, rate: 60, to: 25, vol: 0.1 });
        paper(k, t + 0.2, 0.2, { bright: 1100, vol: 0.15 });
        scatter(k, t + 0.35, 0.25, 6, 371, (at, i, r) => hit(k, at, 'link', 1700 + r() * 500, { vol: 0.07, hard: 3000 }));
        toll(k, H('A3'), t + 0.4, { kind: 'hand', decay: 1.0, vol: 0.2, lp: 1800, verb: 'room', wet: 0.3 });
      },
      C: (k, t) => {
        paper(k, t, 0.35, { bright: 1200, vol: 0.2 });
        [[M('D4'), 0.3], [M('F#4'), 0.38], [M('A4'), 0.46]].forEach(([m, d]) => toll(k, hz(m), t + d, { kind: 'hand', decay: 1.0, vol: 0.18, lp: 2200, verb: 'room', wet: 0.3 }));
      },
    } });

  /* ======================= The occult ======================= */
  S({ group: 'occult', id: 'occ-changed', name: 'The Changed recruited', tier: 'signature', now: 'select', len: 1.6,
    when: 'One of the Changed joins as a recruit.',
    notes: 'A: something wet drags itself in, joints cracking. B: a voice hums with you, then from somewhere wrong. C: too many soft steps, then a breath through another mouth.',
    variants: {
      A: (k, t) => {
        wet(k, t, 0.6, { freq: 340, vol: 0.3, rate: 12 });
        wet(k, t + 0.55, 0.5, { freq: 300, vol: 0.25, rate: 10 });
        [0.3, 0.42, 0.9].forEach((d, i) => hit(k, t + d, 'bone', 620 + i * 70, { vol: 0.2, hard: 3000, verb: 'room', wet: 0.2 }));
        breath(k, t + 1.0, 0.5, { shape: 'u', size: 0.8, vol: 0.25 });
      },
      B: (k, t) => {
        creak(k, t, 0.25, { freq: 520, rate: 45, to: 14, vol: 0.2 });
        voice(k, t + 0.25, 0.7, [[0, hz(M('D3'))], [0.7, hz(M('D3'))]], { vowel: 'u', vol: 0.25, attack: 0.15, release: 0.3, breath: 0.02 });
        voice(k, t + 0.6, 0.85, [[0, hz(M('D3')) * 0.97], [0.85, hz(M('C#3'))]], { vowel: 'o', vol: 0.22, attack: 0.2, release: 0.4, breath: 0.03, pan: 0.7, verb: 'room', wet: 0.4 });
        wet(k, t + 0.6, 0.6, { freq: 300, vol: 0.12, rate: 10 });
      },
      C: (k, t) => {
        const r = Lab.rng(381);
        let at = t;
        for (let i = 0; i < 9; i++) { hit(k, at, 'hide', 110 + r() * 50, { vol: 0.2 * (0.6 + 0.4 * r()), soft: 0.004 }); at += 0.07 + r() * 0.08; }
        breath(k, t + 0.85, 0.65, { shape: 'u', size: 0.7, vol: 0.28 });
        breath(k, t + 0.85, 0.65, { shape: 'a', size: 1.3, vol: 0.12, pan: 0.3 });
      },
    } });

  /* ======================= The horrors and their masters ======================= */
  S({ group: 'horrors', id: 'hor-wake-follower', name: 'The Follower wakes (Floor III)', tier: 'wake', now: 'reveal', len: 2.8,
    when: 'The Follower wakes when half its army falls; it walks where you have walked, a step behind.',
    notes: 'A: your steps down a corridor, and a second set behind them, closing. B: a low hummed phrase, answered a beat behind from the dark. C: a breath at your shoulder, a board gives where you stood, a bell far below.',
    variants: {
      A: (k, t) => {
        for (let i = 0; i < 6; i++) {
          const d = i * 0.4, near = i / 5;
          step(k, t + d, { vol: 0.3, f: 125, verb: 'hall', wet: 0.12 });
          step(k, t + d + 0.3 - near * 0.17, { vol: 0.12 + near * 0.25, f: 118, pan: 0.5 - near * 0.3, verb: 'hall', wet: 0.4 - near * 0.3 });
        }
        breath(k, t + 2.3, 0.45, { shape: 'u', size: 0.85, vol: 0.3, pan: 0.25 });
        drone(k, [M('D3'), M('A3')].map(hz), t + 1.0, 1.7, { cutoff: 600, attack: 1.0, release: 0.4, vol: 0.1 });
      },
      B: (k, t) => {
        const ph = [[M('A2'), 0.4], [M('C3'), 0.4], [M('B2'), 0.4], [M('G2'), 0.7]];
        let at = t;
        ph.forEach(([m, l]) => { voice(k, at, l + 0.05, [[0, hz(m)], [l, hz(m)]], { vowel: 'u', vol: 0.28, attack: 0.08, release: 0.15, breath: 0.02, pan: -0.3, verb: 'hall', wet: 0.15 }); at += l; });
        at = t + 0.55;
        ph.forEach(([m, l]) => { voice(k, at, l + 0.05, [[0, hz(m) * 0.985], [l, hz(m) * 0.975]], { vowel: 'o', vol: 0.22, attack: 0.1, release: 0.2, breath: 0.03, pan: 0.6, verb: 'hall', wet: 0.35 }); at += l; });
        drone(k, [M('A2'), M('E3')].map(hz), t, 2.4, { cutoff: 600, attack: 0.8, release: 0.6, vol: 0.1 });
      },
      C: (k, t) => {
        breath(k, t, 0.6, { shape: 'n', size: 0.9, dir: 'in', vol: 0.3, pan: -0.7 });
        breath(k, t + 0.7, 0.8, { shape: 'u', size: 0.85, vol: 0.28, pan: -0.7 });
        creak(k, t + 1.1, 0.55, { freq: 240, rate: 18, to: 6, vol: 0.3, verb: 'room', wet: 0.25 });
        toll(k, H('C#3'), t + 1.5, { decay: 1.6, vol: 0.3, lp: 1200, verb: 'hall', wet: 0.3 });
      },
    } });

  S({ group: 'horrors', id: 'hor-wake-mourner', name: 'The Mourner wakes (Floor IV)', tier: 'wake', now: 'reveal', len: 2.8,
    when: 'The Mourner wakes when half its army falls; she feels your grief.',
    notes: 'A: a low keen that rises and breaks, over salt wind. B: low voices keening in a stone hall, a sob, a buried bell. C: weeping far off, and a stone door grinds shut on it.',
    variants: {
      A: (k, t) => {
        voice(k, t, 1.4, [[0, hz(M('D3'))], [0.5, hz(M('F3'))], [1.0, hz(M('E3'))], [1.4, hz(M('C#3'))]], { vowel: 'o', vol: 0.3, attack: 0.3, release: 0.35, breath: 0.03, vib: 22, verb: 'salt', wet: 0.15 });
        voice(k, t + 1.35, 1.1, [[0, hz(M('E3'))], [0.3, hz(M('D3'))], [1.1, hz(M('A2'))]], { vowel: 'u', vol: 0.27, attack: 0.08, release: 0.55, breath: 0.05, vib: 26, verb: 'salt', wet: 0.15 });
        wind(k, t, 2.5, { lo: 200, hi: 600, q: 1.4, vol: 0.15, seed: 11 });
      },
      B: (k, t) => {
        hum(k, [M('D3'), M('F3'), M('A3')].map(hz), t, 2.0, { vowel: 'o', vol: 0.25, attack: 0.7, release: 0.7, verb: 'hall', wet: 0.2 });
        hum(k, [M('D2'), M('A2')].map(hz), t + 0.3, 1.8, { vowel: 'u', vol: 0.12, attack: 0.6, release: 0.7 });
        breath(k, t + 1.2, 0.12, { shape: 'h', dir: 'in', vol: 0.22 });
        breath(k, t + 1.34, 0.4, { shape: 'u', vol: 0.22 });
        toll(k, H('D3'), t + 0.1, { decay: 2.2, vol: 0.25, lp: 1000, verb: 'hall', wet: 0.15 });
      },
      C: (k, t) => {
        const r = Lab.rng(391);
        let at = t;
        for (let i = 0; i < 5; i++) {
          const l = 0.18 + r() * 0.15;
          voice(k, at, l, [[0, hz(M('A3')) * (1 + r() * 0.04)], [l, hz(M('F3'))]], { vowel: 'a', vol: 0.14, attack: 0.03, release: l * 0.6, breath: 0.05, pan: 0.5, verb: 'hall', wet: 0.4 });
          breath(k, at + l + 0.02, 0.14, { shape: 'h', dir: 'in', vol: 0.1, pan: 0.5, verb: 'hall', wet: 0.3 });
          at += l + 0.18 + r() * 0.1;
        }
        grind(k, t + 1.3, 0.9, { freq: 260, to: 200, q: 1.8, vol: 0.35, rate: 16, body: 0.8, seed: 41, verb: 'room', wet: 0.2 });
        hit(k, t + 2.2, 'stone', 90, { vol: 0.4, soft: 0.004, verb: 'room', wet: 0.3 });
      },
    } });

  S({ group: 'horrors', id: 'hor-wake-mare', name: 'The Mare wakes (Floor VI)', tier: 'wake', now: 'reveal', len: 3.0,
    when: 'The Mare wakes when half its army falls: it sits on the Sleeper’s chest and rides the dream.',
    notes: 'A: a sleeper’s breath caught and held, the heart under it; a horse’s skull knocks three times on wood. B: hooves pace the boards above, a weight settles, a long breath out under it. C: a lullaby hummed low and sagging, a snort far off in the dark.',
    variants: {
      A: (k, t) => {
        breath(k, t, 0.55, { shape: 'n', dir: 'in', vol: 0.3 });
        heart(k, t + 0.7, 0.25); heart(k, t + 1.55, 0.22);
        [1.3, 1.72, 2.14].forEach(d => {
          hit(k, t + d, 'bone', 300, { vol: 0.3, verb: 'hall', wet: 0.15 });
          hit(k, t + d, 'wood', 110, { vol: 0.25 });
        });
      },
      B: (k, t) => {
        [0, 0.17, 0.62, 0.79, 1.24, 1.41].forEach((d, i) => {
          hit(k, t + d, 'bone', 420, { vol: 0.18, pan: -0.4 + i * 0.12, verb: 'room', wet: 0.25 });
          hit(k, t + d, 'wood', 120, { vol: 0.25, pan: -0.4 + i * 0.12 });
        });
        creak(k, t + 1.6, 0.5, { freq: 210, rate: 14, to: 5, vol: 0.3 });
        thud(k, t + 1.7, 0.3, { freq: 220, vol: 0.3 });
        breath(k, t + 1.95, 0.95, { shape: 'u', size: 0.8, vol: 0.3 });
      },
      C: (k, t) => {
        const tune = [[M('E3'), 0.45], [M('G3'), 0.45], [M('E3'), 0.45], [M('D3'), 0.45], [M('C3'), 0.8]];
        let at = t;
        tune.forEach(([m, l], i) => { voice(k, at, l + 0.05, [[0, hz(m) * (1 - i * 0.008)], [l, hz(m) * (1 - i * 0.008 - 0.012)]], { vowel: 'u', vol: 0.28, attack: 0.08, release: 0.2, breath: 0.03, verb: 'hall', wet: 0.15 }); at += l; });
        drone(k, [M('C3'), M('G3')].map(hz), t, 2.6, { cutoff: 600, attack: 0.8, release: 0.6, vol: 0.1 });
        breath(k, t + 2.3, 0.3, { shape: 'n', size: 0.6, vol: 0.15, pan: 0.7, verb: 'hall', wet: 0.3 });
      },
    } });

  S({ group: 'horrors', id: 'hor-twist-climb', name: 'Twist: the Lullaby opened', tier: 'signature', now: 'reveal', len: 1.4,
    when: 'The Climber opens your Lullaby to the horrors when half your expedition falls.',
    notes: 'A: an iron hatch above wrenched open, rust grinding, cold air falling. B: iron rungs climbed hand over hand, a lullaby hummed from above. C: a heavy lock turned, a hinge groaning open.',
    variants: {
      A: (k, t) => {
        grind(k, t, 0.5, { freq: 700, to: 450, q: 4, vol: 0.3, rate: 34, body: 0.4, seed: 51 });
        hit(k, t + 0.5, 'iron', 190, { vol: 0.35, verb: 'room', wet: 0.25 });
        wind(k, t + 0.55, 0.8, { lo: 200, hi: 550, q: 1.2, vol: 0.15, seed: 13 });
      },
      B: (k, t) => {
        [0, 0.22, 0.44, 0.66].forEach((d, i) => hit(k, t + d, 'iron', 330 + i * 18, { vol: 0.2, verb: 'room', wet: 0.2 }));
        voice(k, t + 0.75, 0.32, [[0, hz(M('E3'))], [0.32, hz(M('E3'))]], { vowel: 'u', vol: 0.18, attack: 0.08, release: 0.1, breath: 0.02, verb: 'room', wet: 0.4 });
        voice(k, t + 1.05, 0.4, [[0, hz(M('C3'))], [0.4, hz(M('C3')) * 0.98]], { vowel: 'u', vol: 0.18, attack: 0.06, release: 0.22, breath: 0.02, verb: 'room', wet: 0.4 });
      },
      C: (k, t) => {
        [0, 0.08, 0.2].forEach((d, i) => hit(k, t + d, 'link', 900 + i * 120, { vol: 0.15, hard: 2500 }));
        grind(k, t + 0.22, 0.12, { freq: 1100, q: 2, vol: 0.12, rate: 40, seed: 52 });
        hit(k, t + 0.34, 'iron', 240, { vol: 0.25 });
        creak(k, t + 0.45, 0.8, { mat: 'iron', freq: 300, rate: 26, to: 8, vol: 0.3, verb: 'room', wet: 0.2 });
      },
    } });
})(typeof self !== 'undefined' ? self : this);
