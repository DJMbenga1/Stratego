'use strict';
/* Gratification in every fight (js/ui.js "Gratification", js/audio.js, js/skin.js pt-* and grat-card), in the browser:
 * - particles over the board for a fall (paper scraps and ink), brass for your upset, that go on their own; none with
 *   the Animations setting Off or with reduced motion; a skip clears them at once;
 * - sounds asked of FD.Audio.play (stubbed here: the names are recorded, nothing is played) for an upset, the first
 *   blood, a probe, a swap, a combo rising with its count, a supported attack, a decline, a Breach arrival, the Breaking
 *   near, a master's fall and the fight's end; none with the Sound setting off;
 * - the words beside a square (Upset, First blood, Supported, Combo n, Held the line, They break, Master felled,
 *   Flawless) that show and go, never take a click, and never sit over the chosen soldier's plates;
 * - the combo's plaque a step larger at 3 and again at 4 and more;
 * - the end card's accolades, the same in two fights the player saw alike though the horrors' hidden kinds differ;
 * - the board's size never moves.
 * Skipped where Playwright or its Chromium is not installed. Run it from the file and over http (STRATEGO_TEST_URL). */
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

// The sounds this work adds (js/audio.js); the older ones (a click, a move, a clash) are not this test's business.
const GRAT_SOUNDS = ['upset', 'blood-yours', 'blood-theirs', 'support', 'probe', 'swap', 'decline', 'pressure-1', 'pressure-2', 'pressure-3',
  'pressure-4', 'manuscript', 'shelves', 'breach-yours', 'breach-theirs', 'breaking-near', 'combo', 'master-fall', 'flawless', 'fight-end'];
const isGrat = n => GRAT_SOUNDS.indexOf(String(n).split(':')[0]) >= 0;

async function launch(t) {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) t.skip('Playwright or Chromium not installed');
  return browser;
}
// A descent fight at its lineup step (the Grand Army, Floor I), with its host when one is given.
function descentFight(seed = 5, units = [], host = null) {
  const run = Run.newRun({ seed, start: 'grandarmy' });
  for (const u of units) Run.addUnit(run, u);
  const node = run.map.rows[0][0];
  node.kind = 'fight';
  Run.enterNode(run, node.id);
  if (host) run.fight.host.army = host;
  Run.lockLineup(run);
  return run;
}
// A master's fight at its lineup step.
function masterFight(boss = 'follower') {
  const run = Run.newRun({ seed: 11, start: 'grandarmy' });
  run.act = 1; run.bosses[1] = boss;
  run.map = Run.generateMap(run);
  const room = run.map.rows[0][0];
  room.kind = 'boss'; room.boss = Run.bossOf(run, run.act);
  Run.enterNode(run, room.id);
  Run.lockLineup(run, true);
  return run;
}
// Seeds whose first fight is dealt an objective (as test/ui-objectives.test.js finds them).
const SEED = { breach: 53, rout: 31 };
/* A begun fight with only the pieces named, where they are named (the rest fallen, face up), whose turn it is; the
 * ground open but for the squares in lakes (or, with walls, every other square shelving but these and the pieces'
 * own). keepObjective: the fight's own objective stays (else none, so a board this bare is not won by the Breaking). */
function board(run, place, { turn = 'player', walls = null, lakes = [], keepObjective = false } = {}) {
  if (!keepObjective) run.fight.objective = null;
  Run.beginFight(run);
  const g = run.fight.game;
  for (const p of g.pieces) Object.assign(p, { alive: false, revealed: true });
  g.lakeGrid.fill(walls ? 1 : 0);
  for (const [r, c] of walls || []) g.lakeGrid[r * g.cols + c] = 0;
  for (const [, , , r, c] of place) g.lakeGrid[r * g.cols + c] = 0;
  for (const [r, c] of lakes) g.lakeGrid[r * g.cols + c] = 1;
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

/* Opens the saved fight. The page records what it shows, as it shows it: the most particles alive at once
 * (window.__live, from the layer's data-live), every word put beside a square (window.__calls), and every sound asked of
 * FD.Audio.play (window.__snd: its name, and a combo's count as "combo:n"), with the synth itself stubbed out. */
async function open(browser, run, { anim = 'full', sound = true, motion = 'no-preference', noWorker = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: motion });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(([saved, anim, sound, noWorker]) => {
    if (noWorker) window.Worker = undefined;
    window.__pace = [];
    localStorage.setItem('facedown.run', JSON.stringify(saved));
    localStorage.setItem('facedown.settings', JSON.stringify({ v: 2, anim, sound }));
    window.__live = 0; window.__calls = []; window.__snd = [];
    new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'attributes' && m.attributeName === 'data-live') window.__live = Math.max(window.__live, +m.target.dataset.live || 0);
        for (const n of m.addedNodes || []) if (n.classList && n.classList.contains('grat-call')) window.__calls.push(n.textContent);
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-live'] });
  }, [run, anim, sound, noWorker]);
  await page.goto(GAME_URL);
  await page.evaluate(() => { window.FD.Audio.play = (n, o) => { window.__snd.push(o && o.n ? n + ':' + o.n : n); return true; }; });
  await page.locator('[data-act="continue"]').click();
  return { page, errors };
}
const cell = (page, r, c) => page.locator(`.cell[data-r="${r}"][data-c="${c}"]`);
const ready = page => page.locator('.fight-id .st[data-ready="true"]').waitFor({ timeout: 30000 });
const snd = page => page.evaluate(() => window.__snd.slice());
const live = page => page.evaluate(() => +(document.querySelector('canvas.fx-parts')?.dataset.live || 0));
const boardBox = page => page.locator('.board').evaluate(el => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); });
// Waits until every sound named has been asked for (they follow the event by up to a third of a second).
const heard = (page, names, timeout = 5000) => page.waitForFunction(ns => ns.every(n => window.__snd.indexOf(n) >= 0), names, { timeout });

// Your 1 beside their 7, shown: the 1 strikes it down (an upset, and the fight's first blood).
function upsetFight() {
  const run = descentFight(5, ['assassin'], { warlord: 1, major: 1, banner: 1 });
  const P = board(run, [
    ['book', 'player', q => q.type === 'banner', 6, 0],
    ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
    ['one', 'player', q => q.type === 'assassin', 4, 3],
    ['seven', 'enemy', q => q.type === 'warlord', 3, 3, { revealed: true }],
    ['other', 'enemy', mover(q => q.type !== 'warlord'), 0, 0],
    ['mate', 'player', mover(q => q.type !== 'assassin'), 6, 6],
  ]);
  return { run, P };
}

test('a fall throws paper, ink and brass over the board, and they go; its word shows, takes no click, and goes; the board keeps its size', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const { run } = upsetFight();
    const { page, errors } = await open(browser, run);
    await ready(page);
    const before = await boardBox(page);
    await cell(page, 4, 3).click();
    await cell(page, 3, 3).click();
    // The clash plays, then the fall: particles on the layer, and the word beside the square.
    await page.waitForFunction(() => +(document.querySelector('canvas.fx-parts')?.dataset.live || 0) > 0, null, { timeout: 10000, polling: 10 });
    const shown = await page.evaluate(() => {
      const el = document.querySelector('.grat-call'), cv = document.querySelector('canvas.fx-parts');
      if (!el) return null;
      const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { text: el.textContent, at: el.dataset.at, events: getComputedStyle(el).pointerEvents, hit: hit === el || el.contains(hit),
        layer: getComputedStyle(cv).pointerEvents, layerZ: getComputedStyle(cv).zIndex, pixelated: getComputedStyle(cv).imageRendering,
        scale: cv.getBoundingClientRect().width / cv.width };
    });
    assert.ok(shown, 'a word beside the square');
    assert.equal(shown.text, C.GRAT_WORDS.upset);
    assert.equal(shown.at, '3,3');
    assert.equal(shown.events, 'none', 'the word takes no click');
    assert.equal(shown.hit, false, 'a click there goes to the board');
    assert.equal(shown.layer, 'none', 'the particles take no click');
    assert.equal(shown.pixelated, 'pixelated');
    assert.equal(shown.scale, 2, 'a canvas pixel is a skin pixel: 2 CSS px');
    // The board's size (where it stands may shake for a moment with the clash, and the rails beside it may settle).
    assert.deepEqual((await boardBox(page)).slice(2), before.slice(2), 'the board keeps its size');
    await heard(page, ['upset', 'blood-yours']);
    // They go on their own: the layer empties, the word goes.
    await page.waitForFunction(() => document.querySelector('canvas.fx-parts').dataset.live === '0' && !document.querySelector('.grat-call'), null, { timeout: 10000 });
    assert.ok(await page.evaluate(() => window.__live) >= 8, 'paper, ink and brass: a handful at least');
    assert.deepEqual((await boardBox(page)).slice(2), before.slice(2), 'and as they go');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('with the Animations setting Off, or with reduced motion, nothing is thrown and no word shows; fewer at Quick; with Sound off no sound is asked for', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    for (const opts of [{ anim: 'off', sound: false }, { anim: 'full', sound: false, motion: 'reduce' }]) {
      const { run } = upsetFight();
      const { page, errors } = await open(browser, run, opts);
      await ready(page);
      await cell(page, 4, 3).click();
      await cell(page, 3, 3).click();
      await page.waitForFunction(() => JSON.parse(localStorage.getItem('facedown.run')).fight.game.history.length === 1);
      await ready(page);
      await page.waitForTimeout(700);
      assert.equal(await page.evaluate(() => window.__live), 0, `no particles (${JSON.stringify(opts)})`);
      assert.equal(await live(page), 0);
      assert.deepEqual(await page.evaluate(() => window.__calls), [], 'no words');
      assert.deepEqual((await snd(page)).filter(isGrat), [], 'no sound asked for');
      assert.deepEqual(errors, []);
      await page.close();
    }
    // Sound on, animation Off: the sounds are the Sound setting's, the particles the Animations setting's.
    const { run } = upsetFight();
    const { page, errors } = await open(browser, run, { anim: 'off', sound: true });
    await ready(page);
    await cell(page, 4, 3).click();
    await cell(page, 3, 3).click();
    await heard(page, ['upset', 'blood-yours']);
    assert.equal(await page.evaluate(() => window.__live), 0);
    assert.deepEqual(errors, []);
    await page.close();
    // Quick: fewer. The same upset throws half as many as at full speed (24 there: 7 scraps, 6 flecks, 11 sparks).
    const quick = await open(browser, upsetFight().run, { anim: 'quick', sound: false });
    await ready(quick.page);
    await cell(quick.page, 4, 3).click();
    await cell(quick.page, 3, 3).click();
    await quick.page.waitForFunction(() => window.__live > 0, null, { timeout: 10000 });
    await quick.page.waitForFunction(() => document.querySelector('canvas.fx-parts').dataset.live === '0', null, { timeout: 10000 });
    const few = await quick.page.evaluate(() => window.__live);
    assert.ok(few > 0 && few <= 12, `fewer at Quick (${few})`);
    assert.deepEqual(quick.errors, []);
  } finally { await browser.close(); }
});

test('a skip clears the particles and the words at once', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descentFight(5);
    board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['striker', 'player', q => q.type === 'warlord', 5, 4],
      ['mate', 'player', mover(q => q.type !== 'warlord'), 6, 6],
      ['weak', 'enemy', weak, 4, 4, { revealed: true }],
      ['other', 'enemy', mover(), 1, 3],
    ]);
    const { page, errors } = await open(browser, run);
    await ready(page);
    await cell(page, 5, 4).click();
    await cell(page, 4, 4).click();
    await page.waitForFunction(() => +(document.querySelector('canvas.fx-parts')?.dataset.live || 0) > 0 && document.querySelector('.grat-call'), null, { timeout: 10000, polling: 10 });
    // Decline (the turn passes) and, in the same breath, a key while the horrors play: everything goes.
    const after = await page.evaluate(() => {
      const was = +document.querySelector('canvas.fx-parts').dataset.live;
      // (Your 7's strike was the turn's first action: decline the step, then end the turn.)
      for (const id of ['decline', 'endTurn']) {
        if (document.querySelector('.fight-id .st').dataset.ready === 'false') break;
        document.querySelector(`[data-act="action"][data-id="${id}"]`)?.click();
      }
      const theirs = document.querySelector('.fight-id .st').dataset.ready === 'false';
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', code: 'ShiftLeft', bubbles: true }));
      return { was, theirs, live: +document.querySelector('canvas.fx-parts').dataset.live, words: document.querySelectorAll('.grat-call').length };
    });
    assert.ok(after.was > 0);
    assert.ok(after.theirs, 'their turn');
    assert.equal(after.live, 0, 'the particles are cleared');
    assert.equal(after.words, 0, 'the words are cleared');
    await page.waitForFunction(() => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return g.phase !== 'battle' || (g.turn === 'player' && g.moves.enemy >= 1); }, null, { timeout: 30000 });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('sounds for a probe, a swap, a combo rising with its count, a supported attack and a decline; the combo plaque grows a step at 3 and at 4', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // Probe a hidden horror, swap two soldiers, then your 4 strikes their shown 4 with a soldier of yours beside it: the
    // support turns a trade into a win (and Exploitation follows), four of your rules in one turn.
    const run = descentFight(5, [], { major: 2, captain: 1, banner: 1 });
    board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['prober', 'player', mover(q => q.type !== 'major'), 4, 1],
      ['mate', 'player', mover(q => q.type !== 'major'), 4, 2],
      ['four', 'player', q => q.type === 'major', 5, 4],
      ['beside', 'player', mover(q => q.type !== 'major'), 4, 5],
      ['theirFour', 'enemy', q => q.type === 'major', 4, 4, { revealed: true }],
      ['hidden', 'enemy', mover(), 3, 1],
      ['other', 'enemy', mover(), 1, 3],
    ]);
    const { page, errors } = await open(browser, run);
    await ready(page);
    const chipNow = () => page.evaluate(() => { const c = document.querySelector('.combo-chip'); return c ? { text: c.textContent, cls: c.className } : null; });
    // The probe: its knock; one rule, no count.
    await page.keyboard.press('O');
    await cell(page, 3, 1).click();
    await heard(page, ['probe']);
    assert.equal(await chipNow(), null);
    // The swap: its slide, and the second rule of the turn: Combo 2, its bell, the plaque as it was.
    await page.keyboard.press('C');
    await cell(page, 4, 1).click();
    const two = await page.evaluate(() => {
      document.querySelector('.cell[data-r="4"][data-c="2"]').click();
      const c = document.querySelector('.combo-chip');
      return c ? { text: c.textContent, cls: c.className } : null;
    });
    assert.deepEqual(two, { text: 'Combo 2', cls: 'combo-chip' });
    await heard(page, ['swap', 'combo:2']);
    // The supported attack: support and Exploitation, Combo 4 on the amber plaque, its squares ringed more strongly.
    await page.evaluate(() => { window.__chips = []; new MutationObserver(l => { for (const m of l) for (const n of m.addedNodes) if (n.classList?.contains('combo-chip')) window.__chips.push({ text: n.textContent, cls: n.className, ring: document.querySelectorAll('.board .hl.combo').length }); }).observe(document.querySelector('.housing'), { childList: true }); });
    await cell(page, 5, 4).click();
    await cell(page, 4, 4).click();
    await page.waitForFunction(() => window.__chips.length > 0, null, { timeout: 10000 });
    const four = (await page.evaluate(() => window.__chips))[0];
    assert.equal(four.text, 'Combo 4');
    assert.equal(four.cls, 'combo-chip c4');
    assert.ok(four.ring >= 1, 'a combo of 4 rings its squares amber and brass');
    await heard(page, ['combo:4', 'support', 'blood-yours']);
    assert.ok((await page.evaluate(() => window.__calls)).indexOf(C.GRAT_WORDS.supported) >= 0, 'the word beside the square: Supported');
    // Decline: its step down.
    await page.locator('[data-act="action"][data-id="decline"]').click();
    await heard(page, ['decline']);
    // The bell rises with the count.
    assert.deepEqual((await snd(page)).filter(n => /^combo/.test(n)), ['combo:2', 'combo:4']);
    assert.deepEqual(errors, []);
    await page.close();

    // Three rules (Probe, the swap, Exploitation): Combo 3, a step larger, and its word beside the square.
    const run3 = descentFight(5);
    board(run3, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['striker', 'player', q => q.type === 'warlord', 5, 4],
      ['prober', 'player', mover(q => q.type !== 'warlord'), 4, 1],
      ['mate', 'player', mover(q => q.type !== 'warlord'), 4, 2],
      ['weak', 'enemy', weak, 4, 4, { revealed: true }],
      ['hidden', 'enemy', mover(), 3, 1],
      ['other', 'enemy', mover(), 1, 3],
    ]);
    const second = await open(browser, run3);
    const p3 = second.page;
    await ready(p3);
    await p3.keyboard.press('O');
    await cell(p3, 3, 1).click();
    await p3.keyboard.press('C');
    await cell(p3, 4, 1).click();
    await cell(p3, 4, 2).click();
    await p3.evaluate(() => { window.__chips = []; new MutationObserver(l => { for (const m of l) for (const n of m.addedNodes) if (n.classList?.contains('combo-chip')) window.__chips.push({ text: n.textContent, cls: n.className, size: parseFloat(getComputedStyle(n).fontSize) }); }).observe(document.querySelector('.housing'), { childList: true }); });
    await cell(p3, 5, 4).click();
    await cell(p3, 4, 4).click();
    await p3.waitForFunction(() => window.__chips.length > 0, null, { timeout: 10000 });
    assert.deepEqual((await p3.evaluate(() => window.__chips))[0], { text: 'Combo 3', cls: 'combo-chip c3', size: 20 });
    await heard(p3, ['combo:3', 'blood-yours']);
    assert.ok((await p3.evaluate(() => window.__calls)).indexOf(C.GRAT_WORDS.combo(3)) >= 0, 'Combo 3 beside the square');
    assert.deepEqual(second.errors, []);
  } finally { await browser.close(); }
});

test('First blood beside its square; no word ever over the chosen soldier\'s plates', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // Your 7 strikes their shown 4 (first blood, no upset); your 2 beside a hidden horror has a plate (Probe) when chosen.
    const run = descentFight(5);
    board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['striker', 'player', q => q.type === 'warlord', 4, 3],
      ['prober', 'player', mover(q => q.type !== 'warlord'), 3, 4],
      ['weak', 'enemy', weak, 3, 3, { revealed: true }],
      ['hidden', 'enemy', mover(), 2, 4],
      ['other', 'enemy', mover(), 0, 0],
    ]);
    const { page, errors } = await open(browser, run);
    await ready(page);
    await cell(page, 4, 3).click();
    await cell(page, 3, 3).click();
    await page.waitForFunction(() => document.querySelector('.grat-call'), null, { timeout: 10000, polling: 10 });
    assert.equal(await page.locator('.grat-call').textContent(), C.GRAT_WORDS.firstBlood);
    assert.equal(await page.locator('.grat-call').getAttribute('data-at'), '3,3');
    // One word a square.
    assert.equal(await page.locator('.grat-call[data-at="3,3"]').count(), 1);
    // Choose the soldier beside it: its plates come, and no word sits over them.
    const clear = () => page.evaluate(() => {
      const plates = document.querySelector('.ctx-acts');
      if (!plates) return { plates: false, ok: true };
      const pb = plates.getBoundingClientRect(), ov = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      return { plates: true, ok: [...document.querySelectorAll('.grat-call')].every(el => !ov(el.getBoundingClientRect(), pb)) };
    });
    assert.ok((await clear()).ok);
    await cell(page, 3, 4).click();
    const now = await clear();
    assert.ok(now.plates, 'the chosen soldier shows its plates');
    assert.ok(now.ok, 'no word over them');
    await heard(page, ['blood-yours']);
    assert.ok(!(await snd(page)).includes('upset'), 'a 7 over a 4 is no upset');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('accolades: the end card says what happened worth remembering, the same where you saw the same though the horrors\' hidden kinds differ', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // The horrors keep one hidden soldier, walled into a corner (a 4 in one fight, a 6 in the other); it never moves.
    // You swap two soldiers, your 1 strikes their shown 7, and you decline Exploitation: they have no move left.
    const play = async hiddenKind => {
      const run = descentFight(5, ['assassin'], { warlord: 1, major: 1, captain: 1, banner: 1 });
      board(run, [
        ['book', 'player', q => q.type === 'banner', 6, 0],
        ['one', 'player', q => q.type === 'assassin', 4, 3],
        ['mate', 'player', mover(q => q.type !== 'assassin'), 5, 5],
        ['mate2', 'player', mover(q => q.type !== 'assassin'), 5, 6],
        ['seven', 'enemy', q => q.type === 'warlord', 3, 3, { revealed: true }],
        ['x', 'enemy', q => q.type === hiddenKind, 0, 0],
        ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ], { lakes: [[0, 1], [1, 0]] });
      const { page, errors } = await open(browser, run);
      await ready(page);
      await page.keyboard.press('C');
      await cell(page, 5, 5).click();
      await cell(page, 5, 6).click();
      await cell(page, 4, 3).click();
      await cell(page, 3, 3).click();
      await page.locator('[data-act="action"][data-id="decline"]').click();
      await page.locator('.endcard').waitFor({ timeout: 30000 });
      const out = {
        title: (await page.locator('.endcard h2').textContent()).trim(),
        lines: await page.locator('.endcard .af-accolades li').allTextContents(),
        calls: await page.evaluate(() => window.__calls.slice()),
        late: await page.locator('.endcard').evaluate(el => el.classList.contains('late')),
      };
      await heard(page, ['fight-end', 'flawless']);
      out.snd = (await snd(page)).filter(isGrat);
      out.errors = errors;
      await page.close();
      return out;
    };
    const a = await play('major'), b = await play('captain');
    assert.deepEqual(a.errors, []);
    assert.deepEqual(b.errors, []);
    assert.equal(a.title, 'Victory');
    const want = C.accoladeLines({ won: true, flawless: true, rounds: 1, upsets: [{ mine: '1', theirs: '7' }], best: 2, first: { by: 'yours', round: 1 } });
    assert.deepEqual(want, ['Flawless: none of yours fell', 'An upset: your 1 over their 7', 'Longest combo: 2', 'First blood: yours, round 1']);
    assert.deepEqual(a.lines, want, 'at most four lines, the rarest first');
    // The same lines, words and sounds whatever the hidden soldier was.
    assert.deepEqual(b.lines, a.lines);
    assert.deepEqual(b.calls, a.calls);
    assert.deepEqual(b.snd.slice().sort(), a.snd.slice().sort());
    for (const l of a.lines) assert.doesNotMatch(l, /\b[46]\b/, 'nothing of the hidden soldier');
    // The win's last word ("Flawless") is seen a moment before the card.
    assert.ok(a.calls.indexOf(C.GRAT_WORDS.flawless) >= 0);
    assert.ok(a.late, 'the card waits a moment for it');
    assert.ok(a.snd.indexOf('victory') < 0);

    // A fight with nothing to say gets no list: lost at once (your book taken, or no move left to you), no soldier fell.
    const run = descentFight(5);
    board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['mover', 'player', mover(), 6, 6],
      ['taker', 'enemy', mover(), 5, 0, { revealed: true }],
      ['x', 'enemy', mover(), 0, 0],
    ], { turn: 'enemy', walls: [[5, 1]] });
    const { page, errors } = await open(browser, run, { anim: 'off' });
    await page.locator('.endcard').waitFor({ timeout: 30000 });
    assert.equal((await page.locator('.endcard h2').textContent()).trim(), 'Defeat');
    assert.equal(await page.locator('.endcard .af-accolades').count(), 0, 'no list when there is nothing to say');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('a master\'s fall: its fanfare in place of the victory\'s, torn pages, "Master felled", and the end card\'s line', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = masterFight();
    board(run, [
      ['seven', 'player', q => q.type === 'warlord', 1, 6],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['other', 'enemy', mover(), 0, 0],
    ], { keepObjective: true });
    assert.ok(run.fight.boss);
    const { page, errors } = await open(browser, run);
    await ready(page);
    const before = await boardBox(page);
    await cell(page, 1, 6).click();
    await cell(page, 0, 6).click();
    await page.locator('.endcard').waitFor({ state: 'attached', timeout: 30000 });
    await page.waitForFunction(() => window.__calls.length > 0, null, { timeout: 10000 });
    assert.equal((await page.evaluate(() => window.__calls))[0], C.GRAT_WORDS.masterFelled);
    assert.ok(await page.evaluate(() => window.__live) >= 20, 'torn pages over the board, and brass');
    assert.deepEqual((await boardBox(page)).slice(2), before.slice(2), 'the board keeps its size');
    await heard(page, ['master-fall', 'fight-end', 'flawless']);
    await page.waitForTimeout(700);
    assert.ok((await snd(page)).indexOf('victory') < 0, 'the fanfare is the master\'s own');
    await page.locator('.endcard [data-act="continue-fight"]').waitFor({ state: 'visible', timeout: 10000 });
    const lines = await page.locator('.endcard .af-accolades li').allTextContents();
    assert.equal(lines[0], 'Master felled in 1 round');
    assert.ok(lines.indexOf('Flawless: none of yours fell') >= 0);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('the Breach and the Breaking: Held the line and its call, the Breaking near, They break; the end card names the way it was won', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // The Breach: your raider steps onto their back row (its call, and "Held the line"), holds it through their turn, wins.
    const run = descentFight(SEED.breach);
    assert.equal(run.fight.objective, 'breach');
    board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['raider', 'player', mover(q => q.type !== 'runner'), 1, 2],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['pacer', 'enemy', mover(), 3, 6],
    ], { walls: [[0, 2], [4, 6]], keepObjective: true });
    let { page, errors } = await open(browser, run);
    await ready(page);
    await cell(page, 1, 2).click();
    await cell(page, 0, 2).click();
    await heard(page, ['breach-yours']);
    await page.locator('.endcard').waitFor({ timeout: 30000 });
    assert.ok((await page.evaluate(() => window.__calls)).indexOf(C.GRAT_WORDS.heldLine) >= 0);
    const lines = await page.locator('.endcard .af-accolades li').allTextContents();
    assert.match(lines[0], /^Won by the Breach in \d+ rounds?$/);
    assert.deepEqual(errors, []);
    await page.close();

    // The Breaking near: their army one fall from its line.
    const near = descentFight(SEED.rout);
    assert.equal(near.fight.objective, 'rout');
    board(near, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['striker', 'player', q => q.type === 'warlord', 5, 4],
      ['p2', 'player', mover(q => q.type !== 'warlord'), 6, 5],
      ['p3', 'player', mover(q => q.type !== 'warlord'), 6, 6],
      ['weak', 'enemy', weak, 4, 4, { revealed: true }],
      ['other', 'enemy', mover(), 1, 1],
      ['other2', 'enemy', mover(), 0, 3],
    ], { keepObjective: true });
    near.fight.game.memo.enemy.rout = { n: { player: 9, enemy: 9 }, t: { player: 1, enemy: 1 }, near: { player: false, enemy: false }, said: true };
    ({ page, errors } = await open(browser, near));
    await ready(page);
    await cell(page, 5, 4).click();
    await cell(page, 4, 4).click();
    await heard(page, ['breaking-near']);
    assert.deepEqual(errors, []);
    await page.close();

    // They break: the stroke that breaks their army ends the fight; its word is seen before the card.
    const brk = descentFight(SEED.rout);
    board(brk, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['striker', 'player', q => q.type === 'warlord', 5, 4],
      ['p2', 'player', mover(q => q.type !== 'warlord'), 6, 5],
      ['p3', 'player', mover(q => q.type !== 'warlord'), 6, 6],
      ['weak', 'enemy', weak, 4, 4, { revealed: true }],
      ['other', 'enemy', mover(), 1, 1],
    ], { keepObjective: true });
    brk.fight.game.memo.enemy.rout = { n: { player: 9, enemy: 9 }, t: { player: 1, enemy: 1 }, near: { player: false, enemy: true }, said: true };
    ({ page, errors } = await open(browser, brk));
    await ready(page);
    await cell(page, 5, 4).click();
    await cell(page, 4, 4).click();
    await page.locator('.endcard').waitFor({ state: 'attached', timeout: 30000 });
    await page.waitForFunction(w => window.__calls.indexOf(w) >= 0, C.GRAT_WORDS.theyBreak, { timeout: 10000 });
    await page.locator('.endcard [data-act="continue-fight"]').waitFor({ state: 'visible', timeout: 10000 });
    const brkLines = await page.locator('.endcard .af-accolades li').allTextContents();
    assert.equal(brkLines[0], 'Won by the Breaking in 1 round');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

// The first fight (the Grand Army, Floor I) dealt this battlefield condition and no objective.
function conditionFight(condition) {
  for (let seed = 1; seed < 200; seed++) {
    const run = descentFight(seed);
    if ((run.fight.condition || null) === condition && !run.fight.objective) return run;
  }
  throw new Error('no fight with condition ' + condition);
}

test('the Manuscript read: its sound, and violet motes on the soldier it shows', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = conditionFight('manuscript');
    Run.beginFight(run);
    const M = Object.assign({}, run.fight.game.memo.enemy.manuscript);
    assert.ok(M && M.by == null);
    const from = M.r < 6 ? [M.r + 1, M.c] : [M.r - 1, M.c];
    const free = (r, c) => !(r === M.r && c === M.c) && !(r === from[0] && c === from[1]);
    const P = board(run, [
      ['reader', 'player', mover(q => q.type !== 'runner'), from[0], from[1]],
      ['book', 'player', q => q.type === 'banner', ...(free(6, 0) ? [6, 0] : [6, 1])],
      ['mate', 'player', mover(q => q.type !== 'runner'), ...(free(6, 6) ? [6, 6] : [5, 6])],
      ['theirBook', 'enemy', q => q.type === 'banner', ...(free(0, 6) ? [0, 6] : [0, 5])],
      ['other', 'enemy', mover(), ...(free(0, 0) ? [0, 0] : [0, 1])],
    ]);
    run.fight.game.memo.enemy.manuscript = M;
    const { page, errors } = await open(browser, run);
    await ready(page);
    await cell(page, from[0], from[1]).click();
    await cell(page, M.r, M.c).click();
    await heard(page, ['manuscript']);
    await page.waitForFunction(() => window.__live > 0, null, { timeout: 10000 });
    const g = JSON.parse(await page.evaluate(() => localStorage.getItem('facedown.run'))).fight.game;
    assert.equal(g.memo.enemy.manuscript.by, 'player', 'read');
    assert.ok(g.pieces.find(p => p.id === P.reader.id).revealed, 'the rule showed the soldier that read it');
    assert.deepEqual(await page.evaluate(() => window.__calls), [], 'no word for it');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('dust only where a long route ends, not on its steps', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // Your soldier's route of three squares up the open middle; the horrors' one soldier, shown, paces its own pocket.
    const run = descentFight(5);
    board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['walker', 'player', mover(q => q.type !== 'runner'), 6, 3],
      ['mate', 'player', mover(q => q.type !== 'runner'), 6, 6],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['pacer', 'enemy', mover(), 0, 0, { revealed: true }],
    ], { lakes: [[1, 0], [1, 1], [0, 2]] });
    const { page, errors } = await open(browser, run);
    await ready(page);
    await cell(page, 6, 3).click();
    await cell(page, 3, 3).click();
    assert.equal(await cell(page, 3, 3).locator('.route-dot.end').count(), 1, 'a route is set');
    const at = async () => { const g = JSON.parse(await page.evaluate(() => localStorage.getItem('facedown.run'))).fight.game; const w = g.pieces.find(p => p.type && p.r >= 0 && p.alive && p.owner === 'player' && p.c === 3); return w ? w.r : null; };
    // One step a turn (a soldier acts once in a turn): step, End turn, the horrors' turn; twice; then the last step.
    for (const r of [5, 4]) {
      await ready(page);
      await page.keyboard.press('R');
      await page.waitForFunction(r => JSON.parse(localStorage.getItem('facedown.run')).fight.game.pieces.some(p => p.owner === 'player' && p.alive && p.r === r && p.c === 3), r, { timeout: 30000 });
      await page.waitForTimeout(500);
      assert.equal(await page.evaluate(() => window.__live), 0, `no dust on the step to row ${r}`);
      const n = (await page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')).fight.game.moves.enemy)) || 0;
      await page.keyboard.press('F');
      await page.waitForFunction(n => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return g.turn === 'player' && g.moves.enemy > n; }, n, { timeout: 30000 });
      assert.equal(await cell(page, 3, 3).locator('.route-dot.end').count(), 1, 'the route is still set');
    }
    await ready(page);
    await page.keyboard.press('R');
    await page.waitForFunction(() => window.__live > 0, null, { timeout: 10000 });
    assert.equal(await at(), 3, 'it arrived');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('the particle sprites and the word\'s card are pixel art from the skin, lit from the top left', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(__dirname, '..', 'tools', 'skin-preview.html')).href);
    const got = await page.evaluate(() => {
      const K = window.FD.Skin, out = {};
      for (const k of ['pt-scrap', 'pt-ink', 'pt-brass', 'pt-dust', 'pt-mote', 'pt-page', 'grat-pip']) out[k] = !!(K.I[k] && K.urls[k] && K.canvasOf(k));
      for (const k of ['grat-card', 'grat-card-brass', 'hl-combo', 'plq-combo']) out[k] = !!(K.A[k] && getComputedStyle(document.documentElement).getPropertyValue('--sk-' + k));
      out.parts = document.querySelectorAll('#parts figure').length;
      out.grat = document.querySelectorAll('#grat figure').length;
      // Lit from the top left: a brass spark's top-left lit pixel is lighter than its bottom-right one.
      const g = K.I['pt-brass'], lum = c => { const n = parseInt(c.slice(1), 16); return (n >> 16) + ((n >> 8) & 255) + (n & 255); };
      const px = (x, y) => g.px[y * g.w + x];
      out.lit = lum(px(3, 1)) > lum(px(3, 5));
      return out;
    });
    for (const [k, v] of Object.entries(got)) if (typeof v === 'boolean') assert.ok(v, k);
    assert.equal(got.parts, 6, 'each particle sheet in the preview');
    assert.ok(got.grat >= 4, 'the words and the combo plaque in the preview');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
