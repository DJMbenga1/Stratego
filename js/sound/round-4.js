/* Sound Lab, round 4 (8 Dec 2026): the moments that still played the game's older synth sounds, each given one sound
 * of its own. The owner left these to Claude ("Add new sounds as you think appropriate. I don't want to review
 * anymore"), so each has a single version, A, chosen by Claude (picks.js, by: 'claude', round: 4), in the owner's
 * direction: "more realistic, less 8-bit sounding, more haunting". Built from round 3's materials (Lab.mat: struck
 * wood, iron, leather, cloth, paper, breath, water, a far bell), tones only as a drone, a bell or a voice. Each sits
 * near the loudness of its neighbours (loudest 100 ms, LUFS): a rule card −37 to −30 by its weight, the relics' own
 * actions −35 to −31, a verdict −32, the feats and the ambush −26 to −25, the tide −26. */
(function (root) {
  'use strict';
  const Lab = root.Lab;
  const M = Lab.mat, hz = Lab.hz;
  const { R, out, burst, body, leather, felt, oak, iron, paper, cloth, drum, breath, farBell, heart, tear, hone } = M;

  // Each sound's trim in dB, set from measure.js so each sits near its target.
  const TRIM = {
    'brd-trade': 4.6, 'brd-earth': 2.4, 'brd-calling-card': 1.9, 'brd-exchange': -7.3, 'arr-relic': 10.2, 'arr-lens': 4.4,
    'brd-rule': 4.7, 'brd-rule-major': 6.7, 'brd-rule-rare': -12.6, 'clash-verdict': 11.6, 'clash-heroic': -2.8, 'clash-odds': -6.3,
    'clash-risen': -1.8, 'clash-ambush': 5.7, 'cond-tide': -8.8,
  };
  const add = (group, id, name, when, now, len, notes, fn) => {
    const db = TRIM[id] || 0, g = Math.pow(10, db / 20);
    return Lab.sound({ group, id, name, when, now, len, notes, round: 4, variants: { A: db ? (k, t, o) => fn(k.sub(g), t, o || {}) : (k, t, o) => fn(k, t, o || {}) } });
  };

  /* ================= The board: the relics' own actions in a fight ================= */
  add('board', 'brd-trade', 'Two pieces trade places', 'A relic’s trade: two of your pieces trade places face down, or stay (the Thimblerigger’s Cups, the Coal-Hole Cover, the False-Bottomed Valise).', 'shuffle', 0.7,
    'Two wooden cups slid across a cloth-topped table, crossing, and set down mouth-first.', (k, t) => {
      burst(k, t, out(k, { pan: -0.35 }), { dur: 0.26, bp: 800, to: 600, q: 1.2, lp: 2400, vol: 0.1, attack: 0.05, hold: true, release: 0.1, flutter: 0.5 });
      burst(k, t + 0.06, out(k, { pan: 0.35 }), { dur: 0.26, bp: 950, to: 700, q: 1.2, lp: 2400, vol: 0.09, attack: 0.05, hold: true, release: 0.1, flutter: 0.5 });
      oak(k, t + 0.3, 380, 0.16, { soft: 2000, pan: 0.25 });
      body(k, t + 0.3, [[190, 6, 1]], { exc: 0.004, soft: 1500, vol: 0.08, pan: 0.25 });
      oak(k, t + 0.41, 430, 0.13, { soft: 2000, pan: -0.25 });
      body(k, t + 0.41, [[215, 6, 1]], { exc: 0.004, soft: 1500, vol: 0.07, pan: -0.25 });
    });
  add('board', 'brd-earth', 'A shelf moved', 'The Pencilled Plan: a shelf moved to an empty square.', 'move', 1.1,
    'A laden bookcase dragged a short way over stone, its wood complaining, set down with a thud and a little dust.', (k, t) => {
      burst(k, t, out(k, { verb: 'room', wet: 0.15 }), { dur: 0.55, bp: 260, to: 380, q: 1.1, lp: 1600, vol: 0.22, attack: 0.06, hold: true, release: 0.12, flutter: 0.75 });
      k.creak(t + 0.05, 0.45, { freq: 340, rate: 30, to: 18, q: 6, vol: 0.08, attack: 0.05, release: 0.1 });
      body(k, t + 0.6, [[70, 1.4, 1], [160, 2, 0.6], [330, 2.6, 0.3]], { exc: 0.014, soft: 600, vol: 0.4, verb: 'room', wet: 0.2 });
      oak(k, t + 0.6, 190, 0.14, { soft: 1400 });
      paper(k, t + 0.64, 0.12, 0.03);
      burst(k, t + 0.62, out(k, {}), { dur: 0.35, bp: 900, q: 0.7, lp: 2000, vol: 0.03, attack: 0.02, hold: true, release: 0.25, flutter: 0.6 });
    });
  add('board', 'brd-calling-card', 'A face put on', 'The Boston Calling Card: your soldier puts on another soldier’s face.', 'select', 0.6,
    'A stiff card flicked down onto wood, then a cloth drawn over a face.', (k, t) => {
      paper(k, t, 0.05, 0.05, { bp: 2600 });
      oak(k, t + 0.045, 980, 0.07, { soft: 3000, lp: 3600 });
      felt(k, t + 0.05, 0.1);
      cloth(k, t + 0.2, 0.3, 0.09);
    });
  add('board', 'brd-exchange', 'A ticket redeemed', 'The Pawnbroker’s Ticket: your fallen soldier rises, and the reserve soldier is gone for good.', 'select', 1.4,
    'A pawn ticket torn in two, the counter bell of a shop that should not be open, and the broker’s breath going out.', (k, t) => {
      tear(k, t, 0.35, 0.35, { r0: 160, r1: 600 });
      farBell(k, t + 0.42, 1240, 0.07, { kind: 'hand', lp: 2600, decay: 1.2, verb: 'room', wet: 0.3 });
      breath(k, t + 0.6, 0.8, 0.06, { out: true, f1: 520, f2: 1150, verb: 'room', wet: 0.2 });
      k.pad([hz(37), hz(38)], t + 0.4, 0.9, { type: 'sawtooth', cutoff: 420, attack: 0.3, release: 0.5, vol: 0.06, voices: 2, detune: 5 });
    });

  /* ================= Arrange: a relic's choice in the setup ================= */
  add('arrange', 'arr-relic', 'A relic set to a piece', 'In the setup: a relic’s choice made on a piece (the False King, the Mirror Battalion, the Company of One, the Central Furnace, the Reliquary of Flesh, the Parliament of Fools, the Poacher’s Glove).', 'select', 0.4,
    'A seal pressed into warm wax on a tag tied to the piece.', (k, t) => {
      felt(k, t, 0.2);
      body(k, t + 0.004, [[520, 4, 1], [1100, 5, 0.3]], { exc: 0.008, soft: 1100, vol: 0.08 });
      burst(k, t + 0.02, out(k, {}), { dur: 0.12, bp: 700, to: 450, q: 2, lp: 1800, vol: 0.05, attack: 0.01, hold: true, release: 0.06, flutter: 0.4 });
      iron(k, t + 0.006, 1800, 0.01, { lp: 3000 });
    });
  add('arrange', 'arr-lens', 'The Lens turned', 'In the setup: the Masonry Lens turns the Eyes in the Wall to watch the other side, or back.', 'select', 0.6,
    'A stone ring turned in its stone seat, a grind and a click into place.', (k, t) => {
      burst(k, t, out(k, { verb: 'room', wet: 0.1 }), { dur: 0.32, bp: 480, to: 620, q: 1.4, lp: 2000, vol: 0.12, attack: 0.04, hold: true, release: 0.06, flutter: 0.8 });
      body(k, t + 0.34, [[140, 2, 1], [380, 3, 0.5], [900, 4, 0.2]], { exc: 0.006, soft: 1200, vol: 0.28 });
      oak(k, t + 0.34, 620, 0.05, { soft: 2200 });
    });

  /* ================= The board: a rule's name over a soldier, by its weight ================= */
  add('board', 'brd-rule', 'A rule fires', 'A relic’s or an ability’s name over a soldier when it has no sound of its own: a minor rule. It plays often.', 'ability', 0.3,
    'A pewter cup tapped once with a fingernail, soft and dull.', (k, t) => {
      body(k, t, [[930, 30, 1], [1720, 35, 0.4], [2600, 40, 0.15]], { exc: 0.0018, soft: 2600, vol: 0.5, lp: 3000 });
      felt(k, t, 0.25);
    });
  add('board', 'brd-rule-major', 'A strong rule fires', 'A rule’s name over a soldier, a major one (it shows a horror, someone falls by it, it gives an extra move).', 'ability-major', 0.7,
    'A pewter bowl struck on a wooden table, lower, ringing a little longer.', (k, t) => {
      body(k, t, [[520, 40, 1], [1240, 45, 0.5], [2030, 50, 0.2]], { exc: 0.0025, soft: 2400, vol: 0.6, lp: 2800, verb: 'room', wet: 0.15 });
      oak(k, t, 230, 0.4, { soft: 1500 });
    });
  add('board', 'brd-rule-rare', 'A rare rule fires', 'A rule’s name over a soldier, a rare one (a raising, a doubler, a legendary relic).', 'ability-rare', 4.9,
    'A far bell under the floor, and a low breath of voices rising out of it.', (k, t) => {
      farBell(k, t, hz(57), 0.16, { lp: 1500, decay: 1.3, verb: 'chapel', wet: 0.4 });
      k.choir([hz(50), hz(57)], t + 0.05, 1.0, { vowel: 'o', attack: 0.3, release: 0.5, vol: 0.05, verb: 'chapel', wet: 0.3 });
      oak(k, t, 200, 0.12, { soft: 1300 });
    });

  /* ================= The clash: a verdict, the feats, an ambush ================= */
  add('clash', 'clash-verdict', 'The rule that decided it', 'After a clash: the name of a rule that decided it, under the two ranks (up to two).', 'verdict', 0.45,
    'An iron seal stamped hard onto paper on a desk.', (k, t) => {
      oak(k, t, 170, 0.3, { soft: 1300, verb: 'room', wet: 0.15 });
      felt(k, t, 0.22);
      burst(k, t + 0.003, out(k, {}), { dur: 0.04, bp: 1800, q: 0.9, lp: 3200, vol: 0.06 });
      iron(k, t + 0.004, 760, 0.03, { lp: 2400 });
    });
  add('clash', 'clash-heroic', 'A Heroic Defence', 'A feat: your lower piece holds against a higher attacker.', 'feat-heroic', 3.1,
    'A blow taken on an iron-bossed shield, a war drum answering, and a low open fifth held in the dark after it.', (k, t) => {
      oak(k, t, 140, 0.4, { soft: 1300, verb: 'hall', wet: 0.2 });
      iron(k, t + 0.002, 520, 0.08, { lp: 2400, verb: 'hall', wet: 0.2 });
      body(k, t, [[90, 1.5, 1], [210, 2, 0.5]], { exc: 0.012, soft: 600, vol: 0.4 });
      drum(k, t + 0.32, 70, 0.22, { verb: 'hall', wet: 0.25 });
      k.pad([hz(36), hz(43)], t + 0.3, 1.5, { type: 'sawtooth', cutoff: 700, attack: 0.25, release: 0.9, vol: 0.12, voices: 2, detune: 5, verb: 'hall', wet: 0.2 });
    });
  add('clash', 'clash-odds', 'Against the Odds', 'A feat: your piece strikes down one two or more ranks above it.', 'feat-odds', 2.9,
    'A blade drawn and driven home, two drums, and a far bell over a rising fifth.', (k, t) => {
      hone(k, t, 0.18, 0.16, {});
      iron(k, t + 0.19, 2100, 0.03, { lp: 3400 });
      body(k, t + 0.19, [[120, 1.6, 1], [300, 2, 0.5]], { exc: 0.008, soft: 900, vol: 0.32 });
      drum(k, t + 0.2, 78, 0.18, { verb: 'hall', wet: 0.2 });
      drum(k, t + 0.48, 64, 0.22, { verb: 'hall', wet: 0.25 });
      farBell(k, t + 0.5, hz(55), 0.12, { lp: 1600, decay: 1.6, verb: 'hall', wet: 0.35 });
      k.pad([hz(43), hz(50)], t + 0.45, 1.4, { type: 'triangle', cutoff: 900, attack: 0.4, release: 0.8, vol: 0.12, voices: 2, detune: 4 });
    });
  add('clash', 'clash-risen', 'Risen', 'A feat: a fallen piece stands again (yours, or theirs, face down).', 'feat-risen', 2.2,
    'Earth stirring, a breath dragged in by a body that had none, and a heart that starts again.', (k, t) => {
      burst(k, t, out(k, { verb: 'room', wet: 0.2 }), { dur: 0.6, lp: 380, vol: 0.3, attack: 0.15, hold: true, release: 0.2, flutter: 0.8 });
      paper(k, t + 0.1, 0.35, 0.02, { bp: 1500 });
      breath(k, t + 0.4, 0.55, 0.16, { f1: 560, f2: 1250 });
      heart(k, t + 1.0, 0.3, { verb: 'room', wet: 0.15 });
      heart(k, t + 1.6, 0.26, { verb: 'room', wet: 0.15 });
      k.pad([hz(31), hz(38)], t + 0.3, 1.8, { type: 'sawtooth', cutoff: 380, attack: 0.6, release: 0.8, vol: 0.09, voices: 2, detune: 7 });
    });
  add('clash', 'clash-ambush', 'Ambush!', 'An omen: a win the odds said you would not have; it pays silver.', 'ambush', 1.3,
    'A cloak thrown back from hiding, a blade’s strike, a drum, and coins spilling on stone.', (k, t) => {
      cloth(k, t, 0.16, 0.16);
      iron(k, t + 0.15, 1700, 0.05, { lp: 3400 });
      body(k, t + 0.15, [[110, 1.6, 1], [260, 2, 0.5]], { exc: 0.008, soft: 900, vol: 0.34 });
      drum(k, t + 0.16, 72, 0.22, { verb: 'hall', wet: 0.2 });
      const r = R();
      for (let i = 0; i < 7; i++) {
        const d = 0.42 + i * 0.07 + r() * 0.03;
        iron(k, t + d, 2300 + r() * 900, 0.018 * (1 - i * 0.1), { lp: 3600, pan: (r() - 0.5) * 0.6 });
        body(k, t + d, [[1500 + r() * 500, 8, 1]], { exc: 0.0015, soft: 3000, vol: 0.02, lp: 3400 });
      }
    });

  /* ================= Conditions: the tide ================= */
  add('conditions', 'cond-tide', 'The tide turns', 'Floors V and VI: the tide turns, and both books lie open, the horrors’ and yours.', 'reveal', 3.7,
    'A slow wave rolling into a flooded vault, the water drawing back through the stone, pages lifting in the draught, a drowned bell.', (k, t) => {
      burst(k, t, out(k, { verb: 'hall', wet: 0.4 }), { dur: 2.2, bp: 340, to: 720, q: 0.8, lp: 1600, vol: 0.3, attack: 0.9, hold: true, release: 1.0, flutter: 0.3 });
      burst(k, t + 0.7, out(k, { verb: 'hall', wet: 0.35 }), { dur: 1.6, bp: 1400, to: 900, q: 0.7, lp: 2800, vol: 0.1, attack: 0.3, hold: true, release: 0.9, flutter: 0.6 });
      k.thump(t + 0.85, { freq: 40, punch: 1.5, decay: 0.8, vol: 0.05, verb: 'hall', wet: 0.3 });
      farBell(k, t + 0.9, hz(43), 0.16, { lp: 900, decay: 2.4, verb: 'hall', wet: 0.5 });
      paper(k, t + 1.6, 0.4, 0.025, { pan: -0.3 });
      paper(k, t + 1.9, 0.35, 0.022, { pan: 0.3 });
      k.pad([hz(43), hz(48), hz(50)], t + 0.6, 2.6, { type: 'sawtooth', cutoff: 520, attack: 0.9, release: 1.2, vol: 0.06, voices: 2, detune: 6 });
    });
})(typeof self !== 'undefined' ? self : this);
