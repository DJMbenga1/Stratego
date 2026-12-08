/* Sound Lab, round 3 (8 Dec 2026): the seven sounds the owner sent back twice (picks.js, round: 3), made again. A
 * definition here replaces the earlier one with the same id (engine.js, Lab.sound).
 *
 * Each has three new ideas (A, B, C), none of them a round-1 or round-2 idea again, and all in the owner's direction:
 * "more realistic, less 8-bit sounding, more haunting". Bodies are noise rung through the resonances of things (oak,
 * cork, leather, pewter, steel, bone, stone), breaths through the formants of a voice, cloth torn fibre by fibre, a
 * wood fire made sample by sample (crackles of many sizes, each ringing at its own pitch, over a soft roar and hiss
 * that breathe); tones only as a drone, a bell or a heart. Highs kept soft. The fight-won sting is relief in a
 * terrible place, not triumph. Levels (loudest 100 ms, LUFS) near the sounds they replace: the sting −27, a choice
 * −36, a descent resumed −35, a room −33 (the long fire −35), the stare −36, a recruit −31. */
(function (root) {
  'use strict';
  const Lab = root.Lab;
  const N = Lab.note, hz = Lab.hz;
  const R = () => Lab.rng((Math.random() * 1e9) | 0);

  /* ---------- Building blocks (round 2's, sfx-2a.js, so this file stands alone) ---------- */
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

  /* ---------- New building blocks ---------- */
  // A buffer made here, played at t through o's routing at o.vol.
  const play = (k, buf, t, o) => {
    const s = k.ctx.createBufferSource();
    s.buffer = buf;
    let n = s;
    if (o.lp) { const f = filt(k.ctx, 'lowpass', o.lp, 0.5); n.connect(f); n = f; }
    n.connect(out(k, o));
    s.start(t);
    return s;
  };
  // A band-pass (RBJ, 0 dB at its peak) for filtering in a loop.
  const bpc = (f, q, sr) => {
    const w = (2 * Math.PI * f) / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al;
    return { b0: al / a0, b2: -al / a0, a1: (-2 * Math.cos(w)) / a0, a2: (1 - al) / a0 };
  };
  // The loudest 100 ms of a channel pair, as RMS.
  const loudest = (Lc, Rc, sr) => {
    const w = Math.floor(sr * 0.1);
    let best = 0;
    for (let s = 0; s + w <= Lc.length; s += Math.floor(w / 2)) {
      let e = 0;
      for (let i = s; i < s + w; i++) { const m = (Lc[i] + Rc[i]) / 2; e += m * m; }
      best = Math.max(best, e / w);
    }
    return Math.sqrt(best) || 1;
  };

  /* A wood fire, made sample by sample. Crackles come in clusters, their sizes many small and a few large (a large one
   * a lower, longer pop of sap, sometimes with a short fizz after it), each ringing at its own pitch like a split of
   * wood; under them the flame's low roar, a body of it a small speaker can play, and a soft hiss, all breathing
   * together with a slow swell and a quicker flicker. o: rate (clusters a second), bed (the roar's loudness against
   * the loudest crackles), hiss, fadeIn, fadeOut, settle (a log settling at that time: a burst of small crackles),
   * level (the loudest 100 ms, RMS). */
  const fireBuf = (ctx, dur, o) => {
    const sr = ctx.sampleRate, n = Math.ceil(sr * dur), r = R();
    const C = [new Float32Array(n), new Float32Array(n)], B = [new Float32Array(n), new Float32Array(n)];
    // The flame's breath: control points every 20 ms, a sum of slow and quick waves and a wandering walk.
    const cp = 0.02, m = Math.ceil(dur / cp) + 2, swell = new Float32Array(m);
    const fr = [0.11 + r() * 0.06, 0.31 + r() * 0.15, 0.9 + r() * 0.5, 2.1 + r() * 1.1], am = [0.32, 0.24, 0.2, 0.14];
    const ph = fr.map(() => r() * 2 * Math.PI);
    let walk = 0;
    for (let i = 0; i < m; i++) {
      let v = 0;
      for (let j = 0; j < 4; j++) v += am[j] * Math.sin(2 * Math.PI * fr[j] * i * cp + ph[j]);
      walk = 0.96 * walk + (r() - 0.5) * 0.1;
      swell[i] = Math.max(0.12, Math.min(1, 0.6 + 0.45 * v + walk));
    }
    const sw = i => { const x = i / sr / cp, a = Math.floor(x), f = x - a; return swell[a] * (1 - f) + swell[Math.min(m - 1, a + 1)] * f; };
    // The bed: a low roar (two one-pole low-passes), a body of it around 420 Hz, and a hiss around 3 kHz, per channel.
    const lpA = 1 - Math.exp((-2 * Math.PI * (o.roarHz || 180)) / sr), bb = bpc(o.bodyHz || 420, 0.9, sr), hb = bpc(3000, 0.8, sr);
    for (let c = 0; c < 2; c++) {
      let l1 = 0, l2 = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0, hx1 = 0, hx2 = 0, hy1 = 0, hy2 = 0;
      const d = B[c], hiss = o.hiss == null ? 0.03 : o.hiss;
      for (let i = 0; i < n; i++) {
        const w = r() * 2 - 1, s = sw(i);
        l1 += lpA * (w - l1); l2 += lpA * (l1 - l2);
        const yb = bb.b0 * w + bb.b2 * x2 - bb.a1 * y1 - bb.a2 * y2; x2 = x1; x1 = w; y2 = y1; y1 = yb;
        const yh = hb.b0 * w + hb.b2 * hx2 - hb.a1 * hy1 - hb.a2 * hy2; hx2 = hx1; hx1 = w; hy2 = hy1; hy1 = yh;
        d[i] = s * (l2 * 9 + yb * 0.55) + s * s * s * yh * hiss;
      }
    }
    // The crackles.
    const crackle = (at, a, pan) => {
      const big = a > 0.42, fc = big ? 380 + r() * 700 : 750 * Math.pow(3, r()), q = big ? 2 + r() * 3 : 1.3 + r() * 2.4;
      const ex = Math.max(8, Math.floor(sr * (big ? 0.0012 + r() * 0.0035 : 0.0003 + r() * 0.001)));
      const ring = Math.floor(sr * Math.min(0.035, (3 * q) / (Math.PI * fc))), f = bpc(fc, q, sr), s0 = Math.floor(at * sr);
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let j = 0; j < ex + ring && s0 + j < n; j++) {
        const x = j < ex ? (r() * 2 - 1) * Math.exp((-4 * j) / ex) : 0;
        const y = f.b0 * x + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
        x2 = x1; x1 = x; y2 = y1; y1 = y;
        const v = a * (y * 2.2 + 0.12 * x);
        C[0][s0 + j] += v * (1 - pan); C[1][s0 + j] += v * (1 + pan);
      }
      // A fizz of sap after some large pops.
      if (big && r() < 0.45) {
        const fl = Math.floor(sr * (0.08 + r() * 0.2)), fz = bpc(2000 + r() * 700, 1.2, sr), fs = s0 + ex;
        let a1 = 0, a2 = 0, b1 = 0, b2 = 0;
        for (let j = 0; j < fl && fs + j < n; j++) {
          const x = (r() * 2 - 1) * Math.exp((-3 * j) / fl) * (0.6 + 0.4 * r());
          const y = fz.b0 * x + fz.b2 * a2 - fz.a1 * b1 - fz.a2 * b2;
          a2 = a1; a1 = x; b2 = b1; b1 = y;
          C[0][fs + j] += a * 0.09 * y * (1 - pan); C[1][fs + j] += a * 0.09 * y * (1 + pan);
        }
      }
    };
    const size = () => Math.min(1, 0.1 * Math.pow(0.02 + 0.98 * r(), -0.6));   // many small, a few large
    let te = 0.2 + r() * 0.3;
    while (te < dur - 0.3) {
      const k = r(), count = k < 0.45 ? 1 : k < 0.8 ? 2 + Math.floor(r() * 3) : 5 + Math.floor(r() * 5), pan = (r() * 2 - 1) * 0.4;
      let tc = te;
      for (let c = 0; c < count && tc < dur - 0.1; c++) { crackle(tc, size() * (0.75 + 0.25 * sw(Math.floor(tc * sr))), pan); tc += 0.003 + r() * (count > 4 ? 0.022 : 0.045); }
      te += -Math.log(1 - r() * 0.97) / (o.rate || 3);
    }
    if (o.settle) for (let c = 0; c < 16; c++) crackle(o.settle + 0.05 + c * (0.012 + r() * 0.03), 0.12 + r() * 0.3, (r() * 2 - 1) * 0.3);
    // Balance: the loudest crackles at 1, the bed at o.bed of them; then the fades and the level.
    const cl = loudest(C[0], C[1], sr), bl = loudest(B[0], B[1], sr), fi = o.fadeIn || 0.5, fo = o.fadeOut || 1.5;
    const buf = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < n; i++) {
        const x = i / sr, e = Math.min(1, x / fi, (dur - x) / fo);
        d[i] = (C[c][i] / cl + (B[c][i] / bl) * (o.bed == null ? 0.4 : o.bed)) * Math.max(0, e);
      }
    }
    const top = loudest(buf.getChannelData(0), buf.getChannelData(1), sr), lv = (o.level || 0.05) / top;
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) d[i] *= lv; }
    return buf;
  };
  const fire = (k, t, dur, o) => play(k, fireBuf(k.ctx, dur, o), t, { lp: 4200, verb: 'room', wet: o.wet == null ? 0.12 : o.wet });

  // A heart: lub and dub, each a low knock in a body (which a small speaker keeps some of) over a falling tone.
  const heart = (k, t, v, o) => {
    o = o || {};
    [[0, 1], [o.gap || 0.26, 0.65]].forEach(([d, a]) => {
      k.thump(t + d, { freq: 46, punch: 1.6, decay: 0.24, vol: v * a * 0.45, verb: o.verb, wet: o.wet });
      body(k, t + d, [[92, 2, 1], [185, 2.4, 0.6], [300, 3, 0.4]], { exc: 0.016, soft: 450, vol: v * a, verb: o.verb, wet: o.wet, pan: o.pan });
    });
  };
  // Cloth torn: a dense, uneven run of tiny snaps through the cloth's bands, slow, then quick, then slow.
  const tear = (k, t, dur, v, o) => {
    o = o || {};
    const ctx = k.ctx, sr = ctx.sampleRate, n = Math.ceil(sr * (dur + 0.05)), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), r = R();
    let i = 0;
    while (i < n - 1) {
      const x = i / n, shape = Math.sin(Math.PI * Math.min(1, x * 1.05 + 0.02)), rate = (o.r0 || 120) + ((o.r1 || 520) - (o.r0 || 120)) * shape;
      const a = (0.35 + 0.65 * r()) * shape, L = 5 + Math.floor(r() * 28);
      for (let j = 0; j < L && i + j < n; j++) d[i + j] += a * (r() * 2 - 1) * Math.exp((-5 * j) / L);
      i += Math.max(1, Math.floor((sr / rate) * (0.3 + 1.4 * r())));
    }
    const s = ctx.createBufferSource(), hi = filt(ctx, 'bandpass', o.f || 1500, 0.8), lo = filt(ctx, 'bandpass', 520, 1.1), lp = filt(ctx, 'lowpass', 3600), g = ctx.createGain();
    s.buffer = b; s.connect(hi); s.connect(lo); hi.connect(lp); lo.connect(lp); lp.connect(g);
    g.gain.value = v;
    k.route(g, o);
    s.start(t);
  };
  // A steel blade drawn along a whetstone: grit rising and falling with the stroke, the blade singing softly under it.
  const hone = (k, t, dur, v, o) => {
    o = o || {};
    burst(k, t, out(k, o), { dur, bp: 1900, q: 1.1, lp: 3800, vol: v * 0.55, attack: dur * 0.35, hold: true, release: dur * 0.45, flutter: 0.55 });
    const ctx = k.ctx, s = src(k, t, dur), g = ctx.createGain(), lp = filt(ctx, 'lowpass', 3600);
    [[1240, 45, 1], [1980, 55, 0.6], [2870, 60, 0.3]].forEach(([f, q, a]) => { const bpf = filt(ctx, 'bandpass', f, q), bg = ctx.createGain(); bg.gain.value = a * 5; s.connect(bpf); bpf.connect(bg); bg.connect(g); });
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v * 0.5, t + dur * 0.4);
    g.gain.linearRampToValueAtTime(0, t + dur);
    g.connect(lp); lp.connect(out(k, o));
  };
  // A heavy drop into still water in a cistern: the plunk, the bubble's ring rising, the dark room after.
  const drop = (k, t, v, o) => {
    o = o || {};
    body(k, t, [[140, 3, 1], [310, 4, 0.4]], { exc: 0.006, soft: 900, vol: v * 0.5, verb: o.verb || 'hall', wet: o.wet == null ? 0.4 : o.wet });
    burst(k, t + 0.004, out(k, { verb: o.verb || 'hall', wet: o.wet == null ? 0.4 : o.wet }), { dur: 0.07, bp: o.f || 420, to: (o.f || 420) * 2.3, q: 14, vol: v * 1.6, attack: 0.002 });
  };

  /* ---------- Levels and registering ---------- */
  // Each variant's trim in dB, set from measure.js so each sits near its target (loudest 100 ms, LUFS).
  const TRIM = {
    'sting-win': { A: -10.2, B: -7.5, C: -7.3 },
    'ui-confirm': { A: 17.1, B: 11.6, C: 13.3 }, 'ui-continue': { A: 1, B: 23.8, C: -5 },
    'map-camp': { A: -12.2, B: -12.5, C: -11.1 }, 'map-recruit': { A: -1.9, B: 12.6, C: 13.6 },
    'san-stare': { A: -3.8, B: 0.3, C: 16.6 }, 'grow-recruit': { A: 13.3, B: 14.2, C: 6.6 },
  };
  const trim = (db, fn) => (db ? (k, t, o) => fn(k.sub(Math.pow(10, db / 20)), t, o || {}) : (k, t, o) => fn(k, t, o || {}));
  const add = (group, id, name, when, now, len, notes, variants) => {
    const vs = {};
    for (const v of Object.keys(variants)) vs[v] = trim((TRIM[id] || {})[v] || 0, variants[v]);
    return Lab.sound({ group, id, name, when, now, len, notes, variants: vs, round: 3 });
  };

  /* ================= The fight won ================= */
  add('stings', 'sting-win', 'A fight won', 'The fight’s end card, won.', 'victory', 4,
    'Relief in a terrible place, not triumph. A: a held breath over a low bowed cluster; the cluster stops, the breath goes out, an open fifth is left in the room. B: a far bell answered by a nearer one, a low hum settling under them, a minor third fading out of it. C: a heart that slows, the dread under it thinning to an open fifth, a breath let go.', {
      A: (k, t) => {
        k.pad([hz(36), hz(43), hz(49)], t, 1.3, { type: 'sawtooth', cutoff: 560, attack: 0.55, release: 0.1, vol: 0.22, voices: 2, detune: 6, verb: 'hall', wet: 0.2 });
        breath(k, t + 0.15, 1.05, 0.09, { f1: 620, f2: 1350 });
        breath(k, t + 1.32, 1.7, 0.12, { out: true, f1: 520, f2: 1150, verb: 'hall', wet: 0.25 });
        k.pad([hz(48), hz(55)], t + 1.3, 1.75, { type: 'triangle', cutoff: 900, attack: 0.7, release: 0.75, vol: 0.13, voices: 2, detune: 4, verb: 'hall', wet: 0.2 });
        farBell(k, t + 1.34, hz(48), 0.12, { lp: 700, decay: 1.7, verb: 'hall', wet: 0.3 });
      },
      B: (k, t) => {
        farBell(k, t, hz(43), 0.17, { lp: 1100, decay: 2.6, verb: 'hall', wet: 0.5, pan: -0.55 });
        farBell(k, t + 0.85, hz(48), 0.17, { lp: 2000, decay: 2.3, verb: 'room', wet: 0.3, pan: 0.45 });
        k.wind(t + 0.1, 3.4, { lo: 180, hi: 520, vol: 0.03, seed: 9 });
        k.pad([hz(36), hz(43), hz(48)], t + 1.0, 2.5, { type: 'sawtooth', cutoff: 760, attack: 0.9, release: 1.1, vol: 0.13, voices: 2, detune: 5 });
        k.pad([hz(51)], t + 1.0, 1.3, { type: 'triangle', cutoff: 700, attack: 0.6, release: 0.7, vol: 0.05, voices: 1 });
      },
      C: (k, t) => {
        [0, 0.5, 1.05, 1.7, 2.45].forEach((d, i) => heart(k, t + d, 0.32 * (1 - i * 0.14), { verb: 'room', wet: 0.15 }));
        k.pad([hz(36), hz(42), hz(43)], t, 1.8, { type: 'sawtooth', cutoff: 480, attack: 0.3, release: 0.8, vol: 0.13, voices: 2, detune: 6 });
        k.pad([hz(48), hz(55)], t + 1.5, 1.6, { type: 'triangle', cutoff: 850, attack: 0.8, release: 0.7, vol: 0.12, voices: 2, detune: 4, verb: 'hall', wet: 0.15 });
        breath(k, t + 2.45, 1.0, 0.1, { out: true, f1: 520, f2: 1150, verb: 'room', wet: 0.2 });
      },
    });

  /* ================= The interface ================= */
  add('interface', 'ui-confirm', 'A choice made', 'Taking a reward, buying at the Trader, accepting a dialog, choosing a rest.', 'select', 0.3,
    'Short and soft, it plays often. A: a wooden token dropped into a wooden bowl. B: a ticket punched. C: a pin pressed into cork.', {
      A: (k, t) => {
        oak(k, t, 640, 0.14, { soft: 2400 });
        body(k, t, [[310, 10, 1], [760, 12, 0.35]], { exc: 0.002, soft: 2000, vol: 0.08 });
        oak(k, t + 0.065, 690, 0.06, { soft: 2400 });
        oak(k, t + 0.105, 700, 0.025, { soft: 2400 });
      },
      B: (k, t) => {
        body(k, t, [[1250, 18, 1], [2300, 22, 0.4]], { exc: 0.002, soft: 3000, vol: 0.05, lp: 3400 });
        felt(k, t, 0.12);
        burst(k, t + 0.004, out(k, {}), { dur: 0.022, bp: 2300, q: 1, lp: 3400, vol: 0.05 });
      },
      C: (k, t) => {
        body(k, t, [[420, 3, 1], [950, 4, 0.3]], { exc: 0.01, soft: 900, vol: 0.2 });
        iron(k, t + 0.002, 3100, 0.008, { lp: 3600 });
      },
    });
  add('interface', 'ui-continue', 'A descent resumed', 'Continue on the title: the saved descent opens where it was left.', null, 2.6,
    'A: a door unbarred and eased open, the air beyond. B: a clock wound, and its ticking starts again. C: a sleeper’s breath catches, and the heart goes on.', {
      A: (k, t) => {
        burst(k, t, out(k, {}), { dur: 0.34, bp: 700, to: 430, q: 1.4, lp: 2200, vol: 0.12, attack: 0.05, hold: true, release: 0.08, flutter: 0.5 });
        oak(k, t + 0.4, 210, 0.2, { soft: 1500, verb: 'room', wet: 0.15 });
        k.creak(t + 0.55, 0.6, { freq: 430, rate: 22, to: 8, q: 9, vol: 0.09, attack: 0.05, release: 0.12 });
        burst(k, t + 0.7, out(k, { verb: 'hall', wet: 0.3 }), { dur: 0.9, lp: 520, vol: 0.12, attack: 0.35, hold: true, release: 0.45, flutter: 0.25 });
      },
      B: (k, t) => {
        for (let i = 0; i < 6; i++) { iron(k, t + i * 0.055, 2500, 0.012, { lp: 3400 }); oak(k, t + i * 0.055, 1300, 0.03); }
        [[0.62, 1500], [1.12, 1100], [1.62, 1500]].forEach(([d, f], i) => {
          oak(k, t + d, f, 0.07 * (1 - i * 0.25), { soft: 2600 });
          body(k, t + d, [[440, 6, 1]], { exc: 0.002, soft: 2000, vol: 0.05 * (1 - i * 0.25) });
        });
      },
      C: (k, t) => {
        breath(k, t, 0.7, 0.1, { f1: 600, f2: 1300 });
        heart(k, t + 1.05, 0.22, { verb: 'room', wet: 0.15 });
        heart(k, t + 1.85, 0.2, { verb: 'room', wet: 0.15 });
      },
    });

  /* ================= The map ================= */
  add('map', 'map-camp', 'Into a rest', 'Entering a Rest site.', 'select', 11.4,
    'A real wood fire, slow and calm. A: a small fire close by, crackling in clusters over a soft roar. B: the same, and a log settling into it halfway with a scatter of sparks. C: a longer, quieter fire to sit by.', {
      A: (k, t) => fire(k, t, 5.5, { rate: 2.6, bed: 0.45, level: 0.05, fadeIn: 0.5, fadeOut: 1.6 }),
      B: (k, t) => {
        fire(k, t, 5.8, { rate: 2.2, bed: 0.45, level: 0.05, fadeIn: 0.5, fadeOut: 1.6, settle: 2.3 });
        oak(k, t + 2.3, 170, 0.14, { soft: 1300, verb: 'room', wet: 0.15 });
        burst(k, t + 2.31, out(k, {}), { dur: 0.3, bp: 520, to: 300, q: 1.2, lp: 1500, vol: 0.1, attack: 0.02, hold: true, release: 0.12, flutter: 0.4 });
        oak(k, t + 2.48, 140, 0.08, { soft: 1100 });
      },
      C: (k, t) => fire(k, t, 11, { rate: 1.9, bed: 0.6, level: 0.04, fadeIn: 1.5, fadeOut: 3, wet: 0.15 }),
    });
  add('map', 'map-recruit', 'Into a recruit’s room', 'Entering a room where a soldier waits to join.', 'select', 1.4,
    'A soldier waits, passing the time. A: a blade drawn twice along a whetstone. B: a spear’s butt grounded twice on stone, mail shifting between. C: dice rattled in a leather cup and thrown on a table.', {
      A: (k, t) => { hone(k, t, 0.42, 0.16, { pan: -0.1, verb: 'room', wet: 0.15 }); hone(k, t + 0.58, 0.48, 0.18, { pan: 0.05, verb: 'room', wet: 0.15 }); },
      B: (k, t) => {
        [0, 0.62].forEach((d, i) => {
          body(k, t + d, [[110, 1.5, 1], [250, 2, 0.6], [520, 2.5, 0.3]], { exc: 0.008, soft: 900, vol: 0.32 - i * 0.04, verb: 'room', wet: 0.2 });
          oak(k, t + d, 340, 0.12, { soft: 1800 });
          iron(k, t + d + 0.01, 1900, 0.02, { lp: 3200 });
        });
        const r = R();
        for (let i = 0; i < 12; i++) iron(k, t + 0.2 + i * 0.022 + r() * 0.01, 1500 + r() * 1100, 0.006 + r() * 0.005, { lp: 3400 });
      },
      C: (k, t) => {
        const r = R();
        for (let i = 0; i < 9; i++) body(k, t + i * 0.032 + r() * 0.012, [[2200 + r() * 800, 9, 1], [3800, 10, 0.3]], { exc: 0.0012, soft: 3600, vol: 0.05 + 0.04 * r(), lp: 3400 });
        burst(k, t, out(k, {}), { dur: 0.32, bp: 620, q: 3, vol: 0.06, attack: 0.02, hold: true, release: 0.1, flutter: 0.7 });
        [0, 0.07, 0.12, 0.2, 0.24, 0.31, 0.37].forEach((d, i) => oak(k, t + 0.5 + d + r() * 0.01, 900 + r() * 450, 0.12 * (1 - i * 0.11), { soft: 3000, lp: 3600, pan: i % 2 ? 0.15 : -0.1 }));
      },
    });

  /* ================= The stare's cost ================= */
  add('sanity', 'san-stare', 'The stare’s cost', 'An Eye in the Wall stares at a piece of yours beside it: the sanity it costs.', 'sanity', 1.6,
    'A: cloth torn slowly, as if something in you gives. B: the candle beside you gutters in a cold draught. C: one heavy drop into a dark cistern.', {
      A: (k, t) => tear(k, t, 0.75, 0.5, { r0: 90, r1: 420 }),
      B: (k, t) => {
        k.wind(t, 0.9, { lo: 260, hi: 640, vol: 0.06, seed: 13, attack: 0.25, release: 0.4 });
        burst(k, t + 0.1, out(k, {}), { dur: 0.7, lp: 650, vol: 0.12, attack: 0.04, hold: true, release: 0.3, flutter: 0.95 });
        burst(k, t + 0.15, out(k, {}), { dur: 0.012, bp: 2200, q: 2, lp: 3200, vol: 0.04 });
        burst(k, t + 0.42, out(k, {}), { dur: 0.01, bp: 1800, q: 2, lp: 3200, vol: 0.03 });
      },
      C: (k, t) => drop(k, t, 0.2, { f: 380 }),
    });

  /* ================= A recruit joins ================= */
  add('growth', 'grow-recruit', 'A recruit joins', 'A recruit joins the army (a Recruit room, a draft, a boon).', 'select', 1.2,
    'A: hands clasped in leather gloves, then two pats on a mailed shoulder. B: a bench creaks as they sit, a pewter tankard set down beside yours. C: a shield hung on the rack with the others.', {
      A: (k, t) => {
        leather(k, t, 0.42, { exc: 0.003, soft: 1600 });
        k.creak(t + 0.04, 0.26, { freq: 520, rate: 35, to: 20, q: 4, vol: 0.07, attack: 0.02, release: 0.06 });
        [0.45, 0.66].forEach(d => { felt(k, t + d, 0.3); iron(k, t + d + 0.006, 2100, 0.018, { lp: 3200 }); });
      },
      B: (k, t) => {
        k.creak(t, 0.3, { freq: 300, rate: 48, to: 18, q: 5, vol: 0.12, attack: 0.03, release: 0.06 });
        oak(k, t + 0.42, 250, 0.28, { soft: 1700, verb: 'room', wet: 0.15 });
        body(k, t + 0.42, [[820, 25, 1], [1350, 30, 0.5], [2100, 30, 0.25]], { exc: 0.0025, soft: 2600, vol: 0.05, lp: 3200 });
        burst(k, t + 0.46, out(k, {}), { dur: 0.25, bp: 600, q: 1.3, lp: 1800, vol: 0.05, attack: 0.02, hold: true, release: 0.12, flutter: 0.6 });
      },
      C: (k, t) => {
        cloth(k, t, 0.18, 0.08);
        oak(k, t + 0.16, 150, 0.36, { soft: 1500, verb: 'room', wet: 0.2 });
        iron(k, t + 0.163, 640, 0.05, { lp: 2600 });
        oak(k, t + 0.38, 168, 0.17, { soft: 1500 });
        oak(k, t + 0.5, 175, 0.07, { soft: 1500 });
      },
    });

  // The building blocks, for the rounds after this one (round-4.js).
  Lab.mat = { R, filt, out, src, burst, body, leather, felt, oak, stoneStep, iron, paper, cloth, drum, whisper, breath, farBell, play, fire, heart, tear, hone, drop };
})(typeof self !== 'undefined' ? self : this);
