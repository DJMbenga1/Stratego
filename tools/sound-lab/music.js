/* Sound Lab: the floors' music and the stings. A prototype to listen to; nothing here is in the game.
 *
 * One theme a floor, in three layers (engine.js, Lab.track): the Map layer always plays; a fight adds the Fight layer;
 * a master's fight adds the Master layer. Each layer sounds through its own trimmed sub-kit (lay()), so its reverb
 * fades with it. The Congregation's hymn (Lab.HYMN) is the descent's leitmotif: a music box in the Marrow Collection,
 * the organ in the Drowned Chapel, a sound from under the floor in the Sleeper's Vault, sung in full when it wakes.
 * Keys walk down from D minor to C minor, the menu's key, so the last floor arrives home. */
(function (root) {
  'use strict';
  const Lab = root.Lab;
  const hz = Lab.hz;

  /* ---------- Shared helpers ---------- */
  // A triad on a degree of a minor key: its quality from where it stands (semitones from the tonic).
  const QUAL = { 0: [0, 3, 7], 1: [0, 4, 7], 2: [0, 3, 6], 3: [0, 4, 7], 5: [0, 3, 7], 7: [0, 4, 7], 8: [0, 4, 7], 10: [0, 3, 7] };
  const triad = (tonic, semi, q) => (q || QUAL[((semi % 12) + 12) % 12] || [0, 3, 7]).map(x => tonic + semi + x);
  const freqs = ms => ms.map(hz);
  // The hymn's notes by the beat each begins on (32 beats).
  const HY = (() => { let b = 0; return Lab.HYMN.map(([semi, beats]) => { const n = { beat: b, semi, beats }; b += beats; return n; }); })();
  const HY_AT = new Map(HY.map(n => [n.beat, n]));
  // Layers, each on its own gain (a trim, set by measurement) so the three sit together.
  const lay = (L, trims) => ({ M: L.map.sub(trims[0]), F: L.fight.sub(trims[1]), X: L.master.sub(trims[2]) });
  // A kit whose output (dry and reverb) passes a low-pass: something heard through stone.
  function muffled(k, cutoff, q) {
    const f = k.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = q || 0.5;
    f.connect(k.dest);
    return Lab.kit(k.ctx, f);
  }
  // A kit through a soft clip, then a low-pass: a choir or organ gone wrong.
  function warped(k, drive, cutoff) {
    const ctx = k.ctx, sh = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), n = 1024, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; curve[i] = Math.tanh(drive * x) / Math.tanh(drive); }
    sh.curve = curve; sh.oversample = '2x';
    lp.type = 'lowpass'; lp.frequency.value = cutoff || 2800;
    sh.connect(lp); lp.connect(k.dest);
    return Lab.kit(ctx, sh);
  }
  // Brass: detuned saws under a low-pass that opens with the attack and closes again.
  function brass(k, fs, t, dur, o) {
    o = o || {};
    const ctx = k.ctx, lp = ctx.createBiquadFilter(), g = ctx.createGain();
    const c0 = o.from || 220, c1 = o.cutoff || 1300, a = o.attack == null ? 0.05 : o.attack;
    lp.type = 'lowpass'; lp.Q.value = 1.1;
    lp.frequency.setValueAtTime(c0, t);
    lp.frequency.exponentialRampToValueAtTime(c1, t + a + 0.06);
    lp.frequency.exponentialRampToValueAtTime(Math.max(c0, c1 * 0.45), t + dur);
    lp.connect(g);
    k.env(g.gain, t, dur, Object.assign({ attack: a, release: Math.min(0.25, dur / 2), hold: true }, o, { attack: a }));
    k.route(g, o);
    const per = 1 / Math.sqrt(fs.length * 2);
    for (const f of fs) for (const d of [-7, 7]) {
      const osc = ctx.createOscillator(), vg = ctx.createGain();
      osc.type = 'sawtooth'; osc.frequency.value = f; osc.detune.value = d;
      if (o.bend) { osc.frequency.setValueAtTime(f, t + dur * 0.4); osc.frequency.exponentialRampToValueAtTime(f * o.bend, t + dur); }
      vg.gain.value = per;
      osc.connect(vg); vg.connect(lp);
      osc.start(t); osc.stop(t + dur + 0.05);
    }
    return g;
  }
  // Bowed tremolo near the bridge (sul ponticello): saws through a high-pass, the loudness shaking.
  function trem(k, fs, t, dur, o) {
    o = o || {};
    const ctx = k.ctx, hp = ctx.createBiquadFilter(), am = ctx.createGain(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = o.hp || 1200; hp.Q.value = 0.7;
    am.gain.value = 0.55; lfo.frequency.value = o.rate || 12; lg.gain.value = 0.45;
    lfo.connect(lg); lg.connect(am.gain);
    hp.connect(am); am.connect(g);
    k.env(g.gain, t, dur, Object.assign({ attack: 0.5, release: 0.7, hold: true }, o));
    k.route(g, o);
    for (const f of fs) {
      const osc = ctx.createOscillator(), vg = ctx.createGain();
      osc.type = 'sawtooth'; osc.frequency.value = f; osc.detune.value = (f % 7) - 3;
      vg.gain.value = 1 / fs.length;
      osc.connect(vg); vg.connect(hp);
      osc.start(t); osc.stop(t + dur + 0.05);
    }
    lfo.start(t); lfo.stop(t + dur + 0.05);
    return g;
  }
  // A breath: noise that swells as its band opens (inhale), then falls and closes (exhale).
  function breath(k, t, inhale, exhale, o) {
    const f = k.noise(t, inhale + exhale, Object.assign({ filter: 'lowpass', freq: o.lo, q: 0.4, attack: inhale, release: exhale, hold: true }, o));
    f.frequency.setValueAtTime(o.lo, t);
    f.frequency.linearRampToValueAtTime(o.hi, t + inhale);
    f.frequency.linearRampToValueAtTime(o.lo * 0.8, t + inhale + exhale);
    return f;
  }
  // A heartbeat: lub, then a softer dub.
  function heart(k, t, o) {
    const f = o.freq || 42, gap = o.gap || 0.27;
    k.thump(t, Object.assign({}, o, { freq: f, punch: 1.8, decay: 0.3 }));
    k.thump(t + gap, Object.assign({}, o, { freq: f * 0.9, punch: 1.6, decay: 0.34, vol: (o.vol || 0.3) * 0.65 }));
  }
  // Knocks on a door far off: n of them, a gap apart.
  function knock(k, t, n, o) {
    for (let j = 0; j < n; j++) {
      const tt = t + j * (o.gap || 0.28) + (j ? (o.drag || 0) * j : 0);
      k.thump(tt, Object.assign({}, o, { freq: o.freq || 150, punch: 1.5, decay: 0.09 }));
      k.noise(tt, 0.04, Object.assign({}, o, { filter: 'lowpass', freq: 650, vol: (o.vol || 0.1) * 0.5 }));
    }
  }
  // A timpani stroke: a slow-falling low thump with a skin of noise.
  function timp(k, f, t, o) {
    k.thump(t, Object.assign({}, o, { freq: f, punch: 1.25, decay: o.decay || 1.1 }));
    k.noise(t, 0.07, Object.assign({}, o, { filter: 'lowpass', freq: 380, vol: (o.vol || 0.2) * 0.35 }));
  }

  /* ---------- I. The Marrow Collection: D minor, a minuet in 3/4 ---------- */
  {
    const T = 50, SPB = 12;                                  // D3; twelve sixteenths a bar
    // A chord every two bars, sixteen bars round: Dm C Bb Am | Dm Gm Bb A.
    const PROG = [[0], [-2, [0, 4, 7]], [-4, [0, 4, 7]], [-5, [0, 3, 7]], [0], [5, [0, 3, 7]], [-4, [0, 4, 7]], [-5, [0, 4, 7]]];
    const ARPS = [[0, 1, 2, 1, 2, 1], [0, 2, 1, 2, 3, 2], [2, 1, 0, 1, 0, -1], [0, 1, 2, 3, 2, 1]];
    Lab.track({
      id: 'floor1', floor: 1, name: 'The Marrow Collection', key: 'D minor, 3/4', tempo: 72,
      mood: 'A library built in 1801, dusty and courteous: a harpsichord minuet over soft strings, a clock, and now and then a music box that remembers the hymn.',
      layers: { map: 'harpsichord minuet, string pad, a slow clock, the hymn on a music box', fight: 'a low pizzicato ostinato and a frame drum', master: 'the Tall Curator: a bowed drone, pages riffled, the clock ticking twice as fast' },
      setup(L, rnd) { return Object.assign(lay(L, [0.48, 0.28, 0.25]), { arp: null, box: false }); },
      step(L, t, i, s) {
        const { M, F, X } = s, r = s.rnd, beat = s.beat, pos = i % SPB, bar = Math.floor(i / SPB), ph = bar % 16;
        const [cr, cq] = PROG[Math.floor(ph / 2)], chord = triad(T, cr, cq);
        if (pos === 0) {
          if (bar % 2 === 0) M.pad(freqs([chord[0] - 12, chord[1], chord[2]]), t, beat * 6 + 1.2, { cutoff: 820, attack: 1.4, release: 1.6, vol: 0.075, detune: 7, verb: 'hall', wet: 0.35 });
          // The harpsichord plays most bars, rests on some (more at the phrase's end).
          s.arp = (ph >= 14 ? r.chance(0.3) : r.chance(0.7)) ? r.pick(ARPS) : null;
          if (bar % 32 === 0) s.box = r.chance(0.8);
        }
        if (s.arp && pos % 2 === 0) {
          const d = s.arp[pos / 2], o = Math.floor(d / 3), n = chord[((d % 3) + 3) % 3] + 12 + 12 * o;
          M.pluck(hz(n), t, { bright: 0.85, decay: 1.1, damp: 0.994, vol: pos === 0 ? 0.13 : 0.09, pan: -0.2, verb: 'room', wet: 0.3 });
          if (pos === 0) M.pluck(hz(chord[0]), t, { bright: 0.7, decay: 1.4, damp: 0.995, vol: 0.08, pan: -0.25, verb: 'room', wet: 0.3 });
        }
        if (pos % 4 === 0) {
          const b = i / 4;
          M.click(t, { freq: b % 2 ? 2200 : 2800, q: 5, vol: 0.05, pan: 0.35, verb: 'room', wet: 0.2 });
          // The music box: the hymn's first two lines in the second half of every 32 bars (96 beats), most rounds.
          const hb = (b % 96) - 54;
          const n = s.box && hb >= 0 && hb < 16 && HY_AT.get(hb);
          if (n) M.bell(hz(T + 24 + n.semi), t, { kind: 'box', decay: 1.8, vol: 0.075, pan: 0.25, verb: 'hall', wet: 0.45 });
          // Fight: a pizzicato bass, root, fifth, octave, and a frame drum.
          const bi = pos / 4;
          F.pluck(hz(chord[0] - 12 + [0, 7, 12][bi]), t, { bright: 0.35, decay: 0.9, damp: 0.991, vol: bi === 0 ? 0.24 : 0.17, pan: 0.1, verb: 'room', wet: 0.2 });
          if (bi === 0) { F.thump(t, { freq: 72, punch: 1.6, decay: 0.3, vol: 0.32 }); F.noise(t, 0.06, { filter: 'lowpass', freq: 900, vol: 0.06 }); }
          if (bi === 2) F.thump(t, { freq: 80, punch: 1.5, decay: 0.2, vol: 0.18 });
        }
        if (pos === 10 && r.chance(0.5)) F.pluck(hz(chord[0] - 12 + 10), t, { bright: 0.35, decay: 0.6, damp: 0.99, vol: 0.12, verb: 'room', wet: 0.2 });
        // Master: the Tall Curator. A bowed drone on D and A, pages riffled, the clock in eighths.
        if (pos === 0 && bar % 4 === 0) X.pad(freqs([T - 12, T - 5]), t, beat * 12 + 1.5, { cutoff: 480, attack: 2, release: 2, vol: 0.12, detune: 12, verb: 'hall', wet: 0.3 });
        if (pos === 0 && r.chance(0.45)) X.paper(t + beat * r.pick([0.5, 1, 1.5, 2]), r.range(0.3, 0.7), { vol: 0.09, bright: 3400, pan: r.range(-0.6, 0.6), seed: bar, verb: 'room', wet: 0.3 });
        if (pos % 2 === 0) X.click(t, { freq: 4200, q: 8, vol: pos % 4 === 0 ? 0.05 : 0.03, pan: -0.3 });
        if (pos === 8 && ph % 4 === 3) X.pluck(hz(T + 13), t, { bright: 0.9, decay: 0.8, damp: 0.993, vol: 0.06, verb: 'room', wet: 0.3 });
      },
    });
  }

  /* ---------- II. The Bindery: A phrygian, a sewing frame ---------- */
  {
    const T = 45;                                            // A2
    const PROG = [[0], [1], [0], [10], [8], [10], [1], [0]];  // Am Bb Am Gm | F Gm Bb Am
    const RHY = [0, 3, 6, 8, 11, 14];
    Lab.track({
      id: 'floor2', floor: 2, name: 'The Bindery', key: 'A phrygian', tempo: 84,
      mood: 'A workshop shut for thirty years that has started again on its own: a sewing frame plucked low, the press coming down, thread drawn tight, and a bowed chord that never quite settles.',
      layers: { map: 'plucked ostinato, the press, thread pulled, a bowed pad', fight: 'a driving sixteenth pulse on low strings and a tom', master: 'the Restorer: brass stabs falling a half step, and metal clanking in the dark' },
      setup(L) { return Object.assign(lay(L, [0.45, 0.39, 0.38]), { thread: -1 }); },
      step(L, t, i, s) {
        const { M, F, X } = s, r = s.rnd, beat = s.beat, pos = i % 16, bar = Math.floor(i / 16), ph = bar % 16;
        const [cr] = PROG[Math.floor(ph / 2)], chord = triad(T, cr);
        if (pos === 0) {
          if (bar % 2 === 0) M.pad(freqs([chord[0] + 12, chord[1] + 12, chord[2] + 12]), t, beat * 8 + 1, { cutoff: 720, attack: 1.3, release: 1.4, vol: 0.06, verb: 'hall', wet: 0.3 });
          M.thump(t, { freq: 48, punch: 2, decay: 0.5, vol: 0.3, verb: 'room', wet: 0.25 });
          s.thread = bar % 2 === 1 ? r.pick([4, 6, 10, 12]) : -1;
          s.thin = ph < 2 || ph >= 14 || r.chance(0.15);
        }
        const k = RHY.indexOf(pos);
        if (k >= 0 && (!s.thin || pos === 0 || pos === 8)) {
          const n = [chord[0], chord[2], chord[0] + 12, chord[0], chord[1] + 12, chord[2]][k];
          M.pluck(hz(n), t, { bright: 0.42, decay: 1.0, damp: 0.993, vol: k === 0 ? 0.16 : 0.12, pan: -0.15, verb: 'room', wet: 0.22 });
        }
        if (pos === s.thread) M.noise(t, 0.55, { filter: 'bandpass', freq: 1700, to: 4600, q: 3, vol: 0.06, attack: 0.05, pan: r.range(-0.5, 0.5), verb: 'room', wet: 0.25 });
        if (pos === 12 && bar % 4 === 3) M.creak(t, 0.6, { freq: 650, rate: 36, to: 18, vol: 0.06, seed: bar, verb: 'room', wet: 0.3 });
        // Fight: spiccato sixteenths on the root, a half step up at the bar's end; a tom on the backbeat.
        const up = pos >= 14 && bar % 2 === 1;
        F.pluck(hz(chord[0] + (up ? 1 : 0)), t, { bright: 0.5, decay: 0.25, damp: 0.97, vol: pos % 4 === 0 ? 0.14 : 0.07, pan: 0.1 });
        if (pos === 4 || pos === 12 || (pos >= 13 && bar % 4 === 3 && r.chance(0.6))) F.thump(t, { freq: 96, punch: 1.8, decay: 0.3, vol: pos === 4 || pos === 12 ? 0.24 : 0.14, verb: 'room', wet: 0.2 });
        // Master: the Restorer. Brass on the flat second resolving down to A minor; clanks off the beat.
        if (bar % 2 === 0 && pos === 0) brass(X, freqs(triad(T + 12, 1)), t, 0.5, { vol: 0.1, cutoff: 1500, verb: 'hall', wet: 0.25 });
        if (bar % 2 === 0 && pos === 6) brass(X, freqs(triad(T + 12, 0)), t, beat * 2, { vol: 0.09, cutoff: 1200, verb: 'hall', wet: 0.25 });
        if (pos % 2 === 1 && r.chance(0.07)) X.metal(t, { freq: r.range(280, 520), decay: 0.6, vol: 0.06, pan: r.range(-0.7, 0.7), verb: 'engine', wet: 0.35 });
      },
    });
  }

  /* ---------- III. The Drowned Chapel: E minor, the hymn on the organ ---------- */
  {
    const T = 52;                                            // E3
    Lab.track({
      id: 'floor3', floor: 3, name: 'The Drowned Chapel', key: 'E minor', tempo: 60,
      mood: 'A chapel no deed records, a mile from the sea and full of it: the organ plays the Congregation’s hymn to empty pews, a choir answers, water drips and a bell tolls somewhere below.',
      layers: { map: 'the hymn on the organ, then a choir; drips; a distant bell', fight: 'timpani and a tense half-step ostinato in the low strings', master: 'the Vigil calls its singers: a fuller choir and a cold high cluster' },
      setup(L) { return lay(L, [0.33, 0.29, 0.16]); },
      step(L, t, i, s) {
        const { M, F, X } = s, r = s.rnd, beat = s.beat, pos = i % 16, bar = Math.floor(i / 16);
        const hb = Math.floor(i / 4) % 32, round = Math.floor(i / 128), chord = triad(T, Lab.HYMN_CHORDS[Math.floor(hb / 2)]);
        if (i % 4 === 0) {
          if (round % 2 === 0) {
            // The organ: the hymn, its chords under it.
            if (hb % 2 === 0) M.organ(freqs([chord[0] - 12, chord[1], chord[2]]), t, beat * 2 - 0.06, { stops: [0.35, 0.8, 0.25, 0.08, 0], vol: 0.09, chiff: false, release: 0.3, verb: 'chapel', wet: 0.5 });
            const n = HY_AT.get(hb);
            if (n) M.organ([hz(T + 12 + n.semi)], t, n.beats * beat * 0.94, { stops: [0, 1, 0.45, 0.12, 0.1], vol: 0.09, release: 0.25, verb: 'chapel', wet: 0.55 });
          } else if (hb % 4 === 0) {
            // A choir holds the chords between the hymn's verses.
            M.choir(freqs([chord[0], chord[1] + 12, chord[2]]), t, beat * 4 - 0.06, { vowel: 'o', vol: 0.09, attack: 1.4, release: 1.4, verb: 'chapel', wet: 0.55 });
          }
          if (r.chance(0.3)) M.drip(t + r.range(0, beat * 0.9), { freq: r.range(700, 1500), vol: 0.06, pan: r.range(-0.7, 0.7), verb: 'chapel', wet: 0.5 });
          if (i % 32 === 0) M.bell(hz(T), t + 0.3, { kind: 'church', decay: 6, vol: 0.06, pan: -0.3, verb: 'chapel', wet: 0.7 });
        }
        // Fight: timpani on E and B, a roll into every fourth bar; the strings' half step.
        if (pos === 0) timp(F, hz(T - 12), t, { vol: 0.3, verb: 'chapel', wet: 0.25 });
        if (pos === 8) timp(F, hz(T - 17), t, { vol: 0.22, verb: 'chapel', wet: 0.25 });
        if (bar % 4 === 3 && pos >= 12) timp(F, hz(T - 12), t, { vol: 0.08 + 0.03 * (pos - 12), decay: 0.4 });
        if (pos % 2 === 0) {
          const line = bar % 2 ? [52, 53, 55, 53, 52, 53, 52, 47] : [52, 53, 52, 47, 52, 53, 52, 47];
          F.tone(hz(line[pos / 2] - 12), t, 0.32, { type: 'sawtooth', cutoff: 700, attack: 0.01, vol: pos % 8 === 0 ? 0.07 : 0.05, pan: 0.2, verb: 'chapel', wet: 0.2 });
        }
        // Master: the Vigil's singers, and the cold that comes up through the water.
        if (i % 16 === 0) X.choir(freqs([chord[0] + 12, chord[1] + 12, chord[2] + 12]), t, beat * 4 - 0.06, { vowel: 'a', vol: 0.1, attack: 0.9, release: 0.8, verb: 'chapel', wet: 0.5 });
        if (i % 128 === 0) X.pad(freqs([83, 84, 87]), t, beat * 32, { type: 'triangle', cutoff: 5000, attack: 4, release: 4, vol: 0.03, voices: 1, verb: 'chapel', wet: 0.8 });
      },
    });
  }

  /* ---------- IV. The Salt Catacombs: B locrian, almost nothing ---------- */
  {
    const T = 35;                                            // B1
    const LAMENT = [77, 76, 74, 72, 71, 72, 71, 69, 67, 69, 67, 65, 64, 62, 60, 59];   // two beats each, falling
    const BASS = [47, 45, 43, 41, 40, 38, 36, 35];
    Lab.track({
      id: 'floor4', floor: 4, name: 'The Salt Catacombs', key: 'B locrian', tempo: 54,
      mood: 'Galleries cut in salt, the dead turned to the floor as if listening at a door: wind, a drone that will not resolve, salt crystals ringing like glass, and knocking far off.',
      layers: { map: 'wind, a low drone, glassy crystals, distant knocks', fight: 'a muffled heartbeat and a tremolo bowed near the bridge', master: 'the Mourner: a wordless keening line falling over a lament in the bass' },
      setup(L) { return Object.assign(lay(L, [0.37, 0.37, 0.14]), { knockAt: -1 }); },
      step(L, t, i, s) {
        const { M, F, X } = s, r = s.rnd, beat = s.beat, pos = i % 16, bar = Math.floor(i / 16);
        if (pos === 0) {
          if (bar % 4 === 0) M.wind(t, beat * 16 + 3, { lo: 180, hi: 650, q: 1.4, vol: 0.05, seed: bar + 1, verb: 'salt', wet: 0.3 });
          if (bar % 8 === 0) M.pad(freqs([T, T + 12]), t, beat * 32 + 2, { type: 'triangle', cutoff: 420, attack: 3, release: 3, vol: 0.09, detune: 5, verb: 'salt', wet: 0.3 });
          if (bar % 8 === 4) M.pad(freqs([T + 1, T + 13]), t, beat * 16, { type: 'triangle', cutoff: 380, attack: 3, release: 3, vol: 0.045, detune: 4, verb: 'salt', wet: 0.3 });
          s.knockAt = bar % 2 === 1 && r.chance(0.45) ? r.pick([2, 6, 10]) : -1;
        }
        if (i % 4 === 0 && r.chance(0.2)) M.bell(hz(Lab.deg(71, 'locrian', Math.floor(r() * 10))), t + r.range(0, beat * 0.5), { kind: 'glass', decay: 4.5, vol: 0.065, pan: r.range(-0.8, 0.8), verb: 'salt', wet: 0.6 });
        if (pos === s.knockAt) knock(M, t, r.chance(0.6) ? 2 : 3, { vol: 0.2, gap: 0.3, drag: 0.04, pan: r.pick([-0.6, 0.6]), verb: 'salt', wet: 0.6 });
        // Fight: a slow heart under everything; a glassy tremolo on a minor second.
        if (pos % 4 === 0) heart(F, t, { freq: 46, vol: 0.32, gap: 0.24, verb: 'salt', wet: 0.15 });
        if (pos === 0 && bar % 2 === 0) trem(F, freqs(bar % 4 ? [65, 64] : [71, 72]), t, beat * 8, { hp: 1400, rate: 13, vol: 0.05, verb: 'salt', wet: 0.4 });
        // Master: the Mourner's keening, two beats a note, over a falling bass.
        if (i % 8 === 0) {
          const n = LAMENT[(i / 8) % 16];
          X.choir([hz(n)], t, beat * 2 + 0.35, { vowel: (i / 8) % 4 < 2 ? 'u' : 'o', vol: 0.12, attack: 0.35, release: 0.6, verb: 'salt', wet: 0.5 });
        }
        if (pos === 0) X.pad([hz(BASS[bar % 8])], t, beat * 4 + 0.6, { cutoff: 500, attack: 0.8, release: 1, vol: 0.09, verb: 'salt', wet: 0.3 });
      },
    });
  }

  /* ---------- V. The Tide Engine: G minor, machinery ---------- */
  {
    const T = 43;                                            // G2
    const PROG = [0, 0, 8, 7, 0, 5, 8, 7];                   // Gm Gm Eb D | Gm Cm Eb D
    const CLIMB = [55, 57, 58, 60, 62, 63, 66, 67];
    Lab.track({
      id: 'floor5', floor: 5, name: 'The Tide Engine', key: 'G minor', tempo: 96,
      mood: 'Iron bellows and a brass gauge marked in years: pistons, the bellows breathing, gears turning three against four, steam, and a low brass figure that keeps the engine’s time.',
      layers: { map: 'pistons, the bellows, slow gears in 3 against 4, a low brass figure, steam', fight: 'heavier pistons on every beat, the gears twice as fast, struck iron', master: 'the Climber: a brass line climbing the scale, and clanging metal' },
      setup(L) { return lay(L, [0.4, 0.31, 0.38]); },
      step(L, t, i, s) {
        const { M, F, X } = s, r = s.rnd, beat = s.beat, pos = i % 16, bar = Math.floor(i / 16), ph = bar % 16;
        const cr = PROG[Math.floor(ph / 2)], chord = triad(T, cr);
        if (pos === 0 || pos === 8) M.thump(t, { freq: 46, punch: 2.2, decay: 0.32, vol: 0.28, verb: 'engine', wet: 0.2 });
        if (pos === 10 && r.chance(0.5)) M.noise(t, 0.35, { filter: 'highpass', freq: 4500, vol: 0.035, attack: 0.01, pan: 0.3, verb: 'engine', wet: 0.2 });
        if (pos === 0 && bar % 4 === 0) breath(M, t, beat * 8, beat * 8, { lo: 250, hi: 1100, vol: 0.07, verb: 'engine', wet: 0.3 });
        if (pos === 0 && bar % 2 === 0) M.pad(freqs([chord[0], chord[1] + 12, chord[2]]), t, beat * 8 + 0.6, { cutoff: 600, attack: 1, release: 1, vol: 0.05, verb: 'engine', wet: 0.25 });
        if (i % 6 === 0) M.click(t, { freq: 3200, q: 6, vol: 0.035, pan: -0.4 });
        if (i % 8 === 0) M.click(t, { freq: 2100, q: 5, vol: 0.04, pan: 0.4 });
        if (ph % 4 !== 3) {
          const k = [0, 3, 6, 10].indexOf(pos);
          if (k >= 0) brass(M, [hz(chord[0] + [0, 0, 3, 5][k] + (cr === 7 && k > 1 ? -1 : 0))], t, k === 3 ? beat * 1.2 : 0.3, { vol: 0.1, cutoff: 900, from: 200, attack: 0.03, verb: 'engine', wet: 0.2 });
        }
        // Fight: a piston on every beat, struck iron on two and four, the gears at full speed.
        if (pos % 4 === 0) F.thump(t, { freq: 38, punch: 2.6, decay: 0.3, vol: 0.3 });
        if (pos === 4 || pos === 12) F.metal(t, { freq: 190, decay: 0.25, vol: 0.05, verb: 'engine', wet: 0.2 });
        if (i % 3 === 0) F.click(t, { freq: 3600, q: 6, vol: 0.035, pan: -0.5 });
        if (i % 4 === 2) F.click(t, { freq: 2600, q: 5, vol: 0.035, pan: 0.5 });
        // Master: the Climber. A brass line up the scale every four bars, stabs after it; metal on the one.
        if (bar % 4 < 2 && pos % 4 === 0) {
          const n = CLIMB[(bar % 4) * 4 + pos / 4];
          brass(X, [hz(n), hz(n - 12)], t, beat * 0.9, { vol: 0.1, cutoff: 1800, verb: 'engine', wet: 0.25 });
        }
        if (bar % 4 >= 2 && (pos === 0 || pos === 6)) brass(X, freqs(triad(T + 12, cr)), t, pos ? beat * 1.5 : 0.45, { vol: 0.09, cutoff: 1600, verb: 'engine', wet: 0.25 });
        if (pos === 0) X.metal(t, { freq: r.range(600, 800), decay: 1.0, vol: 0.05, verb: 'engine', wet: 0.4 });
      },
    });
  }

  /* ---------- VI. The Sleeper's Vault: C minor, the breath ---------- */
  {
    const T = 48;                                            // C3
    Lab.track({
      id: 'floor6', floor: 6, name: 'The Sleeper’s Vault', key: 'C minor (the menu’s key)', tempo: 50,
      mood: 'The foot of the last stair: a warm breath passes through the passage and returns. A slow heart, a cluster that will not resolve, and the hymn heard faintly, as if Wrenhaven were singing it from under the floor.',
      layers: { map: 'the breath, a sleeping heart, the hymn muffled under the floor, a cluster', fight: 'the heart quickens and deepens; a low tremolo on a half step', master: 'the Sleeper: the hymn in full on organ and a warped choir, the breath louder' },
      setup(L) {
        const o = lay(L, [0.3, 0.46, 0.1]);
        o.FAR = muffled(o.M, 520);
        o.DX = warped(o.X, 2.2, 2600);
        o.breathAt = 0;
        return o;
      },
      step(L, t, i, s) {
        const { M, F, X, FAR, DX } = s, r = s.rnd, beat = s.beat, pos = i % 16, bar = Math.floor(i / 16), sd = beat / 4;
        const hb = Math.floor(i / 4) % 32, round = Math.floor(i / 128), chord = triad(T, Lab.HYMN_CHORDS[Math.floor(hb / 2)]);
        // The breath, on its own clock (in 3.6 s, out 4.4 s, a little rest), heard on the Map and louder on the Master.
        if (i === 0) s.breathAt = t;
        while (s.breathAt < t + sd) {
          const at = Math.max(t, s.breathAt), inh = 3.6, exh = 4.4;
          breath(M, at, inh, exh, { lo: 120, hi: 520, vol: 0.12, verb: 'vault', wet: 0.35 });
          M.pad(freqs([T - 12, T - 5]), at, inh + exh, { type: 'triangle', cutoff: 260, attack: inh, release: exh, vol: 0.16, voices: 1 });
          breath(X, at, inh, exh, { lo: 150, hi: 900, vol: 0.12, verb: 'vault', wet: 0.4 });
          s.breathAt += 8.6 + r.range(-0.4, 0.6);
        }
        if (pos === 0) heart(M, t, { freq: 36, vol: 0.28, gap: 0.32, verb: 'vault', wet: 0.15 });
        // The hymn, faintly from under the floor, every other round; a cluster in the rounds between.
        if (i % 4 === 0 && round % 2 === 1) {
          const n = HY_AT.get(hb);
          if (n) FAR.organ([hz(T + 12 + n.semi)], t, n.beats * beat * 0.95, { stops: [0, 1, 0.4, 0, 0], vol: 0.13, chiff: false, verb: 'vault', wet: 0.7 });
          if (hb % 4 === 0) FAR.organ(freqs([chord[0] - 12, chord[1], chord[2]]), t, beat * 4, { stops: [0.4, 0.7, 0, 0, 0], vol: 0.09, chiff: false, release: 0.8, verb: 'vault', wet: 0.7 });
        }
        if (i % 128 === 64 && round % 2 === 0) M.pad(freqs([48, 49, 55, 59]), t, beat * 12, { type: 'triangle', cutoff: 700, attack: 4, release: 4, vol: 0.05, voices: 1, verb: 'vault', wet: 0.5 });
        // Fight: the heart twice a bar and deeper; a low tremolo on C and D flat.
        if (pos === 0 || pos === 8) heart(F, t, { freq: 30, vol: 0.34, gap: 0.3, verb: 'vault', wet: 0.1 });
        if (pos === 0 && bar % 2 === 0) trem(F, freqs([T, T + 1]), t, beat * 8, { hp: 160, rate: 9, vol: 0.06, verb: 'vault', wet: 0.3 });
        if (pos === 0 && bar % 4 === 1) F.tone(hz(71), t, beat * 6, { type: 'triangle', attack: 2, release: 2, hold: true, vol: 0.018, verb: 'vault', wet: 0.6 });
        // Master: the Sleeper. The hymn in full on the organ, a warped choir under it.
        if (i % 4 === 0) {
          const n = HY_AT.get(hb);
          if (n) X.organ([hz(T + 12 + n.semi), hz(T + n.semi)], t, n.beats * beat * 0.95, { stops: [0.2, 1, 0.5, 0.2, 0.15], vol: 0.09, release: 0.3, verb: 'vault', wet: 0.45 });
          if (hb % 2 === 0) DX.choir(freqs([chord[0], chord[1], chord[2]]), t, beat * 2 + 0.4, { vowel: 'a', vol: 0.1, attack: 0.5, release: 0.6, verb: 'vault', wet: 0.4 });
        }
      },
    });
  }

  /* ---------- Stings ---------- */
  const C3 = 48;
  // A sting's variants play through a trim each (set by measurement: −29 to −25 LUFS at their loudest).
  const TRIM = {
    'sting-set-out': [0.39, 0.27], 'sting-floor': [0.46, 0.41], 'sting-fight': [0.22, 0.18], 'sting-elite': [0.23, 0.6],
    'sting-master-fight': [0.29, 0.51], 'sting-wake': [0.27, 0.41], 'sting-win': [0.56, 0.53], 'sting-flawless': [0.54, 0.42],
    'sting-lost': [0.39, 0.62], 'sting-master-falls': [0.26, 0.46], 'sting-descent-won': [0.37, 0.47], 'sting-descent-lost': [0.46, 0.38],
  };
  const S = def => {
    const trim = TRIM[def.id] || [1, 1], variants = {};
    Object.keys(def.variants).forEach((v, j) => { const fn = def.variants[v]; variants[v] = (k, t, o) => fn(k.sub(trim[j] == null ? 1 : trim[j]), t, o); });
    return Lab.sound(Object.assign({ group: 'stings' }, def, { variants }));
  };

  S({ id: 'sting-set-out', name: 'The descent begins', now: 'select', len: 5,
    when: 'Set out, on the expedition wheel: the menu music stops and the descent starts.',
    notes: 'The first notes of the hymn, as the door closes behind you.',
    variants: {
      A: (k, t) => {   // a bell, then the hymn's first four notes plucked, into a held C minor
        k.bell(hz(C3), t, { kind: 'church', decay: 4, vol: 0.12, verb: 'hall', wet: 0.5 });
        [[7, 0], [7, 0.45], [5, 0.9], [3, 1.35]].forEach(([n, d]) => k.pluck(hz(C3 + 12 + n), t + 0.3 + d, { bright: 0.6, decay: 1.6, damp: 0.995, vol: 0.18, verb: 'hall', wet: 0.4 }));
        k.pad(freqs([C3 - 12, C3 + 3, C3 + 7]), t + 1.7, 2.2, { cutoff: 900, attack: 0.6, release: 1.4, vol: 0.12, verb: 'hall', wet: 0.4 });
      },
      B: (k, t) => {   // a door shut, a creak, an organ chord swelling from C minor to A flat
        k.thump(t, { freq: 52, punch: 2, decay: 0.6, vol: 0.4, verb: 'hall', wet: 0.4 });
        k.creak(t + 0.15, 0.8, { freq: 600, rate: 30, to: 12, vol: 0.08, verb: 'hall', wet: 0.3 });
        k.organ(freqs([C3 - 12, C3 + 3, C3 + 7]), t + 0.6, 1.6, { stops: [0.4, 0.9, 0.3, 0.1, 0], vol: 0.13, attack: 0.5, release: 0.4, verb: 'hall', wet: 0.45 });
        k.organ(freqs([C3 - 16, C3, C3 + 8]), t + 2.2, 1.7, { stops: [0.4, 0.9, 0.3, 0.1, 0], vol: 0.13, attack: 0.3, release: 1, chiff: false, verb: 'hall', wet: 0.45 });
      },
    } });

  S({ id: 'sting-floor', name: 'A new floor', now: null, len: 4.8,
    when: 'The stair down: arriving on a new floor, before its map.',
    notes: 'Steps going down; the floor’s own music follows it.',
    variants: {
      A: (k, t) => {   // a falling arpeggio, a low bell under its last note
        [79, 75, 72, 67, 63, 60, 55].forEach((n, j) => k.pluck(hz(n), t + j * 0.22, { bright: 0.55, decay: 1.6, damp: 0.995, vol: 0.15 - j * 0.01, pan: 0.3 - j * 0.1, verb: 'hall', wet: 0.45 }));
        k.bell(hz(36), t + 1.5, { kind: 'church', decay: 3.5, vol: 0.1, verb: 'hall', wet: 0.5 });
      },
      B: (k, t) => {   // a choir that slides down a half step, wind behind it
        k.wind(t, 3.6, { lo: 200, hi: 600, vol: 0.06, seed: 4, verb: 'hall', wet: 0.3 });
        k.choir(freqs([C3, C3 + 3, C3 + 7]), t + 0.2, 1.7, { vowel: 'o', vol: 0.14, attack: 0.6, release: 0.5, verb: 'hall', wet: 0.5 });
        k.choir(freqs([C3 - 1, C3 + 2, C3 + 6]), t + 1.8, 1.8, { vowel: 'o', vol: 0.12, attack: 0.3, release: 1.2, verb: 'hall', wet: 0.5 });
      },
    } });

  S({ id: 'sting-fight', name: 'A fight begins', now: null, len: 1.8,
    when: 'Start the fight: the lineup is locked and the horrors turn face down across the board.',
    notes: 'Short: a fight begins often.',
    variants: {
      A: (k, t) => {   // two timpani strokes and a low string stab
        timp(k, hz(31), t, { vol: 0.32, decay: 0.8, verb: 'room', wet: 0.3 });
        timp(k, hz(36), t + 0.28, { vol: 0.38, decay: 1.1, verb: 'room', wet: 0.3 });
        brass(k, freqs([C3 - 12, C3 - 5, C3]), t + 0.28, 0.6, { vol: 0.12, cutoff: 900, verb: 'room', wet: 0.3 });
      },
      B: (k, t) => {   // a breath of noise drawn in, then a struck low chord
        k.noise(t, 0.55, { filter: 'bandpass', freq: 400, to: 2400, q: 1.2, attack: 0.5, vol: 0.08, release: 0.02, hold: true });
        k.thump(t + 0.55, { freq: 44, punch: 2.4, decay: 0.7, vol: 0.4 });
        k.pluck(hz(C3 - 12), t + 0.55, { bright: 0.4, decay: 1.2, damp: 0.994, vol: 0.2 });
        k.pluck(hz(C3 - 5), t + 0.55, { bright: 0.4, decay: 1.2, damp: 0.994, vol: 0.14 });
      },
    } });

  S({ id: 'sting-elite', name: 'An elite fight begins', now: null, len: 3.9,
    when: 'Start an elite fight: a stronger host, a relic at its end.',
    variants: {
      A: (k, t) => {   // a timpani roll into a brass cluster
        for (let j = 0; j < 8; j++) timp(k, hz(36), t + j * 0.07, { vol: 0.06 + j * 0.02, decay: 0.3 });
        timp(k, hz(31), t + 0.6, { vol: 0.38, decay: 1.4, verb: 'room', wet: 0.3 });
        brass(k, freqs([C3, C3 + 1, C3 + 7, C3 + 12]), t + 0.6, 1.6, { vol: 0.14, cutoff: 1400, verb: 'hall', wet: 0.35 });
      },
      B: (k, t) => {   // two bells a tritone apart, a low choir under them
        k.bell(hz(C3), t, { kind: 'church', decay: 3, vol: 0.11, pan: -0.3, verb: 'hall', wet: 0.5 });
        k.bell(hz(C3 + 6), t + 0.5, { kind: 'church', decay: 3, vol: 0.1, pan: 0.3, verb: 'hall', wet: 0.5 });
        k.choir(freqs([C3 - 12, C3 - 5, C3 + 1]), t + 0.4, 2, { vowel: 'u', vol: 0.12, attack: 0.6, release: 0.8, verb: 'hall', wet: 0.5 });
      },
    } });

  S({ id: 'sting-master-fight', name: 'A master’s fight begins', now: null, len: 4.8,
    when: 'Start a master’s fight: the floor’s master and its ordeal.',
    variants: {
      A: (k, t) => {   // an organ swells under three tolls, timpani on the last
        k.organ(freqs([C3 - 24, C3 - 12, C3 + 3, C3 + 7]), t, 3.6, { stops: [0.6, 1, 0.4, 0.2, 0.1], vol: 0.14, attack: 1.2, release: 1, verb: 'hall', wet: 0.4 });
        [0, 0.9, 1.8].forEach((d, j) => k.bell(hz(C3 - (j === 2 ? 5 : 0)), t + d, { kind: 'church', decay: 3, vol: 0.09, verb: 'hall', wet: 0.5 }));
        timp(k, hz(31), t + 1.8, { vol: 0.35, decay: 1.4 });
      },
      B: (k, t) => {   // the hymn's last line in the low brass, slow, under a held drone
        k.pad(freqs([C3 - 24, C3 - 12]), t, 4, { cutoff: 380, attack: 0.6, release: 1, vol: 0.12 });
        let d = 0;
        for (const n of HY.slice(22)) { brass(k, [hz(C3 - 12 + n.semi), hz(C3 + n.semi)], t + d, n.beats * 0.42, { vol: 0.11, cutoff: 1100, verb: 'hall', wet: 0.3 }); d += n.beats * 0.42; }
      },
    } });

  S({ id: 'sting-wake', name: 'A master wakes', now: 'reveal', len: 4.5,
    when: 'A master wakes when half its host has fallen: its banner stops the fight.',
    variants: {
      A: (k, t) => {   // a reversed swell into a dissonant brass chord
        k.noise(t, 1.0, { filter: 'lowpass', freq: 200, to: 3500, attack: 0.95, release: 0.03, hold: true, vol: 0.12 });
        k.tone(hz(36), t, 1.0, { type: 'sawtooth', to: hz(48), cutoff: 600, attack: 0.9, release: 0.05, hold: true, vol: 0.08 });
        brass(k, freqs([C3 - 12, C3 + 1, C3 + 6, C3 + 11]), t + 1.0, 1.8, { vol: 0.15, cutoff: 1600, verb: 'hall', wet: 0.4 });
        k.thump(t + 1.0, { freq: 40, punch: 2.4, decay: 0.8, vol: 0.4 });
      },
      B: (k, t) => {   // a heart that quickens, then a cry from the choir
        [0, 0.6, 1.05, 1.4, 1.65].forEach(d => heart(k, t + d, { freq: 40, vol: 0.3, gap: 0.16 }));
        k.choir(freqs([C3 + 12, C3 + 13]), t + 1.9, 1.1, { vowel: 'a', vol: 0.15, attack: 0.08, release: 0.7, verb: 'hall', wet: 0.5 });
      },
    } });

  S({ id: 'sting-win', name: 'A fight won', now: 'victory', len: 4,
    when: 'The fight’s end card, won.',
    variants: {
      A: (k, t) => {   // a rising pluck into E flat major, the relative major
        [63, 67, 70, 75].forEach((n, j) => k.pluck(hz(n), t + j * 0.11, { bright: 0.65, decay: 1.8, damp: 0.996, vol: 0.15, verb: 'hall', wet: 0.35 }));
        k.pad(freqs([51, 58, 63, 67]), t + 0.45, 1.9, { cutoff: 1400, attack: 0.25, release: 1.3, vol: 0.1, verb: 'hall', wet: 0.4 });
      },
      B: (k, t) => {   // a short brass call that ends on a major chord
        [[55, 0, 0.18], [60, 0.2, 0.18], [63, 0.4, 0.3]].forEach(([n, d, l]) => brass(k, [hz(n)], t + d, l, { vol: 0.12, cutoff: 1700, verb: 'hall', wet: 0.3 }));
        brass(k, freqs([48, 55, 60, 64]), t + 0.75, 1.5, { vol: 0.13, cutoff: 1500, verb: 'hall', wet: 0.35 });
      },
    } });

  S({ id: 'sting-flawless', name: 'A flawless win', now: 'flawless', len: 3.1,
    when: 'Won without a piece of yours falling: after the win.',
    variants: {
      A: (k, t) => { [72, 75, 79, 84, 87, 91].forEach((n, j) => k.bell(hz(n), t + j * 0.09, { kind: 'glass', decay: 1.8, vol: 0.06, pan: -0.5 + j * 0.2, verb: 'hall', wet: 0.4 })); },
      B: (k, t) => {   // the hymn's second line on a music box, in the major
        const MAJ = { 0: 0, 2: 2, 3: 4, 5: 5, 7: 7, 8: 9 };
        let d = 0;
        for (const n of HY.slice(8, 14)) { k.bell(hz(72 + MAJ[n.semi]), t + d, { kind: 'box', decay: 1.4, vol: 0.09, verb: 'hall', wet: 0.4 }); d += n.beats * 0.2; }
      },
    } });

  S({ id: 'sting-lost', name: 'A fight lost', now: 'defeat', len: 4.9,
    when: 'The fight’s end card, lost or drawn: the descent is over.',
    variants: {
      A: (k, t) => {   // a falling line in the low strings, a bell on its last note
        [[63, 0.5], [62, 0.5], [60, 0.5], [59, 1.6]].reduce((d, [n, l]) => { k.pad([hz(n - 12)], t + d, l + 0.2, { cutoff: 700, attack: 0.08, release: 0.3, vol: 0.13, voices: 2, verb: 'hall', wet: 0.4 }); return d + l; }, 0);
        k.bell(hz(36), t + 1.5, { kind: 'church', decay: 3, vol: 0.1, verb: 'hall', wet: 0.5 });
      },
      B: (k, t) => {   // an organ chord that sinks as it dies
        const g = k.organ(freqs([C3 - 12, C3 + 3, C3 + 7]), t, 3.5, { stops: [0.4, 1, 0.3, 0.1, 0], vol: 0.15, attack: 0.05, release: 2.5, verb: 'hall', wet: 0.4 });
        k.tone(hz(C3 - 12), t + 1, 2.5, { type: 'sawtooth', to: hz(C3 - 19), cutoff: 500, vol: 0.08, attack: 0.4, release: 1.5, hold: true });
        return g;
      },
    } });

  S({ id: 'sting-master-falls', name: 'A master falls', now: 'master-fall', len: 5.3,
    when: 'A master’s fight won: the master’s fall, before the end card.',
    variants: {
      A: (k, t) => {   // timpani, then C minor to A flat to C major, brass and bells
        timp(k, hz(36), t, { vol: 0.38, decay: 1.2 });
        brass(k, freqs([C3, C3 + 3, C3 + 7]), t, 0.7, { vol: 0.12, cutoff: 1400, verb: 'hall', wet: 0.3 });
        brass(k, freqs([C3 - 4, C3, C3 + 3]), t + 0.75, 0.7, { vol: 0.12, cutoff: 1500, verb: 'hall', wet: 0.3 });
        brass(k, freqs([C3, C3 + 4, C3 + 7, C3 + 12]), t + 1.5, 2.2, { vol: 0.14, cutoff: 1700, verb: 'hall', wet: 0.4 });
        [72, 76, 79, 84].forEach((n, j) => k.bell(hz(n), t + 1.5 + j * 0.12, { kind: 'hand', decay: 2.2, vol: 0.06, verb: 'hall', wet: 0.4 }));
      },
      B: (k, t) => {   // an amen: F minor to C major, sung, a bell under it
        k.choir(freqs([41, 56, 60, 65]), t, 1.6, { vowel: 'a', vol: 0.15, attack: 0.3, release: 0.4, verb: 'hall', wet: 0.5 });
        k.choir(freqs([36, 55, 60, 64]), t + 1.5, 2.4, { vowel: 'a', vol: 0.15, attack: 0.3, release: 1.4, verb: 'hall', wet: 0.5 });
        k.bell(hz(C3), t + 1.5, { kind: 'church', decay: 3.5, vol: 0.09, verb: 'hall', wet: 0.5 });
      },
    } });

  S({ id: 'sting-descent-won', name: 'The descent won', now: null, len: 7.4,
    when: 'The Sleeper’s Vault cleared: the end screen of a won descent.',
    notes: 'The hymn’s last line, “that none of us may wake”, turned to the major: someone wakes.',
    variants: {
      A: (k, t) => {   // the hymn's last line in C major on organ and choir
        const MAJ = { '-1': -1, 0: 0, 2: 2, 3: 4, 5: 5, 7: 7 };
        const CH = [[0, 4, 7], [-3, 0, 4], [-5, -1, 2], [0, 4, 7]];
        let d = 0;
        HY.slice(22).forEach((n, j) => {
          const l = n.beats * 0.55;
          k.organ([hz(72 + MAJ[n.semi])], t + d, l * 0.96, { stops: [0, 1, 0.4, 0.15, 0.1], vol: 0.11, release: j === 5 ? 1.5 : 0.2, verb: 'hall', wet: 0.45 });
          d += l;
        });
        CH.forEach((c, j) => k.choir(freqs(c.map(x => 60 + x)), t + j * 0.9 + (j === 3 ? 0.6 : 0), j === 3 ? 3 : 1.1, { vowel: 'a', vol: 0.11, attack: 0.3, release: j === 3 ? 1.6 : 0.3, verb: 'hall', wet: 0.45 }));
      },
      B: (k, t) => {   // bells rung down the scale twice, over a held C major
        const peal = [84, 83, 79, 77, 76, 74, 72];
        for (let rnd = 0; rnd < 2; rnd++) peal.forEach((n, j) => k.bell(hz(n - 12), t + rnd * 1.9 + j * 0.26, { kind: 'hand', decay: 2.4, vol: 0.07, pan: -0.4 + (j % 3) * 0.4, verb: 'hall', wet: 0.5 }));
        k.choir(freqs([48, 55, 64, 67]), t + 0.6, 5.2, { vowel: 'o', vol: 0.12, attack: 1.2, release: 2, verb: 'hall', wet: 0.5 });
      },
    } });

  S({ id: 'sting-descent-lost', name: 'The descent ends', now: null, len: 6.1,
    when: 'The end screen of a lost descent.',
    notes: 'The hymn’s last line on a music box, slowing, stopping one note short: none of us may wake.',
    variants: {
      A: (k, t) => {
        let d = 0;
        HY.slice(22, 27).forEach((n, j) => { k.bell(hz(72 + n.semi), t + d, { kind: 'box', decay: 2, vol: 0.1, verb: 'hall', wet: 0.45 }); d += n.beats * (0.42 + j * 0.12); });
        k.pad(freqs([36, 43]), t + 0.5, 5.5, { type: 'triangle', cutoff: 300, attack: 2, release: 2.5, vol: 0.12, voices: 1 });
      },
      B: (k, t) => {   // the Sleeper breathes in and out; one bell
        breath(k, t, 2.6, 3.4, { lo: 120, hi: 600, vol: 0.14, verb: 'hall', wet: 0.4 });
        k.pad(freqs([36, 37, 43]), t, 6, { type: 'triangle', cutoff: 320, attack: 2.6, release: 3.4, vol: 0.13, voices: 1 });
        k.bell(hz(C3 - 12), t + 2.6, { kind: 'church', decay: 3.5, vol: 0.1, verb: 'hall', wet: 0.5 });
      },
    } });
})(typeof self !== 'undefined' ? self : this);
