/* Sound Lab, effects B: the expeditions, sanity and the mind, spoils and growth, the occult, the horrors and their
 * masters. Proposals only: nothing here plays in the game. Each sound has two ideas (A and B; C where a third is worth
 * hearing), usually one physical (foley) and one musical.
 *
 * Each expedition has its own timbres so it can be told blind: the Grand Army brass, snare and boots; the Dig pick,
 * stone and earth; the Burglars lockpicks, cloth, coins and a muffled latch; the Order water, a low choir and a
 * handbell; the Kennel a whistle, stylised barks and paws; the Asylum straps, buckles, an electric hum, a typewriter
 * and a bolt; the Works steam, gears, pistons and a valve; the Watch small bells, a wire's twang and an iron grate.
 *
 * Levels: each sound names its tier (routine, action, signature, wake: a momentary loudness of about −36, −31, −28
 * and −24 LUFS), and TRIM below holds the measured correction of each variant to its tier (from an offline render).
 * Lab.noTrim = true plays them untrimmed. */
(function () {
  'use strict';
  const Lab = self.Lab;
  const db = x => Math.pow(10, x / 20);
  const M = s => Lab.midi(s), H = s => Lab.note(s), hz = Lab.hz;
  const TIER = { routine: -36, action: -31, signature: -28, wake: -24 };
  // Measured corrections (dB) to bring each variant to its tier, and lengths (s) where the recipe's guess was off.
  const TRIM = {
    'exp-army-steel:A': -5.2, 'exp-army-steel:B': 0.6, 'exp-army-forward:A': -1.6, 'exp-army-forward:B': 1.9,
    'exp-army-orders:A': 0.7, 'exp-army-orders:B': -0.7, 'exp-army-formation:A': -2.6, 'exp-army-formation:B': -1.6,
    'exp-army-veteran:A': -0.7, 'exp-army-veteran:B': 1.7, 'exp-dig-shaft:A': 0.2, 'exp-dig-shaft:B': -0.2,
    'exp-dig-pick:A': -5.7, 'exp-dig-pick:B': -7.3, 'exp-dig-burrow:A': 1.4, 'exp-dig-burrow:B': -0.7,
    'exp-dig-walls:A': -7.6, 'exp-dig-walls:B': -7, 'exp-dig-tunnel:A': -3.4, 'exp-dig-tunnel:B': 11.9,
    'exp-dig-find:A': 4.3, 'exp-dig-find:B': 2.1, 'exp-burg-jemmy:A': 11.7, 'exp-burg-jemmy:B': -0.6,
    'exp-burg-sleight:A': 15.3, 'exp-burg-sleight:B': 1.4, 'exp-burg-buy:A': 2.9, 'exp-burg-buy:B': -3.4,
    'exp-burg-feet:A': 13.9, 'exp-burg-feet:B': -2.4, 'exp-burg-backstab:A': -4, 'exp-burg-backstab:B': -9.1,
    'exp-burg-take:A': 0.9, 'exp-burg-take:B': 4.6, 'exp-burg-fence:A': 5, 'exp-burg-fence:B': 0.1,
    'exp-order-hymn:A': -10.7, 'exp-order-hymn:B': 1.7, 'exp-order-raise:A': 0.7, 'exp-order-raise:B': 1.6,
    'exp-order-flood:A': -1.2, 'exp-order-flood:B': -1.7, 'exp-order-drown:A': -5.5, 'exp-order-drown:B': -7.6,
    'exp-order-binding:A': -4.4, 'exp-order-binding:B': 0.8, 'exp-order-tidemark:A': 9.8,
    'exp-order-tidemark:B': 1.8, 'exp-kennel-whistle:A': -0.2, 'exp-kennel-whistle:B': -2.4,
    'exp-kennel-pack:A': 9.7, 'exp-kennel-pack:B': 2.8, 'exp-kennel-mob:A': -3.2, 'exp-kennel-mob:B': -6,
    'exp-kennel-out:A': 10, 'exp-kennel-out:B': -0.6, 'exp-kennel-litter:A': 11.7, 'exp-kennel-litter:B': -0.1,
    'exp-asy-restraint:A': 2.6, 'exp-asy-restraint:B': 1.2, 'exp-asy-commit:A': 0.2, 'exp-asy-commit:B': -2.2,
    'exp-asy-release:A': -3, 'exp-asy-release:B': -7.4, 'exp-asy-held:A': 1.9, 'exp-asy-held:B': -1.9,
    'exp-asy-move:A': -1.2, 'exp-asy-move:B': -4.5, 'exp-asy-casefile:A': 4, 'exp-asy-casefile:B': 4.5,
    'exp-works-overhaul:A': -3.2, 'exp-works-overhaul:B': 2, 'exp-works-steam:A': 3.4, 'exp-works-steam:B': -0.2,
    'exp-works-engine:A': -6.3, 'exp-works-engine:B': -6.7, 'exp-works-rest:A': -3.7, 'exp-works-rest:B': 22.5,
    'exp-works-couple:A': -5.5, 'exp-works-couple:B': -2.9, 'exp-works-part:A': -3.4, 'exp-works-part:B': -5.3,
    'exp-works-workshop:A': -3.7, 'exp-works-workshop:B': 0.3, 'exp-watch-wire:A': -4.8, 'exp-watch-wire:B': 3.4,
    'exp-watch-cross:A': -7.8, 'exp-watch-cross:B': 1.8, 'exp-watch-snare:A': -3.1, 'exp-watch-snare:B': 3.2,
    'exp-watch-ring:A': 3.9, 'exp-watch-ring:B': 1.3, 'exp-watch-vault:A': -1.4, 'exp-watch-vault:B': -1.8,
    'exp-watch-grate:A': -7.1, 'exp-watch-grate:B': -5.8, 'exp-watch-spool:A': -4.5, 'exp-watch-spool:B': -4.6,
    'exp-watch-salvage:A': -1.6, 'exp-watch-salvage:B': -0.8, 'san-loss:A': -8.2, 'san-loss:B': 0.6,
    'san-loss-big:A': -5.7, 'san-loss-big:B': -2.7, 'san-price:A': -1.4, 'san-price:B': -5.6, 'san-gain:A': -7.6,
    'san-gain:B': -4.2, 'san-lucid:A': -1.9, 'san-lucid:B': -3.3, 'san-shaken:A': -0.6, 'san-shaken:B': -0.1,
    'san-rout:A': 1.3, 'san-rout:B': 0.7, 'san-haunt:A': 0.1, 'san-haunt:B': -0.1, 'san-stare:A': -3.5,
    'san-stare:B': -1, 'san-last:A': -2.3, 'san-last:B': 0.2, 'san-toll:A': -4.3, 'san-toll:B': -0.6,
    'grow-silver:A': -3, 'grow-silver:B': -2.6, 'grow-spend:A': -0.6, 'grow-spend:B': -2.8,
    'grow-relic-common:A': -0.9, 'grow-relic-common:B': -0.8, 'grow-relic-uncommon:A': -0.8,
    'grow-relic-uncommon:B': -1.1, 'grow-relic-rare:A': -0.3, 'grow-relic-rare:B': 0.6, 'grow-relic-cursed:A': 0.3,
    'grow-relic-cursed:B': -1.9, 'grow-double:A': 3.3, 'grow-double:B': -0.3, 'grow-ability:A': -4.7,
    'grow-ability:B': -6.3, 'grow-ability-major:A': 0.2, 'grow-ability-major:B': -2.2, 'grow-ability-rare:A': 2.2,
    'grow-ability-rare:B': 1, 'grow-rank:A': -4.2, 'grow-rank:B': -1.4, 'grow-recruit:A': 2.4,
    'grow-recruit:B': -2.9, 'grow-dismiss:A': -5.4, 'grow-dismiss:B': -6.6, 'grow-draft:A': 2.2,
    'grow-draft:B': -0.6, 'grow-refund:A': 0.9, 'grow-refund:B': 0.4, 'grow-rest:A': 14.2, 'grow-rest:B': -0.7,
    'grow-spoils:A': 3.4, 'grow-spoils:B': -1.6, 'occ-mutation:A': -0.2, 'occ-mutation:B': -6.9,
    'occ-changed:A': 6.5, 'occ-changed:B': 0.5, 'occ-rite:A': 4.2, 'occ-rite:B': 0.1, 'occ-rite-developed:A': -4.5,
    'occ-rite-developed:B': -1.1, 'occ-rite-forbidden:A': 1, 'occ-rite-forbidden:B': -0.8, 'occ-rite-form:A': 0.9,
    'occ-rite-form:B': -1, 'occ-pact:A': -1.6, 'occ-pact:B': 0.6, 'occ-pact-pays:A': 0, 'occ-pact-pays:B': -3.9,
    'occ-pact-price:A': -2.7, 'occ-pact-price:B': -3.8, 'occ-reading:A': -2.6, 'occ-reading:B': 0.7,
    'occ-shelf:A': 1.1, 'occ-shelf:B': -3.5, 'occ-lore:A': 1.3, 'occ-lore:B': -3.6, 'occ-boon-wait:A': 1.4,
    'occ-boon-wait:B': -12.5, 'occ-boon:A': 0.6, 'occ-boon:B': 0.7, 'occ-tidebook:A': 9.1, 'occ-tidebook:B': -3.1,
    'hor-voice:A': -6.7, 'hor-voice:B': -13.7, 'hor-extra:A': -0.7, 'hor-extra:B': -5.6, 'hor-wake-curator:A': 1.2,
    'hor-wake-curator:B': 0, 'hor-wake-watchman:A': 0.4, 'hor-wake-watchman:B': -1, 'hor-wake-restorer:A': 0.3,
    'hor-wake-restorer:B': -1.6, 'hor-wake-lodger:A': 12.1, 'hor-wake-lodger:B': -5, 'hor-wake-vigil:A': -3.4,
    'hor-wake-vigil:B': -1.3, 'hor-wake-follower:A': 5.2, 'hor-wake-follower:B': 3.6, 'hor-wake-mourner:A': -12.7,
    'hor-wake-mourner:B': 1.4, 'hor-wake-unpicker:A': 4.4, 'hor-wake-unpicker:B': 1.7, 'hor-wake-climber:A': 2.6,
    'hor-wake-climber:B': 2.8, 'hor-wake-mothmother:A': 23.7, 'hor-wake-mothmother:B': 7, 'hor-wake-sleeper:A': 3.2,
    'hor-wake-sleeper:B': 1.2, 'hor-wake-mare:A': -2.6, 'hor-wake-mare:B': -3.5, 'hor-twist-shuffle:A': 2.9,
    'hor-twist-shuffle:B': 1.7, 'hor-twist-mend:A': 11.8, 'hor-twist-mend:B': 3.8, 'hor-twist-call:A': 2.4,
    'hor-twist-call:B': -0.3, 'hor-twist-grief:A': 0.7, 'hor-twist-grief:B': 0.1, 'hor-twist-climb:A': -5.6,
    'hor-twist-climb:B': 4.4, 'hor-twist-follow:A': 3.3, 'hor-twist-follow:B': 6.1, 'hor-twist-lamp:A': 4.2,
    'hor-twist-lamp:B': 1.3, 'hor-twist-moths:A': 20.9, 'hor-twist-moths:B': 8.3
  };
  const LEN = {
    'exp-army-steel': 1.3, 'exp-army-forward': 1, 'exp-army-orders': 1.2, 'exp-army-formation': 0.7,
    'exp-army-veteran': 1.7, 'exp-dig-shaft': 1.8, 'exp-dig-pick': 1.1, 'exp-dig-burrow': 1.1, 'exp-dig-walls': 0.7,
    'exp-dig-tunnel': 0.6, 'exp-dig-find': 1.2, 'exp-burg-jemmy': 0.9, 'exp-burg-sleight': 0.8, 'exp-burg-buy': 0.8,
    'exp-burg-feet': 0.7, 'exp-burg-backstab': 0.8, 'exp-burg-take': 0.9, 'exp-burg-fence': 0.9,
    'exp-order-hymn': 1.8, 'exp-order-raise': 1.7, 'exp-order-flood': 0.9, 'exp-order-drown': 1.1,
    'exp-order-binding': 1.8, 'exp-order-tidemark': 0.9, 'exp-kennel-whistle': 1.4, 'exp-kennel-pack': 0.8,
    'exp-kennel-mob': 0.8, 'exp-kennel-out': 1.1, 'exp-kennel-litter': 1.2, 'exp-asy-restraint': 1,
    'exp-asy-commit': 1, 'exp-asy-release': 0.8, 'exp-asy-held': 0.9, 'exp-asy-move': 1.1, 'exp-asy-casefile': 0.9,
    'exp-works-overhaul': 1.7, 'exp-works-steam': 1, 'exp-works-engine': 0.7, 'exp-works-rest': 1,
    'exp-works-couple': 0.9, 'exp-works-part': 0.6, 'exp-works-workshop': 1.2, 'exp-watch-wire': 1.6,
    'exp-watch-cross': 1.2, 'exp-watch-snare': 0.9, 'exp-watch-ring': 1.6, 'exp-watch-vault': 1.2,
    'exp-watch-grate': 1.1, 'exp-watch-spool': 1.5, 'exp-watch-salvage': 0.6, 'san-loss': 1.1, 'san-loss-big': 1.5,
    'san-price': 2.2, 'san-gain': 1.1, 'san-lucid': 1.3, 'san-shaken': 1.2, 'san-rout': 1.3, 'san-haunt': 2.1,
    'san-stare': 0.5, 'san-last': 1.5, 'san-toll': 1.5, 'grow-silver': 0.5, 'grow-spend': 0.5,
    'grow-relic-common': 1.5, 'grow-relic-uncommon': 1.4, 'grow-relic-rare': 1.4, 'grow-relic-cursed': 1.7,
    'grow-double': 1.3, 'grow-ability': 1.4, 'grow-ability-major': 1.7, 'grow-ability-rare': 1.4, 'grow-rank': 1.5,
    'grow-recruit': 1.4, 'grow-dismiss': 1.4, 'grow-draft': 0.8, 'grow-refund': 0.6, 'grow-rest': 1.5,
    'grow-spoils': 1.5, 'occ-mutation': 1.2, 'occ-changed': 1.6, 'occ-rite': 1.8, 'occ-rite-developed': 1.6,
    'occ-rite-forbidden': 1.3, 'occ-rite-form': 1.2, 'occ-pact': 1.4, 'occ-pact-pays': 0.9, 'occ-pact-price': 1,
    'occ-reading': 1.2, 'occ-shelf': 0.9, 'occ-lore': 0.7, 'occ-boon-wait': 2.3, 'occ-boon': 0.9,
    'occ-tidebook': 1.6, 'hor-voice': 1, 'hor-extra': 0.5, 'hor-wake-curator': 2.2, 'hor-wake-watchman': 2.3,
    'hor-wake-restorer': 2.1, 'hor-wake-lodger': 2.7, 'hor-wake-vigil': 3.8, 'hor-wake-follower': 2.6,
    'hor-wake-mourner': 2.3, 'hor-wake-unpicker': 2.6, 'hor-wake-climber': 2.2, 'hor-wake-mothmother': 2.1,
    'hor-wake-sleeper': 3, 'hor-wake-mare': 3.1, 'hor-twist-shuffle': 1, 'hor-twist-mend': 1.3,
    'hor-twist-call': 2.8, 'hor-twist-grief': 1.3, 'hor-twist-climb': 1.1, 'hor-twist-follow': 1.9,
    'hor-twist-lamp': 1, 'hor-twist-moths': 1
  };
  const A = (o, d) => Object.assign({}, d, o || {});
  Lab.sfxB = { TRIM, LEN, TIER };   // for the calibration that fills them

  function S(def) {
    const variants = {};
    for (const [v, fn] of Object.entries(def.variants)) variants[v] = (k, t, o) => {
      const tr = Lab.noTrim ? 0 : TRIM[def.id + ':' + v] || 0;
      fn(tr ? k.sub(db(tr)) : k, t, o || {});
    };
    return Lab.sound(Object.assign({}, def, { variants, target: TIER[def.tier], len: LEN[def.id] || def.len || 1 }));
  }

  /* ---------- Shared parts ---------- */
  // A bank of band-passes (formants) in parallel: returns the node to feed.
  function formant(k, bands, o) {
    const inp = k.ctx.createGain(), out = k.ctx.createGain();
    for (const [f, q, a] of bands) {
      const bp = k.ctx.createBiquadFilter(), g = k.ctx.createGain();
      bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; g.gain.value = a;
      inp.connect(bp); bp.connect(g); g.connect(out);
    }
    k.route(out, o || {});
    return inp;
  }
  // Scattered small hits over a span (rubble, paws, wings, coins): fn(at, i, r).
  function scatter(k, t, dur, n, seed, fn) {
    const r = Lab.rng(seed);
    for (let i = 0; i < n; i++) fn(t + dur * Math.pow(r(), 1.3), i, r);
  }

  const ARMY = {
    bugle(k, t, f, dur, v, o) {
      const d = { attack: 0.03, hold: true, release: Math.min(0.14, dur * 0.4), verb: 'room', wet: 0.22 };
      k.tone(f, t, dur, A(o, Object.assign({ type: 'sawtooth', cutoff: Math.min(5200, f * 3.4), q: 1.3, vol: v, vib: { rate: 5.2, depth: 7, delay: 0.18 } }, d)));
      k.tone(f, t, dur, A(o, Object.assign({ type: 'triangle', vol: v * 0.6 }, d)));
      k.noise(t, 0.045, A(o, { filter: 'bandpass', freq: f * 2, q: 3, vol: v * 0.35 }));
    },
    snare(k, t, v, o) {
      k.noise(t, 0.16, A(o, { filter: 'bandpass', freq: 2500, q: 0.6, vol: v, verb: 'room', wet: 0.2 }));
      k.tone(195, t, 0.08, A(o, { type: 'triangle', to: 160, vol: v * 0.6 }));
    },
    roll(k, t, dur, v, o) {
      const n = Math.max(3, Math.round(dur / 0.038));
      for (let i = 0; i < n; i++) ARMY.snare(k, t + i * 0.038, v * (0.3 + 0.7 * i / n) * (i % 2 ? 0.75 : 1), o);
    },
    boot(k, t, v, o) {
      k.thump(t, A(o, { freq: 72, decay: 0.12, punch: 1.8, vol: v }));
      k.noise(t, 0.08, A(o, { filter: 'bandpass', freq: 1100, q: 1.2, vol: v * 0.5 }));
    },
  };
  const C4 = 261.63, G4 = 392, C5 = 523.25, E5 = 659.26, G5 = 783.99;

  const DIG = {
    pick(k, t, v, o) {
      k.metal(t, A(o, { freq: 1350, decay: 0.25, vol: v }));
      k.click(t, A(o, { freq: 4200, q: 1, vol: v * 1.3, decay: 0.012 }));
      k.noise(t + 0.004, 0.14, A(o, { filter: 'bandpass', freq: 1500, q: 0.9, vol: v * 0.6 }));
    },
    rubble(k, t, dur, v, o, seed) {
      scatter(k, t, dur, Math.round(dur * 24), seed || 5, (at, i, r) =>
        k.click(at, A(o, { freq: 450 + r() * 1700, q: 2.5, vol: v * (0.3 + 0.7 * r()), decay: 0.02 + r() * 0.035 })));
      k.noise(t, dur, A(o, { filter: 'lowpass', freq: 380, vol: v * 0.8, attack: 0.01, hold: true, release: dur * 0.7 }));
    },
    dirt(k, t, dur, v, o) {
      k.paper(t, dur, A(o, { bright: 650, vol: v }));
      k.noise(t, dur, A(o, { filter: 'lowpass', freq: 260, vol: v * 0.6, attack: 0.02, hold: true, release: dur * 0.6 }));
    },
    trowel(k, t, dur, v, o) {
      k.noise(t, dur, A(o, { filter: 'bandpass', freq: 3000, to: 2100, q: 4, vol: v, attack: 0.015, hold: true, release: 0.04 }));
      k.noise(t, dur, A(o, { filter: 'bandpass', freq: 900, q: 2, vol: v * 0.5, attack: 0.015, hold: true, release: 0.04 }));
    },
    stone(k, t, v, o) {
      k.thump(t, A(o, { freq: 70, decay: 0.22, punch: 1.6, vol: v }));
      k.noise(t, 0.12, A(o, { filter: 'lowpass', freq: 900, vol: v * 0.45 }));
    },
    // A low wooden marimba-like note: the Dig's musical voice (stone and hollow wood).
    log(k, t, m, v, o) {
      k.tone(hz(m), t, 0.45, A(o, { type: 'sine', vol: v, verb: 'room', wet: 0.25 }));
      k.tone(hz(m) * 3.98, t, 0.08, A(o, { type: 'sine', vol: v * 0.25 }));
    },
  };

  const BURG = {
    picks(k, t, n, v, o, seed) {
      const r = Lab.rng(seed || n * 31 + 7);
      for (let i = 0; i < n; i++) k.click(t + i * 0.055 + r() * 0.025, A(o, { freq: 4600 + r() * 2400, q: 6, vol: v * (0.5 + 0.5 * r()), decay: 0.008 }));
    },
    cloth(k, t, dur, v, o) { k.paper(t, dur, A(o, { bright: 1250, vol: v })); },
    coin(k, t, f, v, o) {
      k.bell(f, t, A(o, { kind: 'hand', decay: 0.45, vol: v }));
      k.click(t, A(o, { freq: 6500, q: 3, vol: v * 0.5, decay: 0.006 }));
    },
    latch(k, t, v, o) {
      k.click(t, A(o, { freq: 1400, q: 1.4, vol: v, decay: 0.03 }));
      k.thump(t + 0.012, A(o, { freq: 120, decay: 0.07, punch: 1.5, vol: v * 0.7 }));
    },
    pizz(k, t, m, v, o) { k.pluck(hz(m), t, A(o, { decay: 0.5, bright: 0.35, damp: 0.985, vol: v })); },
  };

  const ORDER = {
    wave(k, t, dur, v, o) {
      k.noise(t, dur, A(o, { filter: 'lowpass', freq: 280, to: 1000, glide: dur * 0.55, attack: dur * 0.45, hold: true, release: dur * 0.5, vol: v, verb: 'room', wet: 0.2 }));
    },
    handbell(k, t, f, v, o) { k.bell(f, t, A(o, { kind: 'hand', decay: 1.3, vol: v, verb: 'room', wet: 0.3 })); },
    choir(k, t, ms, dur, v, o) {
      k.choir(ms.map(hz), t, dur, A(o, { vowel: 'o', vol: v, attack: Math.min(0.5, dur * 0.4), release: dur * 0.4, verb: 'room', wet: 0.3 }));
    },
    drips(k, t, n, v, o, seed) {
      const r = Lab.rng(seed || n * 17 + 3);
      for (let i = 0; i < n; i++) k.drip(t + i * 0.13 + r() * 0.08, A(o, { freq: 650 + r() * 700, vol: v }));
    },
  };

  const KEN = {
    whistle(k, t, f, f2, dur, v, o) {
      k.tone(f, t, dur, A(o, { type: 'sine', to: f2, glide: dur * 0.8, attack: 0.02, hold: true, release: 0.05, vol: v, vib: { rate: 8, depth: 10, delay: 0.05 } }));
      k.noise(t, dur, A(o, { filter: 'bandpass', freq: (f + f2) / 2, q: 10, vol: v * 0.6, attack: 0.02, hold: true, release: 0.05 }));
    },
    bark(k, t, f, v, o) {
      const inp = formant(k, [[620, 3, 1.6], [1450, 4, 1]], A(o, { verb: 'room', wet: 0.2 }));
      k.tone(f, t, 0.12, { type: 'sawtooth', to: f * 0.6, glide: 0.1, vol: v, attack: 0.006, dest: inp });
      k.noise(t, 0.06, { filter: 'bandpass', freq: 1500, q: 1.2, vol: v * 0.5, dest: inp });
    },
    yip(k, t, f, v, o) {
      const inp = formant(k, [[1100, 3, 1.4], [2400, 4, 0.8]], A(o, { verb: 'room', wet: 0.15 }));
      k.tone(f, t, 0.075, { type: 'sawtooth', to: f * 0.72, glide: 0.07, vol: v, attack: 0.005, dest: inp });
    },
    growl(k, t, dur, v, o) {
      k.creak(t, dur, A(o, { freq: 320, rate: 48, to: 38, q: 3, vol: v }));
      k.tone(82, t, dur, A(o, { type: 'sawtooth', cutoff: 340, attack: 0.06, hold: true, release: 0.12, vol: v * 0.5, vib: { rate: 17, depth: 45, delay: 0.02 } }));
    },
    paws(k, t, dur, n, v, o, seed) {
      scatter(k, t, dur, n, seed || 21, (at, i, r) => {
        k.click(at, A(o, { freq: 700 + r() * 500, q: 2, vol: v, decay: 0.025 }));
        if (i % 2) k.click(at + 0.008, A(o, { freq: 3600, q: 4, vol: v * 0.35, decay: 0.006 }));
      });
    },
  };

  const ASY = {
    strap(k, t, dur, v, o) {
      k.creak(t, dur, A(o, { freq: 650, rate: 110, to: 35, q: 5, vol: v }));
      k.noise(t, dur, A(o, { filter: 'bandpass', freq: 1700, q: 1.2, vol: v * 0.2, attack: 0.02, hold: true, release: 0.05 }));
    },
    buckle(k, t, v, o) {
      k.metal(t, A(o, { freq: 2300, decay: 0.12, vol: v }));
      k.click(t + 0.03, A(o, { freq: 3500, q: 3, vol: v * 0.8, decay: 0.01 }));
    },
    hum(k, t, dur, v, o) {
      const d = { attack: 0.05, hold: true, release: 0.12 };
      k.tone(60, t, dur, A(o, Object.assign({ type: 'sawtooth', cutoff: 420, vol: v }, d)));
      k.tone(120, t, dur, A(o, Object.assign({ type: 'square', cutoff: 800, vol: v * 0.35 }, d)));
      k.noise(t, dur, A(o, Object.assign({ filter: 'highpass', freq: 5000, vol: v * 0.1 }, d)));
    },
    key(k, t, v, o) {
      k.click(t, A(o, { freq: 2600, q: 1.1, vol: v, decay: 0.022 }));
      k.thump(t, A(o, { freq: 160, decay: 0.045, punch: 1.4, vol: v * 0.6 }));
    },
    bolt(k, t, v, o) {
      k.noise(t, 0.13, A(o, { filter: 'bandpass', freq: 1000, to: 620, q: 3, vol: v * 0.6, attack: 0.01, hold: true, release: 0.03 }));
      k.metal(t + 0.13, A(o, { freq: 340, decay: 0.3, vol: v }));
      k.thump(t + 0.13, A(o, { freq: 85, decay: 0.15, vol: v * 1.2 }));
    },
    // A glass harmonica: the Asylum's musical voice, wet fingers on glass.
    glass(k, t, m, dur, v, o) {
      k.tone(hz(m), t, dur, A(o, { type: 'sine', attack: 0.12, hold: true, release: dur * 0.5, vol: v, vib: { rate: 4, depth: 6, delay: 0.2 }, verb: 'room', wet: 0.3 }));
      k.tone(hz(m) * 2, t, dur, A(o, { type: 'sine', attack: 0.12, hold: true, release: dur * 0.5, vol: v * 0.15 }));
    },
  };

  const WORKS = {
    steam(k, t, dur, v, o) {
      k.noise(t, dur, A(o, { filter: 'highpass', freq: 3200, attack: 0.012, hold: true, release: dur * 0.55, vol: v }));
      k.noise(t, dur, A(o, { filter: 'bandpass', freq: 1500, q: 0.7, attack: 0.012, hold: true, release: dur * 0.6, vol: v * 0.45 }));
    },
    ratchet(k, t, n, rate, v, o) {
      for (let i = 0; i < n; i++) k.click(t + i / rate, A(o, { freq: 2100 + (i % 2) * 600, q: 3, vol: v, decay: 0.014 }));
    },
    piston(k, t, v, o) {
      k.thump(t, A(o, { freq: 52, decay: 0.24, punch: 2.2, vol: v }));
      k.metal(t, A(o, { freq: 210, decay: 0.2, vol: v * 0.22 }));
      WORKS.steam(k, t + 0.05, 0.2, v * 0.22, o);
    },
    clank(k, t, f, v, o) { k.metal(t, A(o, { freq: f || 260, decay: 0.5, vol: v, verb: 'room', wet: 0.25 })); },
    whistle(k, t, dur, v, o) {
      [587, 740, 880].forEach((f, i) => k.tone(f, t, dur, A(o, { type: 'sawtooth', cutoff: 1800, attack: 0.06, hold: true, release: 0.15, vol: v * (i ? 0.6 : 1), detune: i * 4 })));
      k.noise(t, dur, A(o, { filter: 'bandpass', freq: 2000, q: 2, attack: 0.03, hold: true, release: 0.1, vol: v * 0.6 }));
    },
    // A clockwork tine (the Works' musical voice): a music box made of iron.
    tine(k, t, m, v, o) { k.bell(hz(m), t, A(o, { kind: 'box', decay: 0.9, vol: v })); k.click(t, A(o, { freq: 3000, q: 3, vol: v * 0.3, decay: 0.008 })); },
  };

  const WATCH = {
    bell(k, t, f, v, o) { k.bell(f, t, A(o, { kind: 'hand', decay: 0.8, vol: v, verb: 'room', wet: 0.2 })); },
    twang(k, t, f, v, o) {
      k.pluck(f, t, A(o, { decay: 1.1, bright: 0.95, damp: 0.9985, vol: v }));
      k.tone(f * 3.01, t, 0.6, A(o, { type: 'sine', to: f * 2.97, vol: v * 0.12 }));
    },
    grate(k, t, v, o) {
      k.metal(t, A(o, { freq: 170, decay: 0.8, vol: v, verb: 'room', wet: 0.25 }));
      k.thump(t, A(o, { freq: 65, decay: 0.3, vol: v * 1.3 }));
    },
    hammer(k, t, v, o) {
      k.metal(t, A(o, { freq: 880, decay: 0.18, vol: v }));
      k.thump(t, A(o, { freq: 110, decay: 0.08, vol: v }));
    },
    taut(k, t, dur, v, o) { k.creak(t, dur, A(o, { freq: 1500, rate: 25, to: 140, q: 12, vol: v })); },
  };

  const MIND = {
    // A swell that grows and is cut off, as if played backwards.
    swell(k, t, ms, dur, v, o) {
      k.pad(ms.map(hz), t, dur, A(o, { type: 'sawtooth', cutoff: 800, detune: 22, attack: dur * 0.8, release: 0.06, vol: v, verb: 'room', wet: 0.3 }));
    },
    whisper(k, t, dur, v, o, vowel) {
      const bands = vowel === 'u' ? [[350, 7, 1], [800, 7, 0.6], [2500, 8, 0.35]] : [[700, 6, 1], [1200, 7, 0.7], [2600, 8, 0.5]];
      const inp = formant(k, bands, A(o, { verb: 'room', wet: 0.3 }));
      k.noise(t, dur, { filter: 'highpass', freq: 300, vol: v, attack: dur * 0.3, hold: true, release: dur * 0.5, dest: inp });
    },
    heart(k, t, v, o) {
      k.thump(t, A(o, { freq: 46, decay: 0.18, punch: 1.6, vol: v }));
      k.thump(t + 0.2, A(o, { freq: 43, decay: 0.22, punch: 1.6, vol: v * 0.75 }));
    },
    bend(k, t, f, dur, v, o, to) {
      k.tone(f, t, dur, A(o, { type: 'sine', to: f * (to || 0.89), attack: 0.01, vol: v, verb: 'room', wet: 0.3 }));
      k.tone(f * 1.004, t, dur, A(o, { type: 'sine', to: f * (to || 0.89) * 1.01, attack: 0.01, vol: v * 0.7 }));
    },
  };
  // A quill on paper: short scratches.
  function quill(k, t, n, v, o, seed) {
    const r = Lab.rng(seed || 77);
    let at = t;
    for (let i = 0; i < n; i++) {
      const d = 0.05 + r() * 0.07;
      k.noise(at, d, A(o, { filter: 'bandpass', freq: 3800 + r() * 1800, q: 3, vol: v * (0.6 + 0.4 * r()), attack: 0.008, hold: true, release: 0.02 }));
      at += d + 0.02 + r() * 0.03;
    }
  }
  const book = (k, t, v, o) => { k.paper(t, 0.12, A(o, { bright: 2200, vol: v * 0.6 })); k.thump(t + 0.1, A(o, { freq: 95, decay: 0.1, punch: 1.5, vol: v })); };

  /* ======================= The expeditions ======================= */
  const X = (def) => S(Object.assign({ group: 'expeditions' }, def));

  // The Grand Army Post: brass, snare, boots.
  X({ id: 'exp-army-steel', name: 'Steel (Grand Army)', tier: 'signature', now: 'select', len: 1.2,
    when: 'Steel (E): sanity paid, this turn’s losing attack will draw back instead.',
    notes: 'A: a sabre drawn from its scabbard and held ringing. B: a bugle’s rallying call over a snare flam.',
    variants: {
      A: (k, t) => { k.noise(t, 0.34, { filter: 'bandpass', freq: 2600, to: 6200, q: 5, vol: 0.05, attack: 0.03, hold: true, release: 0.05 }); k.metal(t + 0.34, { freq: 1480, decay: 0.85, vol: 0.05, verb: 'room', wet: 0.25 }); k.click(t + 0.34, { freq: 5000, vol: 0.06 }); },
      B: (k, t) => { ARMY.snare(k, t, 0.05); ARMY.snare(k, t + 0.035, 0.06); ARMY.bugle(k, t + 0.1, G4, 0.14, 0.035); ARMY.bugle(k, t + 0.26, C5, 0.14, 0.035); ARMY.bugle(k, t + 0.42, E5, 0.5, 0.035); },
    } });
  X({ id: 'exp-army-forward', name: 'Forward! (Grand Army)', tier: 'action', now: 'select', len: 0.9,
    when: 'Forward!: once a fight, an extra move this turn by a different piece.',
    notes: 'A: the charge on a bugle. B: boots at the double over a snare roll.',
    variants: {
      A: (k, t) => { [G4, C5, E5, G5].forEach((f, i) => ARMY.bugle(k, t + i * 0.11, f, i === 3 ? 0.42 : 0.09, 0.03)); },
      B: (k, t) => { ARMY.roll(k, t, 0.32, 0.03); for (let i = 0; i < 4; i++) ARMY.boot(k, t + 0.34 + i * 0.12, 0.09); },
    } });
  X({ id: 'exp-army-orders', name: 'Orders of the day (Grand Army)', tier: 'action', now: 'select', len: 0.9,
    when: 'An order chosen at placement (Hold the line, Advance, Fix bayonets, No quarter).',
    notes: 'A: an order unfolded, sealed with a stamp and a drum tap. B: a three-stroke drum cadence and a low horn.',
    variants: {
      A: (k, t) => { k.paper(t, 0.22, { bright: 2600, vol: 0.06 }); k.thump(t + 0.3, { freq: 110, decay: 0.08, vol: 0.12 }); ARMY.snare(k, t + 0.46, 0.04); },
      B: (k, t) => { ARMY.snare(k, t, 0.04); ARMY.snare(k, t + 0.14, 0.045); ARMY.snare(k, t + 0.28, 0.06); ARMY.bugle(k, t + 0.28, C4, 0.5, 0.03); },
    } });
  X({ id: 'exp-army-formation', name: 'Formation holds (Grand Army)', tier: 'action', now: 'ability', len: 0.6,
    when: 'Formation: a piece with a friend beside it wins a tied fight.',
    notes: 'A: two boots stamped as one and a shoulder of arms. B: a brass fifth, short and square.',
    variants: {
      A: (k, t) => { ARMY.boot(k, t, 0.1); ARMY.boot(k, t + 0.012, 0.08, { pan: 0.3 }); k.metal(t + 0.02, { freq: 620, decay: 0.25, vol: 0.03 }); },
      B: (k, t) => { ARMY.bugle(k, t, C4, 0.28, 0.025); ARMY.bugle(k, t, G4, 0.28, 0.022); },
    } });
  X({ id: 'exp-army-veteran', name: 'A veteran learns (Grand Army)', tier: 'signature', now: 'ability-major', len: 1.2,
    when: 'Veterans: a piece’s 5th, 15th or 25th kill teaches an ability; every 10th kill raises it a rank.',
    notes: 'A: a snare roll and a rising call, a medal pinned. B: a short brass chorale, three chords.',
    variants: {
      A: (k, t) => { ARMY.roll(k, t, 0.36, 0.028); ARMY.bugle(k, t + 0.38, G4, 0.12, 0.03); ARMY.bugle(k, t + 0.52, C5, 0.5, 0.034); k.metal(t + 0.55, { freq: 2600, decay: 0.3, vol: 0.02 }); },
      B: (k, t) => { [[C4, E5 / 2, G4], [261.63 * 4 / 3, 440, 523.25], [G4 / 2 * 2, 493.88, 587.33]].forEach((ch, i) => ch.forEach(f => ARMY.bugle(k, t + i * 0.28, f, i === 2 ? 0.6 : 0.26, 0.017))); },
    } });

  // The Antiquarian Society's Dig: pick, stone, earth.
  X({ id: 'exp-dig-shaft', name: 'The Shaft (Dig)', tier: 'signature', now: 'select', len: 1.4,
    when: 'The Shaft (G): a piece beside shelving or water goes down and comes up beside any other.',
    notes: 'A: earth gives way under the piece, and it climbs out elsewhere with a scatter of stones. B: a wooden voice going down, a hollow pause, and coming up.',
    variants: {
      A: (k, t) => { DIG.dirt(k, t, 0.45, 0.06); DIG.stone(k, t + 0.1, 0.12); DIG.trowel(k, t + 0.72, 0.2, 0.025); DIG.rubble(k, t + 0.8, 0.45, 0.05, {}, 9); },
      B: (k, t) => { [M('D4'), M('A3'), M('F3'), M('D3')].forEach((m, i) => DIG.log(k, t + i * 0.09, m, 0.06)); k.tone(70, t + 0.4, 0.5, { type: 'sine', to: 140, attack: 0.2, hold: true, release: 0.2, vol: 0.05 }); [M('D3'), M('F3'), M('A3'), M('D4')].forEach((m, i) => DIG.log(k, t + 0.85 + i * 0.08, m, 0.06)); },
    } });
  X({ id: 'exp-dig-pick', name: 'Pick and shovel (Dig)', tier: 'action', now: 'select', len: 1.1,
    when: 'Pick and shovel: a 3 knocks down shelving or water beside it for the fight.',
    notes: 'A: three blows of a pick and the wall comes down. B: one heavy blow, and the stone answers like a struck slab.',
    variants: {
      A: (k, t) => { DIG.pick(k, t, 0.05); DIG.pick(k, t + 0.2, 0.055); DIG.pick(k, t + 0.4, 0.06); DIG.rubble(k, t + 0.45, 0.6, 0.07, {}, 13); DIG.stone(k, t + 0.5, 0.14); },
      B: (k, t) => { DIG.pick(k, t, 0.06); k.bell(H('A2'), t + 0.01, { kind: 'glass', decay: 0.9, vol: 0.06 }); DIG.rubble(k, t + 0.1, 0.5, 0.04, {}, 17); },
    } });
  X({ id: 'exp-dig-burrow', name: 'Burrow (Dig)', tier: 'action', now: 'select', len: 1.0,
    when: 'Burrow (L): a 3 opens a mouth in shelving, water or the stone around the board; the second mouth joins the two.',
    notes: 'A: a trowel bites, earth trickles, and the hole knocks hollow. B: air moving down a long tube.',
    variants: {
      A: (k, t) => { DIG.trowel(k, t, 0.14, 0.03); DIG.trowel(k, t + 0.2, 0.12, 0.03); DIG.dirt(k, t + 0.3, 0.5, 0.04); k.tone(150, t + 0.55, 0.25, { type: 'sine', to: 120, vol: 0.06, verb: 'room', wet: 0.4 }); },
      B: (k, t) => { k.noise(t, 0.8, { filter: 'bandpass', freq: 220, to: 600, q: 8, vol: 0.12, attack: 0.3, hold: true, release: 0.3 }); k.tone(110, t, 0.8, { type: 'sine', to: 165, attack: 0.3, hold: true, release: 0.3, vol: 0.035 }); },
    } });
  X({ id: 'exp-dig-walls', name: 'Laying the walls (Dig)', tier: 'routine', now: 'move', len: 0.8,
    when: 'Laying the walls: at placement, a wall of the middle rows is moved.',
    notes: 'A: a block dragged over flags and set down. B: two low wooden knocks, the second lower.',
    variants: {
      A: (k, t) => { k.noise(t, 0.35, { filter: 'lowpass', freq: 500, to: 300, q: 2, vol: 0.07, attack: 0.03, hold: true, release: 0.06 }); k.creak(t, 0.35, { freq: 260, rate: 30, q: 3, vol: 0.12 }); DIG.stone(k, t + 0.38, 0.12); },
      B: (k, t) => { DIG.log(k, t, M('G3'), 0.06); DIG.log(k, t + 0.16, M('D3'), 0.07); },
    } });
  X({ id: 'exp-dig-tunnel', name: 'Through a tunnel (Dig)', tier: 'routine', now: 'move', len: 0.7,
    when: 'Tunnels: a piece passes under one square of shelving or water.',
    notes: 'A: muffled steps under the floor and a pebble. B: a hollow rush of air that passes underneath.',
    variants: {
      A: (k, t) => { for (let i = 0; i < 3; i++) k.thump(t + i * 0.13, { freq: 60, decay: 0.1, punch: 1.4, vol: 0.12 }); k.click(t + 0.42, { freq: 1800, q: 4, vol: 0.05, decay: 0.02 }); },
      B: (k, t) => { k.noise(t, 0.55, { filter: 'bandpass', freq: 300, to: 160, q: 4, vol: 0.12, attack: 0.15, hold: true, release: 0.25, pan: -0.4 }); },
    } });
  X({ id: 'exp-dig-find', name: 'A find dug out (Dig)', tier: 'signature', now: 'select', len: 1.4,
    when: 'Finds: a find comes out of a wall (kept if the fight is won); a relic from a find.',
    notes: 'A: a trowel, a brush of dust, a small thing clinks free. B: the wooden voice rising, and a little bell.',
    variants: {
      A: (k, t) => { DIG.trowel(k, t, 0.12, 0.025); k.paper(t + 0.2, 0.3, { bright: 1600, vol: 0.04 }); k.bell(H('E6'), t + 0.55, { kind: 'hand', decay: 0.6, vol: 0.03 }); k.click(t + 0.55, { freq: 5000, vol: 0.04 }); },
      B: (k, t) => { [M('D3'), M('A3'), M('D4'), M('F4')].forEach((m, i) => DIG.log(k, t + i * 0.1, m, 0.055)); k.bell(H('A5'), t + 0.42, { kind: 'hand', decay: 0.9, vol: 0.035, verb: 'room', wet: 0.3 }); },
    } });

  // The Burglars' Crew: lockpicks, cloth, coins, a muffled latch.
  X({ id: 'exp-burg-jemmy', name: 'The Jemmy (Burglars)', tier: 'signature', now: 'select', len: 0.9,
    when: 'The Jemmy (G): free of the turn, a piece beside a hidden horror peeks at it.',
    notes: 'A: a bar levers a lid: a strained creak and a pop. B: three sly plucked notes and a lock that gives.',
    variants: {
      A: (k, t) => { k.creak(t, 0.32, { freq: 1100, rate: 70, to: 150, q: 9, vol: 0.2 }); BURG.latch(k, t + 0.34, 0.07); BURG.cloth(k, t + 0.45, 0.15, 0.025); },
      B: (k, t) => { BURG.pizz(k, t, M('E3'), 0.08); BURG.pizz(k, t + 0.14, M('F3'), 0.08); BURG.pizz(k, t + 0.28, M('B3'), 0.08); BURG.picks(k, t + 0.3, 3, 0.04); BURG.latch(k, t + 0.52, 0.05); },
    } });
  X({ id: 'exp-burg-sleight', name: 'Sleight of hand (Burglars)', tier: 'action', now: 'shuffle', len: 0.6,
    when: 'Sleight: two unmoved pieces trade places unseen.',
    notes: 'A: two swishes of a sleeve, crossing. B: two muted notes trading places (high-low, low-high).',
    variants: {
      A: (k, t) => { BURG.cloth(k, t, 0.12, 0.05, { pan: -0.5 }); BURG.cloth(k, t + 0.1, 0.12, 0.05, { pan: 0.5 }); k.click(t + 0.25, { freq: 1500, q: 2, vol: 0.03, decay: 0.02 }); },
      B: (k, t) => { BURG.pizz(k, t, M('A4'), 0.06, { pan: -0.4 }); BURG.pizz(k, t + 0.04, M('E4'), 0.06, { pan: 0.4 }); BURG.pizz(k, t + 0.2, M('E4'), 0.06, { pan: -0.4 }); BURG.pizz(k, t + 0.24, M('A4'), 0.06, { pan: 0.4 }); },
    } });
  X({ id: 'exp-burg-buy', name: 'A horror bought (Burglars)', tier: 'signature', now: 'coin', len: 1.0,
    when: 'Once a fight, silver buys one hidden horror onto your side; you are not told what it is.',
    notes: 'A: coins counted into a palm, then pocketed. B: coins, and a plucked minor second that does not resolve.',
    variants: {
      A: (k, t) => { [0, 0.11, 0.2, 0.28].forEach((d, i) => BURG.coin(k, t + d, 2600 + i * 230, 0.025)); BURG.cloth(k, t + 0.42, 0.2, 0.04); },
      B: (k, t) => { BURG.coin(k, t, 3100, 0.025); BURG.coin(k, t + 0.08, 2750, 0.025); BURG.pizz(k, t + 0.22, M('C3'), 0.08); BURG.pizz(k, t + 0.22, M('Db3'), 0.07); k.tone(hz(M('C2')), t + 0.22, 0.6, { type: 'sine', vol: 0.05 }); },
    } });
  X({ id: 'exp-burg-feet', name: 'Light feet (Burglars)', tier: 'routine', now: 'move', len: 0.4,
    when: 'Light feet: a 1 or a 3 steps two squares.',
    notes: 'A: two soft steps on tiptoe. B: two plucked notes stepping up.',
    variants: {
      A: (k, t) => { k.click(t, { freq: 900, q: 1.5, vol: 0.09, decay: 0.03 }); k.click(t + 0.13, { freq: 1000, q: 1.5, vol: 0.08, decay: 0.03 }); BURG.cloth(k, t, 0.2, 0.015); },
      B: (k, t) => { BURG.pizz(k, t, M('E4'), 0.05); BURG.pizz(k, t + 0.12, M('G4'), 0.05); },
    } });
  X({ id: 'exp-burg-backstab', name: 'Backstab (Burglars)', tier: 'action', now: null, len: 0.7,
    when: 'Backstab: an attack from behind fights two ranks higher.',
    notes: 'A: a rustle, a short blade, a soft fall. B: a plucked cluster struck from below.',
    variants: {
      A: (k, t) => { BURG.cloth(k, t, 0.1, 0.03); k.noise(t + 0.12, 0.08, { filter: 'bandpass', freq: 4500, to: 7000, q: 4, vol: 0.05 }); k.thump(t + 0.2, { freq: 80, decay: 0.2, vol: 0.14 }); },
      B: (k, t) => { [M('E2'), M('F2'), M('Bb2')].forEach(m => BURG.pizz(k, t, m, 0.09, { decay: 0.7 })); BURG.pizz(k, t + 0.1, M('E4'), 0.06); },
    } });
  X({ id: 'exp-burg-take', name: 'The take (Burglars)', tier: 'action', now: 'coin', len: 0.9,
    when: 'The take: half again the silver, as it is counted after a fight.',
    notes: 'A: a purse hefted, heavy with coin. B: coins spilled on a table.',
    variants: {
      A: (k, t) => { scatter(k, t, 0.22, 7, 33, (at, i, r) => BURG.coin(k, at, 2300 + r() * 1400, 0.012)); BURG.cloth(k, t, 0.25, 0.03); scatter(k, t + 0.3, 0.2, 6, 34, (at, i, r) => BURG.coin(k, at, 2300 + r() * 1400, 0.011)); k.thump(t + 0.32, { freq: 130, decay: 0.06, vol: 0.06 }); },
      B: (k, t) => { scatter(k, t, 0.5, 12, 35, (at, i, r) => BURG.coin(k, at, 2000 + r() * 2200, 0.014 * (1 - i / 14))); },
    } });
  X({ id: 'exp-burg-fence', name: 'The fence (Burglars)', tier: 'action', now: 'coin', len: 0.9,
    when: 'The fence: a relic sold for half; a stolen rare waits under the counter.',
    notes: 'A: two knocks on a counter, coins slid across, a drawer shut. B: a low whistle of two notes, and coins.',
    variants: {
      A: (k, t) => { k.thump(t, { freq: 140, decay: 0.06, punch: 1.4, vol: 0.09 }); k.thump(t + 0.12, { freq: 140, decay: 0.06, punch: 1.4, vol: 0.09 }); k.noise(t + 0.25, 0.25, { filter: 'bandpass', freq: 2400, q: 1.5, vol: 0.03, attack: 0.02, hold: true, release: 0.05 }); BURG.latch(k, t + 0.6, 0.06); },
      B: (k, t) => { k.tone(H('G5'), t, 0.14, { vol: 0.03, attack: 0.02, hold: true, release: 0.04 }); k.tone(H('D5'), t + 0.17, 0.24, { vol: 0.03, attack: 0.02, hold: true, release: 0.08, to: H('C#5'), glide: 0.24 }); BURG.coin(k, t + 0.45, 2900, 0.02); BURG.coin(k, t + 0.52, 2500, 0.018); },
    } });

  // The Order of the Quiet Tide: water, a low choir, a handbell.
  X({ id: 'exp-order-hymn', name: 'The Hymn (Order)', tier: 'signature', now: 'select', len: 1.5,
    when: 'The Hymn (G): two pieces side by side become one for the fight, a rank above the higher.',
    notes: 'A: two low voices close to one note, and a handbell. B: the hymn’s first line on a quiet organ, the last two notes held.',
    variants: {
      A: (k, t) => { k.choir([hz(M('A2')), hz(M('E3'))], t, 0.7, { vowel: 'o', vol: 0.08, attack: 0.25, release: 0.2, verb: 'room', wet: 0.3 }); k.choir([hz(M('A3'))], t + 0.6, 0.8, { vowel: 'o', vol: 0.09, attack: 0.15, release: 0.4, verb: 'room', wet: 0.3 }); ORDER.handbell(k, t + 0.62, H('A4'), 0.035); },
      B: (k, t) => { const root = M('E3'); [[7, 0.18], [7, 0.18], [5, 0.18], [3, 0.18], [5, 0.6]].reduce((at, [s, d]) => { k.organ([hz(root + s)], at, d, { vol: 0.07, stops: [0, 1, 0.4, 0.15, 0], verb: 'room', wet: 0.3 }); return at + d; }, t); },
    } });
  X({ id: 'exp-order-raise', name: 'The tide gives back (Order)', tier: 'signature', now: 'gaze', len: 1.5,
    when: 'A fallen piece is raised, face down, on your back row (6 sanity).',
    notes: 'A: water draws back and something rises with it, a breath of voices. B: a handbell rung three times, each higher, over a wave.',
    variants: {
      A: (k, t) => { ORDER.wave(k, t, 1.0, 0.09); k.choir([hz(M('D3')), hz(M('A3'))], t + 0.3, 0.9, { vowel: 'u', vol: 0.07, attack: 0.5, release: 0.3 }); ORDER.drips(k, t + 0.9, 2, 0.03); },
      B: (k, t) => { ORDER.wave(k, t, 0.9, 0.05); ORDER.handbell(k, t, H('D5'), 0.03); ORDER.handbell(k, t + 0.3, H('F5'), 0.03); ORDER.handbell(k, t + 0.6, H('A5'), 0.035); },
    } });
  X({ id: 'exp-order-flood', name: 'Flood left (Order)', tier: 'routine', now: null, len: 0.9,
    when: 'At or above half sanity, a piece of yours falls on an empty square and leaves flood; while Lucid, the flood spreads.',
    notes: 'A: water spreading over stone. B: a few drops and a low hum under them.',
    variants: {
      A: (k, t) => { k.noise(t, 0.7, { filter: 'bandpass', freq: 900, q: 0.8, vol: 0.06, attack: 0.08, hold: true, release: 0.4 }); ORDER.drips(k, t + 0.1, 3, 0.025); },
      B: (k, t) => { ORDER.drips(k, t, 3, 0.03); k.choir([hz(M('D2'))], t, 0.8, { vowel: 'u', vol: 0.05, attack: 0.3, release: 0.4 }); },
    } });
  X({ id: 'exp-order-drown', name: 'The flood takes one (Order)', tier: 'action', now: 'win', len: 1.0,
    when: 'The first horror to enter a flooded square falls.',
    notes: 'A: a heavy plunge and the water closing. B: a sinking choir chord, a bell under water.',
    variants: {
      A: (k, t) => { k.thump(t, { freq: 60, decay: 0.3, vol: 0.14 }); k.noise(t, 0.6, { filter: 'lowpass', freq: 1400, to: 250, q: 1, vol: 0.09, attack: 0.01, release: 0.5 }); ORDER.drips(k, t + 0.35, 3, 0.02); },
      B: (k, t) => { k.choir([hz(M('E3')), hz(M('B3'))], t, 0.7, { vowel: 'u', vol: 0.06, attack: 0.05, release: 0.5 }); k.bell(H('E4'), t + 0.05, { kind: 'hand', decay: 0.8, vol: 0.03, cutoff: 800, verb: 'hall', wet: 0.4 }); k.tone(hz(M('E3')), t, 0.8, { type: 'sine', to: hz(M('B2')), vol: 0.05 }); },
    } });
  X({ id: 'exp-order-binding', name: 'The Binding (Order)', tier: 'signature', now: 'gaze', len: 1.6,
    when: 'At a rest site, two pieces become one, with both pieces’ abilities and a tide-mark.',
    notes: 'A: a wet rope drawn tight round two, and a choir. B: two handbells, a third apart, struck together and left to beat.',
    variants: {
      A: (k, t) => { ASY.strap(k, t, 0.4, 0.08, { freq: 420 }); ORDER.wave(k, t + 0.1, 0.8, 0.05); ORDER.choir(k, t + 0.35, [M('D3'), M('A3'), M('F4')], 1.0, 0.07); },
      B: (k, t) => { ORDER.handbell(k, t, H('D5'), 0.03); ORDER.handbell(k, t, H('F5') * 1.006, 0.03); k.choir([hz(M('D2'))], t + 0.1, 1.2, { vowel: 'u', vol: 0.05, attack: 0.4, release: 0.6 }); },
    } });
  X({ id: 'exp-order-tidemark', name: 'A tide-mark (Order)', tier: 'action', now: null, len: 1.0,
    when: 'A bound piece takes its tide-mark (Drowned, Barnacled or Hollow), each with its price.',
    notes: 'A: barnacles crusting over (a dry crackle) and a drip. B: a hollow note blown over a bottle.',
    variants: {
      A: (k, t) => { scatter(k, t, 0.45, 14, 41, (at, i, r) => k.click(at, { freq: 2500 + r() * 3000, q: 5, vol: 0.02 + r() * 0.02, decay: 0.01 })); ORDER.drips(k, t + 0.5, 1, 0.03); },
      B: (k, t) => { k.noise(t, 0.8, { filter: 'bandpass', freq: 330, q: 30, vol: 0.4, attack: 0.15, hold: true, release: 0.35 }); k.tone(330, t, 0.8, { type: 'sine', vol: 0.02, attack: 0.15, hold: true, release: 0.35 }); },
    } });

  // The Ratcatcher's Kennel: a whistle, barks and yips, paws.
  X({ id: 'exp-kennel-whistle', name: 'The Whistle (Kennel)', tier: 'signature', now: 'select', len: 1.3,
    when: 'The Whistle (G): every dog steps toward a square you choose (the horrors learn they are dogs).',
    notes: 'A: the ratcatcher’s two-note whistle, then paws on stone. B: the whistle as a tune of three notes over low plucks.',
    variants: {
      A: (k, t) => { KEN.whistle(k, t, 1900, 2350, 0.22, 0.03); KEN.whistle(k, t + 0.28, 2350, 1750, 0.3, 0.03); KEN.paws(k, t + 0.55, 0.6, 14, 0.04); KEN.yip(k, t + 0.7, 900, 0.07, { pan: 0.4 }); },
      B: (k, t) => { KEN.whistle(k, t, H('E6'), H('E6'), 0.14, 0.025); KEN.whistle(k, t + 0.18, H('B5'), H('B5'), 0.14, 0.025); KEN.whistle(k, t + 0.36, H('G6'), H('E6'), 0.32, 0.025); [M('E2'), M('E2'), M('B2'), M('E3')].forEach((m, i) => BURG.pizz(k, t + 0.4 + i * 0.12, m, 0.07)); },
    } });
  X({ id: 'exp-kennel-pack', name: 'The pack (Kennel)', tier: 'action', now: 'ability', len: 0.7,
    when: 'The pack: a dog attacking beside another dog wins a tie.',
    notes: 'A: two barks, overlapping. B: a growl that rises into a snap.',
    variants: {
      A: (k, t) => { KEN.bark(k, t, 430, 0.07, { pan: -0.3 }); KEN.bark(k, t + 0.07, 470, 0.065, { pan: 0.3 }); },
      B: (k, t) => { KEN.growl(k, t, 0.4, 0.07); KEN.bark(k, t + 0.38, 520, 0.07); },
    } });
  X({ id: 'exp-kennel-mob', name: 'The Mob (Kennel)', tier: 'signature', now: 'ability-major', len: 1.0,
    when: 'The Mob: three 1s or 2s around a horror drag it down.',
    notes: 'A: snarls and a scuffle of paws, and the weight comes down. B: three low plucks stabbing together and a thud.',
    variants: {
      A: (k, t) => { KEN.growl(k, t, 0.5, 0.06); KEN.paws(k, t, 0.5, 18, 0.04, {}, 23); KEN.bark(k, t + 0.1, 400, 0.05, { pan: -0.5 }); KEN.yip(k, t + 0.2, 850, 0.05, { pan: 0.5 }); KEN.bark(k, t + 0.3, 450, 0.05); k.thump(t + 0.55, { freq: 55, decay: 0.3, vol: 0.16 }); },
      B: (k, t) => { [0, 0.09, 0.18].forEach((d, i) => BURG.pizz(k, t + d, M('E2') + [0, 1, 6][i], 0.1)); k.thump(t + 0.3, { freq: 50, decay: 0.35, vol: 0.16 }); },
    } });
  X({ id: 'exp-kennel-out', name: 'Out of the kennel (Kennel)', tier: 'action', now: null, len: 0.8,
    when: 'A dog waiting in the kennel comes out, shown, as one of yours falls.',
    notes: 'A: a kennel gate unlatched, paws, a bark. B: the whistle’s single call answered by a yip.',
    variants: {
      A: (k, t) => { BURG.latch(k, t, 0.06); k.creak(t + 0.04, 0.25, { freq: 800, rate: 60, to: 20, q: 7, vol: 0.12 }); KEN.paws(k, t + 0.25, 0.3, 6, 0.04); KEN.bark(k, t + 0.5, 450, 0.06); },
      B: (k, t) => { KEN.whistle(k, t, 2100, 2100, 0.16, 0.025); KEN.yip(k, t + 0.3, 950, 0.07); },
    } });
  X({ id: 'exp-kennel-litter', name: 'A litter (Kennel)', tier: 'action', now: 'select', len: 1.1,
    when: 'Litters at rest sites; the pack follows after a master; a runt brings an ability.',
    notes: 'A: small yips in straw. B: a lullaby of three notes on a tin music box, a little out of tune.',
    variants: {
      A: (k, t) => { k.paper(t, 0.6, { bright: 900, vol: 0.03 }); KEN.yip(k, t + 0.1, 1400, 0.04, { pan: -0.3 }); KEN.yip(k, t + 0.32, 1550, 0.035, { pan: 0.3 }); KEN.yip(k, t + 0.5, 1300, 0.04); },
      B: (k, t) => { [M('E6'), M('C6'), M('D6'), M('G5')].forEach((m, i) => k.bell(hz(m) * (i === 2 ? 0.992 : 1), t + i * 0.2, { kind: 'box', decay: 0.8, vol: 0.035 })); },
    } });

  // The Alienist's Asylum: straps and buckles, an electric hum, a typewriter, a door bolt.
  X({ id: 'exp-asy-restraint', name: 'The Restraint (Asylum)', tier: 'signature', now: 'select', len: 1.2,
    when: 'The Restraint (G): a revealed horror cannot move or attack for its next three turns.',
    notes: 'A: two straps cinched and buckled. B: an electric hum that swells and stops with a relay’s click.',
    variants: {
      A: (k, t) => { ASY.strap(k, t, 0.28, 0.1); ASY.buckle(k, t + 0.3, 0.035); ASY.strap(k, t + 0.45, 0.28, 0.1, { pan: 0.3 }); ASY.buckle(k, t + 0.76, 0.04); },
      B: (k, t) => { ASY.hum(k, t, 0.85, 0.05); k.tone(1500, t + 0.2, 0.6, { type: 'sine', to: 1900, vol: 0.008, attack: 0.3, hold: true, release: 0.1 }); k.click(t + 0.86, { freq: 2200, q: 2, vol: 0.12, decay: 0.02 }); },
    } });
  X({ id: 'exp-asy-commit', name: 'Committal authorised (Asylum)', tier: 'signature', now: 'select', len: 1.1,
    when: 'Committal (Authorise, L, 4 sanity): a horror that lasted the Restraint fights for you.',
    notes: 'A: typed, stamped, the carriage bell. B: a cell door bolted, a low hum behind it.',
    variants: {
      A: (k, t) => { [0, 0.07, 0.15, 0.2, 0.29].forEach(d => ASY.key(k, t + d, 0.06)); k.thump(t + 0.45, { freq: 100, decay: 0.12, vol: 0.15 }); k.bell(2100, t + 0.65, { kind: 'hand', decay: 0.5, vol: 0.025 }); },
      B: (k, t) => { ASY.bolt(k, t, 0.06); ASY.hum(k, t + 0.3, 0.6, 0.035); },
    } });
  X({ id: 'exp-asy-release', name: 'Let go (Asylum)', tier: 'routine', now: 'select', len: 0.7,
    when: 'Decline (R): a horror that lasted the Restraint is let go; or an offer lapses.',
    notes: 'A: a buckle undone and a strap slipping slack. B: a glass harmonica note that falls away.',
    variants: {
      A: (k, t) => { ASY.buckle(k, t, 0.03); ASY.strap(k, t + 0.1, 0.3, 0.06, { rate: 50, to: 120, freq: 500 }); },
      B: (k, t) => { ASY.glass(k, t, M('E5'), 0.5, 0.04, { to: H('C5') }); },
    } });
  X({ id: 'exp-asy-held', name: 'Held down (Asylum)', tier: 'action', now: 'ability', len: 0.6,
    when: 'Held down: a horror with two of yours beside it can only attack.',
    notes: 'A: leather straining against weight. B: two glass notes a semitone apart.',
    variants: {
      A: (k, t) => { ASY.strap(k, t, 0.45, 0.09, { freq: 520, rate: 70, to: 90 }); k.thump(t, { freq: 70, decay: 0.15, vol: 0.08 }); },
      B: (k, t) => { ASY.glass(k, t, M('B4'), 0.45, 0.03); ASY.glass(k, t, M('C5'), 0.45, 0.025); },
    } });
  X({ id: 'exp-asy-move', name: 'A horror moved (Asylum)', tier: 'action', now: 'select', len: 0.9,
    when: 'Under half sanity, once a fight, a horror is moved (4 sanity, free while Shaken).',
    notes: 'A: the hum surges and something heavy is dragged. B: the glass harmonica bends a whole note.',
    variants: {
      A: (k, t) => { ASY.hum(k, t, 0.6, 0.045); k.noise(t + 0.1, 0.45, { filter: 'lowpass', freq: 450, q: 3, vol: 0.06, attack: 0.05, hold: true, release: 0.1 }); k.creak(t + 0.1, 0.45, { freq: 300, rate: 25, q: 3, vol: 0.1 }); },
      B: (k, t) => { ASY.glass(k, t, M('G4'), 0.75, 0.045, { to: H('A4') }); ASY.glass(k, t + 0.1, M('D5'), 0.6, 0.02, { to: H('Eb5') }); },
    } });
  X({ id: 'exp-asy-casefile', name: 'A case file (Asylum)', tier: 'action', now: null, len: 0.9,
    when: 'Case files: a horror known at the fight’s start; one more file per master.',
    notes: 'A: a filing drawer runs out, a folder is drawn, a page turns. B: a typewriter line and its bell.',
    variants: {
      A: (k, t) => { k.noise(t, 0.25, { filter: 'bandpass', freq: 700, q: 2, vol: 0.06, attack: 0.02, hold: true, release: 0.04 }); k.thump(t + 0.25, { freq: 120, decay: 0.08, vol: 0.08 }); k.paper(t + 0.4, 0.25, { bright: 2800, vol: 0.04 }); },
      B: (k, t) => { [0, 0.06, 0.13, 0.17, 0.25, 0.3, 0.37].forEach(d => ASY.key(k, t + d, 0.05)); k.bell(2100, t + 0.5, { kind: 'hand', decay: 0.4, vol: 0.02 }); },
    } });

  // The Machinist's Works: steam, gears, pistons, a valve.
  X({ id: 'exp-works-overhaul', name: 'Overhaul (Works)', tier: 'signature', now: 'select', len: 1.5,
    when: 'Overhaul (G): three parts rebuild a fallen machine on your back row.',
    notes: 'A: a ratchet, two hammer blows, and steam as the engine takes. B: an iron music box winding up to speed.',
    variants: {
      A: (k, t) => { WORKS.ratchet(k, t, 8, 22, 0.05); WORKS.clank(k, t + 0.42, 520, 0.045); WORKS.clank(k, t + 0.62, 480, 0.05); WORKS.piston(k, t + 0.9, 0.14); WORKS.steam(k, t + 0.95, 0.35, 0.025); },
      B: (k, t) => { [M('C4'), M('E4'), M('G4'), M('C5'), M('E5'), M('G5')].forEach((m, i) => WORKS.tine(k, t + 0.5 * (1 - Math.pow(0.8, i)) / 0.2 * 0.6, m, 0.04)); },
    } });
  X({ id: 'exp-works-steam', name: 'Steam up (Works)', tier: 'action', now: null, len: 1.0,
    when: 'Steam: an engine that waited builds steam; at 3, a winning attack moves again.',
    notes: 'A: pressure rising to a valve’s short whistle. B: a gauge ticking up three tones.',
    variants: {
      A: (k, t) => { k.noise(t, 0.5, { filter: 'bandpass', freq: 800, to: 3000, q: 2, vol: 0.04, attack: 0.3, hold: true, release: 0.05 }); WORKS.whistle(k, t + 0.5, 0.3, 0.02); },
      B: (k, t) => { [M('G3'), M('C4'), M('G4')].forEach((m, i) => { WORKS.tine(k, t + i * 0.16, m, 0.04); WORKS.ratchet(k, t + i * 0.16, 1, 20, 0.04); }); },
    } });
  X({ id: 'exp-works-engine', name: 'An engine moves (Works)', tier: 'action', now: 'move', len: 0.8,
    when: 'Walking Engines: a 6 or 7 takes its step (every other turn).',
    notes: 'A: a piston’s heavy stroke and a hiss. B: a low iron note struck twice, heavy then light.',
    variants: {
      A: (k, t) => { WORKS.piston(k, t, 0.15); k.creak(t + 0.05, 0.2, { freq: 380, rate: 40, q: 4, vol: 0.06 }); },
      B: (k, t) => { WORKS.clank(k, t, 150, 0.05); k.thump(t, { freq: 48, decay: 0.3, vol: 0.12 }); WORKS.clank(k, t + 0.22, 300, 0.025); },
    } });
  X({ id: 'exp-works-rest', name: 'An engine rests (Works)', tier: 'routine', now: null, len: 1.0,
    when: 'An engine waits out its turn (and builds steam).',
    notes: 'A: a sigh of steam and cooling ticks. B: a slow tick-tock, settling.',
    variants: {
      A: (k, t) => { WORKS.steam(k, t, 0.4, 0.02); [0.45, 0.62, 0.86].forEach(d => k.click(t + d, { freq: 3200, q: 6, vol: 0.03, decay: 0.01 })); },
      B: (k, t) => { [0, 0.3, 0.6].forEach((d, i) => k.click(t + d, { freq: i % 2 ? 1500 : 1900, q: 5, vol: 0.06, decay: 0.015 })); },
    } });
  X({ id: 'exp-works-couple', name: 'Coupled (Works)', tier: 'action', now: null, len: 0.9,
    when: 'At four engines, a line of them is coupled: the front’s step pulls every car.',
    notes: 'A: a coupling’s clank and the chain taking up. B: three engines answering in turn, low to high.',
    variants: {
      A: (k, t) => { WORKS.clank(k, t, 330, 0.05); k.thump(t, { freq: 90, decay: 0.1, vol: 0.09 }); scatter(k, t + 0.12, 0.3, 8, 51, (at, i, r) => k.metal(at, { freq: 900 + r() * 500, decay: 0.08, vol: 0.012 })); },
      B: (k, t) => { [150, 200, 266].forEach((f, i) => { WORKS.clank(k, t + i * 0.16, f, 0.035); k.thump(t + i * 0.16, { freq: 50 + i * 8, decay: 0.15, vol: 0.07 }); }); },
    } });
  X({ id: 'exp-works-part', name: 'A part gained (Works)', tier: 'routine', now: null, len: 0.6,
    when: 'Parts: a part for each horror destroyed (two for a 5 or higher).',
    notes: 'A: a cog dropped on a bench, bouncing. B: a single iron tine.',
    variants: {
      A: (k, t) => { [0, 0.12, 0.2, 0.25].forEach((d, i) => k.metal(t + d, { freq: 1700, decay: 0.15 * (1 - i * 0.2), vol: 0.03 * (1 - i * 0.22) })); },
      B: (k, t) => { WORKS.tine(k, t, M('G5'), 0.04); },
    } });
  X({ id: 'exp-works-workshop', name: 'The Workshop (Works)', tier: 'action', now: 'coin', len: 1.1,
    when: 'A refit after a win, or the Workshop at a rest site: rank, armour, gears, plating, a boiler; scrap for parts.',
    notes: 'A: a hammer on an anvil, three times, and a file. B: a valve opened and a bright tine.',
    variants: {
      A: (k, t) => { [0, 0.22, 0.44].forEach(d => k.metal(t + d, { freq: 1050, decay: 0.4, vol: 0.04, verb: 'room', wet: 0.2 })); k.noise(t + 0.65, 0.3, { filter: 'bandpass', freq: 4200, q: 2, vol: 0.03, attack: 0.03, hold: true, release: 0.05 }); },
      B: (k, t) => { k.creak(t, 0.3, { freq: 1200, rate: 50, to: 15, q: 10, vol: 0.08 }); WORKS.steam(k, t + 0.2, 0.3, 0.02); WORKS.tine(k, t + 0.5, M('C6'), 0.035); },
    } });

  // The Wrenhaven Watch: small bells, a wire's twang, an iron grate.
  X({ id: 'exp-watch-wire', name: 'Draw the Wire (Watch)', tier: 'signature', now: 'select', len: 1.4,
    when: 'Draw the Wire (G): two aligned traps are revealed and linked by a wire across open ground.',
    notes: 'A: wire drawn taut until it sings, a bell on each end. B: a plucked glissando up a wire and two bells.',
    variants: {
      A: (k, t) => { WATCH.taut(k, t, 0.45, 0.15); WATCH.twang(k, t + 0.45, H('A2'), 0.1); WATCH.bell(k, t + 0.47, H('E6'), 0.02, { pan: -0.5 }); WATCH.bell(k, t + 0.52, H('E6') * 1.01, 0.02, { pan: 0.5 }); },
      B: (k, t) => { for (let i = 0; i < 6; i++) WATCH.twang(k, t + i * 0.05, hz(M('E3') + i * 2), 0.03); WATCH.bell(k, t + 0.35, H('B5'), 0.025); WATCH.bell(k, t + 0.5, H('E6'), 0.025); },
    } });
  X({ id: 'exp-watch-cross', name: 'Caught on the wire (Watch)', tier: 'action', now: 'win', len: 0.9,
    when: 'A horror crossing the wire’s open squares falls.',
    notes: 'A: the wire snaps tight and a body drops. B: the wire’s note bent sharp, and the bells.',
    variants: {
      A: (k, t) => { WATCH.twang(k, t, H('D3'), 0.1); k.noise(t, 0.05, { filter: 'highpass', freq: 3000, vol: 0.05 }); k.thump(t + 0.1, { freq: 65, decay: 0.3, vol: 0.14 }); },
      B: (k, t) => { k.tone(H('D4'), t, 0.5, { type: 'triangle', to: H('F4'), glide: 0.12, vol: 0.04 }); WATCH.bell(k, t + 0.1, H('F6'), 0.02); WATCH.bell(k, t + 0.16, H('B5'), 0.02); },
    } });
  X({ id: 'exp-watch-snare', name: 'A Bell Snare laid (Watch)', tier: 'action', now: 'select', len: 0.9,
    when: 'The line advances: one salvage lays a Bell Snare behind a step.',
    notes: 'A: a stake hammered twice and a little bell hung. B: a short peal of three small bells.',
    variants: {
      A: (k, t) => { WATCH.hammer(k, t, 0.05); WATCH.hammer(k, t + 0.18, 0.055); WATCH.bell(k, t + 0.42, H('A6'), 0.015); },
      B: (k, t) => { [H('E6'), H('C#6'), H('A5')].forEach((f, i) => WATCH.bell(k, t + i * 0.1, f, 0.02)); },
    } });
  X({ id: 'exp-watch-ring', name: 'A Bell Snare rings (Watch)', tier: 'action', now: 'ability', len: 0.9,
    when: 'A Bell Snare marks the high ranks near a kill.',
    notes: 'A: the snare’s bells jangling. B: a single bell, then its echo from where the high ranks stand.',
    variants: {
      A: (k, t) => { scatter(k, t, 0.35, 9, 61, (at, i, r) => WATCH.bell(k, at, 1700 + r() * 900, 0.01, { pan: r() - 0.5 })); },
      B: (k, t) => { WATCH.bell(k, t, H('A5'), 0.03); WATCH.bell(k, t + 0.3, H('A5'), 0.015, { pan: 0.6, verb: 'hall', wet: 0.4 }); },
    } });
  X({ id: 'exp-watch-vault', name: 'Vaulting a trap (Watch)', tier: 'action', now: 'move', len: 0.6,
    when: 'The line advances: a piece vaults a friendly trap to strike beyond.',
    notes: 'A: a run, a leap over iron and a landing. B: a rising twang and a stamp.',
    variants: {
      A: (k, t) => { ARMY.boot(k, t, 0.05); k.noise(t + 0.08, 0.2, { filter: 'bandpass', freq: 600, to: 1800, q: 1.5, vol: 0.05, attack: 0.05, hold: true, release: 0.05 }); k.metal(t + 0.15, { freq: 1300, decay: 0.12, vol: 0.012 }); k.thump(t + 0.32, { freq: 70, decay: 0.15, vol: 0.12 }); },
      B: (k, t) => { WATCH.twang(k, t, H('A2'), 0.05); k.tone(H('A3'), t, 0.25, { type: 'triangle', to: H('E4'), vol: 0.03 }); k.thump(t + 0.27, { freq: 70, decay: 0.15, vol: 0.1 }); },
    } });
  X({ id: 'exp-watch-grate', name: 'A Drop Grate moves (Watch)', tier: 'action', now: 'move', len: 1.0,
    when: 'A Drop Grate is moved (once a fight).',
    notes: 'A: an iron grate dragged and dropped. B: one deep iron bell, damped.',
    variants: {
      A: (k, t) => { k.noise(t, 0.3, { filter: 'bandpass', freq: 1300, to: 900, q: 4, vol: 0.03, attack: 0.02, hold: true, release: 0.04 }); scatter(k, t, 0.3, 7, 71, (at, i, r) => k.metal(at, { freq: 600 + r() * 300, decay: 0.06, vol: 0.012 })); WATCH.grate(k, t + 0.34, 0.06); },
      B: (k, t) => { k.bell(H('C3'), t, { kind: 'church', decay: 1.2, vol: 0.06 }); k.thump(t, { freq: 60, decay: 0.2, vol: 0.08 }); },
    } });
  X({ id: 'exp-watch-spool', name: 'The Spare Spool (Watch)', tier: 'action', now: 'select', len: 1.0,
    when: 'The Spare Spool draws a further wire between two other aligned traps (once a fight a copy).',
    notes: 'A: a spool unwinding on its ratchet, then the twang. B: two twangs a fifth apart.',
    variants: {
      A: (k, t) => { WORKS.ratchet(k, t, 9, 30, 0.035); WATCH.twang(k, t + 0.35, H('E3'), 0.08); },
      B: (k, t) => { WATCH.twang(k, t, H('A2'), 0.07); WATCH.twang(k, t + 0.15, H('E3'), 0.07); },
    } });
  X({ id: 'exp-watch-salvage', name: 'Salvage (Watch)', tier: 'routine', now: 'coin', len: 0.7,
    when: 'Salvage: one recovered per cleared trap in a won fight; salvage spent on traps or Trapworks refits.',
    notes: 'A: iron scraps gathered into a sack. B: a small bell, and a dull clink.',
    variants: {
      A: (k, t) => { scatter(k, t, 0.3, 6, 81, (at, i, r) => k.metal(at, { freq: 500 + r() * 700, decay: 0.12, vol: 0.016 })); k.paper(t + 0.32, 0.18, { bright: 700, vol: 0.04 }); },
      B: (k, t) => { WATCH.bell(k, t, H('D6'), 0.02); k.metal(t + 0.15, { freq: 700, decay: 0.15, vol: 0.02 }); },
    } });

  /* ======================= Sanity and the mind ======================= */
  const SN = (def) => S(Object.assign({ group: 'sanity' }, def));
  SN({ id: 'san-loss', name: 'Sanity lost (a little)', tier: 'routine', now: 'sanity', len: 0.9,
    when: 'Sanity falls by a point or two: a horror seen, a small toll, a minor price.',
    notes: 'A: a low swell that is cut off, as if backwards. B: a breath whispered close to the ear.',
    variants: {
      A: (k, t) => { MIND.swell(k, t, [M('A2'), M('Bb2')], 0.7, 0.06); },
      B: (k, t) => { MIND.whisper(k, t, 0.6, 0.1); },
    } });
  SN({ id: 'san-loss-big', name: 'Sanity lost (a great deal)', tier: 'action', now: 'sanity', len: 1.5,
    when: 'Sanity falls by five or more at once: the Mourner’s grief, a heavy Haunt, a rout.',
    notes: 'A: a deep cluster that drops away under wind. B: a heartbeat, and voices out of tune.',
    variants: {
      A: (k, t) => { k.pad([M('A1'), M('Bb1'), M('E2')].map(hz), t, 1.2, { cutoff: 600, detune: 30, attack: 0.08, release: 0.8, vol: 0.09, verb: 'room', wet: 0.3 }); k.tone(hz(M('A1')), t, 1.2, { type: 'sine', to: hz(M('A0')), vol: 0.06 }); k.wind(t, 1.2, { lo: 300, hi: 900, vol: 0.03 }); },
      B: (k, t) => { MIND.heart(k, t, 0.14); MIND.heart(k, t + 0.6, 0.12); k.choir([M('D3'), M('Eb3'), M('A3')].map(hz), t + 0.1, 1.1, { vowel: 'a', vol: 0.06, attack: 0.4, release: 0.5 }); },
    } });
  SN({ id: 'san-price', name: 'Sanity paid', tier: 'routine', now: 'sanity', len: 1.1,
    when: 'Sanity spent by choice: a raising, Steel, a Reading Room, the Tide-Book, Committal, a relic’s price.',
    notes: 'A: a coin dropped down a well, landing far below. B: a glass note bending down.',
    variants: {
      A: (k, t) => { BURG.coin(k, t, 2900, 0.02); k.drip(t + 0.75, { freq: 500, vol: 0.06, verb: 'hall', wet: 0.5 }); },
      B: (k, t) => { MIND.bend(k, t, H('E5'), 0.8, 0.03); },
    } });
  SN({ id: 'san-gain', name: 'Sanity regained', tier: 'routine', now: null, len: 1.0,
    when: 'Sanity rises: a rest, a Treatment, a relic, an inn.',
    notes: 'A: a warm fifth that opens, a slow breath out. B: two glass bells rising.',
    variants: {
      A: (k, t) => { k.pad([M('C3'), M('G3'), M('E4')].map(hz), t, 0.9, { type: 'triangle', cutoff: 1400, attack: 0.3, release: 0.5, vol: 0.06, verb: 'room', wet: 0.3 }); },
      B: (k, t) => { k.bell(H('G5'), t, { kind: 'glass', decay: 0.8, vol: 0.03 }); k.bell(H('C6'), t + 0.16, { kind: 'glass', decay: 0.8, vol: 0.03 }); },
    } });
  SN({ id: 'san-lucid', name: 'Lucid', tier: 'action', now: null, len: 1.3,
    when: 'Sanity rises past the Lucid line (three quarters).',
    notes: 'A: a clear chime and a shimmer over it, the air going still. B: a short major chord on soft organ.',
    variants: {
      A: (k, t) => { k.bell(H('E6'), t, { kind: 'glass', decay: 1.1, vol: 0.035, verb: 'room', wet: 0.3 }); [M('B5'), M('E6'), M('G#6')].forEach((m, i) => k.tone(hz(m), t + 0.1 + i * 0.05, 0.9, { attack: 0.2, hold: true, release: 0.5, vol: 0.01 })); },
      B: (k, t) => { k.organ([M('E3'), M('B3'), M('G#4')].map(hz), t, 0.9, { vol: 0.08, stops: [0.3, 1, 0.5, 0, 0.15], verb: 'room', wet: 0.3 }); },
    } });
  SN({ id: 'san-shaken', name: 'Shaken', tier: 'action', now: null, len: 1.3,
    when: 'Sanity falls under the Shaken line (a quarter).',
    notes: 'A: a trembling cluster and a ringing in the ears. B: a music box running down, out of tune.',
    variants: {
      A: (k, t) => { [M('F3'), M('F#3'), M('C4')].forEach(m => k.tone(hz(m), t, 1.0, { type: 'sawtooth', cutoff: 900, attack: 0.1, hold: true, release: 0.4, vol: 0.025, vib: { rate: 9, depth: 30, delay: 0.05 } })); MIND.bend(k, t + 0.2, 4200, 0.9, 0.006, {}, 1.0); },
      B: (k, t) => { [[M('E6'), 0], [M('C6'), 0.17], [M('A5'), 0.38], [M('F5'), 0.65]].forEach(([m, d], i) => k.bell(hz(m) * (1 - i * 0.012), t + d, { kind: 'box', decay: 0.8, vol: 0.035 })); },
    } });
  SN({ id: 'san-rout', name: 'Rout', tier: 'signature', now: null, len: 1.5,
    when: 'A small army routs (C.routLines): the line breaks and runs.',
    notes: 'A: scattering footsteps, a falling cry of brass, wind. B: a cluster sliding down an octave.',
    variants: {
      A: (k, t) => { scatter(k, t, 0.8, 12, 91, (at, i, r) => k.thump(at, { freq: 70 + r() * 30, decay: 0.08, vol: 0.05, pan: r() * 2 - 1 })); ARMY.bugle(k, t + 0.1, G4, 0.5, 0.03, { to: G4 * 0.7, glide: 0.5 }); k.wind(t, 1.3, { lo: 400, hi: 1100, vol: 0.03 }); },
      B: (k, t) => { [M('C4'), M('Db4'), M('G4')].forEach(m => k.tone(hz(m), t, 1.2, { type: 'sawtooth', cutoff: 1100, to: hz(m - 12), glide: 1.1, attack: 0.05, hold: true, release: 0.3, vol: 0.03 })); },
    } });
  SN({ id: 'san-haunt', name: 'A Haunt', tier: 'action', now: null, len: 1.4,
    when: 'A Haunt is taken on, or one is paid as you descend.',
    notes: 'A: a whisper and a bell heard backwards. B: a child’s note on a toy piano, answered from the dark.',
    variants: {
      A: (k, t) => { MIND.whisper(k, t, 0.7, 0.09, {}, 'u'); k.tone(H('A4'), t + 0.2, 0.8, { type: 'sine', attack: 0.75, hold: true, release: 0.03, vol: 0.03 }); k.tone(H('A4') * 2.76, t + 0.2, 0.8, { type: 'sine', attack: 0.75, hold: true, release: 0.03, vol: 0.01 }); },
      B: (k, t) => { k.bell(H('C6'), t, { kind: 'box', decay: 0.7, vol: 0.04 }); k.bell(H('C6') * 0.985, t + 0.5, { kind: 'box', decay: 0.8, vol: 0.02, verb: 'hall', wet: 0.6, pan: 0.6 }); },
    } });
  SN({ id: 'san-stare', name: 'The stare’s cost', tier: 'routine', now: 'sanity', len: 0.9,
    when: 'An Eye in the Wall stares at a piece of yours beside it: the sanity it costs.',
    notes: 'A: a cold glass tone pressed flat. B: a dry tick, like a lid closing.',
    variants: {
      A: (k, t) => { MIND.bend(k, t, H('B5'), 0.6, 0.025, {}, 0.94); },
      B: (k, t) => { k.click(t, { freq: 1200, q: 3, vol: 0.12, decay: 0.03 }); k.tone(H('E3'), t, 0.5, { type: 'triangle', to: H('D3'), vol: 0.04 }); },
    } });
  SN({ id: 'san-last', name: 'Sanity at its last', tier: 'action', now: null, len: 1.5,
    when: 'Sanity falls to its last few points.',
    notes: 'A: a slow heartbeat and a high whine. B: the hymn’s last two notes, very low and too slow.',
    variants: {
      A: (k, t) => { MIND.heart(k, t, 0.16); MIND.heart(k, t + 0.75, 0.13); k.tone(5200, t, 1.3, { attack: 0.5, hold: true, release: 0.4, vol: 0.005 }); },
      B: (k, t) => { k.organ([hz(M('C2') - 1)], t, 0.6, { vol: 0.08, stops: [0.5, 1, 0.2, 0, 0] }); k.organ([hz(M('C2'))], t + 0.6, 0.8, { vol: 0.08, stops: [0.5, 1, 0.2, 0, 0] }); },
    } });
  SN({ id: 'san-toll', name: 'Losses paid on the stair', tier: 'action', now: 'sanity', len: 1.4,
    when: 'Going down the stair, losses and Haunts are paid in sanity.',
    notes: 'A: one deep toll of a bell, far below. B: footsteps going down, each a little quieter.',
    variants: {
      A: (k, t) => { k.bell(H('C2'), t, { kind: 'church', decay: 2.4, vol: 0.06, verb: 'room', wet: 0.3 }); },
      B: (k, t) => { for (let i = 0; i < 5; i++) k.thump(t + i * 0.22, { freq: 85 - i * 5, decay: 0.12, vol: 0.12 * (1 - i * 0.15), verb: 'room', wet: 0.3 }); },
    } });

  /* ======================= Spoils and growth ======================= */
  const GR = (def) => S(Object.assign({ group: 'growth' }, def));
  const pluckNote = (k, t, m, v, o) => k.pluck(hz(m), t, A(o, { decay: 1.2, bright: 0.5, damp: 0.995, vol: v, verb: 'room', wet: 0.25 }));
  GR({ id: 'grow-silver', name: 'Silver gained', tier: 'routine', now: 'coin', len: 0.6,
    when: 'Silver comes in: after a fight, from an event, a sale.',
    notes: 'A: a few coins into a purse. B: two small bells, a third apart.',
    variants: {
      A: (k, t) => { BURG.coin(k, t, 3000, 0.02); BURG.coin(k, t + 0.07, 2600, 0.018); BURG.coin(k, t + 0.12, 3400, 0.014); },
      B: (k, t) => { k.bell(H('C6'), t, { kind: 'hand', decay: 0.5, vol: 0.025 }); k.bell(H('E6'), t + 0.08, { kind: 'hand', decay: 0.5, vol: 0.025 }); },
    } });
  GR({ id: 'grow-spend', name: 'Silver spent', tier: 'routine', now: 'coin', len: 0.7,
    when: 'Silver paid at the Trader, the inn or a shrine.',
    notes: 'A: coins counted onto a counter, a stack set down. B: the two bells falling.',
    variants: {
      A: (k, t) => { [0, 0.09, 0.17].forEach((d, i) => BURG.coin(k, t + d, 2300 + i * 150, 0.015)); k.thump(t + 0.3, { freq: 160, decay: 0.05, vol: 0.06 }); },
      B: (k, t) => { k.bell(H('E6'), t, { kind: 'hand', decay: 0.5, vol: 0.025 }); k.bell(H('A5'), t + 0.08, { kind: 'hand', decay: 0.5, vol: 0.025 }); },
    } });
  GR({ id: 'grow-relic-common', name: 'A relic (common)', tier: 'action', now: 'select', len: 0.9,
    when: 'A common relic is taken.',
    notes: 'A: a small wooden box opened and one plucked note. B: one glass bell.',
    variants: {
      A: (k, t) => { BURG.latch(k, t, 0.04); k.creak(t + 0.03, 0.18, { freq: 900, rate: 70, to: 30, q: 8, vol: 0.06 }); pluckNote(k, t + 0.22, M('G4'), 0.08); },
      B: (k, t) => { k.bell(H('G5'), t, { kind: 'glass', decay: 0.8, vol: 0.04 }); },
    } });
  GR({ id: 'grow-relic-uncommon', name: 'A relic (uncommon)', tier: 'action', now: 'select', len: 1.1,
    when: 'An uncommon relic is taken.',
    notes: 'A: the box, and two notes rising with a small bell. B: two glass bells.',
    variants: {
      A: (k, t) => { BURG.latch(k, t, 0.04); pluckNote(k, t + 0.15, M('G4'), 0.07); pluckNote(k, t + 0.27, M('D5'), 0.07); k.bell(H('D6'), t + 0.3, { kind: 'hand', decay: 0.6, vol: 0.015 }); },
      B: (k, t) => { k.bell(H('G5'), t, { kind: 'glass', decay: 0.8, vol: 0.035 }); k.bell(H('D6'), t + 0.12, { kind: 'glass', decay: 0.9, vol: 0.035 }); },
    } });
  GR({ id: 'grow-relic-rare', name: 'A relic (rare)', tier: 'signature', now: 'select', len: 1.6,
    when: 'A rare relic is taken.',
    notes: 'A: three plucked notes, a bell and a shimmer of voices. B: a peal of glass bells and a low note under them.',
    variants: {
      A: (k, t) => { [M('G4'), M('D5'), M('G5')].forEach((m, i) => pluckNote(k, t + i * 0.1, m, 0.07)); k.bell(H('B5'), t + 0.3, { kind: 'hand', decay: 1, vol: 0.02, verb: 'room', wet: 0.3 }); k.choir([M('G4'), M('D5'), M('B5')].map(hz), t + 0.25, 1.1, { vowel: 'a', vol: 0.04, attack: 0.3, release: 0.6 }); },
      B: (k, t) => { [M('G5'), M('B5'), M('D6'), M('G6')].forEach((m, i) => k.bell(hz(m), t + i * 0.08, { kind: 'glass', decay: 1.1, vol: 0.025, verb: 'room', wet: 0.25 })); k.tone(hz(M('G2')), t, 1.2, { type: 'triangle', attack: 0.05, vol: 0.05 }); },
    } });
  GR({ id: 'grow-relic-cursed', name: 'A relic (cursed)', tier: 'signature', now: 'select', len: 1.5,
    when: 'A cursed relic is taken, or a curse comes with a gift.',
    notes: 'A: the box, a low bell out of tune, a swell drawn in backwards. B: a tritone on organ, the lower note sagging.',
    variants: {
      A: (k, t) => { BURG.latch(k, t, 0.04); k.bell(H('C3') * 1.03, t + 0.15, { kind: 'church', decay: 1.2, vol: 0.05 }); MIND.swell(k, t + 0.2, [M('C2'), M('F#2')], 0.9, 0.06); },
      B: (k, t) => { k.organ([hz(M('C3')), hz(M('F#3'))], t, 1.0, { vol: 0.08, stops: [0.5, 1, 0.3, 0.1, 0] }); k.tone(hz(M('C2')), t + 0.3, 0.8, { type: 'sine', to: hz(M('C2')) * 0.94, vol: 0.06, attack: 0.1, hold: true, release: 0.3 }); },
    } });
  GR({ id: 'grow-double', name: 'A copy stacks', tier: 'action', now: 'select', len: 1.1,
    when: 'A second copy of a relic or ability is taken (each copy adds to the first; the Twin Glass and the Copying Press double).',
    notes: 'A: the relic’s chime, and its echo answering in a glass. B: one note struck twice, the second an octave up.',
    variants: {
      A: (k, t) => { k.bell(H('D6'), t, { kind: 'glass', decay: 0.8, vol: 0.03, pan: -0.4 }); k.bell(H('D6'), t + 0.2, { kind: 'glass', decay: 0.8, vol: 0.03, pan: 0.4 }); },
      B: (k, t) => { pluckNote(k, t, M('D4'), 0.07); pluckNote(k, t + 0.14, M('D5'), 0.07); },
    } });
  GR({ id: 'grow-ability', name: 'An ability learned (common)', tier: 'routine', now: 'select', len: 0.8,
    when: 'A piece learns a common ability (taught, drafted, bought).',
    notes: 'A: a quill’s short line and a soft note. B: one plucked note and its fifth.',
    variants: {
      A: (k, t) => { quill(k, t, 3, 0.03); pluckNote(k, t + 0.25, M('A4'), 0.06); },
      B: (k, t) => { pluckNote(k, t, M('A3'), 0.07); pluckNote(k, t + 0.1, M('E4'), 0.06); },
    } });
  GR({ id: 'grow-ability-major', name: 'An ability learned (uncommon)', tier: 'action', now: 'select', len: 1.0,
    when: 'A piece learns an uncommon ability.',
    notes: 'A: a longer line of the quill and two notes. B: three plucked notes, a rising triad.',
    variants: {
      A: (k, t) => { quill(k, t, 5, 0.03); pluckNote(k, t + 0.4, M('A4'), 0.06); pluckNote(k, t + 0.52, M('E5'), 0.06); },
      B: (k, t) => { [M('A3'), M('C#4'), M('E4')].forEach((m, i) => pluckNote(k, t + i * 0.1, m, 0.065)); },
    } });
  GR({ id: 'grow-ability-rare', name: 'An ability learned (rare)', tier: 'signature', now: 'select', len: 1.4,
    when: 'A piece learns a rare ability.',
    notes: 'A: the quill, a seal pressed, a bell. B: a plucked arpeggio climbing two octaves.',
    variants: {
      A: (k, t) => { quill(k, t, 4, 0.03); k.thump(t + 0.4, { freq: 110, decay: 0.1, vol: 0.1 }); k.bell(H('E5'), t + 0.45, { kind: 'hand', decay: 1.0, vol: 0.03, verb: 'room', wet: 0.3 }); },
      B: (k, t) => { [M('A3'), M('E4'), M('A4'), M('C#5'), M('E5'), M('A5')].forEach((m, i) => pluckNote(k, t + i * 0.07, m, 0.055)); },
    } });
  GR({ id: 'grow-rank', name: 'A rank gained', tier: 'action', now: 'coin', len: 1.0,
    when: 'A piece is raised a rank (a veteran’s third kill, the Trader’s promotion, a rite).',
    notes: 'A: a step up the scale on a low string, and a click as the plate is changed. B: an organ fourth rising.',
    variants: {
      A: (k, t) => { pluckNote(k, t, M('D3'), 0.07); pluckNote(k, t + 0.12, M('G3'), 0.07); k.metal(t + 0.3, { freq: 1900, decay: 0.12, vol: 0.02 }); },
      B: (k, t) => { k.organ([hz(M('D3'))], t, 0.3, { vol: 0.07, stops: [0, 1, 0.5, 0.2, 0] }); k.organ([hz(M('G3')), hz(M('D4'))], t + 0.28, 0.6, { vol: 0.07, stops: [0, 1, 0.5, 0.2, 0] }); },
    } });
  GR({ id: 'grow-recruit', name: 'A recruit joins', tier: 'action', now: 'select', len: 1.0,
    when: 'A recruit joins the army (a Recruit room, a draft, a boon).',
    notes: 'A: a door, footsteps coming in, a pack set down. B: two plucked notes and a low third under them.',
    variants: {
      A: (k, t) => { k.creak(t, 0.25, { freq: 700, rate: 50, to: 20, q: 7, vol: 0.1 }); [0.25, 0.45, 0.65].forEach(d => k.thump(t + d, { freq: 80, decay: 0.1, vol: 0.09 })); k.thump(t + 0.85, { freq: 130, decay: 0.08, vol: 0.06 }); },
      B: (k, t) => { pluckNote(k, t, M('C4'), 0.06); pluckNote(k, t + 0.14, M('G4'), 0.06); pluckNote(k, t + 0.14, M('E3'), 0.06); },
    } });
  GR({ id: 'grow-dismiss', name: 'A piece dismissed', tier: 'routine', now: 'coin', len: 1.0,
    when: 'A piece is dismissed from the army.',
    notes: 'A: footsteps going out and a door closing. B: two plucked notes falling.',
    variants: {
      A: (k, t) => { [0, 0.2, 0.4].forEach((d, i) => k.thump(t + d, { freq: 80, decay: 0.1, vol: 0.09 * (1 - i * 0.25) })); k.thump(t + 0.65, { freq: 95, decay: 0.15, vol: 0.1 }); k.click(t + 0.66, { freq: 1500, q: 2, vol: 0.04 }); },
      B: (k, t) => { pluckNote(k, t, M('G4'), 0.06); pluckNote(k, t + 0.15, M('C4'), 0.06); },
    } });
  GR({ id: 'grow-draft', name: 'A card drafted', tier: 'routine', now: 'select', len: 0.6,
    when: 'A reward card is chosen from those offered.',
    notes: 'A: a card slid out of a fan and laid down. B: a single pluck with a paper flick.',
    variants: {
      A: (k, t) => { k.paper(t, 0.14, { bright: 3200, vol: 0.05 }); k.click(t + 0.16, { freq: 1800, q: 1.5, vol: 0.06, decay: 0.02 }); },
      B: (k, t) => { k.paper(t, 0.06, { bright: 3800, vol: 0.04 }); pluckNote(k, t + 0.05, M('E5'), 0.05); },
    } });
  GR({ id: 'grow-refund', name: 'A refund', tier: 'routine', now: 'coin', len: 0.6,
    when: 'Silver given back (a refund, a fence’s price, scrap).',
    notes: 'A: coins slid back across the counter. B: the silver bells in reverse order, quieter.',
    variants: {
      A: (k, t) => { k.noise(t, 0.2, { filter: 'bandpass', freq: 2600, q: 1.5, vol: 0.025, attack: 0.02, hold: true, release: 0.05 }); BURG.coin(k, t + 0.2, 2800, 0.015); },
      B: (k, t) => { k.bell(H('E6'), t, { kind: 'hand', decay: 0.4, vol: 0.018 }); k.bell(H('C6'), t + 0.08, { kind: 'hand', decay: 0.4, vol: 0.018 }); },
    } });
  GR({ id: 'grow-rest', name: 'Rest', tier: 'action', now: 'coin', len: 1.6,
    when: 'A rest at a camp or the inn: sanity restored, the army set right.',
    notes: 'A: a fire caught and crackling, a long breath out. B: a slow warm chord on soft organ.',
    variants: {
      A: (k, t) => { k.noise(t, 1.3, { filter: 'lowpass', freq: 700, vol: 0.03, attack: 0.3, hold: true, release: 0.5 }); scatter(k, t + 0.1, 1.2, 16, 101, (at, i, r) => k.click(at, { freq: 1500 + r() * 2500, q: 3, vol: 0.015 + r() * 0.03, decay: 0.008 })); },
      B: (k, t) => { k.organ([M('F3'), M('A3'), M('C4')].map(hz), t, 1.3, { vol: 0.07, attack: 0.4, release: 0.6, stops: [0.2, 1, 0.3, 0, 0], chiff: false, verb: 'room', wet: 0.25 }); },
    } });
  GR({ id: 'grow-spoils', name: 'The spoils', tier: 'action', now: null, len: 1.0,
    when: 'The Spoils screen opens after a won fight.',
    notes: 'A: a satchel unbuckled and its flap thrown back. B: three plucked notes, a little fanfare in strings.',
    variants: {
      A: (k, t) => { ASY.buckle(k, t, 0.025); k.paper(t + 0.12, 0.2, { bright: 1100, vol: 0.05 }); k.thump(t + 0.3, { freq: 120, decay: 0.08, vol: 0.06 }); },
      B: (k, t) => { [M('C4'), M('E4'), M('G4')].forEach((m, i) => pluckNote(k, t + i * 0.08, m, 0.055)); pluckNote(k, t + 0.3, M('C5'), 0.06); },
    } });

  /* ======================= The occult ======================= */
  const OC = (def) => S(Object.assign({ group: 'occult' }, def));
  // Flesh: something wet shifting under skin.
  const flesh = (k, t, dur, v, o) => {
    k.noise(t, dur, A(o, { filter: 'lowpass', freq: 500, to: 200, q: 6, vol: v, attack: 0.04, hold: true, release: dur * 0.5 }));
    k.creak(t, dur, A(o, { freq: 220, rate: 18, to: 9, q: 4, vol: v * 1.6 }));
    k.tone(95, t, dur, A(o, { type: 'sine', to: 70, attack: 0.05, hold: true, release: dur * 0.4, vol: v * 0.5 }));
  };
  OC({ id: 'occ-mutation', name: 'A mutation taken', tier: 'signature', now: 'select', len: 1.3,
    when: 'A mutation is grafted on a soldier (a mutation draft, a Reading Room, a boon).',
    notes: 'A: flesh shifting and setting, and a low breath. B: a low choir slides a semitone, as if the voice itself has changed.',
    variants: {
      A: (k, t) => { flesh(k, t, 0.8, 0.09); k.thump(t + 0.75, { freq: 60, decay: 0.2, vol: 0.1 }); MIND.whisper(k, t + 0.3, 0.6, 0.05, {}, 'u'); },
      B: (k, t) => { k.choir([hz(M('D3')), hz(M('A3'))], t, 1.1, { vowel: 'o', vol: 0.08, attack: 0.2, release: 0.4 }); k.tone(hz(M('D3')), t + 0.4, 0.7, { type: 'sawtooth', cutoff: 600, to: hz(M('Eb3')), glide: 0.4, attack: 0.1, hold: true, release: 0.2, vol: 0.03 }); },
    } });
  OC({ id: 'occ-changed', name: 'The Changed recruited', tier: 'signature', now: 'select', len: 1.3,
    when: 'One of the Changed joins as a recruit.',
    notes: 'A: a door, and steps that do not sound like feet. B: the recruit’s two plucked notes, the second wrong.',
    variants: {
      A: (k, t) => { k.creak(t, 0.25, { freq: 700, rate: 50, to: 20, q: 7, vol: 0.1 }); [0.3, 0.52, 0.66, 0.9].forEach((d, i) => flesh(k, t + d, 0.12, 0.06)); },
      B: (k, t) => { pluckNote(k, t, M('C4'), 0.07); k.pluck(hz(M('G4')) * 1.04, t + 0.16, { decay: 1.0, bright: 0.3, damp: 0.99, vol: 0.07 }); MIND.swell(k, t + 0.2, [M('C2'), M('Db2')], 0.8, 0.04); },
    } });
  OC({ id: 'occ-rite', name: 'A rite (ordinary)', tier: 'action', now: null, len: 1.3,
    when: 'An ordinary rite is read.',
    notes: 'A: a page turned, words murmured, a handbell. B: a plain choir chord, a fifth.',
    variants: {
      A: (k, t) => { k.paper(t, 0.2, { bright: 2600, vol: 0.04 }); MIND.whisper(k, t + 0.2, 0.6, 0.06); ORDER.handbell(k, t + 0.8, H('A4'), 0.02, { verb: 'room', wet: 0.3 }); },
      B: (k, t) => { k.choir([M('D3'), M('A3')].map(hz), t, 1.0, { vowel: 'a', vol: 0.07, attack: 0.3, release: 0.4, verb: 'room', wet: 0.3 }); },
    } });
  OC({ id: 'occ-rite-developed', name: 'A rite (developed)', tier: 'signature', now: null, len: 1.5,
    when: 'A developed rite is read (from Floor II).',
    notes: 'A: the murmured words grow to a chant over a drone. B: a minor choir chord with a seventh.',
    variants: {
      A: (k, t) => { k.paper(t, 0.2, { bright: 2600, vol: 0.04 }); MIND.whisper(k, t + 0.15, 0.4, 0.05); k.choir([hz(M('D3'))], t + 0.4, 1.0, { vowel: 'o', vol: 0.07, attack: 0.3, release: 0.4 }); k.tone(hz(M('D2')), t + 0.4, 1.0, { type: 'sawtooth', cutoff: 300, attack: 0.3, hold: true, release: 0.4, vol: 0.04 }); },
      B: (k, t) => { k.choir([M('D3'), M('F3'), M('A3'), M('C4')].map(hz), t, 1.2, { vowel: 'a', vol: 0.08, attack: 0.3, release: 0.5, verb: 'room', wet: 0.3 }); },
    } });
  OC({ id: 'occ-rite-forbidden', name: 'A rite (forbidden)', tier: 'signature', now: null, len: 1.6,
    when: 'A forbidden rite is read (from Floor III).',
    notes: 'A: a chant that breaks into a scream of wind, a book slammed. B: a cluster of voices a semitone apart, and a low bell.',
    variants: {
      A: (k, t) => { k.choir([hz(M('D3')), hz(M('Ab3'))], t, 0.9, { vowel: 'a', vol: 0.07, attack: 0.2, release: 0.2 }); k.wind(t + 0.3, 0.8, { lo: 600, hi: 2200, q: 3, vol: 0.05 }); book(k, t + 1.0, 0.14); },
      B: (k, t) => { k.choir([M('D3'), M('Eb3'), M('A3'), M('Bb3')].map(hz), t, 1.2, { vowel: 'e', vol: 0.08, attack: 0.25, release: 0.5 }); k.bell(H('D2'), t + 0.05, { kind: 'church', decay: 1.4, vol: 0.04 }); },
    } });
  OC({ id: 'occ-rite-form', name: 'A rite form inscribed', tier: 'action', now: null, len: 1.2,
    when: 'A rite’s Inscribed or Forbidden form is taken (the Order inscribes it in the Tide-Book).',
    notes: 'A: a quill’s long line, then a seal. B: the rite’s fifth answered an octave higher.',
    variants: {
      A: (k, t) => { quill(k, t, 6, 0.03, {}, 113); k.thump(t + 0.6, { freq: 110, decay: 0.1, vol: 0.1 }); },
      B: (k, t) => { k.choir([M('D3'), M('A3')].map(hz), t, 0.6, { vowel: 'a', vol: 0.06, attack: 0.15, release: 0.3 }); k.choir([M('D4'), M('A4')].map(hz), t + 0.45, 0.7, { vowel: 'a', vol: 0.05, attack: 0.15, release: 0.4 }); },
    } });
  OC({ id: 'occ-pact', name: 'A pact signed', tier: 'signature', now: null, len: 1.5,
    when: 'A pact is signed.',
    notes: 'A: a signature scratched, wax dropped and sealed, a low chord. B: two low organ chords, the second unresolved.',
    variants: {
      A: (k, t) => { quill(k, t, 4, 0.03, {}, 131); k.noise(t + 0.4, 0.1, { filter: 'lowpass', freq: 900, vol: 0.05 }); k.thump(t + 0.55, { freq: 100, decay: 0.12, vol: 0.12 }); k.pad([M('C2'), M('G2'), M('Eb3')].map(hz), t + 0.55, 0.8, { cutoff: 700, attack: 0.05, release: 0.6, vol: 0.06 }); },
      B: (k, t) => { const st = [0.5, 1, 0.3, 0.1, 0]; k.organ([M('C3'), M('Eb3'), M('G3')].map(hz), t, 0.55, { vol: 0.08, stops: st }); k.organ([M('B2'), M('F3'), M('Ab3')].map(hz), t + 0.55, 0.8, { vol: 0.08, stops: st }); },
    } });
  OC({ id: 'occ-pact-pays', name: 'A pact pays', tier: 'action', now: null, len: 1.1,
    when: 'A pact pays out: in fights, after masters, on new floors or in Reading Rooms.',
    notes: 'A: coins that ring a little too long. B: the pact’s chord, short, and a glass bell.',
    variants: {
      A: (k, t) => { [0, 0.08, 0.15].forEach((d, i) => k.bell(2700 + i * 300, t + d, { kind: 'hand', decay: 0.9, vol: 0.018, verb: 'room', wet: 0.3 })); },
      B: (k, t) => { k.pad([M('C3'), M('Eb3'), M('G3')].map(hz), t, 0.5, { cutoff: 900, attack: 0.05, release: 0.3, vol: 0.06 }); k.bell(H('G5'), t + 0.1, { kind: 'glass', decay: 0.9, vol: 0.03 }); },
    } });
  OC({ id: 'occ-pact-price', name: 'A pact’s price', tier: 'action', now: 'sanity', len: 1.2,
    when: 'A pact takes its price (or a pact is broken).',
    notes: 'A: a ledger shut and a low bell. B: the pact’s chord with its root pulled down a semitone.',
    variants: {
      A: (k, t) => { book(k, t, 0.12); k.bell(H('C3') * 0.97, t + 0.12, { kind: 'church', decay: 1.0, vol: 0.04 }); },
      B: (k, t) => { k.pad([M('C3'), M('Eb3'), M('G3')].map(hz), t, 0.9, { cutoff: 800, attack: 0.05, release: 0.4, vol: 0.06 }); k.tone(hz(M('C2')), t + 0.2, 0.7, { type: 'sawtooth', cutoff: 400, to: hz(M('B1')), glide: 0.4, attack: 0.05, hold: true, release: 0.2, vol: 0.04 }); },
    } });
  OC({ id: 'occ-reading', name: 'The Reading Room', tier: 'action', now: 'select', len: 1.4,
    when: 'A Reading Room is entered (it leans one way: C.READING_ROOMS).',
    notes: 'A: a heavy door, a hush, a page somewhere turning. B: a low hum of voices reading under their breath.',
    variants: {
      A: (k, t) => { k.creak(t, 0.35, { freq: 500, rate: 40, to: 15, q: 6, vol: 0.12 }); k.thump(t + 0.38, { freq: 70, decay: 0.2, vol: 0.12, verb: 'room', wet: 0.3 }); k.paper(t + 0.8, 0.25, { bright: 2600, vol: 0.025, pan: 0.5 }); },
      B: (k, t) => { MIND.whisper(k, t, 1.1, 0.06, { pan: -0.3 }); MIND.whisper(k, t + 0.2, 0.9, 0.05, { pan: 0.4 }, 'u'); k.tone(hz(M('A1')), t, 1.1, { type: 'sine', attack: 0.4, hold: true, release: 0.4, vol: 0.04 }); },
    } });
  OC({ id: 'occ-shelf', name: 'A shelf read', tier: 'action', now: null, len: 0.9,
    when: 'A shelf in the Reading Room is read (a draft of mutations, the Changed, a witness).',
    notes: 'A: a book pulled from a tight shelf and opened. B: three plucked notes on a dull string, falling.',
    variants: {
      A: (k, t) => { k.noise(t, 0.2, { filter: 'bandpass', freq: 1200, q: 1.5, vol: 0.04, attack: 0.03, hold: true, release: 0.04 }); book(k, t + 0.2, 0.1); k.paper(t + 0.4, 0.2, { bright: 2400, vol: 0.04 }); },
      B: (k, t) => { [M('E4'), M('C4'), M('A3')].forEach((m, i) => k.pluck(hz(m), t + i * 0.12, { decay: 0.6, bright: 0.2, damp: 0.985, vol: 0.08 })); },
    } });
  OC({ id: 'occ-lore', name: 'A lore page', tier: 'routine', now: null, len: 1.0,
    when: 'A page of lore is found (a rite’s lore, the minds’ pages).',
    notes: 'A: a loose page drawn out and read. B: a soft glass note and a breath.',
    variants: {
      A: (k, t) => { k.paper(t, 0.3, { bright: 3000, vol: 0.05 }); k.paper(t + 0.4, 0.15, { bright: 2200, vol: 0.03 }); },
      B: (k, t) => { k.bell(H('A5'), t, { kind: 'glass', decay: 0.8, vol: 0.03 }); MIND.whisper(k, t + 0.1, 0.5, 0.04, {}, 'u'); },
    } });
  OC({ id: 'occ-boon-wait', name: 'A boon waits', tier: 'routine', now: null, len: 1.2,
    when: 'A boon waits on the map (the Anatomist’s Notes, the Flesh Remembers, a lent mutation, a gift).',
    notes: 'A: a faint bell from somewhere on the map. B: a distant voice humming one note.',
    variants: {
      A: (k, t) => { k.bell(H('E6'), t, { kind: 'hand', decay: 1.0, vol: 0.02, verb: 'hall', wet: 0.5, pan: 0.5 }); },
      B: (k, t) => { k.choir([hz(M('E4'))], t, 1.0, { vowel: 'u', vol: 0.05, attack: 0.4, release: 0.5, verb: 'hall', wet: 0.5, pan: -0.4 }); },
    } });
  OC({ id: 'occ-boon', name: 'A boon taken', tier: 'action', now: 'select', len: 1.2,
    when: 'A boon is taken from the map.',
    notes: 'A: the far bell comes near and a satchel closes. B: a rising glass arpeggio.',
    variants: {
      A: (k, t) => { k.bell(H('E6'), t, { kind: 'hand', decay: 0.8, vol: 0.03 }); ASY.buckle(k, t + 0.5, 0.02); },
      B: (k, t) => { [M('E5'), M('G5'), M('B5'), M('E6')].forEach((m, i) => k.bell(hz(m), t + i * 0.09, { kind: 'glass', decay: 0.8, vol: 0.025 })); },
    } });
  OC({ id: 'occ-tidebook', name: 'The Tide-Book', tier: 'action', now: null, len: 1.4,
    when: 'The Order’s Tide-Book is opened and sanity spent in it.',
    notes: 'A: a sodden page lifted, water running off it. B: a low choir over a slow wave.',
    variants: {
      A: (k, t) => { k.paper(t, 0.25, { bright: 1200, vol: 0.05 }); ORDER.drips(k, t + 0.2, 4, 0.025, {}, 141); ORDER.wave(k, t, 0.9, 0.035); },
      B: (k, t) => { ORDER.wave(k, t, 1.2, 0.05); ORDER.choir(k, t + 0.1, [M('A2'), M('E3')], 1.1, 0.07); },
    } });

  /* ======================= The horrors and their masters ======================= */
  const HR = (def) => S(Object.assign({ group: 'horrors' }, def));
  // The horrors' voice: a chittering in the dark and a breath drawn backwards.
  const chitter = (k, t, dur, v, o, seed) => scatter(k, t, dur, Math.round(dur * 40), seed || 151, (at, i, r) => k.click(at, A(o, { freq: 1800 + r() * 3000, q: 7, vol: v * (0.4 + 0.6 * r()), decay: 0.006 })));
  HR({ id: 'hor-voice', name: 'A horror’s rule acts', tier: 'routine', now: 'ability', len: 0.8,
    when: 'One of the horrors’ own rules fires (a relic of theirs, a doctrine, a withdraw, a swap).',
    notes: 'A: a dry chitter and a breath drawn in backwards. B: two low notes a tritone apart, muted.',
    variants: {
      A: (k, t) => { chitter(k, t, 0.3, 0.05); MIND.swell(k, t + 0.05, [M('F2')], 0.5, 0.05); },
      B: (k, t) => { k.pluck(hz(M('E2')), t, { decay: 0.6, bright: 0.15, damp: 0.985, vol: 0.12 }); k.pluck(hz(M('Bb2')), t + 0.12, { decay: 0.6, bright: 0.15, damp: 0.985, vol: 0.12 }); },
    } });
  HR({ id: 'hor-extra', name: 'The horrors’ extra action', tier: 'routine', now: 'extra', len: 0.8,
    when: 'The horrors take an extra action in their turn.',
    notes: 'A: a clock’s tick that stumbles. B: a short low horn, flat.',
    variants: {
      A: (k, t) => { [0, 0.18, 0.28].forEach(d => k.click(t + d, { freq: 1300, q: 5, vol: 0.08, decay: 0.02 })); k.thump(t + 0.3, { freq: 60, decay: 0.15, vol: 0.06 }); },
      B: (k, t) => { k.tone(hz(M('A2')) * 0.97, t, 0.45, { type: 'sawtooth', cutoff: 600, attack: 0.06, hold: true, release: 0.15, vol: 0.05 }); },
    } });

  // The masters: a waking each (the fight stops on its banner) and the twists they share.
  const W = (id, name, floor, when, notes, A_, B_, len) => HR({ id: 'hor-wake-' + id, name: `${name} wakes (Floor ${floor})`, tier: 'wake', now: 'reveal', len: len || 2.4, when, notes, variants: { A: A_, B: B_ } });
  W('curator', 'The Tall Curator', 'I', 'The Tall Curator wakes when half its army falls; it shuffles its shelves.',
    'A: a great ledger slammed shut, and the stacks shudder one after another. B: a low organ chord descending, and a clock striking under it.',
    (k, t) => { book(k, t, 0.2); for (let i = 0; i < 5; i++) { k.creak(t + 0.25 + i * 0.22, 0.2, { freq: 300 + i * 40, rate: 40, q: 4, vol: 0.08 }); k.thump(t + 0.35 + i * 0.22, { freq: 60, decay: 0.2, vol: 0.12 - i * 0.015 }); } k.tone(hz(M('C1')), t, 2.0, { type: 'sine', attack: 0.1, hold: true, release: 0.8, vol: 0.08 }); },
    (k, t) => { const st = [0.6, 1, 0.4, 0.1, 0]; k.organ([M('D3'), M('F3'), M('A3')].map(hz), t, 0.8, { vol: 0.1, stops: st }); k.organ([M('C3'), M('Eb3'), M('Ab3')].map(hz), t + 0.8, 1.3, { vol: 0.1, stops: st }); [0.8, 1.4].forEach(d => k.bell(H('A3'), t + d, { kind: 'church', decay: 1.0, vol: 0.05 })); });
  W('watchman', 'The Watchman', 'I', 'The Watchman wakes when half its army falls; its lamp searches the stacks.',
    'A: the lamp’s chain creaks, its glass rattles, heavy steps; a flame flares. B: a night watchman’s handbell, slow, and a drone.',
    (k, t) => { k.creak(t, 0.5, { freq: 900, rate: 20, to: 10, q: 8, vol: 0.15 }); scatter(k, t + 0.1, 0.3, 6, 161, (at, i, r) => k.metal(at, { freq: 2500 + r() * 800, decay: 0.06, vol: 0.02 })); [0.6, 1.1, 1.6].forEach(d => k.thump(t + d, { freq: 55, decay: 0.25, vol: 0.18 })); k.noise(t + 1.0, 0.6, { filter: 'bandpass', freq: 500, to: 1400, q: 1, vol: 0.06, attack: 0.05, release: 0.5 }); },
    (k, t) => { [0, 0.55, 1.1].forEach(d => k.bell(H('F#4'), t + d, { kind: 'hand', decay: 1.0, vol: 0.06, verb: 'room', wet: 0.3 })); k.pad([M('F#1'), M('C#2')].map(hz), t, 2.2, { cutoff: 400, attack: 0.5, release: 0.8, vol: 0.12 }); });
  W('restorer', 'The Restorer', 'II', 'The Restorer wakes when half its army falls; it mends its own first.',
    'A: brass clockwork wound tight, and a needle stitching fast. B: a music box playing a tune that keeps correcting itself.',
    (k, t) => { WORKS.ratchet(k, t, 14, 20, 0.06); scatter(k, t + 0.7, 1.1, 34, 171, (at, i, r) => k.click(at, { freq: 5000 + r() * 1500, q: 8, vol: 0.05, decay: 0.005 })); k.metal(t + 0.7, { freq: 900, decay: 1.2, vol: 0.04 }); k.thump(t, { freq: 50, decay: 0.5, vol: 0.14 }); },
    (k, t) => { [[M('E5'), 0], [M('G5'), 0.22], [M('F#5'), 0.44], [M('G5'), 0.58], [M('B5'), 0.8], [M('A#5'), 1.02], [M('B5'), 1.16], [M('E6'), 1.4]].forEach(([m, d]) => k.bell(hz(m), t + d, { kind: 'box', decay: 0.8, vol: 0.06 })); k.tone(hz(M('E2')), t, 2.0, { type: 'sine', attack: 0.2, hold: true, release: 0.6, vol: 0.08 }); });
  W('lodger', 'The Lodger', 'II', 'The Lodger wakes when half its army falls; it moves your things about.',
    'A: floorboards creaking overhead, a key turned, furniture dragged. B: a slow descending bass line on plucked strings, like someone on the stair.',
    (k, t) => { [0, 0.35, 0.7].forEach((d, i) => k.creak(t + d, 0.3, { freq: 400 + i * 60, rate: 30, to: 12, q: 5, vol: 0.13, pan: -0.5 + i * 0.4 })); BURG.latch(k, t + 1.0, 0.09); k.noise(t + 1.2, 0.8, { filter: 'lowpass', freq: 400, q: 3, vol: 0.1, attack: 0.05, hold: true, release: 0.2 }); k.creak(t + 1.2, 0.8, { freq: 200, rate: 22, q: 3, vol: 0.12 }); },
    (k, t) => { [M('A2'), M('G2'), M('F2'), M('E2'), M('D#2')].forEach((m, i) => k.pluck(hz(m), t + i * 0.4, { decay: 1.0, bright: 0.25, damp: 0.99, vol: 0.18 })); });
  W('vigil', 'The Vigil', 'III', 'The Vigil wakes when half its army falls; it calls its singers, and the cold comes up through the water.',
    'A: a choir rising out of water, drips, a bell under the surface. B: an organ’s minor chord swelling in the drowned nave.',
    (k, t) => { ORDER.wave(k, t, 1.6, 0.08); k.choir([M('E3'), M('B3'), M('G4')].map(hz), t + 0.3, 1.7, { vowel: 'u', vol: 0.12, attack: 0.9, release: 0.6, verb: 'hall', wet: 0.2 }); ORDER.drips(k, t + 0.2, 5, 0.04, {}, 181); k.bell(H('E3'), t + 0.9, { kind: 'church', decay: 1.3, vol: 0.05, verb: 'hall', wet: 0.2 }); },
    (k, t) => { k.organ([M('E2'), M('B2'), M('E3'), M('G3')].map(hz), t, 2.2, { vol: 0.13, attack: 0.8, release: 0.8, stops: [0.7, 1, 0.5, 0.2, 0.1], verb: 'hall', wet: 0.35 }); });
  W('follower', 'The Follower', 'III', 'The Follower wakes when half its army falls; it walks where you have walked, a step behind.',
    'A: your own footsteps, answered a beat late, and a glass that rings. B: a phrase on a music box played back slower and lower.',
    (k, t) => { [0, 0.4, 0.8, 1.2].forEach(d => { k.thump(t + d, { freq: 85, decay: 0.1, vol: 0.12 }); k.thump(t + d + 0.18, { freq: 78, decay: 0.12, vol: 0.09, verb: 'room', wet: 0.4, pan: 0.5 }); }); k.bell(H('C#6'), t + 1.5, { kind: 'glass', decay: 0.9, vol: 0.04 }); },
    (k, t) => { const ph = [M('E5'), M('G5'), M('B5'), M('A5')]; ph.forEach((m, i) => k.bell(hz(m), t + i * 0.15, { kind: 'box', decay: 0.6, vol: 0.05 })); ph.forEach((m, i) => k.bell(hz(m - 13), t + 0.8 + i * 0.3, { kind: 'box', decay: 0.9, vol: 0.06, verb: 'room', wet: 0.4 })); });
  W('mourner', 'The Mourner', 'IV', 'The Mourner wakes when half its army falls; she feels your grief.',
    'A: a long wail of voices falling, over salt wind. B: a slow lament of three notes on a low organ.',
    (k, t) => { k.choir([hz(M('A4'))], t, 2.0, { vowel: 'o', vol: 0.1, attack: 0.3, release: 0.8 }); k.tone(hz(M('A4')), t + 0.3, 1.6, { type: 'sawtooth', cutoff: 1400, to: hz(M('D4')), glide: 1.5, attack: 0.2, hold: true, release: 0.6, vol: 0.03, vib: { rate: 5, depth: 20 } }); k.wind(t, 2.2, { lo: 300, hi: 800, vol: 0.05 }); },
    (k, t) => { const st = [0.5, 1, 0.3, 0, 0]; [[M('A3'), 0, 0.6], [M('G3'), 0.6, 0.6], [M('F3'), 1.2, 1.0]].forEach(([m, d, l]) => k.organ([hz(m), hz(m - 12)], t + d, l, { vol: 0.1, stops: st, attack: 0.15 })); });
  W('unpicker', 'The Unpicker', 'IV', 'The Unpicker wakes when half its army falls; it unpicks what was sewn and sews it again.',
    'A: stitches ripped out one by one, scissors, then sewn again faster. B: a plucked phrase that unravels note by note.',
    (k, t) => { scatter(k, t, 0.8, 14, 191, (at, i, r) => k.noise(at, 0.04, { filter: 'bandpass', freq: 2500 + r() * 2000, q: 2, vol: 0.06 })); [0.85, 1.0].forEach(d => k.metal(t + d, { freq: 3000, decay: 0.06, vol: 0.04 })); scatter(k, t + 1.2, 0.8, 26, 192, (at, i, r) => k.click(at, { freq: 5000 + r() * 1500, q: 8, vol: 0.05, decay: 0.005 })); k.tone(hz(M('D1')), t, 2.0, { type: 'sine', attack: 0.2, hold: true, release: 0.6, vol: 0.07 }); },
    (k, t) => { const ph = [M('D4'), M('F4'), M('A4'), M('C5'), M('E5')]; ph.forEach((m, i) => k.pluck(hz(m), t + i * 0.12, { decay: 0.8, bright: 0.4, damp: 0.99, vol: 0.12 })); ph.slice().reverse().forEach((m, i) => k.pluck(hz(m) * (1 - i * 0.015), t + 0.8 + i * 0.22, { decay: 0.8, bright: 0.3, damp: 0.99, vol: 0.12 })); });
  W('climber', 'The Climber', 'V', 'The Climber’s fight begins; when half your expedition falls it opens the Lullaby to the horrors.',
    'A: iron rungs climbed, hand over hand, upward, with the engine groaning. B: a low brass line climbing in semitones.',
    (k, t) => { for (let i = 0; i < 6; i++) k.metal(t + i * 0.3, { freq: 300 * Math.pow(1.06, i), decay: 0.3, vol: 0.05, verb: 'room', wet: 0.3 }); k.creak(t, 2.0, { freq: 180, rate: 12, to: 20, q: 3, vol: 0.12 }); k.tone(hz(M('A0')), t, 2.0, { type: 'sawtooth', cutoff: 200, attack: 0.3, hold: true, release: 0.5, vol: 0.06 }); },
    (k, t) => { for (let i = 0; i < 6; i++) k.tone(hz(M('A1') + i), t + i * 0.32, 0.36, { type: 'sawtooth', cutoff: 700, attack: 0.04, hold: true, release: 0.1, vol: 0.08 }); });
  W('mothmother', 'The Moth-Mother', 'V', 'The Moth-Mother’s fight begins: her moths come to every light.',
    'A: wings, many and close, and soft bodies against a lamp’s glass. B: a high trembling string chord, and wing-beats as a pulse.',
    (k, t) => { scatter(k, t, 1.9, 80, 201, (at, i, r) => k.noise(at, 0.03, { filter: 'bandpass', freq: 600 + r() * 900, q: 1.5, vol: 0.03 + r() * 0.04, pan: r() * 2 - 1 })); [0.6, 1.1, 1.5].forEach(d => k.click(t + d, { freq: 4000, q: 5, vol: 0.06, decay: 0.01 })); },
    (k, t) => { [M('E5'), M('F5'), M('B5')].forEach(m => k.tone(hz(m), t, 2.0, { type: 'sawtooth', cutoff: 3000, attack: 0.4, hold: true, release: 0.6, vol: 0.02, vib: { rate: 11, depth: 25, delay: 0.1 } })); for (let i = 0; i < 12; i++) k.noise(t + i * 0.16, 0.06, { filter: 'bandpass', freq: 700, q: 1.5, vol: 0.06 }); });
  W('sleeper', 'The Sleeper', 'VI', 'The Sleeper wakes when half its army falls: Wrenhaven is what it dreams.',
    'A: a vast breath drawn in and let out, a heartbeat under it, and a town’s bell from far above. B: the hymn’s last line on a deep organ, too slow, a note sagging.',
    (k, t) => { k.noise(t, 1.2, { filter: 'lowpass', freq: 250, to: 600, glide: 1.0, attack: 0.9, hold: true, release: 0.3, vol: 0.2 }); k.noise(t + 1.2, 1.1, { filter: 'lowpass', freq: 600, to: 200, attack: 0.05, release: 1.0, vol: 0.2 }); MIND.heart(k, t + 0.3, 0.16); MIND.heart(k, t + 1.3, 0.16); k.bell(H('C5'), t + 1.0, { kind: 'church', decay: 1.2, vol: 0.02, verb: 'hall', wet: 0.5 }); },
    (k, t) => { const st = [0.7, 1, 0.3, 0, 0], root = M('C3'); [[0, 0.5], [3, 0.5], [2, 0.5], [0, 0.4]].reduce((at, [s, d], i) => { k.organ([hz(root + s - 12), hz(root + s) * (i === 2 ? 0.985 : 1)], at, d + 0.05, { vol: 0.1, stops: st, attack: 0.1 }); return at + d; }, t); k.organ([hz(root - 13), hz(root - 1)], t + 1.9, 0.5, { vol: 0.08, stops: st }); });
  W('mare', 'The Mare', 'VI', 'The Mare wakes when half its army falls: it sits on the Sleeper’s chest and rides the dream.',
    'A: a weight settling on a chest, breath held, hooves somewhere far off. B: a lullaby on a music box sped up and pitched high, over a drone.',
    (k, t) => { k.thump(t, { freq: 38, decay: 0.8, vol: 0.2 }); k.noise(t + 0.1, 0.8, { filter: 'lowpass', freq: 300, vol: 0.08, attack: 0.3, hold: true, release: 0.05 }); [1.0, 1.18, 1.5, 1.68].forEach(d => k.thump(t + d, { freq: 120, decay: 0.07, vol: 0.06, verb: 'hall', wet: 0.5 })); MIND.whisper(k, t + 1.0, 1.0, 0.06); },
    (k, t) => { [M('E6'), M('C6'), M('D6'), M('G5'), M('G5'), M('D6'), M('E6'), M('C6')].forEach((m, i) => k.bell(hz(m) * 1.02, t + i * 0.11, { kind: 'box', decay: 0.5, vol: 0.05 })); k.pad([M('C2'), M('Db2')].map(hz), t, 2.2, { cutoff: 500, attack: 0.3, release: 0.8, vol: 0.12 }); });

  const T = (id, name, now, when, notes, A_, B_, len) => HR({ id: 'hor-twist-' + id, name, tier: 'signature', now, len: len || 1.3, when, notes, variants: { A: A_, B: B_ } });
  T('shuffle', 'Twist: the shuffle', 'shuffle', 'The Curator, the Lodger, the Sleeper or the Mare shuffles hidden horrors (each few turns once awake).',
    'A: things dragged about behind the shelves. B: a quick run of muffled notes, rearranged.',
    (k, t) => { [0, 0.25, 0.5].forEach((d, i) => { k.noise(t + d, 0.2, { filter: 'lowpass', freq: 600, q: 2, vol: 0.06, attack: 0.03, hold: true, release: 0.05, pan: [-0.5, 0.5, 0][i] }); k.creak(t + d, 0.2, { freq: 350, rate: 35, q: 3, vol: 0.07 }); }); k.thump(t + 0.75, { freq: 70, decay: 0.15, vol: 0.1 }); },
    (k, t) => { [M('D4'), M('A3'), M('F4'), M('E4'), M('C4')].forEach((m, i) => k.pluck(hz(m), t + i * 0.08, { decay: 0.5, bright: 0.2, damp: 0.985, vol: 0.08, pan: i % 2 ? 0.4 : -0.4 })); });
  T('mend', 'Twist: the mend', 'gaze', 'The Restorer, the Lodger or the Unpicker mends a fallen horror.',
    'A: a needle drawn through, fast, and a clockwork click. B: a falling phrase played back up.',
    (k, t) => { scatter(k, t, 0.6, 16, 211, (at, i, r) => k.click(at, { freq: 5200 + r() * 1200, q: 8, vol: 0.05, decay: 0.005 })); k.noise(t + 0.6, 0.15, { filter: 'bandpass', freq: 3000, q: 3, vol: 0.04, attack: 0.02, hold: true, release: 0.04 }); WORKS.ratchet(k, t + 0.8, 3, 18, 0.05); },
    (k, t) => { [M('A4'), M('E4'), M('C4')].forEach((m, i) => k.bell(hz(m), t + i * 0.12, { kind: 'box', decay: 0.5, vol: 0.04 })); [M('C4'), M('E4'), M('A4')].forEach((m, i) => k.bell(hz(m), t + 0.5 + i * 0.12, { kind: 'box', decay: 0.6, vol: 0.04 })); });
  T('call', 'Twist: the singers called', 'gaze', 'The Vigil, the Mourner, the Unpicker or the Sleeper calls a horror back (its singers).',
    'A: one voice sings a note and another answers from the water. B: a horn call, low and long, and its echo.',
    (k, t) => { k.choir([hz(M('B3'))], t, 0.6, { vowel: 'u', vol: 0.08, attack: 0.15, release: 0.3 }); k.choir([hz(M('F#3'))], t + 0.55, 0.7, { vowel: 'u', vol: 0.06, attack: 0.15, release: 0.4, pan: 0.6, verb: 'hall', wet: 0.5 }); ORDER.drips(k, t + 0.6, 2, 0.02); },
    (k, t) => { k.tone(hz(M('E2')), t, 0.6, { type: 'sawtooth', cutoff: 500, attack: 0.1, hold: true, release: 0.2, vol: 0.07 }); k.tone(hz(M('E2')), t + 0.6, 0.6, { type: 'sawtooth', cutoff: 300, attack: 0.1, hold: true, release: 0.3, vol: 0.035, verb: 'hall', wet: 0.6, pan: 0.5 }); });
  T('grief', 'Twist: grief felt', 'gaze', 'The Mourner or the Mare feels you lose sanity and learns one of your hidden pieces.',
    'A: a sob of breath and a string that bends down. B: a single tolling note with a sigh after it.',
    (k, t) => { MIND.whisper(k, t, 0.4, 0.08, {}, 'u'); k.pluck(hz(M('D4')), t + 0.2, { decay: 1.0, bright: 0.3, damp: 0.993, vol: 0.09 }); k.tone(hz(M('D4')), t + 0.3, 0.7, { type: 'triangle', to: hz(M('C4')), glide: 0.6, vol: 0.03 }); },
    (k, t) => { k.bell(H('D3'), t, { kind: 'church', decay: 1.1, vol: 0.05 }); MIND.whisper(k, t + 0.4, 0.6, 0.05); });
  T('climb', 'Twist: the Lullaby opened', 'reveal', 'The Climber opens your Lullaby to the horrors when half your expedition falls.',
    'A: a hatch above thrown open, and wind. B: a rising chromatic scale that stops a step short.',
    (k, t) => { k.metal(t, { freq: 240, decay: 0.6, vol: 0.06 }); k.thump(t, { freq: 60, decay: 0.3, vol: 0.12 }); k.wind(t + 0.1, 1.0, { lo: 500, hi: 1600, vol: 0.05 }); },
    (k, t) => { for (let i = 0; i < 7; i++) k.tone(hz(M('E3') + i), t + i * 0.12, 0.14, { type: 'sawtooth', cutoff: 1200, attack: 0.02, hold: true, release: 0.05, vol: 0.04 }); });
  T('follow', 'Twist: followed', 'gaze', 'The Follower walks where you walked and sees you in a glass.',
    'A: a step, and the same step behind it. B: a glass note and its reflection a semitone off.',
    (k, t) => { k.thump(t, { freq: 85, decay: 0.1, vol: 0.12 }); k.thump(t + 0.22, { freq: 80, decay: 0.12, vol: 0.09, pan: 0.5, verb: 'hall', wet: 0.4 }); k.bell(H('C#6'), t + 0.4, { kind: 'glass', decay: 0.6, vol: 0.02 }); },
    (k, t) => { k.bell(H('A5'), t, { kind: 'glass', decay: 0.8, vol: 0.035, pan: -0.4 }); k.bell(H('A5') * 1.06, t + 0.25, { kind: 'glass', decay: 0.8, vol: 0.025, pan: 0.4 }); });
  T('lamp', 'Twist: the lamp', 'gaze', 'The Watchman or the Mare turns its lamp on a corner and shows what stands there.',
    'A: a lantern’s shutter thrown open, the flame flaring. B: a bright high chord that fades in.',
    (k, t) => { k.metal(t, { freq: 1900, decay: 0.15, vol: 0.03 }); k.click(t, { freq: 2500, q: 2, vol: 0.1, decay: 0.02 }); k.noise(t + 0.03, 0.6, { filter: 'bandpass', freq: 400, to: 1300, q: 1, vol: 0.06, attack: 0.04, release: 0.5 }); },
    (k, t) => { [M('F#5'), M('A#5'), M('C#6')].forEach(m => k.tone(hz(m), t, 0.9, { attack: 0.3, hold: true, release: 0.5, vol: 0.02 })); });
  T('moths', 'Twist: moths to the light', 'gaze', 'The Moth-Mother’s moths come to a light: her Lamp-Moths gather.',
    'A: a cloud of wings passing close. B: a tremolo high in the strings, rising.',
    (k, t) => { scatter(k, t, 0.9, 40, 221, (at, i, r) => k.noise(at, 0.025, { filter: 'bandpass', freq: 700 + r() * 800, q: 1.5, vol: 0.03 + r() * 0.03, pan: Math.sin(i / 6) })); },
    (k, t) => { k.tone(H('E5'), t, 0.9, { type: 'sawtooth', cutoff: 3000, to: H('B5'), glide: 0.8, attack: 0.2, hold: true, release: 0.3, vol: 0.02, vib: { rate: 12, depth: 30 } }); });
})();
