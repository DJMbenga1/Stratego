'use strict';
/* Interaction on the fight screen, in the browser (js/ui.js, "Interaction" blocks): the chosen soldier is kept across
 * its move and the horrors' turn (mouse, keyboard N and Enter, drag), and lets go when it falls; a route steps once
 * for each confirmed turn (R) and stops on an interrupt; the contextual actions under the chosen soldier; the target
 * marks match Deduce's own classification with Deduction help on and are absent with it off, as are the callouts;
 * and placement: click-to-swap, the last setup on a board (by kind, new pieces on free squares), Quick start, and
 * a quick fight's seeded shuffle. Skipped where Playwright or its Chromium is not installed. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('node:url');
const Engine = require('../js/engine.js');
const Run = require('../js/run.js');
const Deduce = require('../js/deduce.js');

let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { chromium = null; }
const GAME_URL = process.env.STRATEGO_TEST_URL || pathToFileURL(path.join(__dirname, '..', 'index.html')).href;

async function launch(t) {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) t.skip('Playwright or Chromium not installed');
  return browser;
}
// A descent fight, locked and arranged (the Grand Army, Floor I), with no battlefield condition, the horrors bringing
// HOST (so every kind the tests ask for is there). opts.combat: the rules by name ({} the classic rules).
const HOST = { banner: 1, warlord: 1, colonel: 1, sapper: 1, runner: 2, assassin: 2, mine: 1 };
function descentFight(opts = {}, from = 1) {
  for (let seed = from; seed < from + 200; seed++) {
    const run = Run.newRun(Object.assign({ seed, start: 'grandarmy' }, opts.combat ? { combat: opts.combat } : {}));
    const node = run.map.rows[0][0];
    node.kind = 'fight';
    Run.enterNode(run, node.id);
    if (opts.host !== false) run.fight.host.army = Object.assign({}, HOST);
    Run.lockLineup(run);
    if (!run.fight.condition) return run;
  }
  throw new Error('no fight without a condition');
}
async function open(browser, run, settings = {}, page = null) {
  page = page || await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
  const errors = page.__errors || (page.__errors = []);
  if (!page.__listening) { page.on('pageerror', e => errors.push(e.message)); page.__listening = true; }
  await page.goto(GAME_URL);
  await page.evaluate(([saved, s]) => {
    localStorage.setItem('facedown.run', JSON.stringify(saved));
    localStorage.setItem('facedown.settings', JSON.stringify(Object.assign({ v: 2, anim: 'off', sound: false }, s)));
  }, [run, settings]);
  await page.reload();
  await page.locator('[data-act="continue"]').click();
  return { page, errors };
}
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')).fight.game);
const cell = (page, r, c) => page.locator(`.cell[data-r="${r}"][data-c="${c}"]`);
const at = (g, id) => { const p = g.pieces.find(q => q.id === id); return [p.r, p.c]; };
const ready = page => page.locator('.fight-id .st[data-ready="true"]').waitFor({ timeout: 20000 });
const turnBack = (page, n) => page.waitForFunction(k => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return g.phase !== 'battle' || (g.turn === 'player' && g.moves.player >= k && g.moves.enemy >= k); }, n, { timeout: 20000 });
const selectedAt = async (page, r, c) => (await cell(page, r, c).locator('.piece.selected').count()) === 1;

/* A sparse board on a begun fight: every other piece fallen (and so shown, as a fallen piece is), the ground open,
 * and these pieces where they are asked, face down unless asked otherwise. */
function sparse(run, place) {
  Run.beginFight(run);
  const g = run.fight.game;
  for (const p of g.pieces) Object.assign(p, { alive: false, revealed: true, seen: 'fight' });
  g.lakeGrid.fill(0);
  const used = new Set();
  const take = (owner, ok) => {
    const p = g.pieces.find(q => q.owner === owner && !used.has(q.id) && ok(q));
    assert.ok(p, 'a piece for the board');
    used.add(p.id);
    return p;
  };
  const out = {};
  for (const [name, owner, ok, r, c, extra] of place) Object.assign(out[name] = take(owner, ok), { r, c, alive: true, revealed: false, seen: null }, extra || {});
  g.turn = 'player';
  return out;
}
const rank = q => Engine.INFO[q.type].rank;
const mover = t => q => Engine.INFO[q.type].mover && (!t || t(q));

test('the chosen soldier stays chosen across its move and the horrors’ turn, by mouse, keyboard and drag, and lets go when it falls', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // Two actions a turn: A steps (and is parked, nothing lit, as it may not act again), End turn, the horrors move,
    // and A is chosen again with its moves lit.
    const run = descentFight();
    const P = sparse(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['a', 'player', mover(q => q.type !== 'runner' && rank(q) >= 3), 5, 3],
      ['b', 'player', mover(q => q.type !== 'runner' && rank(q) >= 3), 5, 5],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['far', 'enemy', q => q.type === 'assassin', 0, 0, { revealed: true, seen: 'fight' }],
    ]);
    assert.ok(run.fight.game.mods.player.coord);
    const { page, errors } = await open(browser, run);
    await ready(page);
    await cell(page, 5, 3).click();
    assert.ok(await selectedAt(page, 5, 3));
    await cell(page, 4, 3).click();
    let g = await saved(page);
    assert.deepEqual(at(g, P.a.id), [4, 3]);
    assert.equal(g.turn, 'player', 'one move keeps the turn');
    assert.equal(await page.locator('.piece.selected').count(), 0, 'the soldier that acted is parked: nothing chosen');
    assert.equal(await page.locator('.cell.can-move').count(), 0, 'and nothing lit');
    // End turn: in the same task as the key, the turn is theirs and no stale move marks are drawn.
    const during = await page.evaluate(() => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'F', bubbles: true }));
      const s = JSON.parse(localStorage.getItem('facedown.run')).fight.game;
      return { turn: s.turn, lit: document.querySelectorAll('.cell.can-move, .cell.can-attack').length, sel: document.querySelectorAll('.piece.selected').length };
    });
    assert.deepEqual(during, { turn: 'enemy', lit: 0, sel: 0 });
    await turnBack(page, 1);
    await ready(page);
    assert.ok(await selectedAt(page, 4, 3), 'the soldier is chosen again when the turn comes back');
    assert.ok(await page.locator('.cell.can-move').count() > 0, 'with its moves lit');
    assert.match(await page.locator('#fight-status').textContent(), /^Your turn/);
    // Keyboard: N chooses the next soldier (B); the arrows and Enter move it; after the horrors' turn it is still chosen.
    await page.keyboard.press('n');
    let picked = await page.evaluate(() => { const c = document.querySelector('.piece.selected')?.closest('.cell'); return c ? [+c.dataset.r, +c.dataset.c] : null; });
    if (picked[0] !== 5 || picked[1] !== 5) { await page.keyboard.press('n'); picked = await page.evaluate(() => { const c = document.querySelector('.piece.selected').closest('.cell'); return [+c.dataset.r, +c.dataset.c]; }); }
    assert.deepEqual(picked, [5, 5]);
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    g = await saved(page);
    assert.deepEqual(at(g, P.b.id), [4, 5], 'Enter on the cursor moved the chosen soldier');
    await page.keyboard.press('F');
    await turnBack(page, 2);
    await ready(page);
    assert.ok(await selectedAt(page, 4, 5), 'the keyboard’s choice is kept through their turn');
    // Drag: A is carried to a square; after their turn A is the one chosen.
    const from = await cell(page, 4, 3).boundingBox(), to = await cell(page, 3, 3).boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 - 12, { steps: 3 });
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 4 });
    await page.mouse.up();
    g = await saved(page);
    assert.deepEqual(at(g, P.a.id), [3, 3], 'the drag moved it');
    await page.keyboard.press('F');
    await turnBack(page, 3);
    await ready(page);
    assert.ok(await selectedAt(page, 3, 3), 'the dragged soldier is kept');
    // Clicking an empty square no soldier route reaches lets it go (nothing chosen, nothing kept).
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.piece.selected').count(), 0, 'Escape lets the kept soldier go');
    assert.deepEqual(errors, []);
    await page.close();

    // The classic rules (run.combat = {}): one move hands the turn over; nothing is lit in their turn; the mover is
    // chosen again when the turn comes back.
    const classic = descentFight({ combat: {} });
    const Q = sparse(classic, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['a', 'player', mover(q => q.type !== 'runner' && rank(q) >= 3), 5, 3],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['far', 'enemy', q => q.type === 'assassin', 0, 0, { revealed: true, seen: 'fight' }],
    ]);
    assert.ok(!classic.fight.game.mods.player.coord);
    // On a touch screen: a tap chooses it.
    const touch = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
    const second = await open(browser, classic, {}, touch);
    await ready(second.page);
    await cell(second.page, 5, 3).tap();
    assert.ok(await selectedAt(second.page, 5, 3), 'a tap chooses the soldier');
    const moved = await second.page.evaluate(() => {
      document.querySelector('.cell[data-r="4"][data-c="3"]').click();
      const s = JSON.parse(localStorage.getItem('facedown.run')).fight.game;
      return { turn: s.turn, lit: document.querySelectorAll('.cell.can-move, .cell.can-attack').length, sel: document.querySelectorAll('.piece.selected').length };
    });
    assert.deepEqual(moved, { turn: 'enemy', lit: 0, sel: 0 }, 'one move passes the turn; nothing lit in theirs');
    await turnBack(second.page, 1);
    await ready(second.page);
    assert.deepEqual(at(await saved(second.page), Q.a.id), [4, 3]);
    assert.ok(await selectedAt(second.page, 4, 3), 'kept under the classic rules too, on a touch screen');
    assert.deepEqual(second.errors, []);
    await second.page.close();

    // It lets go when it falls: the chosen soldier attacks a shown 7 and loses; nothing is chosen afterwards.
    const lose = descentFight();
    const L = sparse(lose, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['a', 'player', mover(q => rank(q) <= 4 && q.type !== 'assassin' && q.type !== 'seer' && !q.quirks.length), 5, 3],
      ['b', 'player', mover(q => q.type !== 'runner'), 6, 6],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['seven', 'enemy', q => q.type === 'warlord', 4, 3, { revealed: true, seen: 'fight' }],
    ]);
    const third = await open(browser, lose);
    await ready(third.page);
    await cell(third.page, 5, 3).click();
    await cell(third.page, 4, 3).click();
    await third.page.waitForFunction(id => !JSON.parse(localStorage.getItem('facedown.run')).fight.game.pieces.find(p => p.id === id).alive, L.a.id);
    await third.page.waitForFunction(() => { const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game; return g.phase !== 'battle' || g.turn === 'player'; });
    const g3 = await saved(third.page);
    if (g3.phase === 'battle' && g3.turn === 'player' && g3.moves.player === 0) {
      // Its turn's other action: End turn, and the horrors play theirs.
      if (await third.page.locator('[data-act="action"][data-id="endTurn"]').count()) await third.page.keyboard.press('F');
      await turnBack(third.page, 1);
    }
    assert.equal(await third.page.locator('.piece.selected').count(), 0, 'the fallen soldier is not chosen, nor any other');
    assert.deepEqual(third.errors, []);
  } finally { await browser.close(); }
});

test('a route steps once for each turn you confirm it (R), never by itself, and stops on an interrupt', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descentFight();
    const P = sparse(run, [
      ['book', 'player', q => q.type === 'banner', 6, 6],
      ['walker', 'player', mover(q => q.type !== 'runner' && rank(q) >= 3), 6, 3],
      // A second soldier, so that one step leaves the turn's other action to take (or End turn).
      ['other', 'player', mover(q => q.type !== 'runner'), 6, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['trap', 'enemy', q => q.type === 'mine', 4, 4],
      ['far', 'enemy', q => q.type === 'assassin', 0, 0, { revealed: true, seen: 'fight' }],
    ]);
    const { page, errors } = await open(browser, run);
    await ready(page);
    await cell(page, 6, 3).click();
    await cell(page, 2, 3).click();
    // The route: three dots and a ring where it ends; the Follow route button with its key.
    assert.equal(await page.locator('.cell .route-dot').count(), 4);
    assert.equal(await cell(page, 2, 3).locator('.route-dot.end').count(), 1);
    assert.match(await cell(page, 3, 3).getAttribute('aria-label'), /on your route/);
    const follow = page.locator('[data-act="route"]');
    assert.equal(await follow.getAttribute('data-key'), 'R');
    assert.equal((await saved(page)).moves.player, 0, 'setting a route plays nothing');
    assert.deepEqual(at(await saved(page), P.walker.id), [6, 3]);
    // One press: one square.
    await page.keyboard.press('R');
    let g = await saved(page);
    assert.deepEqual(at(g, P.walker.id), [5, 3]);
    assert.equal(g.turn, 'player', 'it was the turn’s first action');
    assert.equal(await page.locator('.cell .route-dot').count(), 3);
    // Again in the same turn: the soldier has acted, so nothing moves.
    assert.ok(await follow.isDisabled());
    await page.keyboard.press('R');
    assert.deepEqual(at(await saved(page), P.walker.id), [5, 3]);
    // End turn: the horrors move, and the route waits for you.
    await page.keyboard.press('F');
    await turnBack(page, 1);
    await ready(page);
    g = await saved(page);
    assert.deepEqual(at(g, P.walker.id), [5, 3], 'the route never plays your turn by itself');
    assert.equal(await page.locator('.cell .route-dot').count(), 3, 'their move far away did not stop it');
    assert.ok(!(await follow.isDisabled()));
    // The next step brings it beside a hidden horror: the route stops, and says why.
    await page.keyboard.press('R');
    g = await saved(page);
    assert.deepEqual(at(g, P.walker.id), [4, 3]);
    assert.equal(await page.locator('.cell .route-dot').count(), 0, 'stopped');
    assert.equal(await page.locator('[data-act="route"]').count(), 0);
    assert.match(await page.locator('.fight-info .sr').textContent(), /route stops: a horror stands beside it/);
    await page.keyboard.press('R');
    assert.deepEqual(at(await saved(page), P.walker.id), [4, 3], 'R does nothing once it has stopped');
    assert.deepEqual(errors, []);
    await page.close();

    // Escape (any cancel) lets a route go too; and a route is never set through a piece.
    const again = descentFight();
    sparse(again, [
      ['book', 'player', q => q.type === 'banner', 6, 6],
      ['walker', 'player', mover(q => q.type !== 'runner' && rank(q) >= 3), 6, 3],
      ['wall1', 'player', mover(q => q.type !== 'runner'), 5, 2],
      ['wall2', 'player', mover(q => q.type !== 'runner'), 5, 4],
      ['block', 'player', mover(q => q.type !== 'runner'), 4, 3],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['far', 'enemy', q => q.type === 'assassin', 0, 0, { revealed: true, seen: 'fight' }],
    ]);
    const second = await open(browser, again);
    await ready(second.page);
    await cell(second.page, 6, 3).click();
    await cell(second.page, 2, 3).click();
    assert.ok(await second.page.locator('.cell .route-dot').count() > 0);
    // The route goes round the soldiers in its way.
    for (const [r, c] of [[5, 2], [5, 4], [4, 3]]) assert.equal(await cell(second.page, r, c).locator('.route-dot').count(), 0);
    await second.page.keyboard.press('Escape');
    assert.equal(await second.page.locator('.cell .route-dot').count(), 0);
    assert.equal(await second.page.locator('[data-act="route"]').count(), 0);
    assert.deepEqual(second.errors, []);
  } finally { await browser.close(); }
});

/* What the marks should be, by Deduce on the player's own view: for each horror the soldier can attack. */
function expectedMarks(g, selId) {
  const v = Engine.viewFor(g, 'player'), pb = Deduce.ofView(v), sel = Engine.byId(g, selId), out = {};
  const pool = Engine.TYPES.filter(t => (pb.remaining[t] || 0) > 0).length;
  for (const m of Engine.movesFor(g, sel)) {
    if (!m.attack) continue;
    const q = Engine.byId(g, m.attack), b = pb.pieces[q.id];
    const o = Deduce.attackOdds(sel.type, Deduce.distOf(pb, q), Engine.fightOpts(v, sel.id, q.id));
    const outc = o.win >= 0.6 ? 'good' : o.win >= 0.35 ? 'warn' : 'bad';
    const known = (q.revealed && !(b && b.doubted)) || !!(b && (b.known || b.cands.length === 1));
    out[`${m.r},${m.c}`] = { out: outc, know: known ? 'known' : b && b.cands.length < pool ? 'part' : '' };
  }
  return out;
}
const marksOnBoard = page => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.cell.can-attack')].map(c => {
  const out = ['good', 'warn', 'bad'].find(k => c.classList.contains('tm-' + k)) || null;
  const know = ['known', 'part'].find(k => c.classList.contains('tk-' + k)) || '';
  return [`${c.dataset.r},${c.dataset.c}`, { out, know, pip: c.querySelectorAll('.tmark').length }];
})));

test('target marks match Deduce’s classification with Deduction help on, and are absent with it off; so are the callouts', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descentFight();
    const P = sparse(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['striker', 'player', q => q.type === 'major', 4, 3],
      ['prober', 'player', q => q.type === 'sapper', 2, 0],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['shown', 'enemy', mover(q => rank(q) < 4 && q.type !== 'seer' && q.type !== 'martyr'), 3, 3, { revealed: true, seen: 'fight' }],
      ['hidden', 'enemy', mover(q => q.type !== 'warlord' && q.type !== 'colonel'), 4, 4],
      ['moved', 'enemy', mover(q => q.type !== 'warlord'), 5, 3, { moved: true, steps: 1 }],
      ['high', 'enemy', q => q.type === 'warlord', 1, 0],
      ['low', 'enemy', mover(q => rank(q) <= 2), 0, 2],
    ]);
    const g0 = run.fight.game;
    g0.mods.player.soundingCane = 1; g0.uses.player.probe = 1;
    const want = expectedMarks(g0, P.striker.id);
    assert.equal(Object.keys(want).length, 3);
    assert.equal(want['3,3'].know, 'known');
    assert.equal(want['5,3'].know, 'part', 'a horror that moved is partly deduced');
    assert.equal(want['4,4'].know, '');
    for (const deduce of ['marks', 'odds', 'off']) {
      const { page, errors } = await open(browser, run, { deduce });
      await ready(page);
      await cell(page, 4, 3).click();
      const got = await marksOnBoard(page);
      assert.deepEqual(Object.keys(got).sort(), Object.keys(want).sort(), deduce);
      for (const [k, w] of Object.entries(want)) {
        if (deduce === 'off') assert.deepEqual(got[k], { out: null, know: '', pip: 0 }, `${deduce} ${k}`);
        else assert.deepEqual(got[k], { out: w.out, know: w.know, pip: 1 }, `${deduce} ${k}`);
      }
      // A callout where a probe narrows what a hidden horror can be (Deduction help on only); it fades on its own.
      await cell(page, 2, 0).click();
      await page.keyboard.press('O');
      const before = await saved(page);
      await cell(page, 1, 0).click();
      const after = await saved(page);
      assert.equal(after.uses.player.probe, 0, 'the probe was made');
      const v0 = Deduce.ofView(Engine.viewFor(before, 'player')), v1 = Deduce.ofView(Engine.viewFor(after, 'player'));
      const narrowed = v1.pieces[P.high.id].cands.length < v0.pieces[P.high.id].cands.length;
      assert.ok(narrowed, 'the probe narrowed what the horror can be');
      const call = page.locator(`.housing .callout[data-id="${P.high.id}"]`);
      if (deduce === 'off') assert.equal(await page.locator('.callout').count(), 0, 'no callout with Deduction help off');
      else {
        assert.equal(await call.count(), 1);
        assert.ok((await call.textContent()).length > 0);
        assert.equal(await call.evaluate(el => getComputedStyle(el).pointerEvents), 'none', 'it never takes a click');
        await call.waitFor({ state: 'detached', timeout: 5000 });
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
});

test('the chosen soldier’s plates never cover it or its rank’s plaque, at any size; on a narrow board no word shrinks below the type', async t => {
  // Review (7 Dec 2026): the plates stood inside the bottom of the chosen square, over its rank's plaque (and on a phone
  // over all but its hat), and "free" was set at 9px there.
  const browser = await launch(t);
  if (!browser) return;
  try {
    for (const [viewport, mobile] of [[{ width: 1280, height: 800 }, false], [{ width: 390, height: 844 }, true], [{ width: 768, height: 1024 }, true]]) {
      for (const row of [4, 6]) {
        const run = descentFight();
        sparse(run, [
          ['book', 'player', q => q.type === 'banner', 6, 0],
          ['a', 'player', mover(q => q.type === 'major'), row, 3],
          ['b', 'player', mover(q => q.type === 'sapper'), row, 2],
          ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
          ['hidden', 'enemy', mover(), row - 1, 3],
        ]);
        const page = await browser.newPage(Object.assign({ viewport, reducedMotion: 'reduce' }, mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : {}));
        const { errors } = await open(browser, run, { deduce: 'odds' }, page);
        await ready(page);
        await cell(page, row, 3).dispatchEvent('click');
        await page.locator('.ctx-acts').waitFor();
        const m = await page.evaluate(([r, c]) => {
          const R = el => el.getBoundingClientRect();
          const sq = R(document.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`)), pl = R(document.querySelector('.ctx-acts'));
          const small = [...document.querySelectorAll('.ctx-acts *')].filter(el => el.offsetParent && el.textContent.trim() && !el.children.length && parseFloat(getComputedStyle(el).fontSize) < 10).map(el => el.textContent);
          return { sq: [sq.top, sq.bottom], pl: [pl.top, pl.bottom], small };
        }, [row, 3]);
        const tag = `${viewport.width}x${viewport.height} row ${row}`;
        if (row === 6) assert.ok(m.pl[1] <= m.sq[0] + 0.5, `${tag}: on the bottom row the plates stand over the square ${JSON.stringify(m)}`);
        else assert.ok(m.pl[0] >= m.sq[1] - 0.5, `${tag}: the plates hang under the square ${JSON.stringify(m)}`);
        assert.deepEqual(m.small, [], `${tag}: no word under 10px`);
        assert.deepEqual(errors, []);
        await page.close();
      }
    }
  } finally { await browser.close(); }
});

test('the chosen soldier’s own actions sit under it, with their keys, uses and whether they take the turn', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const run = descentFight();
    sparse(run, [
      ['book', 'player', q => q.type === 'banner', 6, 0],
      ['a', 'player', mover(q => q.type === 'major'), 4, 3],
      ['b', 'player', mover(q => q.type === 'sapper'), 4, 2],
      ['lone', 'player', mover(q => q.type === 'runner'), 6, 6],
      ['theirBook', 'enemy', q => q.type === 'banner', 0, 6],
      ['hidden', 'enemy', mover(), 3, 3],
    ]);
    run.fight.game.mods.player.soundingCane = 1; run.fight.game.uses.player.probe = 1;
    const { page, errors } = await open(browser, run);
    await ready(page);
    const board = await page.locator('.board').boundingBox();
    await cell(page, 4, 3).click();
    const ctx = page.locator('.ctx-acts');
    assert.equal(await ctx.count(), 1);
    const probe = ctx.locator('[data-act="pair"][data-id="probe"]'), swap = ctx.locator('[data-act="pair"][data-id="swap"]');
    assert.equal(await probe.getAttribute('data-key'), 'O');
    assert.equal(await swap.getAttribute('data-key'), 'C');
    assert.match(await probe.getAttribute('aria-label'), /Probe, 1 use left, free/);
    assert.match(await swap.getAttribute('aria-label'), /takes one of your two actions/);
    assert.equal(await probe.locator('.ctx-t.free').count(), 1);
    assert.equal(await swap.locator('.ctx-t.turn').count(), 1);
    // The board keeps its size, and the main buttons keep their keys.
    assert.deepEqual(await page.locator('.board').boundingBox(), board);
    assert.equal(await page.locator('.fight-acts [data-act="pair"][data-id="probe"]').getAttribute('data-key'), 'O');
    // Its button is the action with this soldier chosen: the probe's pick starts from it.
    await probe.click();
    assert.ok(await cell(page, 3, 3).evaluate(el => el.classList.contains('can-attack')), 'the horror beside it is lit');
    assert.equal(await page.locator('.ctx-acts').count(), 0, 'gone while a pick is open');
    await cell(page, 3, 3).click();
    assert.equal((await saved(page)).uses.player.probe, 0);
    // A soldier with nothing of its own to do shows nothing.
    await cell(page, 6, 6).click();
    assert.equal(await page.locator('.ctx-acts').count(), 0);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('placement: click one then another to swap, the last setup on this board, Quick start, and a seeded quick shuffle', async t => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // Two descents whose first fights are on the same board.
    const first = descentFight({ host: false });
    let other = null;
    for (let seed = 300; seed < 600 && !other; seed++) {
      const r = Run.newRun({ seed, start: 'grandarmy' });
      Run.addUnit(r, 'runner');
      const node = r.map.rows[0][0];
      node.kind = 'fight';
      Run.enterNode(r, node.id);
      Run.lockLineup(r);
      if (!r.fight.condition && r.fight.board === first.fight.board && r.fight.lineup.length > first.fight.lineup.length) other = r;
    }
    assert.ok(other, 'a second descent on the same board, with one more piece');
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await open(browser, first, {}, page);
    await page.locator('[data-act="start"]').waitFor();
    assert.equal(await page.locator('[data-act="formation"]').count(), 0, 'nothing remembered yet');
    // Click one placed piece, then another: they trade squares.
    const g0 = await saved(page);
    const [x, y] = g0.pieces.filter(p => p.owner === 'player' && p.type !== 'banner').sort((p, q) => rank(q) - rank(p) || p.c - q.c);
    await cell(page, x.r, x.c).click();
    await cell(page, y.r, y.c).click();
    const g1 = await saved(page);
    const unitAt = (g, unit) => { const p = g.pieces.find(q => q.unit === unit); return [p.r, p.c]; };
    assert.deepEqual(unitAt(g1, x.unit), [y.r, y.c]);
    assert.deepEqual(unitAt(g1, y.unit), [x.r, x.c]);
    // Start: the setup is remembered for this expedition on this board.
    await page.keyboard.press('F');
    assert.equal((await saved(page)).phase, 'battle');
    const form = await page.evaluate(b => JSON.parse(localStorage.getItem('facedown.formations')).grandarmy[b], first.fight.board);
    assert.ok(form && form.at.length === g1.pieces.filter(p => p.owner === 'player' && p.alive).length);

    // The second descent on the same board: Last setup (Y) puts each kind back on its square; the new runner takes a
    // free one.
    await open(browser, other, {}, page);
    await page.locator('[data-act="start"]').waitFor();
    const button = page.locator('[data-act="formation"]');
    assert.equal(await button.getAttribute('data-key'), 'Y');
    assert.equal(await page.locator('[data-act="quickstart"]').getAttribute('data-key'), 'Q');
    await page.keyboard.press('Y');
    const g2 = await saved(page);
    assert.equal(g2.phase, 'deploy');
    const mine = g2.pieces.filter(p => p.owner === 'player' && p.alive);
    // Kind by kind: as many of each kind stand on that kind's remembered squares as both armies have.
    for (const type of new Set(form.at.map(e => e.t))) {
      const squares = form.at.filter(e => e.t === type);
      const have = mine.filter(p => p.type === type).length;
      const on = squares.filter(e => mine.some(p => p.type === type && p.r === e.r && p.c === e.c)).length;
      assert.equal(on, Math.min(have, squares.length), type);
    }
    const spots = new Set(mine.map(p => p.r + ',' + p.c));
    assert.equal(spots.size, mine.length, 'one piece a square');
    assert.ok(mine.every(p => p.r >= g2.rows - g2.deployRows), 'all on your rows');
    assert.equal(await page.locator('[data-act="formation"]').count(), 0, 'it stands so now');
    // Shuffle, then Quick start: the last setup again, and the fight begins in one press.
    await page.keyboard.press('R');
    assert.equal(await page.locator('[data-act="quickstart"]').count(), 1);
    await page.locator('[data-act="quickstart"]').click();
    const g3 = await saved(page);
    assert.equal(g3.phase, 'battle');
    for (const p of g3.pieces.filter(q => q.owner === 'player' && q.alive)) {
      const was = g2.pieces.find(q => q.unit === p.unit);
      assert.ok(was && g3.pieces.filter(q => q.owner === 'player').some(q => q.type === was.type && q.r === was.r && q.c === was.c), `a ${p.type} stands where the last setup put its kind`);
    }
    assert.deepEqual(errors, []);
    await page.close();

    // A quick fight's shuffle draws from the fight's seed, not Math.random: the same seed, the same arrangement.
    const quick = Run.quickFight('skirmish', 12345);
    const g = quick.fight.game, f = quick.fight;
    const expected = Run.playerSetup(quick, g, Engine.makeRng(Engine.hashOf(f.seed, 'shuffle', 1))).map(e => `${e.type}@${e.r},${e.c}`).sort();
    const qp = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
    const qerr = [];
    qp.on('pageerror', e => qerr.push(e.message));
    await qp.addInitScript(r => {
      window.claude = { hot: { data: { run: r, page: 'run' }, snapshot(fn) { window.__snap = fn; } } };
      localStorage.setItem('facedown.settings', JSON.stringify({ v: 2, anim: 'off', sound: false }));
    }, quick);
    await qp.goto(GAME_URL);
    await qp.locator('[data-act="shuffle"]').waitFor();
    const calls = await qp.evaluate(() => {
      let n = 0;
      const real = Math.random;
      Math.random = () => { n++; return real(); };
      try { document.querySelector('[data-act="shuffle"]').click(); } finally { Math.random = real; }
      return n;
    });
    assert.equal(calls, 0, 'the shuffle drew nothing from Math.random');
    const now = await qp.evaluate(() => window.__snap().run.fight.game.pieces.filter(p => p.owner === 'player').map(p => `${p.type}@${p.r},${p.c}`).sort());
    assert.deepEqual(now, expected);
    assert.deepEqual(qerr, []);
  } finally { await browser.close(); }
});
