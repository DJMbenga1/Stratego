'use strict';
/* The review of the AI pass (P3-P8): regressions for what two reviewers found. A master's shuffle no longer leaves the
 * plan's roles and bait on the wrong pieces; the end card names only answers that could act; the search's 'volume' gate
 * reads public facts only (its think time shows on the screen); Fight rules and the enemy-view overlay over the end card
 * say what was played; an older placed fight with no temperament in its plan names none. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const Search = require('../js/search.js');
const K = require('./ai-kit.js');

const P = k => C.aiProfileOf(k, 'fight');
const at = (s, r, c) => s.pieces.find(p => p.alive && p.r === r && p.c === c);

test('a master\'s shuffle: the plan\'s roles and bait hold only on the type they were given for, and a shuffle through the run drops them', () => {
  let changed = 0, dropped = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const run = K.fightRun(seed, { floor: 2, kind: 'boss', boss: 'lodger' });
    K.begin(run);
    const g = run.fight.game, pl = g.aiPlan;
    assert.ok(pl && pl.kinds, 'the plan keeps the type of each role');
    for (const id of Object.keys(pl.roles)) assert.equal(pl.kinds[id], g.pieces.find(p => p.id === id).type);
    if (pl.bait != null) assert.equal(pl.kinds[pl.bait], g.pieces.find(p => p.id === pl.bait).type);
    // The shuffle alone (as the engine deals it): a role whose piece changed type no longer holds, and its stay is not
    // charged: the scores equal those with no role on it.
    const copy = JSON.parse(JSON.stringify(pl));
    Engine.shuffleHidden(g, 'enemy');
    const view = Engine.viewFor(g, 'enemy');
    const bare = Object.assign({}, copy, { roles: {} });
    delete bare.bait;
    for (const id of Object.keys(copy.roles)) {
      const p = view.pieces.find(q => q.id === id);
      if (p.type === copy.kinds[id]) continue;
      changed++;
      assert.equal(AI.planHolds(copy, p), false, `${copy.roles[id]} on a ${p.type}, given for a ${copy.kinds[id]}`);
      const a = AI.scoreMoves(view, { profile: P(4), noise: false, plan: copy }).filter(x => x.m.pieceId === id);
      const b = AI.scoreMoves(view, { profile: P(4), noise: false, plan: Object.assign({}, bare, { roles: Object.fromEntries(Object.entries(copy.roles).filter(([k]) => k !== id)), kinds: copy.kinds }) }).filter(x => x.m.pieceId === id);
      for (const x of a) {
        const y = b.find(z => z.m.r === x.m.r && z.m.c === x.m.c);
        assert.ok(Math.abs(x.s - y.s) < 1e-9, `no stay charged on the ${p.type} that was a ${copy.kinds[id]} (${x.s} vs ${y.s})`);
      }
    }
  }
  assert.ok(changed >= 6, `the shuffle changed the type under ${changed} roles`);
  // Through the run: a shuffle after one horror loss; after it no hidden piece of theirs keeps a role or the bait.
  for (const seed of [1, 2, 3]) {
    const run = K.fightRun(seed, { floor: 2, kind: 'boss', boss: 'lodger' });
    K.begin(run);
    const g = run.fight.game;
    g.twists = [{ kind: 'shuffle', every: 1 }];
    g.openingArmy.enemy++;
    for (let i = 0; i < 12 && g.phase === 'battle'; i++) {
      const ev = g.turn === 'player'
        ? Run.playerMove(run, K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng: Engine.makeRng(seed * 31 + i) }))
        : Run.enemyMove(run);
      if (!ev || !ev.shuffled) continue;
      dropped++;
      const pl = g.aiPlan;
      for (const p of g.pieces) if (p.owner === 'enemy' && p.alive && !p.revealed) {
        assert.equal(pl.roles[p.id], undefined, 'no role on a shuffled piece');
        assert.notEqual(pl.bait, p.id, 'no bait on a shuffled piece');
      }
      // A save keeps the kinds of what is left, and only the horrors' own.
      const saved = Run.sanitize(JSON.parse(JSON.stringify(run))).fight.game.aiPlan;
      for (const id of Object.keys(saved.kinds || {})) assert.equal(g.pieces.find(p => p.id === id).owner, 'enemy');
    }
  }
  assert.ok(dropped >= 3, `shuffles through the run: ${dropped}`);
  // An older plan with no kinds keeps its roles as they were.
  assert.equal(AI.planHolds({ roles: { a: 'sentinel' } }, { id: 'a', type: 'warlord' }), true);
});

test('the end card names only answers that could act: disguises only while a face from the start stands, the Shaft only with their Volume beside water', () => {
  // Disguises: a face from the start, which the horrors' own marks doubt (AI.faceDoubt), so the face answer acts.
  const s = K.position(
    [{ type: 'runner', r: 2, c: 2 }, { type: 'banner', r: 5, c: 5 }, { type: 'mine', r: 5, c: 4 }, { type: 'sapper', r: 4, c: 3, moved: true }, { type: 'captain', r: 5, c: 2 }],
    [{ type: 'captain', r: 1, c: 2 }, { type: 'banner', r: 0, c: 5 }, { type: 'mine', r: 0, c: 4 }, { type: 'runner', r: 1, c: 0 }],
    { turn: 6, mods: { player: { masks: 1 } } });
  const plain = Engine.viewFor(s, 'enemy');
  assert.ok(!AI.answersHeld(plain, 'player').includes('masks'), 'no face worn: not held');
  const face = at(s, 2, 2);
  face.mask = 'captain';
  const v = Engine.viewFor(s, 'enemy');
  assert.ok(AI.answersHeld(v, 'player').includes('masks'), 'held');
  assert.ok(AI.answersActing(v, 'player').includes('masks'), 'and answered: their marks doubt the face');
  // Under the Wreckers’ False Light the face is doubted by Deduce itself, and both face answers act.
  s.mods.player.falseColors = 1;
  const v2 = Engine.viewFor(s, 'enemy');
  const acting = AI.answersActing(v2, 'player');
  assert.ok(acting.includes('falseColors') && acting.includes('masks'), JSON.stringify(acting));
  // The Shaft: answered only with their Volume beside water.
  const shaft = lakes => {
    const t = K.position(
      [{ type: 'major', r: 4, c: 2 }, { type: 'banner', r: 5, c: 5 }],
      [{ type: 'captain', r: 1, c: 2 }, { type: 'banner', r: 0, c: 3 }],
      { turn: 4, lakes, mods: { player: { shaft: 1 } } });
    t.uses.player.shaft = 1;
    const w = Engine.viewFor(t, 'enemy');
    assert.ok(AI.answersHeld(w, 'player').includes('shaft'), 'held, with a use left');
    return AI.answersActing(w, 'player').includes('shaft');
  };
  assert.equal(shaft([]), false, 'no water beside their Volume');
  assert.equal(shaft([[0, 2]]), true, 'water beside it');
  // In a fight: Burglars' disguises are written into the plan's answers only while one of their faces from the start stands.
  let fights = 0;
  for (const seed of [1, 2, 3, 4]) {
    const run = K.fightRun(seed, { floor: 3, start: 'burglars' });
    K.begin(run);
    const g = run.fight.game;
    if (!(Engine.copies(g.mods.player, 'masks') > 0) || g.mods.player.falseColors) continue;
    fights++;
    const worn = g.pieces.some(p => p.owner === 'player' && p.mask);
    for (let i = 0; i < 30 && g.phase === 'battle'; i++) {
      if (g.turn === 'player') Run.playerMove(run, K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng: Engine.makeRng(seed * 7 + i) }));
      else Run.enemyMove(run);
    }
    if (!worn) assert.ok(!(g.aiPlan.answered || []).includes('masks'), `seed ${seed}: ${JSON.stringify(g.aiPlan.answered)}`);
  }
  assert.ok(fights >= 1, 'a Burglars fight with disguises');
});

test('a face from the start that a disguise may wear: the horrors\' marks doubt it, your pencil marks (Deduce) trust it', () => {
  const Deduce = require('../js/deduce.js');
  // Your runner at (2,2) wears your captain's face; your captain hides at (5,2).
  const make = (mods, faceOn) => {
    const s = K.position(
      [{ type: 'runner', r: 2, c: 2 }, { type: 'banner', r: 5, c: 5 }, { type: 'mine', r: 5, c: 4 }, { type: 'sapper', r: 4, c: 3 }, { type: 'captain', r: 5, c: 2 }],
      [{ type: 'captain', r: 1, c: 2 }, { type: 'banner', r: 0, c: 5 }, { type: 'mine', r: 0, c: 4 }, { type: 'runner', r: 1, c: 0 }],
      { turn: 6, mods: { player: mods } });
    if (faceOn) at(s, 2, 2).mask = 'captain';
    return s;
  };
  const sum = probs => Object.values(probs).reduce((a, x) => a + x, 0);
  // One free disguise and one face: a lie with chance DISGUISE.use.
  const s = make({ masks: 1 }, true), v = Engine.viewFor(s, 'enemy'), face = at(s, 2, 2), cap = at(s, 5, 2);
  const b = AI.beliefs(v), d = Deduce.ofView(v);
  assert.ok(d.pieces[face.id].known, 'Deduce trusts the face');
  assert.ok(b.pieces[face.id].doubted, 'the horrors doubt it');
  assert.ok(Math.abs(b.pieces[face.id].probs.captain - (1 - AI.DISGUISE.use)) < 1e-9, JSON.stringify(b.pieces[face.id].probs));
  assert.ok((b.pieces[face.id].probs.runner || 0) > 0 && (b.pieces[face.id].probs.banner || 0) > 0, 'any other kind under it');
  assert.ok((b.pieces[cap.id].probs.captain || 0) > 0 && !(d.pieces[cap.id].probs.captain > 0), 'the real captain may be a hidden piece');
  for (const id in b.pieces) assert.ok(Math.abs(sum(b.pieces[id].probs) - 1) < 1e-9, id);
  assert.equal(b.remaining.captain, 1);
  assert.ok(Math.abs(Deduce.distOf(b, v.pieces.find(p => p.id === face.id)).captain - (1 - AI.DISGUISE.use)) < 1e-9, 'distOf reads the doubt');
  // Your own view is not touched: your marks of the horrors are Deduce's.
  const vp = Engine.viewFor(s, 'player');
  assert.deepEqual(AI.beliefs(vp), Deduce.ofView(vp));
  // No disguises held: the face is trusted.
  const v0 = Engine.viewFor(make({}, true), 'enemy');
  assert.ok(AI.beliefs(v0).pieces[face.id].known);
  // The Leaf of the Forty-first Volume shows one of yours true at the start (here your trap): a lone face is its, never
  // a disguise; beside a worn one, the one lie is shared between the two faces.
  const leaf = make({ masks: 1, exposeOne: 1 }, false), trap = at(leaf, 5, 4);
  const vl = Engine.viewFor(leaf, 'enemy');
  assert.ok(trap.revealed && AI.beliefs(vl).pieces[trap.id].known, 'the Leaf\'s face alone');
  const vl2 = Engine.viewFor(make({ masks: 1, exposeOne: 1 }, true), 'enemy'), bl = AI.beliefs(vl2);
  assert.ok(bl.pieces[face.id].doubted && bl.pieces[trap.id].doubted);
  assert.ok(Math.abs(bl.pieces[face.id].probs.captain - (1 - AI.DISGUISE.use / 2)) < 1e-9, JSON.stringify(bl.pieces[face.id].probs));
  // The evidence first: your Volume wears your 7's face while your real 7 walks. Trusting the face leaves one still
  // piece for your Volume and your trap, so Deduce drops every move's evidence; the horrors' marks keep the moves and
  // read the face as the lie it must be.
  const ev = K.position(
    [{ type: 'banner', r: 5, c: 0 }, { type: 'mine', r: 5, c: 1 }, { type: 'warlord', r: 4, c: 3, moved: true }, { type: 'runner', r: 4, c: 5, moved: true }],
    [{ type: 'captain', r: 1, c: 2 }, { type: 'banner', r: 0, c: 5 }, { type: 'mine', r: 0, c: 4 }, { type: 'runner', r: 1, c: 0 }],
    { turn: 6, mods: { player: { masks: 1 } } });
  const vol0 = at(ev, 5, 0);
  vol0.mask = 'warlord';
  const ve = Engine.viewFor(ev, 'enemy'), de = Deduce.ofView(ve), be = AI.beliefs(ve);
  assert.ok(de.dropped.includes('moved') && de.pieces[vol0.id].known, 'your marks keep the face and lose the moves');
  assert.deepEqual(be.dropped, [], 'theirs keep every move');
  assert.ok(be.pieces[vol0.id].doubted && !(be.pieces[vol0.id].probs.warlord > 0), JSON.stringify(be.pieces[vol0.id].probs));
  assert.ok(Math.abs(be.pieces[vol0.id].probs.banner - 0.5) < 1e-9 && !(be.pieces[at(ev, 4, 3).id].probs.banner > 0), 'the walker is no Volume');
  // A face of the Volume is never doubted (only the Wreckers\' False Light may wear it, and Deduce doubts those).
  const sv = make({ masks: 1 }, false);
  const vol = at(sv, 5, 5);
  vol.revealed = true; vol.seen = 'start';
  assert.ok(AI.beliefs(Engine.viewFor(sv, 'enemy')).pieces[vol.id].known);
});

test('the search\'s volume gate reads public facts only: two games that differ only in where their Volume hides open it alike', () => {
  // The horrors' Volume at (0,5) or (0,0), the rest the same in the other side's eyes (both unmoved and hidden); your
  // mover within three of (0,0) only. The gate opens or not alike in both, whichever is the Volume.
  const make = volAt => K.position(
    [{ type: 'major', r: 2, c: 0, moved: true }, { type: 'banner', r: 5, c: 5 }, { type: 'mine', r: 5, c: 4 }],
    [{ type: volAt === 0 ? 'banner' : 'mine', r: 0, c: 0 }, { type: volAt === 0 ? 'mine' : 'banner', r: 0, c: 5 }, { type: 'captain', r: 1, c: 3 }, { type: 'runner', r: 1, c: 4, moved: true }],
    { turn: 10 });
  const gate = s => {
    const v = Engine.viewFor(s, 'enemy');
    const scored = AI.scoreMoves(v, { profile: P(4), noise: false }).sort((a, b) => b.s - a.s);
    return Search.gateOpen(v, scored, AI.weighBeliefs(v, AI.beliefs(v), P(4), null), ['volume']);
  };
  assert.equal(gate(make(0)), gate(make(5)), 'the same, wherever the Volume is');
  assert.equal(gate(make(0)), true, 'your mover beside a piece that may be the Volume');
  // Far from every piece the other side could take for the Volume, it stays shut.
  const far = K.position(
    [{ type: 'major', r: 5, c: 0, moved: true }, { type: 'banner', r: 5, c: 5 }, { type: 'mine', r: 5, c: 4 }],
    [{ type: 'banner', r: 0, c: 5 }, { type: 'captain', r: 1, c: 3 }, { type: 'runner', r: 1, c: 4, moved: true }],
    { turn: 10 });
  assert.equal(gate(far), false);
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'search.js'), 'utf8');
  const body = src.slice(src.indexOf('function gateOpen'), src.indexOf('const keyOf'));
  assert.ok(!/info\.guard/.test(body), 'no gate on the guard term (it reads where the Volume really is)');
});

test('Fight rules over the end card and an older placed fight: the temperament is the one played (or none), never drawn again', () => {
  let n = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const run = K.fightRun(seed, { floor: 3 });
    K.begin(run);
    const g = run.fight.game, f = run.fight;
    const played = g.aiPlan.temper;
    for (let i = 0; i < 200 && g.phase === 'battle'; i++) {
      if (g.turn === 'player') Run.playerMove(run, K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng: Engine.makeRng(seed * 13 + i) }));
      else Run.enemyMove(run);
    }
    // ui.lastFight as finishFight builds it, the descent's memo already holding the temperament played.
    const last = { game: g, name: f.name, kind: f.kind, boss: f.boss };
    if (g.phase === 'over') { Run.endFight(run); n++; }
    const tp = Run.aiTemper(run, last);
    assert.equal(tp && tp.temper, played, `seed ${seed}`);
  }
  assert.ok(n >= 4, `fights ended: ${n}`);
  // An older save: a placed fight whose plan has no temperament plays none, and Fight rules names none.
  const run = K.fightRun(5, { floor: 5 });
  K.begin(run);
  const old = Run.sanitize(JSON.parse(JSON.stringify(run)));
  delete old.fight.game.aiPlan; delete old.fight.temper; delete old.fight.mirror;
  assert.equal(Run.aiTemper(old), null, 'no plan: no temperament');
  const old2 = Run.sanitize(JSON.parse(JSON.stringify(run)));
  delete old2.fight.game.aiPlan.temper; delete old2.fight.temper;
  assert.equal(Run.aiTemper(old2), null, 'a plan with no temperament: none');
  // The ui keeps what was played, and the profile and memory the end card's beliefs were weighed with.
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  const fin = ui.slice(ui.indexOf('function finishFight'), ui.indexOf('function finishFight') + 1200);
  for (const k of ['skill', 'prof', 'memo', 'seed']) assert.ok(new RegExp(`ui\\.lastFight = \\{[^}]*\\b${k}\\b`).test(fin), `ui.lastFight keeps ${k}`);
  const eb = ui.slice(ui.indexOf('const enemyBelief'), ui.indexOf('const enemyBelief') + 600);
  assert.ok(/L\.prof/.test(eb) && /L\.memo/.test(eb), 'the overlay over the end card weighs as the end card did');
});

test('over the end card in the browser: Fight rules keeps the temperament hidden, opened before the horrors\' last move (1400x1000 and 390x844)', async t => {
  let chromium = null, browser = null;
  try { ({ chromium } = require('playwright')); } catch (e) { chromium = null; }
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    for (const vp of [{ width: 1400, height: 1000 }, { width: 390, height: 844 }]) {
      // The horrors' next move takes the undefended Lullaby.
      const run = K.fightRun(3, { floor: 3 });
      K.begin(run);
      const g = run.fight.game;
      for (let i = 0; i < 6 && g.phase === 'battle'; i++) {
        if (g.turn === 'player') Run.playerMove(run, K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng: Engine.makeRng(i + 1) }));
        else Run.enemyMove(run);
      }
      // The player's turn played out (a starting tactic may give it an extra action or two).
      for (let k = 0; g.turn !== 'enemy' && g.phase === 'battle' && k < 12; k++) Run.playerMove(run, K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng: Engine.makeRng(99 + k) }));
      assert.equal(g.turn, 'enemy');
      const lullaby = g.pieces.find(p => p.owner === 'player' && p.type === 'banner');
      const capture = Engine.legalMoves(g, 'enemy').find(m => !m.attack);
      lullaby.r = capture.r; lullaby.c = capture.c; lullaby.revealed = true;
      const played = g.aiPlan.temper, mirror = !!g.aiPlan.mirror;
      const page = await browser.newPage({ viewport: vp });
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      await page.goto('file://' + path.join(__dirname, '..', 'index.html'));
      await page.evaluate(r => localStorage.setItem('facedown.run', JSON.stringify(r)), run);
      await page.reload();
      await page.click('[data-act="continue"]');
      await page.keyboard.press('t');
      await page.waitForSelector('#fight-rules-heading', { timeout: 5000 });
      // The horrors' move ends the fight with Fight rules still open.
      await page.waitForSelector('.endbox.aftermath', { timeout: 15000, state: 'attached' });
      await page.waitForTimeout(300);
      assert.equal(await page.locator('.rif-temper').count(), 0);
      assert.ok(!(await page.locator('.endbox').textContent()).includes('How they played'));
      assert.deepEqual(errs, []);
      await page.close();
    }
  } finally { await browser.close(); }
});
