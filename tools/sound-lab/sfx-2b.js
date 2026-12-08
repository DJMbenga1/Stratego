/* Sound Lab, round 2: arrange, the board and the clash. The owner's picks and notes (8 Dec 2026) are in picks.js; a
 * definition here replaces the round-1 definition with the same id (engine.js, Lab.sound and Lab.track).
 *
 * The owner sent these fourteen back and asked for effects "more realistic, less 8-bit sounding, more haunting". So no
 * oscillator beep is the body of any of them: each is a strike of noise through the resonances of a material (stone,
 * oak, bone, felt, iron, brass, porcelain), a breath through the formants of a voice, or a grain of grit or paper. A tone
 * sits under nothing here but the muffled hand bells. Each offers three ideas, A, B and C; the levels match round 1's
 * (the loudest 100 ms, tools/sound-lab/measure.js), set by TRIM from the meter's readings. */
(function (root) {
  'use strict';
  const Lab = root.Lab;
  const N = Lab.note;
  const R = () => Lab.rng((Math.random() * 1e9) | 0);

  /* The level of each (loudest 100 ms, LUFS), as in round 1, and the dB each variant is played at to meet it. */
  const TARGET = {
    'arr-swap': -37, 'arr-mask-on': -36, 'arr-mask-off': -37, 'arr-lock': -33, 'arr-deploy-swap': -36,
    'brd-step-light': -35, 'brd-run': -34, 'brd-horror-step': -35, 'brd-your-turn': -40, 'brd-end-turn': -38,
    'brd-extra': -33, 'brd-exploit': -36, 'clash-begin': -31, 'clash-win': -29,
  };
  const TRIM = {
    'arr-swap': { A: 7, B: 6, C: 9 }, 'arr-mask-on': { A: 2, B: 1.5, C: -6 }, 'arr-mask-off': { A: 11, B: 3.5, C: 0 },
    'arr-lock': { A: -2.5, B: -2, C: 11.5 }, 'arr-deploy-swap': { A: 9, B: 1.5, C: 9 },
    'brd-step-light': { A: 13, B: 7, C: 1 }, 'brd-run': { A: 7.5, B: 9, C: 4.5 },
    'brd-horror-step': { A: 5.5, B: -3, C: -1 }, 'brd-your-turn': { A: -4.5, B: -1, C: -5.5 },
    'brd-end-turn': { A: -3, B: 0.5, C: 3 }, 'brd-extra': { A: 2.5, B: -1.5, C: 11 },
    'brd-exploit': { A: 3, B: 2, C: -2.5 }, 'clash-begin': { A: 8.5, B: 1, C: 1.5 },
    'clash-win': { A: 5.5, B: 0.5, C: 2.5 },
  };
  const trim = (db, fn) => (db ? (k, t, o) => fn(k.sub(Math.pow(10, db / 20)), t, o || {}) : (k, t, o) => fn(k, t, o || {}));
  const add = (group, id, name, when, now, len, notes, variants) => {
    const vs = {};
    for (const v of Object.keys(variants)) vs[v] = trim((TRIM[id] || {})[v] || 0, variants[v]);
    return Lab.sound({ group, id, name, when, now, len, notes, round: 2, variants: vs, level: TARGET[id] });
  };

  /* ---------- Materials ---------- */
  const NOISE = new WeakMap();
  const noiseBuf = ctx => {
    let b = NOISE.get(ctx);
    if (b) return b;
    const len = ctx.sampleRate * 2, r = Lab.rng(4242);
    b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
    NOISE.set(ctx, b);
    return b;
  };
  // A strike: a burst of noise (dur s) under a low-pass at tone Hz, into dest. The harder the blow, the higher tone.
  const burst = (k, t, dur, tone, dest) => {
    const ctx = k.ctx, src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf(ctx); src.loop = true;
    lp.type = 'lowpass'; lp.frequency.value = tone; lp.Q.value = 0.5;
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + 0.0006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.002, dur));
    g.gain.setValueAtTime(0, t + dur + 0.001);
    src.connect(lp); lp.connect(g); g.connect(dest);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.02);
  };
  /* A strike's force: a smooth pulse whose width sets the blow's brightness (half its strength gone by tone Hz), always
   * the same push, so a body sounds the same loudness each time it is struck; cached by width. */
  const PULSES = new WeakMap();
  const pulseBuf = (ctx, tone) => {
    let byW = PULSES.get(ctx);
    if (!byW) PULSES.set(ctx, byW = {});
    const sr = ctx.sampleRate, sig = Math.max(0.6, (0.187 / tone) * sr), key = sig.toFixed(2);
    if (byW[key]) return byW[key];
    const half = Math.ceil(sig * 4), len = 2 * half + 1, b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0);
    let area = 0;
    for (let i = 0; i < len; i++) { d[i] = Math.exp(-0.5 * Math.pow((i - half) / sig, 2)); area += d[i]; }
    for (let i = 0; i < len; i++) d[i] *= 24 / area;   // the same push whatever its width
    return (byW[key] = b);
  };
  const strike = (k, t, tone, grain, exc, dest) => {
    const ctx = k.ctx, src = ctx.createBufferSource();
    src.buffer = pulseBuf(ctx, tone);
    src.connect(dest);
    src.start(t);
    if (grain) { const g = ctx.createGain(); g.gain.value = grain; g.connect(dest); burst(k, t, exc, tone, g); }
  };
  /* A struck body: a strike through resonances [Hz, amplitude, Q]. Felt and flesh hardly ring (Q 2 to 4), stone little
   * (8 to 12), oak a few tens of milliseconds (12 to 25), bone hollow (18 to 30), porcelain and glass longer (60 to 150),
   * iron and brass longest (150 to 600). Each mode is scaled by Q/f so its amplitude is as written whatever it rings.
   * o: vol, tone (the blow's brightness, Hz), grain (a little noise in the blow, its roughness), exc (that noise's
   * length, s), lp (a low-pass over the whole), pan, verb, wet. */
  const modal = (k, t, modes, o) => {
    o = o || {};
    const ctx = k.ctx, out = ctx.createGain(), ex = ctx.createGain();
    out.gain.value = o.vol == null ? 0.3 : o.vol;
    let tail = out;
    if (o.lp) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.lp; lp.Q.value = 0.5; out.connect(lp); tail = lp; }
    k.route(tail, o);
    for (const [f, a, q] of modes) {
      if (f > ctx.sampleRate / 2.3) continue;
      const bp = ctx.createBiquadFilter(), g = ctx.createGain();
      bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      g.gain.value = a * q / f * 200;
      ex.connect(bp); bp.connect(g); g.connect(out);
    }
    strike(k, t, o.tone || 5000, o.grain == null ? 0.25 : o.grain, o.exc || 0.003, ex);
    return out;
  };
  // The bodies, f the lowest mode.
  const stoneTap = (k, t, f, v, o) => modal(k, t, [[f, 1, 9], [f * 2.31, 0.55, 10], [f * 3.9, 0.3, 11], [f * 5.6, 0.14, 12]], Object.assign({ vol: v, exc: 0.002, tone: 4200, lp: 4500 }, o));
  const oak = (k, t, f, v, o) => modal(k, t, [[f, 1, 16], [f * 2.76, 0.45, 18], [f * 5.4, 0.18, 18]], Object.assign({ vol: v, exc: 0.003, tone: 3500, lp: 3800 }, o));
  const bone = (k, t, f, v, o) => modal(k, t, [[f, 1, 22], [f * 2.4, 0.5, 24], [f * 4.1, 0.22, 26], [f * 6.3, 0.08, 26]], Object.assign({ vol: v, exc: 0.0015, tone: 5000, lp: 4200 }, o));
  const felt = (k, t, f, v, o) => modal(k, t, [[f, 1, 2.5], [f * 1.9, 0.4, 3], [f * 3.3, 0.12, 3]], Object.assign({ vol: v, exc: 0.014, tone: 800 }, o));
  // A blow to a body, a palm, a padded foot: wide and dull, its weight in f.
  const thud = (k, t, f, v, o) => modal(k, t, [[f, 1, 3], [f * 1.9, 0.5, 4], [f * 3.1, 0.25, 5]], Object.assign({ vol: v, exc: 0.012, tone: 900 }, o));
  const porcelain = (k, t, f, v, o) => modal(k, t, [[f, 1, 90], [f * 1.78, 0.4, 85], [f * 2.55, 0.15, 80]], Object.assign({ vol: v, exc: 0.0015, tone: 6000, lp: 3600 }, o));
  const iron = (k, t, f, v, o) => modal(k, t, [[f, 1, 60], [f * 2.31, 0.5, 70], [f * 3.87, 0.28, 80], [f * 5.1, 0.12, 80]], Object.assign({ vol: v, exc: 0.002, tone: 5000, lp: 4000 }, o));
  // A brass disc (a token, a counter): its modes ring long.
  const brassDisc = (k, t, f, v, o) => modal(k, t, [[f, 1, 420], [f * 1.59, 0.55, 380], [f * 2.14, 0.4, 360], [f * 2.65, 0.22, 330], [f * 3.16, 0.12, 300]], Object.assign({ vol: v, exc: 0.0015, tone: 5000, lp: 3600 }, o));
  // A frame drum: a skin's modes and the slap of the hand.
  const drum = (k, t, f, v, o) => {
    modal(k, t, [[f, 1, 11], [f * 1.59, 0.6, 13], [f * 2.14, 0.4, 14], [f * 2.65, 0.25, 14]], Object.assign({ vol: v, exc: 0.006, tone: 1500 }, o));
    k.noise(t, 0.025, { filter: 'bandpass', freq: 1300, q: 0.9, vol: v * 0.25, pan: o && o.pan });
  };

  /* Grit: noise through a band whose loudness flickers (stone ground under a token, sand, a quill, a card's edge). rate:
   * flickers a second; o.to (the band by the end), o.q, o.shape ('swell' rises and falls, 'fall' starts at once). */
  const grit = (k, t, dur, f, v, o) => {
    o = o || {};
    const ctx = k.ctx, src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain(), r = Lab.rng(o.seed || ((Math.random() * 1e6) | 0));
    src.buffer = noiseBuf(ctx); src.loop = true;
    bp.type = 'bandpass'; bp.Q.value = o.q || 1.1;
    bp.frequency.setValueAtTime(f, t);
    if (o.to) bp.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    const steps = Math.max(4, Math.round(dur * (o.rate || 90)));
    for (let i = 1; i <= steps; i++) {
      const x = i / steps, shape = o.shape === 'fall' ? Math.pow(1 - x, 1.5) : Math.sin(Math.PI * x);
      g.gain.linearRampToValueAtTime(v * shape * (0.35 + 0.65 * r()), t + x * dur);
    }
    g.gain.setValueAtTime(0, t + dur + 0.002);
    src.connect(bp); bp.connect(g);
    k.route(g, o);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.03);
    return g;
  };

  /* A breath or a whisper: noise through a voice's formants, gliding from one vowel to another (o.to). 'h' is the
   * breath before a vowel, 's' a hiss. o.attack, o.release (s), o.q (the formants' sharpness), o.lp (default 3.4 kHz). */
  const FORM = {
    u: [[325, 1], [700, 0.35], [2530, 0.06]], o: [[450, 1], [800, 0.6], [2830, 0.08]], a: [[750, 1], [1150, 0.55], [2800, 0.12]],
    e: [[420, 1], [1700, 0.4], [2600, 0.12]], h: [[900, 0.5], [1600, 0.6], [2600, 0.35]], s: [[2600, 0.4], [3600, 0.6], [4800, 0.3]],
  };
  const breath = (k, t, dur, v, o) => {
    o = o || {};
    const ctx = k.ctx, src = ctx.createBufferSource(), out = ctx.createGain(), from = FORM[o.vowel || 'u'], to = FORM[o.to || o.vowel || 'u'];
    src.buffer = noiseBuf(ctx); src.loop = true;
    const a = o.attack == null ? dur * 0.3 : o.attack, rel = o.release == null ? dur * 0.6 : o.release;
    out.gain.value = 0;
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(v, t + a);
    out.gain.setValueAtTime(v, Math.max(t + a, t + dur - rel));
    out.gain.linearRampToValueAtTime(0, t + dur);
    const lp = ctx.createBiquadFilter();   // softened above 3.4 kHz unless told: a whisper, never a hiss
    lp.type = 'lowpass'; lp.frequency.value = o.lp || 3400; out.connect(lp);
    k.route(lp, o);
    from.forEach(([f, amp], i) => {
      const bp = ctx.createBiquadFilter(), g = ctx.createGain();
      bp.type = 'bandpass'; bp.Q.value = o.q || 6;
      bp.frequency.setValueAtTime(f, t);
      bp.frequency.linearRampToValueAtTime(to[i][0], t + dur);
      g.gain.value = amp * 2.2;
      src.connect(bp); bp.connect(g); g.connect(out);
    });
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.03);
    return out;
  };
  // A footfall on stone: the heel, then the ball of the foot, muffled leather, and a scuff.
  const foot = (k, t, v, o) => {
    o = o || {};
    const f = o.f || 150;
    thud(k, t, f, v, { pan: o.pan, tone: 900 });
    thud(k, t + (o.gap || 0.045), f * 1.3, v * 0.55, { pan: o.pan, tone: 1100 });
    grit(k, t + 0.01, 0.05, 1400, v * 0.08, { pan: o.pan, shape: 'fall', rate: 160 });
  };
  // A muffled hand bell: the kit's bell through a low-pass, struck once and damped.
  const mutedBell = (k, t, note, v, o) => {
    o = o || {};
    const lp = k.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = o.lp || 1500; lp.Q.value = 0.5;
    k.route(lp, o);
    k.bell(typeof note === 'number' ? note : N(note), t, { kind: o.kind || 'hand', decay: o.decay || 0.6, vol: v, dest: lp });
  };

  /* ================= Arrange and deploy ================= */
  const AR = 'arrange';
  add(AR, 'arr-swap', 'Two traded in the lineup', 'Arrange: a reserve takes a fielded piece’s place, or two pieces trade places in the lineup.', 'move', 0.4,
    'A: two catalogue cards traded in their drawer. B: two pieces traded in a felt-lined tray. C: two bone counters, clicked past each other.', {
      A: (k, t) => { grit(k, t, 0.09, 2000, 0.05, { pan: -0.3, to: 1700, rate: 140 }); grit(k, t + 0.12, 0.08, 1700, 0.05, { pan: 0.3, to: 2100, rate: 140 }); oak(k, t + 0.2, 520, 0.05, { pan: 0.3 }); },
      B: (k, t) => { felt(k, t, 210, 0.12, { pan: -0.3 }); grit(k, t + 0.04, 0.1, 900, 0.04, { rate: 70 }); felt(k, t + 0.15, 240, 0.12, { pan: 0.3 }); },
      C: (k, t) => { bone(k, t, 980, 0.04, { pan: -0.3 }); grit(k, t + 0.02, 0.07, 1500, 0.025, { rate: 120 }); bone(k, t + 0.1, 1120, 0.035, { pan: 0.25 }); bone(k, t + 0.135, 1060, 0.015, { pan: 0.3 }); },
    });
  add(AR, 'arr-mask-on', 'A disguise put on', 'Placement: the Plaster Mask gives a piece a false face.', 'select', 0.5,
    'A: wet plaster pressed on by a palm. B: a porcelain mask laid on and its tie drawn, a breath behind it. C: a whispered hush.', {
      A: (k, t) => { grit(k, t, 0.14, 520, 0.09, { to: 900, rate: 220, q: 1.4 }); thud(k, t + 0.12, 230, 0.12, { tone: 1400 }); grit(k, t + 0.16, 0.18, 700, 0.03, { shape: 'fall', rate: 60 }); },
      B: (k, t) => { porcelain(k, t, 1650, 0.03); k.noise(t + 0.08, 0.16, { filter: 'bandpass', freq: 1500, to: 2400, q: 1, vol: 0.03, attack: 0.03, hold: true, release: 0.08 }); breath(k, t + 0.12, 0.34, 0.05, { vowel: 'h', to: 'u', attack: 0.05, release: 0.25 }); },
      C: (k, t) => { breath(k, t, 0.42, 0.07, { vowel: 's', to: 'u', attack: 0.04, release: 0.3, q: 4, lp: 2800 }); grit(k, t + 0.05, 0.12, 1800, 0.015, { rate: 80 }); },
    });
  add(AR, 'arr-mask-off', 'A disguise taken off', 'Placement: a piece’s disguise removed.', 'select', 0.4,
    'A: dry plaster peeled away, grains falling. B: the porcelain mask untied and set down on oak. C: the breath drawn in, unmasked.', {
      A: (k, t) => { k.creak(t, 0.12, { freq: 1700, rate: 190, to: 70, q: 3, vol: 0.4 }); const r = R(); for (let i = 0; i < 5; i++) stoneTap(k, t + 0.1 + r() * 0.22, r.range(1600, 2600), 0.05 * (1 - i * 0.12), { pan: r.range(-0.4, 0.4), lp: 3000 }); },
      B: (k, t) => { k.noise(t, 0.12, { filter: 'bandpass', freq: 2300, to: 1500, q: 1, vol: 0.03, attack: 0.02, hold: true, release: 0.06 }); porcelain(k, t + 0.16, 1500, 0.025); oak(k, t + 0.16, 420, 0.05); },
      C: (k, t) => breath(k, t, 0.32, 0.06, { vowel: 'h', to: 'a', attack: 0.24, release: 0.06 }),
    });
  add(AR, 'arr-lock', 'The lineup locked', 'Arrange: the lineup is locked and placement on the board opens.', 'select', 0.6,
    'A: an iron key turned in an old lock, the bolt going home. B: a heavy oak lid closed, its latch caught. C: a leather strap cinched and buckled.', {
      A: (k, t) => { grit(k, t, 0.08, 2600, 0.02, { rate: 160 }); iron(k, t + 0.1, 1250, 0.025); iron(k, t + 0.22, 380, 0.07); thud(k, t + 0.22, 160, 0.1); oak(k, t + 0.22, 140, 0.05, { verb: 'room', wet: 0.12 }); },
      B: (k, t) => { k.noise(t, 0.14, { filter: 'lowpass', freq: 500, vol: 0.05, attack: 0.08, hold: true, release: 0.04 }); oak(k, t + 0.14, 170, 0.12, { verb: 'room', wet: 0.15 }); thud(k, t + 0.14, 110, 0.07); iron(k, t + 0.2, 1100, 0.03); },
      C: (k, t) => { k.creak(t, 0.22, { freq: 420, rate: 55, to: 22, q: 6, vol: 0.3 }); grit(k, t + 0.05, 0.12, 800, 0.03, { rate: 90 }); iron(k, t + 0.27, 950, 0.018, { lp: 2800 }); thud(k, t + 0.3, 260, 0.06); },
    });
  add(AR, 'arr-deploy-swap', 'Two traded on the board', 'Placement: two of your pieces on your rows trade squares.', 'move', 0.4,
    'A: two stone tokens slid on slate and set. B: two weighted pieces on felt, set down muffled. C: two hollow bone knocks with sand between.', {
      A: (k, t) => { grit(k, t, 0.06, 1100, 0.035, { rate: 120 }); stoneTap(k, t + 0.06, 720, 0.06, { pan: -0.3 }); grit(k, t + 0.09, 0.08, 900, 0.03, { rate: 120 }); stoneTap(k, t + 0.17, 650, 0.065, { pan: 0.3 }); },
      B: (k, t) => { grit(k, t, 0.1, 700, 0.03, { rate: 60 }); oak(k, t + 0.08, 300, 0.09, { pan: -0.25, lp: 1800 }); oak(k, t + 0.17, 270, 0.1, { pan: 0.25, lp: 1700 }); },
      C: (k, t) => { bone(k, t, 760, 0.04, { pan: -0.3 }); grit(k, t + 0.03, 0.1, 1700, 0.02, { rate: 200 }); bone(k, t + 0.14, 700, 0.045, { pan: 0.3 }); },
    });

  /* ================= The board ================= */
  const BD = 'board';
  add(BD, 'brd-step-light', 'A light piece steps', 'One of your 1s, 2s or 3s steps one square (opt.rank 1 to 4 lifts it a little).', 'move', 0.2,
    'A: a small stone token set on stone. B: a light footfall, leather on stone. C: a wooden pawn on a felt base, muffled.', {
      A: (k, t, o) => { const r = R(), rk = o.rank || 2; grit(k, t, 0.025, 1300, 0.015, { rate: 200 }); stoneTap(k, t + 0.02, (840 - rk * 40) * r.range(0.96, 1.04), 0.06, { pan: r.range(-0.15, 0.15) }); },
      B: (k, t, o) => { const r = R(), rk = o.rank || 2; foot(k, t, 0.1, { f: (175 - rk * 8) * r.range(0.95, 1.05), gap: 0.04, pan: r.range(-0.15, 0.15) }); },
      C: (k, t, o) => { const r = R(), rk = o.rank || 2; oak(k, t, (400 - rk * 18) * r.range(0.96, 1.04), 0.1, { lp: 1900, exc: 0.005, tone: 2200 }); },
    });
  add(BD, 'brd-run', 'A scout runs', 'Your runner (rank 2) runs several squares in a straight line (opt.n squares, default 4).', 'move', 0.7,
    'A: quick light feet over the stones, a scuffed stop. B: a token slid fast across the joints and set. C: a cloak’s rush with soft feet under it.', {
      A: (k, t, o) => { const n = Math.max(2, o.n || 4), r = R(); let at = t; for (let i = 0; i <= n; i++) { foot(k, at, 0.07 * (i === n ? 1.3 : 1), { f: r.range(160, 185), gap: 0.03, pan: -0.3 + (0.6 * i) / n }); at += 0.085 - i * 0.004; } grit(k, at - 0.06, 0.09, 1200, 0.04, { shape: 'fall', rate: 120, pan: 0.3 }); },
      B: (k, t, o) => { const n = Math.max(2, o.n || 4), d = 0.06; grit(k, t, n * d, 700, 0.05, { to: 1300, rate: 150 }); for (let i = 1; i < n; i++) stoneTap(k, t + i * d, 900, 0.012, { pan: -0.3 + (0.6 * i) / n }); stoneTap(k, t + n * d, 700, 0.06, { pan: 0.3 }); },
      C: (k, t, o) => { const n = Math.max(2, o.n || 4), dur = 0.1 + n * 0.07; k.noise(t, dur, { filter: 'bandpass', freq: 350, to: 1100, glide: dur * 0.6, q: 1.2, vol: 0.06, attack: dur * 0.4, hold: true, release: dur * 0.5 }); for (let i = 0; i < n; i++) foot(k, t + 0.03 + i * 0.075, 0.035, { f: 170, gap: 0.025, pan: -0.25 + (0.5 * i) / n }); },
    });
  add(BD, 'brd-horror-step', 'A horror moves', 'One of the horrors steps or runs (their move).', 'move', 0.45,
    'A: something wet dragged a square. B: a padded foot and its claws on stone. C: a low breath with the step.', {
      A: (k, t) => { grit(k, t, 0.26, 330, 0.1, { to: 520, rate: 230, q: 1.6 }); thud(k, t + 0.24, 170, 0.08, { tone: 1200 }); k.noise(t + 0.24, 0.05, { filter: 'bandpass', freq: 900, q: 1.2, vol: 0.02 }); },
      B: (k, t) => { const r = R(); thud(k, t, 130, 0.2, { tone: 900 }); for (let i = 0; i < 3; i++) bone(k, t + 0.02 + i * 0.014 + r() * 0.006, r.range(1300, 1700), 0.07, { pan: r.range(-0.2, 0.2), lp: 2800 }); },
      C: (k, t) => { breath(k, t, 0.4, 0.09, { vowel: 'o', to: 'u', attack: 0.05, release: 0.3, q: 5 }); thud(k, t + 0.05, 120, 0.1, { tone: 700 }); },
    });
  add(BD, 'brd-your-turn', 'Your turn', 'Your turn begins after the horrors have moved.', null, 0.6,
    'A: a pocket watch’s brass lid clicked open. B: a soldier drawing breath. C: a hand bell, struck once and damped.', {
      A: (k, t) => { k.creak(t, 0.05, { freq: 2100, rate: 220, q: 3, vol: 0.25 }); brassDisc(k, t + 0.04, 1350, 0.03, { lp: 3200 }); oak(k, t + 0.04, 900, 0.06, { lp: 3000 }); },
      B: (k, t) => breath(k, t, 0.42, 0.045, { vowel: 'h', to: 'e', attack: 0.3, release: 0.1 }),
      C: (k, t) => mutedBell(k, t, 'G4', 0.03, { decay: 0.45, lp: 1400 }),
    });
  add(BD, 'brd-end-turn', 'End turn', 'End turn (F): your turn given up before its second action.', 'select', 0.45,
    'A: a quill set back in its glass inkwell. B: a book closed softly. C: a palm laid flat on the table.', {
      A: (k, t) => { porcelain(k, t, 2050, 0.05, { lp: 3000 }); oak(k, t + 0.05, 820, 0.12, { lp: 2800 }); },
      B: (k, t) => { k.paper(t, 0.08, { bright: 2000, vol: 0.05 }); thud(k, t + 0.08, 210, 0.11, { tone: 1300 }); },
      C: (k, t) => { k.noise(t, 0.018, { filter: 'bandpass', freq: 900, q: 0.8, vol: 0.08 }); thud(k, t, 170, 0.08, { tone: 1100 }); },
    });
  add(BD, 'brd-extra', 'An extra action', 'An extra action is given (a Step, a Move, a Strike, an Advance…).', 'extra', 0.9,
    'A: a brass token dropped on oak, spinning down to rest. B: a damped bell and a breath swelling under it. C: a card dealt onto the table.', {
      A: (k, t) => { const f = 780; [0, 0.11, 0.18].forEach((d, i) => brassDisc(k, t + d, f, 0.03 * Math.pow(0.65, i))); let at = t + 0.22, gap = 0.045; for (let i = 0; i < 14 && gap > 0.006; i++) { brassDisc(k, at, f, 0.008 * (1 - i / 16), { exc: 0.0008 }); at += gap; gap *= 0.84; } oak(k, at, 600, 0.02); },
      B: (k, t) => { mutedBell(k, t, 'D5', 0.035, { decay: 0.7, lp: 1700 }); breath(k, t + 0.05, 0.6, 0.04, { vowel: 'a', to: 'o', attack: 0.25, release: 0.3, q: 8 }); },
      C: (k, t) => { k.noise(t, 0.012, { filter: 'bandpass', freq: 2300, q: 1, vol: 0.07 }); grit(k, t + 0.01, 0.07, 2000, 0.04, { rate: 150, shape: 'fall' }); oak(k, t + 0.07, 640, 0.04); },
    });
  add(BD, 'brd-exploit', 'A free step offered', 'Exploitation: after beating a face-up horror, another piece may step one square.', null, 0.5,
    'A: a latch lifted and a door easing ajar. B: a whispered go. C: two taps on a frame drum.', {
      A: (k, t) => { iron(k, t, 1050, 0.05, { lp: 2800 }); k.creak(t + 0.05, 0.32, { freq: 560, rate: 60, to: 24, q: 9, vol: 0.5, seed: 21 }); k.creak(t + 0.05, 0.32, { freq: 1150, rate: 60, to: 24, q: 9, vol: 0.25, seed: 21 }); },
      B: (k, t) => { breath(k, t, 0.06, 0.05, { vowel: 'h', attack: 0.01, release: 0.04 }); breath(k, t + 0.05, 0.26, 0.08, { vowel: 'o', to: 'u', attack: 0.03, release: 0.2, q: 5 }); },
      C: (k, t) => { drum(k, t, 150, 0.1, { pan: -0.1 }); drum(k, t + 0.11, 150, 0.14, { pan: 0.1 }); },
    });

  /* ================= The clash ================= */
  const CL = 'clash';
  add(CL, 'clash-begin', 'Contact', 'An attack: the two pieces meet and turn face up (the white contact frame).', 'select', 0.3,
    'A: two stone tokens struck together, dust off them. B: blades meeting, muted, and the weight behind them. C: a heavy blow to a body.', {
      A: (k, t) => { stoneTap(k, t, 520, 0.12, { pan: -0.15 }); stoneTap(k, t + 0.003, 615, 0.11, { pan: 0.15 }); grit(k, t + 0.01, 0.08, 900, 0.03, { shape: 'fall', rate: 100 }); },
      B: (k, t) => { modal(k, t, [[1350, 1, 180], [2280, 0.5, 200], [3150, 0.25, 220]], { vol: 0.05, lp: 3000 }); grit(k, t, 0.06, 2100, 0.03, { shape: 'fall', rate: 180 }); thud(k, t + 0.01, 140, 0.14); },
      C: (k, t) => { thud(k, t, 110, 0.2, { tone: 800 }); k.noise(t, 0.014, { filter: 'bandpass', freq: 750, q: 0.7, vol: 0.14 }); k.creak(t + 0.03, 0.08, { freq: 360, rate: 60, to: 30, q: 6, vol: 0.2 }); },
    });
  add(CL, 'clash-win', 'Your piece wins', 'Your piece wins its attack or defence: the horror falls.', 'win', 0.9,
    'A: the horror’s stone token knocked off, falling and rolling to rest. B: a heavy blow, and the horror’s last breath. C: a blow, and the horror crumbling to dust.', {
      A: (k, t) => { stoneTap(k, t, 560, 0.14); thud(k, t, 120, 0.12); const r = R(); let at = t + 0.16, gap = 0.12; for (let i = 0; i < 5; i++) { stoneTap(k, at, r.range(470, 560), 0.09 * Math.pow(0.6, i), { pan: 0.1 + i * 0.05, verb: 'room', wet: 0.1 }); at += gap; gap *= 0.6; } grit(k, at - 0.04, 0.2, 800, 0.02, { shape: 'fall', rate: 70, pan: 0.3 }); },
      B: (k, t) => { thud(k, t, 110, 0.28, { tone: 800 }); k.noise(t, 0.014, { filter: 'bandpass', freq: 800, q: 0.7, vol: 0.08 }); breath(k, t + 0.12, 0.6, 0.1, { vowel: 'o', to: 'u', attack: 0.05, release: 0.45, q: 5 }); k.creak(t + 0.14, 0.45, { freq: 260, rate: 38, to: 12, q: 4, vol: 0.25 }); },
      C: (k, t) => { thud(k, t, 110, 0.14, { tone: 900 }); oak(k, t, 150, 0.08, { verb: 'room', wet: 0.12 }); const r = R(); for (let i = 0; i < 16; i++) stoneTap(k, t + 0.08 + r() * 0.55, r.range(900, 2200), 0.045 * (0.4 + 0.6 * r()), { pan: r.range(-0.5, 0.5), lp: 2600 }); k.noise(t + 0.06, 0.65, { filter: 'lowpass', freq: 900, vol: 0.06, attack: 0.03, release: 0.5 }); },
    });
})(typeof self !== 'undefined' ? self : this);
