'use strict';
/* The review of the merge of main into the stacking pass: the Hymn keeps every copy of the abilities it fuses, as the
 * Binding does; a piece the Hymn sings away does not rise by Drowned; Drowned does not spend a rising on a piece
 * the Draft Wheel has stood up (nor does the Draft Wheel spend one on a piece Drowned will raise); steam shows in the other
 * side's view only on a piece face up whose engine is public; Grudge's and Hollow's stack lines say what the revenge
 * rule does; and the action buttons' hover cards show one card a stacked relic, with its count's line. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

function hand(player, enemy, mods) {
  const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f1a, { lakes: [], eyes: [], armies: { player: {}, enemy: {} } }));
  s.pieces = [];
  const mk = (id, owner, [type, r, c]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const count = side => { const a = {}; for (const p of s.pieces) if (p.owner === side) a[p.type] = (a[p.type] || 0) + 1; return a; };
  s.armies = { player: count('player'), enemy: count('enemy') };
  Object.assign(s.mods.player, (mods && mods.player) || {});
  Object.assign(s.mods.enemy, (mods && mods.enemy) || {});
  s.phase = 'battle'; s.turn = 'player'; Engine.fillUses(s);
  return s;
}
const B = Engine.byId;
const n = (p, q) => p.quirks.filter(x => x === q).length;
const HYMN_BOARD = [['major', 5, 3], ['colonel', 5, 4], ['banner', 7, 7], ['sapper', 7, 0]];
const FOES = [['captain', 2, 3], ['runner', 0, 0], ['banner', 0, 7]];

test('the Hymn keeps every copy of both pieces’ abilities (Ironclad x3, Steady x2), as the Binding does', () => {
  const s = hand(HYMN_BOARD, FOES, { player: { hymn: true } });
  B(s, 'p0').quirks = ['iron', 'steady'];
  B(s, 'p1').quirks = ['iron', 'iron', 'steady'];
  Engine.useAction(s, 'player', 'hymn', { by: 'p0', at: 'p1' });
  const a = B(s, 'p0');
  assert.equal(a.type, 'captain');
  assert.equal(n(a, 'iron'), 3);
  assert.equal(n(a, 'steady'), 2);
  assert.equal(Engine.quirkN(s, a, 'iron'), 3);
  // A piece with no ability fused with a Steady x2 piece fights at Steady x2.
  const s2 = hand(HYMN_BOARD, FOES, { player: { hymn: true } });
  B(s2, 'p1').quirks = ['steady', 'steady'];
  Engine.useAction(s2, 'player', 'hymn', { by: 'p0', at: 'p1' });
  assert.equal(Engine.quirkN(s2, B(s2, 'p0'), 'steady'), 2);
});

test('a Drowned piece the Hymn sings away falls and stays fallen; it keeps its rising', () => {
  const s = hand(HYMN_BOARD, FOES, { player: { hymn: true, drowned: true } });
  B(s, 'p1').quirks = ['drowned']; B(s, 'p1').revealed = true; B(s, 'p1').seen = 'start';
  const ev = Engine.useAction(s, 'player', 'hymn', { by: 'p0', at: 'p1' });
  assert.equal(B(s, 'p1').alive, false, 'the other falls');
  assert.deepEqual((ev.fired || []).map(e => e.rule), ['hymn']);
  assert.ok(!((s.memo.player || {}).drowned || []).length, 'no rising spent');
  assert.equal(n(B(s, 'p0'), 'drowned'), 1, 'the risen piece holds its Drowned');
});

test('The Draft Wheel and Drowned do not stand the same fall up twice, and no false line is reported', () => {
  // The second fall (one in Engine.CONSCRIPT_EVERY, two since the relic audit) is a Drowned runner: Drowned raises it,
  // and the Draft Wheel’s rising is kept owed for a later fall.
  const s = hand([['runner', 4, 3], ['major', 7, 0], ['banner', 7, 7]], [['captain', 3, 3], ['runner', 0, 0], ['banner', 0, 7]], { player: { drowned: true, conscription: 1 } });
  s.memo.player = Object.assign(s.memo.player || {}, { conscription: { falls: Engine.CONSCRIPT_EVERY - 1 } });
  B(s, 'p0').quirks = ['drowned'];
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 3 });
  const rules = (ev.fired || []).map(e => e.rule);
  assert.deepEqual(rules, ['drowned']);
  assert.equal(B(s, 'p0').alive, true);
  assert.equal(B(s, 'p0').revealed, false, 'risen by Drowned: face down');
  assert.equal(s.memo.player.conscription.owed, 1, 'The Draft Wheel’s rising is still owed');
  // Drowned already spent: The Draft Wheel stands it up, face up, and Drowned reports nothing and spends nothing.
  const t = hand([['runner', 4, 3], ['major', 7, 0], ['banner', 7, 7]], [['captain', 3, 3], ['runner', 0, 0], ['banner', 0, 7]], { player: { drowned: true, conscription: 1 } });
  t.memo.player = Object.assign(t.memo.player || {}, { conscription: { falls: Engine.CONSCRIPT_EVERY - 1 }, drowned: ['p0'] });
  B(t, 'p0').quirks = ['drowned'];
  const ev2 = Engine.applyMove(t, { pieceId: 'p0', r: 3, c: 3 });
  assert.deepEqual((ev2.fired || []).map(e => e.rule), ['conscription']);
  assert.equal(B(t, 'p0').alive, true);
  assert.deepEqual(t.memo.player.drowned, ['p0']);
  // Without Drowned held (the switch off), the Draft Wheel takes the fallen Drowned piece as before.
  const u = hand([['runner', 4, 3], ['major', 7, 0], ['banner', 7, 7]], [['captain', 3, 3], ['runner', 0, 0], ['banner', 0, 7]], { player: { conscription: 1 } });
  u.memo.player = Object.assign(u.memo.player || {}, { conscription: { falls: Engine.CONSCRIPT_EVERY - 1 } });
  B(u, 'p0').quirks = ['drowned'];
  const ev3 = Engine.applyMove(u, { pieceId: 'p0', r: 3, c: 3 });
  assert.deepEqual((ev3.fired || []).map(e => e.rule), ['conscription']);
});

test('steam shows in the other side’s view only on a piece face up whose engine is public', () => {
  const s = hand([['captain', 6, 3], ['major', 6, 4], ['runner', 6, 0], ['banner', 7, 7]], [['runner', 1, 0], ['captain', 2, 3], ['banner', 0, 7]],
    { player: { engines: ['warlord', 'captain'], steam: true } });
  B(s, 'p1').quirks = ['boiler'];
  for (let k = 0; k < 2; k++) {
    s.turn = 'player'; Engine.applyMove(s, { pieceId: 'p2', r: B(s, 'p2').r - 1, c: 0 });
    s.turn = 'enemy'; Engine.applyMove(s, { pieceId: 'e0', r: B(s, 'e0').r + 1, c: 0 });
  }
  assert.equal(B(s, 'p0').steam, 2); assert.equal(B(s, 'p1').steam, 2);
  const foe = () => Object.fromEntries(Engine.viewFor(s, 'enemy').pieces.filter(p => p.owner === 'player').map(p => [p.id, p.steam]));
  assert.deepEqual(foe(), { p0: 0, p1: 0, p2: 0, p3: 0 }, 'hidden engines show no steam');
  assert.equal(Engine.viewFor(s, 'player').pieces.find(p => p.id === 'p1').steam, 2, 'the owner sees its own gauge');
  // Face up by a rule: the captain is an engine by type (public); the major's Boiler is not shown until a fight shows it.
  for (const id of ['p0', 'p1']) { B(s, id).revealed = true; B(s, id).seen = 'rule'; }
  assert.deepEqual(foe(), { p0: 2, p1: 0, p2: 0, p3: 0 });
  B(s, 'p1').seen = 'fight';
  assert.equal(foe().p1, 2);
  // A disguised engine shows none.
  B(s, 'p0').revealed = false; B(s, 'p0').seen = null; B(s, 'p0').mask = 'runner';
  assert.equal(foe().p0, 0);
});

test('Grudge’s and Hollow’s stack lines say how far the revenge reaches, and the engine agrees', () => {
  const works = Object.assign({}, Engine.MOD_DEFAULTS, { engines: ['warlord', 'captain'] });
  for (const q of ['grudge', 'hollow']) {
    for (let k = 2; k <= 4; k++) {
      const line = C.QUIRKS[q].stack.line(k);
      assert.ok(line.indexOf(`Ironclad up to x${k - 1}`) >= 0, `${q} x${k}: ${line}`);
      assert.ok(line.indexOf('an engine') >= 0 && line.indexOf('Walking Engine') < 0, `${q} x${k}: ${line}`);
      assert.ok(line.indexOf(k === 2 ? 'with no Ironclad' : `engine (Ironclad up to x${k - 2})`) >= 0, `${q} x${k}: ${line}`);
      const dq = Array(k).fill(q);
      // A captain (an engine for the Works) destroys a major holding the revenge, attacking.
      const takes = (iron, eng) => Engine.outcome('captain', 'major', { attQuirks: Array(iron).fill('iron'), attMods: eng ? works : undefined, defQuirks: dq }) === 'both';
      assert.ok(takes(k - 1, false), `${q} x${k} takes Ironclad x${k - 1}`);
      assert.ok(!takes(k, false), `${q} x${k} not Ironclad x${k}`);
      assert.ok(takes(k - 2, true), `${q} x${k} takes an engine with Ironclad x${k - 2}`);
      assert.ok(!takes(k - 1, true), `${q} x${k} not an engine with Ironclad x${k - 1}`);
    }
  }
});

let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { chromium = null; }

test('an action button’s hover card shows one card a stacked relic, with its count’s line', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const run = Run.newRun({ seed: 11, start: 'grandarmy' });
    run.act = 3; run.newFloor = false;
    for (const id of ['counterintelligence', 'counterintelligence', 'engineers_kit', 'engineers_kit']) Run.giveRelic(run, id);
    run.map.rows[0][0].kind = 'fight';
    Run.enterNode(run, run.map.rows[0][0].id);
    Run.lockLineup(run);
    const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto('file://' + path.join(__dirname, '..', 'index.html'));
    await page.evaluate(r => localStorage.setItem('facedown.run', JSON.stringify(r)), run);
    await page.reload();
    await page.click('[data-act="continue"]');
    await page.waitForSelector('[data-act="start"]', { timeout: 5000 });
    await page.click('[data-act="start"]');
    await page.waitForTimeout(250);
    // The Informer’s Letters: twice a fight a copy since the relic audit; the Pilot’s Sounding Lead merged into the
    // Prodding Rod, so the Engineer’s Kit (with the Engineers’ Union in it) stands in for the second stacked button.
    for (const [act, name, line] of [['trade', 'The Informer’s Letters x2', '4 times a fight'], ['fortify', 'Engineer’s Kit x2', '2 times a fight, and 2 more for each 3 you field']]) {
      const button = page.locator(`[data-act="${act}"]`);
      if (!(await button.isVisible())) await page.locator('[data-act="fight-actions"]').click();
      await button.hover();
      // The card comes after the hover delay; wait for this button's (a card shown before may still be up).
      await page.waitForFunction(nm => { const e = document.getElementById('tooltip'); return e && !e.hidden && e.textContent.indexOf(nm) >= 0; }, name, { timeout: 3000 });
      const html = await page.$eval('#tooltip', e => e.innerHTML);
      const heads = (html.match(/tip-head/g) || []).length;
      assert.equal(heads, 1, `${act}: one card`);
      assert.ok(html.indexOf(name) >= 0, `${act}: ${name}`);
      assert.ok(html.indexOf(line) >= 0, `${act}: its x2 line`);
      await page.mouse.move(5, 5);
      await page.waitForTimeout(150);
    }
    assert.deepEqual(errs, []);
    await page.close();
  } finally { await browser.close(); }
});
