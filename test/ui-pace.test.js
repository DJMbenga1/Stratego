'use strict';
/* Presentation pace (docs/COMBAT.md 15, "Presentation audit (main game)"), in the browser: a quiet move plays short and
 * the board stays open, the horrors' second action follows the first without a long gap, skipping their turn leaves the
 * same state, report and events as watching it, Off in the animation setting plays nothing, the squares a rule acted on
 * light and go (a combo count, a master's fall more strongly), and a move chosen while the board is not yours is played
 * as it opens again only if it is still legal. The page records its own timing points when it is asked to
 * (window.__pace, js/ui.js paceMark). Skipped where Playwright or its Chromium is not installed. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('node:url');
const Engine = require('../js/engine.js');
const Run = require('../js/run.js');

let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { chromium = null; }
const GAME_URL = process.env.STRATEGO_TEST_URL || pathToFileURL(path.join(__dirname, '..', 'index.html')).href;

async function launch(t) {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) t.skip('Playwright or Chromium not installed');
  return browser;
}
// A descent fight at its lineup step (the Grand Army, Floor I).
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
// Only the pieces named, where they are named (the rest off the board), and whose turn it is.
// walls: every other square is water but these (and the pieces' own).
function sparse(run, place, turn = 'player', walls = null) {
  run.fight.objective = null;   // no second way to win on a board this bare (the Rout would end it at once)
  Run.beginFight(run);
  const g = run.fight.game;
  for (const p of g.pieces) p.alive = false;
  g.lakeGrid.fill(walls ? 1 : 0);
  for (const [r, c] of walls || []) g.lakeGrid[r * g.cols + c] = 0;
  for (const [, , , r, c] of place) g.lakeGrid[r * g.cols + c] = 0;
  const used = new Set(), out = {};
  for (const [name, owner, ok, r, c, extra] of place) {
    const p = g.pieces.find(q => q.owner === owner && !used.has(q.id) && ok(q));
    assert.ok(p, 'a piece for the board: ' + name);
    used.add(p.id);
    out[name] = Object.assign(p, { r, c, alive: true }, extra || {});
  }
  g.turn = turn;
  return out;
}
const mover = t => q => Engine.INFO[q.type].mover && (!t || t(q));
// Probe and Exploitation are no base rules: a Sounding Cane gives the probe, the ability the follow-up step.
function canePlay(run, striker) {
  const g = run.fight.game;
  g.mods.player.soundingCane = 1; g.uses.player.probe = 1;
  striker.quirks = (striker.quirks || []).concat(['exploitation']);
}
async function open(browser, run, { anim = 'full', motion = 'no-preference', deduce, noWorker = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: motion });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(([saved, anim, deduce, noWorker]) => {
    if (noWorker) window.Worker = undefined;   // the horrors think on the page, as when it is opened from a file
    window.__pace = [];
    localStorage.setItem('facedown.run', JSON.stringify(saved));
    localStorage.setItem('facedown.settings', JSON.stringify(Object.assign({ v: 2, anim, sound: false }, deduce ? { deduce } : {})));
    // Whether a clash scene ever played (its squares carry data-clash-scene while it does).
    window.__scenes = 0;
    new MutationObserver(list => { for (const m of list) if (m.attributeName === 'data-clash-scene' && m.target.hasAttribute('data-clash-scene')) window.__scenes++; })
      .observe(document, { subtree: true, attributes: true, attributeFilter: ['data-clash-scene'] });
  }, [run, anim, deduce || null, noWorker]);
  await page.goto(GAME_URL);
  await page.locator('[data-act="continue"]').click();
  return { page, errors };
}
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')).fight);
const cell = (page, r, c) => page.locator(`.cell[data-r="${r}"][data-c="${c}"]`);
const ready = page => page.locator('.fight-id .st[data-ready="true"]').waitFor({ timeout: 30000 });
const pace = page => page.evaluate(() => window.__pace.slice());

test('your quiet move plays and the board stays open; the horrors\' turn is staged, each action named before it plays', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descentFight(5);
    assert.ok(run.fight.game.mods.player.coord, 'the combat rules: two actions a turn');
    const { page, errors } = await open(browser, run);
    await page.locator('[data-act="start"]').waitFor();
    await page.keyboard.press('F');
    await ready(page);
    // The turn on the screen (owner, 7 Dec 2026): every banner at the head of the board, and every square marked before a
    // horror acts from it, with the time.
    await page.evaluate(() => {
      window.__said = [];
      new MutationObserver(list => {
        for (const m of list) {
          for (const n of m.addedNodes) if (n.classList?.contains('turn-banner')) window.__said.push({ t: performance.now(), banner: n.textContent });
          if (m.type === 'attributes' && m.target.classList?.contains('foe-cue')) window.__said.push({ t: performance.now(), cue: m.target.dataset.r + ',' + m.target.dataset.c });
        }
      }).observe(document.querySelector('.housing'), { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    });
    // One quiet step: the slide is a quiet move's length (200 ms for one square at full speed), and the board is open at once.
    const step = await page.evaluate(() => {
      for (const c of document.querySelectorAll('.board .cell')) {
        if (!c.querySelector('.piece.you')) continue;
        if (!c.querySelector('.piece.selected')) c.click();
        const to = [...document.querySelectorAll('.board .cell.can-move')].find(x => {
          const [r, cc, r0, c0] = [+x.dataset.r, +x.dataset.c, +c.dataset.r, +c.dataset.c];
          return Math.abs(r - r0) + Math.abs(cc - c0) === 1;
        });
        if (!to) continue;
        to.click();
        const sprite = document.querySelector('.board .piece.slide');
        return { slide: sprite ? parseFloat(sprite.style.getPropertyValue('--slide-time')) : null, ready: document.querySelector('.fight-id .st').dataset.ready,
          banner: document.querySelector('.housing .turn-banner')?.textContent || null };
      }
      return null;
    });
    assert.ok(step, 'a soldier could step one square');
    assert.equal(step.slide, 200, `a one-square quiet slide lasts 200 ms (${step.slide})`);
    assert.equal(step.ready, 'true', 'the board stays open through your own quiet move');
    assert.equal(step.banner, 'Your maneuver', 'your action is named as it plays');
    const mine = (await pace(page)).filter(e => e.name === 'event' && e.side === 'player');
    assert.equal(mine.length, 1);
    assert.equal(mine[0].tier, 'quiet');
    // End turn: the horrors' turn is handed over with its banner, and each of their actions is named on the banner, its
    // piece marked, a moment before it plays; it holds a moment after; then the board is yours again, with "Your turn".
    await page.evaluate(() => { window.__pace.length = 0; window.__said.length = 0; });
    await page.keyboard.press('F');
    await page.waitForFunction(() => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return g.turn === 'player' && g.moves.enemy >= 1; });
    await ready(page);
    const log = await pace(page), said = await page.evaluate(() => window.__said.slice());
    const foe = log.filter(e => e.name === 'event' && e.side === 'enemy');
    const banners = said.filter(x => x.banner);
    assert.ok(foe.length >= 1, 'the horrors acted');
    assert.equal(banners[0].banner, 'The horrors’ turn', 'the turn is handed over first');
    assert.equal(banners[banners.length - 1].banner, 'Your turn', 'and handed back');
    const ready0 = log.find(e => e.name === 'ready' && e.t >= foe[foe.length - 1].t);
    assert.ok(ready0, 'the board opens again after their last action');
    assert.ok(Math.abs(banners[banners.length - 1].t - ready0.t) < 50, 'as "Your turn" is said');
    for (const e of foe.filter(x => !x.action || x.action === 'swap')) {
      // The action's name, and its piece marked, before it plays: the cue (420 ms), timers never early.
      const named = banners.filter(b => b.t <= e.t && /^(Their (maneuver|tactical action|extra move)|They end the turn)$/.test(b.banner)).pop();
      assert.ok(named, 'their action is named before it plays');
      assert.ok(e.t - named.t >= 400, `the name comes a moment before (${Math.round(e.t - named.t)} ms)`);
      assert.ok(said.some(x => x.cue && x.t <= e.t && x.t >= named.t - 20), 'and the piece that acts is marked');
    }
    for (const e of foe.filter(x => x.tier === 'quiet' && !x.action)) assert.ok(e.ms >= 420 && e.ms <= 700, `their quiet move plays 420-700 ms (${e.ms})`);
    // Between two of their actions: the first one's presentation, a hold (450 ms) and the next one's cue (420 ms), or their
    // think if longer, and some slack for the timers of a busy machine.
    for (let i = 1; i < foe.length; i++) {
      const thought = log.filter(e => e.name === 'thought' && e.t > foe[i - 1].t && e.t <= foe[i].t).pop();
      const due = Math.max(foe[i - 1].t + foe[i - 1].ms + 450 + 420, thought ? thought.t + 420 : 0);
      assert.ok(foe[i].t >= foe[i - 1].t + foe[i - 1].ms + 800, `their next action waits for the last to be seen (${Math.round(foe[i].t - foe[i - 1].t)} ms)`);
      assert.ok(foe[i].t - due < 400, `and then follows (${Math.round(foe[i].t - due)} ms late)`);
    }
    // And you can act: a soldier is chosen with a click.
    assert.equal(await page.locator('.fight-id .st').getAttribute('data-ready'), 'true');
    assert.equal(await page.locator('.fight-id .st').textContent(), 'Your turn');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('skipping the horrors\' turn leaves the same state, report and events as watching it', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // The horrors to move: their 7 beside your runner and walled in (it attacks: a clash scene), their 4 free to step
    // (their second action). Their choices are seeded, the same in both pages.
    const run = descentFight(25, ['seer'], { warlord: 1, major: 1, banner: 1 });
    const P = sparse(run, [
      ['seven', 'enemy', q => q.type === 'warlord', 2, 0],
      ['runner', 'player', q => q.type === 'runner', 3, 0],
      ['seer', 'player', q => q.type === 'seer', 5, 4],
      ['other', 'enemy', q => q.type === 'major', 0, 3],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['book', 'player', q => q.type === 'banner', 6, 5],
    ], 'enemy', [[1, 3], [2, 3], [5, 5], [4, 4]]);
    assert.ok(P.seven && P.runner);
    // Skipping: a key pressed in the same moment the horrors' turn begins (so nothing of it plays), then again and again
    // until the board is yours.
    const shift = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', code: 'ShiftLeft', bubbles: true }));
    const spam = page => (async () => {
      for (let i = 0; i < 400; i++) {
        if (await page.evaluate(() => document.querySelector('.fight-id .st')?.dataset.ready === 'true' || !!document.querySelector('.endcard'))) break;
        await page.keyboard.press('Shift');
      }
    })();
    const play = async skip => {
      const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'no-preference' });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(saved => {
        window.__pace = []; window.__scenes = 0; window.__callouts = [];
        localStorage.setItem('facedown.run', JSON.stringify(saved));
        // Deduction help on, so a horror's first move narrows it and a callout says so.
        localStorage.setItem('facedown.settings', JSON.stringify({ v: 2, anim: 'full', sound: false, deduce: 'marks' }));
        new MutationObserver(list => {
          for (const m of list) {
            if (m.type === 'attributes' && m.target.hasAttribute('data-clash-scene')) window.__scenes++;
            for (const n of m.addedNodes || []) if (n.classList && n.classList.contains('callout')) window.__callouts.push(n.dataset.id + ':' + n.textContent);
          }
        }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-clash-scene'] });
      }, run);
      await page.goto(GAME_URL);
      // Continue: the fight resumes on their turn.
      await page.evaluate(([skip, shift]) => {
        document.querySelector('[data-act="continue"]').click();
        if (skip) (0, eval)(`(${shift})`)();
      }, [skip, shift.toString()]);
      const s1 = skip ? spam(page) : null;
      await page.waitForFunction(() => { const f = JSON.parse(localStorage.getItem('facedown.run')).fight; return f.game.turn === 'player' && f.game.moves.enemy >= 1; }, null, { timeout: 30000 });
      await ready(page);
      if (s1) await s1;
      // Your turn: the seer steps and ends the turn, the same in both; then their turn again, watched or skipped.
      await cell(page, 5, 4).click();
      await page.evaluate(([skip, shift]) => {
        document.querySelector('.cell.can-move').click();
        document.querySelector('[data-act="action"][data-id="endTurn"]')?.click();   // when a second action is left
        if (skip) (0, eval)(`(${shift})`)();
      }, [skip, shift.toString()]);
      const s2 = skip ? spam(page) : null;
      await page.waitForFunction(() => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return g.phase !== 'battle' || (g.turn === 'player' && g.moves.enemy >= 2); }, null, { timeout: 30000 });
      if (s2) await s2;
      await page.waitForFunction(() => !document.querySelector('[data-clash-scene]'));
      const out = { fight: await saved(page), report: await page.locator('#fight-report-preview').textContent().catch(() => ''), log: await pace(page),
        scenes: await page.evaluate(() => window.__scenes), callouts: await page.evaluate(() => window.__callouts.slice()), errors };
      await page.close();
      return out;
    };
    const watched = await play(false), skipped = await play(true);
    assert.deepEqual(watched.errors, []);
    assert.deepEqual(skipped.errors, []);
    // The skip took: the clash that played while watching did not play, and their actions were told with no presentation.
    assert.ok(watched.scenes >= 1, 'watching, their attack plays as a scene');
    assert.equal(skipped.scenes, 0, 'skipped, no scene plays');
    const theirs = log => log.filter(e => e.name === 'event' && e.side === 'enemy');
    assert.ok(theirs(watched.log).some(e => e.ms > 0));
    assert.ok(theirs(skipped.log).every(e => e.ms === 0), 'skipped: every action of theirs told at once');
    // The same events, in the same order: nothing doubled, nothing lost.
    const seq = log => log.filter(e => e.name === 'event').map(e => `${e.side}:${e.attack ? 'attack' : e.action || 'move'}`);
    assert.deepEqual(seq(skipped.log), seq(watched.log));
    // The same game, and the same report (the saved lines and the line on screen).
    assert.deepEqual(skipped.fight.game, watched.fight.game);
    assert.deepEqual(skipped.fight.report, watched.fight.report);
    assert.equal(skipped.report, watched.report);
    // And the same callouts (what a hidden horror can be, where it narrowed): a skip loses none.
    assert.ok(watched.callouts.length >= 1, 'a horror\'s first move narrows it, and a callout says so');
    assert.deepEqual(skipped.callouts, watched.callouts);
  } finally { await browser.close(); }
});

test('Off in the animation setting plays nothing: no slide, no scene, no highlight, no count, no wait', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descentFight(5);
    const P = sparse(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['striker', 'player', q => q.type === 'warlord', 5, 4],
      ['prober', 'player', mover(q => q.type !== 'warlord'), 4, 1],
      ['mate', 'player', mover(q => q.type !== 'warlord'), 4, 2],
      ['weak', 'enemy', mover(q => Engine.INFO[q.type].rank < 7 && q.type !== 'martyr' && q.type !== 'seer'), 4, 4, { revealed: true }],
      ['hidden', 'enemy', mover(), 3, 1],
      ['other', 'enemy', mover(), 1, 3],
    ]);
    canePlay(run, P.striker);
    // The setting alone (the system asks for no reduced motion).
    const { page, errors } = await open(browser, run, { anim: 'off' });
    await ready(page);
    assert.ok(await page.evaluate(() => document.body.classList.contains('anim-off')));
    // Probe and the swap: two of your rules in one turn, with no highlight and no count.
    await page.keyboard.press('O');
    await cell(page, 3, 1).click();
    await page.keyboard.press('C');
    await cell(page, 4, 1).click();
    await cell(page, 4, 2).click();
    assert.equal((await saved(page)).game.turn, 'player');
    assert.equal(await page.locator('.board .hl, .combo-chip').count(), 0, 'no highlight, no count');
    assert.equal(await page.locator('.board .piece.slide').count(), 0, 'no slide');
    // The attack: no scene; the turn goes to the horrors and comes back with nothing to wait for but their think.
    await cell(page, 5, 4).click();
    await cell(page, 4, 4).click();
    await page.keyboard.press('Z');
    await page.waitForFunction(() => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return g.phase !== 'battle' || (g.turn === 'player' && g.moves.enemy >= 1); });
    const log = await pace(page);
    assert.ok(log.filter(e => e.name === 'event').length >= 4);
    assert.ok(log.filter(e => e.name === 'event').every(e => e.ms === 0 && !e.scene), 'every event told at once');
    assert.equal(await page.evaluate(() => window.__scenes), 0, 'no clash scene');
    // Nothing on the board or the page is animating.
    assert.equal(await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length), 0);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('the squares a rule acted on light and go, two of your rules play as a combo, a key skips them; a master\'s fall rings the board', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descentFight(5);
    const P = sparse(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['striker', 'player', q => q.type === 'warlord', 5, 4],
      ['prober', 'player', mover(q => q.type !== 'warlord'), 4, 1],
      ['mate', 'player', mover(q => q.type !== 'warlord'), 4, 2],
      ['weak', 'enemy', mover(q => Engine.INFO[q.type].rank < 7 && q.type !== 'martyr' && q.type !== 'seer'), 4, 4, { revealed: true }],
      ['hidden', 'enemy', mover(), 3, 1],
      ['other', 'enemy', mover(), 1, 3],
    ]);
    canePlay(run, P.striker);
    const { page, errors } = await open(browser, run);
    await ready(page);
    // What lights at the moment a press is told (read in the same breath, so a slow machine cannot miss it).
    const pressNow = (r, c) => page.evaluate(([r, c]) => {
      document.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`).click();
      return { lit: [...document.querySelectorAll('.board .hl')].map(e => e.dataset.at).sort(), chip: document.querySelector('.combo-chip .cc-n')?.textContent || null };
    }, [r, c]);
    // Probe: the soldier and the horror it felt out light, and go.
    await page.keyboard.press('O');
    let now = await pressNow(3, 1);
    assert.deepEqual(now.lit, ['3,1', '4,1'], 'the soldier that probed and the horror it probed light');
    assert.equal(now.chip, null, 'one rule: no count');
    await page.waitForFunction(() => !document.querySelector('.board .hl'), null, { timeout: 5000 });
    // The swap: the second of your rules this turn. Both soldiers light at once. It is your first action (the probe is
    // free), so the chain shows nothing: its plaque counts actions, from 3 (docs/ENGINE_REWORK.md section 6).
    await page.keyboard.press('C');
    await cell(page, 4, 1).click();
    now = await pressNow(4, 2);
    assert.deepEqual(now.lit, ['4,1', '4,2']);
    assert.equal(now.chip, null, 'one action: no chain');
    await page.waitForFunction(() => (window.__pace || []).filter(e => e.name === 'event').length >= 2, null, { timeout: 5000, polling: 10 });
    const log = await pace(page);
    assert.equal(log.filter(e => e.name === 'event').pop().tier, 'combo', 'two rules in one turn play as a combo');
    await page.waitForFunction(() => !document.querySelector('.board .hl, .combo-chip'), null, { timeout: 5000 });
    // The attack on the revealed horror: Exploitation lights the striker. Decline, and their turn begins; a key skips it,
    // and every highlight goes at once.
    await cell(page, 5, 4).click();
    await page.evaluate(() => { window.__lit = []; new MutationObserver(l => { for (const m of l) for (const n of m.addedNodes) if (n.classList?.contains('hl')) window.__lit.push(n.dataset.at); }).observe(document.querySelector('.board'), { childList: true }); });
    await cell(page, 4, 4).click();
    const decline = page.locator('[data-act="action"][data-id="decline"]');
    await decline.waitFor();
    assert.ok((await page.evaluate(() => window.__lit)).length >= 1, 'Exploitation lights the square it acted on');
    const after = await page.evaluate(() => {
      document.querySelector('[data-act="action"][data-id="decline"]').click();
      const theirs = document.querySelector('.fight-id .st').dataset.ready === 'false';
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', code: 'ShiftLeft', bubbles: true }));
      return { theirs, left: document.querySelectorAll('.board .hl, .combo-chip').length };
    });
    assert.ok(after.theirs, 'their turn');
    assert.equal(after.left, 0, 'a key during their turn clears the highlights');
    await page.waitForFunction(() => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return g.phase !== 'battle' || (g.turn === 'player' && g.moves.enemy >= 1); });
    assert.deepEqual(errors, []);
    await page.close();

    // A master's fall: your 7 takes their book. A 1000 ms clash, the whole board ringed, and the end card waits a moment
    // more, hidden; a click shows it at once.
    const boss = masterFight();
    sparse(boss, [
      ['seven', 'player', q => q.type === 'warlord', 1, 6],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['other', 'enemy', mover(), 0, 0],
    ]);
    assert.ok(boss.fight.boss);
    const second = await open(browser, boss);
    await ready(second.page);
    await cell(second.page, 1, 6).click();
    await cell(second.page, 0, 6).click();
    await second.page.locator('.endcard').waitFor({ state: 'attached' });
    const fell = (await pace(second.page)).filter(e => e.name === 'event').pop();
    assert.equal(fell.tier, 'master');
    assert.equal(fell.ms, 1500);
    assert.equal(await second.page.locator('.board .hl.rare.all').count(), 1, 'the whole board is ringed');
    assert.equal(await second.page.locator('.board .hl.rare[data-at="0,6"]').count(), 1, 'and the square it fell on');
    assert.ok(await second.page.locator('.endcard').evaluate(el => el.classList.contains('late')), 'the end card waits');
    await second.page.mouse.click(5, 5);
    assert.ok(!(await second.page.locator('.endcard').evaluate(el => el.classList.contains('late'))), 'a click shows it at once');
    await second.page.locator('.endcard [data-act="continue-fight"]').waitFor({ state: 'visible' });
    assert.deepEqual(second.errors, []);
  } finally { await browser.close(); }
});

test('while the horrors play you can look at pieces, and a move queued then is played only if it is still legal', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descentFight(5);
    const P = sparse(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['walker', 'player', mover(q => q.type !== 'runner'), 5, 3],
      ['mate', 'player', mover(q => q.type !== 'runner'), 6, 6],
      ['foe', 'enemy', mover(q => q.type !== 'runner'), 0, 1],
      ['foe2', 'enemy', mover(q => q.type !== 'runner'), 0, 3],
    ]);
    const { page, errors } = await open(browser, run, { noWorker: true });
    await ready(page);
    // Their think is held while the test looks and queues, as a long search would hold it, on any machine: the page's
    // own sliced think (no worker) steps only while window.__hold is off. The game itself is not touched.
    await page.evaluate(() => {
      const Run = window.FD.Run, think = Run.enemyThink;
      Run.enemyThink = (...args) => {
        const T = think(...args), W = { done: false };
        W.step = ms => {
          if (window.__hold) return false;
          if (!T.done) T.step(ms);
          if (T.done) Object.assign(W, T, { step: W.step });
          return T.done;
        };
        return W;
      };
    });
    const slow = on => page.evaluate(v => { window.__hold = v; }, !!on);
    const go = async (to) => {
      // Your two actions: the mate steps, then End turn.
      const m = (await saved(page)).game.pieces.find(p => p.id === P.mate.id);
      await cell(page, m.r, m.c).click();
      await page.locator('.cell.can-move').first().click();
      await slow(true);
      await page.keyboard.press('F');
      await page.waitForFunction(() => document.querySelector('.fight-id .st')?.dataset.ready === 'false');
      // Looking during their turn: a piece's card shows on hover. (The walker's own square: after the first round it
      // stands where its queued move took it, and an empty square has no card to show.)
      const w = (await saved(page)).game.pieces.find(p => p.id === P.walker.id);
      await cell(page, w.r, w.c).hover();
      await page.locator('#tooltip:not([hidden])').waitFor({ timeout: 10000 });
      // A soldier of yours, then an empty square: queued, and marked.
      const before = await saved(page);
      assert.equal(before.game.turn, 'enemy', 'still their turn');
      await cell(page, w.r, w.c).click();
      await cell(page, ...to).click();
      assert.equal((await saved(page)).game.turn, 'enemy', 'queued during their turn');
      return before;
    };
    // A square the walker can reach: played as the board opens.
    let before = await go([4, 3]);
    assert.equal(await cell(page, 4, 3).locator('.route-dot.queued').count(), 1, 'the queued square is marked');
    await slow(false);
    await page.waitForFunction(() => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return g.turn === 'player' && g.history.length && g.pieces.some(p => p.r === 4 && p.c === 3 && p.owner === 'player'); }, null, { timeout: 60000 });
    let g = (await saved(page)).game;
    const walker = g.pieces.find(p => p.id === P.walker.id);
    assert.deepEqual([walker.r, walker.c], [4, 3], 'the queued move was played');
    assert.equal(g.turn, 'player', 'as the first of your two actions');
    assert.equal(await page.locator('.route-dot.queued').count(), 0);
    // End this turn, then queue a square it cannot reach in one move: nothing is played.
    await page.keyboard.press('F');
    await page.waitForFunction(() => document.querySelector('.fight-id .st')?.dataset.ready === 'false');
    await ready(page);
    before = await go([1, 3]);
    await slow(false);
    await ready(page);
    await page.waitForTimeout(300);
    g = (await saved(page)).game;
    const still = g.pieces.find(p => p.id === P.walker.id);
    assert.deepEqual([still.r, still.c], [4, 3], 'a move no longer legal is not played');
    assert.equal(await page.locator('.route-dot.queued').count(), 0, 'and its mark is gone');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('while the horrors think the board\'s idle loops hold still, and they move again as the board comes back', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descentFight(5);
    const { page, errors } = await open(browser, run);
    await page.locator('[data-act="start"]').waitFor();
    await page.keyboard.press('F');
    await ready(page);
    const idle = () => { const s = document.querySelector('.board .piece.idle > .spr'); return s ? getComputedStyle(s).animationPlayState : null; };
    assert.equal(await page.evaluate(idle), 'running', 'the pieces idle while the board is yours');
    // Every change of the page's classes from here: whether the loops are held, how a piece's idle plays then, and
    // whether the water's second frame (an interval) turned while they were held.
    await page.evaluate(src => {
      const idle = new Function('return (' + src + ')()');
      window.__hold = [];
      let frame = document.body.classList.contains('frame2');
      new MutationObserver(() => {
        const held = document.body.classList.contains('think-hold'), f = document.body.classList.contains('frame2');
        window.__hold.push({ held, play: idle(), turned: f !== frame });
        frame = f;
      }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }, idle.toString());
    // One quiet step, then End turn (F): the horrors think and play.
    const stepped = await page.evaluate(() => {
      for (const c of document.querySelectorAll('.board .cell')) {
        if (!c.querySelector('.piece.you')) continue;
        if (!c.querySelector('.piece.selected')) c.click();
        const to = document.querySelector('.board .cell.can-move');
        if (to) { to.click(); return true; }
      }
      return false;
    });
    assert.ok(stepped, 'a soldier could step');
    await page.keyboard.press('F');
    await page.waitForFunction(() => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return g.turn === 'player' && g.moves.enemy >= 1; });
    await ready(page);
    const log = await page.evaluate(() => window.__hold);
    const held = log.filter(x => x.held);
    assert.ok(held.length >= 1, 'the loops were held while they thought');
    assert.ok(held.every(x => x.play === null || x.play === 'paused'), `a held piece's idle is paused: ${JSON.stringify(held.slice(0, 3))}`);
    assert.ok(held.every(x => !x.turned), 'the water does not turn its frame while they think');
    assert.ok(!(await page.evaluate(() => document.body.classList.contains('think-hold'))), 'released when the board comes back');
    assert.equal(await page.evaluate(idle), 'running', 'and the pieces idle again');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
