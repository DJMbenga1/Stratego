/* Sound Lab, round 2: the interface and the map. The owner's picks and notes (8 Dec 2026) are in picks.js; a definition
 * here replaces the round-1 definition with the same id (engine.js, Lab.sound and Lab.track).
 *
 * The owner sent these eleven back ("None: try again") and asked for effects "more realistic, less 8-bit sounding, more
 * haunting". So nothing here is an oscillator's beep: every body is noise rung through resonances (leather, felt,
 * paper, oak, stone, iron, a drum's skin), a breath or a whisper through the formants of a voice, a fire built grain by
 * grain, or a bell muffled and far off; a tone sits underneath only as a hummed voice or a drum's fall. Highs are kept
 * soft. Three ideas a sound (A, B, C), each near the level of the round-1 sound it replaces (sfx-a.js, TARGET), the
 * button press lower still. */
(function (root) {
  'use strict';
  const Lab = root.Lab;
  const N = Lab.note;
  const R = () => Lab.rng((Math.random() * 1e9) | 0);

  /* ---------- Building blocks ---------- */
  const noiseCache = new WeakMap();
  const noiseBuf = ctx => {
    let b = noiseCache.get(ctx);
    if (b) return b;
    // Even noise: every millisecond holds the same energy, so a knock a few milliseconds long is as loud each time.
    const len = ctx.sampleRate * 2, r = Lab.rng(4242), blk = Math.round(ctx.sampleRate / 1000);
    b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
    for (let i = 0; i < len; i += blk) {
      let e = 0;
      for (let j = i; j < Math.min(len, i + blk); j++) e += d[j] * d[j];
      const g = 0.577 / Math.sqrt(e / blk || 1);
      for (let j = i; j < Math.min(len, i + blk); j++) d[j] *= g;
    }
    noiseCache.set(ctx, b);
    return b;
  };
  const filt = (ctx, type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q == null ? 0.7 : q; return b; };
  // An output at a level, sent through the kit's routing (pan, room).
  const out = (k, o) => { const g = k.ctx.createGain(); g.gain.value = o.vol == null ? 1 : o.vol; k.route(g, o); return g; };
  // A source of noise from t to t + dur (a random place in the buffer each time).
  const src = (k, t, dur) => {
    const s = k.ctx.createBufferSource();
    s.buffer = noiseBuf(k.ctx); s.loop = true;
    s.start(t, Math.random() * 1.8); s.stop(t + dur + 0.05);
    return s;
  };
  /* A burst of noise into dest: o.hp, o.lp, o.bp (with o.q, o.to a sweep) shape it; o.dur, o.attack, o.vol; o.hold
   * holds it and releases over o.release; o.flutter (0 to 1) shakes its loudness (a flame, a scrape, a breath). */
  const burst = (k, t, dest, o) => {
    const ctx = k.ctx, s = src(k, t, o.dur), g = ctx.createGain();
    let n = s;
    if (o.hp) { const f = filt(ctx, 'highpass', o.hp); n.connect(f); n = f; }
    if (o.lp) { const f = filt(ctx, 'lowpass', o.lp, o.lq); n.connect(f); n = f; }
    if (o.bp) {
      const f = filt(ctx, 'bandpass', o.bp, o.q || 1);
      if (o.to) { f.frequency.setValueAtTime(o.bp, t); f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur); }
      n.connect(f); n = f;
    }
    const v = o.vol == null ? 1 : o.vol, a = o.attack || 0.0015;
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    if (o.hold) {
      const rel = Math.min(o.release || 0.05, o.dur - a);
      if (o.flutter) {
        const r = R(), steps = Math.max(2, Math.floor((o.dur - a - rel) / 0.035));
        for (let i = 1; i <= steps; i++) g.gain.linearRampToValueAtTime(v * (1 - o.flutter * r()), t + a + (i * (o.dur - a - rel)) / steps);
      } else g.gain.setValueAtTime(v, t + o.dur - rel);
      g.gain.linearRampToValueAtTime(0, t + o.dur);
    } else {
      g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(o.dur, a + 0.002));
    }
    n.connect(g); g.connect(dest);
    return g;
  };
  /* A struck body: a short knock of noise (o.exc s, softened by a low-pass o.soft Hz) rung through resonances, each
   * [Hz, Q (how long it rings), loudness]. Wood and leather ring a little, stone hardly, iron a long while. */
  const pulseCache = new WeakMap();
  const pulseBuf = (ctx, n) => {
    let m = pulseCache.get(ctx);
    if (!m) pulseCache.set(ctx, m = {});
    if (m[n]) return m[n];
    const b = ctx.createBuffer(1, n + 1, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i <= n; i++) d[i] = Math.sin((Math.PI * i) / n);
    return (m[n] = b);
  };
  const body = (k, t, modes, o) => {
    const ctx = k.ctx, dest = out(k, o), ex = ctx.createGain(), sr = ctx.sampleRate;
    ex.gain.value = 1;
    // The knock: a smooth pulse (as wide as the striker is soft) for a steady weight, and a little noise for its grain.
    const exc = o.exc || 0.004, soft = o.soft || 3000, w = Math.max(0.0002, 0.5 / soft), n = Math.round(w * sr);
    const ps = ctx.createBufferSource(), pg = ctx.createGain();
    ps.buffer = pulseBuf(ctx, n);
    pg.gain.value = Math.sqrt((0.0181 * exc * Math.min(1, (2 * soft) / sr)) / (w / 2));
    ps.connect(pg); pg.connect(ex); ps.start(t);
    burst(k, t, ex, { dur: exc, lp: soft, vol: 0.5 });
    let lp = null;
    if (o.lp) { lp = filt(ctx, 'lowpass', o.lp); lp.connect(dest); }
    for (const [f, q, a] of modes) {
      const b = filt(ctx, 'bandpass', f, q), g = ctx.createGain();
      g.gain.value = a * Math.sqrt((q * 1000) / f);
      ex.connect(b); b.connect(g); g.connect(lp || dest);
    }
    return dest;
  };
  // Materials, struck (v is loudness; o routes).
  const leather = (k, t, v, o) => body(k, t, [[180, 1.6, 1], [420, 2.4, 0.55], [880, 2.5, 0.25]], Object.assign({ exc: 0.006, soft: 1300, vol: v }, o));
  const felt = (k, t, v, o) => body(k, t, [[260, 1.2, 1], [560, 1.6, 0.35]], Object.assign({ exc: 0.012, soft: 800, vol: v }, o));
  const oak = (k, t, f, v, o) => body(k, t, [[f, 7, 1], [f * 2.43, 9, 0.5], [f * 4.6, 11, 0.22]], Object.assign({ exc: 0.003, soft: 2600, vol: v }, o));
  const stoneStep = (k, t, v, o) => {
    o = o || {};
    const f = o.f || 95;
    body(k, t, [[f, 1.4, 1], [f * 2.3, 2, 0.6], [f * 4.6, 2.6, 0.35]], Object.assign({ exc: 0.012, soft: 700, vol: v }, o));
    burst(k, t + 0.012, out(k, o), { dur: 0.07, bp: o.grit || 1300, q: 0.9, vol: v * 0.22, lp: 2800 });   // grit under the sole
  };
  // Iron, brass, steel: long-ringing partials (a buckle, a chain link, a blade), softened on top.
  const iron = (k, t, f, v, o) => body(k, t, [[f, 60, 1], [f * 1.62, 70, 0.6], [f * 2.41, 80, 0.4], [f * 3.3, 90, 0.2]], Object.assign({ exc: 0.0015, soft: 5000, vol: v, lp: 4200 }, o));
  // Paper: a leaf, a card (a band of noise, its loudness flickering).
  const paper = (k, t, dur, v, o) => burst(k, t, out(k, o || {}), Object.assign({ dur, bp: 2200, q: 0.7, lp: 3600, vol: v, attack: 0.006, hold: true, release: dur * 0.5, flutter: 0.6 }, o));
  // Cloth swept (a cloak, a sleeve).
  const cloth = (k, t, dur, v, o) => burst(k, t, out(k, o || {}), Object.assign({ dur, bp: 520, to: 1100, q: 0.8, lp: 2400, vol: v, attack: dur * 0.35, hold: true, release: dur * 0.5, flutter: 0.25 }, o));
  /* A drum: the skin's fall (a low tone dropping), its inharmonic modes, and the slap of the hand on it (which a phone
   * speaker keeps). */
  const drum = (k, t, f, v, o) => {
    o = o || {};
    k.thump(t, { freq: f, punch: 1.5, decay: o.decay || 0.55, vol: v * 0.16, pan: o.pan, verb: o.verb, wet: o.wet });
    body(k, t, [[f * 1.59, 9, 0.6], [f * 2.14, 10, 0.45], [f * 2.65, 11, 0.3], [f * 3.16, 12, 0.2], [f * 4.1, 12, 0.12]], { exc: 0.005, soft: 1500, vol: v * 0.12, pan: o.pan, verb: o.verb, wet: o.wet });
    // The shell's wooden ring and the hand's slap: what a small speaker keeps of a drum.
    body(k, t, [[330, 5, 1], [510, 6, 0.6], [780, 6, 0.3]], { exc: 0.004, soft: 1800, vol: v * 1.5, pan: o.pan, verb: o.verb, wet: o.wet });
    burst(k, t, out(k, { pan: o.pan }), { dur: 0.05, bp: o.slap || 700, q: 0.9, lp: 2400, vol: v * 1.4 });
  };
  /* A whisper or a breath: noise through the formants of a voice, one syllable after another ([vowel, seconds]), the
   * formants gliding between them; a hiss where a consonant would be. */
  const VOW = { a: [750, 1200, 2500], o: [500, 880, 2400], e: [480, 1850, 2550], i: [330, 2150, 2850], u: [360, 760, 2300], h: [900, 1600, 2600], m: [280, 900, 2200] };
  const whisper = (k, t, sylls, o) => {
    o = o || {};
    const ctx = k.ctx, vol = o.vol == null ? 0.2 : o.vol, dest = out(k, o), g = ctx.createGain(), lp = filt(ctx, 'lowpass', o.lp || 3200);
    const total = sylls.reduce((a, s) => a + s[1], 0);
    const s = src(k, t, total + 0.2), pre = filt(ctx, 'highpass', 220);
    s.connect(pre);
    const amps = [1, 0.7, 0.35];
    const fs = [0, 1, 2].map(i => {
      const b = filt(ctx, 'bandpass', VOW[sylls[0][0]][i], 6), bg = ctx.createGain();
      bg.gain.value = amps[i] * 2.5;
      b.frequency.setValueAtTime(VOW[sylls[0][0]][i], t);
      pre.connect(b); b.connect(bg); bg.connect(g);
      return b;
    });
    g.connect(lp); lp.connect(dest);
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    let at = t;
    sylls.forEach(([v, d], j) => {
      VOW[v].forEach((f, i) => fs[i].frequency.linearRampToValueAtTime(f * (o.shift || 1), at + Math.min(0.06, d / 3)));
      const peak = vol * (j === 0 ? 1 : 0.85);
      g.gain.linearRampToValueAtTime(peak, at + Math.min(0.05, d / 3));
      g.gain.linearRampToValueAtTime(peak * 0.7, at + d * 0.65);
      g.gain.linearRampToValueAtTime(peak * 0.12, at + d);
      if (o.hiss !== false && j % 2 === 0) burst(k, at, dest, { dur: 0.05, bp: 2600, q: 1.4, lp: 3800, vol: vol * 0.35 });
      at += d;
    });
    g.gain.linearRampToValueAtTime(0, at + 0.06);
    return at;
  };
  // A breath drawn in or let out: one long 'h', swelling (in) or falling (out).
  const breath = (k, t, dur, v, o) => {
    o = o || {};
    const ctx = k.ctx, dest = out(k, o), g = ctx.createGain(), s = src(k, t, dur);
    const b1 = filt(ctx, 'bandpass', o.f1 || 700, 1.2), b2 = filt(ctx, 'bandpass', o.f2 || 1500, 1.5), lp = filt(ctx, 'lowpass', 2600);
    s.connect(b1); s.connect(b2); b1.connect(g); b2.connect(g); g.connect(lp); lp.connect(dest);
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    if (o.out) { g.gain.linearRampToValueAtTime(v, t + dur * 0.15); g.gain.linearRampToValueAtTime(0, t + dur); }
    else { g.gain.linearRampToValueAtTime(v, t + dur * 0.8); g.gain.linearRampToValueAtTime(0, t + dur); }
  };
  // A bell heard through a floor or under cloth: its highs taken away, a room around it.
  const farBell = (k, t, f, v, o) => {
    o = o || {};
    const lp = filt(k.ctx, 'lowpass', o.lp || 800, 0.5);
    k.route(lp, { verb: o.verb || 'chapel', wet: o.wet == null ? 0.45 : o.wet, pan: o.pan });
    k.bell(f, t, { kind: o.kind || 'church', decay: o.decay || 2.4, vol: v, dest: lp });
  };
  /* A fire, grain by grain: crackles (o.rate a second, now and then a pop with a little fizz after it) over a warm low
   * roar that breathes; it comes up over o.fadeIn and dies away over o.fadeOut. o.spark (Hz) the crackles' colour. */
  const fire = (k, t, dur, v, o) => {
    o = o || {};
    const ctx = k.ctx, sr = ctx.sampleRate, len = Math.floor(sr * dur), buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0), r = R();
    let i = Math.floor(sr * r() * 0.08);
    while (i < len) {
      const big = r() < (o.pops == null ? 0.18 : o.pops), n = big ? 2 + Math.floor(r() * 4) : 1;
      let j = i;
      for (let c = 0; c < n; c++) {
        const L = Math.floor(sr * (0.0006 + r() * (big && c === 0 ? 0.004 : 0.0016))), amp = (big && c === 0 ? 0.9 : 0.3) * (0.35 + 0.65 * r());
        for (let m = 0; m < L && j + m < len; m++) d[j + m] += amp * (r() * 2 - 1) * Math.exp((-5 * m) / L);
        j += Math.floor(sr * (0.006 + r() * 0.03));
      }
      i += Math.floor((sr / (o.rate || 5)) * (0.15 + 1.7 * r()));
    }
    const fi = o.fadeIn || 0.4, fo = o.fadeOut || 1.6;
    const shape = (g, peak) => {
      g.gain.value = 0;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + fi);
      g.gain.setValueAtTime(peak, t + dur - fo);
      g.gain.linearRampToValueAtTime(0, t + dur);
    };
    // The crackles.
    const cs = ctx.createBufferSource(), chp = filt(ctx, 'highpass', 450), clp = filt(ctx, 'lowpass', o.spark || 3000, 0.5), cg = ctx.createGain();
    cs.buffer = buf; cs.connect(chp); chp.connect(clp); clp.connect(cg);
    shape(cg, v);
    k.route(cg, { pan: o.pan, verb: 'room', wet: 0.12 });
    cs.start(t);
    // The roar: low noise whose loudness wanders slowly (the fire breathing), and a faint breath of flame above it.
    const rs = src(k, t, dur), rlp = filt(ctx, 'lowpass', o.roar || 320, 0.6), rbp = filt(ctx, 'bandpass', 900, 0.6), rg = ctx.createGain(), hg = ctx.createGain(), wob = ctx.createGain();
    rs.connect(rlp); rlp.connect(rg); rs.connect(rbp); rbp.connect(hg);
    hg.gain.value = 0.12;
    rg.connect(wob); hg.connect(wob);
    shape(wob, v * (o.warm || 1.4));
    const wg = ctx.createGain();
    wg.gain.value = 1;
    wg.gain.setValueAtTime(1, t);
    wob.connect(wg);
    for (let x = t; x < t + dur; x += 0.3) wg.gain.linearRampToValueAtTime(0.65 + 0.35 * r(), x + 0.3);
    k.route(wg, { pan: o.pan });
  };

  /* ---------- Levels and registering ---------- */
  // Each variant's trim in dB, set from measure.js so each sits near its round-1 sound's level (momentary LUFS):
  // ui-press −42, ui-confirm −36, ui-card-flip −37, ui-card-hover −44, ui-continue −35, map-step −40, map-elite −29,
  // map-camp −33, map-reading −33, map-event −33, map-recruit −33.
  const TRIM = {
    'ui-press': { A: 13.5, B: 11, C: 10 }, 'ui-confirm': { A: 1.5, B: 1, C: -15 }, 'ui-card-flip': { A: 3.5, B: -0.5, C: -2.5 },
    'ui-card-hover': { A: 2.5, B: 2, C: -1 }, 'ui-continue': { A: 0, B: -3.5, C: -20 },
    'map-step': { A: 10, B: -1, C: 12 }, 'map-elite': { A: 0.5, B: 1.5, C: -10 }, 'map-camp': { A: -3.5, B: -2, C: -5 },
    'map-reading': { A: -2, B: -19, C: 0 }, 'map-event': { A: 3.5, B: 15, C: 9.5 }, 'map-recruit': { A: 14.5, B: 7.5, C: 2 },
  };
  const trim = (db, fn) => (db ? (k, t, o) => fn(k.sub(Math.pow(10, db / 20)), t, o || {}) : (k, t, o) => fn(k, t, o || {}));
  const add = (group, id, name, when, now, len, notes, variants) => {
    const vs = {};
    for (const v of Object.keys(variants)) vs[v] = trim((TRIM[id] || {})[v] || 0, variants[v]);
    return Lab.sound({ group, id, name, when, now, len, notes, variants: vs, round: 2 });
  };

  /* ================= Interface ================= */
  const UI = 'interface';
  add(UI, 'ui-press', 'A button pressed', 'Any ordinary button or key is used: a tab, a page, a pick in a list.', 'tick', 0.1,
    'Plays on every button, so barely there and with no note: A, a fingertip on a leather-bound ledger; B, a felt-padded key going down; C, the edge of a card pressed flat.', {
      A: (k, t) => leather(k, t, 0.1),
      B: (k, t) => felt(k, t, 0.12),
      C: (k, t) => { burst(k, t, out(k, {}), { dur: 0.02, bp: 1300, q: 0.8, lp: 2400, vol: 0.05 }); felt(k, t + 0.004, 0.06); },
    });
  add(UI, 'ui-confirm', 'A choice made', 'Taking a reward, buying at the Trader, accepting a dialog, choosing a rest.', 'select', 0.8,
    'A: a wax seal pressed into paper. B: a signature, and the pen set down. C: a bell under cloth, once.', {
      A: (k, t) => {
        leather(k, t, 0.22, { soft: 900 });
        burst(k, t + 0.01, out(k, {}), { dur: 0.14, bp: 650, to: 330, q: 2.2, lp: 1600, vol: 0.12, attack: 0.01, hold: true, release: 0.08 });
        paper(k, t, 0.05, 0.05);
      },
      B: (k, t) => {
        burst(k, t, out(k, {}), { dur: 0.16, bp: 1900, q: 1.3, lp: 2900, vol: 0.06, attack: 0.01, hold: true, release: 0.04, flutter: 0.8 });
        oak(k, t + 0.2, 280, 0.12, { verb: 'room', wet: 0.1 });
      },
      C: (k, t) => { farBell(k, t, N('G3'), 0.11, { lp: 1300, decay: 1.2, verb: 'room', wet: 0.3 }); felt(k, t, 0.1); },
    });
  add(UI, 'ui-card-flip', 'A card turned up', 'A draft or offer card turns face up: spoils, recruits, the Trader’s stock, the Reading Room’s shelf.', null, 0.6,
    'A: a stiff card snapped over onto felt. B: a card slid out and laid on oak. C: a card turned, and a breath beneath it.', {
      A: (k, t) => {
        burst(k, t, out(k, {}), { dur: 0.03, bp: 2500, q: 0.8, lp: 3400, vol: 0.14 });
        body(k, t + 0.028, [[420, 2, 1], [950, 3, 0.45]], { exc: 0.005, soft: 1700, vol: 0.12 });
      },
      B: (k, t) => { paper(k, t, 0.12, 0.06, { bp: 1700, to: 1200 }); oak(k, t + 0.12, 330, 0.1); },
      C: (k, t) => { paper(k, t, 0.09, 0.06); breath(k, t + 0.03, 0.4, 0.05, { out: true, f1: 600, f2: 1200, verb: 'room', wet: 0.2 }); },
    });
  add(UI, 'ui-card-hover', 'A card leant towards', 'The pointer comes over an offered card and it tilts.', null, 0.15,
    'Very quiet. A: card stock bending. B: a card shifting on felt. C: a held breath, let go.', {
      A: (k, t) => k.creak(t, 0.06, { freq: 1050, rate: 110, to: 70, q: 3.5, vol: 1, attack: 0.01, release: 0.02 }),
      B: (k, t) => paper(k, t, 0.07, 0.03, { bp: 1500, lp: 2500 }),
      C: (k, t) => breath(k, t, 0.13, 0.03, { out: true, f1: 650, f2: 1300 }),
    });
  add(UI, 'ui-continue', 'A descent resumed', 'Continue on the title: the saved descent opens where it was left.', null, 2,
    'A: a heavy book opened at its ribbon. B: a match struck and a candle taking again. C: a bell far below, and a breath drawn.', {
      A: (k, t) => {
        k.creak(t, 0.2, { freq: 480, rate: 60, to: 22, q: 5, vol: 0.08, attack: 0.02, release: 0.05 });
        leather(k, t + 0.18, 0.3, { soft: 900, verb: 'room', wet: 0.15 });
        paper(k, t + 0.24, 0.18, 0.06, { bp: 1900 });
      },
      B: (k, t) => {
        burst(k, t, out(k, {}), { dur: 0.11, bp: 1700, to: 2900, q: 1.5, lp: 3400, vol: 0.11, attack: 0.01, hold: true, release: 0.03, flutter: 0.7 });
        burst(k, t + 0.1, out(k, {}), { dur: 0.7, lp: 650, vol: 0.18, attack: 0.04, hold: true, release: 0.5, flutter: 0.35 });
      },
      C: (k, t) => { farBell(k, t, N('G3'), 0.2, { lp: 1200, decay: 1.6, verb: 'hall', wet: 0.5 }); breath(k, t + 0.35, 0.9, 0.05, { f1: 650, f2: 1250, verb: 'room', wet: 0.2 }); },
    });

  /* ================= The map ================= */
  const MAP = 'map';
  add(MAP, 'map-step', 'Travelling', 'The marker travels the path to the chosen room.', 'tick', 1.8,
    'A: two slow steps on gritty stone. B: a cloak brushing, and a step. C: two steps far off down a long corridor.', {
      A: (k, t) => { stoneStep(k, t, 0.16, { pan: -0.12, verb: 'room', wet: 0.1 }); stoneStep(k, t + 0.36, 0.14, { pan: 0.12, f: 102, grit: 1450, verb: 'room', wet: 0.1 }); },
      B: (k, t) => { cloth(k, t, 0.28, 0.06); stoneStep(k, t + 0.16, 0.14, { verb: 'room', wet: 0.1 }); },
      C: (k, t) => { stoneStep(k, t, 0.13, { pan: -0.3, verb: 'hall', wet: 0.35, lp: 1300 }); stoneStep(k, t + 0.42, 0.11, { pan: -0.2, f: 100, verb: 'hall', wet: 0.4, lp: 1200 }); },
    });
  add(MAP, 'map-elite', 'Into an elite’s room', 'Entering an elite fight’s room.', 'select', 3,
    'Heavier than a fight’s two drum beats. A: three slow ritual drum beats, the last the hardest. B: a chain dragged over stone, then a drum. C: a drum under a low hummed chord.', {
      A: (k, t) => { drum(k, t, 84, 0.22, { verb: 'hall', wet: 0.25 }); drum(k, t + 0.42, 82, 0.24, { verb: 'hall', wet: 0.25 }); drum(k, t + 0.86, 76, 0.32, { verb: 'hall', wet: 0.3, decay: 0.8 }); },
      B: (k, t) => {
        const r = R();
        burst(k, t, out(k, {}), { dur: 0.55, bp: 800, q: 0.9, lp: 2200, vol: 0.07, attack: 0.05, hold: true, release: 0.15, flutter: 0.5 });
        for (let i = 0; i < 8; i++) iron(k, t + i * 0.065 + r() * 0.025, r.range(900, 1500), 0.05 * (0.6 + 0.4 * r()), { pan: -0.3 + i * 0.07 });
        drum(k, t + 0.62, 76, 0.3, { verb: 'hall', wet: 0.3, decay: 0.8 });
      },
      C: (k, t) => {
        drum(k, t, 78, 0.3, { verb: 'hall', wet: 0.3, decay: 0.8 });
        k.choir([N('D3'), N('A3'), N('Eb4')], t + 0.05, 1.7, { vowel: 'u', vol: 0.09, attack: 0.5, release: 0.7, verb: 'hall', wet: 0.35 });
      },
    });
  add(MAP, 'map-camp', 'Into a rest', 'Entering a Rest site.', 'select', 4.2,
    'A slow, soft fire to rest by. A: a small hearth, slow crackles over a warm roar. B: the hearth, a log settling into it. C: embers, low and breathing.', {
      A: (k, t) => fire(k, t, 3.8, 0.22, { rate: 4.5 }),
      B: (k, t) => {
        fire(k, t, 3.8, 0.2, { rate: 4 });
        oak(k, t + 1.2, 190, 0.12, { soft: 1500, verb: 'room', wet: 0.15 });
        oak(k, t + 1.32, 150, 0.1, { soft: 1300 });
        fire(k, t + 1.25, 0.9, 0.2, { rate: 22, pops: 0.05, fadeIn: 0.02, fadeOut: 0.8, roar: 200, warm: 0.3 });
      },
      C: (k, t) => fire(k, t, 3.8, 0.2, { rate: 2.2, pops: 0.1, spark: 2200, roar: 240, warm: 2.2, fadeIn: 0.7, fadeOut: 1.8 }),
    });
  add(MAP, 'map-reading', 'Into a Reading Room', 'Entering a Reading Room.', 'select', 3.6,
    'More mysterious, occult. A: whispers that overlap, and a page turned. B: a low hummed chord and a bell far off. C: a heavy tome opened, the room breathing, one whisper.', {
      A: (k, t) => {
        whisper(k, t, [['a', 0.18], ['i', 0.14], ['o', 0.3]], { vol: 0.2, pan: -0.45, verb: 'chapel', wet: 0.3 });
        whisper(k, t + 0.22, [['e', 0.16], ['u', 0.32]], { vol: 0.17, pan: 0.4, shift: 1.08, verb: 'chapel', wet: 0.3 });
        whisper(k, t + 0.5, [['o', 0.2], ['a', 0.14], ['m', 0.35]], { vol: 0.15, pan: 0.05, shift: 0.92, verb: 'chapel', wet: 0.35 });
        paper(k, t + 1.15, 0.3, 0.09, { bp: 2000 });
      },
      B: (k, t) => {
        k.choir([N('D3'), N('A3'), N('Eb4')], t, 1.9, { vowel: 'u', vol: 0.12, attack: 0.7, release: 0.8, verb: 'hall', wet: 0.4 });
        farBell(k, t + 0.6, N('A3'), 0.18, { lp: 1100, decay: 1.6, verb: 'hall', wet: 0.5 });
      },
      C: (k, t) => {
        leather(k, t, 0.3, { soft: 900, verb: 'room', wet: 0.2 });
        paper(k, t + 0.12, 0.3, 0.07, { bp: 1800 });
        k.wind(t + 0.2, 1.8, { lo: 280, hi: 650, vol: 0.06, verb: 'hall', wet: 0.3 });
        whisper(k, t + 1.1, [['h', 0.12], ['u', 0.2], ['m', 0.3]], { vol: 0.16, pan: 0.3, verb: 'hall', wet: 0.45 });
      },
    });
  add(MAP, 'map-event', 'Into an event', 'Entering an event’s room (something waits there).', 'select', 3,
    'Something waits. A: a candle guttering, a floorboard creaking under a weight. B: three slow knocks from behind the wall. C: a door left ajar, and a whisper.', {
      A: (k, t) => {
        burst(k, t, out(k, {}), { dur: 0.7, lp: 520, vol: 0.14, attack: 0.03, hold: true, release: 0.3, flutter: 0.85 });
        k.creak(t + 0.45, 0.6, { freq: 400, rate: 34, to: 16, q: 7, vol: 0.18, attack: 0.08, release: 0.15, verb: 'room', wet: 0.2 });
      },
      B: (k, t) => {
        const knock = (at, v) => body(k, at, [[150, 3, 1], [360, 5, 0.7], [720, 6, 0.3]], { exc: 0.006, soft: 1000, vol: v, lp: 1500, verb: 'room', wet: 0.3, pan: 0.25 });
        knock(t, 0.32); knock(t + 0.4, 0.3); knock(t + 0.86, 0.36);
      },
      C: (k, t) => {
        k.creak(t, 0.8, { freq: 640, rate: 22, to: 9, q: 11, vol: 0.12, attack: 0.1, release: 0.2, verb: 'room', wet: 0.25, pan: -0.3 });
        whisper(k, t + 0.75, [['h', 0.1], ['e', 0.16], ['o', 0.34]], { vol: 0.2, pan: 0.35, verb: 'hall', wet: 0.4 });
      },
    });
  add(MAP, 'map-recruit', 'Into a recruit’s room', 'Entering a room where a soldier waits to join.', 'select', 1.4,
    'A soldier waits. A: a chair pushed back, boots, a buckle. B: a sword laid on a table. C: a cloak thrown back and a lantern lifted.', {
      A: (k, t) => {
        k.creak(t, 0.22, { freq: 360, rate: 70, to: 45, q: 3.5, vol: 0.12, attack: 0.02, release: 0.05 });
        stoneStep(k, t + 0.3, 0.2, { pan: -0.1, verb: 'room', wet: 0.12 });
        stoneStep(k, t + 0.56, 0.22, { pan: 0.1, f: 100, verb: 'room', wet: 0.12 });
        iron(k, t + 0.6, 2100, 0.06, { pan: 0.1 });
      },
      B: (k, t) => {
        paper(k, t, 0.12, 0.05, { bp: 1200, lp: 2400 });
        oak(k, t + 0.1, 210, 0.2, { soft: 1800, verb: 'room', wet: 0.15 });
        body(k, t + 0.1, [[610, 160, 1], [1580, 180, 0.55], [2870, 200, 0.3]], { exc: 0.0015, soft: 4200, vol: 0.05, lp: 3600, verb: 'room', wet: 0.15 });
      },
      C: (k, t) => {
        cloth(k, t, 0.32, 0.1);
        k.creak(t + 0.3, 0.14, { freq: 850, rate: 30, to: 18, q: 8, vol: 0.05, attack: 0.02, release: 0.04 });
        iron(k, t + 0.42, 1650, 0.06, { pan: 0.2 });
        iron(k, t + 0.47, 2350, 0.035, { pan: 0.2 });
      },
    });
})(typeof self !== 'undefined' ? self : this);
