'use strict';
/* Significance (owner, 7 Dec 2026; js/ui.js "Significance", docs/COMBAT.md 15), in the browser:
 * - a clash ticks each side's rank a step at a time, each step named under it (Supported attack, the Ratcatcher’s Hunting Ledger), a relic
 *   of yours behind a step lit on the bar above as it is named; then the rules that acted are named over their soldiers,
 *   your chain counts them, and an extra move given has its own plate, in that order (cause before consequence);
 * - a horror's step by a rule only its owner sees is never named (it is a "Combat rank bonus");
 * - a feat (an assassination) has its title card once a fight, with its sound;
 * - Instant shows none of it and still sounds it once; a skip clears every beat at once; Cinematic plays it half as long
 *   again, and none of it changes the game.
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

async function launch(t) {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) t.skip('Playwright or Chromium not installed');
  return browser;
}
// A descent fight at its lineup step (the Grand Army, Floor I), with its host and relics when given.
function descentFight(seed = 5, { units = [], host = null, relics = [], flags } = {}) {
  const run = Run.newRun(flags ? { seed, start: 'grandarmy', flags } : { seed, start: 'grandarmy' });
  for (const u of units) Run.addUnit(run, u);
  for (const r of relics) run.relics.push(r);
  const node = run.map.rows[0][0];
  node.kind = 'fight';
  Run.enterNode(run, node.id);
  if (host) run.fight.host.army = host;
  Run.lockLineup(run);
  return run;
}
// A begun fight with only the pieces named, where they are named (the rest fallen, face up); lakes where asked.
function board(run, place, { turn = 'player', lakes = [] } = {}) {
  run.fight.objective = null;
  Run.beginFight(run);
  const g = run.fight.game;
  for (const p of g.pieces) Object.assign(p, { alive: false, revealed: true });
  g.lakeGrid.fill(0);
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
const rank = t => q => Engine.INFO[q.type].rank === t && Engine.INFO[q.type].mover;

/* Opens the saved fight. The page records each beat as it is put on the screen, with the time (window.__beats: its
 * class and text), each relic lit (window.__glints), and every sound asked of FD.Audio.play (window.__snd), the synth
 * stubbed out. */
async function open(browser, run, { anim = 'full', sound = true } = {}) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(([saved, anim, sound]) => {
    window.__pace = [];
    localStorage.setItem('facedown.run', JSON.stringify(saved));
    localStorage.setItem('facedown.settings', JSON.stringify({ v: 2, anim, sound }));
    window.__beats = []; window.__glints = []; window.__snd = [];
    const KINDS = /\b(fx-step|fx-verdict|ab-float|combo-chip|extra-notice|feat)\b/;
    new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'attributes') { if (m.target.classList.contains('glint')) window.__glints.push({ t: performance.now(), id: m.target.dataset.id }); continue; }
        for (const n of m.addedNodes || []) if (n.classList && KINDS.test(n.className)) window.__beats.push({ t: performance.now(), cls: n.className, text: n.textContent, at: n.dataset.at || null });
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  }, [run, anim, sound]);
  await page.goto(GAME_URL);
  await page.evaluate(() => { window.FD.Audio.play = (n, o) => { window.__snd.push(o && o.n ? n + ':' + o.n : n); return true; }; });
  await page.locator('[data-act="continue"]').click();
  return { page, errors };
}
const cell = (page, r, c) => page.locator(`.cell[data-r="${r}"][data-c="${c}"]`);
const ready = page => page.locator('.fight-id .st[data-ready="true"]').waitFor({ timeout: 30000 });
const beats = page => page.evaluate(() => window.__beats.slice());
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')).fight);

// Your 4 strikes their 4, revealed in the fight: a soldier of yours beside it (Supported attack) and the first attack on a
// horror revealed in combat (the Ratcatcher’s Hunting Ledger): 4, then 5, then 6, and the 4 falls; its Exploitation (an
// ability) gives an extra move. (The Column Drill-Book once gave this step; under the base rules its column follows instead, an extra move
// and no rank: js/revisions.js.)
function spearFight() {
  const run = descentFight(5, { host: { major: 2, captain: 1, banner: 1 }, relics: ['hunting_ledger'] });
  const P = board(run, [
    ['book', 'player', q => q.type === 'banner', 6, 0],
    ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
    ['four', 'player', q => q.type === 'major', 5, 4],
    // A soldier that has moved: both sides know it as a mover, so it supports (Engine.knownMover).
    ['beside', 'player', mover(q => q.type !== 'major'), 4, 5, { moved: true }],
    ['theirFour', 'enemy', q => q.type === 'major', 4, 4, { revealed: true, seen: 'fight' }],
    ['other', 'enemy', mover(), 1, 1],
  ]);
  P.four.quirks = (P.four.quirks || []).concat(['exploitation']);   // the ability: no base rule gives the step
  return { run, P };
}

test('a clash ticks your rank a step at a time, each named, its relic lit; then the rules over their soldiers, the chain, the extra move: in that order', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const { run } = spearFight();
    const { page, errors } = await open(browser, run);
    await ready(page);
    // The rank on the clash plate as it changes (the number and its class), read as it is drawn.
    await page.evaluate(() => {
      window.__ranks = [];
      new MutationObserver(() => {
        const b = document.querySelector('.fx-vs > b.you');
        const x = b && b.textContent + ' ' + b.className, last = window.__ranks[window.__ranks.length - 1];
        if (b && x !== last) window.__ranks.push(x);
      }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
    });
    await cell(page, 5, 4).click();
    await cell(page, 4, 4).click();
    await page.waitForFunction(() => window.__beats.some(b => /extra-notice/.test(b.cls)), null, { timeout: 15000 });
    const B = await beats(page), first = re => B.find(b => re.test(b.cls));
    // The clash: your 4, then 5 with "Supported attack" under it, then 6 with "The Ratcatcher’s Hunting Ledger".
    assert.deepEqual(await page.evaluate(() => window.__ranks), ['4 you', '5 you up', '6 you up']);
    assert.deepEqual(B.filter(b => /fx-step/.test(b.cls)).map(b => [b.cls, b.text]), [['fx-step you plus', '+1Supported attack'], ['fx-step you plus', '+1The Ratcatcher’s Hunting Ledger']]);
    // The Hunting Ledger lights on the bar above as its step is named, and not before.
    const glints = await page.evaluate(() => window.__glints.slice()), spear = B.filter(b => /fx-step/.test(b.cls))[1];
    assert.ok(glints.length >= 1 && glints.every(g => g.id === 'hunting_ledger'), 'only the relic that acted lights');
    assert.ok(Math.abs(glints[0].t - spear.t) < 50, 'as its step is named');
    // Your chain counts each step as the clash names it: 2 at the Hunting Ledger (the support was the first link). Then
    // Exploitation over the striker, where it now stands, the third link; then the extra move's plate, naming what
    // gave it.
    const ex = first(/ab-float/), chain = first(/combo-chip/), plate = first(/extra-notice/);
    assert.equal(chain.text, 'Chain2');
    assert.ok(Math.abs(chain.t - spear.t) < 50, 'the chain climbs as the step is named');
    assert.equal(ex.cls, 'ab-float you major');
    assert.match(ex.text, /^Exploitation$/);
    assert.equal(ex.at, '4,4');
    assert.equal(await page.evaluate(() => document.querySelector('.combo-chip .cc-n')?.textContent), '3');
    assert.equal(plate.cls, 'extra-notice you');
    assert.equal(plate.text, 'Extra actionExploitation');
    assert.ok(spear.t < ex.t && ex.t < plate.t, 'the clash, then its consequences, in order');
    // Nothing is said twice: no word repeats the support the clash named.
    assert.ok(!B.some(b => /ab-float/.test(b.cls) && /Supported/.test(b.text)), 'the support is not named again over the soldier');
    // Its sounds (the library's ids): the support's own, then the next step's tick; the ability's; the chain's bell;
    // Exploitation's extra step.
    const snd = await page.evaluate(() => window.__snd.slice());
    for (const n of ['clash-support', 'clash-rank-up:2', 'brd-rule-major', 'cond-combo:3', 'brd-exploit']) assert.ok(snd.includes(n), 'sound: ' + n);
    assert.ok(snd.indexOf('clash-support') < snd.indexOf('clash-rank-up:2') && snd.indexOf('clash-rank-up:2') < snd.indexOf('brd-rule-major'));
    assert.equal(snd.filter(n => n === 'clash-support').length, 1, 'the support sounded once, in the clash');
    // The board is open again once it has all been told, the extra move waiting.
    await ready(page);
    assert.equal((await saved(page)).game.extra.player.armed, true);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('Instant shows no beat and sounds it once; a skip clears every beat; neither changes the game', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const states = [];
    for (const anim of ['off', 'full']) {
      const { run } = spearFight();
      const { page, errors } = await open(browser, run, { anim });
      await ready(page);
      await cell(page, 5, 4).click();
      await cell(page, 4, 4).click();
      if (anim === 'full') {
        // Once the clash names its first step, a key: the scene ends, every beat goes at once, and no more come.
        await page.waitForFunction(() => document.querySelector('.fx-step'), null, { timeout: 15000, polling: 10 });
        const left = await page.evaluate(() => {
          document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', code: 'ShiftLeft', bubbles: true }));
          return document.querySelectorAll('.housing .ab-float, .housing .combo-chip, .housing .extra-notice, .housing .feat, .fx-step, .hud .relic-btn.glint').length;
        });
        assert.equal(left, 0, 'a key clears every beat');
        const n = (await beats(page)).length;
        await page.waitForTimeout(1500);
        assert.equal((await beats(page)).length, n, 'and none comes after it');
      } else {
        await page.waitForTimeout(1200);
        assert.deepEqual(await beats(page), [], 'Instant: no beat on the screen');
        assert.deepEqual(await page.evaluate(() => window.__glints), [], 'no relic lit');
        const snd = await page.evaluate(() => window.__snd.filter(n => /^(cond-combo|brd-extra|brd-exploit|hor-extra|feat-|clash-assassin|clash-stroke|ability|clash-rank-)/.test(n)));
        assert.deepEqual(snd, ['cond-combo:3', 'brd-exploit'], 'the chain and the extra move sounded once');
      }
      await ready(page);
      const f = await saved(page);
      states.push(JSON.stringify({ pieces: f.game.pieces.map(p => [p.id, p.r, p.c, p.alive, p.revealed]), extra: f.game.extra.player.armed, turn: f.game.turn }));
      assert.deepEqual(errors, []);
      await page.close();
    }
    assert.equal(states[0], states[1], 'the same game, whatever was shown');
  } finally { await browser.close(); }
});

test('a feat has its title card once a fight: your 1 strikes their 7 down (Assassination), with its sound', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descentFight(5, { units: ['assassin'], host: { warlord: 1, major: 1, banner: 1 } });
    board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['one', 'player', q => q.type === 'assassin', 4, 3],
      ['seven', 'enemy', q => q.type === 'warlord', 3, 3, { revealed: true }],
      ['other', 'enemy', mover(q => q.type !== 'warlord'), 0, 0],
      ['mate', 'player', mover(q => q.type !== 'assassin'), 6, 6],
    ]);
    const { page, errors } = await open(browser, run);
    await ready(page);
    await cell(page, 4, 3).click();
    await cell(page, 3, 3).click();
    await page.waitForFunction(() => window.__beats.some(b => /\bfeat\b/.test(b.cls)), null, { timeout: 15000 });
    const B = await beats(page), feat = B.find(b => /\bfeat\b/.test(b.cls)), verdict = B.find(b => /fx-verdict/.test(b.cls));
    // In the clash, what decided it: the strike, yours; then the title card, after the clash and the names.
    assert.deepEqual([verdict.cls, verdict.text], ['fx-verdict you', 'The strike']);
    assert.equal(feat.cls, 'feat you f-assassin');
    assert.equal(feat.text, 'Assassination');
    assert.ok(verdict.t < feat.t);
    assert.ok(B.filter(b => /ab-float/.test(b.cls)).every(b => b.t < feat.t), 'the names before the card');
    // The card sits off the soldier who did it: not over its square.
    const off = await page.evaluate(() => {
      const f = document.querySelector('.housing .feat')?.getBoundingClientRect(), c = document.querySelector('.cell[data-r="3"][data-c="3"]').getBoundingClientRect();
      if (!f) return true;
      const cx = c.left + c.width / 2, cy = c.top + c.height / 2;
      return !(cx > f.left && cx < f.right && cy > f.top && cy < f.bottom);
    });
    assert.ok(off, 'the soldier stays in sight');
    const snd = await page.evaluate(() => window.__snd.slice());
    assert.ok(snd.includes('clash-assassin') && snd.includes('clash-verdict'), 'its sounds');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('their hidden rule is never named: a horror\'s rank step by a rule only it sees is a "Combat rank bonus"', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // Their hidden 4 (carrying the Watchman's Chalk's mark, a rule only its owner sees) beside your shown 2; its only
    // way out is through your 2. Their turn: it strikes, as a 5.
    const run = descentFight(5, { host: { major: 1, banner: 1 } });
    const P = board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['two', 'player', rank(2), 3, 3, { revealed: true, moved: true }],
      ['mate', 'player', mover(q => Engine.INFO[q.type].rank > 4), 6, 6],
      ['theirFour', 'enemy', q => q.type === 'major', 2, 3, { combatMark: { watchChalk: 1 } }],
    ], { turn: 'enemy', lakes: [[1, 3], [2, 2], [2, 4]] });
    run.fight.game.mods.enemy.watchChalk = 1;
    assert.equal(Engine.RULES.watchChalk.seen, 'owner');
    const { page, errors } = await open(browser, run);
    await page.waitForFunction(() => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return g.history.length >= 1; }, null, { timeout: 30000 });
    await ready(page);
    const f = await saved(page), h = f.game.history[0];
    assert.equal(f.game.pieces.find(p => p.id === P.two.id).alive, false, 'their 4, as a 5, took your 2');
    const B = await beats(page), steps = B.filter(b => /fx-step/.test(b.cls));
    assert.deepEqual(steps.map(b => [b.cls, b.text]), [['fx-step foe plus', '+1Combat rank bonus']], 'their step, unnamed');
    assert.ok(!B.some(b => /Chalk/.test(b.text)), 'the Chalk is never named');
    assert.ok(h, 'the clash is in the record');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('a relic that acts through a shared rule lights and is named as itself: The Post’s Standing Orders brings the soldier behind up', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // Your 7 strikes their shown lesser horror; the soldier behind it, in line, takes the square it left.
    const run = descentFight(5, { relics: ['rolling_advance'] });
    const P = board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['seven', 'player', q => q.type === 'warlord', 4, 4],
      ['behind', 'player', mover(q => q.type !== 'warlord'), 5, 4],
      ['weak', 'enemy', mover(q => Engine.INFO[q.type].rank < 7 && q.type !== 'martyr' && q.type !== 'seer'), 3, 4, { revealed: true }],
      ['other', 'enemy', mover(), 0, 0],
    ]);
    const { page, errors } = await open(browser, run);
    await ready(page);
    await cell(page, 4, 4).click();
    await cell(page, 3, 4).click();
    await page.waitForFunction(() => window.__beats.some(b => /ab-float/.test(b.cls) && b.text === 'The Post’s Standing Orders'), null, { timeout: 15000 });
    const B = await beats(page), card = B.find(b => b.text === 'The Post’s Standing Orders');
    assert.equal(card.at, '4,4', 'over the soldier it brought up, where it now stands');
    assert.ok(!B.some(b => /Catalog/.test(b.text)), 'never the shared rule\'s name');
    const glints = await page.evaluate(() => window.__glints.slice());
    assert.ok(glints.some(g => g.id === 'rolling_advance' && Math.abs(g.t - card.t) < 50), 'its relic lights as it is named');
    const f = await saved(page);
    assert.deepEqual([f.game.pieces.find(p => p.id === P.behind.id).r, f.game.pieces.find(p => p.id === P.behind.id).c], [4, 4]);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

/* The revised catalog's relics light as they act (catalog flags on, as the game's default):
 * - as the fight begins: the Cartographer's Eye shows two horrors, and the Unranked Ration Card keeps a free step for
 *   each rank 1 you field;
 * - a kept action drawn (J) is named by the relic that kept it, and lights it;
 * - a relic that gives an action more uses (Leather Restraints: a second Restraint) lights as the action is used. */
test('the catalog\'s relics light as they act: at the fight\'s start, a kept action drawn, an action they give more uses', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = Run.newRun({ seed: 5, start: 'grandarmy', flags: ['group:catalog'] });
    Run.giveRelic(run, 'common_man');
    Run.giveRelic(run, 'cartographers_eye');
    const node = run.map.rows[0][0];
    node.kind = 'fight';
    Run.enterNode(run, node.id);
    Run.lockLineup(run);
    const { page, errors } = await open(browser, run);
    await page.locator('[data-act="start"]').click();
    await page.waitForFunction(() => new Set(window.__glints.map(g => g.id)).size >= 2, null, { timeout: 10000 });
    assert.deepEqual([...new Set(await page.evaluate(() => window.__glints.map(g => g.id)))].sort(), ['cartographers_eye', 'common_man'], 'both light as the fight begins');
    // The kept step: the soldier, then its square.
    await ready(page);
    const k = await page.evaluate(() => {
      const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game, t = window.FD.Engine.ACTIONS.drawBanked.targets(g, 'player')[0];
      const p = g.pieces.find(q => q.id === t.by);
      return { from: [p.r, p.c], to: [t.r, t.c] };
    });
    await page.evaluate(() => { window.__glints = []; });
    await page.keyboard.press('j');
    await cell(page, ...k.from).click();
    await cell(page, ...k.to).click();
    await page.waitForFunction(() => window.__glints.length >= 1, null, { timeout: 10000 });
    assert.deepEqual(await page.evaluate(() => [...new Set(window.__glints.map(g => g.id))]), ['common_man']);
    const named = (await beats(page)).filter(b => /ab-float/.test(b.cls)).map(b => b.text);
    assert.ok(named.includes(C.RELICS.common_man.name), 'named by its relic: ' + named.join(', '));
    assert.deepEqual(errors, []);
    await page.close();
  } finally { await browser.close(); }
  const browser2 = await launch(t);
  if (!browser2) return;
  try {
    // The Asylum's Restraint, its second use given by Leather Restraints, on a horror shown beside your soldier.
    const run = Run.newRun({ seed: 5, start: 'asylum', flags: ['group:catalog'] });
    Run.giveRelic(run, 'leather_restraints');
    const node = run.map.rows[0][0];
    node.kind = 'fight';
    Run.enterNode(run, node.id);
    Run.lockLineup(run);
    board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['mate', 'player', mover(), 5, 3],
      ['shown', 'enemy', mover(), 2, 3, { revealed: true }],
    ]);
    const { page, errors } = await open(browser2, run);
    await ready(page);
    await page.keyboard.press('g');
    await cell(page, 2, 3).click();
    await page.waitForFunction(() => window.__glints.length >= 1, null, { timeout: 10000 });
    assert.ok((await page.evaluate(() => window.__glints.map(g => g.id))).includes('leather_restraints'), 'the relic that gave it more uses lights');
    assert.deepEqual(errors, []);
  } finally { await browser2.close(); }
});

/* The feats a fight seldom shows, each staged: its title card after the clash and the names, with its sound.
 * - A Heroic Defence: their 5, boxed in, can only strike your 4, which fights as a 6 (the Old Post’s Standard twice).
 * - Against the Odds: your 4, supported and on its first attack on a horror revealed in combat (the Ratcatcher’s Hunting
 *   Ledger), ties their 6 and, in formation, takes it. (The Column Drill-Book once gave the second step; under the base
 *   rules its column follows instead.)
 * - Two at a Stroke: your turn ends with two horrors each beside three of your 1s and 2s (the Kennel's Mob).
 * - Risen: the Order raises a fallen soldier (its signature action). */
const FEATS = {
  heroic: () => {
    const run = descentFight(5, { host: { colonel: 1, banner: 1 }, relics: ['gilded_standard', 'gilded_standard'] });
    board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['four', 'player', q => q.type === 'major', 3, 3],
      ['mate', 'player', mover(q => q.type !== 'major'), 6, 6],
      ['five', 'enemy', q => q.type === 'colonel', 2, 3],
    ], { turn: 'enemy', lakes: [[1, 3], [2, 2], [2, 4]] });
    return { run, play: async () => {} };
  },
  odds: () => {
    const run = descentFight(5, { host: { captain: 1, runner: 1, banner: 1 }, relics: ['hunting_ledger'] });
    board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['four', 'player', q => q.type === 'major', 5, 4],
      ['beside', 'player', mover(q => q.type !== 'major'), 4, 5, { moved: true }],
      ['behind', 'player', mover(q => q.type !== 'major'), 6, 4],
      ['six', 'enemy', q => q.type === 'captain', 4, 4, { revealed: true, seen: 'fight' }],
      ['other', 'enemy', mover(q => q.type !== 'captain'), 1, 1],
    ]);
    return { run, play: async page => { await cell(page, 5, 4).click(); await cell(page, 4, 4).click(); } };
  },
  stroke: () => {
    const run = descentFight(5, { units: ['runner', 'runner', 'runner', 'assassin', 'assassin'], host: { major: 2, runner: 1, banner: 1 } });
    const low = q => Engine.INFO[q.type].mover && Engine.INFO[q.type].rank <= 2;
    board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['d1', 'player', low, 1, 2], ['d2', 'player', low, 2, 1], ['d3', 'player', low, 1, 4], ['d4', 'player', low, 2, 5],
      ['d5', 'player', low, 3, 3],
      ['m1', 'enemy', q => q.type === 'major', 2, 2, { revealed: true }], ['m2', 'enemy', q => q.type === 'major', 2, 4, { revealed: true }],
      ['other', 'enemy', q => q.type === 'runner', 0, 0],
    ]);
    run.fight.game.mods.player.mob = true;
    return { run, play: async page => { await cell(page, 3, 3).click(); await cell(page, 2, 3).click(); await ready(page); await page.keyboard.press('f'); } };
  },
  risen: () => {
    const run = Run.newRun({ seed: 5, start: 'order' });
    const node = run.map.rows[0][0];
    node.kind = 'fight';
    Run.enterNode(run, node.id);
    Run.lockLineup(run);
    board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['mate', 'player', mover(), 5, 3],
      ['other', 'enemy', mover(), 0, 0],
    ]);
    return { run, play: async page => { await page.keyboard.press('q'); } };
  },
};
const FEAT_WANT = { heroic: 'A Heroic Defence', odds: 'Against the Odds', stroke: 'Two at a Stroke', risen: 'Risen' };

// A relic's revision (every new rule on, as the game's default) acts under its flag's own rule: the Column Drill-Book
// now lets the soldier behind a winning attacker follow, and lights as it does.
test('a revised relic lights as it acts: the Column Drill-Book lets the soldier behind follow', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descentFight(5, { relics: ['spearhead'], flags: ['all'] });
    board(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['seven', 'player', q => q.type === 'warlord', 4, 4],
      ['behind', 'player', mover(q => q.type !== 'warlord'), 5, 4],
      ['weak', 'enemy', mover(q => Engine.INFO[q.type].rank < 7 && q.type !== 'martyr' && q.type !== 'seer'), 3, 4, { revealed: true }],
      ['other', 'enemy', mover(), 0, 0],
    ]);
    assert.ok(run.fight.game.mods.player.xf_spearhead, 'the revision is on');
    const { page, errors } = await open(browser, run);
    await ready(page);
    await cell(page, 4, 4).click();
    await cell(page, 3, 4).click();
    const name = C.RULE_NAMES.xSpearhead;
    await page.waitForFunction(n => window.__beats.some(b => /ab-float/.test(b.cls) && b.text === n), name, { timeout: 15000 });
    const B = await beats(page), card = B.find(b => b.text === name);
    assert.equal(card.at, '5,4', 'over the soldier that may follow');
    const glints = await page.evaluate(() => window.__glints.slice());
    assert.ok(glints.some(g => g.id === 'spearhead' && Math.abs(g.t - card.t) < 50), 'its relic lights as it is named');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('the seldom feats have their cards: A Heroic Defence, Against the Odds, Two at a Stroke, Risen', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    for (const kind of Object.keys(FEATS)) {
      const { run, play } = FEATS[kind]();
      const { page, errors } = await open(browser, run);
      if (kind !== 'heroic') await ready(page);
      await play(page);
      await page.waitForFunction(() => window.__beats.some(b => /\bfeat\b/.test(b.cls)), null, { timeout: 30000 });
      const B = await beats(page), feat = B.find(b => /\bfeat\b/.test(b.cls));
      assert.deepEqual([feat.cls, feat.text], [`feat you f-${kind}`, FEAT_WANT[kind]], kind);
      // After whatever led to it: the clash's steps and the names over the soldiers come first.
      assert.ok(B.filter(b => /fx-step|fx-verdict|ab-float/.test(b.cls)).every(b => b.t < feat.t), kind + ': the card comes last');
      if (kind === 'risen') assert.ok(B.some(b => /ab-float/.test(b.cls) && /rare/.test(b.cls) && b.t < feat.t), 'the raise named before the card');
      await page.waitForTimeout(100);
      assert.ok((await page.evaluate(() => window.__snd.slice())).includes('clash-' + kind), kind + ': its sound');
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
});

// Your hidden 7 strikes their 6 where the horrors read it as one of your lesser soldiers (an ambush: they gave it 1 in
// 5); the losses turn the tide (Floors III to VI, set here) and shift their hidden horrors (a master's twist, set here).
function omenFight() {
  const run = descentFight(5, { host: { captain: 2, runner: 2, banner: 1 } });
  const lesser = q => ['runner', 'seer', 'assassin', 'martyr', 'sapper'].includes(q.type);
  board(run, [
    ['book', 'player', q => q.type === 'banner', 6, 0],
    ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
    ['seven', 'player', q => q.type === 'warlord', 5, 3],
    ['a', 'player', lesser, 6, 2], ['b', 'player', lesser, 6, 4], ['c', 'player', lesser, 6, 5],
    ['six', 'enemy', q => q.type === 'captain', 4, 3],
    ['x', 'enemy', q => q.type === 'runner', 1, 1], ['y', 'enemy', q => q.type === 'runner', 1, 4],
  ]);
  const g = run.fight.game;
  Object.assign(g, { tide: true, tideTurned: false, twists: [{ kind: 'shuffle', every: 1 }] });
  return run;
}

test('the old big words are beats: an ambush, the tide and a shift, each on its own card after the clash, one at a time', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    for (const anim of ['full', 'off']) {
      const { page, errors } = await open(browser, omenFight(), { anim });
      await ready(page);
      // The most cards on the board at once, and any word put on the page outside the board's beats.
      await page.evaluate(() => {
        window.__most = 0; window.__loose = 0;
        new MutationObserver(() => {
          window.__most = Math.max(window.__most, document.querySelectorAll('.housing .feat').length);
          if (document.querySelector('body > .bigtext')) window.__loose++;
        }).observe(document.body, { subtree: true, childList: true });
      });
      await cell(page, 5, 3).click();
      await cell(page, 4, 3).click();
      if (anim === 'full') await page.waitForFunction(() => window.__beats.some(b => /f-shift/.test(b.cls)), null, { timeout: 15000 });
      else await page.waitForFunction(() => window.__snd.includes('hor-twist-shuffle'), null, { timeout: 15000 });
      await ready(page);
      const B = await beats(page), omens = B.filter(b => /\bomen\b/.test(b.cls));
      const snd = await page.evaluate(() => window.__snd.filter(n => ['clash-ambush', 'cond-tide', 'hor-twist-shuffle'].includes(n)));
      assert.deepEqual(snd, ['clash-ambush', 'cond-tide', 'hor-twist-shuffle'], anim + ': each sounded once, in order');
      assert.equal(await page.evaluate(() => window.__loose), 0, 'no word over the whole screen');
      if (anim === 'full') {
        assert.deepEqual(omens.map(b => [b.cls, b.text]), [['feat omen you f-ambush', 'Ambush!+6 silver'], ['feat omen foe f-tide', 'The tide turns'], ['feat omen foe f-shift', 'It shifts']]);
        const scene = await page.evaluate(() => window.__pace.find(e => e.name === 'scene'));
        assert.ok(scene && scene.t < omens[0].t, 'after the clash');
        assert.ok(omens[0].t < omens[1].t && omens[1].t < omens[2].t, 'in order');
        assert.equal(await page.evaluate(() => window.__most), 1, 'one card at a time');
      } else assert.deepEqual(B, [], 'Instant: no card');
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
});

test('Cinematic plays the same clash half as long again as Normal', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const ms = {};
    for (const anim of ['full', 'cinema']) {
      const { run } = spearFight();
      const { page, errors } = await open(browser, run, { anim, sound: false });
      await ready(page);
      assert.equal(await page.evaluate(() => document.body.classList.contains('anim-cinema')), anim === 'cinema');
      await cell(page, 5, 4).click();
      await cell(page, 4, 4).click();
      await page.waitForFunction(() => window.__pace.some(e => e.name === 'scene'), null, { timeout: 15000 });
      ms[anim] = await page.evaluate(() => window.__pace.find(e => e.name === 'scene').ms);
      assert.deepEqual(errors, []);
      await page.close();
    }
    const ratio = ms.cinema / ms.full;
    assert.ok(ratio > 1.35 && ratio < 1.65, `the scene: ${Math.round(ms.full)} ms at Normal, ${Math.round(ms.cinema)} ms at Cinematic`);
  } finally { await browser.close(); }
});
