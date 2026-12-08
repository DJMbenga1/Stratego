'use strict';
/* The combat rules on the fight screen (docs/COMBAT.md), in the browser: a descent fight placed and begun plays two
 * actions a turn (one move keeps the turn, End turn F hands it over, the horrors play their turn and give it back),
 * Probe (O) feels out a hidden horror and a fact appears, the tactical swap (C) trades two soldiers, Exploitation's
 * follow-up can be declined (Z), the battlefield conditions and pressure draw their marks, and How to play and Fight
 * rules explain the turn. Skipped where Playwright or its Chromium is not installed. */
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
// A descent fight at its lineup step (the Grand Army, Floor I), its battlefield condition as asked, and no objective
// (the Breach or the Breaking could end these fights early: test/ui-objectives.test.js plays those).
function descentFight(condition, from = 1) {
  for (let seed = from; seed < from + 200; seed++) {
    const run = Run.newRun({ seed, start: 'grandarmy' });
    const node = run.map.rows[0][0];
    node.kind = 'fight';
    Run.enterNode(run, node.id);
    Run.lockLineup(run);
    if ((run.fight.condition || null) === condition && !run.fight.objective) return run;
  }
  throw new Error('no fight with condition ' + condition);
}
async function open(browser, run, opts = {}) {
  const page = await browser.newPage({ viewport: opts.viewport || { width: 1366, height: 768 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(saved => {
    localStorage.setItem('facedown.run', JSON.stringify(saved));
    localStorage.setItem('facedown.settings', JSON.stringify({ v: 2, anim: 'off', sound: false }));
  }, run);
  await page.goto(GAME_URL);
  await page.locator('[data-act="continue"]').click();
  return { page, errors };
}
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')).fight.game);
const cell = (page, r, c) => page.locator(`.cell[data-r="${r}"][data-c="${c}"]`);
// The turn plate (owner, 7 Dec 2026): whose turn it is, and the state of its two actions, as 'maneuver:open,tactical:done'.
const plate = page => page.evaluate(() => ({
  who: document.querySelector('.fight-id .st').textContent,
  slots: [...document.querySelectorAll('.fight-id .tp-slot')].map(e => [...e.classList].filter(c => c !== 'tp-slot').join(':')).join(','),
}));

test('a descent fight plays two actions a turn: one move keeps the turn, F ends it, the horrors give it back', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descentFight(null);
    assert.ok(run.fight.game.mods.player.coord, 'a descent fight plays the combat rules');
    const { page, errors } = await open(browser, run);
    await page.locator('[data-act="start"]').waitFor();
    await page.keyboard.press('F');
    assert.equal((await saved(page)).phase, 'battle');
    await page.locator('.fight-id .st[data-ready="true"]').waitFor();
    assert.deepEqual(await plate(page), { who: 'Your turn', slots: 'maneuver:open,tactical:open' }, 'your turn: both actions to take');
    assert.equal(await page.locator('[data-act="action"][data-id="endTurn"]').count(), 0, 'no End turn before the first action');
    // One quiet move with the first of your pieces that has one.
    const g0 = await saved(page);
    let moved = null;
    for (const p of g0.pieces.filter(q => q.owner === 'player' && q.alive && q.r >= 0)) {
      await cell(page, p.r, p.c).click();
      const to = page.locator('.cell.can-move').first();
      if (await to.count()) { await to.click(); moved = p; break; }
    }
    assert.ok(moved, 'some piece of yours could step');
    const g1 = await saved(page);
    assert.equal(g1.turn, 'player', 'the turn stays yours after one move');
    assert.equal(g1.moves.player, 0);
    const at = g1.pieces.find(p => p.id === moved.id);
    assert.equal(await cell(page, at.r, at.c).locator('.acted-mark').count(), 1, 'the piece that acted wears its tick');
    assert.match(await cell(page, at.r, at.c).getAttribute('aria-label'), /acted this turn/);
    assert.deepEqual(await plate(page), { who: 'Your turn', slots: 'maneuver:done,tactical:open' }, 'a quiet move first is the maneuver');
    assert.equal(await page.locator('.fight-id .st').getAttribute('data-ready'), 'true');
    // The piece that acted cannot be chosen again.
    await cell(page, at.r, at.c).click();
    assert.equal(await page.locator('.piece.selected').count(), 0);
    const end = page.locator('[data-act="action"][data-id="endTurn"]');
    assert.equal(await end.getAttribute('data-key'), 'F');
    // Their turn: the plate turns to theirs, and their actions fill it as they play (recorded as it changes: with the
    // animation off their turn is over in a moment).
    await page.evaluate(() => {
      window.__plates = [];
      new MutationObserver(() => {
        const st = document.querySelector('.fight-id .st'), was = window.__plates[window.__plates.length - 1];
        const now = st && st.textContent + ' ' + [...document.querySelectorAll('.fight-id .tp-slot')].map(e => e.classList.contains('done') ? 'x' : '-').join('');
        if (now && now !== was) window.__plates.push(now);
      }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
    });
    await page.keyboard.press('F');
    // The horrors play their turn (one or two decisions) and the turn comes back with the board open.
    await page.waitForFunction(() => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return g.turn === 'player' && g.moves.enemy >= 1; });
    await page.locator('.fight-id .st[data-ready="true"]').waitFor();
    const g2 = await saved(page);
    assert.equal(g2.moves.player, 1, 'F ended your turn');
    const plates = await page.evaluate(() => window.__plates.slice());
    assert.ok(plates.some(x => /^Their turn/.test(x)), `the plate showed their turn (${plates.join(' | ')})`);
    assert.equal(plates[plates.length - 1], 'Your turn --', 'and gives it back with both actions to take');
    assert.ok(g2.phase === 'battle');
    assert.equal(await page.locator('.cell .acted-mark').count(), 0, 'a new turn: nobody has acted');
    // Kept selection (test/ui-interaction.test.js): the soldier that moved is chosen again as the turn comes back, if it
    // still stands and can move; the plate says whose turn it is either way.
    const back = g2.pieces.find(p => p.id === moved.id);
    if (back.alive && Engine.movesFor(g2, back).length) {
      assert.equal(await cell(page, back.r, back.c).locator('.piece.selected').count(), 1, 'the soldier that moved is chosen again');
      await page.keyboard.press('Escape');
    }
    assert.deepEqual(await plate(page), { who: 'Your turn', slots: 'maneuver:open,tactical:open' }, 'a new turn: both actions to take');
    // The horrors' last moves of their turn stay drawn.
    assert.ok(await page.locator('.trail.to').count() >= 1 || g2.history.slice(-1)[0].side !== 'enemy');
    assert.deepEqual(errors, []);
    // The classic rules (run.combat = {}): one move hands the turn over, and no End turn is drawn.
    const fresh = Run.newRun({ seed: 5, start: 'grandarmy', combat: {} });
    fresh.map.rows[0][0].kind = 'fight';
    Run.enterNode(fresh, fresh.map.rows[0][0].id);
    Run.lockLineup(fresh);
    assert.ok(!fresh.fight.game.mods.player.coord);
    const second = await open(browser, fresh);
    await second.page.keyboard.press('F');
    await second.page.locator('.fight-id .st[data-ready="true"]').waitFor();
    assert.deepEqual(await plate(second.page), { who: 'Your turn', slots: '' }, 'the classic rules: one move a turn, no slots');
    const c0 = await saved(second.page);
    for (const p of c0.pieces.filter(q => q.owner === 'player' && q.alive && q.r >= 0)) {
      await cell(second.page, p.r, p.c).click();
      const to = second.page.locator('.cell.can-move').first();
      if (await to.count()) { await to.click(); break; }
    }
    await second.page.waitForFunction(() => JSON.parse(localStorage.getItem('facedown.run')).fight.game.moves.player === 1);
    assert.deepEqual(second.errors, []);
  } finally { await browser.close(); }
});

/* A sparse board on a begun fight: everything else off it, the ground open, and these pieces where they are asked. */
function sparse(run, place) {
  Run.beginFight(run);
  const g = run.fight.game;
  for (const p of g.pieces) p.alive = false;
  g.lakeGrid.fill(0);
  const used = new Set();
  const take = (owner, ok) => {
    const p = g.pieces.find(q => q.owner === owner && !used.has(q.id) && ok(q));
    assert.ok(p, 'a piece for the board');
    used.add(p.id);
    return p;
  };
  const out = {};
  for (const [name, owner, ok, r, c, extra] of place) Object.assign(out[name] = take(owner, ok), { r, c, alive: true }, extra || {});
  g.turn = 'player';
  return out;
}
const mover = t => q => Engine.INFO[q.type].mover && (!t || t(q));

test('Probe (O) feels out a hidden horror, the swap (C) trades two soldiers, and Exploitation can be declined (Z)', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descentFight(null);
    const rank = q => Engine.INFO[q.type].rank;
    const P = sparse(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['striker', 'player', q => q.type === 'warlord', 5, 4],
      ['prober', 'player', mover(q => q.type !== 'warlord'), 4, 1],
      ['mate', 'player', mover(q => q.type !== 'warlord'), 4, 2],
      ['weak', 'enemy', mover(q => rank(q) < 7 && q.type !== 'martyr' && q.type !== 'seer'), 4, 4, { revealed: true }],
      ['hidden', 'enemy', mover(), 3, 1],
      ['other', 'enemy', mover(), 1, 3],
    ]);
    assert.ok(P.prober.id !== P.mate.id);
    const { page, errors } = await open(browser, run);
    await page.locator('.fight-id .st[data-ready="true"]').waitFor();
    // Probe: O; the one soldier beside a hidden horror is taken at once, and the horror is lit.
    const probe = page.locator('[data-act="pair"][data-id="probe"]');
    assert.equal(await probe.getAttribute('data-key'), 'O');
    await page.keyboard.press('O');
    assert.equal(await probe.getAttribute('aria-pressed'), 'true');
    assert.ok(await cell(page, 3, 1).evaluate(el => el.classList.contains('can-attack')), 'the horror beside it is lit');
    await cell(page, 3, 1).click();
    const g1 = await saved(page);
    assert.equal(g1.turn, 'player', 'a probe is free');
    assert.equal(g1.uses.player.probe, 0, 'once a fight');
    assert.ok(((g1.facts.player || {})[P.hidden.id] || []).length > 0, 'the probe taught a fact about the horror');
    assert.match(await page.locator('#fight-report-preview').textContent() + (await page.locator('.fight-info .sr').textContent()), /Probe/);
    // Escape puts a pick down.
    await page.keyboard.press('C');
    assert.equal(await page.locator('[data-act="pair"][data-id="swap"]').getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('[data-act="pair"][data-id="swap"]').getAttribute('aria-pressed'), 'false');
    // The swap: C, one soldier, then the one beside it.
    const swap = page.locator('[data-act="pair"][data-id="swap"]');
    assert.equal(await swap.getAttribute('data-key'), 'C');
    await page.keyboard.press('C');
    await cell(page, 4, 1).click();
    assert.ok(await cell(page, 4, 2).evaluate(el => el.classList.contains('can-gaze')), 'its partner is lit');
    await cell(page, 4, 2).click();
    const g2 = await saved(page);
    const at = id => { const p = g2.pieces.find(q => q.id === id); return [p.r, p.c]; };
    assert.deepEqual(at(P.prober.id), [4, 2]);
    assert.deepEqual(at(P.mate.id), [4, 1]);
    assert.equal(g2.turn, 'player', 'the swap is the maneuver: the tactical action is left');
    assert.deepEqual(await plate(page), { who: 'Your turn', slots: 'maneuver:done,tactical:open' }, 'the swap took the maneuver');
    // The attack on a revealed horror: Exploitation offers a step; Z declines it, and the turn passes.
    await cell(page, 5, 4).click();
    await cell(page, 4, 4).click();
    const decline = page.locator('[data-act="action"][data-id="decline"]');
    await decline.waitFor();
    assert.equal(await decline.getAttribute('data-key'), 'Z');
    assert.equal((await saved(page)).turn, 'player');
    await page.keyboard.press('Z');
    await page.waitForFunction(() => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return g.moves.player === 1; });
    await page.waitForFunction(() => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return g.phase !== 'battle' || (g.turn === 'player' && g.moves.enemy >= 1); });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('the battlefield conditions and pressure draw their marks', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // The Forbidden Manuscript: its square, unread, then read.
    const run = descentFight('manuscript');
    Run.beginFight(run);
    const g = run.fight.game, M = g.memo.enemy.manuscript;
    assert.ok(M && M.by == null);
    let { page, errors } = await open(browser, run);
    await page.locator('.fight-id .st[data-ready="true"]').waitFor();
    assert.equal(await cell(page, M.r, M.c).locator('.field-mark.manu:not(.read)').count(), 1);
    assert.match(await cell(page, M.r, M.c).getAttribute('aria-label'), /Forbidden Manuscript/);
    assert.equal(await page.locator('.field-mark').count(), 1);
    assert.deepEqual(errors, []);
    await page.close();
    g.memo.enemy.manuscript = Object.assign({}, M, { by: 'player' });
    ({ page, errors } = await open(browser, run));
    await page.locator('.fight-id .st[data-ready="true"]').waitFor();
    assert.equal(await cell(page, M.r, M.c).locator('.field-mark.manu.read').count(), 1);
    // Fight rules (T) names the fight's condition with the turn's rules.
    await page.keyboard.press('T');
    const rules = page.locator('#modal .rif-combat');
    await rules.waitFor();
    assert.match(await rules.textContent(), /Forbidden Manuscript/);
    assert.match(await rules.textContent(), /two actions/i);
    assert.match(await rules.textContent(), /Probe \(O\)/);
    await page.close();
    // The Shifting Shelves: two passages, in warning the round before they change.
    const sh = descentFight('shelves');
    Run.beginFight(sh);
    const S = sh.fight.game.memo.enemy.shelves, passages = S.cells.filter(x => !x.gone).length;
    assert.ok(passages >= 1);
    ({ page, errors } = await open(browser, sh));
    await page.locator('.fight-id .st[data-ready="true"]').waitFor();
    assert.equal(await page.locator('.field-mark.passage').count(), passages);
    assert.equal(await page.locator('.field-mark.passage.warn').count(), 0);
    await page.close();
    sh.fight.game.turnCount = S.next - 1;
    // Pressure: its count beside the turn, its pips lit by stage; the group it gave is an ordinary zone, on the cards.
    const sg = sh.fight.game;
    sg.memo.enemy.pressure = { quiet: 6, stage: 2, low: 99, seen: [], depth: { player: 0, enemy: 0 } };
    const vol = sg.pieces.find(p => p.owner === 'enemy' && p.type === 'banner');
    const group = [vol.id].concat(sg.pieces.filter(p => p.owner === 'enemy' && p.alive && p !== vol && !p.revealed).slice(0, 3).map(p => p.id)).sort();
    sg.zones = sg.zones || {};
    sg.zones.player = (sg.zones.player || []).concat([{ ids: group, type: 'banner', n: 1, why: 'pressure' }]);
    ({ page, errors } = await open(browser, sh));
    await page.locator('.fight-id .st[data-ready="true"]').waitFor();
    assert.equal(await page.locator('.field-mark.passage.warn').count(), passages);
    const chip = page.locator('.fight-id .press-chip');
    assert.equal(await chip.count(), 1);
    assert.match(await chip.textContent(), /Quiet 6/);
    assert.equal(await chip.locator('.pip.on').count(), 2);
    await cell(page, vol.r, vol.c).hover();
    const tip = page.locator('#tooltip');
    await tip.waitFor({ state: 'visible' });
    assert.match(await tip.textContent(), /Pressure: 1 of these 4 is/);
    assert.equal(await page.locator('.cell.zone-mate').count(), 3);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('How to play explains the turn as two actions, and its Tips list the combat rules', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(GAME_URL);
    await page.locator('[data-act="howto"]').click();
    const text = await page.locator('#modal .rules-page').textContent();
    assert.match(text, /two actions, with two different pieces/);
    for (const w of ['maneuver', 'End turn', 'Supported attack', 'Probe', 'Tactical swap', 'Exploitation', 'Decline', 'Pressure', 'Forward ranks', 'Forbidden Manuscript', 'Shifting Shelves']) assert.ok(text.includes(w), w);
    await page.locator('[data-act="howto-sec"][data-id="tips"]').click();
    const tips = await page.locator('#modal .rules-page').textContent();
    for (const w of ['Two actions a turn', 'Probe (O)', 'Tactical swap (C)', 'Decline (Z)', 'End turn (F)']) assert.ok(tips.includes(w), w);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('the words for the turn under two actions a turn: Tips\' Your turn, the Rules page\'s Stand down, and the Forward! prompt', async t => {
  // Review (7 Dec 2026): Tips said "Your move: one piece, one square", Stand down said "the turn passes" and Forward!
  // promised "two different pieces this turn", though every descent fight plays two actions a turn.
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(GAME_URL);
    await page.locator('[data-act="howto"]').click();
    const rules = await page.locator('#modal .rules-page').textContent();
    assert.ok(!/stand down, the piece holds, and the turn passes/.test(rules), 'Stand down on the Rules page');
    assert.match(rules, /stand down, the piece holds, and the turn goes on to any action it has left, or passes/);
    await page.locator('[data-act="howto-sec"][data-id="tips"]').click();
    const tips = await page.locator('#modal .rules-page').textContent();
    assert.ok(!/Your move: one piece, one square/.test(tips), 'Your turn on the Tips page');
    assert.match(tips, /Your turn\.?\s*Your turn: two different pieces act, in either order\./);
    assert.match(tips, /End turn \(F\) gives up the second after the first/);
    assert.deepEqual(errors, []);
    await page.close();
    // The Forward! prompt once it is pressed (the Grand Army's Q).
    const run = descentFight(null);
    const { page: fp, errors: fe } = await open(browser, run);
    await fp.locator('[data-act="start"]').waitFor();
    await fp.keyboard.press('F');
    await fp.locator('.fight-id .st[data-ready="true"]').waitFor({ timeout: 40000 });
    await fp.keyboard.press('Q');
    await fp.waitForFunction(() => /extra move/.test(document.querySelector('.fight-acts')?.textContent || ''), null, { timeout: 10000 });
    const acts = await fp.locator('.fight-acts').textContent();
    assert.ok(!/Move two different pieces this turn/.test(acts), acts);
    assert.match(acts, /a different piece then moves at once, an extra move/);
    assert.deepEqual(fe, []);
  } finally { await browser.close(); }
});

test('with full animation, the horrors play every decision of their turn and the board always opens again', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descentFight('shelves');
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(s => {
      localStorage.setItem('facedown.run', JSON.stringify(s));
      localStorage.setItem('facedown.settings', JSON.stringify({ v: 2, anim: 'full', sound: false }));
    }, run);
    await page.goto(GAME_URL);
    await page.locator('[data-act="continue"]').click();
    await page.keyboard.press('F');
    let rounds = 0;
    // The fight may end inside the five turns (the horrors may win it): then the board has nothing more to open.
    const over = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('facedown.run')); const g = s && s.fight && s.fight.game; return !g || g.phase !== 'battle'; });
    for (let turn = 0; turn < 5; turn++) {
      if (await over()) break;
      await page.locator('.fight-id .st[data-ready="true"]').waitFor({ timeout: 20000 });
      const g = await saved(page);
      if (g.phase !== 'battle') break;
      // Two actions where two pieces can act: an attack where one is lit, else a step; then End turn if it is still ours.
      for (let a = 0; a < 2; a++) {
        const now = await saved(page);
        if (now.phase !== 'battle' || now.turn !== 'player') break;
        let acted = false;
        for (const p of now.pieces.filter(q => q.owner === 'player' && q.alive && q.r >= 0)) {
          await cell(page, p.r, p.c).click();
          const to = page.locator('.cell.can-attack, .cell.can-move').first();
          if (await to.count()) { await to.click(); acted = true; break; }
        }
        if (!acted) break;
        await page.waitForFunction(() => { const s = JSON.parse(localStorage.getItem('facedown.run')); const g = s && s.fight && s.fight.game; const st = document.querySelector('.fight-id .st');
          return !g || g.phase !== 'battle' || (st && (st.dataset.ready === 'true' || /horrors/i.test(st.textContent))); }, null, { timeout: 20000 });
      }
      if (await over()) { rounds++; break; }
      const after = await saved(page);
      if (after.phase === 'battle' && after.turn === 'player' && await page.locator('[data-act="action"][data-id="endTurn"]').count()) await page.keyboard.press('F');
      await page.waitForFunction(n => { const s = JSON.parse(localStorage.getItem('facedown.run')); const g = s && s.fight && s.fight.game; return !g || g.phase !== 'battle' || (g.turn === 'player' && g.moves.player >= n); }, turn + 1, { timeout: 20000 });
      rounds++;
    }
    assert.ok(rounds >= 1);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
