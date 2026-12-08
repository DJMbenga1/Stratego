/* Sound Lab, effects A: the interface, the map and its rooms, arranging, the board, the clash, finding out, and the
 * fight's conditions and objectives. Each sound offers two ideas: A is made of things (oak, stone, paper, brass, iron,
 * plaster), B of notes; a C where a third idea was worth hearing. Levels by importance (tools/sound-lab/measure.js,
 * loudest 100 ms): a tick near −42 LUFS, a step near −34, a clash near −29, the rarest moments near −24. */
(function () {
  'use strict';
  const N = Lab.note;
  const R = () => Lab.rng((Math.random() * 1e9) | 0);
  const hz = n => (typeof n === 'number' ? n : N(n));
  /* Each sound's level (loudest 100 ms, LUFS), by importance: a hover or a tip near −45, a tick near −41, a step near
   * −35, a room near −33, a clash near −29, the rarest moments near −24. TRIM holds the dB each variant is played at
   * to meet it, set from measure.js's readings (a variant not listed plays as written). */
  const TARGET = {
    'ui-hover': -44, 'ui-press': -41, 'ui-confirm': -36, 'ui-back': -39, 'ui-refuse': -38, 'ui-tab': -40, 'ui-open': -38,
    'ui-close': -39, 'ui-page': -38, 'ui-card-flip': -37, 'ui-card-hover': -44, 'ui-toggle': -40, 'ui-wheel-step': -41,
    'ui-wheel-settle': -35, 'ui-set-out': -27, 'ui-continue': -35, 'ui-tooltip': -45,
    'map-step': -40, 'map-fight': -31, 'map-elite': -29, 'map-master': -25, 'map-shop': -33, 'map-camp': -33,
    'map-reading': -33, 'map-event': -33, 'map-recruit': -33, 'map-stair': -30, 'map-locked': -39,
    'arr-pick': -40, 'arr-place': -36, 'arr-swap': -37, 'arr-shuffle': -36, 'arr-mask-on': -36, 'arr-mask-off': -37,
    'arr-lock': -33, 'arr-deploy-swap': -36, 'arr-begin': -28,
    'brd-select': -41, 'brd-deselect': -43, 'brd-step-light': -35, 'brd-step-heavy': -33, 'brd-run': -34,
    'brd-horror-step': -35, 'brd-your-turn': -40, 'brd-their-turn': -38, 'brd-thinking': -45, 'brd-end-turn': -38,
    'brd-extra': -33, 'brd-exploit': -36, 'brd-decline': -39, 'brd-swap': -35, 'brd-route': -42,
    'clash-begin': -31, 'clash-win': -29, 'clash-lose': -28, 'clash-tie': -29, 'clash-trap': -25, 'clash-clear-trap': -30,
    'clash-assassin': -24, 'clash-martyr': -27, 'clash-seer': -31, 'clash-support': -32, 'clash-backstab': -30,
    'clash-rank-up': -38, 'clash-rank-down': -38, 'clash-upset': -29, 'clash-volume': -23, 'clash-lullaby': -24,
    'clash-stroke': -26, 'clash-first-yours': -33, 'clash-first-theirs': -33,
    'know-reveal': -32, 'know-probe': -35, 'know-compare': -37, 'know-pencil': -42, 'know-disguise-broken': -32,
    'know-eye': -31, 'know-shown-start': -34,
    'cond-pressure-1': -33, 'cond-pressure-2': -32, 'cond-pressure-3': -31, 'cond-pressure-4': -28,
    'cond-manuscript': -31, 'cond-shelves-warn': -34, 'cond-shelves': -31, 'cond-breach-yours': -30,
    'cond-breach-theirs': -30, 'cond-breaking-near': -31, 'cond-breaking': -24, 'cond-stalemate': -36, 'cond-combo': -34,
  };
  const TRIM = {
    'ui-hover': { A: 11.5, B: 2.5 }, 'ui-press': { A: 1, B: -1.5 }, 'ui-confirm': { A: -4.5, B: -1 },
    'ui-back': { A: -1.5, B: -2 }, 'ui-refuse': { A: -4, B: -1.5 }, 'ui-tab': { A: 3, B: -7 },
    'ui-open': { A: -2.5, B: -5.5 }, 'ui-close': { A: -5.5, B: 0 }, 'ui-page': { A: -6.5, B: -1.5 },
    'ui-card-flip': { A: 2, B: -2.5 }, 'ui-card-hover': { A: 1.5, B: 2 }, 'ui-toggle': { A: 0, B: 0 },
    'ui-wheel-step': { A: 4, B: -5 }, 'ui-wheel-settle': { A: -5.5, B: -4 }, 'ui-set-out': { A: -7, B: -7 },
    'ui-continue': { A: 0, B: -1 }, 'ui-tooltip': { A: 6.5, B: 9 }, 'map-step': { A: -1.5, B: 14.5 },
    'map-fight': { A: -2, B: -9 }, 'map-elite': { A: -5.5, B: -1.5 }, 'map-master': { A: -9, B: -8.5 },
    'map-shop': { A: -2.5, B: -5 }, 'map-camp': { A: 6.5, B: -7 }, 'map-reading': { A: -6, B: -3.5 },
    'map-event': { A: 9.5, B: 2 }, 'map-recruit': { A: -0.5, B: 0 }, 'map-stair': { A: 7.5, B: -2 },
    'map-locked': { A: -9.5, B: -12.5 }, 'arr-pick': { A: 5.5, B: -1.5 }, 'arr-place': { A: 0, B: -0.5 },
    'arr-swap': { A: 1, B: 0 }, 'arr-shuffle': { A: 2, B: 0 }, 'arr-mask-on': { A: -1.5, B: -1.5 },
    'arr-mask-off': { A: -1, B: -1 }, 'arr-lock': { A: -7, B: -2.5 }, 'arr-deploy-swap': { A: 2, B: -3 },
    'arr-begin': { A: -5.5, B: -6.5 }, 'brd-select': { A: 4, B: 4.5 }, 'brd-deselect': { A: 18, B: 5 },
    'brd-step-light': { A: 2, B: 0.5 }, 'brd-step-heavy': { A: -2, B: -5 }, 'brd-run': { A: 3.5, B: 1 },
    'brd-horror-step': { A: -0.5, B: -11, C: 23.5 }, 'brd-your-turn': { A: -6, B: -4.5 },
    'brd-their-turn': { A: -7.5, B: -7 }, 'brd-thinking': { A: -8, B: -0.5 }, 'brd-end-turn': { A: 16, B: 0 },
    'brd-extra': { A: -5, B: 0.5 }, 'brd-exploit': { A: -2, B: -3 }, 'brd-decline': { A: 1, B: -2 },
    'brd-swap': { A: 4.5, B: 2.5 }, 'brd-route': { A: 10, B: 5.5 }, 'clash-begin': { A: 0, B: -2.5 },
    'clash-win': { A: -2, B: -1.5 }, 'clash-lose': { A: -5.5, B: -2 }, 'clash-tie': { A: 1, B: -2.5 },
    'clash-trap': { A: -8.5, B: -9.5 }, 'clash-clear-trap': { A: -3, B: 6.5 }, 'clash-assassin': { A: -7, B: -4 },
    'clash-martyr': { A: -6.5, B: -9 }, 'clash-seer': { A: 7, B: -2 }, 'clash-support': { A: 1.5, B: 0.5 },
    'clash-backstab': { A: -3, B: 2.5 }, 'clash-rank-up': { A: 5, B: 0 }, 'clash-rank-down': { A: 28.5, B: 0.5 },
    'clash-upset': { A: 0.5, B: -2 }, 'clash-volume': { A: -7, B: -2 }, 'clash-lullaby': { A: 5.5, B: -4.5 },
    'clash-stroke': { A: 0, B: -5.5 }, 'clash-first-yours': { A: -7.5, B: 2 },
    'clash-first-theirs': { A: -2, B: -2.5 }, 'know-reveal': { A: 1.5, B: -2.5 }, 'know-probe': { A: 2.5, B: 1.5 },
    'know-compare': { A: 17.5, B: -1 }, 'know-pencil': { A: 18, B: 8 }, 'know-disguise-broken': { A: 10, B: 2.5 },
    'know-eye': { A: -6.5, B: -5.5 }, 'know-shown-start': { A: 8.5, B: 3.5 }, 'cond-pressure-1': { A: -10, B: -5.5 },
    'cond-pressure-2': { A: -10, B: -6.5 }, 'cond-pressure-3': { A: -8.5, B: -6.5 },
    'cond-pressure-4': { A: -8, B: -10.5 }, 'cond-manuscript': { A: -7, B: -1.5 },
    'cond-shelves-warn': { A: 4.5, B: 4 }, 'cond-shelves': { A: -7.5, B: -4.5 },
    'cond-breach-yours': { A: -6, B: -2 }, 'cond-breach-theirs': { A: -0.5, B: -4 },
    'cond-breaking-near': { A: 2, B: -2.5 }, 'cond-breaking': { A: 0, B: -6.5 },
    'cond-stalemate': { A: -1.5, B: 0.5 }, 'cond-combo': { A: -8, B: -1 },
  };
  // A variant played through its trim (dB).
  const trim = (db, fn) => (db ? (k, t, o) => fn(k.sub(Math.pow(10, db / 20)), t, o || {}) : (k, t, o) => fn(k, t, o || {}));
  const add = (group, id, name, when, now, len, notes, variants) => {
    const vs = {};
    for (const v of Object.keys(variants)) vs[v] = trim((TRIM[id] || {})[v] || 0, variants[v]);
    return Lab.sound({ group, id, name, when, now, len, notes, variants: vs, level: TARGET[id] });
  };

  /* ---------- Materials ---------- */
  // Oak: a knock with a body (f Hz) and a bite.
  const wood = (k, t, f, v, o) => {
    o = o || {};
    k.thump(t, { freq: f, punch: 1.7, decay: o.decay || 0.07, vol: v, pan: o.pan, verb: o.verb, wet: o.wet });
    k.click(t, { freq: Math.min(4200, f * 9), q: 2.5, vol: v * 0.45, decay: 0.012, pan: o.pan });
  };
  // Stone: a token set down on the board.
  const stone = (k, t, v, o) => {
    o = o || {};
    k.click(t, { freq: o.bite || 2400, q: 1.4, vol: v * 0.7, decay: 0.014, pan: o.pan });
    k.thump(t, { freq: o.f || 150, punch: 1.6, decay: o.decay || 0.055, vol: v * 0.55, pan: o.pan, verb: o.verb, wet: o.wet });
  };
  // A scrape across stone (a token pushed), its band sweeping.
  const scrape = (k, t, dur, v, lo, hi, o) => k.noise(t, dur, Object.assign({ filter: 'bandpass', freq: lo, to: hi, q: 1.2, vol: v, attack: Math.min(0.03, dur / 3), hold: true, release: dur * 0.5 }, o));
  // A fallen token's bounces: n knocks, each closer and softer.
  const tumble = (k, t, v, n, f, pan) => {
    let at = t, gap = 0.11;
    for (let i = 0; i < n; i++) { wood(k, at, f * (1 + 0.05 * i), v * Math.pow(0.58, i), { pan, decay: 0.05 }); at += gap; gap *= 0.62; }
  };
  // Small brass or iron clinks scattered over a span.
  const clinks = (k, t, n, span, v, lo, hi, r) => {
    r = r || R();
    for (let i = 0; i < n; i++) k.metal(t + r() * span, { freq: r.range(lo, hi), decay: 0.1 + r() * 0.1, vol: v * (0.5 + 0.5 * r()), pan: r.range(-0.4, 0.4) });
  };
  // A crackle: scattered clicks (a fire, plaster, ice).
  const crackle = (k, t, dur, n, v, lo, hi, r) => {
    r = r || R();
    for (let i = 0; i < n; i++) k.click(t + r() * dur, { freq: r.range(lo, hi), q: 3, decay: 0.006 + r() * 0.01, vol: v * (0.3 + 0.7 * r()), pan: r.range(-0.5, 0.5) });
  };
  // A pencil or pen stroke on paper.
  const stroke = (k, t, dur, v, o) => k.creak(t, dur, Object.assign({ freq: 3600, rate: 140, to: 90, q: 2, vol: v, attack: 0.01, release: 0.03 }, o));

  /* ---------- Notes ---------- */
  // A plucked string whose ring fades out by its end (no click when the buffer stops).
  const pl = (k, t, note, v, o) => {
    o = o || {};
    const f = hz(note), T = o.decay || 0.8;
    return k.pluck(f, t, Object.assign({ vol: v, decay: T, bright: 0.45, damp: Math.max(0.9, Math.min(0.9995, Math.pow(0.002, 1 / (f * T)))) }, o));
  };
  const tri = (k, t, note, dur, v, o) => k.tone(hz(note), t, dur, Object.assign({ type: 'triangle', vol: v }, o));
  const sine = (k, t, note, dur, v, o) => k.tone(hz(note), t, dur, Object.assign({ type: 'sine', vol: v }, o));
  const glass = (k, t, note, v, o) => k.bell(hz(note), t, Object.assign({ kind: 'glass', decay: 0.9, vol: v }, o));
  const hand = (k, t, note, v, o) => k.bell(hz(note), t, Object.assign({ kind: 'hand', decay: 1.1, vol: v }, o));
  const tine = (k, t, note, v, o) => k.bell(hz(note), t, Object.assign({ kind: 'box', decay: 0.7, vol: v }, o));
  // A muted brass voice: a saw under a low-pass, held.
  const brass = (k, t, note, dur, v, o) => k.tone(hz(note), t, dur, Object.assign({ type: 'sawtooth', vol: v, cutoff: 1300, attack: 0.025, hold: true, release: 0.08 }, o));
  // A marimba-like bar: a sine with a quick fourth-harmonic tick.
  const bar = (k, t, note, v, o) => { const f = hz(note); sine(k, t, f, 0.22, v, o); sine(k, t, f * 4, 0.04, v * 0.25, o); };
  // A long-case clock's strike.
  const strike = (k, t, note, v, o) => k.bell(hz(note), t, Object.assign({ kind: 'church', decay: 1.6, vol: v, verb: 'room', wet: 0.25 }, o));

  /* ================= Interface ================= */
  const UI = 'interface';
  add(UI, 'ui-hover', 'Pointing at a control', 'The pointer comes onto a button or a control takes the keyboard focus.', null, 0.08,
    'Barely there: so many hovers must never tire the ear.', {
      A: (k, t) => k.click(t, { freq: 2200, q: 2, decay: 0.01, vol: 0.06 }),
      B: (k, t) => sine(k, t, 'G6', 0.035, 0.022),
    });
  add(UI, 'ui-press', 'A button pressed', 'Any ordinary button or key is used: a tab, a page, a pick in a list.', 'tick', 0.1,
    'A: a brass key on a ledger desk. B: one soft plucked note.', {
      A: (k, t) => { k.click(t, { freq: 1800, q: 2, decay: 0.012, vol: 0.07 }); k.thump(t, { freq: 320, punch: 1.4, decay: 0.035, vol: 0.05 }); },
      B: (k, t) => pl(k, t, 'A5', 0.05, { decay: 0.25, bright: 0.3 }),
    });
  add(UI, 'ui-confirm', 'A choice made', 'Taking a reward, buying at the Trader, accepting a dialog, choosing a rest.', 'select', 0.3,
    'A: a rubber stamp on a catalogue card. B: two notes up a fifth.', {
      A: (k, t) => { k.thump(t, { freq: 130, punch: 2, decay: 0.08, vol: 0.12 }); k.paper(t, 0.04, { bright: 2600, vol: 0.06 }); k.click(t + 0.005, { freq: 1500, vol: 0.05 }); },
      B: (k, t) => { tri(k, t, 'E5', 0.1, 0.05); tri(k, t + 0.075, 'B5', 0.2, 0.05); },
    });
  add(UI, 'ui-back', 'Back', 'Back or Escape out of a page or dialog (the expedition picker’s Back, Title).', null, 0.2,
    'A: a card slid back into its drawer. B: two notes down a fourth.', {
      A: (k, t) => { k.paper(t, 0.07, { bright: 2000, vol: 0.06 }); wood(k, t + 0.07, 420, 0.05); },
      B: (k, t) => { tri(k, t, 'D5', 0.08, 0.045); tri(k, t + 0.07, 'A4', 0.13, 0.045); },
    });
  add(UI, 'ui-refuse', 'Refused', 'A control that cannot act now: a move that is not allowed, the field already full, a price you cannot pay.', 'tick', 0.22,
    'A: a dull double knock on the desk. B: a low muted buzz, twice.', {
      A: (k, t) => { wood(k, t, 140, 0.09, { decay: 0.05 }); wood(k, t + 0.09, 120, 0.08, { decay: 0.06 }); },
      B: (k, t) => { k.tone(98, t, 0.07, { type: 'square', cutoff: 420, vol: 0.06 }); k.tone(92, t + 0.1, 0.09, { type: 'square', cutoff: 380, vol: 0.06 }); },
    });
  add(UI, 'ui-tab', 'A tab switched', 'Switching between the map and the Army, or Army overview and Back to fight.', 'tick', 0.12,
    'A: a card-index divider flicked over. B: a hollow two-tone tap.', {
      A: (k, t) => { k.paper(t, 0.035, { bright: 4200, vol: 0.06 }); k.click(t + 0.03, { freq: 1300, vol: 0.04 }); },
      B: (k, t) => { bar(k, t, 'E5', 0.04); bar(k, t + 0.05, 'B5', 0.035); },
    });
  add(UI, 'ui-open', 'A dialog opens', 'How to play, Fight rules, a relic’s card, the menu, Settings, an expedition’s details.', null, 0.35,
    'A: a leather cover opened on its spine. B: a soft rising glide into a hand bell.', {
      A: (k, t) => { k.creak(t, 0.16, { freq: 650, rate: 70, to: 30, q: 6, vol: 0.05 }); k.paper(t + 0.06, 0.12, { bright: 2400, vol: 0.05 }); k.thump(t + 0.15, { freq: 110, decay: 0.08, vol: 0.06 }); },
      B: (k, t) => { sine(k, t, 'G4', 0.12, 0.03, { to: N('D5') }); hand(k, t + 0.1, 'D6', 0.03, { decay: 0.6 }); },
    });
  add(UI, 'ui-close', 'A dialog closes', 'Closing any dialog, page or card.', null, 0.25,
    'A: the cover laid shut. B: the glide falling back.', {
      A: (k, t) => { k.paper(t, 0.05, { bright: 1800, vol: 0.05 }); k.thump(t + 0.04, { freq: 95, punch: 2, decay: 0.1, vol: 0.09 }); },
      B: (k, t) => sine(k, t, 'D5', 0.14, 0.035, { to: N('G4') }),
    });
  add(UI, 'ui-page', 'A page turned', 'How to play: turning to another page (Rules, Tips, Fight rules’ sections).', null, 0.35,
    'A: one leaf turned. B: a quick riffle of three leaves.', {
      A: (k, t) => { k.paper(t, 0.24, { bright: 3200, vol: 0.09 }); k.click(t + 0.22, { freq: 900, vol: 0.03 }); },
      B: (k, t) => { [0, 0.06, 0.12].forEach((d, i) => k.paper(t + d, 0.07, { bright: 3800 + i * 300, vol: 0.06, seed: i })); },
    });
  add(UI, 'ui-card-flip', 'A card turned up', 'A draft or offer card turns face up: spoils, recruits, the Trader’s stock, the Reading Room’s shelf.', null, 0.6,
    'A: a stiff card snapped over. B: a card turned to a small glass chime.', {
      A: (k, t) => { k.paper(t, 0.05, { bright: 4500, vol: 0.07 }); k.click(t + 0.045, { freq: 2200, q: 2, vol: 0.06 }); },
      B: (k, t) => { k.paper(t, 0.04, { bright: 4000, vol: 0.04 }); glass(k, t + 0.035, 'E6', 0.025, { decay: 0.5 }); },
    });
  add(UI, 'ui-card-hover', 'A card leant towards', 'The pointer comes over an offered card and it tilts.', null, 0.12,
    'A: a card shifting on felt. B: a breath of a high tone.', {
      A: (k, t) => k.paper(t, 0.06, { bright: 5200, vol: 0.03 }),
      B: (k, t) => sine(k, t, 'D6', 0.09, 0.012, { attack: 0.03 }),
    });
  add(UI, 'ui-toggle', 'A setting switched', 'A switch in Settings turned on or off (opt.on; on by default here).', null, 0.15,
    'A: a brass toggle snapping over. B: a third up for on, down for off.', {
      A: (k, t, o) => { const on = o.on !== false; k.click(t, { freq: on ? 2100 : 1500, q: 3, decay: 0.01, vol: 0.07 }); k.metal(t + 0.012, { freq: on ? 1900 : 1500, decay: 0.05, vol: 0.02 }); },
      B: (k, t, o) => { const on = o.on !== false; tri(k, t, on ? 'C5' : 'E5', 0.05, 0.04); tri(k, t + 0.05, on ? 'E5' : 'C5', 0.08, 0.04); },
    });
  add(UI, 'ui-wheel-step', 'The wheel turns a stop', 'The expedition picker: the wheel moves on one expedition (arrows, a drag, a click).', 'tick', 0.1,
    'A: an oak wheel’s ratchet catching. B: a music-box tine.', {
      A: (k, t) => { k.click(t, { freq: 1400, q: 4, decay: 0.01, vol: 0.08 }); k.thump(t, { freq: 420, punch: 1.3, decay: 0.03, vol: 0.04 }); },
      B: (k, t) => tine(k, t, 'C6', 0.03, { decay: 0.3 }),
    });
  add(UI, 'ui-wheel-settle', 'The wheel settles', 'The wheel comes to rest on an expedition and its name is shown.', null, 0.8,
    'A: the ratchet slowing to a stop on a heavy hub. B: one hand bell in the room.', {
      A: (k, t) => { [0, 0.07, 0.16].forEach((d, i) => k.click(t + d, { freq: 1300 - i * 120, q: 4, decay: 0.01, vol: 0.06 - i * 0.012 })); k.thump(t + 0.2, { freq: 85, decay: 0.15, vol: 0.12 }); },
      B: (k, t) => hand(k, t, 'E5', 0.04, { decay: 0.7, verb: 'room', wet: 0.2 }),
    });
  add(UI, 'ui-set-out', 'Set out', 'Set out is pressed on an expedition: the descent begins.', 'select', 2.6,
    'A: the archive’s door unbolted and swung open. B: a deep bell, once, far down.', {
      A: (k, t) => { k.metal(t, { freq: 300, decay: 0.25, vol: 0.12 }); k.click(t, { freq: 900, vol: 0.1 }); k.creak(t + 0.12, 0.6, { freq: 380, rate: 45, to: 14, q: 7, vol: 0.12, verb: 'hall', wet: 0.2 }); k.thump(t + 0.72, { freq: 55, decay: 0.4, vol: 0.25, verb: 'hall', wet: 0.25 }); },
      B: (k, t) => k.bell(N('A2'), t, { kind: 'church', decay: 1.4, vol: 0.13, verb: 'hall', wet: 0.3 }),
    });
  add(UI, 'ui-continue', 'A descent resumed', 'Continue on the title: the saved descent opens where it was left.', null, 0.6,
    'A: a book opened at its ribbon. B: two hand bells, a sixth apart.', {
      A: (k, t) => { k.thump(t, { freq: 120, decay: 0.07, vol: 0.08 }); k.paper(t + 0.04, 0.16, { bright: 2600, vol: 0.06 }); },
      B: (k, t) => { hand(k, t, 'C5', 0.03, { decay: 0.5 }); hand(k, t + 0.12, 'A5', 0.03, { decay: 0.45 }); },
    });
  add(UI, 'ui-tooltip', 'A tooltip shown', 'A tip appears: holding or pointing at a piece, a rule, a relic.', null, 0.06,
    'The quietest sound of all: the tip is read, not heard.', {
      A: (k, t) => k.paper(t, 0.025, { bright: 5000, vol: 0.025 }),
      B: (k, t) => sine(k, t, 'C7', 0.03, 0.008),
    });

  /* ================= The map ================= */
  const MAP = 'map';
  add(MAP, 'map-step', 'Travelling', 'The marker travels the path to the chosen room.', 'tick', 0.5,
    'A: two footsteps on flagstones. B: a pen drawing the path on the plan.', {
      A: (k, t) => { [0, 0.22].forEach((d, i) => { k.noise(t + d, 0.06, { filter: 'lowpass', freq: 650, vol: 0.07 }); k.thump(t + d, { freq: 85, decay: 0.06, vol: 0.09, pan: i ? 0.12 : -0.12 }); }); },
      B: (k, t) => stroke(k, t, 0.28, 0.07, { freq: 3300 }),
    });
  add(MAP, 'map-fight', 'Into a fight', 'Entering an ordinary fight’s room.', 'select', 0.6,
    'A: a blade drawn from its scabbard. B: two low drum beats.', {
      A: (k, t) => { k.noise(t, 0.3, { filter: 'bandpass', freq: 1800, to: 5200, q: 3, vol: 0.06, attack: 0.04, hold: true, release: 0.12 }); k.metal(t + 0.28, { freq: 1100, decay: 0.25, vol: 0.04 }); },
      B: (k, t) => { k.thump(t, { freq: 70, decay: 0.2, vol: 0.2, verb: 'room', wet: 0.2 }); k.thump(t + 0.26, { freq: 62, decay: 0.3, vol: 0.22, verb: 'room', wet: 0.2 }); },
    });
  add(MAP, 'map-elite', 'Into an elite’s room', 'Entering an elite fight’s room.', 'select', 1.3,
    'A: a chain drawn through an iron ring. B: two low brass notes, a tritone apart.', {
      A: (k, t) => { const r = R(); for (let i = 0; i < 7; i++) k.metal(t + i * 0.055 + r() * 0.02, { freq: r.range(700, 1300), decay: 0.12, vol: 0.05 }); k.thump(t + 0.42, { freq: 60, decay: 0.3, vol: 0.18 }); },
      B: (k, t) => { brass(k, t, 'D3', 0.3, 0.06); brass(k, t + 0.28, 'G#2', 0.5, 0.07, { verb: 'room', wet: 0.2 }); },
    });
  add(MAP, 'map-master', 'Into a master’s room', 'Entering the floor’s master’s room.', 'select', 2.9,
    'A: a great iron door dragged open, and the boom of it. B: a deep church bell in the hall.', {
      A: (k, t) => { k.creak(t, 0.9, { freq: 260, rate: 28, to: 10, q: 8, vol: 0.14 }); k.noise(t, 0.9, { filter: 'lowpass', freq: 300, vol: 0.06, attack: 0.2, hold: true, release: 0.3 }); k.thump(t + 0.9, { freq: 42, decay: 0.9, vol: 0.32, verb: 'hall', wet: 0.3 }); k.metal(t + 0.9, { freq: 220, decay: 0.5, vol: 0.06 }); },
      B: (k, t) => k.bell(N('C2'), t, { kind: 'church', decay: 2, vol: 0.2, verb: 'hall', wet: 0.35 }),
    });
  add(MAP, 'map-shop', 'Into the Trader’s', 'Entering the Trader’s room.', 'select', 0.8,
    'A: the shop door’s bell on its spring. B: a handful of coins set down.', {
      A: (k, t) => { hand(k, t, 'G6', 0.03, { decay: 0.6 }); hand(k, t + 0.07, 'A6', 0.025, { decay: 0.5 }); hand(k, t + 0.15, 'G6', 0.018, { decay: 0.4 }); },
      B: (k, t) => clinks(k, t, 6, 0.3, 0.04, 2200, 3600),
    });
  add(MAP, 'map-camp', 'Into a rest', 'Entering a Rest site.', 'select', 1.1,
    'A: a fire catching in a grate. B: a warm low chord strummed.', {
      A: (k, t) => { k.noise(t, 0.9, { filter: 'lowpass', freq: 900, vol: 0.05, attack: 0.15, hold: true, release: 0.4 }); crackle(k, t, 0.9, 16, 0.07, 1200, 3600); },
      B: (k, t) => ['C3', 'G3', 'Eb4', 'G4'].forEach((n, i) => pl(k, t + i * 0.05, n, 0.07, { decay: 1, bright: 0.3 })),
    });
  add(MAP, 'map-reading', 'Into a Reading Room', 'Entering a Reading Room.', 'select', 1.2,
    'A: a heavy tome set on a lectern and opened. B: two glass chimes that do not agree.', {
      A: (k, t) => { k.thump(t, { freq: 95, decay: 0.15, vol: 0.16 }); k.creak(t + 0.12, 0.25, { freq: 500, rate: 50, to: 20, q: 6, vol: 0.05 }); k.paper(t + 0.3, 0.3, { bright: 2400, vol: 0.07 }); },
      B: (k, t) => { glass(k, t, 'A5', 0.03, { decay: 1, verb: 'room', wet: 0.2 }); glass(k, t + 0.02, 'Bb5', 0.025, { decay: 1 }); },
    });
  add(MAP, 'map-event', 'Into an event', 'Entering an event’s room (something waits there).', 'select', 0.9,
    'A: a match struck and a candle taking. B: a questioning tritone.', {
      A: (k, t) => { k.noise(t, 0.12, { filter: 'bandpass', freq: 2600, to: 4200, q: 2, vol: 0.08 }); k.noise(t + 0.1, 0.6, { filter: 'lowpass', freq: 500, vol: 0.05, attack: 0.08, hold: true, release: 0.3 }); },
      B: (k, t) => { tri(k, t, 'B4', 0.16, 0.045); tri(k, t + 0.16, 'F5', 0.45, 0.04, { vib: { rate: 5, depth: 12, delay: 0.15 } }); },
    });
  add(MAP, 'map-recruit', 'Into a recruit’s room', 'Entering a room where a soldier waits to join.', 'select', 0.6,
    'A: boots stamped and a heel click. B: a short call up a fourth.', {
      A: (k, t) => { k.thump(t, { freq: 80, decay: 0.08, vol: 0.12 }); k.thump(t + 0.13, { freq: 75, decay: 0.08, vol: 0.12 }); k.click(t + 0.24, { freq: 2000, q: 3, vol: 0.08 }); },
      B: (k, t) => { brass(k, t, 'G4', 0.12, 0.03, { cutoff: 1800 }); brass(k, t + 0.13, 'C5', 0.3, 0.032, { cutoff: 1800 }); },
    });
  add(MAP, 'map-stair', 'Down the stair', 'Taking the stair down to the next floor.', null, 2.9,
    'A: footsteps going down stone stairs, the echo deepening. B: a falling minor arpeggio into the dark.', {
      A: (k, t) => { for (let i = 0; i < 6; i++) { const d = i * 0.24; k.noise(t + d, 0.05, { filter: 'lowpass', freq: 620 - i * 50, vol: 0.06 }); k.thump(t + d, { freq: 90 - i * 6, decay: 0.07, vol: 0.1 - i * 0.008, verb: 'hall', wet: 0.1 + i * 0.06, pan: i % 2 ? 0.1 : -0.1 }); } },
      B: (k, t) => ['G4', 'Eb4', 'C4', 'G3', 'Eb3', 'C3'].forEach((n, i) => pl(k, t + i * 0.14, n, 0.08, { decay: 0.9, bright: 0.35, verb: 'hall', wet: 0.15 + i * 0.03 })),
    });
  add(MAP, 'map-locked', 'A room out of reach', 'Choosing a room that cannot be reached from here.', null, 0.25,
    'A: a padlock rattled. B: a muted, stopped string.', {
      A: (k, t) => { k.metal(t, { freq: 1250, decay: 0.07, vol: 0.05 }); k.metal(t + 0.07, { freq: 1180, decay: 0.08, vol: 0.045 }); k.click(t + 0.07, { freq: 2500, vol: 0.03 }); },
      B: (k, t) => pl(k, t, 'A2', 0.12, { decay: 0.2, bright: 0.1 }),
    });

  /* ================= Arrange and deploy ================= */
  const AR = 'arrange';
  add(AR, 'arr-pick', 'A piece taken up', 'Arrange or placement: choosing a piece to move (from the lineup, the bench or your rows).', 'tick', 0.12,
    'A: a token lifted off stone. B: a short plucked note, upwards.', {
      A: (k, t) => { scrape(k, t, 0.04, 0.05, 1200, 2200); k.click(t + 0.03, { freq: 2600, vol: 0.04 }); },
      B: (k, t) => pl(k, t, 'E5', 0.05, { decay: 0.22, bright: 0.35 }),
    });
  add(AR, 'arr-place', 'A piece set down', 'Arrange or placement: a piece put on a square, into the lineup or onto the bench.', 'move', 0.15,
    'A: a token set down on stone. B: the note again, a fourth lower.', {
      A: (k, t) => stone(k, t, 0.16),
      B: (k, t) => pl(k, t, 'B4', 0.07, { decay: 0.3, bright: 0.35 }),
    });
  add(AR, 'arr-swap', 'Two traded in the lineup', 'Arrange: a reserve takes a fielded piece’s place, or two pieces trade places in the lineup.', 'move', 0.25,
    'A: two knocks with a slide between. B: two plucks a third apart, crossing.', {
      A: (k, t) => { wood(k, t, 260, 0.08, { pan: -0.2 }); scrape(k, t + 0.03, 0.07, 0.03, 900, 1500); wood(k, t + 0.11, 310, 0.08, { pan: 0.2 }); },
      B: (k, t) => { pl(k, t, 'G4', 0.06, { decay: 0.25, pan: -0.2 }); pl(k, t + 0.08, 'B4', 0.06, { decay: 0.3, pan: 0.2 }); },
    });
  add(AR, 'arr-shuffle', 'Shuffle', 'Shuffle: the pieces on your rows drawn into a new arrangement.', 'move', 0.6,
    'A: a tray of wooden tokens shaken and set down. B: a harp riffle in the key.', {
      A: (k, t) => { const r = R(); for (let i = 0; i < 14; i++) wood(k, t + r() * 0.38, r.range(220, 420), 0.035 + r() * 0.03, { pan: r.range(-0.4, 0.4), decay: 0.03 }); stone(k, t + 0.45, 0.12); },
      B: (k, t) => { const r = R(); for (let i = 0; i < 7; i++) pl(k, t + i * 0.045, Lab.hz(Lab.deg(64, 'minor', Math.floor(r() * 8))), 0.045, { decay: 0.4, pan: r.range(-0.3, 0.3) }); },
    });
  add(AR, 'arr-mask-on', 'A disguise put on', 'Placement: the Plaster Mask gives a piece a false face.', 'select', 0.4,
    'A: wet plaster pressed on, a puff of dust. B: a note that slides a semitone down, false.', {
      A: (k, t) => { k.thump(t, { freq: 140, punch: 1.3, decay: 0.06, vol: 0.09 }); k.noise(t + 0.02, 0.22, { filter: 'lowpass', freq: 1500, vol: 0.05, attack: 0.02, hold: true, release: 0.18 }); },
      B: (k, t) => sine(k, t, 'E5', 0.3, 0.04, { to: N('D#5'), glide: 0.2, vib: { rate: 6, depth: 10, delay: 0.1 } }),
    });
  add(AR, 'arr-mask-off', 'A disguise taken off', 'Placement: a piece’s disguise removed.', 'select', 0.3,
    'A: dry plaster lifted away. B: the slide back up.', {
      A: (k, t) => { k.noise(t, 0.09, { filter: 'highpass', freq: 1800, vol: 0.05 }); k.click(t + 0.07, { freq: 1700, vol: 0.05 }); },
      B: (k, t) => sine(k, t, 'D#5', 0.22, 0.04, { to: N('E5'), glide: 0.12 }),
    });
  add(AR, 'arr-lock', 'The lineup locked', 'Arrange: the lineup is locked and placement on the board opens.', 'select', 0.5,
    'A: a brass hasp closed on a box. B: a small plucked cadence, home.', {
      A: (k, t) => { k.metal(t, { freq: 700, decay: 0.18, vol: 0.07 }); k.click(t + 0.05, { freq: 1600, vol: 0.07 }); k.thump(t + 0.05, { freq: 180, decay: 0.06, vol: 0.08 }); },
      B: (k, t) => { ['B3', 'D#4', 'F#4'].forEach(n => pl(k, t, n, 0.04, { decay: 0.3 })); ['E3', 'B3', 'E4', 'G4'].forEach(n => pl(k, t + 0.16, n, 0.045, { decay: 0.4 })); },
    });
  add(AR, 'arr-deploy-swap', 'Two traded on the board', 'Placement: two of your pieces on your rows trade squares.', 'move', 0.3,
    'A: stone slid against stone. B: two marimba bars.', {
      A: (k, t) => { scrape(k, t, 0.14, 0.06, 500, 900, { filter: 'lowpass' }); stone(k, t + 0.13, 0.1, { f: 170 }); },
      B: (k, t) => { bar(k, t, 'A4', 0.05); bar(k, t + 0.09, 'C5', 0.05); },
    });
  add(AR, 'arr-begin', 'The horrors take their places', 'Start: the fight begins and the horrors file onto their rows.', null, 1.6,
    'A: many soft feet shuffling into place, then a low gong. B: a dark swell under one deep bell.', {
      A: (k, t) => { const r = R(); for (let i = 0; i < 9; i++) { const d = r() * 0.8; k.noise(t + d, 0.08, { filter: 'lowpass', freq: 380, vol: 0.05 }); k.thump(t + d, { freq: r.range(60, 90), decay: 0.07, vol: 0.06, pan: r.range(-0.6, 0.6) }); } k.bell(N('D2'), t + 0.9, { kind: 'church', decay: 1.2, vol: 0.12, verb: 'room', wet: 0.25 }); },
      B: (k, t) => { k.pad([N('D2'), N('A2'), N('Eb3')], t, 1.3, { cutoff: 700, attack: 0.6, release: 0.5, vol: 0.09 }); k.bell(N('D3'), t + 0.55, { kind: 'church', decay: 1.1, vol: 0.09 }); },
    });

  /* ================= The board ================= */
  const BD = 'board';
  add(BD, 'brd-select', 'A piece chosen', 'Choosing one of your pieces on the board (click, tap or the keys).', 'tick', 0.08,
    'A: a fingertip on an oak token. B: a small bright tink.', {
      A: (k, t) => { k.click(t, { freq: 1600, q: 2.5, decay: 0.01, vol: 0.07 }); k.thump(t, { freq: 360, punch: 1.3, decay: 0.025, vol: 0.04 }); },
      B: (k, t) => sine(k, t, 'C6', 0.05, 0.025),
    });
  add(BD, 'brd-deselect', 'A piece put back', 'The chosen piece let go unmoved (chosen again, or Escape).', null, 0.07,
    'A: a lighter, lower tap. B: the tink, a step down.', {
      A: (k, t) => k.click(t, { freq: 900, q: 2.5, decay: 0.01, vol: 0.05 }),
      B: (k, t) => sine(k, t, 'Bb5', 0.045, 0.02, { to: N('A5') }),
    });
  add(BD, 'brd-step-light', 'A light piece steps', 'One of your 1s, 2s or 3s steps one square (opt.rank 1 to 4 lifts it a little).', 'move', 0.2,
    'A: a small token tapped onto stone. B: a soft high pluck.', {
      A: (k, t, o) => { const r = o.rank || 2; stone(k, t, 0.15, { f: 230 - r * 15, bite: 2800, decay: 0.04 }); },
      B: (k, t, o) => pl(k, t, Lab.hz(Lab.deg(76, 'minor', (o.rank || 2) - 1)), 0.06, { decay: 0.25, bright: 0.3 }),
    });
  add(BD, 'brd-step-heavy', 'A heavy piece steps', 'One of your 5s, 6s or 7s steps one square (a 4 takes the light step or this, as picked).', 'move', 0.3,
    'A: a heavy stone token pushed and set. B: a low pluck with a thud.', {
      A: (k, t) => { scrape(k, t, 0.09, 0.05, 300, 600, { filter: 'lowpass' }); stone(k, t + 0.08, 0.2, { f: 95, bite: 1700, decay: 0.12 }); },
      B: (k, t) => { pl(k, t, 'E3', 0.1, { decay: 0.35, bright: 0.25 }); k.thump(t, { freq: 70, decay: 0.1, vol: 0.1 }); },
    });
  add(BD, 'brd-run', 'A scout runs', 'Your runner (rank 2) runs several squares in a straight line (opt.n squares, default 4).', 'move', 0.6,
    'A: a quick slide across the stones, tapping each joint, then a landing. B: a quick run of plucks up the scale.', {
      A: (k, t, o) => { const n = Math.max(2, o.n || 4), d = 0.055; scrape(k, t, n * d, 0.04, 800, 2000); for (let i = 1; i < n; i++) k.click(t + i * d, { freq: 1800 + i * 80, decay: 0.006, vol: 0.03 }); stone(k, t + n * d, 0.15, { decay: 0.04 }); },
      B: (k, t, o) => { const n = Math.max(2, o.n || 4); for (let i = 0; i <= n; i++) pl(k, t + i * 0.05, Lab.hz(Lab.deg(64, 'minor', i)), 0.045, { decay: 0.25 }); },
    });
  add(BD, 'brd-horror-step', 'A horror moves', 'One of the horrors steps or runs (their move).', 'move', 0.35,
    'A: something soft dragged a square. B: two low tones beating against each other. C: a dry rattle of chitin.', {
      A: (k, t) => { k.noise(t, 0.2, { filter: 'bandpass', freq: 300, to: 520, q: 2, vol: 0.09, attack: 0.04, hold: true, release: 0.1 }); sine(k, t + 0.04, 150, 0.16, 0.06, { to: 100 }); },
      B: (k, t) => { sine(k, t, 147, 0.26, 0.09, { to: 131, attack: 0.03 }); sine(k, t, 152, 0.26, 0.07, { to: 128, attack: 0.03 }); },
      C: (k, t) => k.creak(t, 0.16, { freq: 2300, rate: 90, to: 40, q: 4, vol: 0.12 }),
    });
  add(BD, 'brd-your-turn', 'Your turn', 'Your turn begins after the horrors have moved.', null, 0.6,
    'A: the brass hand of a clock moving on. B: a soft hand bell.', {
      A: (k, t) => { k.metal(t, { freq: 1250, decay: 0.12, vol: 0.03 }); k.click(t, { freq: 2600, vol: 0.04 }); },
      B: (k, t) => hand(k, t, 'G5', 0.025, { decay: 0.5 }),
    });
  add(BD, 'brd-their-turn', 'The horrors’ turn', 'The horrors’ turn begins.', null, 1.3,
    'A: a far knock on a wooden door. B: a low minor second, brief.', {
      A: (k, t) => k.thump(t, { freq: 75, punch: 1.8, decay: 0.12, vol: 0.12, verb: 'hall', wet: 0.3 }),
      B: (k, t) => { sine(k, t, 'C3', 0.4, 0.06, { attack: 0.05 }); sine(k, t, 'Db3', 0.4, 0.05, { attack: 0.05 }); },
    });
  add(BD, 'brd-thinking', 'The horrors weigh their move', 'A long thought: the still hourglass stands beside the turn (repeat each second it lasts).', null, 1.1,
    'A: sand running through a glass. B: a slow tick and tock.', {
      A: (k, t) => { const r = R(); k.noise(t, 1, { filter: 'highpass', freq: 4200, vol: 0.012, attack: 0.25, hold: true, release: 0.3 }); for (let i = 0; i < 18; i++) k.click(t + 0.1 + r() * 0.8, { freq: r.range(3500, 5000), decay: 0.004, vol: 0.01 }); },
      B: (k, t) => { wood(k, t, 900, 0.035, { decay: 0.03, verb: 'room', wet: 0.2 }); wood(k, t + 0.5, 700, 0.03, { decay: 0.03, verb: 'room', wet: 0.2 }); },
    });
  add(BD, 'brd-end-turn', 'End turn', 'End turn (F): your turn given up before its second action.', 'select', 0.4,
    'A: a pen laid down and rolling to a stop. B: two notes falling a fourth.', {
      A: (k, t) => { k.click(t, { freq: 1500, vol: 0.06 }); [0.05, 0.09, 0.12, 0.14].forEach((d, i) => k.click(t + d, { freq: 1300, decay: 0.006, vol: 0.03 - i * 0.006 })); },
      B: (k, t) => { tri(k, t, 'E5', 0.08, 0.04); tri(k, t + 0.08, 'B4', 0.16, 0.04); },
    });
  add(BD, 'brd-extra', 'An extra action', 'An extra action is given (a Step, a Move, a Strike, an Advance…).', 'extra', 0.5,
    'A: a brass token dropped on the table, bouncing. B: a quick rising triad on plucked strings.', {
      A: (k, t) => { [0, 0.11, 0.18, 0.22].forEach((d, i) => k.metal(t + d, { freq: 1500, decay: 0.18 - i * 0.03, vol: 0.05 * Math.pow(0.6, i) })); },
      B: (k, t) => ['E4', 'G4', 'B4', 'E5'].forEach((n, i) => pl(k, t + i * 0.05, n, 0.05, { decay: 0.35 })),
    });
  add(BD, 'brd-exploit', 'A free step offered', 'Exploitation: after beating a face-up horror, another piece may step one square.', null, 0.45,
    'A: two quick taps, “go”. B: an open fifth on glass.', {
      A: (k, t) => { wood(k, t, 520, 0.06); wood(k, t + 0.08, 620, 0.07); },
      B: (k, t) => { glass(k, t, 'D5', 0.025, { decay: 0.5 }); glass(k, t, 'A5', 0.02, { decay: 0.5 }); },
    });
  add(BD, 'brd-decline', 'Declined', 'Decline (Z): a free step or the Manuscript’s move passed up.', 'decline', 0.3,
    'A: a paper set aside on the desk. B: one low note, falling.', {
      A: (k, t) => k.paper(t, 0.12, { bright: 1700, vol: 0.06 }),
      B: (k, t) => tri(k, t, 'A4', 0.2, 0.045, { to: N('G4') }),
    });
  add(BD, 'brd-swap', 'A tactical swap', 'Tactical swap (C): two of your movers side by side trade squares in plain view.', 'swap', 0.35,
    'A: two tokens slid past each other, left and right. B: two plucks crossing, high to low, low to high.', {
      A: (k, t) => { scrape(k, t, 0.12, 0.04, 900, 1500, { pan: -0.35 }); scrape(k, t + 0.02, 0.12, 0.04, 1500, 900, { pan: 0.35 }); stone(k, t + 0.14, 0.1, { pan: -0.3 }); stone(k, t + 0.16, 0.1, { pan: 0.3 }); },
      B: (k, t) => { pl(k, t, 'B4', 0.05, { decay: 0.3, pan: -0.3 }); pl(k, t, 'E4', 0.05, { decay: 0.3, pan: 0.3 }); pl(k, t + 0.11, 'E4', 0.05, { decay: 0.3, pan: -0.3 }); pl(k, t + 0.11, 'B4', 0.05, { decay: 0.3, pan: 0.3 }); },
    });
  add(BD, 'brd-route', 'A step of a route', 'Interaction: one step along a planned route (only when asked).', 'tick', 0.08,
    'A: a pencil dot on the plan. B: a soft short tone.', {
      A: (k, t) => { k.click(t, { freq: 3800, q: 3, decay: 0.006, vol: 0.05 }); k.paper(t, 0.02, { bright: 4500, vol: 0.02 }); },
      B: (k, t) => sine(k, t, 'A5', 0.05, 0.02),
    });

  /* ================= The clash ================= */
  const CL = 'clash';
  add(CL, 'clash-begin', 'Contact', 'An attack: the two pieces meet and turn face up (the white contact frame).', 'select', 0.25,
    'A: two tokens clacked together. B: a short dissonant brass stab.', {
      A: (k, t) => { wood(k, t, 280, 0.14); k.click(t, { freq: 1800, q: 1.5, decay: 0.015, vol: 0.1 }); k.paper(t + 0.02, 0.04, { bright: 3500, vol: 0.04 }); },
      B: (k, t) => ['C4', 'C#4', 'G4'].forEach(n => brass(k, t, n, 0.14, 0.04, { cutoff: 1600 })),
    });
  add(CL, 'clash-win', 'Your piece wins', 'Your piece wins its attack or defence: the horror falls.', 'win', 0.7,
    'A: the horror’s token knocked off the board, tumbling. B: a firm rise of a fourth on brass, over a thud.', {
      A: (k, t) => { wood(k, t, 300, 0.16); k.thump(t + 0.04, { freq: 90, decay: 0.12, vol: 0.12 }); tumble(k, t + 0.14, 0.1, 4, 240, 0.25); },
      B: (k, t) => { k.thump(t, { freq: 80, decay: 0.12, vol: 0.14 }); brass(k, t, 'B3', 0.12, 0.05, { cutoff: 1700 }); brass(k, t + 0.1, 'E4', 0.35, 0.06, { cutoff: 1900 }); },
    });
  add(CL, 'clash-lose', 'Your piece falls', 'Your piece loses its attack or defence and falls.', 'lose', 0.8,
    'A: a token cracked, crumbling. B: a muted fall of a minor third, low.', {
      A: (k, t) => { k.noise(t, 0.08, { filter: 'bandpass', freq: 1200, q: 1, vol: 0.12 }); k.thump(t, { freq: 70, decay: 0.3, vol: 0.2 }); crackle(k, t + 0.06, 0.35, 8, 0.06, 1200, 2600); },
      B: (k, t) => { k.thump(t, { freq: 60, decay: 0.2, vol: 0.14 }); brass(k, t, 'G3', 0.15, 0.05, { cutoff: 900 }); brass(k, t + 0.14, 'E3', 0.45, 0.06, { cutoff: 700, to: N('D#3') }); },
    });
  add(CL, 'clash-tie', 'Both fall', 'Equal ranks: both pieces fall.', 'trade', 0.8,
    'A: one clack and two tumbles, left and right. B: one note split in two, both bending down.', {
      A: (k, t) => { wood(k, t, 280, 0.16); tumble(k, t + 0.1, 0.08, 3, 230, -0.45); tumble(k, t + 0.13, 0.08, 3, 260, 0.45); },
      B: (k, t) => { tri(k, t, 'E4', 0.55, 0.06, { to: N('C4'), pan: -0.4 }); tri(k, t, 'E4', 0.55, 0.06, { to: N('C#4'), pan: 0.4, detune: 6 }); k.thump(t, { freq: 75, decay: 0.15, vol: 0.12 }); },
    });
  add(CL, 'clash-trap', 'A trap springs', 'A trap (a Counterfeit, or one of yours) destroys the piece that attacked it.', 'boom', 1.2,
    'A: an iron jaw snapping shut, a heavy fall and dust. B: a dull concussion and a rumble.', {
      A: (k, t) => { k.metal(t, { freq: 520, decay: 0.25, vol: 0.12 }); k.click(t, { freq: 2200, q: 1, vol: 0.14 }); k.thump(t + 0.03, { freq: 48, decay: 0.5, vol: 0.32 }); k.noise(t + 0.05, 0.6, { filter: 'lowpass', freq: 700, vol: 0.08, attack: 0.02, release: 0.4 }); },
      B: (k, t) => { k.thump(t, { freq: 38, punch: 3, decay: 0.8, vol: 0.38 }); k.noise(t, 0.9, { filter: 'lowpass', freq: 260, vol: 0.16, attack: 0.01 }); },
    });
  add(CL, 'clash-clear-trap', 'A trap cleared', 'Your 3 attacks a trap and clears it.', 'win', 0.6,
    'A: a spring sprung safely, a small iron twang. B: a wire snipped and a small rising tone.', {
      A: (k, t) => { k.click(t, { freq: 2400, vol: 0.08 }); sine(k, t + 0.01, 340, 0.35, 0.07, { vib: { rate: 22, depth: 60, delay: 0.01 }, to: 300 }); k.metal(t, { freq: 900, decay: 0.2, vol: 0.04 }); },
      B: (k, t) => { k.click(t, { freq: 3200, q: 4, vol: 0.08 }); k.click(t + 0.05, { freq: 3000, q: 4, vol: 0.07 }); tri(k, t + 0.08, 'A4', 0.3, 0.04, { to: N('E5'), glide: 0.12 }); },
    });
  add(CL, 'clash-assassin', 'The 1 strikes down the 7', 'Assassination: your 1 attacks the horrors’ 7 and destroys it (or theirs yours).', 'feat-assassin', 1.4,
    'A: a blade’s whisper, a pause, a great weight falling. B: a thin glissando down to a deep bell.', {
      A: (k, t) => { k.noise(t, 0.16, { filter: 'bandpass', freq: 3000, to: 6500, q: 3, vol: 0.08 }); k.thump(t + 0.24, { freq: 45, decay: 0.7, vol: 0.34, verb: 'room', wet: 0.2 }); tumble(k, t + 0.32, 0.12, 3, 140, 0); },
      B: (k, t) => { sine(k, t, 'E6', 0.35, 0.025, { to: N('E5') }); k.bell(N('E2'), t + 0.3, { kind: 'church', decay: 1, vol: 0.16, verb: 'room', wet: 0.25 }); },
    });
  add(CL, 'clash-martyr', 'The martyr takes its killer', 'Your martyr (rank 1) falls and takes the horror that destroyed it with it.', 'trade', 1.2,
    'A: a crack, a second crack, a low rumble. B: a brief falling choir.', {
      A: (k, t) => { k.thump(t, { freq: 70, decay: 0.25, vol: 0.2 }); k.noise(t, 0.05, { filter: 'bandpass', freq: 1500, vol: 0.1 }); k.thump(t + 0.28, { freq: 55, decay: 0.4, vol: 0.24 }); k.noise(t + 0.28, 0.5, { filter: 'lowpass', freq: 300, vol: 0.08 }); },
      B: (k, t) => { k.choir([N('E4'), N('G4'), N('B4')], t, 0.9, { vowel: 'o', attack: 0.08, release: 0.5, vol: 0.12 }); k.thump(t + 0.1, { freq: 60, decay: 0.3, vol: 0.12 }); },
    });
  add(CL, 'clash-seer', 'The seer draws back', 'Your seer (rank 2) draws back from a losing attack (or a rule makes any attack draw back).', null, 0.6,
    'A: a quick slide back and a soft landing. B: a bell played backwards.', {
      A: (k, t) => { scrape(k, t, 0.14, 0.05, 2000, 800); stone(k, t + 0.14, 0.1); },
      B: (k, t) => { sine(k, t, 'B5', 0.35, 0.035, { attack: 0.3, hold: true, release: 0.02 }); sine(k, t, 'F#6', 0.35, 0.015, { attack: 0.3, hold: true, release: 0.02 }); },
    });
  add(CL, 'clash-support', 'A supported attack', 'Your attack is supported (a friend beside the horror): it fights a rank higher.', 'support', 0.4,
    'A: two clacks together, the second harder. B: a plucked fifth and its octave.', {
      A: (k, t) => { wood(k, t, 260, 0.08, { pan: -0.25 }); wood(k, t + 0.035, 300, 0.12, { pan: 0.15 }); },
      B: (k, t) => ['E4', 'B4', 'E5'].forEach((n, i) => pl(k, t + i * 0.02, n, 0.05, { decay: 0.35 })),
    });
  add(CL, 'clash-backstab', 'A blow from behind', 'Backstab: an attack from behind fights two ranks higher.', null, 0.45,
    'A: a knife slipped in, a thud. B: a minor-second stab that falls.', {
      A: (k, t) => { k.noise(t, 0.06, { filter: 'highpass', freq: 3800, vol: 0.07 }); k.thump(t + 0.05, { freq: 110, decay: 0.1, vol: 0.18 }); },
      B: (k, t) => { sine(k, t, 'F5', 0.3, 0.04, { to: N('C5') }); sine(k, t, 'F#5', 0.3, 0.035, { to: N('C#5') }); },
    });
  add(CL, 'clash-rank-up', 'A rank steps up', 'In the clash, a rule lifts a rank one step (opt.n: the step, 1, 2, 3…).', 'rank-up', 0.2,
    'A: a ratchet catching, higher each step. B: a pluck climbing the scale.', {
      A: (k, t, o) => { const n = o.n || 1; k.click(t, { freq: 1200 + 220 * n, q: 5, decay: 0.01, vol: 0.06 }); k.metal(t, { freq: 900 + 150 * n, decay: 0.06, vol: 0.015 }); },
      B: (k, t, o) => pl(k, t, Lab.hz(Lab.deg(71, 'minor', (o.n || 1))), 0.045, { decay: 0.2 }),
    });
  add(CL, 'clash-rank-down', 'A rank steps down', 'In the clash, a rule lowers a rank one step.', 'rank-down', 0.25,
    'A: the ratchet slipping a notch. B: a pluck bent down.', {
      A: (k, t) => { k.click(t, { freq: 1100, q: 5, decay: 0.01, vol: 0.05 }); k.click(t + 0.04, { freq: 800, q: 5, decay: 0.012, vol: 0.05 }); },
      B: (k, t) => tri(k, t, 'G4', 0.18, 0.04, { to: N('D4') }),
    });
  add(CL, 'clash-upset', 'An upset', 'A lower rank of yours beats a higher one.', 'upset', 0.7,
    'A: a clatter and a high ring of stone, the surprise of it. B: a brass stab that rises, ringing a bell.', {
      A: (k, t) => { wood(k, t, 340, 0.12); tumble(k, t + 0.06, 0.08, 3, 300, -0.2); k.bell(N('E6'), t + 0.05, { kind: 'glass', decay: 0.6, vol: 0.03 }); },
      B: (k, t) => { brass(k, t, 'E4', 0.08, 0.05, { cutoff: 2000 }); brass(k, t + 0.07, 'B4', 0.22, 0.06, { cutoff: 2200, to: N('C#5'), glide: 0.18 }); hand(k, t + 0.08, 'E6', 0.02, { decay: 0.5 }); },
    });
  add(CL, 'clash-volume', 'The Volume taken', 'Your piece takes the horrors’ Volume: the fight is won.', 'win', 3,
    'A: a great book slammed shut, pages flying. B: a bright swell to a major chord, and bells.', {
      A: (k, t) => { k.paper(t, 0.2, { bright: 3000, vol: 0.12 }); k.thump(t + 0.18, { freq: 60, punch: 2.2, decay: 0.5, vol: 0.38, verb: 'hall', wet: 0.25 }); k.noise(t + 0.18, 0.08, { filter: 'bandpass', freq: 900, vol: 0.12 }); k.paper(t + 0.3, 0.5, { bright: 4200, vol: 0.06, seed: 7 }); },
      B: (k, t) => { k.organ([N('E3'), N('G#3'), N('B3'), N('E4')], t, 1.4, { vol: 0.16, attack: 0.15, release: 0.6, verb: 'hall', wet: 0.2 }); ['E5', 'G#5', 'B5'].forEach((n, i) => hand(k, t + 0.2 + i * 0.12, n, 0.03, { decay: 0.9 })); },
    });
  add(CL, 'clash-lullaby', 'Your Lullaby taken', 'A horror takes your Lullaby: the fight is lost.', 'lose', 2,
    'A: a music box winding down, slowing and sinking. B: a low cluster swelling and sliding into the dark.', {
      A: (k, t) => { const notes = ['B5', 'G5', 'E5', 'F#5', 'D5', 'B4']; let at = t, gap = 0.12; notes.forEach((n, i) => { tine(k, at, N(n) * Math.pow(0.985, i * i * 0.4), 0.05, { decay: 0.6 }); at += gap; gap *= 1.28; }); k.creak(t, 1.2, { freq: 1800, rate: 30, to: 6, q: 5, vol: 0.02 }); },
      B: (k, t) => { [N('E2'), N('F2'), N('B2')].forEach(f => k.tone(f, t, 1.7, { type: 'sawtooth', cutoff: 500, vol: 0.09, attack: 0.5, hold: true, release: 0.6, to: f * 0.84, glide: 1.6 })); },
    });
  add(CL, 'clash-stroke', 'Two or more at a stroke', 'Two or more pieces fall at once (a trap’s blast, a mob, a binding).', 'feat-stroke', 0.9,
    'A: a cascade of tumbling tokens. B: two heavy blows and a low chord.', {
      A: (k, t, o) => { const n = Math.max(2, o.n || 3); for (let i = 0; i < n; i++) tumble(k, t + i * 0.09, 0.1, 3, 260 - i * 25, -0.4 + (0.8 * i) / (n - 1)); k.thump(t, { freq: 70, decay: 0.2, vol: 0.14 }); },
      B: (k, t) => { k.thump(t, { freq: 60, decay: 0.3, vol: 0.22 }); k.thump(t + 0.15, { freq: 52, decay: 0.4, vol: 0.24 }); brass(k, t + 0.15, 'E3', 0.5, 0.04, { cutoff: 800 }); brass(k, t + 0.15, 'B3', 0.5, 0.035, { cutoff: 800 }); },
    });
  add(CL, 'clash-first-yours', 'First blood: theirs', 'The fight’s first fall is a horror’s.', 'blood-yours', 0.5,
    'A: a brass counter dropped into the tally dish. B: a bright pluck up a fifth.', {
      A: (k, t) => { k.metal(t, { freq: 1600, decay: 0.3, vol: 0.05 }); k.metal(t + 0.09, { freq: 1640, decay: 0.15, vol: 0.02 }); },
      B: (k, t) => { pl(k, t, 'E5', 0.05, { decay: 0.3 }); pl(k, t + 0.06, 'B5', 0.05, { decay: 0.35 }); },
    });
  add(CL, 'clash-first-theirs', 'First blood: yours', 'The fight’s first fall is one of yours.', 'blood-theirs', 0.5,
    'A: a dull knock with a low creak after it. B: a low falling note.', {
      A: (k, t) => { wood(k, t, 130, 0.12, { decay: 0.1 }); k.creak(t + 0.06, 0.25, { freq: 420, rate: 35, to: 18, q: 7, vol: 0.05 }); },
      B: (k, t) => tri(k, t, 'G3', 0.35, 0.08, { to: N('D3') }),
    });

  /* ================= Finding out ================= */
  const KN = 'knowing';
  add(KN, 'know-reveal', 'A horror shown', 'A hidden horror is turned face up, by a fight, a relic or a rule.', 'reveal', 0.8,
    'A: a heavy tile flipped over, a shimmer under it. B: a violet chime, a tritone.', {
      A: (k, t) => { k.paper(t, 0.05, { bright: 3000, vol: 0.06 }); k.thump(t + 0.04, { freq: 180, decay: 0.06, vol: 0.09 }); glass(k, t + 0.05, 'B6', 0.012, { decay: 0.6 }); },
      B: (k, t) => { glass(k, t, 'E5', 0.035, { decay: 0.8 }); glass(k, t + 0.04, 'Bb5', 0.03, { decay: 0.8 }); },
    });
  add(KN, 'know-probe', 'The Probe’s answer', 'The Probe (O): above, level or below (opt.answer). A answers the same whatever it learns; B tells it by ear.', 'probe', 0.45,
    'A: two knocks on wood. B: a tuning fork and a second tone above, level with or below it.', {
      A: (k, t) => { wood(k, t, 480, 0.06); wood(k, t + 0.12, 430, 0.06); },
      B: (k, t, o) => { const a = o.answer || 'level'; sine(k, t, 'A4', 0.18, 0.035); sine(k, t + 0.15, a === 'above' ? 'E5' : a === 'below' ? 'D4' : 'A4', 0.24, 0.035); },
    });
  add(KN, 'know-compare', 'A comparison learned', 'A relic teaches a comparison and its badge lands on a horror’s card (≥4, ≤3).', null, 0.4,
    'A: a pencil tick and an underline. B: a third on glass.', {
      A: (k, t) => { k.click(t, { freq: 3500, q: 3, decay: 0.006, vol: 0.05 }); stroke(k, t + 0.05, 0.12, 0.05); },
      B: (k, t) => { glass(k, t, 'G5', 0.02, { decay: 0.4 }); glass(k, t + 0.08, 'B5', 0.02, { decay: 0.4 }); },
    });
  add(KN, 'know-pencil', 'A pencil mark', 'Notes: a pencil mark made or crossed out on a horror.', 'tick', 0.15,
    'A: one pencil stroke. B: a soft graphite tap with a tone.', {
      A: (k, t) => stroke(k, t, 0.09, 0.05),
      B: (k, t) => { k.click(t, { freq: 3000, q: 3, decay: 0.006, vol: 0.04 }); sine(k, t, 'E6', 0.04, 0.012); },
    });
  add(KN, 'know-disguise-broken', 'A disguise falls', 'A disguise is shown false: its piece fought, or moved as its false rank cannot.', null, 0.7,
    'A: plaster cracking off and crumbling. B: the false note sliding off, and a glass crack.', {
      A: (k, t) => { crackle(k, t, 0.12, 6, 0.09, 1500, 3200); k.noise(t + 0.06, 0.25, { filter: 'lowpass', freq: 1600, vol: 0.06 }); crackle(k, t + 0.15, 0.4, 7, 0.04, 900, 2000); },
      B: (k, t) => { sine(k, t, 'D#5', 0.3, 0.04, { to: N('A#4') }); k.click(t + 0.25, { freq: 3800, q: 5, vol: 0.05 }); glass(k, t + 0.25, 'F#6', 0.01, { decay: 0.3 }); },
    });
  add(KN, 'know-eye', 'An Eye in the Wall', 'An Eye in the Wall stares at a piece of yours beside it: shown to the horrors, or its sanity paid.', 'gaze', 1.1,
    'A: a wet lid opening, a low hum. B: two thin high tones beating, sinking slowly.', {
      A: (k, t) => { k.noise(t, 0.25, { filter: 'bandpass', freq: 300, to: 900, q: 3, vol: 0.06, attack: 0.05, hold: true, release: 0.15 }); sine(k, t + 0.1, 'A2', 0.8, 0.07, { attack: 0.2, hold: true, release: 0.4, vib: { rate: 3, depth: 15 } }); },
      B: (k, t) => { sine(k, t, 1320, 0.9, 0.02, { to: 1240, attack: 0.15, hold: true, release: 0.4 }); sine(k, t, 1327, 0.9, 0.016, { to: 1236, attack: 0.15, hold: true, release: 0.4 }); sine(k, t, 'A2', 0.9, 0.05, { attack: 0.2, hold: true, release: 0.4 }); },
    });
  add(KN, 'know-shown-start', 'Shown as the fight starts', 'Pieces shown as a fight starts: the Plaster Mask’s debt, Case files, a kind known from the descent (opt.n pieces).', null, 0.8,
    'A: a row of cards turned, one after another. B: chimes in a row, falling.', {
      A: (k, t, o) => { const n = Math.min(5, o.n || 3); for (let i = 0; i < n; i++) { k.paper(t + i * 0.1, 0.04, { bright: 4000, vol: 0.05, seed: i }); k.click(t + i * 0.1 + 0.035, { freq: 2000, vol: 0.04 }); } },
      B: (k, t, o) => { const n = Math.min(5, o.n || 3); for (let i = 0; i < n; i++) glass(k, t + i * 0.1, Lab.hz(Lab.deg(83, 'minor', -i)), 0.018, { decay: 0.5 }); },
    });

  /* ================= Conditions and objectives ================= */
  const CO = 'conditions';
  const tension = (k, t, dur, v, note) => k.pad([hz(note), hz(note) * 1.06], t, dur, { cutoff: 500, attack: 0.3, release: 0.4, vol: v, detune: 12 });
  const heart = (k, t, v) => { k.thump(t, { freq: 48, decay: 0.12, vol: v }); k.thump(t + 0.16, { freq: 44, decay: 0.16, vol: v * 0.75 }); };
  add(CO, 'cond-pressure-1', 'Pressure: the warning', 'Pressure: four quiet rounds, and the warning beside the turn.', 'pressure-1', 1.4,
    'A: the archive’s clock strikes once. B: a low tension, and one heartbeat.', {
      A: (k, t) => strike(k, t, 'G3', 0.08),
      B: (k, t) => { tension(k, t, 0.9, 0.05, 'D2'); heart(k, t + 0.3, 0.16); },
    });
  add(CO, 'cond-pressure-2', 'Pressure: disguises fall', 'Pressure: after six rounds every disguise falls, and each side learns a group of four that holds the other’s book.', 'pressure-2', 1.6,
    'A: the clock strikes twice. B: the tension, and two heartbeats.', {
      A: (k, t) => { strike(k, t, 'F#3', 0.08); strike(k, t + 0.4, 'F#3', 0.08); },
      B: (k, t) => { tension(k, t, 1.2, 0.055, 'D2'); heart(k, t + 0.2, 0.17); heart(k, t + 0.75, 0.17); },
    });
  add(CO, 'cond-pressure-3', 'Pressure: a group of two', 'Pressure: after nine rounds, a group of two holds each book.', 'pressure-3', 1.8,
    'A: the clock strikes three times. B: the tension tightening, three heartbeats.', {
      A: (k, t) => { for (let i = 0; i < 3; i++) strike(k, t + i * 0.34, 'F3', 0.085); },
      B: (k, t) => { tension(k, t, 1.4, 0.06, 'Eb2'); for (let i = 0; i < 3; i++) heart(k, t + 0.15 + i * 0.42, 0.18); },
    });
  add(CO, 'cond-pressure-4', 'Pressure: both books shown', 'Pressure: after twelve rounds both books are shown.', 'pressure-4', 2.2,
    'A: four strikes and a heavy book dropped open. B: the tension breaking into a dark cluster and two blows.', {
      A: (k, t) => { for (let i = 0; i < 4; i++) strike(k, t + i * 0.3, 'E3', 0.085); k.thump(t + 1.25, { freq: 60, decay: 0.4, vol: 0.25 }); k.paper(t + 1.27, 0.3, { bright: 2800, vol: 0.06 }); },
      B: (k, t) => { k.pad([N('E2'), N('F2'), N('Bb2'), N('B2')], t, 1.6, { cutoff: 700, attack: 0.5, release: 0.4, vol: 0.09 }); k.thump(t + 1, { freq: 50, decay: 0.3, vol: 0.24 }); k.thump(t + 1.2, { freq: 45, decay: 0.5, vol: 0.26 }); },
    });
  add(CO, 'cond-manuscript', 'The Forbidden Manuscript read', 'A piece steps onto the Forbidden Manuscript: its reader is shown, and its side may move another piece at once.', 'manuscript', 1.4,
    'A: a heavy page turned and a whisper under it. B: chimes that will not agree, and a reversed swell.', {
      A: (k, t) => { k.paper(t, 0.3, { bright: 2600, vol: 0.08 }); k.choir([N('E3')], t + 0.15, 0.8, { vowel: 'u', attack: 0.2, release: 0.4, vol: 0.05 }); k.noise(t + 0.15, 0.7, { filter: 'bandpass', freq: 2500, q: 4, vol: 0.03, attack: 0.2, hold: true, release: 0.3 }); },
      B: (k, t) => { sine(k, t, 'E4', 0.4, 0.04, { attack: 0.35, hold: true, release: 0.02 }); glass(k, t + 0.4, 'E5', 0.03, { decay: 0.9 }); glass(k, t + 0.42, 'F5', 0.025, { decay: 0.9 }); },
    });
  add(CO, 'cond-shelves-warn', 'The Shelves will shift', 'The Shifting Shelves: next round’s passages are marked.', null, 0.9,
    'A: a tall shelf leaning, creaking. B: a low rumble swelling.', {
      A: (k, t) => { k.creak(t, 0.6, { freq: 520, rate: 70, to: 28, q: 6, vol: 0.5 }); k.thump(t + 0.5, { freq: 120, decay: 0.08, vol: 0.05 }); },
      B: (k, t) => k.noise(t, 0.7, { filter: 'lowpass', freq: 160, vol: 0.18, attack: 0.4, hold: true, release: 0.3 }),
    });
  add(CO, 'cond-shelves', 'The Shelves shift', 'The Shifting Shelves: passages open and close.', 'shelves', 1.1,
    'A: heavy oak dragged over stone, and set down. B: a grinding stone slide with a falling tone.', {
      A: (k, t) => { k.creak(t, 0.55, { freq: 380, rate: 26, to: 16, q: 6, vol: 0.09 }); scrape(k, t, 0.6, 0.06, 250, 420, { filter: 'lowpass' }); k.thump(t + 0.6, { freq: 70, decay: 0.25, vol: 0.2 }); },
      B: (k, t) => { scrape(k, t, 0.7, 0.07, 200, 500, { q: 3 }); tri(k, t, 'A2', 0.8, 0.07, { to: N('E2'), attack: 0.1, hold: true, release: 0.3 }); },
    });
  add(CO, 'cond-breach-yours', 'Your Breach', 'The Breach: a piece of yours stands on the horrors’ back row (it wins if it stands through their turn).', 'breach-yours', 0.9,
    'A: a gate’s bolt forced and the gate swung in. B: a brass call rising.', {
      A: (k, t) => { k.metal(t, { freq: 450, decay: 0.2, vol: 0.08 }); k.thump(t, { freq: 90, decay: 0.12, vol: 0.14 }); k.creak(t + 0.15, 0.45, { freq: 600, rate: 40, to: 18, q: 6, vol: 0.07 }); },
      B: (k, t) => { brass(k, t, 'B3', 0.12, 0.05, { cutoff: 1800 }); brass(k, t + 0.12, 'E4', 0.12, 0.05, { cutoff: 2000 }); brass(k, t + 0.24, 'B4', 0.4, 0.055, { cutoff: 2200 }); },
    });
  add(CO, 'cond-breach-theirs', 'Their Breach', 'The Breach: a horror stands on your back row.', 'breach-theirs', 1,
    'A: scratching at a door from the other side. B: a low brass warning, a tritone.', {
      A: (k, t) => { [0, 0.18, 0.4].forEach((d, i) => k.creak(t + d, 0.14, { freq: 1600 - i * 200, rate: 120, to: 60, q: 3, vol: 0.07, seed: i + 3 })); k.thump(t + 0.6, { freq: 70, decay: 0.15, vol: 0.12 }); },
      B: (k, t) => { brass(k, t, 'A2', 0.7, 0.06, { cutoff: 700 }); brass(k, t + 0.05, 'D#3', 0.65, 0.05, { cutoff: 700 }); },
    });
  add(CO, 'cond-breaking-near', 'The Breaking near', 'The Breaking: an army is one fall from breaking.', 'breaking-near', 0.8,
    'A: ice or plaster cracking under weight. B: a string tightening, its pitch creeping up.', {
      A: (k, t) => { crackle(k, t, 0.5, 9, 0.1, 1400, 3400); k.thump(t + 0.1, { freq: 110, decay: 0.12, vol: 0.08 }); },
      B: (k, t) => tri(k, t, 'E4', 0.7, 0.05, { to: N('F4'), attack: 0.1, hold: true, release: 0.15, vib: { rate: 7, depth: 18, delay: 0.2 } }),
    });
  add(CO, 'cond-breaking', 'An army breaks', 'The Breaking: an army falls to a third of its movers and breaks; the other side wins at once.', null, 1.8,
    'A: a great crack and a collapse. B: a swelling chord cut off short.', {
      A: (k, t) => { k.noise(t, 0.1, { filter: 'bandpass', freq: 1500, q: 0.8, vol: 0.16 }); crackle(k, t, 0.2, 8, 0.1, 1500, 3500); const r = R(); for (let i = 0; i < 6; i++) k.thump(t + 0.15 + i * 0.1 + r() * 0.05, { freq: r.range(45, 80), decay: 0.25, vol: 0.18 * Math.pow(0.82, i) }); k.noise(t + 0.15, 1.2, { filter: 'lowpass', freq: 350, vol: 0.1 }); },
      B: (k, t) => { k.pad([N('E3'), N('G3'), N('B3'), N('D4')], t, 0.9, { cutoff: 1800, attack: 0.8, release: 0.03, vol: 0.12 }); k.thump(t + 0.88, { freq: 48, decay: 0.6, vol: 0.3, verb: 'room', wet: 0.3 }); },
    });
  add(CO, 'cond-stalemate', 'No way through', 'A round in which neither side can reach the other, or both pass, counted towards the end (the count shown).', null, 0.9,
    'A: an hourglass turned over on the desk. B: one hollow wooden tock in a large room.', {
      A: (k, t) => { wood(k, t, 220, 0.09); k.noise(t + 0.08, 0.6, { filter: 'highpass', freq: 4000, vol: 0.012, attack: 0.1, hold: true, release: 0.3 }); },
      B: (k, t) => wood(k, t, 520, 0.08, { decay: 0.05, verb: 'hall', wet: 0.35 }),
    });
  add(CO, 'cond-combo', 'A chain', 'A chain of actions in one turn (opt.n: 2, 3, 4…; each link rises).', 'combo', 0.6,
    'A: brass chain links clinking, higher with each. B: a hand bell climbing the minor pentatonic.', {
      A: (k, t, o) => { const n = Math.max(2, o.n || 3); k.metal(t, { freq: Math.min(2400, 900 * Math.pow(2, (n - 2) / 7)), decay: 0.2, vol: 0.05 }); k.metal(t + 0.05, { freq: Math.min(2600, 1150 * Math.pow(2, (n - 2) / 7)), decay: 0.25, vol: 0.04 }); },
      B: (k, t, o) => { const n = Math.max(2, o.n || 3); hand(k, t, Lab.hz(Lab.deg(76, 'pent', n - 2)), 0.035, { decay: 0.5 }); },
    });
})();
