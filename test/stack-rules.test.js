'use strict';
/* The stacking pass, rules stage (docs/STACKING.md stages 3 to 6): every relic's and ability's n-copy rule, for both
 * sides through one engine path. Uses and charges (3), reach and ladders (4), abilities and the contests (5), extra
 * moves and Stand down (6). The design's rule holds throughout: at one copy every fight is what it was (the outcome
 * fixture in stack.test.js, and the fightOpts path checked against hand-built opts below). */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Deduce = require('../js/deduce.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const { INFO } = Engine;

/* A hand-set 8x8 fight (the 'battle' preset: lakes at c4/c5 and f4/f5, that is [3,2], [4,2], [3,5], [4,5]). Each
 * piece: [type, r, c, quirks?]. Ids p0.. and e0.. in order. Mods are set as given (counts), then the fight's uses. */
function hand(player, enemy, mods, opts) {
  const s = Engine.createGame('battle');
  s.pieces = [];
  const mk = (id, owner, [type, r, c, quirks]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: quirks || [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const count = side => { const a = {}; for (const p of s.pieces) if (p.owner === side) a[p.type] = (a[p.type] || 0) + 1; return a; };
  s.armies = { player: count('player'), enemy: count('enemy') };
  Object.assign(s.mods.player, (mods && mods.player) || {});
  Object.assign(s.mods.enemy, (mods && mods.enemy) || {});
  if (opts && opts.start) { s.phase = 'deploy'; Engine.startBattle(s); }
  else {
    s.phase = 'battle'; s.turn = 'player';
    for (const p of s.pieces) {
      p.withdrawFrom = Engine.withdrawSources(s, p); p.withdraws = p.withdrawFrom.length;
      if (p.type === 'mine') {
        p.moveOnce = Engine.trapsWalk(s.mods[p.owner]) ? 1 : Engine.quirkN(s, p, 'creeping');
        if (Engine.hasQuirk(p, 'barbed')) p.barbs = Engine.quirkN(s, p, 'barbed');
      }
    }
    Engine.fillUses(s);
  }
  return s;
}
// The same fight with the sides' roles swapped: the player's pieces become the horrors' and the other way round,
// rows mirrored, so a rule is checked for both sides through one path.
function mirrorSpec(spec) { return spec.map(([t, r, c, q]) => [t, 7 - r, c, q]); }
const flip = o => o && { player: o.enemy, enemy: o.player };
function both(player, enemy, mods, fn, opts) {
  fn(hand(player, enemy, mods, opts), 'player', 'enemy', 'p', 'e');
  fn(hand(mirrorSpec(enemy), mirrorSpec(player), flip(mods), opts), 'enemy', 'player', 'e', 'p');
}
const fired = (ev, rule) => ev.fired.filter(e => e.rule === rule);
const byId = (s, id) => Engine.byId(s, id);
const moveTo = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const turnTo = (s, side) => { s.turn = side; s.movedThisTurn = { player: [], enemy: [] }; s.extra = { player: null, enemy: null }; };

/* ---------- Stage 3: uses and charges ---------- */
test('the use relics: n copies give n uses a fight (the Informer’s Letters two a copy, the False-Bottomed Valise, the Pilot’s Sounding Lead), on both sides', () => {
  for (const side of ['player', 'enemy']) {
    const s = hand([['banner', 7, 0]], [['banner', 0, 0]], { [side]: { counterintel: 3, elasticDefense: 2, survey: 4, fortify: 2, saltCircle: 2 } });
    assert.deepEqual([s.uses[side].counterintel, s.uses[side].elasticDefense, s.uses[side].survey, s.uses[side].fortify, s.uses[side].saltCircle], [6, 2, 4, 2, 2]);
  }
});

test('The Coal-Hole Cover x2: two traps that kill in one window are both ready to slip; one copy keeps only the latest', () => {
  for (const n of [1, 2]) {
    const s = hand([['mine', 5, 0], ['mine', 5, 7], ['major', 6, 0], ['major', 6, 7], ['banner', 7, 3]],
      [['captain', 4, 0], ['captain', 4, 7], ['banner', 0, 3], ['runner', 0, 0]], { player: { coveredPit: n } });
    turnTo(s, 'enemy');
    moveTo(s, 'e0', 5, 0);
    turnTo(s, 'enemy');
    moveTo(s, 'e1', 5, 7);
    const m = s.memo.player.coveredPit;
    assert.deepEqual(m.ids, n === 1 ? ['p1'] : ['p0', 'p1']);
  }
});

test('The Pilot’s Sounding Lead x2: two surveys a fight, and the second replaces the first one\'s counts', () => {
  const s = hand([['sapper', 4, 0], ['sapper', 4, 7], ['banner', 7, 3]],
    [['mine', 0, 1], ['runner', 0, 2], ['mine', 1, 3], ['major', 1, 4], ['banner', 0, 0]], { player: { survey: 2 } });
  Engine.useAction(s, 'player', 'survey', 'p0');
  const z1 = s.zones.player.filter(z => z.why === 'survey').length;
  turnTo(s, 'player');
  Engine.useAction(s, 'player', 'survey', 'p1');
  assert.equal(s.zones.player.filter(z => z.why === 'survey').length, z1, 'no older survey zones are left beside the new ones');
  assert.equal(s.uses.player.survey, 0);
});

test('The Runner’s Field Notes x2: two picks for each runner fielded; the Missing Courier’s Dispatch x2: one runner\'s word shows two horrors, both sides', () => {
  const s = hand([['runner', 6, 0], ['banner', 7, 3]], [['major', 1, 0], ['major', 1, 1], ['major', 1, 2], ['banner', 0, 3]], { player: { scoutReport: 2 } });
  assert.equal(Engine.scoutRoom(s, 'player'), 2);
  both([['runner', 3, 3], ['banner', 7, 0], ['major', 6, 6]], [['captain', 2, 3], ['major', 2, 4], ['colonel', 3, 4], ['banner', 0, 0], ['runner', 0, 7]],
    { player: { lastDispatch: 2 } }, (s, me, them, P, E) => {
      turnTo(s, them);
      moveTo(s, E + '0', byId(s, P + '0').r, byId(s, P + '0').c);   // their 6 takes the runner
      assert.equal(s.turn, me);
      const ts = () => Engine.ACTIONS.dispatch.targets(Engine.viewFor(s, me), me);
      assert.equal(s.memo[me].lastDispatch.list[0].left, 2);
      Engine.useAction(s, me, 'dispatch', ts()[0]);
      assert.ok(ts().length >= 1, 'the word has a second sight');
      Engine.useAction(s, me, 'dispatch', ts()[0]);
      assert.equal(s.memo[me].lastDispatch, undefined, 'spent after two');
      assert.ok(byId(s, E + '1').revealed && byId(s, E + '2').revealed);
    });
});

test('The Masonry Lens x2: each Eye shows two hidden pieces before it closes; the Hand Mirror x2 turns the Eyes; the Eyes never see a Mirror holder', () => {
  const eyes = [[3, 3]];
  const mk = (mods) => {
    const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f3a, { armies: { player: { banner: 1, major: 2 }, enemy: { banner: 1, major: 2 } }, mods }));
    s.pieces = [];
    const add = (id, owner, type, r, c) => s.pieces.push({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false, far: 0, steps: 0, quirks: [], moveOnce: 0, kills: 0, withdraws: 0, withdrawFrom: [] });
    add('p0', 'player', 'banner', 7, 0); add('p1', 'player', 'major', 5, 0); add('p2', 'player', 'major', 6, 7);
    add('e0', 'enemy', 'banner', 0, 0); add('e1', 'enemy', 'major', 2, 3); add('e2', 'enemy', 'major', 3, 4);
    s.phase = 'battle'; s.turn = 'player'; Engine.fillUses(s);
    return s;
  };
  for (const [mods, want] of [[{ player: { turnedEye: 1, eyesTurned: true } }, 1], [{ player: { turnedEye: 2, eyesTurned: true } }, 2], [{ player: { mirror: 2, eyesTurned: true } }, 1], [{ player: { mirror: 3, eyesTurned: true } }, 2]]) {
    const s = mk(mods);
    assert.deepEqual(s.eyes, eyes);
    assert.equal(Engine.eyeSights(s, 'player'), want);
    moveTo(s, 'p1', 4, 0);
    turnTo(s, 'player');
    moveTo(s, 'p1', 5, 0);
    const shown = ['e1', 'e2'].filter(id => byId(s, id).revealed).length;
    assert.equal(shown, want, JSON.stringify(mods));
  }
  // The other side holds the Mirror: a turned Eye sees none of its pieces.
  const s = mk({ player: { turnedEye: 2, eyesTurned: true }, enemy: { mirror: 1 } });
  moveTo(s, 'p1', 4, 0);
  assert.equal(byId(s, 'e1').revealed || byId(s, 'e2').revealed, false);
  assert.ok(Engine.ACTIONS.eyes.held({ mirror: 2 }) && !Engine.ACTIONS.eyes.held({ mirror: 1 }));
});

test('the Lantern x2: the first six draw-backs a fight are free (three a copy), the seventh is paid; both sides', () => {
  assert.equal(Engine.LANTERN_FREE, 3);
  both([['major', 5, 0], ['major', 5, 1], ['major', 5, 7], ['banner', 7, 3]], [['captain', 4, 0], ['captain', 4, 1], ['captain', 4, 7], ['banner', 0, 3]],
    { player: { lanternBack: 2 } }, (s, me, them, P) => {
      const paid = [];
      for (let k = 0; k < 7; k++) {
        turnTo(s, me);
        const p = byId(s, P + (k % 3)), q = s.pieces.find(x => x.owner === them && x.c === p.c && x.type === 'captain');
        const ev = moveTo(s, p.id, q.r, q.c);
        paid.push(fired(ev, 'lanternBack')[0].data.paid);
      }
      assert.deepEqual(paid, [false, false, false, false, false, false, true]);
    });
});

test('Two-faced x2: one more free disguise for the side; the Plaster Mask pays for none of it', () => {
  const s = hand([['major', 6, 0, ['twofaced', 'twofaced']], ['colonel', 6, 1], ['captain', 6, 2], ['runner', 6, 3], ['banner', 7, 3]], [['banner', 0, 0], ['major', 1, 1]],
    { player: { masks: 1, maskDebt: true } });
  s.phase = 'deploy';
  assert.equal(Engine.freeMasks(s, 'player'), 2);
  assert.ok(Engine.setMask(s, 'p1', 'captain'));
  assert.ok(Engine.setMask(s, 'p2', 'colonel'));
  assert.equal(Engine.masksOwed(s, 'player'), 0, 'two free: the count and the second copy');
  assert.ok(Engine.setMask(s, 'p3', 'major'));
  assert.equal(Engine.masksOwed(s, 'player'), 1);
});

test('The Hobnailed Boots x2: three Forward! a fight with the party\'s one, and the last two are the bonus ones', () => {
  const s = hand([['major', 6, 0], ['major', 6, 7], ['banner', 7, 3]], [['banner', 0, 0], ['major', 1, 1]], { player: { forward: 3, forcedMarch: 2 } });
  const bonus = [];
  for (let k = 0; k < 3; k++) {
    turnTo(s, 'player');
    const ev = Engine.useAction(s, 'player', 'forward', null);
    bonus.push(ev.fired[0].data.bonus);
    s.extra.player = null;
  }
  assert.deepEqual(bonus, [false, true, true]);
});

test('The Wreckers’ False Light x2: two traps may wear the Lullaby\'s face while it is hidden; once it is seen, every false one comes off', () => {
  const s = hand([['mine', 6, 0], ['mine', 6, 1], ['mine', 6, 2], ['banner', 7, 3], ['major', 7, 4]], [['banner', 0, 0], ['major', 1, 1]], { player: { falseColors: 2 } });
  s.phase = 'deploy';
  assert.ok(Engine.setMask(s, 'p0', 'banner'));
  assert.ok(Engine.setMask(s, 'p1', 'banner'));
  assert.equal(Engine.setMask(s, 'p2', 'banner'), false, 'a third is past the count');
  const one = hand([['mine', 6, 0], ['mine', 6, 1], ['banner', 7, 3]], [['banner', 0, 0]], { player: { falseColors: 1 } });
  one.phase = 'deploy';
  assert.ok(Engine.setMask(one, 'p0', 'banner'));
  assert.equal(Engine.setMask(one, 'p1', 'banner'), false, 'one copy: one false Lullaby, as ever');
  s.phase = 'battle';
  const notes = [];
  byId(s, 'p3').revealed = true;
  Engine.checkMaskContradictions(s, notes);
  assert.equal(notes.filter(n => n.kind === 'maskBroken').length, 2);
});

test('The Draft Wheel x2: on the second fall, the two fallen 1s and 2s stand up, face up, on two squares of the back row; the third raises none; both sides', () => {
  both([['assassin', 4, 0], ['runner', 4, 1], ['martyr', 4, 6], ['banner', 7, 3], ['major', 7, 7]], [['captain', 3, 0], ['captain', 3, 1], ['captain', 3, 6], ['banner', 0, 3], ['major', 0, 7]],
    { player: { conscription: 2 } }, (s, me, them, P) => {
      for (const k of [0, 1, 2]) {
        turnTo(s, me);
        const p = byId(s, P + k), q = s.pieces.find(x => x.owner === them && x.c === p.c && x.type === 'captain');
        moveTo(s, p.id, q.r, q.c);
      }
      const up = s.pieces.filter(p => p.owner === me && p.alive && p.r === Engine.backRow(s, me) && p.type !== 'banner' && p.type !== 'major');
      assert.equal(up.length, 2);
      assert.ok(up.every(p => p.revealed));
      assert.notEqual(up[0].c, up[1].c);
      assert.deepEqual(up.map(p => INFO[p.type].rank).sort(), [1, 2]);
      assert.equal(byId(s, P + '2').alive, false, 'the third fall is not a second one: the 1 stays down');
    });
  // One copy: on the second fall only the lowest of the fallen stands up.
  both([['assassin', 4, 0], ['runner', 4, 1], ['banner', 7, 3], ['major', 7, 7]], [['captain', 3, 0], ['captain', 3, 1], ['banner', 0, 3], ['major', 0, 7]],
    { player: { conscription: 1 } }, (s, me, them, P) => {
      for (const k of [1, 0]) {
        turnTo(s, me);
        const p = byId(s, P + k), q = s.pieces.find(x => x.owner === them && x.c === p.c && x.type === 'captain');
        moveTo(s, p.id, q.r, q.c);
      }
      const up = s.pieces.filter(p => p.owner === me && p.alive && p.r === Engine.backRow(s, me) && p.type !== 'banner' && p.type !== 'major');
      assert.deepEqual(up.map(p => INFO[p.type].rank), [1]);
    });
});

/* ---------- Stage 4: reach and ladders ---------- */
test('the comparison relics x2 reach two squares (the Last Telegram, the Gamekeeper’s Tripwire, Captured Orders); the line says "within 2 of"', () => {
  both([['major', 4, 3], ['banner', 7, 0]], [['colonel', 3, 3], ['captain', 1, 3], ['major', 3, 1], ['banner', 0, 7]],
    { player: { capturedOrders: 2 } }, (s, me, them, P, E) => {
      turnTo(s, me);
      const ev = moveTo(s, P + '0', byId(s, E + '0').r, byId(s, E + '0').c);
      assert.equal(ev.attack.result, 'defender');
    });
  // A won attack: your 6 takes their 5 at d4, and their 6 two squares off is compared.
  both([['captain', 4, 3], ['banner', 7, 0]], [['colonel', 3, 3], ['captain', 1, 3], ['runner', 3, 0], ['banner', 0, 7]],
    { player: { capturedOrders: 2 } }, (s, me, them, P, E) => {
      turnTo(s, me);
      const ev = moveTo(s, P + '0', byId(s, E + '0').r, byId(s, E + '0').c);
      const f = fired(ev, 'capturedOrders');
      assert.equal(f.length, 1);
      assert.deepEqual(f[0].ids.slice(1).sort(), [E + '1']);
      assert.equal(f[0].data.radius, 2);
      assert.match(C.firedText(f[0], me, s), /within 2 of/);
      assert.ok(s.facts[me][E + '1'].length > 0);
    });
});

test('Prodding Rod x2: the 3 prods the first piece in a line up to two squares off; any piece ends the line', () => {
  both([['sapper', 5, 0], ['banner', 7, 7]], [['mine', 3, 0], ['runner', 5, 3], ['banner', 0, 0]], { player: { prod: 2 } }, (s, me, them, P, E) => {
    const ts = Engine.ACTIONS.prod.targets(Engine.viewFor(s, me), me).map(t => t.at);
    assert.deepEqual(ts, [E + '0']);
  });
  const s = hand([['sapper', 5, 0], ['major', 4, 0], ['banner', 7, 7]], [['mine', 3, 0], ['banner', 0, 0]], { player: { prod: 3 } });
  assert.deepEqual(Engine.ACTIONS.prod.targets(Engine.viewFor(s, 'player'), 'player'), [], 'a friend between ends the line');
});

test('Soft Shoes x2: more copies add nothing: the 1s run as runners do, and Deduce reads "a runner or a 1" at any length', () => {
  for (const n of [1, 2]) both([['assassin', 7, 0], ['banner', 7, 7]], [['banner', 0, 7]], { player: { softShoes: n } }, (s, me, them, P) => {
    const ms = Engine.movesFor(s, byId(s, P + '0'));
    assert.equal(Math.max(...ms.map(m => Math.abs(m.r - byId(s, P + '0').r))), 7, n + ' copies: the whole column');
    assert.ok(Engine.farTypes(s.mods[me]).assassin >= 7);
  });
});

test('The Netmender’s Pincers x2: a horror with two or more of your pieces beside it fights four ranks lower; with one beside it, as ever', () => {
  both([['major', 6, 1], ['runner', 5, 0], ['banner', 7, 7]], [['captain', 5, 1], ['banner', 0, 7]], { player: { pincer: 2 } }, (s, me, them, P, E) => {
    const att = byId(s, P + '0'), def = byId(s, E + '0');
    assert.equal(Engine.pinnedBy(s, def), 2);
    assert.equal(Engine.explain(att.type, def.type, Engine.fightOpts(s, att, def)).result, 'attacker', 'the 6 fights as a 2');
  });
  const one = hand([['major', 6, 1], ['runner', 5, 0], ['banner', 7, 7]], [['captain', 5, 1], ['banner', 0, 7]], { player: { pincer: 1 } });
  assert.equal(Engine.explain('major', 'captain', Engine.fightOpts(one, 'p0', 'e0')).result, 'both', 'one copy: the 6 fights as a 4');
  const alone = hand([['major', 6, 1], ['banner', 7, 7]], [['captain', 5, 1], ['banner', 0, 7]], { player: { pincer: 3 } });
  assert.equal(Engine.explain('major', 'captain', Engine.fightOpts(alone, 'p0', 'e0')).result, 'defender', 'the attacker alone beside it: no pincer');
});

test('The Quarrymen’s Dynamite x2: a 1 striking first destroys a 5 as well; Ironclad holds against its strike at any count', () => {
  const o = (n, dq) => ({ attMods: Object.assign({}, Engine.MOD_DEFAULTS, { assassinKillsCaptain: n }), defMods: Engine.MOD_DEFAULTS, attQuirks: [], defQuirks: dq || [] });
  assert.equal(Engine.outcome('assassin', 'colonel', o(1)), 'defender');
  assert.equal(Engine.outcome('assassin', 'colonel', o(2)), 'attacker');
  assert.equal(Engine.outcome('assassin', 'major', o(2)), 'defender');
  assert.equal(Engine.outcome('assassin', 'runner', o(5)), 'attacker');
  assert.equal(Engine.outcome('assassin', 'colonel', o(2, ['iron'])), 'defender');
});

test('The Pedlar’s Barrow x2: a trap steps up to two squares in a line, never attacking, and Deduce keeps "or a trap" for it', () => {
  both([['mine', 5, 0], ['banner', 7, 7]], [['major', 2, 0], ['banner', 0, 7]], { player: { wardsMove: 2 } }, (s, me, them, P) => {
    const p = byId(s, P + '0'), ms = Engine.movesFor(s, p);
    assert.ok(ms.every(m => !m.attack));
    assert.equal(Math.max(...ms.map(m => Math.abs(m.r - p.r) + Math.abs(m.c - p.c))), 2);
    assert.equal(Engine.farTypes(s.mods[me]).mine, 2);
    turnTo(s, me);
    moveTo(s, P + '0', me === 'player' ? 3 : 4, 0);
    const d = Deduce.ofView(Engine.viewFor(s, them));
    assert.ok(d.pieces[P + '0'].probs.mine > 0);
  });
});

test('St. Wren’s Candle Stubs x2: nothing clears the traps, Forgery-sense included; x3: a trap that destroys an attacker goes face down again', () => {
  const o = (n, aq) => ({ attMods: Engine.MOD_DEFAULTS, defMods: Object.assign({}, Engine.MOD_DEFAULTS, { wardsHold: n }), attQuirks: aq || [], defQuirks: [] });
  assert.equal(Engine.outcome('major', 'mine', o(1, ['sense'])), 'attacker', 'one copy: sense clears as ever');
  assert.equal(Engine.outcome('major', 'mine', o(2, ['sense'])), 'defender');
  assert.equal(Engine.outcome('sapper', 'mine', o(2, ['sense'])), 'defender');
  both([['mine', 5, 0], ['banner', 7, 7], ['major', 7, 3]], [['captain', 4, 0], ['banner', 0, 7], ['major', 0, 0]], { player: { wardsHold: 3 } }, (s, me, them, P, E) => {
    turnTo(s, them);
    const ev = moveTo(s, E + '0', byId(s, P + '0').r, byId(s, P + '0').c);
    assert.equal(ev.attack.result, 'defender');
    assert.equal(fired(ev, 'litCorners').length, 1);
    assert.equal(byId(s, P + '0').revealed, false, 'face down again');
  });
});

test('the Catalogue and the Planchette x2 draw back from a trade too; x3 the piece that drew back goes face down', () => {
  for (const [rel, type] of [['catalogue', 'sapper'], ['planchette', 'seer']]) {
    both([[type, 5, 0], ['banner', 7, 7], ['major', 7, 3]], [[type, 4, 0], ['major', 4, 7], ['banner', 0, 7], ['major', 0, 0]], { player: { [rel]: 2 } }, (s, me, them, P, E) => {
      turnTo(s, me);
      const ev = moveTo(s, P + '0', byId(s, E + '0').r, byId(s, E + '0').c);
      assert.equal(ev.attack.result, 'withdrew', rel + ' x2 draws back from a trade');
      assert.ok(byId(s, P + '0').alive && byId(s, P + '0').revealed);
    });
    const one = hand([[type, 5, 0], ['banner', 7, 7]], [[type, 4, 0], ['banner', 0, 7]], { player: { [rel]: 1 } });
    // A seer's own draw-back takes the trade at one copy; strip it to see the relic alone.
    byId(one, 'p0').withdraws = 0; byId(one, 'p0').withdrawFrom = [];
    assert.equal(moveTo(one, 'p0', 4, 0).attack.result, 'both', 'one copy: a trade still trades');
    both([[type, 5, 0], ['banner', 7, 7], ['major', 7, 3]], [['captain', 4, 0], ['banner', 0, 7], ['major', 0, 0]], { player: { [rel]: 3 } }, (s, me, them, P) => {
      turnTo(s, me);
      const ev = moveTo(s, P + '0', 4 + (me === 'player' ? 0 : -1), 0);
      assert.equal(ev.attack.result, 'withdrew');
      assert.equal(byId(s, P + '0').revealed, false, rel + ' x3: face down again');
    });
  }
});

test('the Leaf x2: two of yours start exposed, never the Volume past the first, and one hidden horror off its back row', () => {
  for (let seed = 1; seed < 30; seed++) {
    const g = Engine.createGame(Object.assign({}, Engine.BOARDS.f1a, { armies: { player: { banner: 1, major: 3, mine: 1 }, enemy: { banner: 1, major: 3, mine: 1 } }, mods: { player: { exposeOne: 2 } }, seed }));
    Engine.placeArmy(g, 'enemy', AI.chooseSetup(g, 'enemy', Engine.makeRng(seed)));
    Engine.placeArmy(g, 'player', AI.chooseSetup(g, 'player', Engine.makeRng(seed + 1)));
    const notes = Engine.startBattle(g);
    const mine = g.pieces.filter(p => p.owner === 'player' && p.revealed), theirs = g.pieces.filter(p => p.owner === 'enemy' && p.revealed);
    assert.equal(mine.length, 2);
    assert.equal(theirs.length, 1);
    assert.ok(theirs.every(p => p.type !== 'banner' && p.r !== Engine.backRow(g, 'enemy')));
    assert.ok(notes.some(n => n.data && n.data.kind === 'leafSees'));
  }
});

test('The Thimblerigger’s Cups x2: a piece revealed without a fight may trade with an unmoved piece within three squares', () => {
  const s = hand([['major', 5, 0], ['colonel', 5, 3], ['banner', 7, 7]], [['banner', 0, 7]], { player: { shellGame: 2 } });
  Engine.withEvent(s, {}, () => Engine.reveal(s, byId(s, 'p0'), 'rule'));
  s.memo.player.shellGame.on = 0;
  const ts = Engine.ACTIONS.trade.targets(Engine.viewFor(s, 'player'), 'player').filter(t => t.src === 'shellGame');
  assert.ok(ts.some(t => t.b === 'p1'));
  const one = hand([['major', 5, 0], ['colonel', 5, 3], ['banner', 7, 7]], [['banner', 0, 7]], { player: { shellGame: 1 } });
  Engine.withEvent(one, {}, () => Engine.reveal(one, byId(one, 'p0'), 'rule'));
  one.memo.player.shellGame.on = 0;
  assert.equal(Engine.ACTIONS.trade.targets(Engine.viewFor(one, 'player'), 'player').filter(t => t.src === 'shellGame').length, 0);
});

/* ---------- Stage 5: abilities and the contests ---------- */
test('ties: the strongest single claim wins; equal claims trade; claims from different sources do not add', () => {
  const o = (aq, am, dq, dm) => ({ attMods: Object.assign({}, Engine.MOD_DEFAULTS, am), defMods: Object.assign({}, Engine.MOD_DEFAULTS, dm), attQuirks: aq || [], defQuirks: dq || [] });
  assert.equal(Engine.outcome('major', 'major', o(['steady'], {}, [], { tiesWin: 1 })), 'both');
  assert.equal(Engine.outcome('major', 'major', o(['steady', 'steady'], {}, [], { tiesWin: 1 })), 'attacker');
  assert.equal(Engine.outcome('major', 'major', o(['steady'], { tiesWin: 2 }, ['steady', 'steady'], {})), 'both');
  assert.equal(Engine.outcome('major', 'major', o([], { tiesWin: 2 }, [], { tiesWin: 1 })), 'attacker', 'the Star x2 beats a master\'s doctrine');
  // On the board: Rallying x2 beside the attacker beats a Steady defender; Steady and a formation do not add.
  both([['major', 5, 0], ['runner', 6, 1, ['rally', 'rally']], ['banner', 7, 7]], [['major', 4, 0, ['steady']], ['banner', 0, 7]], null, (s, me, them, P, E) => {
    byId(s, P + '1').r = byId(s, P + '0').r; byId(s, P + '1').c = 1;
    const x = Engine.explain('major', 'major', Engine.fightOpts(s, P + '0', E + '0'));
    assert.equal(x.result, 'attacker'); assert.deepEqual(x.by, ['rally']);
  });
  const s = hand([['major', 5, 0, ['steady']], ['runner', 5, 1], ['banner', 7, 7]], [['major', 4, 0], ['banner', 0, 7]], { player: { formation: true }, enemy: { tiesWin: 1 } });
  assert.equal(Engine.outcome('major', 'major', Engine.fightOpts(s, 'p0', 'e0')), 'both', 'Steady and a formation are one claim, not two');
});

test('one copy: the fightOpts path (counts and tie claims) gives what hand-built opts give, over thousands of random positions', () => {
  const rng = Engine.makeRng(7);
  const Q = ['steady', 'rally', 'sense', 'slayer', 'iron', 'grudge', 'barbed', 'quick', 'wary'];
  const M = ['formation', 'tiesWin', 'captainTies', 'warlordTies', 'pincer', 'wardsHold', 'assassinKillsCaptain'];
  const types = Engine.TYPES;
  let n = 0;
  for (let k = 0; k < 3000; k++) {
    const pick = () => types[Math.floor(rng() * types.length)];
    const pieces = [];
    for (let i = 0; i < 10; i++) {
      const t = pick(), qs = Q.filter(() => rng() < 0.15);
      pieces.push([t, Math.floor(rng() * 8), Math.floor(rng() * 8), qs]);
    }
    const seen = new Set(), P = [], E = [];
    pieces.forEach((x, i) => { const key = x[1] + ',' + x[2]; if (seen.has(key) || Engine.isLake(Engine.createGame('battle'), x[1], x[2])) return; seen.add(key); (i % 2 ? E : P).push(x); });
    if (!P.length || !E.length) continue;
    const mods = { player: {}, enemy: {} };
    for (const side of ['player', 'enemy']) for (const m of M) if (rng() < 0.2) mods[side][m] = 1;
    const s = hand(P, E, mods);
    const a = s.pieces.find(p => p.owner === 'player' && INFO[p.type].mover);
    if (!a) continue;
    for (const d of s.pieces.filter(p => p.owner === 'enemy')) {
      const o = Engine.fightOpts(s, a, d);
      const bare = Object.assign({}, o);
      delete bare.attN; delete bare.defN; delete bare.attTie; delete bare.defTie; delete bare.defBarbs;
      // By hand, as before the pass: a Steady from any source is one claim (the lists hold each ability once at one copy).
      bare.attQuirks = [...new Set(o.attQuirks)]; bare.defQuirks = [...new Set(o.defQuirks)];
      const x = Engine.explain(a.type, d.type, o), y = Engine.explain(a.type, d.type, bare);
      assert.deepEqual(x, y, `${a.type} on ${d.type}`);
      n++;
    }
  }
  assert.ok(n > 5000, n);
});

test('Barbed x2: the first piece that clears it falls and the trap stands (a barb spent); the next clears it and both fall; Forgery-sense x2 blunts one', () => {
  both([['sapper', 5, 0], ['sapper', 5, 1], ['banner', 7, 7], ['major', 7, 0]], [['mine', 4, 0, ['barbed', 'barbed']], ['banner', 0, 7], ['major', 0, 0]], null, (s, me, them, P, E) => {
    const trap = byId(s, E + '0');
    turnTo(s, me);
    let ev = moveTo(s, P + '0', trap.r, trap.c);
    assert.equal(ev.attack.result, 'defender');
    assert.equal(fired(ev, 'barbed').length, 1);
    assert.equal(trap.barbs, 1);
    assert.ok(trap.alive);
    turnTo(s, me);
    byId(s, P + '1').r = byId(s, P + '0').r; byId(s, P + '1').c = 0;
    ev = moveTo(s, P + '1', trap.r, trap.c);
    assert.equal(ev.attack.result, 'both');
  });
  const o = (aq, dq) => ({ attMods: Engine.MOD_DEFAULTS, defMods: Engine.MOD_DEFAULTS, attQuirks: aq, defQuirks: dq });
  assert.equal(Engine.outcome('major', 'mine', o(['sense', 'sense'], ['barbed'])), 'attacker', 'one barb blunted: cleared, the clearer lives');
  assert.equal(Engine.outcome('sapper', 'mine', o(['sense'], ['barbed'])), 'both', 'one copy of sense blunts nothing, as ever');
  assert.equal(Engine.outcome('major', 'mine', o(['sense', 'sense'], ['barbed', 'barbed'])), 'both');
});

test('Ironclad x2: one rank higher ties, two destroys; a 1 strikes in vain; Giant-killer x2 strikes through Ironclad x1; Grudge x2 takes an Ironclad killer down', () => {
  const o = (aq, dq) => ({ attMods: Engine.MOD_DEFAULTS, defMods: Engine.MOD_DEFAULTS, attQuirks: aq, defQuirks: dq });
  assert.equal(Engine.outcome('colonel', 'major', o([], ['iron', 'iron'])), 'both');
  assert.equal(Engine.outcome('captain', 'major', o([], ['iron', 'iron'])), 'attacker');
  assert.equal(Engine.outcome('colonel', 'major', o([], ['iron'])), 'attacker', 'one copy: plain rank order');
  assert.equal(Engine.outcome('major', 'colonel', o(['iron', 'iron'], [])), 'both', 'an Ironclad attacker outranked by one ties');
  assert.equal(Engine.outcome('major', 'warlord', o(['slayer', 'slayer'], ['iron'])), 'attacker');
  assert.equal(Engine.outcome('major', 'warlord', o(['slayer'], ['iron'])), 'defender');
  assert.equal(Engine.outcome('major', 'captain', o(['slayer', 'slayer'], [])), 'attacker', 'Giant-killer x2 reaches the 6');
  assert.equal(Engine.outcome('runner', 'captain', o(['grudge', 'grudge'], ['iron'])), 'both');
  assert.equal(Engine.outcome('runner', 'captain', o(['grudge'], ['iron'])), 'defender', 'one copy: Ironclad holds');
});

test('Light-footed x2 moves three squares; Wary x2 draws back twice; Creeping x2 steps twice; both sides', () => {
  both([['major', 7, 0, ['quick', 'quick']], ['banner', 7, 7]], [['banner', 0, 7]], null, (s, me, them, P) => {
    const p = byId(s, P + '0');
    assert.equal(Math.max(...Engine.movesFor(s, p).map(m => Math.abs(m.r - p.r))), 3);
  });
  both([['major', 5, 0, ['wary', 'wary']], ['major', 5, 7], ['banner', 7, 3]], [['captain', 4, 0], ['banner', 0, 3]], null, (s, me, them, P, E) => {
    assert.equal(byId(s, P + '0').withdraws, 2);
    for (let k = 0; k < 2; k++) { turnTo(s, me); assert.equal(moveTo(s, P + '0', byId(s, E + '0').r, 0).attack.result, 'withdrew'); }
    turnTo(s, me);
    assert.equal(moveTo(s, P + '0', byId(s, E + '0').r, 0).attack.result, 'defender');
  });
  both([['mine', 5, 0, ['creeping', 'creeping']], ['major', 6, 7], ['banner', 7, 3]], [['banner', 0, 3], ['major', 0, 7]], null, (s, me, them, P) => {
    const p = byId(s, P + '0'), dir = me === 'player' ? -1 : 1;
    turnTo(s, me); moveTo(s, p.id, p.r + dir, 0);
    turnTo(s, me); moveTo(s, p.id, p.r + dir, 0);
    assert.equal(Engine.movesFor(s, p).length, 0, 'two steps spent');
  });
});

test('Fleet x2: after a run that does not attack, the piece may run again at once (or stand down, X); never a third time', () => {
  both([['major', 7, 0, ['fleet', 'fleet']], ['major', 6, 7], ['banner', 7, 3]], [['banner', 0, 3], ['major', 0, 7]], null, (s, me, them, P) => {
    const p = byId(s, P + '0'), dir = me === 'player' ? -1 : 1;
    turnTo(s, me);
    const ev = moveTo(s, p.id, p.r + 3 * dir, 0);
    assert.equal(fired(ev, 'fleet').length, 1);
    assert.equal(s.turn, me);
    assert.ok(Engine.canAction(s, me, 'standDown'));
    const sd = Engine.useAction(s, me, 'standDown', null);
    assert.ok(sd && s.turn === them);
    turnTo(s, me);
    const ev2 = moveTo(s, p.id, p.r + 2 * dir, 0);
    assert.equal(fired(ev2, 'fleet').length, 0, 'once a fight for each copy past the first');
  });
  const one = hand([['major', 7, 0, ['fleet']], ['banner', 7, 3]], [['banner', 0, 3], ['major', 0, 7]], null);
  moveTo(one, 'p0', 4, 0);
  assert.equal(one.turn, 'enemy', 'one copy runs once, as ever');
});

test('Shade x2 hides again after destroying an attacker too; x3 once after a draw-back; Marked x3 is never hidden', () => {
  both([['captain', 5, 0, ['shade', 'shade']], ['banner', 7, 7], ['major', 7, 0]], [['major', 4, 0], ['banner', 0, 7], ['major', 0, 0]], null, (s, me, them, P, E) => {
    turnTo(s, them);
    moveTo(s, E + '0', byId(s, P + '0').r, 0);
    assert.equal(byId(s, P + '0').revealed, false);
  });
  const s = hand([['major', 5, 0, ['shade', 'shade', 'shade', 'wary']], ['banner', 7, 7]], [['captain', 4, 0], ['banner', 0, 7]], null);
  const ev = moveTo(s, 'p0', 4, 0);
  assert.equal(ev.attack.result, 'withdrew');
  assert.equal(byId(s, 'p0').revealed, false, 'x3: hidden after a draw-back');
  const m = hand([['captain', 5, 0, ['shade', 'marked', 'marked', 'marked']], ['banner', 7, 7]], [['major', 4, 0], ['banner', 0, 7]], null);
  moveTo(m, 'p0', 4, 0);
  assert.equal(byId(m, 'p0').revealed, true, 'Marked x3: nothing hides it');
  assert.equal(Engine.hideable(byId(m, 'p0')), false);
});

test('Marked x2: the piece starts revealed with its abilities shown to the other side; one Mark shows only its rank', () => {
  for (const [marks, shown] of [[1, false], [2, true]]) {
    const s = hand([['major', 6, 0, ['steady'].concat(Array(marks).fill('marked'))], ['banner', 7, 7]], [['banner', 0, 7], ['major', 1, 1]], null, { start: true });
    const v = Engine.viewFor(s, 'enemy').pieces.find(p => p.id === 'p0');
    assert.equal(v.revealed, true);
    assert.equal(v.quirks.includes('steady'), shown);
  }
});

/* ---------- Stage 6: extra moves ---------- */
test('Take Up the Sword x3: the avenger moves four times (past three a turn), may stand down from its second extra move, and one copy is as ever; both sides', () => {
  both([['captain', 4, 0], ['major', 5, 0], ['banner', 7, 7], ['runner', 7, 3]], [['warlord', 3, 0], ['banner', 0, 7], ['major', 0, 3]], { player: { vengeance: 3 } }, (s, me, them, P, E) => {
    turnTo(s, them);
    moveTo(s, E + '0', byId(s, P + '0').r, 0);   // their 7 takes the 6; the 4 beside it may avenge
    assert.equal(s.turn, me);
    const a = byId(s, P + '1');
    const free = (p) => Engine.movesFor(s, p).find(m => !m.attack);
    let moves = 0;
    moveTo(s, a.id, free(a).r, free(a).c); moves++;
    assert.equal(s.extra[me].src, 'vengeance');
    assert.ok(!Engine.canAction(s, me, 'standDown'), 'the first extra move is the one-copy one');
    while (s.turn === me && s.extra[me]) { moveTo(s, a.id, free(a).r, free(a).c); moves++; if (moves === 2) assert.ok(Engine.canAction(s, me, 'standDown')); }
    assert.equal(moves, 4);
    assert.equal(s.turn, them);
  });
  const one = hand([['captain', 4, 0], ['major', 5, 0], ['banner', 7, 7]], [['warlord', 3, 0], ['banner', 0, 7]], { player: { vengeance: 1 } });
  turnTo(one, 'enemy'); moveTo(one, 'e0', 4, 0);
  moveTo(one, 'p1', 6, 0);
  assert.ok(one.extra.player && !one.extra.player.counted && !one.extra.player.standDown);
  assert.equal(Engine.canAction(one, 'player', 'standDown'), false);
  moveTo(one, 'p1', 6, 1);
  assert.equal(one.turn, 'enemy');
  assert.equal(Engine.doubleMovers(Engine.viewFor(one, 'enemy'), 'player').times, undefined, 'one copy: two moves, as ever');
});

test('extra moves are bounded: the horrors\' maxMoves stays within three plus their living pieces, a chain within chainBound; the AI stands down when no move pays', () => {
  const s = hand([['captain', 4, 0], ['major', 5, 0], ['banner', 7, 7]], [['warlord', 3, 0], ['banner', 0, 7]], { player: { vengeance: Engine.MANY, chain: Engine.MANY } });
  // Your turn has no cap of moves (the owner, 7 December 2026); the horrors' does.
  assert.equal(Engine.maxMoves(s, 'player'), Infinity);
  s.mods.enemy.chain = Engine.MANY;
  assert.ok(Engine.maxMoves(s, 'enemy') <= 3 + 2);
  delete s.mods.enemy.chain;
  assert.ok(Engine.chainBound(s, 'player') <= 64 + 2);
  turnTo(s, 'enemy'); moveTo(s, 'e0', 4, 0);
  moveTo(s, 'p1', 6, 0);
  assert.ok(s.extra.player.left <= Engine.chainBound(s, 'player'));
  moveTo(s, 'p1', 5, 0);
  // The avenger stands beside their 7 with a chain left: the AI weighs each move against standing still.
  const v = Engine.viewFor(s, 'player');
  assert.ok(Engine.ACTIONS.standDown.canUse(v, 'player'));
  const a = AI.chooseAction(v, { rng: Engine.makeRng(3) });
  if (a) assert.equal(a.id, 'standDown');
  // A whole fight with Take Up the Sword and Fleet at MANY on both sides ends, and nothing throws.
  const g = Engine.createGame(Object.assign({}, Engine.BOARDS.f2a, { armies: { player: { warlord: 1, captain: 1, colonel: 1, major: 2, runner: 2, mine: 1, banner: 1 }, enemy: { warlord: 1, captain: 1, colonel: 1, major: 2, runner: 2, mine: 1, banner: 1 } },
    mods: { player: { vengeance: Engine.MANY }, enemy: { vengeance: Engine.MANY } }, seed: 99 }));
  Engine.placeArmy(g, 'enemy', AI.chooseSetup(g, 'enemy', Engine.makeRng(1)));
  Engine.placeArmy(g, 'player', AI.chooseSetup(g, 'player', Engine.makeRng(2)));
  for (const p of g.pieces) if (p.type !== 'mine' && p.type !== 'banner') p.quirks = Array(20).fill('fleet');
  Engine.startBattle(g);
  const rng = Engine.makeRng(5);
  let plies = 0;
  while (g.phase === 'battle' && plies++ < 2000) {
    const side = g.turn;
    if (Engine.canAction(g, side, 'standDown') && rng() < 0.2) { Engine.useAction(g, side, 'standDown', null); continue; }
    const ms = Engine.legalMoves(g, side);
    Engine.applyMove(g, ms[Math.floor(rng() * ms.length)]);
    assert.ok(g.movedThisTurn[side].length <= Engine.chainBound(g, side) + Engine.maxMoves(g, side));
  }
  assert.equal(g.phase, 'over');
});

test('the new firings have their names, kinds, tips and sentences of at most 100 characters', () => {
  const g = Engine.createGame('skirmish');
  for (const id of ['barbed', 'litCorners', 'fleet', 'standDown']) {
    assert.ok(C.RULE_NAMES[id] && C.RULE_TIPS[id] && C.FIRED[id], id);
    for (const data of [{}, { left: 2 }, { drew: true }]) {
      const e = { rule: id, side: 'player', ids: [], data, seen: 'all' };
      for (const o of ['player', 'enemy']) assert.ok(C.firedText(e, o, g).length <= 100, id);
    }
  }
  for (const rule of ['catalogue', 'planchette']) for (const o of ['player', 'enemy']) assert.ok(C.firedText({ rule, side: 'player', ids: [], data: { kind: 'rehide', type: 'sapper' } }, o, g).length <= 100);
  assert.equal(Engine.ACTIONS.standDown.key, 'X');
});

test('decide stays quick with the counts: a million outcomes from fightOpts in well under three seconds', () => {
  const rng = Engine.makeRng(3), cs = [];
  const Q = ['steady', 'rally', 'sense', 'slayer', 'iron', 'grudge', 'barbed'];
  for (let k = 0; k < 400 && cs.length < 100; k++) {
    const P = [], E = [], seen = new Set();
    for (let i = 0; i < 16; i++) {
      const r = Math.floor(rng() * 8), c = Math.floor(rng() * 8);
      if (seen.has(r + ',' + c) || [[3, 2], [4, 2], [3, 5], [4, 5]].some(([a, b]) => a === r && b === c)) continue;
      seen.add(r + ',' + c);
      (i % 2 ? E : P).push([Engine.TYPES[Math.floor(rng() * 11)], r, c, Q.filter(() => rng() < 0.15)]);
    }
    const s = hand(P, E, { player: { formation: rng() < 0.3 }, enemy: { tiesWin: rng() < 0.2 ? 1 : 0 } });
    const a = s.pieces.find(p => p.owner === 'player' && INFO[p.type].mover), d = s.pieces.find(p => p.owner === 'enemy');
    if (a && d) cs.push([a.type, d.type, Engine.fightOpts(s, a, d)]);
  }
  const t0 = process.hrtime.bigint();
  let x = 0;
  for (let k = 0; k < Math.ceil(1e6 / cs.length); k++) for (const [a, d, o] of cs) x += Engine.outcome(a, d, o).length;
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  assert.ok(x > 0 && ms < 3000, `${ms} ms`);
});
