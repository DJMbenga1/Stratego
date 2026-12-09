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
const GRAT_SOUNDS = ['clash-upset', 'clash-first-yours', 'clash-first-theirs', 'clash-support', 'know-probe', 'brd-swap', 'brd-decline', 'cond-pressure-1', 'cond-pressure-2', 'cond-pressure-3',
  'cond-pressure-4', 'cond-manuscript', 'cond-shelves', 'cond-breach-yours', 'cond-breach-theirs', 'cond-breaking-near', 'cond-combo', 'sting-master-falls', 'sting-flawless'];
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
// Exploitation and the Probe are no base rules (the owner, 9 Dec 2026): the Sounding Cane gives you the Probe (O), and
// Exploitation is an ability a piece holds.
const cane = run => { const g = run.fight.game; g.mods.player.soundingCane = 1; g.uses.player.probe = 1; };
const exploits = p => { p.quirks = (p.quirks || []).concat(['exploitation']); return p; };
// Go again (js/combat.js), as a rite read before the turn's first action would give it: the turn holds four actions.
const goAgain = run => { const g = run.fight.game; g.memo.player.again = Engine.againNext(g, 'player', 'hourWithoutEnd'); };

/* Opens the saved fight. The page records what it shows, as it shows it: the most particles alive at once
 * (window.__live, from the layer's data-live), every word put beside a square (window.__calls), and every sound asked of
 * FD.Audio.play (window.__snd: its name, and a combo's count as "combo:n"), with the synth itself stubbed out. */
async function open(browser, run, { anim = 'full', sound = true, motion = 'no-preference', noWorker = false, viewport = { width: 1366, height: 768 }, mobile = false } = {}) {
  const page = await browser.newPage(Object.assign({ viewport, reducedMotion: motion }, mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : {}));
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

// Your 7 strikes their shown lesser horror: first blood, and no upset (no feat: its word shows beside the square).
function bloodFight() {
  const run = descentFight(5);
  board(run, [
    ['book', 'player', q => q.type === 'banner', 6, 0],
    ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
    ['striker', 'player', q => q.type === 'warlord', 4, 3],
    ['weak', 'enemy', weak, 3, 3, { revealed: true }],
    ['other', 'enemy', mover(), 0, 0],
    ['mate', 'player', mover(q => q.type !== 'warlord'), 6, 6],
  ]);
  return run;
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
    // The clash plays, then the fall: particles on the layer; and, the 1 having struck the 7 down, the feat's title card
    // over the board (Significance), which says what the upset's word would (so no word repeats it).
    await page.waitForFunction(() => +(document.querySelector('canvas.fx-parts')?.dataset.live || 0) > 0, null, { timeout: 10000, polling: 10 });
    await page.waitForFunction(() => document.querySelector('.housing .feat'), null, { timeout: 10000, polling: 10 });
    const shown = await page.evaluate(() => {
      const el = document.querySelector('.housing .feat'), cv = document.querySelector('canvas.fx-parts');
      const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { text: el.querySelector('.ft').textContent, cls: el.className, events: getComputedStyle(el).pointerEvents, hit: hit === el || el.contains(hit),
        layer: getComputedStyle(cv).pointerEvents, layerZ: getComputedStyle(cv).zIndex, pixelated: getComputedStyle(cv).imageRendering,
        scale: cv.getBoundingClientRect().width / cv.width };
    });
    assert.equal(shown.text, 'Assassination');
    assert.equal(shown.cls, 'feat you f-assassin');
    assert.equal(shown.events, 'none', 'the card takes no click');
    assert.equal(shown.hit, false, 'a click there goes to the board');
    assert.ok(!(await page.evaluate(() => window.__calls)).includes(C.GRAT_WORDS.upset), 'no upset word beside the card');
    assert.equal(shown.layer, 'none', 'the particles take no click');
    assert.equal(shown.pixelated, 'pixelated');
    assert.equal(shown.scale, 2, 'a canvas pixel is a skin pixel: 2 CSS px');
    // The board's size (where it stands may shake for a moment with the clash, and the rails beside it may settle).
    assert.deepEqual((await boardBox(page)).slice(2), before.slice(2), 'the board keeps its size');
    await heard(page, ['clash-upset', 'clash-first-yours', 'clash-assassin']);
    // They go on their own: the layer empties, the card goes.
    await page.waitForFunction(() => document.querySelector('canvas.fx-parts').dataset.live === '0' && !document.querySelector('.grat-call, .housing .feat'), null, { timeout: 10000 });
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
    await heard(page, ['clash-upset', 'clash-first-yours']);
    assert.equal(await page.evaluate(() => window.__live), 0);
    assert.deepEqual(errors, []);
    await page.close();
    // Quick: fewer. The same upset throws half as many as at full speed (24 there: 7 scraps, 6 flecks, 11 sparks).
    const quick = await open(browser, upsetFight().run, { anim: 'quick', sound: false });
    await ready(quick.page);
    // The fall's own particles: counted up to the feat's title card (Significance), whose burst is its own.
    await quick.page.evaluate(() => new MutationObserver((l, o) => { if (l.some(m => [...m.addedNodes].some(n => n.classList?.contains('feat')))) { window.__fall = window.__live; o.disconnect(); } })
      .observe(document.querySelector('.housing'), { childList: true }));
    await cell(quick.page, 4, 3).click();
    await cell(quick.page, 3, 3).click();
    await quick.page.waitForFunction(() => window.__live > 0, null, { timeout: 10000 });
    await quick.page.waitForFunction(() => document.querySelector('canvas.fx-parts').dataset.live === '0', null, { timeout: 10000 });
    const few = await quick.page.evaluate(() => window.__fall ?? window.__live);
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
    // The fall's particles, then (after the names of the rules that acted) its word.
    await page.waitForFunction(() => +(document.querySelector('canvas.fx-parts')?.dataset.live || 0) > 0, null, { timeout: 10000, polling: 10 });
    await page.waitForFunction(() => document.querySelector('.grat-call'), null, { timeout: 10000, polling: 10 });
    // Decline (the turn passes) and, in the same breath, a key while the horrors play: everything goes.
    const after = await page.evaluate(() => {
      const was = document.querySelectorAll('.grat-call, .housing .ab-float, .housing .extra-notice').length + +document.querySelector('canvas.fx-parts').dataset.live;
      // (Your 7's strike was the turn's first action: decline the step, then end the turn.)
      for (const id of ['decline', 'endTurn']) {
        if (document.querySelector('.fight-id .st').dataset.ready === 'false') break;
        document.querySelector(`[data-act="action"][data-id="${id}"]`)?.click();
      }
      const theirs = document.querySelector('.fight-id .st').dataset.ready === 'false';
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', code: 'ShiftLeft', bubbles: true }));
      return { was, theirs, live: +document.querySelector('canvas.fx-parts').dataset.live, words: document.querySelectorAll('.grat-call, .housing .ab-float, .housing .extra-notice, .housing .feat, .housing .combo-chip').length };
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
    // The chain counts your actions in a turn (docs/ENGINE_REWORK.md section 6), and a go again makes the turn four:
    // probe a hidden horror (free: no link), swap two soldiers (1), step a third (2), then your 4 strikes their shown 4
    // with a soldier of yours beside it (3): the support turns a trade into a win, and Exploitation follows (declined);
    // a last maneuver (4).
    const run = descentFight(5, [], { major: 2, captain: 1, banner: 1 });
    const B1 = board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['prober', 'player', mover(q => q.type !== 'major'), 4, 1],
      ['mate', 'player', mover(q => q.type !== 'major'), 4, 2],
      ['four', 'player', q => q.type === 'major', 5, 4],
      // A soldier that has moved: both sides know it as a mover, so it supports (Engine.knownMover).
      ['beside', 'player', mover(q => q.type !== 'major'), 4, 5, { moved: true }],
      ['spare', 'player', mover(q => q.type !== 'major'), 6, 3],
      ['theirFour', 'enemy', q => q.type === 'major', 4, 4, { revealed: true }],
      ['hidden', 'enemy', mover(), 3, 1],
      ['other', 'enemy', mover(), 1, 3],
    ]);
    cane(run); exploits(B1.four); goAgain(run);
    const { page, errors } = await open(browser, run);
    await ready(page);
    const chipNow = () => page.evaluate(() => { const c = document.querySelector('.combo-chip'); return c ? { n: c.querySelector('.cc-n').textContent, cls: c.className } : null; });
    // The probe: its knock; a free action, no link.
    await page.keyboard.press('O');
    await cell(page, 3, 1).click();
    await heard(page, ['know-probe']);
    assert.equal(await chipNow(), null);
    // The swap (1) and a step (2): a plain turn's chain, no plaque.
    await page.keyboard.press('C');
    await cell(page, 4, 1).click();
    await cell(page, 4, 2).click();
    await heard(page, ['brd-swap']);
    await cell(page, 6, 3).click();
    await cell(page, 6, 2).click();
    await page.locator('.fight-id .st[data-ready="true"]').waitFor({ timeout: 10000 });
    assert.equal(await chipNow(), null, 'a chain of 2 shows nothing');
    // The supported attack (3): the plaque as the clash begins, its +1 told in the clash under your rank, its squares
    // ringed more strongly; Exploitation declined; the last maneuver (4) on the amber plaque.
    await page.evaluate(() => {
      window.__chips = []; window.__steps = [];
      const look = () => {
        const c = document.querySelector('.combo-chip'), n = c && c.querySelector('.cc-n').textContent, last = window.__chips[window.__chips.length - 1];
        if (c && !(last && last.n === n && last.cls === c.className)) window.__chips.push({ n, cls: c.className, ring: document.querySelectorAll('.board .hl.combo').length });
      };
      new MutationObserver(look).observe(document.querySelector('.housing'), { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
      new MutationObserver(l => { for (const m of l) for (const n of m.addedNodes) if (n.classList?.contains('fx-step')) window.__steps.push(n.textContent); }).observe(document.body, { subtree: true, childList: true });
    });
    await cell(page, 5, 4).click();
    await cell(page, 4, 4).click();
    await page.waitForFunction(() => window.__chips.some(c => c.n === '3'), null, { timeout: 10000 });
    assert.equal((await page.evaluate(() => window.__chips)).find(c => c.n === '3').cls, 'combo-chip c3');
    assert.equal(await page.locator('.combo-chip .cc-l').textContent(), 'Chain');
    assert.deepEqual(await page.evaluate(() => window.__steps), ['+1Supported attack'], 'the clash names the support under your rank');
    await heard(page, ['cond-combo:3', 'clash-support', 'clash-first-yours']);
    assert.ok(!(await page.evaluate(() => window.__calls)).includes(C.GRAT_WORDS.supported), 'the clash said it: no word repeats it');
    // Decline: its step down; no action, no link.
    await page.locator('[data-act="action"][data-id="decline"]').click();
    await heard(page, ['brd-decline']);
    await page.locator('.fight-id .st[data-ready="true"]').waitFor({ timeout: 10000 });
    await cell(page, 6, 2).click();
    await cell(page, 6, 3).click();
    await page.waitForFunction(() => window.__chips.some(c => c.n === '4'), null, { timeout: 10000 });
    const chips = await page.evaluate(() => window.__chips);
    assert.equal(chips.find(c => c.n === '4').cls, 'combo-chip c4', 'the fourth action: 4, on the amber plaque');
    assert.ok(chips.some(c => c.ring >= 1), 'in a chain of 3 or more your rules ring their squares amber and brass');
    // The bell rises with the count; the support rang as its own sound, once.
    assert.deepEqual((await snd(page)).filter(n => /^(cond-combo|clash-rank-up|clash-support)/.test(n)), ['cond-combo:3', 'clash-support', 'cond-combo:4']);
    assert.deepEqual(errors, []);
    await page.close();

    // Three actions (the swap, the attack, Exploitation's maneuver; the probe is free): the chain at 3, a step larger;
    // the count is the chain's alone (no word).
    const run3 = descentFight(5);
    const B3 = board(run3, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['striker', 'player', q => q.type === 'warlord', 5, 4],
      ['prober', 'player', mover(q => q.type !== 'warlord'), 4, 1],
      ['mate', 'player', mover(q => q.type !== 'warlord'), 4, 2],
      ['weak', 'enemy', weak, 4, 4, { revealed: true }],
      ['hidden', 'enemy', mover(), 3, 1],
      ['other', 'enemy', mover(), 1, 3],
    ]);
    cane(run3); exploits(B3.striker);
    const second = await open(browser, run3);
    const p3 = second.page;
    await ready(p3);
    await p3.keyboard.press('O');
    await cell(p3, 3, 1).click();
    await p3.keyboard.press('C');
    await cell(p3, 4, 1).click();
    await cell(p3, 4, 2).click();
    await cell(p3, 5, 4).click();
    await cell(p3, 4, 4).click();
    await heard(p3, ['clash-first-yours']);
    await p3.locator('.fight-id .st[data-ready="true"]').waitFor({ timeout: 10000 });
    await cell(p3, 4, 1).click();
    await cell(p3, 5, 1).click();
    await p3.waitForFunction(() => document.querySelector('.combo-chip .cc-n')?.textContent === '3', null, { timeout: 10000, polling: 10 });
    assert.deepEqual(await p3.evaluate(() => { const c = document.querySelector('.combo-chip'); return { cls: c.className, size: parseFloat(getComputedStyle(c).fontSize) }; }),
      { cls: 'combo-chip c3', size: 16 });
    await heard(p3, ['cond-combo:3', 'clash-first-yours']);
    assert.ok(!(await p3.evaluate(() => window.__calls)).includes(C.GRAT_WORDS.combo(3)), 'no word repeats the count');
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
    cane(run);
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
    await heard(page, ['clash-first-yours']);
    assert.ok(!(await snd(page)).includes('clash-upset'), 'a 7 over a 4 is no upset');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('accolades: the end card says what happened worth remembering, the same where you saw the same though the horrors\' hidden kinds differ', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // The horrors keep one hidden soldier, walled into a corner (a 4 in one fight, a 6 in the other); it never moves.
    // You swap two soldiers, your 1 strikes their shown 7, and you take Exploitation's maneuver (a chain of 3): they have
    // no move left.
    const play = async hiddenKind => {
      const run = descentFight(5, ['assassin'], { warlord: 1, major: 1, captain: 1, banner: 1 });
      const A = board(run, [
        ['book', 'player', q => q.type === 'banner', 6, 0],
        ['one', 'player', q => q.type === 'assassin', 4, 3],
        ['mate', 'player', mover(q => q.type !== 'assassin'), 5, 5],
        ['mate2', 'player', mover(q => q.type !== 'assassin'), 5, 6],
        ['seven', 'enemy', q => q.type === 'warlord', 3, 3, { revealed: true }],
        ['x', 'enemy', q => q.type === hiddenKind, 0, 0],
        ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ], { lakes: [[0, 1], [1, 0]] });
      exploits(A.one);
      const { page, errors } = await open(browser, run);
      await ready(page);
      await page.keyboard.press('C');
      await cell(page, 5, 5).click();
      await cell(page, 5, 6).click();
      await cell(page, 4, 3).click();
      await cell(page, 3, 3).click();
      await takeStep(page);
      await page.locator('.endcard').waitFor({ timeout: 30000 });
      const out = {
        title: (await page.locator('.endcard h2').textContent()).trim(),
        lines: await page.locator('.endcard .af-accolades li').allTextContents(),
        calls: await page.evaluate(() => window.__calls.slice()),
        late: await page.locator('.endcard').evaluate(el => el.classList.contains('late')),
      };
      await heard(page, ['sting-win', 'sting-flawless']);
      out.snd = (await snd(page)).filter(isGrat);
      out.errors = errors;
      await page.close();
      return out;
    };
    const a = await play('major'), b = await play('captain');
    assert.deepEqual(a.errors, []);
    assert.deepEqual(b.errors, []);
    assert.equal(a.title, 'Victory');
    const want = C.accoladeLines({ won: true, flawless: true, rounds: 1, upsets: [{ mine: '1', theirs: '7' }], best: 3, first: { by: 'yours', round: 1 } });
    assert.deepEqual(want, ['Flawless: none of yours fell', 'An upset: your 1 over their 7', 'Longest chain: 3', 'First blood: yours, round 1']);
    assert.ok(!C.accoladeLines({ won: true, best: 2 }).some(l => /chain/.test(l)), 'a plain turn is a chain of 2: no line');
    assert.deepEqual(a.lines, want, 'at most four lines, the rarest first');
    // The same lines, words and sounds whatever the hidden soldier was.
    assert.deepEqual(b.lines, a.lines);
    assert.deepEqual(b.calls, a.calls);
    assert.deepEqual(b.snd.slice().sort(), a.snd.slice().sort());
    for (const l of a.lines) assert.doesNotMatch(l, /\b[46]\b/, 'nothing of the hidden soldier');
    // The win's last word ("Flawless") is seen a moment before the card.
    assert.ok(a.calls.indexOf(C.GRAT_WORDS.flawless) >= 0);
    assert.ok(a.late, 'the card waits a moment for it');
    assert.ok(a.snd.indexOf('sting-win') < 0);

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
    await heard(page, ['sting-master-falls', 'sting-flawless']);
    await page.waitForTimeout(700);
    assert.ok((await snd(page)).indexOf('sting-win') < 0, 'the fanfare is the master\'s own');
    await page.locator('.endcard [data-act="continue-fight"]').waitFor({ state: 'visible', timeout: 10000 });
    const lines = await page.locator('.endcard .af-accolades li').allTextContents();
    assert.equal(lines[0], 'Master felled in 1 round');
    assert.ok(lines.indexOf('Flawless: none of yours fell') >= 0);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

// The Floor II freeze (owner, 8 Dec 2026): a won fight in which a rule of yours with no icon of its own had fired (a
// soldier's new ability, xNewAbilities) threw as the end card listed it, so the Volume was taken and no card came. The
// card shows, its Battle details list the rule with the rules' common mark, and Continue leads on to the reward.
test('a won fight\'s end card shows when a rule of yours with no icon of its own fired in it', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descentFight(5);
    board(run, [
      ['seven', 'player', q => q.type === 'warlord', 1, 6],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['other', 'enemy', mover(), 0, 0],
    ]);
    run.fight.fired = { 'xNewAbilities|player': 2 };
    const { page, errors } = await open(browser, run);
    await ready(page);
    await cell(page, 1, 6).click();
    await cell(page, 0, 6).click();
    await page.locator('.endcard').waitFor({ state: 'attached', timeout: 30000 });
    assert.equal((await page.locator('.endcard h2').textContent()).trim(), 'Victory');
    const rows = page.locator('.endcard .af-firings li');
    assert.equal(await rows.count(), 1);
    assert.match(await rows.first().textContent(), /An ability×2/);
    assert.equal(await rows.first().locator('img.spr').count() > 0, true, 'drawn with a sprite, never a missing name');
    // The Reckoning counts the purse a line at a time (owner, 9 Dec 2026): Continue pressed during the count shows it
    // counted and leads nowhere yet; the next press leads on. Asked and pressed in one step, so the count cannot end between.
    const counting = await page.evaluate(() => { const was = !!document.querySelector('.endcard .endbox.counting'); document.querySelector('.endcard [data-act="continue-fight"]').click(); return was; });
    if (counting) {
      assert.equal(await page.locator('.endcard .endbox.counting').count(), 0, 'the first press shows the count done');
      assert.equal(await page.locator('.endcard .rk-row.rk-wait').count(), 0, 'every line in sight');
      assert.equal(await page.locator('[data-act="reward"]').count(), 0, 'and leads nowhere yet');
      await page.locator('.endcard [data-act="continue-fight"]').click();
    }
    await page.locator('[data-act="reward"]').first().waitFor({ timeout: 10000 });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

// The owner, 8 Dec 2026: "I had a rank 2 run across the board and die but its blood pattern appeared on the tile it came
// from not where the horror was." Who falls in a clash falls where the clash was, played or skipped.
test('a clash\'s blood is where the clash was: a 2 that ran across the board and lost bleeds on the horror\'s square', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    for (const skip of [false, true]) {
      const run = descentFight(5, [], { warlord: 1, major: 1, banner: 1 });
      board(run, [
        ['book', 'player', q => q.type === 'banner', 6, 0],
        ['two', 'player', q => q.type === 'runner', 6, 3],
        ['mate', 'player', mover(q => q.type !== 'runner'), 6, 6],
        ['seven', 'enemy', q => q.type === 'warlord', 1, 3, { revealed: true }],
        ['other', 'enemy', mover(q => q.type !== 'warlord'), 0, 0],
        ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ]);
      const { page, errors } = await open(browser, run);
      await ready(page);
      // Every fall and stain the clash leaves, by its square.
      await page.evaluate(() => {
        window.__falls = [];
        const X = FD.FX, kill = X.kill, add = X.addStain;
        X.kill = o => { window.__falls.push(['kill', o.r, o.c]); return kill(o); };
        X.addStain = s => { if (s.kind === 'blood') window.__falls.push(['stain', s.r, s.c]); return add(s); };
      });
      await cell(page, 6, 3).click();
      await cell(page, 1, 3).click();
      if (skip) await page.mouse.click(5, 5);   // a click skips the scene: only what stays on the stone is left
      await page.waitForFunction(() => window.__falls.length > 0, null, { timeout: 10000 });
      await page.waitForTimeout(400);
      const falls = await page.evaluate(() => window.__falls.slice());
      assert.ok(falls.every(([, r, c]) => r === 1 && c === 3), `${skip ? 'skipped' : 'played'}: on the horror's square, ${JSON.stringify(falls)}`);
      assert.equal(run.fight.game.pieces.find(p => p.owner === 'player' && p.type === 'runner').r, 6, 'the 2 started six rows down');
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
});

test('the Breach and the Breaking: Held the line and its call, the Breaking near, They break; the end card names the way it was won', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // The Breach: your raider steps onto their back row (its call), holds it through their turn, wins ("Held the line").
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
    // Each word with whether the fight had ended as it came (the end card is drawn before a win's words).
    await page.evaluate(() => {
      window.__said = [];
      new MutationObserver(l => { for (const m of l) for (const n of m.addedNodes) if (n.classList?.contains('grat-call')) window.__said.push({ text: n.textContent, at: n.dataset.at, ended: !!document.querySelector('.endcard') }); })
        .observe(document.body, { subtree: true, childList: true });
    });
    await cell(page, 1, 2).click();
    await cell(page, 0, 2).click();
    await heard(page, ['cond-breach-yours']);
    await page.locator('.endcard').waitFor({ timeout: 30000 });
    assert.ok((await page.evaluate(() => window.__calls)).indexOf(C.GRAT_WORDS.heldLine) >= 0);
    // Nothing is held as the soldier arrives (the report says it must still stand there when your turn comes back):
    // the word is the win's, beside the soldier that held.
    const held = (await page.evaluate(() => window.__said)).filter(x => x.text === C.GRAT_WORDS.heldLine);
    assert.equal(held.length, 1, 'once');
    assert.ok(held[0].ended, 'said as the Breach is won, not on the arrival');
    assert.equal(held[0].at, '0,2');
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
    await heard(page, ['cond-breaking-near']);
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
    await heard(page, ['cond-manuscript']);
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

/* ---------- Review fixes (the end card's room, the word's pop, the Hymn, a reload, the fanfare, their upset) ---------- */

// The accolades fight (as above): a swap, your 1 over their shown 7, a decline; Victory with four lines to say.
function accoladesFight() {
  const run = descentFight(5, ['assassin'], { warlord: 1, major: 1, captain: 1, banner: 1 });
  const B = board(run, [
    ['book', 'player', q => q.type === 'banner', 6, 0],
    ['one', 'player', q => q.type === 'assassin', 4, 3],
    ['mate', 'player', mover(q => q.type !== 'assassin'), 5, 5],
    ['mate2', 'player', mover(q => q.type !== 'assassin'), 5, 6],
    ['seven', 'enemy', q => q.type === 'warlord', 3, 3, { revealed: true }],
    ['x', 'enemy', q => q.type === 'major', 0, 0],
    ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
  ], { lakes: [[0, 1], [1, 0]] });
  exploits(B.one);   // the step to take: Exploitation is an ability now
  return run;
}
// Exploitation's maneuver after the strike: the soldier the swap put on (5,5) steps up, the turn's third action.
async function takeStep(page) {
  await page.locator('.fight-id .st[data-ready="true"]').waitFor({ timeout: 20000 });
  await cell(page, 5, 5).click();
  await cell(page, 4, 5).click();
}

test('the end card keeps the purse in sight: the accolades under the result, the reckoning\'s lines, then Silver and Sanity above the buttons; a short card shows the rarest two and does not scroll at 1280x800', async t => {
  // The Reckoning (owner, 9 Dec 2026): the purse comes after the lines it sums, and stays in sight on every screen.
  const browser = await launch(t);
  if (!browser) return;
  try {
    const sizes = [['phone', { width: 390, height: 844 }, true], ['small phone', { width: 360, height: 640 }, true], ['laptop', { width: 1280, height: 800 }, false], ['desktop', { width: 1920, height: 1080 }, false]];
    for (const [name, viewport, mobile] of sizes) {
      const { page, errors } = await open(browser, accoladesFight(), { anim: 'off', sound: false, viewport, mobile });
      await ready(page);
      await page.keyboard.press('C');
      await cell(page, 5, 5).click();
      await cell(page, 5, 6).click();
      await cell(page, 4, 3).click();
      await cell(page, 3, 3).click();
      await takeStep(page);
      await page.locator('.endcard [data-act="continue-fight"]').waitFor({ state: 'visible', timeout: 30000 });
      const m = await page.evaluate(() => {
        const box = document.querySelector('.endcard .endbox'), foot = box.querySelector('.af-footer'), list = box.querySelector('.af-accolades');
        const rows = box.querySelector('.rk-rows'), res = [...box.querySelectorAll('.rk-sum')];
        const before = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
        return {
          scrollTop: box.scrollTop, scroll: box.scrollHeight - box.clientHeight, foot: foot.getBoundingClientRect().top,
          res: res.map(x => x.getBoundingClientRect().bottom), order: before(list, rows) && res.every(x => before(rows, x)),
          inHead: !!list.closest('.af-head'), lines: list.querySelectorAll('li').length,
          shown: [...list.querySelectorAll('li')].filter(li => getComputedStyle(li).display !== 'none').map(li => li.textContent),
        };
      });
      assert.equal(m.lines, 4, `${name}: four lines kept`);
      assert.ok(m.order && !m.inHead, `${name}: the accolades, then the reckoning's lines, then Silver and Sanity`);
      assert.equal(m.scrollTop, 0);
      assert.equal(m.res.length, 2);
      for (const bottom of m.res) assert.ok(bottom <= m.foot, `${name}: the purse is in sight above the buttons (${bottom} <= ${m.foot})`);
      if (name === 'desktop' || name === 'phone') assert.equal(m.shown.length, 4, `${name}: room for all four`);   // a phone's card fills the screen
      else assert.deepEqual(m.shown, ['Flawless: none of yours fell', 'An upset: your 1 over their 7'], `${name}: the rarest two on a short card`);
      if (name === 'laptop' || name === 'desktop') assert.ok(m.scroll <= 0, `${name}: the card does not scroll (${m.scroll})`);
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
});

test('a scrolling end card shows nothing under its buttons: their ground reaches the card\'s frame, wherever it is scrolled', async t => {
  // Review (7 Dec 2026): on a phone the sticky buttons stood above the card's own padding, and "Flawless: none of yours
  // fell" showed sliced in half in the strip under them.
  const browser = await launch(t);
  if (!browser) return;
  try {
    for (const [name, viewport] of [['short phone', { width: 375, height: 600 }], ['small phone', { width: 360, height: 640 }]]) {   // a 390x844 phone's card no longer scrolls
      const { page, errors } = await open(browser, accoladesFight(), { anim: 'off', sound: false, viewport, mobile: true });
      await ready(page);
      await page.keyboard.press('C');
      await cell(page, 5, 5).click();
      await cell(page, 5, 6).click();
      await cell(page, 4, 3).click();
      await cell(page, 3, 3).click();
      await takeStep(page);
      await page.locator('.endcard [data-act="continue-fight"]').waitFor({ state: 'visible', timeout: 30000 });
      for (const at of [0, 0.5, 1]) {
        const m = await page.evaluate(f => {
          const box = document.querySelector('.endcard .endbox'), foot = box.querySelector('.af-footer');
          box.scrollTop = Math.round((box.scrollHeight - box.clientHeight) * f);
          const b = box.getBoundingClientRect(), cs = getComputedStyle(box), inner = b.bottom - parseFloat(cs.borderBottomWidth);
          const fr = foot.getBoundingClientRect(), x = (fr.left + fr.right) / 2;
          // Every point from the buttons' foot down to the card's frame is the buttons' own ground.
          const ys = []; for (let y = Math.ceil(fr.bottom) - 1; y > fr.bottom - 12 && y < inner; y--) ys.push(y);
          for (let y = Math.floor(inner) - 1; y >= Math.ceil(fr.bottom) - 1 && y > inner - 12; y--) ys.push(y);
          const strays = ys.map(y => { const el = document.elementFromPoint(x, y); return el && !el.closest('.af-footer') ? `${y}:${el.className || el.tagName}` : null; }).filter(Boolean);
          return { scrolls: box.scrollHeight > box.clientHeight, gap: Math.round(inner - fr.bottom), strays };
        }, at);
        assert.ok(m.scrolls, `${name}: the card scrolls`);
        assert.ok(m.gap <= 1, `${name} at ${at}: the buttons' ground reaches the frame (${m.gap}px between)`);   // a pixel of rounding at the scroll's end
        assert.deepEqual(m.strays, [], `${name} at ${at}: nothing shows under the buttons`);
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
});

test('a word pops in without scaling its card: the frame stays at 2 CSS px a pixel', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const { page, errors } = await open(browser, bloodFight(), { sound: false });
    await ready(page);
    await cell(page, 4, 3).click();
    await cell(page, 3, 3).click();
    await page.waitForFunction(() => document.querySelector('.grat-call')?.getAnimations().length, null, { timeout: 10000, polling: 10 });
    const got = await page.evaluate(() => {
      const el = document.querySelector('.grat-call'), a = el.getAnimations()[0], out = [];
      a.pause();
      for (const t of [0, 30, 50, 80, 120, 400]) {
        a.currentTime = t * (a.effect.getTiming().duration / 1000);
        const cs = getComputedStyle(el), m = new DOMMatrix(cs.transform);
        out.push({ t, scale: cs.scale, sx: Math.hypot(m.a, m.b), w: el.getBoundingClientRect().width });
      }
      return out;
    });
    const settled = got[got.length - 1].w;
    for (const x of got) {
      assert.ok(x.scale === 'none' || x.scale === '1', `no scale at ${x.t} ms (${x.scale})`);
      assert.equal(x.sx, 1, `no scaling transform at ${x.t} ms`);
      assert.ok(Math.abs(x.w - settled) < 0.01, `drawn at its settled size at ${x.t} ms (${x.w} for ${settled})`);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('their upset rings no brass stab: your 7 on their trap asks for no "upset", and the dull knock of your first fall is heard', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descentFight(5, [], { warlord: 1, major: 1, mine: 1, banner: 1 });
    board(run, [
      ['seven', 'player', q => q.type === 'warlord', 4, 3, { revealed: true }],
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['mate', 'player', mover(q => q.type !== 'warlord'), 6, 6],
      ['trap', 'enemy', q => q.type === 'mine', 3, 3],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['other', 'enemy', mover(), 0, 0],
    ]);
    const { page, errors } = await open(browser, run);
    await ready(page);
    await cell(page, 4, 3).click();
    await cell(page, 3, 3).click();
    await heard(page, ['clash-first-theirs']);
    await page.waitForTimeout(500);
    const s = await snd(page);
    assert.ok(s.indexOf('clash-upset') < 0, 'no brass stab for their upset: ' + s.join(' '));
    assert.ok(s.indexOf('clash-first-yours') < 0);
    assert.ok((await page.evaluate(() => window.__calls)).indexOf(C.GRAT_WORDS.upset) < 0, 'no word for it either');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

// The Order (seed 5, no objective): your 7 and 4 side by side, their one mover (a shown runner) before the 7.
function hymnFight() {
  const run = Run.newRun({ seed: 5, start: 'order' });
  const node = run.map.rows[0][0];
  node.kind = 'fight';
  Run.enterNode(run, node.id);
  Run.lockLineup(run);
  const P = board(run, [
    ['book', 'player', q => q.type === 'banner', 6, 0],
    ['stays', 'player', q => q.type === 'warlord', 5, 3],
    ['sung', 'player', q => q.type === 'major', 5, 4],
    ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
    ['runner', 'enemy', q => q.type === 'runner', 4, 3, { revealed: true }],
  ]);
  return { run, P };
}

// A page of its own browser context with these saved (the run, the settings, and anything else: key to JSON text).
async function seeded(browser, store) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript(store => { for (const [k, v] of Object.entries(store)) if (v != null) localStorage.setItem(k, v); }, store);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(GAME_URL);
  return { ctx, page, errors };
}
// A fight opened again (a player resuming the descent): what the page has saved, read from the page itself, opened in
// a new page (its own context, so no storage the old page had not yet written through is read); without the fight's
// kept record when drop is set. The old page's context is closed.
async function reopen(browser, ctx, page, drop) {
  const store = await page.evaluate(() => Object.fromEntries(['facedown.run', 'facedown.settings', 'facedown.grat'].map(k => [k, localStorage.getItem(k)])));
  if (drop) delete store['facedown.grat'];
  await ctx.close();
  return seeded(browser, store);
}

test('the Hymn\'s vessel is no blood: sung, then a strike that wins: no "blood-theirs", Flawless and "First blood: yours"; the same after a reload', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    for (const reload of [false, 'kept', 'rebuilt']) {
      const { run, P } = hymnFight();
      let { ctx, page, errors } = await seeded(browser, { 'facedown.run': JSON.stringify(run), 'facedown.settings': JSON.stringify({ v: 2, anim: 'off', sound: true }) });
      const stub = () => page.evaluate(() => { window.__snd = []; window.FD.Audio.play = (n, o) => { window.__snd.push(o && o.n ? n + ':' + o.n : n); return true; }; });
      await stub();
      await page.locator('[data-act="continue"]').click();
      await ready(page);
      await page.locator('[data-act="sig"][data-id="hymn"]').click();
      await cell(page, 5, 3).click();
      await cell(page, 5, 4).click();
      await page.waitForFunction(id => { const p = JSON.parse(localStorage.getItem('facedown.run')).fight.game.pieces.find(q => q.id === id); return p && !p.alive; }, P.sung.id, { timeout: 10000 });
      await ready(page);
      if (reload) {
        assert.deepEqual(errors, []);
        ({ ctx, page, errors } = await reopen(browser, ctx, page, reload === 'rebuilt'));
        await stub();
        await page.locator('[data-act="continue"]').click();
        await ready(page);
      }
      await cell(page, 5, 3).click();
      await cell(page, 4, 3).click();
      await page.locator('.endcard [data-act="continue-fight"]').waitFor({ state: 'visible', timeout: 30000 });
      await page.waitForTimeout(1100);
      const s = await page.evaluate(() => window.__snd.slice());
      assert.ok(s.indexOf('clash-first-theirs') < 0, `${reload || 'straight'}: the Hymn drew no blood: ${s.join(' ')}`);
      if (!reload) assert.ok(s.indexOf('clash-first-yours') >= 0 && s.indexOf('sting-flawless') >= 0, s.join(' '));
      assert.deepEqual(await page.locator('.endcard .af-accolades li').allTextContents(), ['Flawless: none of yours fell', 'First blood: yours, round 1'], reload || 'straight');
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  } finally { await browser.close(); }
});

test('a reload tells the same end card: a fall outside a clash (a flood) keeps "First blood: theirs" and no Flawless; with the kept record gone, nothing false', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // The horrors own a flood pool before your 4: it steps in and drowns; your 7 then strikes their only mover.
    const make = () => {
      const run = descentFight(5);
      board(run, [
        ['book', 'player', q => q.type === 'banner', 6, 0],
        ['four', 'player', q => q.type === 'major', 5, 3],
        ['seven', 'player', q => q.type === 'warlord', 5, 5],
        ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
        ['runner', 'enemy', q => q.type === 'runner', 4, 5, { revealed: true }],
      ]);
      run.fight.game.pools = [{ r: 4, c: 3, owner: 'enemy', pieceId: null, fresh: false }];
      return run;
    };
    const out = {};
    for (const reload of [false, 'kept', 'rebuilt']) {
      let { ctx, page, errors } = await seeded(browser, { 'facedown.run': JSON.stringify(make()), 'facedown.settings': JSON.stringify({ v: 2, anim: 'off', sound: false }) });
      await page.locator('[data-act="continue"]').click();
      await ready(page);
      await cell(page, 5, 3).click();
      await cell(page, 4, 3).click();
      const fell = () => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return g.pieces.some(p => p.owner === 'player' && p.type === 'major' && !p.alive); };
      await page.waitForFunction(fell, null, { timeout: 10000 });
      const drowned = await page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')).fight.game.pieces.find(p => p.owner === 'player' && p.type === 'major').fallCause);
      assert.equal(drowned, 'tide', 'it fell to the flood, not in a clash');
      await ready(page);
      if (reload) {
        assert.deepEqual(errors, []);
        ({ ctx, page, errors } = await reopen(browser, ctx, page, reload === 'rebuilt'));
        await page.locator('[data-act="continue"]').click();
        await ready(page);
      }
      await cell(page, 5, 5).click();
      await cell(page, 4, 5).click();
      await page.locator('.endcard [data-act="continue-fight"]').waitFor({ state: 'visible', timeout: 30000 });
      assert.equal((await page.locator('.endcard h2').textContent()).trim(), 'Victory');
      out[reload || 'straight'] = await page.locator('.endcard .af-accolades li').allTextContents();
      assert.deepEqual(errors, []);
      await ctx.close();
    }
    assert.deepEqual(out.straight, ['First blood: theirs, round 1']);
    assert.deepEqual(out.kept, out.straight, 'reloaded: the kept record tells the same');
    // Without it the clashes alone cannot order the flood's fall: no "First blood" line, and never "Flawless".
    assert.ok(!out.rebuilt.some(l => /^Flawless|^First blood/.test(l)), JSON.stringify(out.rebuilt));
  } finally { await browser.close(); }
});

test('a master\'s fall always has its fanfare: with the real synth, a trade that wins leaves "sting-master-falls" playing though three sounds already ring', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    for (const anim of ['full', 'off']) {
      // Your shown 4 trades with their shown 4, their last mover: your 4's toll rings, the fight's end thuds.
      const run = masterFight();
      board(run, [
        ['five', 'player', q => q.type === 'major', 4, 3],
        ['mate', 'player', mover(q => q.type !== 'major'), 6, 6],
        ['theirFive', 'enemy', q => q.type === 'major', 3, 3, { revealed: true }],
        ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
        ['book', 'player', q => q.type === 'banner', 6, 0],
      ], { keepObjective: true });
      const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(([saved, anim]) => {
        localStorage.setItem('facedown.run', JSON.stringify(saved));
        localStorage.setItem('facedown.settings', JSON.stringify({ v: 2, anim, sound: true }));
        window.__heard = [];
      }, [run, anim]);
      await page.goto(GAME_URL);
      // The real FD.Audio.play, watched: each name asked for, and whether it played.
      await page.evaluate(() => { const A = window.FD.Audio, play = A.play; A.play = function (n, o) { const r = play.call(this, n, o); window.__heard.push([n, r]); return r; }; });
      await page.locator('[data-act="continue"]').click();
      await ready(page);
      await cell(page, 4, 3).click();
      await cell(page, 3, 3).click();
      await page.locator('.endcard').waitFor({ state: 'attached', timeout: 30000 });
      await page.waitForFunction(() => window.__heard.some(([n]) => n === 'sting-master-falls'), null, { timeout: 5000 });
      await page.waitForTimeout(800);
      const heardNow = await page.evaluate(() => window.__heard.slice());
      const said = heardNow.map(([n, r]) => n + (r ? '' : ' (dropped)')).join(' ');
      assert.ok(heardNow.some(([n]) => n === 'clash-tie'), said);
      assert.ok(heardNow.some(([n, r]) => n === 'sting-master-falls' && r), `${anim}: the master's fanfare plays: ${said}`);
      assert.ok(!heardNow.some(([n]) => n === 'sting-win'), 'its own fanfare, not the victory\'s');
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
});

test('the synth: three voices at most, a fourth dropped and one ringing merged; a fanfare (lead) takes the voice begun first', () => {
  const vm = require('node:vm');
  const fs = require('node:fs');
  const ramps = [];
  const param = () => ({ value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime(v) { ramps.push(v); } });
  const node = () => ({ connect() {}, start() {}, stop() {}, gain: param(), frequency: param(), detune: param() });
  class FakeContext {
    constructor() { this.currentTime = 0; this.state = 'running'; this.sampleRate = 8000; this.destination = node(); }
    createGain() { return node(); }
    createOscillator() { return node(); }
    createBiquadFilter() { return node(); }
    createBufferSource() { return node(); }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
    resume() { return Promise.resolve(); }
  }
  const root = { AudioContext: FakeContext };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'audio.js'), 'utf8'), { self: root, Math, Float32Array, Promise });
  const A = root.FD.Audio;
  assert.equal(A.play('sanity'), true);
  assert.equal(A.play('trade'), true);
  assert.equal(A.play('fight-end'), true);
  assert.equal(A.play('blood-yours'), false, 'a fourth is dropped');
  assert.equal(A.play('trade', { lead: true }), false, 'one ringing is not started again');
  assert.equal(A.play('master-fall', { lead: true }), true, 'a fanfare takes a voice');
  assert.deepEqual(Array.from(A.ringing()), ['trade', 'fight-end', 'master-fall'], 'the voice begun first gave way');
  assert.ok(ramps.indexOf(0) >= 0, 'and was hushed');
  assert.equal(A.play('victory', { lead: true }), true);
  assert.equal(A.play('defeat', { lead: true }), true);
  assert.deepEqual(Array.from(A.ringing()), ['master-fall', 'victory', 'defeat']);
  assert.equal(A.play('flawless', { lead: true }), false, 'three fanfares ringing: no voice to take');
  assert.equal(A.play('upset'), false);
});
