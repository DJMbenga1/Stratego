'use strict';
/* The objectives and the late interaction work on the fight screen, in the browser (docs/COMBAT.md; js/ui.js):
 * - the Breach: both back rows marked at their edge, a horror on yours and a soldier of yours on theirs marked, the
 *   objective named on its plaque before the fight and in Fight rules, none under the classic rules, and the end card
 *   saying why when it wins;
 * - the Breaking: its count beside the pressure slot, a side one fall from its line in amber, and the end card and the
 *   report when a stroke breaks an army;
 * - the horrors' intention clue: one line in the turn's report, once, kept by a skip, none under the classic rules;
 * - named setups at Arrange: save, choose, rename, delete, and they survive a reload;
 * - a turn action (Prod) offered as the turn's second action, never to a soldier that has acted, its pick lighting
 *   only what the turn allows;
 * - Deduction help: the book's candidates outlined, a pursuit route (to the guard in its way), the pressure plaque's
 *   rounds to the next stage; nothing of it with the setting off;
 * - keys: no two controls on the screen at once share one, an action whose own key the screen holds takes another, and
 *   Stay and Decline (both Z) are never offered together.
 * Run it from the file and over http (STRATEGO_TEST_URL) for the worker. Skipped where Playwright or its Chromium is
 * not installed. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('node:url');
const Engine = require('../js/engine.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { chromium = null; }
const GAME_URL = process.env.STRATEGO_TEST_URL || pathToFileURL(path.join(__dirname, '..', 'index.html')).href;

async function launch(t) {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) t.skip('Playwright or Chromium not installed');
  return browser;
}
// Seeds whose first fight (the Grand Army, Floor I) is dealt: 53 the Breach, 31 the Breaking, 2 neither; none of them
// a battlefield condition (checked where it matters).
const SEED = { breach: 53, rout: 31, none: 2 };
function descent(seed, { relics = [], units = [], combat = null } = {}) {
  const run = Run.newRun(Object.assign({ seed, start: 'grandarmy' }, combat ? { combat } : {}));
  for (const id of relics) run.relics.push(id);
  for (const u of units) Run.addUnit(run, u);
  const node = run.map.rows[0][0];
  node.kind = 'fight';
  Run.enterNode(run, node.id);
  Run.lockLineup(run);
  return run;
}
/* A begun fight with only the pieces named, where they are named (the rest off the board), whose turn it is, and the
 * ground open (or, with walls, every other square shelving but these and the pieces' own). */
function board(run, place, { turn = 'player', walls = null } = {}) {
  Run.beginFight(run);
  const g = run.fight.game;
  // The rest have fallen, face up (as fallen pieces lie), so both sides' counts of what stands agree.
  for (const p of g.pieces) Object.assign(p, { alive: false, revealed: true });
  g.lakeGrid.fill(walls ? 1 : 0);
  for (const [r, c] of walls || []) g.lakeGrid[r * g.cols + c] = 0;
  for (const [, , , r, c] of place) g.lakeGrid[r * g.cols + c] = 0;
  const used = new Set(), out = {};
  for (const [name, owner, ok, r, c, extra] of place) {
    const p = g.pieces.find(q => q.owner === owner && !used.has(q.id) && ok(q));
    assert.ok(p, 'a piece for the board: ' + name);
    used.add(p.id);
    out[name] = Object.assign(p, { r, c, alive: true, revealed: false }, extra || {});
  }
  g.turn = turn;
  return out;
}
const mover = t => q => Engine.INFO[q.type].mover && (!t || t(q));
const weak = mover(q => Engine.INFO[q.type].rank < 7 && q.type !== 'martyr' && q.type !== 'seer');
async function open(browser, run, { anim = 'off', deduce = null, before = null, formations = null, viewport = { width: 1366, height: 768 }, mobile = false } = {}) {
  const page = await browser.newPage(Object.assign({ viewport, reducedMotion: anim === 'off' ? 'reduce' : 'no-preference' }, mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : {}));
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(([saved, anim, deduce, formations]) => {
    // Seeded once per page: a reload goes on from what the page itself saved, as a player's would. (A write made at the
    // very start of the reloaded document can also clobber the writes the page made just before, in Chromium.)
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.setItem('facedown.run', JSON.stringify(saved));
    localStorage.setItem('facedown.settings', JSON.stringify(Object.assign({ v: 2, anim, sound: false }, deduce ? { deduce } : {})));
    if (formations && !localStorage.getItem('facedown.formations')) localStorage.setItem('facedown.formations', JSON.stringify(formations));
  }, [run, anim, deduce, formations]);
  await page.goto(GAME_URL);
  if (before) await before(page);
  await page.locator('[data-act="continue"]').click();
  return { page, errors };
}
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')).fight);
const cell = (page, r, c) => page.locator(`.cell[data-r="${r}"][data-c="${c}"]`);
// A button's own words, without the key drawn on it.
const words = loc => loc.evaluate(e => [...e.childNodes].filter(n => !(n.classList && n.classList.contains('hk'))).map(n => n.textContent).join('').trim());
const ready = page => page.locator('.fight-id .st[data-ready="true"]').waitFor({ timeout: 30000 });
const lakesIn = (g, r) => Array.from({ length: g.cols }, (_, c) => g.lakeGrid[r * g.cols + c]).filter(Boolean).length;

test('the Breach: both back rows marked at their edge, a horror on yours and a soldier on theirs marked; named before the fight, in Fight rules, never under the classic rules', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // Arrange: the fight's objective on its plaque (pointed at, it explains itself), and both back rows already marked.
    const run = descent(SEED.breach);
    assert.equal(run.fight.objective, 'breach');
    const g0 = run.fight.game;
    let { page, errors } = await open(browser, run);
    await page.locator('[data-act="start"]').waitFor();
    const chip = page.locator('.fight-id .obj-chip.obj');
    assert.equal(await chip.count(), 1);
    assert.equal((await chip.textContent()).trim(), 'The Breach');
    await chip.hover();
    await page.locator('#tooltip:not([hidden])').waitFor();
    assert.match(await page.locator('#tooltip').textContent(), /An objective/);
    assert.match(await page.locator('#tooltip').textContent(), /back row through that side’s whole turn/);
    assert.equal(await page.locator('.cell .brc-edge.goal').count(), g0.cols - lakesIn(g0, Engine.breachRow(g0, 'player')));
    assert.equal(await page.locator('.cell .brc-edge.guard').count(), g0.cols - lakesIn(g0, Engine.breachRow(g0, 'enemy')));
    assert.deepEqual(errors, []);
    await page.close();

    // In battle: a soldier of yours on their back row, a horror on yours.
    const fight = descent(SEED.breach);
    const P = board(fight, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['raider', 'player', mover(), 0, 2],
      ['home', 'player', mover(), 5, 3],
      ['intruder', 'enemy', mover(), 6, 4],
      ['far', 'enemy', mover(), 2, 5],
    ]);
    const g = fight.fight.game;
    g.memo.enemy.breach = { on: { player: [P.raider.id], enemy: [P.intruder.id] }, held: { player: null, enemy: null } };
    ({ page, errors } = await open(browser, fight));
    await ready(page);
    assert.equal(await page.locator('.cell .brc-edge.goal').count(), g.cols);
    assert.equal(await page.locator('.cell .brc-edge.guard').count(), g.cols);
    assert.equal(await cell(page, 0, 0).locator('.brc-edge.goal').count(), 1, 'their back row is the top row as you see it');
    assert.equal(await cell(page, 6, 0).locator('.brc-edge.guard').count(), 1, 'your back row is the bottom row');
    assert.equal(await cell(page, 0, 2).locator('.brc-mark.hold').count(), 1, 'your soldier on their back row');
    assert.equal(await cell(page, 6, 4).locator('.brc-mark.threat').count(), 1, 'a horror on your back row');
    assert.equal(await page.locator('.cell .brc-mark').count(), 2);
    assert.match(await cell(page, 6, 4).getAttribute('aria-label'), /a horror stands on your back row/);
    assert.match(await cell(page, 0, 2).getAttribute('aria-label'), /your piece stands on their back row/);
    assert.equal((await page.locator('.cell .brc-edge, .cell .brc-mark').allTextContents()).join('').trim(), '', 'no words on the board');
    assert.equal(await page.locator('.obj-chip').count(), 0, 'the plaque is for before the fight');
    // Fight rules (T): the objective with the battlefield conditions.
    await page.keyboard.press('T');
    const rules = page.locator('#modal .rif-combat');
    await rules.waitFor();
    assert.match(await rules.locator('.rif-objs').textContent(), /The Breach\. An objective\. A side wins when one of its pieces stands/);
    assert.deepEqual(errors, []);
    await page.close();

    // The classic rules: the objective dealt is not played; no plaque, no marks, nothing in Fight rules.
    const classic = descent(SEED.breach, { combat: {} });
    assert.ok(!classic.fight.game.mods.enemy.breach);
    ({ page, errors } = await open(browser, classic));
    await page.locator('[data-act="start"]').waitFor();
    assert.equal(await page.locator('.obj-chip').count(), 0);
    assert.equal(await page.locator('.cell .brc-edge').count(), 0);
    await page.keyboard.press('F');
    await ready(page);
    assert.equal(await page.locator('.cell .brc-edge, .cell .brc-mark, .brk-chip').count(), 0);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('the Breach\'s marks cover nothing else on the square: a horror\'s pencil marks on a small board, the eye of a soldier they have seen on a large one', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const sizes = [['phone', { width: 390, height: 844 }, true], ['small phone', { width: 360, height: 640 }, true], ['narrow window', { width: 900, height: 700 }, false], ['laptop', { width: 1280, height: 800 }, false]];
    for (const [name, viewport, mobile] of sizes) {
      // Two soldiers of yours on their back row (one they have seen), two horrors on yours (one hidden, with its marks).
      const run = descent(SEED.breach);
      const P = board(run, [
        ['book', 'player', q => q.type === 'banner', 6, 0],
        ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
        ['raider', 'player', mover(), 0, 2, { revealed: true }],
        ['raider2', 'player', mover(), 0, 4],
        ['intruder', 'enemy', mover(), 6, 4],
        ['intruder2', 'enemy', mover(), 6, 2, { revealed: true }],
        ['far', 'enemy', mover(), 2, 5],
      ]);
      run.fight.game.memo.enemy.breach = { on: { player: [P.raider.id, P.raider2.id], enemy: [P.intruder.id, P.intruder2.id] }, held: { player: null, enemy: null } };
      const { page, errors } = await open(browser, run, { deduce: 'marks', viewport, mobile });
      await ready(page);
      await page.mouse.move(1, 1);
      const got = await page.evaluate(() => {
        const out = [];
        for (const cellEl of document.querySelectorAll('.cell')) {
          const mark = cellEl.querySelector('.brc-mark');
          if (!mark) continue;
          const m = mark.getBoundingClientRect();
          const hits = [...cellEl.querySelectorAll('.marks span, .pnote, .piece .badge, .piece .rk')].filter(el => {
            const b = el.getBoundingClientRect(), cs = getComputedStyle(el);
            return b.width && b.height && cs.display !== 'none' && cs.visibility !== 'hidden' && b.left < m.right - 0.5 && m.left < b.right - 0.5 && b.top < m.bottom - 0.5 && m.top < b.bottom - 0.5;
          }).map(el => el.className + (el.textContent ? ':' + el.textContent.trim() : ''));
          out.push({ at: cellEl.dataset.r + ',' + cellEl.dataset.c, mark: mark.className, letters: cellEl.querySelectorAll('.marks span').length, badge: !!cellEl.querySelector('.piece .badge.r'), hits });
        }
        return out;
      });
      assert.equal(got.length, 4, name + ': four marks');
      assert.ok(got.some(x => x.letters > 0), name + ': a hidden horror with its pencil marks on your back row');
      assert.ok(got.some(x => x.badge && /hold/.test(x.mark)), name + ': a seen soldier (its eye) on their back row');
      for (const x of got) assert.deepEqual(x.hits, [], `${name} ${x.at}: nothing under the ${x.mark}`);
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
});

test('the Breach won: a soldier that holds their back row through their turn wins, the report says each step and the end card says why', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // Shelving everywhere but the raider's way onto their back row, the horrors' one soldier's pocket and the books.
    const run = descent(SEED.breach);
    board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['raider', 'player', mover(q => q.type !== 'runner'), 1, 2],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['pacer', 'enemy', mover(), 3, 6],
    ], { walls: [[0, 2], [4, 6]] });
    const { page, errors } = await open(browser, run);
    await ready(page);
    await cell(page, 1, 2).click();
    await cell(page, 0, 2).click();
    // The arrival is said to both sides; the turn passes (nothing else of yours can act), they play theirs, and then win.
    await page.locator('.endcard').waitFor({ timeout: 30000 });
    const lines = (await page.locator('.fight-info .sr').textContent()) || '';
    assert.match(lines, /The Breach: your piece held their back row through their turn\./);
    assert.equal((await page.locator('.endcard h2').textContent()).trim(), 'Victory');
    assert.equal((await page.locator('.endcard .af-head p').textContent()).trim(), C.endReason('breach', 'player'));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('the Breaking: each side\'s movers and line beside the pressure slot, one fall from it in amber; the stroke that breaks them ends the fight and says why', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descent(SEED.rout);
    assert.equal(run.fight.objective, 'rout');
    const P = board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['striker', 'player', q => q.type === 'warlord', 5, 4],
      ['p2', 'player', mover(q => q.type !== 'warlord'), 6, 5],
      ['p3', 'player', mover(q => q.type !== 'warlord'), 6, 6],
      ['weak', 'enemy', weak, 4, 4, { revealed: true }],
      ['other', 'enemy', mover(), 1, 1],
    ]);
    const g = run.fight.game, v = Engine.viewFor(g, 'player');
    const n = { player: Engine.routCount(v, 'player'), enemy: Engine.routCount(v, 'enemy') };
    assert.deepEqual(n, { player: 3, enemy: 2 });
    g.memo.enemy.rout = { n: { player: 9, enemy: 9 }, t: { player: 1, enemy: 1 }, near: { player: false, enemy: true }, said: true };
    const { page, errors } = await open(browser, run);
    await ready(page);
    const chip = page.locator('.fight-id .brk-chip');
    assert.equal(await chip.count(), 1);
    assert.match((await chip.textContent()).replace(/\s+/g, ' ').trim(), /^You 3\/1 ?· ?Them 2\/1$/);
    assert.equal(await chip.locator('.brk-side.near').count(), 1);
    assert.match(await chip.locator('.brk-side.near').textContent(), /Them 2\/1/);
    assert.match(await chip.getAttribute('aria-label'), /The Breaking: you have 3 movers and break at 1; they have 2 and break at 1 \(one fall away\)\./);
    assert.doesNotMatch(await chip.getAttribute('aria-label'), /rout/i);
    // The stroke: their weak soldier falls, their army breaks.
    await cell(page, 5, 4).click();
    await cell(page, 4, 4).click();
    await page.locator('.endcard').waitFor({ timeout: 30000 });
    assert.equal((await page.locator('.endcard h2').textContent()).trim(), 'Victory');
    assert.equal((await page.locator('.endcard .af-head p').textContent()).trim(), C.endReason('rout', 'player'));
    assert.match(await page.locator('.fight-info .sr').textContent(), /The Breaking: their army breaks\./);
    assert.doesNotMatch(await page.locator('.fight-info .sr').textContent(), /\brout\b/i);
    assert.ok(P.weak);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('the horrors\' intention clue: one line in the turn\'s report, once, kept by a skip; none under the classic rules', async t => {
  const browser = await launch(t);
  if (!browser) return;
  // The words a "press" clue on your left may take (C.INTENT_CLUES), and how often the report says any of them.
  const words = C.INTENT_CLUES.press.map(l => l.replace('{where}', C.INTENT_WHERE.left));
  const said = items => (items || []).filter(it => words.indexOf(it.text) >= 0).length;
  // The horrors' first event of the page carries a clue ({ type, side }, as js/ai.js sets it); later ones none.
  const stub = page => page.evaluate(() => {
    const R = window.FD.Run, commit = R.enemyCommit, move = R.enemyMove;
    const tag = ev => { if (ev && !window.__clued) { ev.clue = { type: 'press', side: 'left' }; window.__clued = true; } return ev; };
    R.enemyCommit = (...a) => tag(commit(...a));
    R.enemyMove = (...a) => tag(move(...a));
  });
  const place = [
    ['book', 'player', q => q.type === 'banner', 6, 0],
    ['soldier', 'player', mover(q => q.type !== 'runner'), 5, 3],
    ['mate', 'player', mover(q => q.type !== 'runner'), 6, 6],
    ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
    ['h1', 'enemy', mover(q => q.type !== 'runner'), 2, 2],
    ['h2', 'enemy', mover(q => q.type !== 'runner'), 2, 4],
  ];
  try {
    // Full animation, skipped: a key the moment their turn begins, and again until the board is yours.
    const run = descent(SEED.none);
    assert.ok(run.fight.game.mods.enemy.intent);
    board(run, place, { turn: 'enemy' });
    const { page, errors } = await open(browser, run, { anim: 'full', before: stub });
    for (let i = 0; i < 400; i++) {
      if (await page.evaluate(() => document.querySelector('.fight-id .st')?.dataset.ready === 'true')) break;
      await page.keyboard.press('Shift');
    }
    await ready(page);
    let f = await saved(page);
    assert.ok(await page.evaluate(() => !!window.__clued), 'their turn carried the clue');
    assert.equal(said(f.report.items), 1, 'one line, once');
    assert.equal(f.report.items.find(it => words.indexOf(it.text) >= 0).cls, 'eld');
    assert.match(await page.locator('.fight-info .sr').textContent(), new RegExp(words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')));
    // Their next turn forms no new intention: no clue.
    const m = f.game.pieces.find(p => p.owner === 'player' && p.alive && p.r === 6 && p.c === 6);
    await cell(page, m.r, m.c).click();
    await page.locator('.cell.can-move').first().click();
    if (await page.locator('[data-act="action"][data-id="endTurn"]').count()) await page.keyboard.press('F');
    await page.waitForFunction(() => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return g.phase !== 'battle' || (g.turn === 'player' && g.moves.enemy >= 2); }, null, { timeout: 30000 });
    await ready(page);
    f = await saved(page);
    assert.equal(said(f.report.items), 0, 'never again for the same intention');
    assert.deepEqual(errors, []);
    await page.close();

    // The classic rules: no intentions, so no clue line, whatever the event carries.
    const classic = descent(SEED.none, { combat: {} });
    assert.ok(!classic.fight.game.mods.enemy.intent);
    board(classic, place, { turn: 'enemy' });
    const second = await open(browser, classic, { before: stub });
    await second.page.waitForFunction(() => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return g.turn === 'player' && g.moves.enemy >= 1; }, null, { timeout: 30000 });
    await ready(second.page);
    assert.ok(await second.page.evaluate(() => !!window.__clued));
    assert.equal(said((await saved(second.page)).report.items), 0);
    assert.deepEqual(second.errors, []);
  } finally { await browser.close(); }
});

test('named setups at Arrange: save the board under a name, choose it again, rename it, delete it; it survives a reload', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descent(SEED.none);
    const shape = `${run.fight.game.rows}x${run.fight.game.cols}x${run.fight.game.deployRows}`;
    const squares = g => Object.fromEntries(g.pieces.filter(p => p.owner === 'player' && p.alive && p.r >= 0).map(p => [p.unit, [p.r, p.c]]));
    const { page, errors } = await open(browser, run);
    await page.locator('[data-act="start"]').waitFor();
    const setups = page.locator('[data-act="setups"]');
    assert.equal(await setups.getAttribute('data-key'), 'B');
    await page.keyboard.press('B');
    await page.locator('.setups-panel').waitFor();
    assert.equal(await page.locator('.setups-panel [data-act="setup-use"]').count(), 0, 'none saved yet');
    await page.locator('[data-setup-new]').fill('Wall left');
    await page.locator('[data-act="setup-save"]').click();
    assert.equal(await words(page.locator('[data-act="setup-use"]')), 'Wall left');
    const kept = squares((await saved(page)).game);
    // Shuffle (R), then choose it: every piece back on its square.
    await page.locator('[data-act="shuffle"]').click();
    let shuffled = squares((await saved(page)).game);
    for (let i = 0; i < 4 && JSON.stringify(shuffled) === JSON.stringify(kept); i++) { await page.locator('[data-act="shuffle"]').click(); shuffled = squares((await saved(page)).game); }
    assert.notDeepEqual(shuffled, kept, 'the shuffle moved them');
    if (!(await page.locator('.setups-panel').count())) await page.locator('[data-act="setups"]').click();
    await page.locator('[data-act="setup-use"]').first().click();
    assert.deepEqual(squares((await saved(page)).game), kept, 'chosen again, the board stands as it was saved');
    // Its number key chooses it too.
    await page.locator('[data-act="shuffle"]').click();
    if (!(await page.locator('.setups-panel').count())) await page.locator('[data-act="setups"]').click();
    assert.equal(await page.locator('[data-act="setup-use"]').first().getAttribute('data-key'), '1');
    await page.locator('.board').focus();
    await page.keyboard.press('1');
    assert.deepEqual(squares((await saved(page)).game), kept);
    // Rename: Enter keeps the new name.
    if (!(await page.locator('.setups-panel').count())) await page.locator('[data-act="setups"]').click();
    await page.locator('[data-act="setup-rename"]').first().click();
    await page.locator('[data-setup-rename="0"]').fill('Wall');
    await page.locator('[data-setup-rename="0"]').press('Enter');
    assert.equal(await words(page.locator('[data-act="setup-use"]').first()), 'Wall');
    const store = () => page.evaluate(s => ((JSON.parse(localStorage.getItem('facedown.formations') || '{}').grandarmy || {})['@named'] || {})[s] || [], shape);
    assert.deepEqual((await store()).map(x => x.name), ['Wall']);
    // A reload: still there.
    await page.reload();
    await page.locator('[data-act="continue"]').click();
    await page.locator('[data-act="start"]').waitFor();
    assert.equal(await page.locator('[data-act="setups"] .action-meter').textContent(), '1');
    await page.locator('[data-act="setups"]').click();
    assert.equal(await words(page.locator('[data-act="setup-use"]').first()), 'Wall');
    // Delete: gone, from the screen and the store.
    await page.locator('[data-act="setup-delete"]').first().click();
    assert.equal(await page.locator('[data-act="setup-use"]').count(), 0);
    assert.deepEqual(await store(), []);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('on a phone the board stays put: choosing a piece, the Breaking\'s count and the Pressure\'s plaque never move it', async t => {
  // Review (7 Dec 2026): at 390x844 the status ("Move your orderly sergeant") and the Breaking's count wrapped the turn
  // line onto a second row or off it as you chose a piece, and the Pressure's plaque pushed the board down as it came.
  const browser = await launch(t);
  if (!browser) return;
  try {
    const top = page => page.evaluate(() => Math.round(document.querySelector('.board').getBoundingClientRect().top + scrollY));
    const tops = [];
    // (A long wait for the turn: the machine may be busy with other browsers.)
    const settled = page => page.locator('.fight-id .st[data-ready="true"]').waitFor({ timeout: 90000 });
    for (const [seed, viewport] of [[22, { width: 390, height: 844 }], [SEED.rout, { width: 390, height: 844 }], [SEED.none, { width: 390, height: 844 }], [22, { width: 360, height: 640 }]]) {
      // The fight begun, as it stands before its first quiet round; and the same fight once a quiet round has gone by.
      const run = descent(seed);
      Run.beginFight(run);
      const later = JSON.parse(JSON.stringify(run));
      const g0 = later.fight.game;
      g0.memo.enemy.pressure = Object.assign({}, g0.memo.enemy.pressure, { quiet: 2, stage: 0 });
      const { page, errors } = await open(browser, run, { viewport, mobile: true });
      await settled(page);
      assert.equal(await page.locator('.press-chip').count(), 0);
      const t0 = await top(page);
      const g = run.fight.game;
      const mine = g.pieces.filter(p => p.owner === 'player' && p.alive && p.r >= 0 && Engine.INFO[p.type].mover).sort((a, b) => a.r - b.r);
      for (const p of mine.slice(0, 3)) {
        await cell(page, p.r, p.c).dispatchEvent('click');
        assert.equal(await top(page), t0, `seed ${seed} ${viewport.width}: choosing your ${p.type} moves nothing`);
      }
      assert.deepEqual(errors, []);
      await page.close();
      // The Pressure's plaque has come: the board stands where it stood.
      const second = await open(browser, later, { viewport, mobile: true });
      await settled(second.page);
      assert.equal(await second.page.locator('.press-chip').count(), 1, 'the Pressure\'s plaque shows');
      assert.equal(await top(second.page), t0, `seed ${seed} ${viewport.width}: the Pressure's plaque moves nothing`);
      tops.push(t0);
      assert.deepEqual(second.errors, []);
      await second.page.close();
    }
    assert.equal(new Set(tops).size, 1, 'and the board stands at the same height in every fight: ' + tops.join(','));
  } finally { await browser.close(); }
});

test('named setups: Escape closes the Setups panel and gives the keys back, so F starts the fight', async t => {
  // Review (7 Dec 2026): Escape left the panel open with the focus in its name box, and F was typed into the name.
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descent(SEED.none);
    const { page, errors } = await open(browser, run);
    await page.locator('[data-act="start"]').waitFor();
    await page.keyboard.press('B');
    await page.locator('.setups-panel').waitFor();
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.matches('[data-setup-new]')), true, 'the name box has the keys');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.setups-panel').count(), 0, 'Escape closes the panel');
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.dataset.act), 'setups', 'the focus goes back to the Setups button');
    await page.keyboard.press('F');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('facedown.run')).fight.game.phase === 'battle', null, { timeout: 10000 });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('a turn action is offered as the turn\'s second action, never to a soldier that has acted, and its pick lights only what the turn allows', async t => {
  const browser = await launch(t);
  if (!browser) return;
  const place = [
    ['book', 'player', q => q.type === 'banner', 6, 0],
    ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
    ['sapA', 'player', q => q.type === 'sapper', 4, 1],
    ['sapB', 'player', q => q.type === 'sapper', 4, 4],
    ['walker', 'player', mover(q => q.type !== 'sapper' && q.type !== 'runner'), 6, 6],
    ['hA', 'enemy', mover(), 3, 1],
    ['hA2', 'enemy', mover(), 3, 2],
    ['hB', 'enemy', mover(), 3, 4],
  ];
  try {
    // The first action another soldier's maneuver: Prod is still offered, by the button and on a fresh 3's plate.
    const run = descent(SEED.none, { relics: ['prodding_rod'], units: ['sapper'] });
    const P = board(run, place);
    let { page, errors } = await open(browser, run);
    await ready(page);
    const prod = page.locator('.fight-acts [data-act="prod"]');
    assert.equal(await prod.isDisabled(), false, 'Prod may open the turn');
    await cell(page, 6, 6).click();
    await cell(page, 5, 6).click();
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.fight-id .tp-slot')].map(e => e.classList.contains('done'))), [true, false], 'the maneuver taken, the tactical action left');
    assert.equal(await prod.isDisabled(), false, 'Prod may be the second action');
    await cell(page, 4, 4).click();
    const plate = page.locator('.ctx-acts [data-act="prod"]');
    assert.equal(await plate.count(), 1, 'the fresh 3 offers it under itself');
    assert.match(await plate.getAttribute('aria-label'), /takes one of your two actions/);
    assert.equal(await plate.locator('.ctx-t.turn').count(), 1);
    await plate.click();
    assert.match(await page.locator('.action-prompt').first().textContent(), /takes one of your turn’s two actions/);
    assert.ok(await cell(page, 3, 4).evaluate(el => el.classList.contains('can-attack')), 'its horror is lit');
    await cell(page, 3, 4).click();
    await page.waitForFunction(id => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return ((g.facts.player || {})[id] || []).indexOf('mine') >= 0 || g.pieces.find(p => p.id === id).revealed; }, P.hB.id);
    const g1 = (await saved(page)).game;
    assert.ok(g1.turn === 'enemy' || g1.moves.player === 1, 'both actions taken: the turn passed');
    assert.deepEqual(errors, []);
    await page.close();

    // A 3 that made the maneuver is spent: never chosen again this turn, no plate, and the prod's pick passes it by.
    const second = descent(SEED.none, { relics: ['prodding_rod'], units: ['sapper'] });
    board(second, place);
    ({ page, errors } = await open(browser, second));
    await ready(page);
    await cell(page, 4, 1).click();
    await cell(page, 4, 0).click();
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.fight-id .tp-slot')].map(e => e.classList.contains('done'))), [true, false], 'the maneuver taken, the tactical action left');
    assert.equal(await cell(page, 4, 0).locator('.acted-mark').count(), 1);
    await cell(page, 4, 0).click();
    assert.equal(await page.locator('.piece.selected').count(), 0, 'spent');
    assert.equal(await page.locator('.ctx-acts').count(), 0);
    await page.keyboard.press(await page.locator('.fight-acts [data-act="prod"]').getAttribute('data-key'));
    assert.equal(await page.locator('.fight-acts [data-act="prod"]').getAttribute('aria-pressed'), 'true', 'its key opens it');
    // The one 3 that may prod is taken at once (ringed), and only its horror is lit, never the spent one's.
    const at = sel => page.locator(sel).evaluateAll(els => els.map(el => [+el.dataset.r, +el.dataset.c]));
    assert.deepEqual(await at('.cell.can-attack'), [[3, 4]], 'only the fresh 3 may prod');
    assert.deepEqual(await at('.cell.cursor'), [[4, 4]]);
    await page.keyboard.press('Escape');
    await cell(page, 4, 4).click();
    assert.equal(await page.locator('.ctx-acts [data-act="prod"]').count(), 1);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('Deduction help: their book\'s last candidates outlined, a pursuit route to it (or to the guard in its way), the pressure plaque\'s rounds; nothing of it with the setting off', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const place = (moved) => [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['hunter', 'player', mover(q => q.type !== 'runner'), 6, 6],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 3],
      ['e1', 'enemy', mover(), 0, 0, moved ? { moved: true } : null],
      ['e2', 'enemy', mover(), 0, 6, moved ? { moved: true } : null],
      ['e3', 'enemy', mover(), 2, 2, { moved: true }],
    ];
    // Three may still be the book: each outlined, faintly. The pressure plaque says how many quiet rounds are left.
    const three = descent(SEED.none);
    board(three, place(false));
    three.fight.game.memo.enemy.pressure = { quiet: 5, stage: 1, low: 99, seen: [], depth: { player: 0, enemy: 0 } };
    let { page, errors } = await open(browser, three, { deduce: 'marks' });
    await ready(page);
    assert.equal(await page.locator('.cell .vol-cand').count(), 3);
    assert.equal(await page.locator('.cell .vol-cand.one').count(), 0);
    for (const [r, c] of [[0, 3], [0, 0], [0, 6]]) assert.equal(await cell(page, r, c).locator('.vol-cand').count(), 1);
    // On hover (the plaque's card), and to a screen reader.
    assert.match(await page.locator('.press-chip').getAttribute('aria-label'), /1 more quiet round to the next stage\./);
    await page.locator('.press-chip').hover();
    await page.locator('#tooltip:not([hidden])').waitFor();
    assert.match(await page.locator('#tooltip').textContent(), /1 more quiet round to the next stage\./);
    await page.close();
    // The same with the setting off: no outline, no count of rounds.
    ({ page, errors } = await open(browser, three));
    await ready(page);
    assert.equal(await page.locator('.cell .vol-cand').count(), 0);
    assert.doesNotMatch(await page.locator('.press-chip').getAttribute('aria-label'), /to the next stage/);
    assert.deepEqual(errors, []);
    await page.close();

    // One left: outlined in full; pointed at with a soldier chosen, a route to a square beside it.
    const one = descent(SEED.none);
    board(one, place(true));
    ({ page, errors } = await open(browser, one, { deduce: 'marks' }));
    await ready(page);
    assert.equal(await page.locator('.cell .vol-cand.one').count(), 1);
    assert.equal(await cell(page, 0, 3).locator('.vol-cand.one').count(), 1);
    await cell(page, 6, 6).click();
    await cell(page, 0, 3).click();
    assert.ok(await page.locator('.cell .route-dot').count() >= 2);
    const end = await page.locator('.cell:has(.route-dot.end)').evaluate(el => [+el.dataset.r, +el.dataset.c]);
    assert.equal(Math.abs(end[0] - 0) + Math.abs(end[1] - 3), 1, 'the route ends beside the book');
    assert.equal((await saved(page)).game.moves.player, 0, 'setting a route plays nothing');
    assert.equal(await page.locator('[data-act="route"]').count(), 1);
    assert.deepEqual(errors, []);
    await page.close();
    // The setting off: the book is only looked at.
    ({ page, errors } = await open(browser, one));
    await ready(page);
    await cell(page, 6, 6).click();
    await cell(page, 0, 3).click();
    assert.equal(await page.locator('.cell .route-dot').count(), 0);
    assert.equal(await page.locator('.cell .vol-cand').count(), 0);
    await page.close();

    // A horror shuts the only way: the route ends on it.
    const guarded = descent(SEED.none);
    board(guarded, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['hunter', 'player', mover(q => q.type !== 'runner'), 6, 3],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 3],
      ['guard', 'enemy', mover(), 2, 3, { moved: true }],
    ], { walls: [[5, 3], [4, 3], [3, 3], [1, 3]] });
    ({ page, errors } = await open(browser, guarded, { deduce: 'marks' }));
    await ready(page);
    await cell(page, 6, 3).click();
    await cell(page, 0, 3).click();
    assert.equal(await cell(page, 2, 3).locator('.route-dot.end').count(), 1, 'the route ends on the guard');
    assert.equal(await page.locator('.cell .route-dot').count(), 4);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('each objective is said as the fight begins, in the report, through the fired lines', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    for (const [id, words] of [['breach', /The Breach: a piece that stands on the other side’s back row through a whole turn of theirs wins the fight\./],
      ['rout', /The Breaking: an army that falls to a third of its movers breaks\. Yours breaks at \d+ left, theirs at \d+\./]]) {
      const run = descent(SEED[id]);
      const { page, errors } = await open(browser, run);
      await page.locator('[data-act="start"]').waitFor();
      await page.keyboard.press('F');
      await ready(page);
      const items = (await saved(page)).report.items.map(it => it.text);
      assert.ok(items.some(x => words.test(x)), `${id}: ${items.join(' | ')}`);
      assert.ok(items.every(x => !/\bRout\b/.test(x)), 'the Breaking is never called a rout');
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
});

test('a comparison badge keeps a probe\'s "or a piece that never moves" (≥5?); one without it, or on a piece seen to move, does not', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descent(SEED.none);
    const P = board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['me', 'player', mover(), 5, 3],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['probed', 'enemy', mover(), 2, 1],
      ['wired', 'enemy', mover(), 2, 3],
      ['walked', 'enemy', mover(), 2, 5, { moved: true }],
    ]);
    const g = run.fight.game, below = k => Engine.TYPES.filter(t => Engine.INFO[t].mover && Engine.INFO[t].rank < k);
    Engine.learn(g, 'player', P.probed.id, below(5), { rule: 'probe', cmp: { at: 5, high: true, ref: 'major', statics: true } });
    Engine.learn(g, 'player', P.wired.id, below(4), { rule: 'tripwire', cmp: { at: 4, high: true } });
    Engine.learn(g, 'player', P.walked.id, below(5), { rule: 'probe', cmp: { at: 5, high: true, ref: 'major', statics: true } });
    const { page, errors } = await open(browser, run);
    await ready(page);
    const badge = (r, c) => cell(page, r, c).locator('.fbadge');
    assert.equal((await badge(2, 1).textContent()).trim(), '≥5?');
    assert.equal(await badge(2, 1).locator('.or-still').count(), 1);
    assert.equal((await badge(2, 3).textContent()).trim(), '≥4', 'a comparison that says nothing of pieces that never move');
    assert.equal((await badge(2, 5).textContent()).trim(), '≥5', 'seen to move: no trap, no book');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('How to play: objectives in one line on the Rules page and in the Glossary; each one told in Fight rules; no "rout" for the Breaking', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(GAME_URL);
    await page.locator('[data-act="howto"]').click();
    const rules = await page.locator('#modal .rules-page').textContent();
    assert.match(rules, /Some fights add an objective, a second way to win, named before the fight starts/);
    // The basic rules only (owner, 9 Dec 2026): each objective's own rule is in Fight rules (T) when the fight has it.
    assert.doesNotMatch(rules, /The Breach|The Breaking/);
    await page.locator('[data-act="howto-sec"][data-id="glossary"]').click();
    const words = await page.locator('#modal .rules-page').textContent();
    assert.match(words, /ObjectiveA second way to win a fight/);
    assert.doesNotMatch(words, /The Rout/);
    assert.doesNotMatch(words + rules, /costs your turn/);
    // The Prodding Rod's own rule (its button's card) says it is one of the turn's actions.
    assert.match(C.RULE_TIPS.prod, /Prodding Rod: instead of moving.*one of the turn’s actions/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('Stay and Decline share Z and are never offered together: a side has one armed extra move, and each answers its own kind', () => {
  const run = descent(SEED.none);
  Run.beginFight(run);
  const g = run.fight.game;
  g.turn = 'player';
  const p = g.pieces.find(q => q.owner === 'player' && q.alive && Engine.INFO[q.type].mover && Engine.movesFor(g, q).some(m => !m.attack));
  assert.equal(Engine.ACTIONS.stay.key, Engine.ACTIONS.decline.key);
  // The Storming Ladder’s step (stay: true).
  g.extra.player = { armed: true, stay: true, src: 'breakthrough', lock: { only: p.id }, noAttack: true, oneStep: true };
  assert.ok(Engine.canAction(g, 'player', 'stay'));
  assert.ok(!Engine.canAction(g, 'player', 'decline'));
  // Exploitation's follow-up (optional: true).
  g.extra.player = { armed: true, optional: true, src: 'exploitation', lock: { not: [] }, noAttack: true, oneStep: true };
  assert.ok(!Engine.canAction(g, 'player', 'stay'));
  assert.ok(Engine.canAction(g, 'player', 'decline'));
});

test('keys: no two controls on the screen share one, at Arrange or in battle; an action whose own key the screen holds takes another; Stay or Decline holds Z alone', async t => {
  const browser = await launch(t);
  if (!browser) return;
  // Every key on the screen once; every action shows the key it was given; none of the board's own (WASD, N, K).
  const check = async (page, where) => {
    const all = await page.locator('#screen [data-key]').evaluateAll(els => els.filter(el => el.offsetParent !== null || el.closest('#fight-action-extra'))
      .map(el => ({ key: el.dataset.key, k: el.dataset.k || null, act: el.dataset.act, id: el.dataset.id || '', ctx: !!el.closest('.ctx-acts') })));
    const byKey = {};
    for (const x of all) { const same = `${x.act}:${x.id && x.id !== x.act ? x.id : ''}`; (byKey[x.key] = byKey[x.key] || new Set()).add(same); }
    for (const [k, set] of Object.entries(byKey)) assert.equal(set.size, 1, `${where}: key ${k} is held by ${[...set].join(', ')}`);
    const lost = await page.locator('#screen [data-k]').evaluateAll(els => els.map(el => [el.dataset.act + ':' + (el.dataset.id || ''), el.dataset.k, el.dataset.key || null]).filter(([, k, key]) => k !== key));
    assert.deepEqual(lost, [], `${where}: every action keeps the key it shows`);
    for (const x of all) assert.ok(['W', 'A', 'S', 'D', 'N', 'K'].indexOf(x.key) < 0, `${where}: ${x.act} on ${x.key}, a key of the board`);
    return all;
  };
  try {
    // Prodding Rod (its own key K, the note key) and the Pilot’s Sounding Lead (Y, as Last setup at Arrange).
    const run = descent(SEED.none, { relics: ['prodding_rod', 'deep_recon'] });
    const g = run.fight.game, board0 = run.fight.board;
    // A remembered setup for this board, two pieces swapped: Last setup (Y) and Quick start (Q) are offered.
    const mine = g.pieces.filter(p => p.owner === 'player' && p.alive && p.r >= 0);
    const a = mine.find(p => p.type === 'sapper'), b = mine.find(p => p.type === 'warlord');
    const at = mine.map(p => ({ u: p.unit, t: p.type, r: p === a ? b.r : p === b ? a.r : p.r, c: p === a ? b.c : p === b ? a.c : p.c }));
    const formations = { grandarmy: { [board0]: { run: String(run.rngState0 || ''), at } } };
    const { page, errors } = await open(browser, run, { formations });
    await page.locator('[data-act="start"]').waitFor();
    const arrange = await check(page, 'Arrange');
    const keyOf = (list, act) => (list.find(x => x.act === act) || {}).key;
    assert.equal(keyOf(arrange, 'formation'), 'Y');
    assert.equal(keyOf(arrange, 'quickstart'), 'Q');
    assert.equal(keyOf(arrange, 'setups'), 'B');
    assert.equal(keyOf(arrange, 'start'), 'F');
    assert.equal(arrange.filter(x => x.act === 'survey' || x.act === 'prod').length, 0, 'no battle action at Arrange');
    await page.keyboard.press('F');
    await ready(page);
    const battle = await check(page, 'battle');
    assert.equal(battle.filter(x => x.act === 'formation' || x.act === 'quickstart' || x.act === 'setups').length, 0, 'no setup control in battle');
    assert.equal(keyOf(battle, 'survey'), 'Y');
    assert.equal(keyOf(battle, 'report-more'), 'L');
    const prodKey = keyOf(battle, 'prod');
    assert.ok(prodKey && prodKey !== 'K', `the Prodding Rod takes a key of its own (${prodKey})`);
    assert.deepEqual(errors, []);
    await page.close();

    // The Storming Ladder’s step armed: Stay holds Z, and no Decline is offered; Exploitation's: Decline holds Z, and no Stay.
    for (const [extra, shown, hidden] of [[{ stay: true, src: 'breakthrough' }, 'stay', 'decline'], [{ optional: true, src: 'exploitation' }, 'decline', 'stay']]) {
      const r2 = descent(SEED.none);
      Run.beginFight(r2);
      const g2 = r2.fight.game;
      g2.turn = 'player';
      const p = g2.pieces.find(q => q.owner === 'player' && q.alive && Engine.INFO[q.type].mover && Engine.movesFor(g2, q).some(m => !m.attack));
      g2.extra.player = Object.assign({ armed: true, lock: extra.stay ? { only: p.id } : { not: [] }, noAttack: true, oneStep: true }, extra);
      const opened = await open(browser, r2);
      await ready(opened.page);
      const list = await check(opened.page, shown);
      assert.equal(list.filter(x => x.id === shown).map(x => x.key).join(), 'Z');
      assert.equal(list.filter(x => x.id === hidden).length, 0);
      assert.deepEqual(opened.errors, []);
      await opened.page.close();
    }
  } finally { await browser.close(); }
});

/* Key texts: two held actions can share a key, so a text could name a letter its button no longer shows. Every "(X)"
 * the fight screen's words name for an action (a hint or a prompt under the board, an action's card, a relic's card,
 * an Eye's card, Fight rules) is the key its button shows in the same moment, at Arrange and in battle: for every
 * expedition with every action relic held (Floor III, where the Eyes are), and with an extra move armed (Stay,
 * Decline, Stand down) or a trade's Feint offered while the rites hold V. A "(X)" no entry below knows fails, so a new
 * text that names a key is checked too. */
const KEY_TEXTS = [
  [/\bEnd turn \(([A-Z])\)/g, '[data-act="action"][data-id="endTurn"]'],
  [/\bfor later \(([A-Z])[,)]/g, '[data-act="action"][data-id="drawBanked"]'],   // a kept action (the tactics that keep one name its key)
  [/\b[Dd]ecline \(([A-Z])\)/g, '[data-act="action"][data-id="decline"]'],
  [/\b[Ss]tay \(([A-Z])\)/g, '[data-act="action"][data-id="stay"]'],
  [/\b(?:Stand down|stood down) \(([A-Z])\)/g, '[data-act="action"][data-id="standDown"]'],
  [/\bProbe \(([A-Z])\)/g, '[data-act="pair"][data-id="probe"]'],
  [/\bTactical swap \(([A-Z])\)/g, '[data-act="pair"][data-id="swap"]'],
  [/\b(?:Steel \(|Once a fight \()([A-Z])\)/g, '[data-act="steel"]'],
  [/\b(?:Informer’s Letters|Coal-Hole Cover|Thimblerigger’s Cups|False-Bottomed Valise) \(([A-Z])[,)]/g, '[data-act="trade"], [data-act="trade-go"][data-id="1"]'],
  [/\b(?:trade them|slip aside this turn|trade places this turn) \(([A-Z])\)/g, '[data-act="trade"], [data-act="trade-go"][data-id="1"]'],
  [/\bfeint \(([A-Z])\)/g, '[data-act="trade-go"][data-id="0"]'],
  [/\bPilot’s Sounding Lead \(([A-Z])\)/g, '[data-act="survey"]'],
  [/\bMissing Courier’s Dispatch \(([A-Z])\)/g, '[data-act="dispatch"]'],
  [/\bEngineer[’']s Kit \(([A-Z])\)/g, '[data-act="fortify"]'],
  [/\bDraw the Wire \(([A-Z])[,)]/g, '[data-act="sig"][data-id="drawWire"]'],
  [/\bPass \(([A-Z])\)/g, '[data-act="pass"]'],
  [/\bFollow route \(([A-Z])\)/g, '[data-act="route"]'],
  [/\bRunner’s Field Notes: at placement \(([A-Z])\)/g, '[data-act="scoutmode"]'],
  [/\b(?:switched on at placement|The switch) \(([A-Z])\)/g, '[data-act="eyes"]'],
  [/\(([A-Z]) at placement\)/g, '[data-act="maskmode"]'],
  [/\bWreckers’ False Light: at placement \(([A-Z])\)/g, '[data-act="maskmode"]'],
  [/\bStart fight \(([A-Z])\)/g, '[data-act="start"]'],
  [/\bLast setup \(([A-Z])\)/g, '[data-act="formation"]'],
  [/\bQuick start \(([A-Z])\)/g, '[data-act="quickstart"]'],
  [/\bSetups \(([A-Z])\)/g, '[data-act="setups"]'],
  [/\bFight rules \(([A-Z])\)/g, '[data-act="rulesin"]'],
  // Each expedition's signature in Fight rules: its text, then its key (C.rulesInForce).
  ...Object.values(C.STARTS).filter(P => P.signature && P.signature.id !== 'steel')
    .map(P => [new RegExp(P.signature.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\(([A-Z])\\)', 'g'), `[data-act="sig"][data-id="${P.signature.id}"]`]),
];
// What the screen says, as a player meets it: the actions' panel (hints and prompts), each action's, relic's and
// plaque's card (focused, as the keyboard shows it; a disabled one for that moment only), an Eye's card, Fight rules.
async function keyTextsOn(page) {
  const toggle = page.locator('#screen [data-act="fight-actions"][aria-expanded="false"]');
  if (await toggle.count()) await toggle.click();
  const texts = [['the actions panel', await page.locator('#screen .fight-acts').innerText()]];
  await page.keyboard.press('Shift');   // the keyboard's modality: a focused control shows its card
  texts.push(...await page.locator('#screen [data-tip^="act:"], #screen [data-tip^="relic:"], #screen [data-tip^="rule:"]').evaluateAll(els => els.map(e => {
    if (!e.isConnected || !e.getClientRects().length) return null;
    const off = e.disabled;
    if (off) e.disabled = false;
    e.focus();
    const tip = document.querySelector('#tooltip');
    const text = tip && !tip.hidden ? tip.innerText : '';
    e.blur();
    if (off) e.disabled = true;
    return [`the card of ${e.dataset.tip}`, text];
  }).filter(Boolean)));
  const eye = page.locator('#screen .cell.eye').first();
  if (await eye.count()) {
    await eye.hover();
    await page.waitForFunction(() => { const t = document.querySelector('#tooltip'); return t && !t.hidden && /Eye/.test(t.innerText); }, null, { timeout: 5000 });
    texts.push(['an Eye\'s card', await page.locator('#tooltip').innerText()]);
    await page.mouse.move(1, 1);
  }
  await page.locator('#screen [data-act="rulesin"]').click();
  await page.locator('#modal').waitFor();
  texts.push(['Fight rules', await page.locator('#modal').innerText()]);
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'detached' });
  const buttons = await page.locator('#screen [data-act]').evaluateAll(els => els.map(e => ({ act: e.dataset.act, id: e.dataset.id || '', key: e.dataset.key || null })));
  return { texts, buttons };
}
// Each "(X)" named for an action whose button is on the screen is that button's key; every "(X)" is one KEY_TEXTS knows.
async function checkKeyTexts(page, where) {
  const { texts, buttons } = await keyTextsOn(page);
  const sel = s => s.split(', ').map(one => { const m = one.match(/^\[data-act="([^"]+)"\](?:\[data-id="([^"]+)"\])?$/); return { act: m[1], id: m[2] || null }; });
  // A button the words name must show a key (one that lost its key to another control shows none, and fails).
  const shown = s => buttons.filter(b => sel(s).some(x => b.act === x.act && (x.id == null || b.id === x.id)));
  let named = 0;
  for (const [from, text] of texts) {
    const known = new Set();
    for (const [re, s] of KEY_TEXTS) {
      for (const m of text.matchAll(re)) {
        known.add(m.index + m[0].indexOf('(' + m[1]));
        const bs = shown(s);
        if (!bs.length) continue;   // its button is not on the screen now: nothing to agree with
        named++;
        for (const b of bs) assert.equal(b.key, m[1], `${where}, ${from}: "${m[0]}" names ${m[1]}, its button (${b.act}:${b.id}) shows ${b.key}`);
      }
    }
    for (const m of text.matchAll(/\(([A-Z])(?=[,) ])/g)) assert.ok(known.has(m.index), `${where}, ${from}: a key no entry knows: "${text.slice(Math.max(0, m.index - 30), m.index + 12)}"`);
    assert.ok(!/\((?:undefined|null)\)/.test(text), `${where}, ${from}: a key named that no button has: ${text.match(/.{0,40}\((?:undefined|null)\)/)}`);
  }
  return named;
}

test('key texts: every key an action\'s words name is the key its button shows, at Arrange and in battle, for every expedition and every action', async t => {
  const browser = await launch(t);
  if (!browser) return;
  // Every relic that gives an action or names a key, and the ones that share a key with them (the Curator’s Red Catalogue X with Stand
  // down, the Ropewalk Petition G with Draw the Wire, Empty Cartridge V and the rest with Feint).
  const RELICS = ['prodding_rod', 'deep_recon', 'engineers_kit', 'last_dispatch', 'counterintelligence', 'covered_pit', 'shell_game', 'elastic_defense',
    'scout_report', 'turned_eye', 'false_colors', 'breakthrough', 'red_catalogue', 'peoples_army', 'empty_cartridge_box', 'second_muster', 'broken_spring',
    'ruthless_pursuit', 'forced_march', 'chain_of_command'];
  const deep = (start, extra = {}) => {
    const run = Run.newRun({ seed: 5, start });
    run.act = 3; run.map = Run.generateMap(run);
    for (const id of RELICS) run.relics.push(id);
    if (extra.ritebook) run.ritebook = extra.ritebook.slice();
    const node = run.map.rows[0][0];
    node.kind = 'fight';
    Run.enterNode(run, node.id);
    Run.lockLineup(run);
    return run;
  };
  let named = 0;
  try {
    for (const start of Object.keys(C.STARTS)) {
      const { page, errors } = await open(browser, deep(start, { ritebook: ['quietMind'] }));
      await page.locator('[data-act="start"]').waitFor();
      named += await checkKeyTexts(page, `${start} at Arrange`);
      await page.keyboard.press('F');
      await ready(page);
      named += await checkKeyTexts(page, `${start} in battle`);
      assert.deepEqual(errors, [], start);
      await page.close();
    }
    // An extra move armed: Stay (the Storming Ladder’s step), Decline (Exploitation's follow-up), Stand down (Fleet's run again).
    for (const [extra, shows] of [[{ stay: true, src: 'breakthrough' }, 'stay'], [{ optional: true, src: 'exploitation' }, 'decline'], [{ standDown: true, src: 'fleet' }, 'standDown']]) {
      const run = deep('grandarmy');
      Run.beginFight(run);
      const g = run.fight.game;
      g.turn = 'player';
      const p = g.pieces.find(q => q.owner === 'player' && q.alive && Engine.INFO[q.type].mover && Engine.movesFor(g, q).some(m => !m.attack));
      g.extra.player = Object.assign({ armed: true, lock: extra.optional ? { not: [] } : { only: p.id }, noAttack: true, oneStep: true }, extra);
      const { page, errors } = await open(browser, run);
      await ready(page);
      assert.equal(await page.locator(`#screen [data-act="action"][data-id="${shows}"]`).count(), 1, `${shows} is offered`);
      named += await checkKeyTexts(page, `${shows} armed`);
      assert.deepEqual(errors, [], shows);
      await page.close();
    }
    // A trade's Feint while the rites hold V: The Informer’s Letters, a revealed piece of yours and an unmoved hidden one
    // beside it, both picked; the hint names the keys of Trade them and Feint (a spare letter). With every action relic
    // held every spare letter is taken: Feint has none, and the hint names none.
    for (const full of [false, true]) {
      let run;
      if (full) run = deep('grandarmy', { ritebook: ['quietMind'] });
      else { run = descent(SEED.none, { relics: ['counterintelligence'] }); run.ritebook = ['quietMind']; }
      const P = board(run, [
        ['book', 'player', q => q.type === 'banner', 6, 0],
        ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
        ['shown', 'player', weak, 5, 3, { revealed: true }],
        ['hid', 'player', weak, 6, 3],
        ['foe', 'enemy', mover(), 1, 1],
      ]);
      const { page, errors } = await open(browser, run);
      await ready(page);
      await page.keyboard.press(await page.locator('.fight-acts [data-act="trade"]').getAttribute('data-key'));
      await cell(page, P.shown.r, P.shown.c).click();
      await cell(page, P.hid.r, P.hid.c).click();
      await page.locator('#screen [data-act="trade-go"][data-id="0"]').waitFor();
      named += await checkKeyTexts(page, `a trade picked${full ? ', every relic held' : ''}`);
      const feint = await page.locator('#screen [data-act="trade-go"][data-id="0"]').getAttribute('data-key');
      if (full) assert.match(await page.locator('#screen .fight-acts').innerText(), feint ? new RegExp(`feint \\(${feint}\\)`) : /or feint: /);
      else {
        // The rites hold V (their button, when a rite can be read now, shows it).
        if (await page.locator('#screen [data-act="rites"]').count()) assert.equal(await page.locator('#screen [data-act="rites"]').getAttribute('data-key'), 'V', 'the rites hold V');
        assert.ok(feint && feint !== 'V', `Feint takes a spare letter (${feint})`);
        assert.match(await page.locator('#screen .fight-acts').innerText(), new RegExp(`feint \\(${feint}\\)`));
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
    assert.ok(named >= 30, `the words named keys of buttons on the screen ${named} times`);
  } finally { await browser.close(); }
});
