/* Sound Lab, round 2: Floors IV to VI, and the descent-won sting. The owner's picks and notes (8 Dec 2026) are in
 * picks.js; a definition here replaces the round-1 definition with the same id (engine.js, Lab.sound and Lab.track).
 *
 * The owner sent every floor back: the harpsichord and the tremolo tired the ear, Floor V should be "creepy, low tuned
 * ambience", Floor VI could not be heard (it sat below what a phone speaker plays), fights want more drums and nothing
 * high or whining. So: slow drones and hummed voices, sparse far-off events, no plucked lead, no vibrato or tremolo,
 * nothing held above about 1 kHz; every layer passes a low-pass (dark()), and the body of each sound sits between
 * about 150 Hz and 1 kHz, where a phone can play it. Fights add low drums in a steady pulse; masters add weight. */
(function (root) {
  'use strict';
  const Lab = root.Lab;
  const hz = Lab.hz;
  const freqs = ms => ms.map(hz);
  const HY = (() => { let b = 0; return Lab.HYMN.map(([semi, beats]) => { const n = { beat: b, semi, beats }; b += beats; return n; }); })();
  const HY_AT = new Map(HY.map(n => [n.beat, n]));
  // A triad on a degree of a minor key, its quality from where it stands (semitones from the tonic).
  const QUAL = { 0: [0, 3, 7], 1: [0, 4, 7], 2: [0, 3, 6], 3: [0, 4, 7], 5: [0, 3, 7], 7: [0, 4, 7], 8: [0, 4, 7], 10: [0, 3, 7] };
  const triad = (tonic, semi) => (QUAL[((semi % 12) + 12) % 12] || [0, 3, 7]).map(x => tonic + semi + x);
  // Fold a note into [lo, hi] by octaves: hummed voices stay where a voice hums.
  const fold = (m, lo, hi) => { while (m > hi) m -= 12; while (m < lo) m += 12; return m; };

  /* ---------- Layers and clocks ---------- */
  // A layer on its own trimmed gain, through a low-pass (nothing it plays, dry or in its room, reaches the highs) and
  // a low shelf of shelf dB under 200 Hz (the low end stays, but does not carry the piece: a phone cannot play it).
  function dark(k, gain, cutoff, shelf) {
    const s = k.sub(gain), f = k.ctx.createBiquadFilter(), ls = k.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 0.5;
    ls.type = 'lowshelf'; ls.frequency.value = 200; ls.gain.value = shelf == null ? -6 : shelf;
    f.connect(ls); ls.connect(s.dest);
    return Lab.kit(k.ctx, f);
  }
  // The Fight and Master layers are scheduled only while their level plays (s.level): a muted layer would hold voices
  // for nothing. Something on its own clock rather than the beat's: s[key] holds its next time, gap() the wait after it.
  function clock(s, key, t, sd, first, gap, fn) {
    if (s[key] == null) s[key] = t + first;
    while (s[key] < t + sd) { fn(Math.max(t, s[key])); s[key] += gap(); }
  }

  /* ---------- Instruments ---------- */
  // A drone: a sawtooth and a second wave a few cents apart (o.single: the sawtooth alone) under a low-pass that wanders
  // slowly between o.lo and o.hi (no wobble: one new point every o.every seconds), a resonance at o.res (a cavity).
  function drone(k, fs, t, dur, o) {
    const ctx = k.ctx, lp = ctx.createBiquadFilter(), g = ctx.createGain(), rnd = o.rnd || Math.random;
    lp.type = 'lowpass'; lp.Q.value = o.q || 0.7;
    const lo = o.lo || 300, hi = o.hi || 700, n = Math.max(2, Math.round(dur / (o.every || 6)));
    lp.frequency.setValueAtTime(lo, t);
    for (let j = 1; j <= n; j++) lp.frequency.linearRampToValueAtTime(lo + (hi - lo) * rnd(), t + (dur * j) / n);
    let head = lp;
    if (o.res) {
      const pk = ctx.createBiquadFilter();
      pk.type = 'peaking'; pk.frequency.value = o.res; pk.Q.value = 2.5; pk.gain.value = 7;
      pk.connect(lp); head = pk;
    }
    lp.connect(g);
    k.env(g.gain, t, dur, Object.assign({ attack: 4, release: 4, hold: true }, o));
    k.route(g, o);
    const det = o.detune == null ? 3 : o.detune, nv = o.single ? 1 : 2, per = 1 / Math.sqrt(fs.length * nv) * (o.single ? 0.75 : 1);
    for (const f of fs) for (let v = 0; v < nv; v++) {
      const osc = ctx.createOscillator(), vg = ctx.createGain();
      osc.type = v ? (o.type2 || 'triangle') : (o.type || 'sawtooth');
      osc.frequency.value = f; osc.detune.value = v ? det : -det;
      vg.gain.value = per * (v ? 1.2 : 1);
      osc.connect(vg); vg.connect(head);
      osc.start(t); osc.stop(t + dur + 0.05);
    }
    return g;
  }
  // A hummed voice: a sawtooth through the formants of a closed mouth ('m', 'u', 'o'), no vibrato, under 1.2 kHz. o.glide: a ratio the pitch slides to over the last part of the note (o.glideAt, 0 to 1): keening.
  const HUM = {
    m: [[260, 1, 4], [520, 0.35, 5], [850, 0.12, 6]],
    u: [[320, 1, 5], [700, 0.3, 6], [1050, 0.08, 7]],
    o: [[450, 1, 5], [800, 0.5, 6], [1100, 0.12, 7]],
  };
  function hum(k, fs, t, dur, o) {
    o = o || {};
    const ctx = k.ctx, g = ctx.createGain(), src = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = o.cutoff || 1200; lp.Q.value = 0.5;
    lp.connect(g);
    for (const [ff, amp, q] of HUM[o.vowel || 'm']) {
      const bp = ctx.createBiquadFilter(), bg = ctx.createGain();
      bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = q; bg.gain.value = amp * 2.5;
      src.connect(bp); bp.connect(bg); bg.connect(lp);
    }
    const body = ctx.createBiquadFilter(), bodyG = ctx.createGain();
    body.type = 'lowpass'; body.frequency.value = 260; bodyG.gain.value = o.body == null ? 0.35 : o.body;
    src.connect(body); body.connect(bodyG); bodyG.connect(lp);
    k.env(g.gain, t, dur, Object.assign({ attack: 1, release: 1.5, hold: true }, o));
    k.route(g, o);
    const per = 1.3 / Math.sqrt(fs.length);
    fs.forEach((f, j) => {
      const osc = ctx.createOscillator(), vg = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      if (o.glide) { osc.frequency.setValueAtTime(f, t + dur * (o.glideAt || 0.7)); osc.frequency.exponentialRampToValueAtTime(f * o.glide, t + dur); }
      osc.detune.value = (j % 3) * 2 - 2;   // the voices a little apart, the same each time
      vg.gain.value = per;
      osc.connect(vg); vg.connect(src);
      osc.start(t); osc.stop(t + dur + 0.05);
    });
    return g;
  }
  // A drum: a skin whose pitch falls onto o.freq, the membrane's higher modes (1.59, 2.14) and a shell tone near
  // 5.3 times it so a small speaker hears the stroke, and a slap of noise in the band o.tone. o.decay, o.vol, o.slap.
  function drum(k, t, o) {
    const f = o.freq || 60, dur = o.decay || 0.7, vol = o.vol == null ? 0.25 : o.vol;
    const out = { pan: o.pan, verb: o.verb, wet: o.wet };
    k.tone(f * (o.punch || 1.6), t, dur, Object.assign({ to: f, glide: Math.min(0.07, dur / 4), vol }, out));
    k.tone(f * 1.59 * 1.12, t, dur * 0.4, Object.assign({ to: f * 1.59, glide: 0.05, vol: vol * 0.38 }, out));
    k.tone(f * 2.14, t, dur * 0.25, Object.assign({ vol: vol * 0.24 }, out));
    k.tone(f * 5.3, t, Math.min(0.18, dur * 0.3), Object.assign({ vol: vol * (o.shell == null ? 0.14 : o.shell) }, out));
    k.noise(t, o.skin || 0.07, Object.assign({ filter: 'bandpass', freq: o.tone || f * 5, q: o.q || 1.1, vol: vol * (o.slap == null ? 0.45 : o.slap) }, out));
  }
  // A clay pot struck at its mouth: a low tone that bends up into its note, and a dull knock.
  function pot(k, t, o) {
    const f = o.freq || 180, vol = o.vol == null ? 0.08 : o.vol, out = { pan: o.pan, verb: o.verb, wet: o.wet };
    k.tone(f * 0.78, t, 0.38, Object.assign({ to: f, glide: 0.11, vol }, out));
    k.noise(t, 0.035, Object.assign({ filter: 'bandpass', freq: f * 3.2, q: 1.8, vol: vol * 0.7 }, out));
  }
  // A heavy iron part struck far off: low inharmonic partials (sines, nothing bright), a thud and a dull scrape.
  function clank(k, t, o) {
    const f = o.freq || 110, dur = o.decay || 1.4, vol = o.vol == null ? 0.1 : o.vol, out = { pan: o.pan, verb: o.verb, wet: o.wet };
    [[1, 1, 1], [1.48, 0.7, 0.75], [2.31, 0.5, 0.5], [3.17, 0.36, 0.35]].forEach(([r, a, l]) =>
      k.tone(f * r, t, dur * l, Object.assign({ vol: vol * a }, out)));
    k.thump(t, Object.assign({ freq: f * 0.5, punch: 1.6, decay: 0.22, vol: vol * 1.4 }, out));
    k.noise(t, 0.04, Object.assign({ filter: 'bandpass', freq: Math.min(900, f * 6), q: 1.5, vol: vol * 0.5 }, out));
  }
  // A beam or a hull under strain: inharmonic saws bending down together through a resonance, a scrape of noise in it.
  function groan(k, t, dur, o) {
    const ctx = k.ctx, bp = ctx.createBiquadFilter(), g = ctx.createGain(), f = o.freq || 90, bend = o.bend || 0.86;
    bp.type = 'bandpass'; bp.frequency.value = o.res || 420; bp.Q.value = o.q || 4;
    bp.connect(g);
    k.env(g.gain, t, dur, { attack: dur * 0.35, release: dur * 0.5, hold: true, vol: o.vol == null ? 0.06 : o.vol });
    k.route(g, o);
    [1, 1.37, 2.08, 2.9].forEach((r, j) => {
      const osc = ctx.createOscillator(), vg = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * r, t);
      osc.frequency.exponentialRampToValueAtTime(f * r * bend, t + dur);
      vg.gain.value = 0.6 / (j + 1);
      osc.connect(vg); vg.connect(bp);
      osc.start(t); osc.stop(t + dur + 0.05);
    });
    k.noise(t, dur, { filter: 'bandpass', freq: o.res || 420, q: 5, vol: 0.5, attack: dur * 0.3, release: dur * 0.5, hold: true, seed: o.seed, dest: bp });
  }
  // The sea against the hull: noise whose low-pass opens as it rises and closes as it falls.
  function swell(k, t, rise, fall, o) {
    const f = k.noise(t, rise + fall, { filter: 'lowpass', freq: o.lo, q: 0.5, attack: rise, release: fall, hold: true, vol: o.vol, seed: o.seed, pan: o.pan, verb: o.verb, wet: o.wet });
    f.frequency.setValueAtTime(o.lo, t);
    f.frequency.linearRampToValueAtTime(o.hi, t + rise);
    f.frequency.linearRampToValueAtTime(o.lo * 0.8, t + rise + fall);
    return f;
  }
  // Wind in a passage: band-passed noise in a slow gust, its band wandering (a new point every three seconds).
  function gust(k, t, dur, o) {
    const f = k.noise(t, dur, { filter: 'bandpass', freq: o.lo, q: o.q || 1.4, attack: dur * 0.4, release: dur * 0.45, hold: true, vol: o.vol, seed: o.seed, pan: o.pan, verb: o.verb, wet: o.wet });
    const n = Math.max(2, Math.round(dur / 3)), rnd = o.rnd || Math.random;
    for (let j = 1; j <= n; j++) f.frequency.linearRampToValueAtTime(o.lo + (o.hi - o.lo) * rnd(), t + (dur * j) / n);
    return f;
  }
  // A breath: noise in a band that opens as it is drawn in (o.lo to o.hi) and closes as it is let go, the chest
  // under it a quieter low rush.
  function breathe(k, t, inh, exh, o) {
    const bp = k.noise(t, inh + exh, { filter: 'bandpass', freq: o.lo, q: o.q || 0.8, attack: inh, release: exh, hold: true, vol: o.vol, seed: o.seed, pan: o.pan, verb: o.verb, wet: o.wet });
    bp.frequency.setValueAtTime(o.lo, t);
    bp.frequency.linearRampToValueAtTime(o.hi, t + inh);
    bp.frequency.linearRampToValueAtTime(o.lo * 0.85, t + inh + exh);
    k.noise(t, inh + exh, { filter: 'lowpass', freq: 280, q: 0.5, attack: inh, release: exh, hold: true, vol: o.vol * 0.5, seed: o.seed2, pan: o.pan });
  }
  // A heartbeat, lub and a softer dub, with a body a phone can play: a falling low thump, its second mode, a soft
  // band of noise for the stroke.
  function heart(k, t, o) {
    const f = o.freq || 55, gap = o.gap || 0.3, vol = o.vol == null ? 0.2 : o.vol;
    [[0, 1], [gap, 0.62]].forEach(([d, a]) => {
      const out = { pan: o.pan, verb: o.verb, wet: o.wet };
      k.thump(t + d, Object.assign({ freq: f * (d ? 0.92 : 1), punch: 1.7, decay: 0.26, vol: vol * a }, out));
      k.tone(f * 2.6, t + d, 0.14, Object.assign({ to: f * 2.1, glide: 0.06, vol: vol * a * 0.45 }, out));
      k.noise(t + d, 0.08, Object.assign({ filter: 'bandpass', freq: o.tone || 320, q: 1.2, vol: vol * a * 0.5 }, out));
    });
  }
  // Brass, low: detuned saws under a low-pass that opens with the attack and settles.
  function brass(k, fs, t, dur, o) {
    o = o || {};
    const ctx = k.ctx, lp = ctx.createBiquadFilter(), g = ctx.createGain();
    const c0 = o.from || 180, c1 = o.cutoff || 800, a = o.attack == null ? 0.08 : o.attack;
    lp.type = 'lowpass'; lp.Q.value = 0.9;
    lp.frequency.setValueAtTime(c0, t);
    lp.frequency.exponentialRampToValueAtTime(c1, t + a + 0.06);
    lp.frequency.exponentialRampToValueAtTime(Math.max(c0, c1 * 0.6), t + dur);
    lp.connect(g);
    k.env(g.gain, t, dur, Object.assign({ attack: a, release: Math.min(1.2, dur / 2), hold: true }, o, { attack: a }));
    k.route(g, o);
    const per = 1 / Math.sqrt(fs.length * 2);
    for (const f of fs) for (const d of [-4, 4]) {
      const osc = ctx.createOscillator(), vg = ctx.createGain();
      osc.type = 'sawtooth'; osc.frequency.value = f; osc.detune.value = d;
      vg.gain.value = per;
      osc.connect(vg); vg.connect(lp);
      osc.start(t); osc.stop(t + dur + 0.05);
    }
    return g;
  }

  /* ---------- IV. The Salt Catacombs: B minor, wind and stone ---------- */
  {
    const B1 = 35, B2 = 47;
    // The hummed choir's chords, semitones from B, and where each may go next (a slow walk, never the same loop).
    const CH = { i: [0, 3, 7], VI: [8, 12, 15], iv: [5, 8, 12], v: [7, 10, 14], III: [3, 7, 10], II: [1, 5, 8] };
    const NEXT = { i: ['VI', 'iv', 'v', 'VI', 'III', 'II'], VI: ['iv', 'i', 'III', 'v'], iv: ['v', 'i', 'II', 'VI'], v: ['i', 'VI', 'iv'], III: ['VI', 'iv', 'i'], II: ['i', 'v'] };
    // The Mourner's keening: falling lines, two beats a note, each sliding into the next.
    const LAMENTS = [
      [54, 54, 52, 50, 49, 50, 49, 47, 50, 49, 47, 46, 47, 47, 45, 47],
      [55, 54, 52, 54, 50, 49, 47, 49, 52, 50, 49, 47, 46, 47, 46, 47],
      [54, 52, 54, 50, 52, 49, 50, 47, 49, 47, 46, 45, 46, 47, 47, 47],
    ];
    Lab.track({
      id: 'floor4', floor: 4, round: 2, name: 'The Salt Catacombs', key: 'B minor', tempo: 60,
      mood: 'Galleries cut in salt under the town, the dead turned to the floor as if listening. Wind finds its way through the passages, the stone itself hums, and somewhere far off men are humming too. Salt trickles from the ceiling.',
      layers: {
        map: 'wind through the tunnels, a deep stone drone, a far-off hummed men’s choir, salt trickling, stone settling',
        fight: 'clay and stone drums in a slow, heavy pattern, a frame drum between them, a bowed low B',
        master: 'the Mourner: a low keening that slides from note to note, and a deep drum on every bar',
      },
      setup(L, rnd) {
        return { M: dark(L.map, 0.283, 1700), F: dark(L.fight, 0.7, 2200, -10), X: dark(L.master, 0.26, 1800), chord: 'i', rest: 0, lament: 0, r2: Lab.rng(Math.floor(rnd() * 1e9) + 1) };
      },
      step(L, t, i, s) {
        const { M, F, X } = s, r = s.rnd, r2 = s.r2, beat = s.beat, sd = beat / 4, pos = i % 16, bar = Math.floor(i / 16);
        // Map. The stone's drone, a new one every 32 s (mostly on B, sometimes G or E), each fading over the last.
        if (i % 128 === 0) {
          const sh = i === 0 ? 0 : r.pick([0, 0, 0, -4, -7, -2]);
          drone(M, freqs([B2 + sh, B2 + sh + 7]), t, beat * 32 + 7, { lo: 450, hi: 950, res: 420, attack: 6, release: 7, vol: 0.12, rnd: r, verb: 'salt', wet: 0.3 });
          M.tone(hz(B1 + sh), t, beat * 32 + 7, { type: 'triangle', attack: 6, release: 7, hold: true, vol: 0.025 });
        }
        // The choir, far off: a chord every two bars, walking; now and then it falls silent for a while.
        if (i % 32 === 0) {
          if (s.rest > 0) s.rest--;
          else {
            if (i) s.chord = r.pick(NEXT[s.chord]);
            const ms = CH[s.chord].map(x => fold(B2 + x, 47, 59));
            hum(M, freqs(ms), t, beat * 8 + 1.5, { vowel: r.pick(['m', 'u', 'u']), vol: 0.1, body: 0.12, attack: 2.5, release: 2.5, pan: r.range(-0.3, 0.3), verb: 'salt', wet: 0.55 });
            if (r.chance(0.22)) s.rest = 1 + Math.floor(r() * 2);
          }
        }
        clock(s, 'gust', t, sd, 0.5, () => r.range(7, 14), at =>
          gust(M, at, r.range(12, 18), { lo: r.range(170, 230), hi: r.range(480, 720), q: 1.3, vol: 0.05, seed: r(), rnd: r, pan: r.range(-0.6, 0.6), verb: 'salt', wet: 0.3 }));
        clock(s, 'trickle', t, sd, 6, () => r.range(9, 20), at =>
          M.creak(at, r.range(1.2, 2.8), { freq: r.range(900, 1300), q: 2.2, rate: r.range(28, 45), to: r.range(5, 10), vol: 0.05, attack: 0.3, release: 0.6, seed: Math.floor(r() * 1000) + 1, pan: r.range(-0.8, 0.8), verb: 'salt', wet: 0.4 }));
        clock(s, 'settle', t, sd, 14, () => r.range(18, 40), at =>
          drum(M, at, { freq: 46, decay: 1.2, vol: 0.12, slap: 0.3, tone: 260, pan: r.range(-0.5, 0.5), verb: 'salt', wet: 0.7 }));
        // Fight: the clay drum on one and the and of three, a frame drum on two and four, a pot now and then; a roll
        // into every fourth bar; a bowed low B (a C every eighth bar) under it.
        const fight = s.level >= 1, master = s.level >= 2;
        const roll = bar % 4 === 3 && pos >= 12;
        if (fight) {
          if (pos === 0) drum(F, t, { freq: 56, decay: 1.0, vol: 0.3, tone: 300, slap: 0.4, verb: 'salt', wet: 0.2 });
          if (pos === 10) drum(F, t, { freq: 56, decay: 0.9, vol: 0.2, tone: 300, slap: 0.4, verb: 'salt', wet: 0.2 });
          if ((pos === 4 || pos === 12) && !roll) drum(F, t, { freq: 118, decay: 0.35, vol: 0.15, tone: 620, slap: 0.65, pan: 0.25, verb: 'salt', wet: 0.2 });
          if ((pos === 6 || pos === 14) && !roll && r2.chance(0.4)) drum(F, t, { freq: 118, decay: 0.25, vol: 0.06, tone: 620, slap: 0.65, pan: 0.25, verb: 'salt', wet: 0.2 });
          if ((pos === 7 || pos === 15) && !roll && r2.chance(0.45)) pot(F, t, { freq: r2.pick([176, 196, 165]), vol: 0.09, pan: -0.3, verb: 'salt', wet: 0.25 });
          if (roll) drum(F, t, { freq: 72 - (pos - 12) * 3, decay: 0.45, vol: 0.1 + 0.035 * (pos - 12), tone: 360, slap: 0.5, verb: 'salt', wet: 0.2 });
          if (pos === 0) {
            const n = bar % 8 === 7 ? 1 : 0;
            drone(F, freqs([B1 + n, B2 + n]), t, beat * 3.6, { lo: 300, hi: 520, attack: 0.3, release: 1.2, vol: 0.07, rnd: r2, every: 2, single: true, verb: 'salt', wet: 0.25 });
          }
        }
        // Master: the Mourner's keening, a line of sixteen notes, then another; a deep drum on every bar.
        if (!master) return;
        if (i % 8 === 0) {
          const k = (i / 8) % 16;
          if (k === 0) s.lament = i ? r2.pick([0, 1, 2]) : 0;
          const line = LAMENTS[s.lament], n = line[k], nx = line[(k + 1) % 16];
          hum(X, [hz(n)], t, beat * 2 + 0.25, { vowel: k % 4 < 2 ? 'o' : 'u', vol: 0.13, attack: 0.45, release: 0.4, glide: hz(nx) / hz(n), glideAt: 0.72, verb: 'salt', wet: 0.45 });
          hum(X, [hz(n - 12)], t, beat * 2 + 0.25, { vowel: 'u', vol: 0.06, attack: 0.5, release: 0.4, glide: hz(nx) / hz(n), glideAt: 0.72, verb: 'salt', wet: 0.4 });
        }
        if (pos === 0) drum(X, t, { freq: 40, decay: 1.6, vol: 0.3, tone: 230, slap: 0.35, verb: 'salt', wet: 0.3 });
        if (pos === 8 && bar % 2 === 1) drum(X, t, { freq: 44, decay: 1.2, vol: 0.2, tone: 230, slap: 0.35, verb: 'salt', wet: 0.3 });
      },
    });
  }

  /* ---------- V. The Tide Engine: G, an engine heard through iron ---------- */
  {
    const G1 = 31, G2 = 43;
    Lab.track({
      id: 'floor5', floor: 5, round: 2, name: 'The Tide Engine', key: 'G, a drone more than a key', tempo: 80,
      mood: 'Iron and brass gone green below the waterline: an engine that should have stopped long ago hums on, the sea leans against the hull, beams groan under it, and now and then something heavy shifts in the dark.',
      layers: {
        map: 'the engine’s low hum, the sea’s slow swell, metal groaning far off, a clank at long intervals',
        fight: 'industrial drums: low toms, muffled iron struck on two and four, a piston on every beat',
        master: 'the Climber: a low brass drone creeping by half steps, and heavier iron and drums',
      },
      setup(L, rnd) {
        return { M: dark(L.map, 0.257, 2600), F: dark(L.fight, 0.7, 2000, -10), X: dark(L.master, 0.38, 1500), side: 1, r2: Lab.rng(Math.floor(rnd() * 1e9) + 1) };
      },
      step(L, t, i, s) {
        const { M, F, X } = s, r = s.rnd, r2 = s.r2, beat = s.beat, sd = beat / 4, pos = i % 16, bar = Math.floor(i / 16);
        // Map. The hum: a new one every 24 s, mostly on G, sometimes a half step off it, fading over the last.
        if (i % 128 === 0) {
          const sh = i === 0 ? 0 : r.pick([0, 0, 0, 1, -2, -1]);
          drone(M, freqs([G1 + sh, G2 + sh]), t, beat * 32 + 6, { type: 'sawtooth', type2: 'square', lo: 260, hi: 620, res: 290, attack: 6, release: 6, vol: 0.12, detune: 2, rnd: r, verb: 'engine', wet: 0.3 });
        }
        clock(s, 'sea', t, sd, 0, () => r.range(9, 14), at => {
          s.side = -s.side;
          swell(M, at, r.range(4, 6), r.range(5, 7), { lo: 160, hi: r.range(700, 1100), vol: 0.075, seed: r(), pan: 0.45 * s.side, verb: 'hall', wet: 0.3 });
        });
        clock(s, 'groan', t, sd, 8, () => r.range(14, 30), at =>
          groan(M, at, r.range(2.5, 4.5), { freq: r.range(60, 100), res: r.range(260, 540), q: 5, bend: r.range(0.8, 0.93), vol: 0.065, seed: r(), pan: r.range(-0.7, 0.7), verb: 'hall', wet: 0.6 }));
        clock(s, 'clank', t, sd, 15, () => r.range(16, 36), at => {
          const o = { freq: r.range(90, 140), decay: 1.6, vol: 0.09, pan: r.range(-0.6, 0.6), verb: 'hall', wet: 0.6 };
          clank(M, at, o);
          if (r.chance(0.35)) clank(M, at + r.range(0.35, 0.6), Object.assign({}, o, { vol: 0.06 }));
        });
        clock(s, 'reed', t, sd, 20, () => r.range(20, 40), at =>
          drone(M, freqs(r.chance(0.6) ? [G2, G2 + 7] : [G2, G2 + 1]), at, r.range(8, 12), { type: 'sawtooth', type2: 'sawtooth', lo: 250, hi: 480, attack: 4, release: 5, vol: 0.05, rnd: r, verb: 'engine', wet: 0.35 }));
        // Fight: a piston on every beat, low toms on one, the and of two and three, muffled iron on two and four, a
        // short engine stroke on one and three; a falling fill into every fourth bar.
        if (s.level < 1) return;
        const fill = bar % 4 === 3 && pos >= 12;
        if (pos % 4 === 0) {
          F.thump(t, { freq: 46, punch: 2, decay: 0.22, vol: 0.2 });
          F.noise(t, 0.08, { filter: 'lowpass', freq: 520, vol: 0.035, pan: -0.3 });
        }
        if (pos === 0) drum(F, t, { freq: 68, decay: 0.7, vol: 0.26, tone: 340, slap: 0.45, verb: 'engine', wet: 0.25 });
        if (pos === 6) drum(F, t, { freq: 64, decay: 0.55, vol: 0.18, tone: 340, slap: 0.45, verb: 'engine', wet: 0.25 });
        if (pos === 10) drum(F, t, { freq: 62, decay: 0.6, vol: 0.22, tone: 340, slap: 0.45, verb: 'engine', wet: 0.25 });
        if ((pos === 4 || pos === 12) && !fill) clank(F, t, { freq: 150, decay: 0.6, vol: 0.1, pan: 0.3, verb: 'engine', wet: 0.3 });
        if (fill) drum(F, t, { freq: 84 - (pos - 12) * 6, decay: 0.4, vol: 0.12 + 0.03 * (pos - 12), tone: 380, slap: 0.5, verb: 'engine', wet: 0.25 });
        if (pos === 0 || pos === 8) drone(F, [hz(G1)], t, beat * 1.4, { type: 'sawtooth', lo: 280, hi: 380, attack: 0.03, release: 0.6, vol: 0.06, rnd: r2, every: 1, single: true });
        // Master: the Climber. A low brass drone that creeps by half steps (G, A flat, G, F sharp), heavy iron every
        // other bar, a deep drum on every bar.
        if (s.level < 2) { s.brassOn = false; return; }
        if (i % 64 === 0 || !s.brassOn) {   // on the phrase, or at once when the master's level comes in mid-phrase
          s.brassOn = true;
          const n = [0, 1, 0, -1][Math.floor(i / 64) % 4], left = 64 - (i % 64);
          brass(X, freqs([G2 + n, G2 + n + 7]), t, left * sd + 0.8, { attack: 2.2, release: 1.4, cutoff: 700, from: 160, vol: 0.1, verb: 'engine', wet: 0.3 });
        }
        if (pos === 0 && bar % 2 === 0) clank(X, t, { freq: 72, decay: 2.2, vol: 0.13, verb: 'hall', wet: 0.4 });
        if (pos === 0) drum(X, t, { freq: 44, decay: 1.2, vol: 0.26, tone: 240, slap: 0.35, verb: 'engine', wet: 0.3 });
        if (pos === 8 && bar % 2 === 1) drum(X, t, { freq: 48, decay: 1.0, vol: 0.18, tone: 240, slap: 0.35, verb: 'engine', wet: 0.3 });
      },
    });
  }

  /* ---------- VI. The Sleeper's Vault: C minor, the hymn as a lullaby ---------- */
  {
    const T = 48;                                            // C3, the menu's key
    Lab.track({
      id: 'floor6', floor: 6, round: 2, name: 'The Sleeper’s Vault', key: 'C minor (the menu’s key)', tempo: 50,
      mood: 'The foot of the last stair: something vast is asleep here. Its breath passes through the passage and returns, its heart beats slowly, and voices hum the Congregation’s hymn to it like a lullaby, to keep it under.',
      layers: {
        map: 'the Sleeper’s breath, its slow heart, a low drone, voices humming the hymn as a lullaby',
        fight: 'the heart becomes drums: deeper, twice as fast; a frame drum; a bowed low C that leans to D flat',
        master: 'the Sleeper: the hymn in full on a low organ, the humming voices opened to a choir, a deep drum on every bar',
      },
      setup(L, rnd) {
        return { M: dark(L.map, 0.225, 1500), F: dark(L.fight, 0.71, 1900, -10), X: dark(L.master, 0.25, 1600), plan: 'hymn', heartVol: 0.16, r2: Lab.rng(Math.floor(rnd() * 1e9) + 1) };
      },
      step(L, t, i, s) {
        const { M, F, X } = s, r = s.rnd, r2 = s.r2, beat = s.beat, sd = beat / 4, pos = i % 16, bar = Math.floor(i / 16);
        const hb = Math.floor(i / 4) % 32, round = Math.floor(i / 128), chord = triad(T, Lab.HYMN_CHORDS[Math.floor(hb / 2)]);
        // Each round of the hymn (32 beats, 38 s) the voices choose: all of it, half of it, or only its chords.
        if (i % 128 === 0) {
          s.plan = round === 0 ? 'hymn' : r.pick(['hymn', 'hymn', 'half', 'chords']);
          s.half = r.pick([0, 16]);
          s.heartVol = round === 0 ? 0.16 : r.pick([0.16, 0.16, 0.12, 0.09]);
          drone(M, freqs([T - 12, T - 5]), t, beat * 32 + 6, { lo: 260, hi: 460, attack: 6, release: 6, vol: 0.09, rnd: r, single: true, verb: 'vault', wet: 0.3 });
        }
        clock(s, 'breath', t, sd, 0, () => r.range(8.6, 9.8), at =>
          breathe(M, at, 3.6, 4.4, { lo: 320, hi: r.range(780, 950), q: 0.9, vol: 0.1, seed: r(), seed2: r(), verb: 'vault', wet: 0.3 }));
        if (pos % 4 === 0) heart(M, t, { freq: 55, vol: s.heartVol, gap: 0.32, tone: 330, verb: 'vault', wet: 0.12 });
        if (i % 4 === 0) {
          const n = HY_AT.get(hb);
          const sing = s.plan === 'hymn' || (s.plan === 'half' && hb >= s.half && hb < s.half + 16);
          if (n && sing) hum(M, [hz(T + n.semi)], t, n.beats * beat * 0.98 + 0.25, { vowel: 'u', vol: 0.12, attack: 0.35, release: 0.5, verb: 'vault', wet: 0.45 });
          // (Under the master's organ and voices the chords are theirs.)
          if (hb % 2 === 0 && (s.plan !== 'chords' || hb % 4 === 0) && s.level < 2) {
            hum(M, freqs(chord.map(m => fold(m, 45, 57))), t, beat * (s.plan === 'chords' ? 4 : 2) + 0.45, { vowel: 'm', vol: s.plan === 'chords' ? 0.075 : 0.06, attack: 0.7, release: 0.9, verb: 'vault', wet: 0.5 });
          }
        }
        // Fight: heart-drums, lub-dub twice a bar and once more every other bar, a frame drum between; a bowed low C
        // that leans to D flat every fourth bar.
        if (s.level < 1) return;
        if (pos === 0 || pos === 8) drum(F, t, { freq: 46, decay: 0.55, vol: pos ? 0.24 : 0.28, tone: 320, slap: 0.5, shell: 0.2, verb: 'vault', wet: 0.12 });
        if (pos === 1 || pos === 9) drum(F, t, { freq: 42, decay: 0.5, vol: pos === 1 ? 0.18 : 0.15, tone: 300, slap: 0.45, shell: 0.2, verb: 'vault', wet: 0.12 });
        if (bar % 2 === 1 && pos === 12) drum(F, t, { freq: 46, decay: 0.45, vol: 0.14, tone: 320, slap: 0.5, verb: 'vault', wet: 0.12 });
        if (bar % 2 === 1 && pos === 13) drum(F, t, { freq: 42, decay: 0.4, vol: 0.1, tone: 300, slap: 0.45, verb: 'vault', wet: 0.12 });
        if (pos === 4 || (pos === 14 && r2.chance(0.5))) drum(F, t, { freq: 120, decay: 0.3, vol: 0.08, tone: 560, slap: 0.6, pan: 0.3, verb: 'vault', wet: 0.2 });
        if (pos === 0 && bar % 2 === 0) {
          const n = bar % 4 === 2 ? 1 : 0;
          drone(F, freqs([T - 12 + n, T + n]), t, beat * 8, { lo: 280, hi: 520, attack: 1.2, release: 1.6, vol: 0.06, rnd: r2, every: 3, single: true, verb: 'vault', wet: 0.25 });
        }
        // Master: the Sleeper. The hymn in full on a low organ, its chords under it; the voices open to 'o'.
        if (s.level < 2) return;
        if (i % 4 === 0) {
          const n = HY_AT.get(hb);
          if (n) X.organ([hz(T + n.semi)], t, n.beats * beat * 0.95, { stops: [0.35, 1, 0.5, 0, 0], vol: 0.11, release: 0.3, verb: 'vault', wet: 0.4 });
          if (hb % 2 === 0) {
            X.organ(freqs(chord.map(m => fold(m - 12, 40, 52))), t, beat * 2 - 0.05, { stops: [0.6, 0.8, 0, 0, 0], vol: 0.075, chiff: false, attack: 0.15, release: 0.3, verb: 'vault', wet: 0.45 });
            hum(X, freqs(chord.map(m => fold(m, 48, 60))), t, beat * 2 + 0.4, { vowel: 'o', vol: 0.08, attack: 0.5, release: 0.7, verb: 'vault', wet: 0.5 });
          }
        }
        if (pos === 0) drum(X, t, { freq: 38, decay: 1.4, vol: 0.2, tone: 220, slap: 0.3, verb: 'vault', wet: 0.3 });
      },
    });
  }

  /* ---------- The descent won ---------- */
  // Each variant through a trim (set by measurement: about −27 LUFS at its loudest, as the other stings).
  const TRIM = { A: 0.45, B: 0.4, C: 0.63 };
  const C3 = 48;
  Lab.sound({
    group: 'stings', id: 'sting-descent-won', round: 2, name: 'The descent won', now: null, len: 8,
    when: 'The Sleeper’s Vault cleared: the end screen of a won descent.',
    notes: 'The answer to “The descent ends” (the Sleeper breathing, one bell): earned and haunting, not a fanfare. A: the breath drawn in and never let go, the hymn’s last line resolving to C major. B: bells far above, the humming voices opening into C major. C: the door that shut when the descent began opens again.',
    variants: {
      A: (k0, t) => {   // the breath drawn in, then the hymn's last line on a low organ and choir: Cm, Ab, G, Fm, G, C major
        const k = k0.sub(TRIM.A), b = 0.52, at = t + 1.3;
        breathe(k, t, 1.4, 0.6, { lo: 300, hi: 820, vol: 0.09, seed: 0.31, seed2: 0.62, verb: 'hall', wet: 0.4 });
        const CH = [[0, 3, 7], [-4, 0, 3], [-5, -1, 2], [-7, -4, 0], [-5, -1, 2], [0, 4, 7]];
        let d = 0;
        HY.slice(22).forEach((n, j) => {
          const l = n.beats * b, last = j === 5;
          k.organ([hz(60 + n.semi)], at + d, last ? 2.3 : l * 0.96, { stops: [0.3, 1, 0.4, 0.12, 0], vol: 0.11, release: last ? 1.6 : 0.15, chiff: j === 0, verb: 'hall', wet: 0.45 });
          k.organ(freqs([36 + CH[j][0] + (CH[j][0] < -4 ? 12 : 0)].concat(CH[j].map(x => C3 + x))), at + d, last ? 2.3 : l * 0.98, { stops: [0.4, 0.8, 0.25, 0, 0], vol: 0.08, chiff: false, attack: 0.1, release: last ? 1.8 : 0.15, verb: 'hall', wet: 0.45 });
          if (last) k.choir(freqs([C3, C3 + 7, C3 + 16, C3 + 19]), at + d, 2.5, { vowel: 'o', vol: 0.1, attack: 0.5, release: 1.6, verb: 'hall', wet: 0.5 });
          d += l;
        });
        k.bell(hz(C3), at + d - 2 * b, { kind: 'church', decay: 4, vol: 0.06, pan: -0.3, verb: 'hall', wet: 0.6 });
      },
      B: (k0, t) => {   // the vault's hum, three bells far above, the voices opening: C minor, A flat, C major
        const k = k0.sub(TRIM.B);
        hum(k, freqs([C3, C3 + 3, C3 + 7]), t, 2.6, { vowel: 'm', vol: 0.12, attack: 0.9, release: 0.8, verb: 'hall', wet: 0.45 });
        [[C3, 0.3], [C3 - 5, 1.9], [C3, 3.5]].forEach(([n, d], j) => k.bell(hz(n), t + d, { kind: 'church', decay: 4, vol: 0.065, pan: [-0.4, 0.4, 0][j], verb: 'hall', wet: 0.65 }));
        k.choir(freqs([C3 - 4, C3 + 3, C3 + 8, C3 + 12]), t + 1.9, 2.0, { vowel: 'o', vol: 0.11, attack: 0.6, release: 0.6, verb: 'hall', wet: 0.5 });
        k.choir(freqs([C3, C3 + 7, C3 + 16, C3 + 19]), t + 3.5, 3.2, { vowel: 'o', vol: 0.12, attack: 0.7, release: 2.0, verb: 'hall', wet: 0.5 });
        k.pad(freqs([C3 - 12, C3 - 5]), t + 3.5, 3.6, { type: 'triangle', cutoff: 400, attack: 1, release: 2.2, vol: 0.09, voices: 1 });
        breathe(k, t + 3.6, 0.5, 3.0, { lo: 300, hi: 700, vol: 0.05, seed: 0.17, seed2: 0.44, verb: 'hall', wet: 0.4 });
      },
      C: (k0, t) => {   // the door that shut at the start opens: a bar drawn, a slow creak, air from above, A flat to C major
        const k = k0.sub(TRIM.C);
        clank(k, t, { freq: 118, decay: 0.8, vol: 0.12, pan: -0.2, verb: 'hall', wet: 0.35 });
        k.creak(t + 0.45, 2.3, { freq: 520, rate: 9, to: 24, q: 7, vol: 0.07, attack: 0.3, release: 0.5, seed: 23, verb: 'hall', wet: 0.4 });
        gust(k, t + 1.1, 5.4, { lo: 300, hi: 850, q: 1.2, vol: 0.045, seed: 0.41, rnd: Lab.rng(41), verb: 'hall', wet: 0.3 });
        k.organ(freqs([C3 - 16, C3 - 4, C3, C3 + 3]), t + 1.5, 2.0, { stops: [0.4, 0.9, 0.3, 0.1, 0], vol: 0.12, attack: 0.8, release: 0.4, chiff: false, verb: 'hall', wet: 0.45 });
        k.organ(freqs([C3 - 12, C3, C3 + 7, C3 + 12, C3 + 16]), t + 3.3, 2.6, { stops: [0.4, 0.9, 0.35, 0.12, 0], vol: 0.13, attack: 0.4, release: 1.9, chiff: false, verb: 'hall', wet: 0.5 });
        k.bell(hz(C3 + 12), t + 3.3, { kind: 'church', decay: 3.5, vol: 0.05, pan: 0.3, verb: 'hall', wet: 0.6 });
      },
    },
  });
})(typeof self !== 'undefined' ? self : this);
