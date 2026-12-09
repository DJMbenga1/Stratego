'use strict';
/* Sound play (docs/AI.md 7, tests 10, 12, 13, 21 and 23, with the rest of P5's layers): the 7 fears the 1, the clock
 * with its Hunting and Holding phases, the endgame's hunter, bluff, the descent's memory, the masters' twists and
 * wake, the expeditions' signatures read from the public view, the ladder of skills 0-9 and the words that show it.
 * Constructed positions, each with its stream set. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const K = require('./ai-kit.js');

const at = (s, r, c) => s.pieces.find(p => p.alive && p.r === r && p.c === c);
const P = k => C.aiProfileOf(k, 'fight');
const scores = (s, skill, opts) => AI.scoreMoves(Engine.viewFor(s, 'enemy'), Object.assign({ profile: P(skill), noise: false }, opts || {}));
const scoreOf = (list, from, to, s) => list.find(x => x.m.pieceId === at(s, ...from).id && x.m.r === to[0] && x.m.c === to[1]).s;

test('10: the 7 fears the 1: a revealed horror 7 does not step beside a moved hidden piece that may be the 1, and may once the 1 is in the falls', () => {
  const make = gone => {
    const pl = [{ type: gone ? 'major' : 'assassin', r: 3, c: 3, moved: true }, { type: 'runner', r: 5, c: 0, moved: true }, { type: 'major', r: 4, c: 5, moved: true },
      { type: 'banner', r: 5, c: 5 }, { type: 'mine', r: 5, c: 4 }];
    if (gone) pl.push({ type: 'assassin', r: 4, c: 0, shown: true });
    const s = K.position(pl, [{ type: 'warlord', r: 2, c: 2, shown: true }, { type: 'banner', r: 0, c: 5 }, { type: 'mine', r: 0, c: 4 }, { type: 'runner', r: 0, c: 0 }, { type: 'major', r: 1, c: 0 }]);
    if (gone) at(s, 4, 0).alive = false;
    return s;
  };
  const s = make(false), v = Engine.viewFor(s, 'enemy');
  assert.ok(AI.beliefs(v).pieces[at(s, 3, 3).id].probs.assassin >= 0.3, 'the marks give it a third');
  const seven = at(s, 2, 2).id, beside = m => m.pieceId === seven && Math.abs(m.r - 3) + Math.abs(m.c - 3) === 1;
  for (const skill of [2, 4, 7]) for (let k = 0; k < 60; k++) assert.ok(!beside(AI.chooseMove(v, { rng: Engine.makeRng(k + 1), profile: P(skill) })), `skill ${skill}`);
  const t = make(true), vt = Engine.viewFor(t, 'enemy');
  assert.ok(AI.situation(vt, AI.beliefs(vt), P(2)).oneGone, 'the falls show the 1');
  let n = 0;
  for (let k = 0; k < 60; k++) if (beside(AI.chooseMove(vt, { rng: Engine.makeRng(k + 1), profile: P(2) }))) n++;
  assert.ok(n >= 10, `with the 1 gone the 7 steps up: ${n} of 60`);
  // The step is priced by the seven layer alone: skill 1 has no such price.
  const before = scoreOf(scores(s, 1), [2, 2], [3, 2], s), after = scoreOf(scores(s, 2), [2, 2], [3, 2], s);
  assert.ok(before - after >= 3, `the price: ${before.toFixed(2)} at skill 1, ${after.toFixed(2)} at skill 2`);
});

/* The horrors' 6 (or 5) beside a moved hidden piece, with fallen pieces making them behind or ahead on the shares. */
function clockPos(turn, behind, coin, extra) {
  const pl = coin ? [{ type: 'major', r: 2, c: 2, moved: true }, { type: 'warlord', r: 4, c: 4, moved: true }, { type: 'banner', r: 5, c: 5 }, { type: 'mine', r: 5, c: 4 }, { type: 'mine', r: 5, c: 0 }]
    : [{ type: 'major', r: 2, c: 2, moved: true }, { type: 'runner', r: 4, c: 4, moved: true }, { type: 'colonel', r: 4, c: 1, moved: true }, { type: 'banner', r: 5, c: 5 }, { type: 'mine', r: 5, c: 4 }];
  const en = [{ type: coin ? 'colonel' : 'captain', r: 1, c: 2, shown: true }, { type: 'banner', r: 0, c: 5 }, { type: 'mine', r: 0, c: 4 }, { type: 'runner', r: 0, c: 0 }, { type: 'major', r: 1, c: 0 }];
  if (behind) en.push({ type: 'captain', r: 0, c: 3, shown: true }, { type: 'colonel', r: 0, c: 1, shown: true });
  else pl.push({ type: 'captain', r: 4, c: 0, shown: true }, { type: 'colonel', r: 5, c: 1, shown: true });
  for (const x of extra || []) pl.push(x);
  const s = K.position(pl, en, { turn });
  for (const [r, c] of behind ? [[0, 3], [0, 1]] : [[4, 0], [5, 1]]) at(s, r, c).alive = false;
  return s;
}

test('AI pressure responds to army losses and ignores the old deadline', () => {
  const situation = s => {
    const v = Engine.viewFor(s, 'enemy');
    return AI.situation(v, AI.beliefs(v), P(2));
  };
  const early = clockPos(10, true, true);
  const late = clockPos(55, true, true);
  assert.equal(situation(early).phase, situation(late).phase);
  assert.deepEqual(scores(early, 2).map(x => x.s), scores(late, 2).map(x => x.s));
  const remaining = Engine.openingCount(late, 'enemy') - Engine.armyLoss(late, 'enemy');
  late.openingArmy = { enemy: remaining * 5 };
  const depleted = situation(late);
  assert.ok(depleted.behind && depleted.T < AI.CLOCK.press);
  assert.equal(depleted.phase, 'hunting');
  late.twists = [{ kind: 'timer' }];
  assert.ok(situation(late).behind, 'a legacy Climber twist gives no automatic lead');
});

test('13: the endgame: with four movers each, the hunter (a 3, for the Lullaby may be a trap) closes on the likeliest candidate; without the layer far less often', () => {
  const run = skill => {
    let closed = 0, took = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const s = K.position([{ type: 'captain', r: 4, c: 5, shown: true, moved: true }, { type: 'captain', r: 3, c: 5, shown: true, moved: true }, { type: 'captain', r: 5, c: 5, shown: true, moved: true },
        { type: 'captain', r: 5, c: 4, shown: true, moved: true }, { type: 'banner', r: 5, c: 0 }, { type: 'mine', r: 5, c: 1 }],
      [{ type: 'sapper', r: 1, c: 0 }, { type: 'captain', r: 0, c: 3 }, { type: 'major', r: 1, c: 5 }, { type: 'colonel', r: 0, c: 2 }, { type: 'banner', r: 0, c: 5 }, { type: 'mine', r: 0, c: 4 }], { turn: 20 });
      const sap = at(s, 1, 0), d = () => Math.min(Math.abs(sap.r - 5) + sap.c, Math.abs(sap.r - 5) + Math.abs(sap.c - 1));
      const d0 = d(), plan = { roles: {}, nests: [], hist: {} };
      if (skill === 4) {
        const v = Engine.viewFor(s, 'enemy'), why = {};
        assert.ok(AI.situation(v, AI.beliefs(v), P(4)).endgame, 'four movers each: the endgame');
        const sc = AI.scoreMoves(v, { profile: P(4), noise: false, plan });
        assert.ok(sc.some(x => x.info && x.info.hunter && x.m.pieceId === sap.id), 'the 3 is the hunter');
        void why;
      }
      for (let i = 0; i < 5 && s.phase === 'battle'; i++) {
        Engine.applyMove(s, AI.chooseMove(Engine.viewFor(s, 'enemy'), { rng: Engine.makeRng(seed * 100 + i + 1), profile: P(skill), plan }));
        if (s.phase !== 'battle') break;
        const pv = Engine.viewFor(s, 'player');
        Engine.applyMove(s, Engine.legalMoves(pv, 'player').filter(x => !x.attack && pv.pieces.find(p => p.id === x.pieceId).c >= 4)[0]);
      }
      if (d() < d0) closed++;
      if (s.winner === 'enemy') took++;
    }
    return { closed, took };
  };
  const a = run(4), b = run(3);
  assert.ok(a.closed >= 7, `skill 4: the hunter closed in ${a.closed} of 10`);
  assert.ok(a.closed > b.closed, `skill 3 (no endgame): ${b.closed} of 10`);
});

test('13b: the endgame keeps to no position made twice; a trade is made by the lead it moves', () => {
  const s = K.position([{ type: 'captain', r: 4, c: 5, shown: true, moved: true }, { type: 'banner', r: 5, c: 0 }, { type: 'mine', r: 5, c: 1 }],
    [{ type: 'major', r: 1, c: 2 }, { type: 'banner', r: 0, c: 5 }, { type: 'mine', r: 0, c: 4 }], { turn: 45 });
  const v = Engine.viewFor(s, 'enemy'), maj = at(s, 1, 2);
  const key = AI.positionKey(v);
  const after = (r, c) => (key ^ Engine.hashOf(maj.id, maj.r, maj.c) ^ Engine.hashOf(maj.id, r, c)) >>> 0;
  const hist = { [after(1, 1)]: 2 };
  const a = scoreOf(scores(s, 4, { plan: { roles: {}, nests: [], hist: {} } }), [1, 2], [1, 1], s), b = scoreOf(scores(s, 4, { plan: { roles: {}, nests: [], hist } }), [1, 2], [1, 1], s);
  assert.ok(Math.abs(a - b - AI.ENDGAME.repeat) < 1e-9, 'a position made twice costs its price');
  // The key a move makes is the key of the board after it.
  const t = JSON.parse(JSON.stringify(s));
  const m = t.pieces.find(p => p.id === maj.id); m.r = 1; m.c = 1;
  assert.equal(AI.positionKey(Engine.viewFor(t, 'enemy')), after(1, 1));
});

test('bluff: the decoy nests are guarded as the Volume is; a cheap hidden piece the player reads broadly steps toward a revealed piece it may trouble; the hidden 7 keeps its cover dearer', () => {
  // A decoy nest at (0,1) with a hidden 2 on it, and the player's moth facing it down the column.
  const s = K.position([{ type: 'runner', r: 4, c: 1, shown: true, moved: true }, { type: 'major', r: 4, c: 4, shown: true, moved: true }, { type: 'banner', r: 5, c: 5 }, { type: 'mine', r: 5, c: 0 }],
    [{ type: 'colonel', r: 1, c: 1 }, { type: 'seer', r: 0, c: 1 }, { type: 'banner', r: 0, c: 5 }, { type: 'mine', r: 0, c: 4 }, { type: 'runner', r: 1, c: 3 }, { type: 'mine', r: 0, c: 0 }, { type: 'mine', r: 0, c: 2 }]);
  const plan = { roles: {}, nests: [{ r: 0, c: 1 }] };
  const leave = (skill, withPlan) => scoreOf(scores(s, skill, withPlan ? { plan } : {}), [1, 1], [1, 0], s);
  assert.ok(leave(3, true) < leave(3, false) - 0.2, 'leaving the decoy nest open costs at skill 3');
  assert.ok(Math.abs(leave(2, true) - leave(2, false)) < 1e-9, 'and nothing below it');
  // Bold: the hidden 2 at (1,3) steps toward your revealed 4.
  const step = skill => scoreOf(scores(s, skill), [1, 3], [2, 3], s) - scoreOf(scores(s, skill), [1, 3], [1, 2], s);
  assert.ok(step(3) - step(2) >= AI.BLUFF.bold - 1e-9, 'a step toward the 4 is worth more at skill 3');
  // The hidden 7's cover while a 1 of yours may be hidden.
  const t = K.position([{ type: 'assassin', r: 2, c: 2 }, { type: 'runner', r: 4, c: 1 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'warlord', r: 1, c: 2 }, { type: 'banner', r: 0, c: 5 }, { type: 'runner', r: 0, c: 0 }]);
  const atk = skill => scores(t, skill).find(x => x.m.pieceId === at(t, 1, 2).id && x.m.attack === at(t, 2, 2).id).s;
  assert.ok(atk(3) < atk(2), 'the 7 shows itself more dearly at skill 3');
});

test('memory: a square where your Lullaby was seen earlier this descent leans the prior, inside the marks\' support, from skill 3', () => {
  const s = K.position([{ type: 'runner', r: 5, c: 1 }, { type: 'banner', r: 5, c: 2 }, { type: 'runner', r: 5, c: 3 }, { type: 'runner', r: 5, c: 4 }],
    [{ type: 'runner', r: 0, c: 0 }, { type: 'banner', r: 0, c: 5 }]);
  const v = Engine.viewFor(s, 'enemy'), b = AI.beliefs(v), id = at(s, 5, 4).id;
  const memo = [{ board: 'x', r: 5, c: 4 }, { board: 'y', r: 5, c: 4 }];
  const w2 = AI.weighBeliefs(v, b, P(2), memo), w3 = AI.weighBeliefs(v, b, P(3), memo), w3n = AI.weighBeliefs(v, b, P(3), null);
  assert.deepEqual(w2.pieces[id].probs, w3n.pieces[id].probs, 'no memory below skill 3');
  assert.ok(w3.pieces[id].probs.banner > w3n.pieces[id].probs.banner * 1.3, 'the remembered square leans');
  let sum = 0;
  for (const q of v.pieces) if (q.owner === 'player') { sum += w3.pieces[q.id].probs.banner || 0; assert.deepEqual(Object.keys(w3.pieces[q.id].probs).sort(), Object.keys(b.pieces[q.id].probs).sort()); }
  assert.ok(Math.abs(sum - 1) < 1e-9);
  // The run passes only what its own view showed (Run.aiMemoLull reads run.aiMemo.lull).
  const run = K.fightRun(5, { floor: 4 });
  const seenOnSeven = { board: 'd1a', r: 6, c: 3 };
  run.aiMemo = { v: 1, vols: [], lull: [{ board: 'f1a', r: 7, c: 3 }, seenOnSeven] };
  assert.deepEqual(Run.aiMemoLull(run), [seenOnSeven], 'a legacy sighting cannot bias the new board');
});

test('twists: before its own shuffle a master spends no cover and uses known pieces; losses cost less before a mend; a piece a vigil named is struck; a loss that wakes it costs less', () => {
  const base = () => K.position([{ type: 'major', r: 2, c: 2, moved: true }, { type: 'captain', r: 4, c: 4, moved: true }, { type: 'banner', r: 5, c: 5 }, { type: 'mine', r: 5, c: 0 }],
    [{ type: 'colonel', r: 1, c: 2 }, { type: 'captain', r: 1, c: 4, shown: true }, { type: 'banner', r: 0, c: 5 }, { type: 'mine', r: 0, c: 4 }, { type: 'runner', r: 0, c: 0 }]);
  const atk = (s, skill) => scores(s, skill).find(x => x.m.pieceId === at(s, 1, 2).id && x.m.attack === at(s, 2, 2).id).s;
  const s = base(), plain = atk(s, 2);
  // A shuffle every 3 of their moves, two made: it fires at this move's end.
  s.twists = [{ kind: 'shuffle', every: 3 }]; s.openingArmy = { enemy: Engine.openingCount(s, 'enemy') + 2 };
  assert.deepEqual(AI.twistsDue(Engine.viewFor(s, 'enemy')), [{ kind: 'shuffle', k: 1 }]);
  assert.ok(atk(s, 2) > plain + 0.2, 'the hidden 5 spends no cover before the shuffle');
  assert.ok(Math.abs(atk(s, 1) - atk(base(), 1)) < 1e-9, 'not below skill 2');
  const known = scoreOf(scores(s, 2), [1, 4], [2, 4], s) - scoreOf(scores(base(), 2), [1, 4], [2, 4], base());
  assert.ok(Math.abs(known - AI.TWIST.known) < 1e-6, 'its known 6 is the one to use');
  // A mend due within two moves: the coin flip's loss is cheaper.
  const m = base(); m.twists = [{ kind: 'mend', every: 5 }]; m.openingArmy = { enemy: Engine.openingCount(m, 'enemy') + 3 };
  assert.ok(atk(m, 2) > atk(base(), 2), 'a mend near makes a loss cheaper');
  // A piece of yours the vigil named (seen by a twist) is struck.
  const n = base(); const q = at(n, 2, 2); q.revealed = true; q.seen = 'twist';
  const o = base(); const q2 = at(o, 2, 2); q2.revealed = true; q2.seen = 'fight';
  assert.ok(Math.abs(atk(n, 2) - atk(o, 2) - AI.TWIST.named) < 1e-6);
  // A wake by the fall of their 5: one more and it wakes, so the 5's loss is cheaper.
  const w = base(); w.wake = { side: 'enemy', when: { kind: 'fallen', type: 'colonel', n: 1 }, burst: 'shuffle', twists: [] };
  w.openingArmy = { enemy: Engine.openingCount(w, 'enemy') + 2 };
  const vw = Engine.viewFor(w, 'enemy');
  assert.equal(Engine.wakeLeft(vw), 1);
  assert.ok(atk(w, 2) > atk(base(), 2), 'a loss that wakes the master is cheaper');
});

test('signatures from the public view: the Works\' engines strike nothing on the turn they rest; a strapped piece guards nothing; the spent Jemmy thins the cover; the Kennel\'s waiting pieces count', () => {
  // Your revealed 6 is a Walking Engine beside the horrors' 5.
  const make = turn => K.position([{ type: 'captain', r: 2, c: 3, shown: true, moved: true }, { type: 'banner', r: 5, c: 5 }, { type: 'mine', r: 5, c: 0 }],
    [{ type: 'colonel', r: 1, c: 3, shown: true }, { type: 'banner', r: 0, c: 5 }, { type: 'mine', r: 0, c: 4 }, { type: 'runner', r: 0, c: 0 }], { turn, mods: { player: { engines: ['captain', 'warlord'] } } });
  // The player moves next at turnCount + 1: an even turn rests the engines.
  const rest = make(3), go = make(4);
  const here = s => { const sc = scores(s, 2); const p = at(s, 1, 3); return sc.filter(x => x.m.pieceId === p.id && !x.m.attack).map(x => x.s); };
  // On the resting turn the 5 beside your engine is in no danger where it stands, so stepping away gains nothing.
  assert.ok(Math.max(...here(rest)) < Math.max(...here(go)), 'a step away is worth less when the engine rests');
  // A strapped piece of theirs beside the Volume does not count as its guard.
  const g = K.position([{ type: 'runner', r: 2, c: 5, shown: true, moved: true }, { type: 'banner', r: 5, c: 0 }],
    [{ type: 'colonel', r: 1, c: 5, shown: true }, { type: 'banner', r: 0, c: 5 }, { type: 'runner', r: 0, c: 0 }, { type: 'major', r: 1, c: 1 }]);
  const guardStep = s => scoreOf(scores(s, 0), [1, 1], [1, 2], s);
  const free = guardStep(g);
  at(g, 1, 5).heldLoss = 5;
  assert.ok(Math.abs(free - guardStep(g) - AI.GUARD.flat) < 1e-9, 'strapped down, the 5 beside the Volume guards nothing');
  // The Jemmy spent: their hidden pieces off the back row keep less cover.
  const j = K.position([{ type: 'major', r: 2, c: 2, moved: true }, { type: 'runner', r: 4, c: 4, moved: true }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'colonel', r: 1, c: 2 }, { type: 'banner', r: 0, c: 5 }, { type: 'runner', r: 0, c: 0 }], { mods: { player: { jemmy: true } } });
  const atk = s => scores(s, 2).find(x => x.m.pieceId === at(s, 1, 2).id && x.m.attack === at(s, 2, 2).id).s;
  j.uses.player.jemmy = 1;
  const full = atk(j);
  j.uses.player.jemmy = 0;
  assert.ok(atk(j) > full, 'the cover is thinner once a lock was picked');
  // The Kennel: pieces still in the kennel are movers it has left.
  const kv = Engine.viewFor(j, 'enemy');
  const n0 = AI.moversLeft(kv, 'player');
  kv.mods = Object.assign({}, kv.mods, { player: Object.assign({}, kv.mods.player, { kennel: [{ type: 'runner' }, { type: 'runner' }] }) });
  assert.equal(AI.moversLeft(kv, 'player'), n0 + 2);
});

test('21: C.AI_SKILL holds rows 0-9: each keeps the layers before it, its temperature never rises, the skill never falls with floor, kind or the Terror hook, and the search rows are read by nothing yet', () => {
  assert.equal(C.AI_SKILL.length, 10);
  C.AI_SKILL.forEach((row, k) => assert.equal(row.skill, k));
  for (let k = 1; k < 10; k++) {
    const a = C.AI_SKILL[k - 1], b = C.AI_SKILL[k];
    assert.ok(b.temp <= a.temp && b.noise <= a.noise);
    for (const l of a.layers) assert.ok(b.layers.includes(l), `row ${k} keeps ${l}`);
  }
  const first = l => C.AI_SKILL.findIndex(r => r.layers.includes(l));
  assert.deepEqual(['seven', 'clock', 'twists', 'bluff', 'memory', 'endgame'].map(first), [2, 2, 2, 3, 3, 4]);
  for (let k = 0; k < 10; k++) assert.equal(!!C.AI_SKILL[k].search, k >= 3, `row ${k}: a search budget from skill 3`);
  for (let act = 1; act <= 6; act++) for (const kind of ['fight', 'elite', 'boss']) for (let bonus = 0; bonus < 4; bonus++) {
    assert.ok(C.aiSkillOf(act, kind, bonus + 1) >= C.aiSkillOf(act, kind, bonus));
    if (act > 1) assert.ok(C.aiSkillOf(act, kind, bonus) >= C.aiSkillOf(act - 1, kind, bonus));
    assert.ok(C.aiSkillOf(act, 'boss', bonus) >= C.aiSkillOf(act, 'fight', bonus));
    const k = C.aiSkillOf(act, kind, bonus); assert.ok(k >= 0 && k <= 9);
  }
  assert.equal(C.aiSkillOf(6, 'boss'), 7, 'the shipped game reaches skill 7 at most');
  assert.equal(C.aiProfileOf(12).row, 9);
  // The search budget changes nothing until the search pass reads it.
  for (const { view } of K.recordedViews(20, 4)) for (const k of [3, 5, 9]) {
    const a = C.aiProfileOf(k), b = Object.assign({}, a, { search: null });
    assert.deepEqual(AI.chooseMove(view, { rng: Engine.makeRng(7), profile: a }), AI.chooseMove(view, { rng: Engine.makeRng(7), profile: b }));
  }
});

test('23: the words: every row has its line, a master adds its own, the floor card names its ordinary fights\' line, and no line names a number of the table', () => {
  for (const row of C.AI_SKILL) {
    assert.ok(row.say && row.name);
    assert.ok(!/skill|level|\d\.\d|temp|noise/i.test(row.say), row.say);
    assert.ok(!/\d/.test(row.say.replace('your 1', '')), `no number in: ${row.say}`);
  }
  assert.ok(C.aiSay(2, 'boss').endsWith(C.AI_MASTER_SAY) && !C.aiSay(2, 'fight').includes(C.AI_MASTER_SAY));
  for (let act = 1; act <= 6; act++) {
    const line = C.aiFloorSay(act);
    assert.ok(line.includes(C.AI_SKILL[C.aiSkillOf(act, 'fight')].say), `Floor ${act}: ${line}`);
    assert.ok(/step sharper/.test(line));
  }
});

/* The owner's commit 9aa580d (4 Dec, "Redesign aftermath screen and keep horror tactics internal") took the horrors'
 * line off the floor card (its "Enemy tactics" entry, .floor-ai), off Fight rules (.rif-ai) and How to play's
 * "How the horrors play" section on purpose, and put a short "Hidden information" section in How to play's Rules in its
 * place. This test once waited for the floor card's line; it now checks the floor card as it stands (its master and
 * floor rules) and that the line is not shown there or in How to play. Fight rules over a fight: test/tempers.test.js
 * and test/ai-review.test.js. The words themselves (C.aiSay, C.aiFloorSay) stay in content.js, checked by test 23. */
test('the floor card and How to play keep the horrors\' line internal (9aa580d), and the floor card fits a phone (1400x1000 and 390x844)', async t => {
  let chromium = null, browser = null;
  try { ({ chromium } = require('playwright')); } catch (e) { chromium = null; }
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  const path = require('path');
  try {
    for (const vp of [{ width: 1400, height: 1000 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport: vp });
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      await page.goto('file://' + path.join(__dirname, '..', 'index.html'));
      const run = Run.newRun({ seed: 7, start: 'grandarmy' });
      run.act = 3; run.newFloor = false;
      await page.evaluate(r => localStorage.setItem('facedown.run', JSON.stringify(r)), run);
      await page.reload();
      await page.click('[data-act="continue"]');
      // The floor card as it stands: its master and floor rules, and no line on how the horrors play.
      await page.waitForSelector('.map-wrap .side .master-rules', { timeout: 5000 });
      assert.ok(await page.locator('.map-wrap .side .master-rules .map-rule-chip').count() > 0, 'the floor card lists its rules');
      assert.equal(await page.locator('.floor-ai').count(), 0, 'no "Enemy tactics" line on the floor card');
      const card = await page.locator('.map-wrap .side').textContent();
      for (const said of [C.aiFloorSay(3), C.aiSay(C.aiSkillOf(3, 'fight')), 'Enemy tactics', 'How they play here']) assert.ok(!card.includes(said), `the floor card does not say: ${said}`);
      // How to play: "Learning what they are" (the basic rules, 9 Dec 2026), and no "How the horrors play".
      await page.click('[data-act="howto"]');
      await page.waitForSelector('#modal .rules-page', { timeout: 5000 });
      const howto = await page.locator('#modal .rules-page').textContent();
      assert.ok(/Learning what they are/i.test(howto), 'How to play keeps its section on learning what they are');
      for (const said of ['How the horrors play', C.aiFloorSay(3), C.aiSay(C.aiSkillOf(3, 'fight'))]) assert.ok(!howto.includes(said), `How to play does not say: ${said}`);
      await page.keyboard.press('Escape');
      await page.waitForSelector('#modal', { state: 'detached', timeout: 5000 });
      // No horizontal scroll at phone width.
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(wide <= 1, `horizontal overflow ${wide}`);
      assert.deepEqual(errs, []);
      await page.close();
    }
  } finally { await browser.close(); }
});

test('the repetition count: Run.enemyMove keeps each position on the horrors\' own plan, never in a view; a save keeps it and drops a malformed one', () => {
  const run = K.fightRun(41, { floor: 5 });
  K.begin(run);
  const g = run.fight.game;
  for (let i = 0; i < 12 && g.phase === 'battle'; i++) {
    if (g.turn === 'player') Run.playerMove(run, K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng: Engine.makeRng(i + 3) }));
    else Run.enemyMove(run);
  }
  assert.ok(g.aiPlan && g.aiPlan.hist && Object.keys(g.aiPlan.hist).length > 0, 'positions counted');
  assert.equal(Engine.viewFor(g, 'player').aiPlan, undefined);
  assert.equal(Engine.viewFor(g, 'enemy').aiPlan, undefined);
  const saved = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.deepEqual(saved.fight.game.aiPlan.hist, g.aiPlan.hist);
  const bad = JSON.parse(JSON.stringify(run));
  bad.fight.game.aiPlan.hist = { x: 'y', 12: -1 };
  assert.equal(Run.sanitize(bad).fight.game.aiPlan.hist, undefined);
});
