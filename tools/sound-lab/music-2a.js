/* Sound Lab, round 2: Floors I to III, and the fight-won sting. The owner's picks and notes (8 Dec 2026) are in
 * picks.js; a definition here replaces the round-1 definition with the same id (engine.js, Lab.sound and Lab.track).
 *
 * The owner sent every floor back: the harpsichord would tire the ear over a long descent, the Bindery sounded like the
 * Marrow Collection, the Drowned Chapel's feeling was right but its fight wanted more drums and its master's high
 * cluster had to go. So these are low, dark rooms to sit in for hours: bowed strings, a reed organ, a choir with no
 * vibrato, the organ of the chapel; nothing held above about 1 kHz, nothing that trembles faster than a slow breath,
 * and every layer behind a gentle low-pass. Each level adds drums: frame drums and bones in the Marrow Collection,
 * press-like hits in the Bindery, timpani and deep toms in the Drowned Chapel. The sound sits between about 150 Hz and
 * 1 kHz, where a phone's speaker can play it, with the low notes under it rather than carrying it. */
(function (root) {
  'use strict';
  const Lab = root.Lab;
  const hz = Lab.hz;
  const Fq = ms => ms.map(hz);

  /* ---------- Shared instruments ---------- */
  // A kit whose output (dry and reverb) passes a gentle low-pass.
  function lowKit(k, cutoff, q) {
    const f = k.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = q || 0.5;
    f.connect(k.dest);
    return Lab.kit(k.ctx, f);
  }
  // A track's three layers, each on its own trim (set by measurement) and behind its own low-pass.
  const lay = (L, trims, cuts) => ({
    M: lowKit(L.map.sub(trims[0]), cuts[0]), F: lowKit(L.fight.sub(trims[1]), cuts[1]), X: lowKit(L.master.sub(trims[2]), cuts[2]),
  });
  const routeOf = o => ({ pan: o.pan, verb: o.verb, wet: o.wet, dest: o.dest });

  // A bowed string: two saws a few cents apart, a low-pass the bow opens slowly and lets close, a wooden body, a little
  // rosin. o.cutoff (Hz the bow opens to), o.attack, o.release, o.rosin (the hiss, 0 to 1), o.body (Hz).
  function bow(k, f, t, dur, o) {
    o = o || {};
    const ctx = k.ctx, mix = ctx.createGain(), lp = ctx.createBiquadFilter(), body = ctx.createBiquadFilter(), g = ctx.createGain();
    const cut = o.cutoff || 650;
    const a = Math.max(0.03, o.attack == null ? Math.min(1.6, dur * 0.35) : o.attack);
    const rel = o.release == null ? Math.min(1.6, dur * 0.4) : o.release;
    lp.type = 'lowpass'; lp.Q.value = 0.5;
    lp.frequency.setValueAtTime(cut * 0.4, t);
    lp.frequency.linearRampToValueAtTime(cut, t + a + Math.max(0, dur - a - rel) * 0.5);
    lp.frequency.linearRampToValueAtTime(cut * 0.55, t + dur);
    body.type = 'peaking'; body.frequency.value = o.body || Math.max(330, Math.min(560, f * 3)); body.Q.value = 1; body.gain.value = 5;
    mix.connect(lp); lp.connect(body); body.connect(g);
    k.env(g.gain, t, dur, { vol: o.vol == null ? 0.2 : o.vol, attack: a, release: rel, hold: true });
    k.route(g, o);
    for (const d of [-4, 3]) {
      const osc = ctx.createOscillator(), vg = ctx.createGain();
      osc.type = 'sawtooth'; osc.frequency.value = f; osc.detune.value = d;
      vg.gain.value = 0.5;
      osc.connect(vg); vg.connect(mix);
      osc.start(t); osc.stop(t + dur + 0.1);
    }
    const rosin = o.rosin == null ? 0.22 : o.rosin;
    if (rosin) k.noise(t, dur, { filter: 'bandpass', freq: Math.min(900, f * 5), q: 1.2, vol: rosin, attack: 0.05, release: 0.05, hold: true, dest: mix });
    return g;
  }

  // A reed organ (harmonium): one reed a note, strong odd harmonics and some even, a low-pass, a nasal formant, the
  // bellows breathing under it. No celeste (its beating would tremble).
  const reedWaves = new WeakMap();
  function reedWave(ctx) {
    let w = reedWaves.get(ctx);
    if (w) return w;
    const n = 24, re = new Float32Array(n), im = new Float32Array(n);
    for (let h = 1; h < n; h++) im[h] = (h % 2 ? 1 : 0.55) / Math.pow(h, 0.95);
    w = ctx.createPeriodicWave(re, im);
    reedWaves.set(ctx, w);
    return w;
  }
  function reed(k, fs, t, dur, o) {
    o = o || {};
    const ctx = k.ctx, mix = ctx.createGain(), lp = ctx.createBiquadFilter(), form = ctx.createBiquadFilter(), g = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = o.cutoff || 950; lp.Q.value = 0.4;
    form.type = 'peaking'; form.frequency.value = o.formant || 480; form.Q.value = 1.3; form.gain.value = 5;
    mix.connect(lp); lp.connect(form); form.connect(g);
    const a = o.attack == null ? 0.7 : o.attack;
    k.env(g.gain, t, dur, { vol: o.vol == null ? 0.2 : o.vol, attack: a, release: o.release == null ? 0.9 : o.release, hold: true });
    k.route(g, o);
    const per = 0.5 / Math.sqrt(fs.length);
    for (const f of fs) {
      const osc = ctx.createOscillator(), vg = ctx.createGain();
      osc.setPeriodicWave(reedWave(ctx)); osc.frequency.value = f;
      vg.gain.value = per;
      osc.connect(vg); vg.connect(mix);
      osc.start(t); osc.stop(t + dur + 0.1);
    }
    if (o.breath !== false) k.noise(t, dur, { filter: 'bandpass', freq: 620, q: 0.8, vol: 0.05, attack: a, release: 0.6, hold: true, dest: mix });
    return g;
  }

  // A choir with no vibrato: two saws a note, a few cents apart, through the formants of a dark vowel, and a warm
  // low-passed body under them. o.vowel ('u' | 'o' | 'a' | 'm', a hum).
  const VOW = { u: [[320, 1], [680, 0.3]], o: [[440, 1], [790, 0.45]], a: [[640, 1], [1040, 0.4]], m: [[270, 1], [540, 0.25]] };
  function choir(k, fs, t, dur, o) {
    o = o || {};
    const ctx = k.ctx, sum = ctx.createGain(), g = ctx.createGain(), warm = ctx.createBiquadFilter(), wg = ctx.createGain();
    k.env(g.gain, t, dur, { vol: o.vol == null ? 0.2 : o.vol, attack: o.attack == null ? 1.2 : o.attack, release: o.release == null ? 1.5 : o.release, hold: true });
    for (const [ff, amp] of VOW[o.vowel || 'o']) {
      const bp = ctx.createBiquadFilter(), bg = ctx.createGain();
      bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = 4.5;
      bg.gain.value = amp * 2.6;
      sum.connect(bp); bp.connect(bg); bg.connect(g);
    }
    warm.type = 'lowpass'; warm.frequency.value = 420; warm.Q.value = 0.5; wg.gain.value = 0.4;
    sum.connect(warm); warm.connect(wg); wg.connect(g);
    k.route(g, o);
    const per = 1 / Math.sqrt(fs.length * 2);
    for (const f of fs) for (const d of [-5, 6]) {
      const osc = ctx.createOscillator(), vg = ctx.createGain();
      osc.type = 'sawtooth'; osc.frequency.value = f; osc.detune.value = d;
      vg.gain.value = per;
      osc.connect(vg); vg.connect(sum);
      osc.start(t); osc.stop(t + dur + 0.1);
    }
    return g;
  }

  // Low brass: saws under a low-pass that swells open with the breath and closes again; never bright.
  function lowBrass(k, fs, t, dur, o) {
    o = o || {};
    const ctx = k.ctx, lp = ctx.createBiquadFilter(), g = ctx.createGain();
    const c1 = o.cutoff || 650, a = o.attack == null ? 1.2 : o.attack;
    lp.type = 'lowpass'; lp.Q.value = 0.9;
    lp.frequency.setValueAtTime(140, t);
    lp.frequency.linearRampToValueAtTime(c1, t + a);
    lp.frequency.linearRampToValueAtTime(Math.max(160, c1 * 0.45), t + dur);
    lp.connect(g);
    k.env(g.gain, t, dur, { vol: o.vol == null ? 0.15 : o.vol, attack: a, release: o.release == null ? Math.min(1.2, dur / 3) : o.release, hold: true });
    k.route(g, o);
    const per = 1 / Math.sqrt(fs.length * 2);
    for (const f of fs) for (const d of [-5, 5]) {
      const osc = ctx.createOscillator(), vg = ctx.createGain();
      osc.type = 'sawtooth'; osc.frequency.value = f; osc.detune.value = d;
      vg.gain.value = per;
      osc.connect(vg); vg.connect(lp);
      osc.start(t); osc.stop(t + dur + 0.1);
    }
    return g;
  }

  // A big drum (a taiko, a bass tom): the head falls to its note, a second mode and the shell above it, the skin's
  // breath, the stick. o.f (Hz, 50 to 110), o.decay, o.skin (Hz).
  function drum(k, t, o) {
    const f = o.f || 70, d = o.decay || 0.9, v = o.vol == null ? 0.4 : o.vol, r = routeOf(o);
    k.tone(f * 1.7, t, d, Object.assign({ to: f, glide: 0.06, vol: v }, r));
    k.tone(f * 2.6, t, d * 0.5, Object.assign({ to: f * 2.3, glide: 0.05, vol: v * 0.5 }, r));
    k.noise(t, 0.18, Object.assign({ filter: 'bandpass', freq: o.skin || 330, q: 0.7, vol: v * 0.9 }, r));
  }
  // A frame drum: the 'dum' in the middle of the skin, or the 'tek' at its rim (o.rim).
  function frame(k, t, o) {
    const v = o.vol == null ? 0.3 : o.vol, r = routeOf(o);
    if (o.rim) {
      const rf = o.rimF || 900;
      k.noise(t, 0.07, Object.assign({ filter: 'bandpass', freq: rf, q: 2.4, vol: v * 0.9 }, r));
      k.tone(rf * 0.52, t, 0.08, Object.assign({ vol: v * 0.3 }, r));
    } else {
      const f = o.f || 105;
      k.tone(f * 1.45, t, o.decay || 0.6, Object.assign({ to: f, glide: 0.035, vol: v }, r));
      k.tone(f * 3.4, t, 0.2, Object.assign({ to: f * 3.2, glide: 0.02, vol: v * 0.35 }, r));
      k.noise(t, 0.13, Object.assign({ filter: 'bandpass', freq: 380, q: 1.2, vol: v * 0.9 }, r));
    }
  }
  // A wooden hand drum: a short, higher body and a slap.
  function hand(k, t, o) {
    const f = o.f || 210, v = o.vol == null ? 0.2 : o.vol, r = routeOf(o);
    k.tone(f * 1.3, t, 0.22, Object.assign({ to: f, glide: 0.025, vol: v }, r));
    k.noise(t, 0.05, Object.assign({ filter: 'bandpass', freq: f * 3.2, q: 1.6, vol: v * 0.6 }, r));
  }
  // A muffled kick: a low fall and a soft thud.
  function kick(k, t, o) {
    const v = o.vol == null ? 0.35 : o.vol, r = routeOf(o);
    k.thump(t, Object.assign({ freq: o.f || 52, punch: 2.2, decay: 0.42, vol: v }, r));
    k.noise(t, 0.05, Object.assign({ filter: 'bandpass', freq: 260, q: 1, vol: v * 0.45 }, r));
  }
  // A timpani stroke: the drum's modes (1, 1.5, 1.98, 2.44; the first two for a light stroke, o.light) and the felt
  // mallet.
  function timpani(k, f, t, o) {
    const v = o.vol == null ? 0.3 : o.vol, d = o.decay || 2.2, r = routeOf(o);
    [[1, 1, 1], [1.5, 0.5, 0.7], [1.98, 0.32, 0.55], [2.44, 0.2, 0.4]].slice(0, o.light ? 2 : 4).forEach(([q, a, l]) =>
      k.tone(f * q, t, d * l, Object.assign({ vol: v * a }, r)));
    k.noise(t, 0.07, Object.assign({ filter: 'lowpass', freq: 800, vol: v * 0.45 }, r));
  }
  // Bones knocking together: a few short, hollow knocks at their own pitches.
  function bones(k, rnd, t, n, o) {
    const v = o.vol == null ? 0.1 : o.vol;
    let tt = t;
    for (let j = 0; j < n; j++) {
      k.noise(tt, rnd.range(0.015, 0.03), Object.assign({}, routeOf(o), { filter: 'bandpass', freq: rnd.range(620, 1450), q: rnd.range(7, 13), vol: v * rnd.range(0.55, 1) }));
      tt += rnd.range(0.025, 0.085);
    }
  }
  // A clock's tock, low and wooden.
  function tock(k, t, o) {
    const v = o.vol == null ? 0.1 : o.vol, r = routeOf(o);
    k.noise(t, 0.045, Object.assign({ filter: 'bandpass', freq: o.f || 520, q: 11, vol: v }, r));
    k.tone((o.f || 520) / 2, t, 0.09, Object.assign({ vol: v * 0.35 }, r));
  }
  // Struck iron with its brightness taken off: inharmonic partials as sines, under the layer's low-pass.
  function anvil(k, t, o) {
    const f = o.f || 220, d = o.decay || 1.2, v = o.vol == null ? 0.12 : o.vol, r = routeOf(o);
    [[1, 1, 1], [2.31, 0.5, 0.6], [3.87, 0.28, 0.35], [5.13, 0.14, 0.2]].forEach(([q, a, l]) => {
      if (f * q < 1400) k.tone(f * q, t, d * l, Object.assign({ vol: v * a }, r));
    });
    k.noise(t, 0.03, Object.assign({ filter: 'bandpass', freq: 700, q: 1.5, vol: v * 0.5 }, r));
  }
  // A walk through chords: the next at random from those that may follow.
  const walk = (rnd, next, cur) => rnd.pick(next[cur]);
  // The hymn's notes, a few in a row from a line's start: [semitones, beats].
  const hymnBit = (rnd) => {
    const starts = [0, 8, 14, 22], s0 = rnd.pick(starts), n = 3 + Math.floor(rnd() * 3);
    return Lab.HYMN.slice(s0, s0 + n);
  };

  /* ---------- I. The Marrow Collection: D minor, dry and close ---------- */
  {
    // Drone chords: the contrabass, a cello, and a third voice above.
    const CH = {
      i: [38, 50, 57], VI: [34, 46, 53], iv: [43, 50, 55], v: [33, 45, 52], VII: [36, 48, 55], i6: [41, 50, 57],
    };
    const NEXT = { i: ['VI', 'iv', 'VII', 'i6', 'v'], VI: ['iv', 'i', 'VII'], iv: ['i', 'v', 'VI'], v: ['i', 'VI'], VII: ['i', 'VI', 'v'], i6: ['iv', 'VI', 'i'] };
    const SCALE = [50, 52, 53, 55, 57, 58, 60, 62];   // D minor, D3 to D4: the cello's range
    // The frame drum's bar: 1 a dum, 2 a tek at the rim.
    const FRAME = [1, 0, 0, 0, 2, 0, 1, 0, 1, 0, 2, 0, 2, 0, 0, 2];
    Lab.track({
      id: 'floor1', floor: 1, round: 2, name: 'The Marrow Collection', key: 'D minor', tempo: 76,
      mood: 'An archive of bones, dry and close: a low bowed drone that never quite settles, a cello that now and then remembers a few notes of the hymn, wood creaking, bones knocking in their drawers, a clock somewhere slowly tocking.',
      layers: {
        map: 'a bowed contrabass and cello drone wandering through D minor, a slow cello line, creaks, bones, a low clock',
        fight: 'frame drums and wooden hand drums in a steady pulse, a muffled kick, bones on the off-beat, the bass bowing each beat',
        master: 'the Tall Curator: low brass swelling every two bars and heavy toms under the drums',
      },
      setup(L) { return Object.assign(lay(L, [0.247, 0.214, 0.173], [1500, 1600, 1400]), { ch: 'i', chUntil: 0, line: [], lineNext: 0, clock: true }); },
      step(L, t, i, s) {
        const { M, F, X } = s, r = s.rnd, beat = s.beat, pos = i % 16, bar = Math.floor(i / 16);
        // The drone: a new chord every three to five bars, overlapping the last.
        if (pos === 0 && i >= s.chUntil) {
          if (i > 0) s.ch = walk(r, NEXT, s.ch);
          const bars = 3 + Math.floor(r() * 3), dur = bars * 4 * beat, c = CH[s.ch];
          bow(M, hz(c[0]), t, dur + beat * 4, { vol: 0.12, cutoff: 420, rosin: 0, pan: -0.15, verb: 'room', wet: 0.3 });
          bow(M, hz(c[1]), t + beat * r.range(0, 1.5), dur + beat * 3, { vol: 0.17, cutoff: 720, pan: 0.2, verb: 'room', wet: 0.35 });
          if (r.chance(0.65)) bow(M, hz(c[2]), t + beat * r.range(1.5, 4), dur, { vol: 0.12, cutoff: 800, pan: 0.35, verb: 'hall', wet: 0.35 });
          s.chUntil = i + bars * 16;
        }
        // Now and then the cello sings a few slow notes over it: chord tones, or the hymn's notes, once in a while.
        if (pos === 0 && !s.line.length && i >= s.lineNext && bar >= 2 && r.chance(0.2)) {
          if (r.chance(0.3)) s.line = hymnBit(r).map(([semi, b]) => [50 + semi, b * 3]);
          else {
            const c = CH[s.ch], pool = SCALE.filter(m => c.some(x => (m - x) % 12 === 0) || r.chance(0.3));
            s.line = Array.from({ length: 2 + Math.floor(r() * 3) }, () => [r.pick(pool), r.pick([4, 6, 8])]);
          }
          s.lineNext = i;
        }
        if (s.line.length && i >= s.lineNext) {
          const [m, b] = s.line.shift();
          bow(M, hz(m), t, b * beat, { vol: 0.12, cutoff: 950, attack: Math.min(1.2, b * beat * 0.4), release: Math.min(1.4, b * beat * 0.45), pan: 0.1, verb: 'hall', wet: 0.4 });
          s.lineNext = i + b * 4 + (s.line.length ? 0 : 16 * (4 + Math.floor(r() * 6)));
        }
        if (pos % 4 === 0) {
          const b = i / 4;
          if (pos === 0 && bar % 8 === 0) s.clock = r.chance(0.7);
          if (b % 4 === 0 && s.clock) tock(M, t, { vol: 0.14, f: b % 8 ? 470 : 540, pan: -0.5, verb: 'room', wet: 0.25 });
          if (r.chance(0.05)) M.creak(t + r.range(0, beat), r.range(0.4, 1.1), { freq: r.range(320, 700), rate: r.range(16, 38), to: r.range(8, 30), q: 7, vol: 0.13, seed: (i * 7) % 997, pan: r.range(-0.7, 0.7), verb: 'room', wet: 0.3 });
          if (r.chance(0.045)) bones(M, r, t + r.range(0, beat), 3 + Math.floor(r() * 5), { vol: 0.09, pan: r.range(-0.8, 0.8), verb: 'room', wet: 0.3 });
        }
        // Fight: the frame drum's bar, a muffled kick, wooden hand drums, bones; the bass bowing each beat.
        const c = CH[s.ch], fill = bar % 4 === 3 && pos >= 12;
        if (!fill) {
          if (FRAME[pos] === 1) frame(F, t, { f: 104, vol: pos === 0 ? 0.36 : 0.28, verb: 'room', wet: 0.2 });
          else if (FRAME[pos] === 2) frame(F, t, { rim: true, rimF: 880, vol: 0.2, pan: 0.2, verb: 'room', wet: 0.2 });
          else if (r.chance(0.12)) frame(F, t, { rim: true, rimF: 820, vol: 0.08, pan: 0.25 });
        } else hand(F, t, { f: 190 + (pos - 12) * 18, vol: 0.12 + (pos - 12) * 0.04, pan: -0.2, verb: 'room', wet: 0.2 });
        if (pos === 0 || pos === 8) kick(F, t, { vol: 0.22 });
        if ((pos === 3 || pos === 7 || pos === 11) && r.chance(0.5)) hand(F, t, { f: r.pick([180, 220]), vol: 0.14, pan: -0.3, verb: 'room', wet: 0.2 });
        if (pos === 14 && bar % 2 === 1) bones(F, r, t, 4, { vol: 0.12, pan: 0.4, verb: 'room', wet: 0.2 });
        if (pos % 4 === 0) bow(F, hz(c[0] + 12), t, beat * 0.8, { vol: pos === 0 ? 0.16 : 0.11, cutoff: 600, attack: 0.04, release: 0.25, rosin: 0.4, verb: 'room', wet: 0.2 });
        // Master: the Tall Curator. Low brass swelling every two bars on the root and fifth, heavy toms.
        if (pos === 0 && bar % 2 === 0) lowBrass(X, Fq([c[0] + 12, c[0] + 19, c[0] + 24]), t, beat * 7.5, { vol: 0.2, cutoff: 850, attack: 2.2, verb: 'hall', wet: 0.3 });
        if (pos === 0 || pos === 8) drum(X, t, { f: 72, vol: 0.32, skin: 380, verb: 'room', wet: 0.25 });
        if (pos === 6 || (pos === 14 && r.chance(0.5))) drum(X, t, { f: 92, vol: 0.24, pan: 0.2 });
        if (bar % 4 === 3 && pos >= 8 && pos % 2 === 0) drum(X, t, { f: 76 + (pos - 8) * 3, vol: 0.18 + (pos - 8) * 0.02, pan: -0.2 });
      },
    });
  }

  /* ---------- II. The Bindery: F minor, the press and the reed organ ---------- */
  {
    const CH = {
      i: [41, 48, 56], VI: [37, 44, 53], iv: [34, 41, 49], V: [36, 48, 52], III: [44, 48, 51], VII: [39, 46, 51],
    };
    const NEXT = { i: ['VI', 'iv', 'III', 'VII'], VI: ['iv', 'V', 'i'], iv: ['V', 'i', 'VI'], V: ['i', 'VI'], III: ['VI', 'iv', 'VII'], VII: ['III', 'i'] };
    // The stitch: big press hits on 3 + 3 + 2 eighths, a lighter one between, the needle on every eighth.
    const BIG = [0, 6, 12], LIGHT = [3, 10];
    Lab.track({
      id: 'floor2', floor: 2, round: 2, name: 'The Bindery', key: 'F minor', tempo: 66,
      mood: 'A workshop shut for thirty years that has started again on its own: a reed organ breathing slow chords, the press coming down somewhere far off, paper shifting, thread drawn tight.',
      layers: {
        map: 'a reed organ drone through F minor, the press thumping far off every two bars, paper rustling, thread pulled tight',
        fight: 'heavy press-like drums in a stitched rhythm (three, three, two), the needle on every eighth, the organ pulsing the beat',
        master: 'the Restorer: a low reed-organ cluster swelling, muffled anvil strokes, the press hitting harder',
      },
      setup(L) { return Object.assign(lay(L, [0.337, 0.273, 0.175], [1400, 1300, 1200]), { ch: 'i', chUntil: 0 }); },
      step(L, t, i, s) {
        const { M, F, X } = s, r = s.rnd, beat = s.beat, pos = i % 16, bar = Math.floor(i / 16);
        // The reed organ: a chord every two to four bars, its bellows filling slowly.
        if (pos === 0 && i >= s.chUntil) {
          if (i > 0) s.ch = walk(r, NEXT, s.ch);
          const bars = 2 + Math.floor(r() * 3), dur = bars * 4 * beat, c = CH[s.ch];
          reed(M, Fq(c), t, dur + beat * 2, { vol: 0.22, cutoff: 900, attack: 1.4, release: 1.6, pan: -0.1, verb: 'room', wet: 0.3 });
          if (r.chance(0.5)) reed(M, [hz(c[0] - 12)], t + beat, dur, { vol: 0.12, cutoff: 500, attack: 2, release: 1.6, breath: false, verb: 'room', wet: 0.2 });
          s.chUntil = i + bars * 16;
        }
        // The press, far off: every two bars, a heavy thump, iron, and the screw creaking back.
        if (pos === 0 && bar % 2 === 0) {
          drum(M, t, { f: 46, decay: 1.1, vol: 0.32, skin: 240, pan: 0.3, verb: 'engine', wet: 0.45 });
          anvil(M, t + 0.01, { f: 150, decay: 0.9, vol: 0.06, pan: 0.3, verb: 'engine', wet: 0.45 });
          if (r.chance(0.7)) M.creak(t + beat * 1.2, r.range(0.8, 1.4), { freq: r.range(330, 420), rate: 24, to: 8, q: 8, vol: 0.1, seed: bar, pan: 0.35, verb: 'engine', wet: 0.4 });
        }
        if (pos % 4 === 2) {
          if (r.chance(0.06)) M.paper(t, r.range(0.25, 0.6), { bright: 1250, vol: 0.12, seed: i % 991, pan: r.range(-0.7, 0.7), verb: 'room', wet: 0.3 });
          // Thread drawn tight: a creak that quickens as it pulls.
          if (r.chance(0.03)) M.creak(t, r.range(0.7, 1.3), { freq: r.range(520, 700), rate: 9, to: 48, q: 9, vol: 0.09, seed: i % 997, pan: r.range(-0.6, 0.6), verb: 'room', wet: 0.3 });
        }
        // Fight: the stitch. Big press-like hits, a lighter hit, the needle on the eighths, the organ on the beat.
        const c = CH[s.ch];
        if (BIG.includes(pos)) { drum(F, t, { f: pos ? 58 : 52, decay: 0.8, vol: pos ? 0.3 : 0.36, skin: 280, verb: 'engine', wet: 0.25 }); anvil(F, t, { f: 180, decay: 0.5, vol: 0.05, verb: 'engine', wet: 0.2 }); }
        if (LIGHT.includes(pos) && (pos === 3 || r.chance(0.7))) drum(F, t, { f: 84, decay: 0.4, vol: 0.18, skin: 420, pan: 0.25 });
        if (pos % 2 === 0) tock(F, t, { f: pos % 4 ? 560 : 640, vol: pos % 8 === 0 ? 0.12 : 0.07, pan: -0.35 });
        if (pos % 4 === 0) reed(F, [hz(c[0] + 12)], t, beat * 0.6, { vol: 0.1, cutoff: 700, attack: 0.04, release: 0.2, breath: false, verb: 'room', wet: 0.2 });
        if (bar % 4 === 3 && pos >= 13) drum(F, t, { f: 64 + (pos - 13) * 6, decay: 0.35, vol: 0.14 + (pos - 13) * 0.04, skin: 380, pan: -0.2 });
        // Master: the Restorer. A low reed cluster swelling, anvil strokes muffled, the press hitting harder.
        if (pos === 0 && bar % 2 === 0) reed(X, Fq([c[0], c[0] + 1, c[0] + 7, c[0] + 8]), t, beat * 7.6, { vol: 0.2, cutoff: 560, attack: 2.6, release: 1.4, formant: 380, verb: 'hall', wet: 0.3 });
        if ((pos === 2 || pos === 10) && r.chance(0.55)) anvil(X, t, { f: r.pick([196, 233, 262]), decay: 1.4, vol: 0.1, pan: r.range(-0.5, 0.5), verb: 'engine', wet: 0.35 });
        if (pos === 8 || pos === 14) drum(X, t, { f: 50, decay: 0.9, vol: 0.34, skin: 260, verb: 'engine', wet: 0.25 });
      },
    });
  }

  /* ---------- III. The Drowned Chapel: E minor, the organ and the water ---------- */
  {
    const T = 52;                                            // E3
    const triad = (semi) => { const q = { 0: [0, 3, 7], 3: [0, 4, 7], 5: [0, 3, 7], 7: [0, 4, 7], 8: [0, 4, 7], 10: [0, 4, 7] }[((semi % 12) + 12) % 12] || [0, 3, 7]; return q.map(x => T + semi + x); };
    const HY = (() => { let b = 0; return Lab.HYMN.map(([semi, beats]) => { const n = { beat: b, semi, beats }; b += beats; return n; }); })();
    const HY_AT = new Map(HY.map(n => [n.beat, n]));
    // What a 32-beat round is: the hymn on the organ, the choir holding its chords, the organ's chords alone, or the
    // water and the bell with almost nothing else. Never the same twice running.
    const ROUNDS = ['hymn', 'choir', 'chords', 'water'];
    Lab.track({
      id: 'floor3', floor: 3, round: 2, name: 'The Drowned Chapel', key: 'E minor', tempo: 60,
      mood: 'A chapel no deed records, a mile from the sea and full of it: the organ plays the Congregation’s hymn to empty pews, a choir answers, water drips and a bell tolls somewhere below. The same chapel as before, darker.',
      layers: {
        map: 'the hymn on a soft organ, a choir holding its chords, slow drips, a low bell below; some rounds only the water',
        fight: 'timpani on E and B, deep toms, a frame-drum pattern, rolls into every fourth bar, a low bowed half-step under them',
        master: 'the Vigil calls its singers: a low choir and low brass swelling with the hymn’s chords, the toms doubled',
      },
      setup(L) { return Object.assign(lay(L, [0.342, 0.153, 0.094], [1700, 1500, 1300]), { kind: 'hymn' }); },
      step(L, t, i, s) {
        const { M, F, X } = s, r = s.rnd, beat = s.beat, pos = i % 16, bar = Math.floor(i / 16);
        const hb = Math.floor(i / 4) % 32, chord = triad(Lab.HYMN_CHORDS[Math.floor(hb / 2)]);
        if (i % 128 === 0 && i > 0) { const was = s.kind; do s.kind = r.pick(ROUNDS); while (s.kind === was); }
        if (i % 4 === 0) {
          if (s.kind === 'hymn') {
            if (hb % 2 === 0) M.organ(Fq([chord[0] - 12, chord[1], chord[2]]), t, beat * 2 - 0.06, { stops: [0.35, 0.8, 0.22, 0, 0], vol: 0.09, chiff: false, release: 0.3, verb: 'chapel', wet: 0.5 });
            const n = HY_AT.get(hb);
            if (n) M.organ([hz(T + 12 + n.semi)], t, n.beats * beat * 0.94, { stops: [0, 1, 0.35, 0.06, 0], vol: 0.085, release: 0.25, verb: 'chapel', wet: 0.55 });
          } else if (s.kind === 'choir') {
            if (hb % 4 === 0) choir(M, Fq([chord[0] - 12, chord[1], chord[2]]), t, beat * 4 - 0.06, { vowel: 'o', vol: 0.15, attack: 1.4, release: 1.4, verb: 'chapel', wet: 0.55 });
          } else if (s.kind === 'chords') {
            if (hb % 4 === 0) M.organ(Fq([chord[0] - 12, chord[0], chord[1], chord[2]]), t, beat * 4 - 0.06, { stops: [0.4, 0.7, 0.15, 0, 0], vol: 0.085, chiff: false, attack: 0.6, release: 1.2, verb: 'chapel', wet: 0.6 });
          } else if (hb % 16 === 0) {
            // The water round: a low organ pedal under the drips, nothing else.
            M.organ([hz(T - 12), hz(T - 5)], t, beat * 16 - 0.1, { stops: [0.5, 0.6, 0, 0, 0], vol: 0.09, chiff: false, attack: 2, release: 3, verb: 'chapel', wet: 0.6 });
          }
          // Drips, lower and softer than before, and the bell below every eight bars.
          if (r.chance(s.kind === 'water' ? 0.45 : 0.25)) M.drip(t + r.range(0, beat * 0.9), { freq: r.range(380, 720), vol: 0.07, pan: r.range(-0.7, 0.7), verb: 'chapel', wet: 0.55 });
          if (i % 32 === 0) M.bell(hz(T - 12), t + 0.3, { kind: 'church', decay: 5.5, vol: 0.09, pan: -0.3, verb: 'chapel', wet: 0.7 });
        }
        // Fight: timpani on E and B, deep toms between, a frame drum's pattern, rolls into every fourth bar.
        const roll = bar % 4 === 3 && pos >= 12;
        if (pos === 0) timpani(F, hz(T), t, { vol: 0.34, verb: 'chapel', wet: 0.25 });
        if (pos === 8) timpani(F, hz(T - 5), t, { vol: 0.28, verb: 'chapel', wet: 0.25 });
        if (pos === 12 && !roll && r.chance(0.6)) timpani(F, hz(T), t, { vol: 0.16, decay: 1.2, light: true });
        if (roll) timpani(F, hz(T), t, { vol: 0.07 + 0.035 * (pos - 12), decay: 0.6, light: true });
        if (pos === 4 || pos === 10 || (pos === 14 && !roll)) drum(F, t, { f: pos === 10 ? 92 : 78, vol: 0.26, pan: pos === 10 ? 0.25 : -0.25, verb: 'chapel', wet: 0.2 });
        if (pos % 2 === 0 && !roll) frame(F, t, pos % 4 === 0 ? { f: 120, vol: 0.12, pan: 0.35 } : { rim: true, rimF: 760, vol: pos === 6 || pos === 14 ? 0.12 : 0.06, pan: 0.35 });
        if (pos % 4 === 0) {
          const line = bar % 2 ? [40, 41, 43, 41] : [40, 41, 40, 35];
          bow(F, hz(line[pos / 4]), t, beat * 0.95, { vol: 0.12, cutoff: 520, attack: 0.05, release: 0.3, rosin: 0.35, pan: 0.15, verb: 'chapel', wet: 0.2 });
        }
        // Master: the Vigil's singers, low, and low brass with the hymn's chords; the toms doubled.
        if (i % 16 === 0) choir(X, Fq([chord[0] - 12, chord[0], chord[1], chord[2]]), t, beat * 4 - 0.06, { vowel: 'u', vol: 0.18, attack: 0.9, release: 0.9, verb: 'chapel', wet: 0.5 });
        if (i % 32 === 0) lowBrass(X, Fq([chord[0] - 12, chord[0] - 5]), t, beat * 7.6, { vol: 0.15, cutoff: 600, attack: 2.4, verb: 'chapel', wet: 0.35 });
        if (pos === 2 || pos === 6 || pos === 12) drum(X, t, { f: 70, decay: 0.7, vol: 0.3, pan: pos === 6 ? 0.3 : -0.2, verb: 'chapel', wet: 0.2 });
      },
    });
  }

  /* ---------- The fight won: three ideas of a haunting victory ---------- */
  const C3 = 48;
  // Each variant plays through its own trim (set by measurement) and a low-pass, like the floors.
  const WIN_TRIM = { A: 0.45, B: 0.367, C: 0.412 };
  const sub = (k, v) => lowKit(k.sub(WIN_TRIM[v]), 2600);
  Lab.sound({
    group: 'stings', id: 'sting-win', round: 2, name: 'A fight won', now: 'victory', len: 4,
    when: 'The fight’s end card, won.',
    notes: 'A haunting victory, not a fanfare: the minor gives way, but the room stays dark.',
    variants: {
      A: (k0, t) => {   // the organ's C minor swells into C major (a Picardy third), a muffled bell under the turn
        const k = sub(k0, 'A');
        k.organ(Fq([C3, C3 + 7, C3 + 12, C3 + 15]), t, 1.5, { stops: [0, 1, 0.3, 0.06, 0], vol: 0.16, attack: 0.5, release: 0.35, chiff: false, verb: 'hall', wet: 0.4 });
        k.organ(Fq([C3, C3 + 7, C3 + 12, C3 + 16, C3 + 19]), t + 1.3, 1.6, { stops: [0, 1, 0.3, 0.06, 0], vol: 0.16, attack: 0.35, release: 1.1, chiff: false, verb: 'hall', wet: 0.45 });
        k.bell(hz(C3 + 12), t + 1.3, { kind: 'church', decay: 2.4, vol: 0.09, verb: 'hall', wet: 0.5 });
      },
      B: (k0, t) => {   // a breath let out; the choir's C minor opens to a hollow fifth, no third at all
        const k = sub(k0, 'B');
        k.noise(t, 1.4, { filter: 'lowpass', freq: 1100, to: 300, q: 0.4, attack: 0.25, release: 1, hold: true, vol: 0.09, verb: 'hall', wet: 0.3 });
        choir(k, Fq([C3, C3 + 3, C3 + 7, C3 + 12]), t + 0.3, 1.5, { vowel: 'o', vol: 0.2, attack: 0.5, release: 0.4, verb: 'hall', wet: 0.45 });
        choir(k, Fq([C3, C3 + 7, C3 + 12, C3 + 19]), t + 1.6, 1.45, { vowel: 'u', vol: 0.21, attack: 0.3, release: 0.95, verb: 'hall', wet: 0.45 });
        k.bell(hz(C3), t + 1.6, { kind: 'church', decay: 1.9, vol: 0.1, verb: 'hall', wet: 0.45 });
      },
      C: (k0, t) => {   // two tolls far below; bowed strings turn from A flat major to C major
        const k = sub(k0, 'C');
        k.bell(hz(C3), t, { kind: 'church', decay: 2, vol: 0.11, verb: 'hall', wet: 0.4 });
        k.bell(hz(C3), t + 1.15, { kind: 'church', decay: 1.7, vol: 0.1, verb: 'hall', wet: 0.4 });
        [[44, 0.2], [51, 0.24], [56, 0.18]].forEach(([m, d]) => bow(k, hz(m), t + d, 1.3, { vol: 0.13, cutoff: 900, attack: 0.5, release: 0.35, pan: (m - 50) / 20, verb: 'hall', wet: 0.4 }));
        [[48, 1.2], [52, 1.25], [55, 1.3], [60, 1.32]].forEach(([m, d]) => bow(k, hz(m), t + d, 1.6, { vol: 0.13, cutoff: 1000, attack: 0.45, release: 0.95, pan: (m - 50) / 20, verb: 'hall', wet: 0.38 }));
      },
    },
  });
})(typeof self !== 'undefined' ? self : this);
