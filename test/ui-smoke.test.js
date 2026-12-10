'use strict';
/* A browser smoke test of the fight screen with each action relic held (the stacking pass's review: the coach's
 * left-over tip() calls threw on the deploy and battle screens). Each run enters a Floor III fight, locks the lineup,
 * opens the deploy screen, starts the fight and checks the page threw nothing and the fight is in battle. The Hand
 * Mirror held twice, or once under the Twin Glass, must show the Eyes switch (E). Skipped where Playwright or its
 * Chromium is not installed (it is in Claude Code cloud sessions; GitHub's runner has neither). */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('node:url');
const Run = require('../js/run.js');

let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { chromium = null; }

const GAME_URL = process.env.STRATEGO_TEST_URL || pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
/* The repository over http, on a free port of this machine, for a test that needs what only http gives (the horrors'
 * worker: a page from file:// thinks on the page). STRATEGO_TEST_URL, when set, is used as it is. Close it after. */
function serveRepo() {
  const http = require('http'), fs = require('fs');
  const root = path.join(__dirname, '..');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };
  const server = http.createServer((req, res) => {
    const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', () => ok(server)); });
}
async function httpUrl() {
  if (process.env.STRATEGO_TEST_URL) return { url: process.env.STRATEGO_TEST_URL, close: async () => {} };
  const server = await serveRepo();
  return { url: `http://127.0.0.1:${server.address().port}/index.html`, close: () => new Promise(ok => { server.closeAllConnections?.(); server.close(() => ok()); }) };
}
const C = require('../js/content.js');
const FACTION_ACTIONS = {
  grandarmy: { deploy: { order: 'orders' }, battle: { forward: 'forward', steel: 'steel' } },
  dig: { deploy: { laymode: 'lay' }, battle: { 'sig:demolish': 'demolish', 'sig:shaft': 'shaft' } },
  burglars: { battle: { sleight: 'sleight', 'sig:jemmy': 'jemmy' } },
  order: { battle: { raise: 'raise', 'sig:hymn': 'hymn' } },
  kennel: { battle: { 'sig:whistle': 'whistle' } },
  asylum: { battle: { 'sig:restraint': 'restraint' } },
  works: { battle: { 'sig:overhaul': 'overhaul' } },
  watch: { battle: { 'sig:drawWire': 'drawWire', 'lay-trap': 'layLine' } },
};
test('faction actions each have their own valid sprite', () => {
  const { FD } = require('../js/art-icons.js');
  const drawings = new Set();
  for (const phases of Object.values(FACTION_ACTIONS)) {
    for (const actions of Object.values(phases)) {
      for (const rule of Object.values(actions)) {
        const icon = C.RULE_ICON[rule];
        const entry = FD.SpriteData[icon];
        assert.ok(entry, `${rule}: registered sprite`);
        assert.equal(entry.rows.length, entry.h, icon);
        assert.ok(entry.rows.every(row => row.length === entry.w && [...row].every(ch => ch === '.' || entry.pal[ch])), icon);
        const drawing = entry.rows.join('');
        assert.ok(!drawings.has(drawing), `${rule}: distinct drawing`);
        drawings.add(drawing);
      }
    }
  }
});

async function checkFactionActions(page, actions) {
  for (const [key, rule] of Object.entries(actions || {})) {
    const [act, id] = key.split(':');
    const button = `.fight-acts [data-act="${act}"]${id ? `[data-id="${id}"]` : ''}`;
    const url = await page.evaluate(icon => FD.Sprites.url(icon), C.RULE_ICON[rule]);
    assert.ok(url, `${rule}: renders a sprite`);
    assert.equal(await page.locator(button + ' > img.spr').getAttribute('src'), url, `${rule}: action displays its own art`);
  }
}

test('the menu music plays at half its old volume on the title and the expedition picker, and stops when a descent begins', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // Keep each Audio the page makes, to read whether it plays.
    await page.addInitScript(() => {
      const Made = window.Audio;
      window.__tracks = [];
      window.Audio = function (src) { const a = new Made(src); window.__tracks.push(a); return a; };
    });
    await page.goto(GAME_URL);
    const music = () => page.evaluate(() => {
      const a = window.__tracks.find(x => /the-door-that-should-not-open/.test(x.src));
      return { on: FD.Audio.menuOn, playing: !!a && !a.paused, volume: a ? a.volume : null, at: a ? a.currentTime : null, tracks: window.__tracks.length };
    });
    const playing = () => page.waitForFunction(() => window.__tracks.some(a => !a.paused && a.currentTime > 0));
    await page.locator('[data-act="howto"]').first().click();   // the first gesture starts it, on a dialog over the title
    await playing();
    let m = await music();
    assert.equal(m.on, true);
    assert.equal(m.volume, 0.14, 'half the old 0.28');
    await page.keyboard.press('Escape');
    await page.locator('[data-act="starts"]').click();
    await page.locator('#expedition-name').waitFor();
    m = await music();
    assert.deepEqual([m.on, m.playing, m.tracks], [true, true, 1], 'the same loop plays on in the expedition picker');
    const before = m.at;
    await page.locator('[data-act="title"]').first().click();   // back to the title: still the same loop, not restarted
    await page.locator('[data-act="starts"]').waitFor();
    m = await music();
    assert.ok(m.playing && m.at >= before, `it plays on (${before} then ${m.at})`);
    await page.locator('[data-act="starts"]').click();
    await page.locator('[data-act="begin"]').click();
    await page.waitForFunction(() => !!localStorage.getItem('facedown.run'));
    m = await music();
    assert.deepEqual([m.on, m.playing, m.at], [false, false, 0], 'entering an expedition stops it and rewinds it');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('the expedition wheel keeps all expeditions open, details and navigation usable on desktop and touch', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(GAME_URL);
    await page.locator('[data-act="starts"]').click();
    const name = page.locator('#expedition-name');
    const setOut = page.locator('[data-act="begin"]');
    assert.equal(await name.textContent(), C.STARTS.grandarmy.name);
    assert.equal(await page.locator('.wheel-card .wheel-figure').count(), 3);
    const roll = await page.locator('.expedition-select').evaluate(async picker => {
      await Promise.allSettled(picker.getAnimations().map(animation => animation.finished));
      const scenery = picker.querySelector('.wheel-scenery');
      const next = picker.querySelector('.wheel-arrow[data-id="1"]');
      const stops = picker.querySelectorAll('.wheel-stop');
      const top = next.getBoundingClientRect().top;
      let drift = 0, leaving = 0;
      next.focus();
      for (let i = 0; i < stops.length; i++) {
        next.click();
        drift = Math.max(drift, Math.abs(top - next.getBoundingClientRect().top));
        leaving = Math.max(leaving, picker.querySelectorAll('.wheel-leaving').length);
      }
      return { sceneryKept: scenery.isConnected, focusKept: document.activeElement === next, drift, leaving };
    });
    assert.deepEqual(roll, { sceneryKept: true, focusKept: true, drift: 0, leaving: 1 });
    assert.equal(await name.textContent(), C.STARTS.grandarmy.name);
    const scenery = page.locator('.wheel-stage');
    const bounds = await scenery.boundingBox();
    const x1 = bounds.x + bounds.width / 2, y1 = bounds.y + bounds.height / 2;
    await page.mouse.move(x1, y1);
    await page.mouse.down();
    await page.mouse.move(x1 - 24, y1, { steps: 3 });
    await scenery.locator('.wheel-drag-preview').waitFor();
    assert.equal(await name.textContent(), C.STARTS.grandarmy.name);
    assert.match(await scenery.locator('.wheel-figures:not(.wheel-drag-preview)').evaluate(el => el.style.transform), /translateX\(-24px\)/);
    await page.mouse.move(x1 - 3, y1);
    await page.mouse.up();
    await scenery.locator('.wheel-drag-preview').waitFor({ state: 'detached' });
    assert.equal(await name.textContent(), C.STARTS.grandarmy.name);
    await page.mouse.move(x1, y1);
    await page.mouse.down();
    await page.mouse.move(x1 - 105, y1, { steps: 4 });
    await page.mouse.up();
    await page.getByRole('heading', { name: C.STARTS.dig.name }).waitFor();
    await page.keyboard.press('ArrowLeft');
    assert.equal(await name.textContent(), C.STARTS.grandarmy.name);
    await name.focus();
    await page.keyboard.press('ArrowLeft');
    assert.equal(await name.textContent(), C.STARTS.watch.name);
    assert.equal(await page.locator('.wheel-lock').count(), 0);
    assert.ok(await setOut.isEnabled(), 'Watch is open even on a fresh save');
    await page.keyboard.press('I');
    const modal = page.getByRole('dialog', { name: C.STARTS.watch.name });
    assert.ok(await modal.isVisible());
    assert.ok(await page.locator('#screen').evaluate(el => el.inert));
    assert.equal(await modal.locator('.expedition-roster li').count(), C.STARTS.watch.units.length);
    assert.equal(await modal.locator('.expedition-roster [aria-label="Bell Snare"]').count(), 1);
    assert.equal(await modal.locator('.expedition-roster [aria-label="Drop Grate"]').count(), 1);
    assert.match(await modal.textContent(), /Draw the Wire/);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator(':focus').getAttribute('data-act'), 'expedition-details');
    await page.locator('.wheel-preview').last().click();
    assert.equal(await name.textContent(), C.STARTS.grandarmy.name);
    await page.keyboard.press('D');
    assert.equal(await name.textContent(), C.STARTS.dig.name);
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')).startId), 'dig');
    assert.deepEqual(errors, []);

    const phone = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
    await phone.addInitScript(() => localStorage.setItem('facedown.meta', JSON.stringify({ bestAct: 6, wins: 1, depth: 2 })));
    await phone.goto(GAME_URL);
    await phone.locator('[data-act="starts"]').tap();
    const wheel = phone.locator('.wheel');
    assert.equal(await phone.locator('.wheel-preview').first().isVisible(), false);
    assert.ok(await wheel.evaluate(el => el.scrollWidth <= el.clientWidth));
    await phone.getByRole('button', { name: C.STARTS.watch.name }).tap();
    await phone.getByRole('heading', { name: C.STARTS.watch.name }).waitFor();
    await phone.locator('[data-act="begin"]').tap();
    const sheet = phone.getByRole('dialog');
    await sheet.waitFor();
    await sheet.locator('[data-act="terror-pick"][data-id="1"]').tap();
    await sheet.locator('[data-act="terror-go"]').tap();
    const run = await phone.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')));
    assert.equal(run.startId, 'watch');
    assert.equal(run.terror, 1);
    assert.equal(run.depth, undefined);
    // Exercise a real touch drag after the touch buttons, in a fresh picker.
    await phone.reload();
    await phone.locator('[data-act="starts"]').tap();
    await wheel.locator('.wheel-stage').scrollIntoViewIfNeeded();
    const stage = await wheel.locator('.wheel-stage').boundingBox();
    const touch = await phone.context().newCDPSession(phone);
    const y = Math.round(stage.y + stage.height / 2), x = Math.round(stage.x + stage.width * .75);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (const dx of [18, 55, 110]) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - dx, y }] });
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await phone.getByRole('heading', { name: C.STARTS.dig.name }).waitFor();
    assert.equal(await phone.locator('.wheel-figures .spr').first().evaluate(el => getComputedStyle(el).animationName), 'none');
  } finally { await browser.close(); }
});

test('every fight opens in Arrange and combat starts from the arranged board', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(GAME_URL);
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')));
    const arrange = async () => {
      await page.locator('[data-act="start"]').waitFor();
      assert.equal(await page.locator('.fight-id .st').textContent(), 'Arrange');
    };
    for (const kind of ['fight', 'elite', 'boss']) {
      const run = Run.newRun({ seed: 11, start: 'grandarmy' });
      Run.addUnit(run, 'runner');
      const node = run.map.rows[0][0];
      node.kind = kind;
      await page.evaluate(r => localStorage.setItem('facedown.run', JSON.stringify(r)), run);
      await page.reload();
      await page.locator('[data-act="continue"]').click();
      await page.locator(`[data-act="node"][data-id="${node.id}"]`).click();
      await arrange();
      const before = (await saved()).fight;
      assert.equal(before.kind, kind);
      assert.equal(before.game.phase, 'deploy');
      assert.ok(before.game.pieces.length);
      assert.equal(await page.locator('[data-act="go"], [data-act="lock"], [data-act="edit-lineup"], .hud [role="tablist"]').count(), 0);

      if (kind === 'fight') {
        const own = before.game.pieces.filter(p => p.owner === 'player').slice(0, 2);
        for (const p of own) await page.locator(`.cell[data-r="${p.r}"][data-c="${p.c}"]`).click();
        const moved = (await saved()).fight.game;
        const square = (game, unit) => game.pieces.filter(p => p.unit === unit).map(p => [p.r, p.c])[0];
        assert.deepEqual(square(moved, own[0].unit), [own[1].r, own[1].c]);
        const direct = before.lineup.find(uid => !own.some(p => p.unit === uid));
        await page.locator(`[data-act="arrange-unit"][data-id="${direct}"]`).click();
        await arrange();
        assert.ok(!(await saved()).fight.lineup.includes(direct));
        await page.locator(`.lu-bench [data-act="arrange-unit"][data-id="${direct}"]`).click();
        await arrange();
        assert.ok((await saved()).fight.lineup.includes(direct));
        assert.deepEqual(square((await saved()).fight.game, own[0].unit), square(moved, own[0].unit));
        const changed = direct;
        await page.locator(`[data-act="arrange-unit"][data-id="${changed}"]`).click();
        await arrange();
        const edited = (await saved()).fight;
        assert.equal(edited.lineup.includes(changed), false);
        assert.deepEqual(square(edited.game, own[0].unit), square(moved, own[0].unit));
        await page.locator('[data-act="lineup-save"]').click();
        await page.locator(`.lu-bench [data-act="arrange-unit"][data-id="${changed}"]`).click();
        await page.locator('[data-act="lineup-switch"]').click();
        await arrange();
        assert.deepEqual((await saved()).fight.lineup, edited.lineup);
        assert.equal((await saved()).fight.stage, undefined);
        await page.reload();
        await page.locator('[data-act="continue"]').click();
        await arrange();
        assert.deepEqual(square((await saved()).fight.game, own[0].unit), square(moved, own[0].unit));
      }
      await page.keyboard.press('F');
      assert.equal((await saved()).fight.game.phase, 'battle');
      const kept = await page.evaluate(() => {
        const board = document.querySelector('.board');
        const cell = board.querySelector('.cell');
        const lamp = board.querySelector('canvas.lamp');
        const pressed = key => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        pressed('ArrowRight');
        pressed('n');
        return { board: board.isConnected, cell: cell.isConnected, lamp: lamp.isConnected, cursor: !!board.querySelector('.kbd-cursor') };
      });
      assert.deepEqual(kept, { board: true, cell: true, lamp: true, cursor: true });
    }
    await page.reload();
    await page.locator('[data-act="quick"]').click();
    await arrange();
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

function fightRun(relics, ready = () => true) {
  for (let seed = 2; seed < 60; seed++) {
    const run = Run.newRun({ seed, start: 'grandarmy' });
    run.act = 3; run.newFloor = false;
    if (relics.includes('deep_recon')) Run.addUnit(run, 'sapper');
    for (const id of relics) Run.giveRelic(run, id);
    run.map.rows[0][0].kind = 'fight';
    Run.enterNode(run, run.map.rows[0][0].id);
    Run.lockLineup(run);
    if ((run.fight.game.eyes || []).length && ready(run.fight.game)) return run;
  }
  throw new Error('no Floor III fight with an Eye');
}

test('a short desktop window keeps the board and its details separate, and restores keyboard focus', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const page = await browser.newPage({ viewport: { width: 911, height: 512 }, reducedMotion: 'reduce' });
    const run = fightRun([]);
    Run.beginFight(run);
    await page.addInitScript(saved => localStorage.setItem('facedown.run', JSON.stringify(saved)), run);
    await page.goto(GAME_URL);
    await page.locator('[data-act="continue"]').click();
    const board = page.getByRole('grid', { name: 'Battle board' });
    await board.locator('.cell:has(.piece.you)').first().hover();
    const tip = page.locator('#tooltip');
    await tip.waitFor();
    const field = await board.boundingBox(), card = await tip.boundingBox();
    assert.ok(field.height >= 300 && field.y + field.height <= 512);
    assert.ok(card.x + card.width <= field.x || card.x >= field.x + field.width);
    assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight));

    await page.keyboard.press('ArrowLeft');
    const active = await board.getAttribute('aria-activedescendant');
    assert.ok(active);
    const focused = () => board.evaluate(el => document.activeElement === el);
    assert.ok(await focused());
    await page.keyboard.press('t');
    const rules = page.getByRole('dialog', { name: 'Rules in force' });
    assert.ok(await rules.evaluate(el => el.contains(document.activeElement)));
    await page.keyboard.press('Tab');
    assert.equal(await page.locator(':focus').getAttribute('data-act'), 'close');
    await page.keyboard.press('Escape');
    assert.ok(await focused());
    assert.equal(await board.getAttribute('aria-activedescendant'), active);

    await page.keyboard.press('p');
    assert.ok(await page.locator('.army-top h2').evaluate(el => document.activeElement === el));
    await page.keyboard.press('Escape');
    assert.ok(await focused());
    assert.equal(await board.getAttribute('aria-activedescendant'), active);
  } finally { await browser.close(); }
});

test('a relic-heavy boss fight keeps ready actions close and the rest in an accessible drawer', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const run = Run.newRun({ seed: 11, start: 'grandarmy' });
    Run.addUnit(run, 'sapper');
    run.act = 3;
    run.bosses[3] = 'follower';
    run.ordeals[3] = { id: 'lookingGlass', second: null, boss: 'follower' };
    run.map = Run.generateMap(run);
    const room = run.map.rows[0][0];
    room.kind = 'boss';
    room.boss = Run.bossOf(run, run.act);
    for (const id of ['deep_recon', 'scout_report', 'turned_eye', 'prodding_rod', 'engineers_kit', 'shell_game']) Run.giveRelic(run, id);
    Run.enterNode(run, room.id);
    Run.lockLineup(run, true);

    for (const touch of [false, true]) {
      const viewport = touch ? { width: 390, height: 844 } : { width: 1366, height: 768 };
      const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(saved => localStorage.setItem('facedown.run', JSON.stringify(saved)), run);
      await page.goto(GAME_URL);
      await page.locator('[data-act="continue"]').click();
      const dock = page.getByRole('region', { name: 'Battle actions' });
      const drawer = page.locator('#fight-action-extra');
      const toggle = dock.locator('[data-act="fight-actions"]');
      const eyes = dock.locator('[data-act="eyes"]');
      assert.ok(await dock.locator('[data-act="start"]').isVisible());
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      assert.ok(await eyes.isHidden());
      const eyesBefore = await eyes.getAttribute('aria-pressed');
      await page.keyboard.press('e');
      assert.notEqual(await eyes.getAttribute('aria-pressed'), eyesBefore);
      assert.ok(await drawer.isHidden());
      await dock.locator('[data-act="start"]').click();

      const survey = dock.locator('[data-act="survey"]');
      const fortify = dock.locator('[data-act="fortify"]');
      assert.equal(await dock.locator('.fight-action-main button:visible').count(), 2);
      assert.ok(await dock.locator('[data-act="steel"]').isVisible());
      assert.ok(await survey.isHidden());
      assert.equal(await survey.getAttribute('data-key'), 'Y');
      await page.keyboard.press('y');
      assert.ok(await survey.isVisible());
      assert.equal(await survey.getAttribute('aria-pressed'), 'true');
      assert.ok(await drawer.isHidden());

      await (touch ? toggle.tap() : toggle.click());
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
      assert.ok(await fortify.isVisible());
      assert.ok(await drawer.getByRole('group', { name: 'Unavailable' }).isVisible());
      await (touch ? fortify.tap() : fortify.click());
      assert.equal(await fortify.getAttribute('aria-pressed'), 'true');
      assert.ok(await fortify.isVisible());
      assert.ok(await drawer.isHidden());
      await toggle.click();
      await page.keyboard.press('Escape');
      assert.ok(await drawer.isHidden());
      assert.equal(await page.locator(':focus').getAttribute('data-act'), 'fight-actions');

      await dock.locator('[data-act="rulesin"]').click();
      const rules = page.getByRole('dialog', { name: 'Rules in force' });
      assert.match(await rules.textContent(), /The Looking-Glass/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
});

test('battle HUD lists individual relics and phone ranks without disclosing unfound squares', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const Engine = require('../js/engine.js');
    const run = fightRun(['salt_circle', 'salt_circle', 'twin_glass', 'deep_recon', 'engineers_kit'], g => g.armies.enemy.runner > 1);
    Run.beginFight(run);
    const g = run.fight.game;
    const runner = g.pieces.find(p => p.owner === 'enemy' && p.type === 'runner');
    const runners = g.pieces.filter(p => p.owner === 'enemy' && p.type === runner.type && p.alive);
    assert.ok(runners.length > 1);
    for (const p of runners) p.revealed = p === runner;
    const found = Engine.squareName(g, runner.r, runner.c);
    const reportLine = 'Your courier reached the far side. The horrors saw the move, and the runner is still standing on the farthest square.';
    run.fight.report = { head: 'This move', items: [{ text: reportLine, cls: 'good' }] };

    for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }, { width: 360, height: 780 }]) {
      const touch = viewport.width < 700;
      const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(saved => localStorage.setItem('facedown.run', JSON.stringify(saved)), run);
      await page.goto(GAME_URL);
      await page.locator('[data-act="continue"]').click();

      const arsenal = page.locator('.hud [data-act="relic"][data-id="salt_circle"]');
      const rank = page.locator('.foe-compact [data-id="runner"]');
      assert.equal(await page.locator('.hud [data-act="relic"]').count(), new Set(run.relics).size);
      assert.equal(await page.locator('.hud [data-act="battle-relics"]').count(), 0);
      assert.ok(await page.locator('.hud #sanbar').isVisible());
      assert.ok(await page.locator('.hud [data-tip="say:silver"]').isVisible());
      assert.ok(await page.locator('.fight-id .tc').isVisible());
      assert.equal(await page.locator('.foe-full .pc:visible').count() > 0, !touch);
      assert.equal(await rank.isVisible(), touch);
      const reportButton = page.getByRole('button', { name: 'Show full move report' });
      if (touch) await reportButton.tap();
      else await page.keyboard.press('l');
      assert.equal(await page.locator('#tooltip .rep-list li').innerText(), reportLine);
      if (touch) await reportButton.tap();
      else await page.keyboard.press('l');
      assert.equal(await page.locator('#tooltip').isVisible(), false);
      if (touch) {
        const hud = await page.locator('.hud').evaluate(el => {
          const bounds = s => el.querySelector(s).getBoundingClientRect();
          const view = bounds('.battle-view-tools'), relics = bounds('.relics'), menu = bounds('.menu');
          const floor = bounds('.act'), stats = bounds('.stats');
          return { separated: view.right <= menu.left && floor.right <= stats.left,
            relicInStats: el.querySelector('.stats .relics') !== null && relics.bottom <= stats.bottom,
            besideSilver: el.querySelector('[data-tip="say:silver"]').nextElementSibling === el.querySelector('.relics'),
            statsShareRow: bounds('#sanbar').top === bounds('[data-tip="say:silver"]').top };
        });
        assert.deepEqual(hud, { separated: true, relicInStats: true, besideSilver: true, statsShareRow: true });

        assert.equal(await rank.locator('.foe-rank-count').innerText(), String(runners.length));
        await rank.tap();
        const rankDialog = page.locator('#modal [role="dialog"]');
        const known = rankDialog.locator('.foe-found > summary');
        assert.deepEqual(await known.allTextContents(), [found]);
        await known.tap();
        assert.ok(await rankDialog.locator('.foe-found[open] .tip-head').isVisible());
        assert.match(await rankDialog.textContent(), new RegExp(`${runners.length - 1} unfound`));
        await page.keyboard.press('Escape');
        assert.ok(await rank.evaluate(el => el === document.activeElement));
      }

      await (touch ? arsenal.tap() : arsenal.click());
      const relicDialog = page.getByRole('dialog', { name: 'Salt Circle' });
      assert.match(await relicDialog.textContent(), /Held 2.*counts as 4/);
      assert.ok(await page.locator('#screen').evaluate(el => el.inert));
      await page.keyboard.press('Escape');
      assert.ok(await arsenal.evaluate(el => el === document.activeElement));

      const report = await page.locator('.report .rep-text').textContent();
      await page.keyboard.press('j');
      const fortify = page.locator('.fight-action-main [data-act="fortify"]');
      assert.equal(await fortify.getAttribute('aria-describedby'), 'target-fortify');
      assert.match(await page.locator('#target-fortify').textContent(), /Choose.*(lit square|3)/);
      assert.equal(await page.locator('.report .rep-text').textContent(), report);
      assert.equal(await page.locator('.report .action-prompt').count(), 0);
      await page.keyboard.press('y');
      assert.match(await page.locator('#target-survey').textContent(), /Choose a highlighted 3/);
      assert.equal(await page.locator('#target-fortify').count(), 0);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#target-survey').count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
});

test('spoils show the resulting relic stack and return focus to a reachable room', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    const run = Run.newRun({ seed: 8, start: 'grandarmy' });
    const entrance = run.map.rows[0][0];
    Run.enterNode(run, entrance.id);
    Run.giveRelic(run, 'salt_circle');
    Run.giveRelic(run, 'twin_glass');
    run.fight = null;
    run.screen = 'reward';
    run.pending = { options: [{ kind: 'relic', id: 'salt_circle' }] };
    await page.addInitScript(saved => localStorage.setItem('facedown.run', JSON.stringify(saved)), run);
    await page.goto(GAME_URL);
    await page.locator('[data-act="continue"]').click();

    const offer = page.getByRole('button', { name: 'Take Salt Circle', exact: true });
    assert.ok(await offer.evaluate(el => el === document.activeElement));
    assert.match(await page.locator('.offer-stack').innerText(), /Copies 1 → 2 · Effective copies 2 → 4/);
    await page.keyboard.press('1');
    const paths = JSON.parse(await page.locator('.map canvas.paths').getAttribute('data-paths'));
    assert.equal(paths.filter(path => path[4] === 'done').length, 1);
    assert.equal(paths.filter(path => path[4] === 'open').length, entrance.links.length);
    assert.equal(await page.locator('.map [aria-current="location"]').count(), 1);
    assert.equal(await page.locator('.map + .legend').count(), 0);
    assert.ok(entrance.links.includes(await page.locator('.map :focus').getAttribute('data-id')));
    const relics = await page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')).relics);
    assert.equal(C.relicCount(relics, 'salt_circle'), 2);
  } finally { await browser.close(); }
});

test('a long quiet move starts with the existing sprite and saves the move before the full redraw', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  // Over http, so the worker leg below has a worker to block (from file:// the page never asks for one).
  const served = await httpUrl();
  try {
    const Engine = require('../js/engine.js');
    // The long move's fight. The classic rules (run.combat {}): one move a turn, so the move hands the turn over and the
    // fast path runs; the combat rules' leg is below.
    const longRun = combat => {
      const run = Run.newRun(Object.assign({ seed: 24, start: 'grandarmy' }, combat ? {} : { combat: {} }));
      const entrance = run.map.rows[0][0];
      entrance.kind = 'fight';
      Run.enterNode(run, entrance.id);
      Run.lockLineup(run);
      Run.beginFight(run);
      const g = run.fight.game, runner = g.pieces.find(p => p.owner === 'player' && p.type === 'runner');
      Object.assign(runner, { r: 6, c: 0 });
      for (const p of g.pieces.filter(p => p !== runner && p.c === 0)) {
        const back = p.owner === 'enemy' ? [0, 1, 2] : [7, 6, 5];
        outer: for (const r of back) for (let c = 1; c < g.cols; c++) {
          if (Engine.pieceAt(g, r, c) || Engine.isLake(g, r, c)) continue;
          Object.assign(p, { r, c });
          break outer;
        }
      }
      for (let r = 0; r < g.rows; r++) g.lakeGrid[r * g.cols] = 0;
      assert.ok(Engine.movesFor(g, runner).some(m => m.r === 0 && m.c === 0 && !m.attack));
      return { run, runner };
    };
    const { run, runner } = longRun(false);
    assert.ok(!run.fight.game.mods.player.coord);
    for (const [reducedMotion, blockWorker] of [['no-preference', false], ['reduce', false], ['no-preference', true]]) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      if (blockWorker) await page.route('**/horror-worker.js*', route => route.abort());
      await page.addInitScript(saved => {
        localStorage.setItem('facedown.run', JSON.stringify(saved));
        localStorage.setItem('facedown.settings', JSON.stringify({ v: 2, anim: 'full', sound: false }));
      }, run);
      await page.goto(served.url);
      const blocked = blockWorker && page.waitForEvent('requestfailed', request => request.url().includes('/horror-worker.js'));
      await page.locator('[data-act="continue"]').click();
      await blocked;
      const immediate = await page.evaluate(id => {
        const from = document.querySelector('#square-6-0'), to = document.querySelector('#square-0-0');
        from.click();
        const sprite = from.querySelector('.piece.you');
        to.click();
        const arrived = to.querySelector('.piece.you');
        window.startedSlide = arrived;
        const saved = JSON.parse(localStorage.getItem('facedown.run')).fight.game;
        const piece = saved.pieces.find(p => p.id === id);
        return { reused: sprite === arrived, sliding: arrived?.classList.contains('slide'), r: piece.r, c: piece.c, moves: saved.moves.player };
      }, runner.id);
      const motion = reducedMotion === 'no-preference';
      assert.deepEqual(immediate, { reused: motion, sliding: motion, r: 0, c: 0, moves: 1 });
      if (motion) {
        await page.waitForFunction(() => document.querySelector('#square-0-0').getAttribute('aria-label').includes('your '));
        assert.ok(await page.locator('#square-0-0 .piece.you').evaluate(piece => piece === window.startedSlide));
      }
      await page.waitForFunction(() => {
        const g = JSON.parse(localStorage.getItem('facedown.run')).fight?.game;
        return g?.turn === 'player' && g.moves.enemy >= 1;
      });
      assert.equal(await page.locator('#square-0-0 .piece.you').count(), 1);
      assert.match(await page.locator('#square-0-0').getAttribute('aria-label'), /your /);
      assert.deepEqual(errors, []);
      await page.close();
    }
    // The combat rules (two actions a turn): the long move is saved at once and slides, and the turn stays yours, with
    // the runner marked as having acted; End turn (F) then hands it over.
    {
      const C2 = longRun(true);
      assert.ok(C2.run.fight.game.mods.player.coord);
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(saved => {
        localStorage.setItem('facedown.run', JSON.stringify(saved));
        localStorage.setItem('facedown.settings', JSON.stringify({ v: 2, anim: 'full', sound: false }));
      }, C2.run);
      await page.goto(served.url);
      await page.locator('[data-act="continue"]').click();
      const kept = await page.evaluate(id => {
        document.querySelector('#square-6-0').click();
        document.querySelector('#square-0-0').click();
        const arrived = document.querySelector('#square-0-0 .piece.you');
        const g = JSON.parse(localStorage.getItem('facedown.run')).fight.game, piece = g.pieces.find(p => p.id === id);
        return { sliding: !!arrived?.classList.contains('slide'), r: piece.r, c: piece.c, turn: g.turn, moves: g.moves.player };
      }, C2.runner.id);
      assert.deepEqual(kept, { sliding: true, r: 0, c: 0, turn: 'player', moves: 0 });
      await page.locator('#square-0-0 .acted-mark').waitFor();
      await page.locator('[data-act="action"][data-id="endTurn"]').waitFor();
      await page.keyboard.press('F');
      await page.waitForFunction(() => {
        const g = JSON.parse(localStorage.getItem('facedown.run')).fight?.game;
        return g?.turn === 'player' && g.moves.player === 1 && g.moves.enemy >= 1;
      });
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); await served.close(); }
});

test('a press through an enemy clash selects a friendly piece once the turn returns', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const Engine = require('../js/engine.js');
    const run = Run.newRun({ seed: 24, start: 'grandarmy' });
    Run.addUnit(run, 'seer');
    const entrance = run.map.rows[0][0];
    entrance.kind = 'fight';
    Run.enterNode(run, entrance.id);
    run.fight.host.army = { warlord: 1, banner: 1 };
    Run.lockLineup(run);
    Run.beginFight(run);
    const g = run.fight.game;
    const piece = (owner, type) => g.pieces.find(p => p.owner === owner && p.type === type);
    for (const p of g.pieces) p.alive = false;
    g.lakeGrid.fill(1);
    for (const [p, r, c] of [[piece('enemy', 'warlord'), 2, 0], [piece('player', 'runner'), 3, 0],
      [piece('player', 'seer'), 5, 4], [piece('enemy', 'banner'), 0, g.cols - 1], [piece('player', 'banner'), g.rows - 1, g.cols - 2]]) {
      Object.assign(p, { r, c, alive: true });
      g.lakeGrid[r * g.cols + c] = 0;
    }
    g.lakeGrid[5 * g.cols + 5] = 0;
    g.turn = 'enemy';
    assert.equal(Engine.legalMoves(g, 'enemy').length, 1);
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    await page.addInitScript(saved => {
      localStorage.setItem('facedown.run', JSON.stringify(saved));
      localStorage.setItem('facedown.settings', JSON.stringify({ v: 2, anim: 'full', sound: false }));
    }, run);
    await page.goto(GAME_URL);
    await page.locator('[data-act="continue"]').click();
    const clash = page.locator('[data-clash-scene]').first();
    await clash.waitFor({ state: 'attached' });
    assert.equal(await page.locator('.turn .st').textContent(), 'Their turn', 'their clash plays under their plate');
    const source = page.locator('.cell[data-r="5"][data-c="4"]');
    const box = await source.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await clash.waitFor({ state: 'detached' });
    await page.mouse.up();
    await source.locator('.piece.selected').waitFor();
    assert.equal(await page.locator('.turn .st').getAttribute('data-ready'), 'true');
    assert.match(await page.locator('#fight-status').textContent(), /^Your turn/);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')).fight.game.moves.player), 0);
    await page.locator('.cell.can-move[data-r="5"][data-c="5"]').click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('facedown.run')).fight?.game.moves.player === 1);
  } finally { await browser.close(); }
});

test('a large desktop roster can filter reserves, compare abilities and edit the lineup with stable focus', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const run = Run.newRun({ seed: 24, start: 'grandarmy' });
    run.act = 3;
    run.map = Run.generateMap(run);
    const entrance = run.map.rows[0][0];
    entrance.kind = 'fight';
    for (let i = 0; i < 35; i++) Run.addUnit(run, 'runner');
    Run.enterNode(run, entrance.id);
    Run.lockLineup(run, true);
    const savedLineup = new Set(run.fight.lineup);
    const reserves = run.army.filter(u => !savedLineup.has(u.uid));
    reserves[0].quirks = ['fleet'];
    reserves[1].quirks = ['unshaken'];
    const page = await browser.newPage({ viewport: { width: 1280, height: 680 }, reducedMotion: 'reduce' });
    await page.addInitScript(saved => localStorage.setItem('facedown.run', JSON.stringify(saved)), run);
    await page.goto(GAME_URL);
    await page.locator('[data-act="continue"]').click();
    await page.keyboard.press('ArrowLeft');
    const board = page.getByRole('grid', { name: 'Battle board' });
    const cursor = await board.getAttribute('aria-activedescendant');
    assert.ok(cursor);
    await page.keyboard.press('p');
    await page.getByRole('button', { name: `Reserve ${reserves.length}`, exact: true }).click();
    assert.equal(await page.locator('.army-grid .army-unit').count(), reserves.length);
    await page.getByRole('button', { name: 'Compare pieces' }).click();
    for (const unit of reserves.slice(0, 2)) {
      const row = page.locator(`button[data-unit="${unit.uid}"]`);
      await row.focus();
      await page.keyboard.press('Enter');
      assert.equal(await row.getAttribute('aria-pressed'), 'true');
      assert.ok(await row.evaluate(el => el === document.activeElement));
    }
    const compared = page.locator('.army-compare-unit');
    assert.match(await compared.nth(0).innerText(), /Fleet/);
    assert.match(await compared.nth(1).innerText(), /Unshaken/);
    const fleet = compared.nth(0).locator('[data-ability-name="Fleet"]');
    assert.equal(await fleet.count(), 1);
    assert.ok(await compared.nth(0).locator('.unit-lore').isVisible());
    await fleet.hover();
    assert.equal(await page.locator('#ability-tooltip').innerText(), 'Fleet\n' + C.QUIRKS.fleet.text);
    assert.equal(await compared.count(), 2, 'inspecting an ability does not change the selection');
    // Escape dismisses an open ability card first, and only that (the owner's keyword interactions, 28b8f01, after
    // this test was written): the army view stays. The next Escape goes back to the board.
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('#ability-tooltip').isHidden(), 'Escape dismisses the ability card');
    assert.equal(await compared.count(), 2, 'and leaves the army view as it was');
    // The pointer leaves the ability: when P opens the army view again, the word would come back under a resting
    // pointer and open its card, and the Escape that follows would rightly close the card, not the view.
    await page.mouse.move(1, 1);
    await page.keyboard.press('Escape');
    assert.ok(await board.evaluate(el => el === document.activeElement));
    assert.equal(await board.getAttribute('aria-activedescendant'), cursor);
    await page.keyboard.press('p');
    assert.equal(await page.locator(':focus').getAttribute('data-unit'), reserves[1].uid);
    await page.keyboard.press('Escape');
    const bench = page.locator('.lu-bench [data-act="arrange-unit"]').first();
    await bench.focus();
    const incoming = await bench.getAttribute('data-id');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowUp');
    const outgoing = await page.locator('.lu-chip:focus').getAttribute('data-id');
    assert.ok(savedLineup.has(outgoing));
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('.lu-chip:focus').getAttribute('data-id'), incoming);
    assert.equal(await page.locator(`.lu-bench [data-id="${outgoing}"]`).count(), 1);
    assert.equal(await page.locator('.fight-id .st').textContent(), 'Arrange');
    assert.equal(await page.locator('[data-act="start"]').count(), 1);
    const field = await page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')).fight.lineup);
    assert.ok(field.includes(incoming));
    assert.ok(!field.includes(outgoing));
    await page.locator('[data-act="tab"][data-id="army"]').click();
    assert.match(await page.locator('.army-top').innerText(), /41 owned · began with 6/);
    await page.locator('[data-act="menu"]').click();
    await page.locator('[data-act="abandon"]').click();
    await page.locator('[data-act="abandon-yes"]').click();
    await page.getByRole('heading', { name: 'Lost in the fog' }).waitFor();
    assert.match(await page.locator('#screen').innerText(), /41 owned · began with 6/);
  } finally { await browser.close(); }
});

test('trader prices and shortcuts stay clear after a keyboard purchase', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const run = Run.newRun({ seed: 8, start: 'grandarmy' });
    const entrance = run.map.rows[0][0];
    entrance.kind = 'shop';
    Run.enterNode(run, entrance.id);
    run.silver = 30;
    run.pending.relics = [
      { kind: 'relic', id: 'salt_circle', price: 5 },
      { kind: 'relic', id: 'walking_wards', price: 7 },
      { kind: 'relic', id: 'engineers_kit', price: 29 },
    ];
    await page.addInitScript(saved => localStorage.setItem('facedown.run', JSON.stringify(saved)), run);
    await page.goto(GAME_URL);
    await page.locator('[data-act="continue"]').click();

    const first = page.getByRole('button', { name: 'Buy Salt Circle for 5 silver', exact: true });
    const second = page.getByRole('button', { name: 'Buy The Gull Row Wards for 7 silver', exact: true });
    const third = page.locator('[data-relic="engineers_kit"]');
    assert.equal(await first.getAttribute('data-key'), '1');
    assert.equal(await second.getAttribute('data-key'), '2');
    assert.ok(await third.getByRole('button').isEnabled());
    await page.keyboard.press('1');
    assert.ok(await page.getByRole('button', { name: 'Sold Salt Circle', exact: true }).isDisabled());
    assert.equal(await second.getAttribute('data-key'), '2');
    assert.ok(await second.evaluate(el => document.activeElement === el));
    assert.equal(await third.locator('.full-line').innerText(), 'Need 4 more silver.');
    assert.ok(await third.getByRole('button').isDisabled());
    await page.keyboard.press('1');
    assert.ok(await second.isEnabled());
    await page.keyboard.press('2');
    assert.ok(await page.getByRole('button', { name: 'Sold The Gull Row Wards', exact: true }).isDisabled());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  } finally { await browser.close(); }
});

test('the fight screen renders and starts with every action relic held, and the Eyes switch shows for the Masonry Lens', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const cases = [
      [['prodding_rod'], false], [['scout_report'], false], [['turned_eye'], true], [['engineers_kit'], false],
      [['turned_eye', 'turned_eye'], true], [['turned_eye', 'twin_glass'], true],
      // A save that held the Hand Mirror (merged into the Masonry Lens by the relic audit) holds the Lens, switch and all.
      [['psalm'], true], [['deep_recon'], false],
    ];
    for (const [relics, eyes] of cases) {
      const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      await page.goto(GAME_URL);
      await page.evaluate(r => localStorage.setItem('facedown.run', JSON.stringify(r)), fightRun(relics));
      await page.reload();
      await page.click('[data-act="continue"]');
      await page.waitForSelector('[data-act="start"]', { timeout: 5000 });
      assert.equal(!!(await page.$('[data-act="eyes"]')), eyes, relics.join('+') + ': the Eyes switch');
      await page.click('[data-act="start"]');
      await page.waitForTimeout(300);
      const phase = await page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')).fight.game.phase);
      assert.equal(phase, 'battle', relics.join('+'));
      assert.deepEqual(errs, [], relics.join('+'));
      await page.close();
    }
  } finally { await browser.close(); }
});

test('every expedition’s fight renders and starts with stacked relics and both doublers, its signature on the screen', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    for (const start of Object.keys(C.STARTS).filter(k => C.STARTS[k].signature)) {
      const actions = FACTION_ACTIONS[start === 'library' ? 'grandarmy' : start];
      const run = Run.newRun({ seed: 11, start });
      run.act = 3; run.newFloor = false;
      // (Not the Lantern: Steel, the Grand Army's signature, is never fielded beside it.)
      for (const id of ['psalm', 'psalm', 'deep_recon', 'deep_recon', 'twin_glass', 'copying_press']) Run.giveRelic(run, id);
      run.map.rows[0][0].kind = 'fight';
      Run.enterNode(run, run.map.rows[0][0].id);
      Run.lockLineup(run);
      for (const vp of [{ width: 1400, height: 1000 }, { width: 390, height: 844 }]) {
        const page = await browser.newPage({ viewport: vp });
        const errs = [];
        page.on('pageerror', e => errs.push(e.message));
        page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
        await page.goto(GAME_URL);
        await page.evaluate(r => localStorage.setItem('facedown.run', JSON.stringify(r)), run);
        await page.reload();
        await page.click('[data-act="continue"]');
        await page.waitForSelector('[data-act="start"]', { timeout: 5000 });
        await checkFactionActions(page, actions.deploy);
        await page.click('[data-act="start"]');
        await page.waitForTimeout(250);
        await checkFactionActions(page, actions.battle);
        const sig = C.STARTS[start].signature;
        const shown = await page.$$eval('[data-act]', (els, nm) => els.some(e => (e.textContent || '').indexOf(nm) >= 0), sig.name);
        assert.ok(shown, `${start}: ${sig.name} on the screen`);
        const relics = page.locator('.hud [data-act="relic"]');
        assert.equal(await relics.count(), new Set(run.relics).size, `${start}: individual relic icons`);
        assert.deepEqual(errs, [], `${start} at ${vp.width}`);
        await page.close();
      }
    }
  } finally { await browser.close(); }
});

// The base rules' reward economy (docs/REWARD_ECONOMY.md 1 and 3): a master's reward develops the army (two recruits and
// a training card, no relic), and its relic choice is the screen after it, "It is dead": three relics by the master's
// table. Each holds through a reload; taking a recruit and then a relic ends the floor.
test('a master presents its reward and then its relic choice, three cards each, through a browser reload', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const run = Run.newRun({ seed: 3 });
    Run.setupFight(run, { id: 'test-master', kind: 'boss' });
    Run.lockLineup(run);
    Run.beginFight(run);
    Object.assign(run.fight.game, { phase: 'over', winner: 'player', reason: 'banner' });
    Run.endFight(run);
    // Three relics wait behind the reward; the master's two tactics came at once (docs/ENGINE_REWORK.md 7.2).
    assert.equal(run.pending.spoils.length, 3, 'the relic choice waits behind the reward');
    assert.equal(run.pending.gifted.length, 2);
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await page.goto(GAME_URL);
    await page.evaluate(saved => localStorage.setItem('facedown.run', JSON.stringify(saved)), run);
    await page.reload();
    await page.locator('[data-act="continue"]').click();
    const reward = page.getByRole('heading', { name: 'Master’s reward' });
    if (!(await reward.isVisible())) await page.locator('[data-act="continue-fight"]').click();
    await reward.waitFor();
    const cards = page.locator('.spoils > .cards > article');
    assert.equal(await cards.count(), 3);
    assert.equal(await page.getByRole('button', { name: /^Recruit / }).count(), 2);
    assert.equal(await page.locator('.spoils [data-relic]').count(), 0, 'no relic on the reward itself');
    // The master's two tactics, given at once, under the cards: nothing to press.
    assert.equal(await page.locator('.gifted .tactic-card').count(), 2);
    assert.equal(await page.locator('.gifted button').count(), 0);
    await page.reload();
    await page.locator('[data-act="continue"]').click();
    await reward.waitFor();
    assert.equal(await cards.count(), 3);
    await page.getByRole('button', { name: /^Recruit / }).first().click();
    const spoils = page.getByRole('heading', { name: 'It is dead' });
    await spoils.waitFor();
    assert.equal(await cards.count(), 3, 'three relics');
    assert.equal(await page.locator('.spoils [data-relic] [data-act="reward"]').count(), 3, 'three relics');
    assert.equal(await page.locator('.spoils .ck-tactic, .gifted').count(), 0, 'and no tactic');
    const mid = await page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')));
    assert.equal(mid.act, 1, 'the floor is not left until the relic choice is made');
    assert.equal(mid.army.length, run.army.length + 1);
    await page.reload();
    await page.locator('[data-act="continue"]').click();
    await spoils.waitFor();
    assert.equal(await cards.count(), 3);
    await page.locator('.spoils [data-relic] [data-act="reward"]').first().click();
    const finished = await page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')));
    assert.equal(finished.act, 2);
    assert.equal(finished.army.length, run.army.length + 1);
    assert.equal(finished.relics.length, run.relics.length + 1);
    assert.equal(finished.pending, null);
    await page.close();
  } finally { await browser.close(); }
});

test('7×7 Arrange distinguishes reinforcements and keeps abilities visible on a phone', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const run = Run.newRun({ seed: 33, start: 'grandarmy' });
    Run.giveRelic(run, 'human_wave');
    Run.giveRelic(run, 'reserve_battalion');
    while (run.army.length < 16) Run.addUnit(run, 'runner');
    run.army[0].quirks.push('wary', 'wary', 'manyJointed');
    run.army[1].quirks.push('shade', 'wary');
    Run.setupFight(run, { id: 'phone-overflow', kind: 'fight' });
    assert.ok(Run.lockLineup(run, true));
    for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
      await page.goto(GAME_URL);
      await page.evaluate(r => localStorage.setItem('facedown.run', JSON.stringify(r)), run);
      await page.reload();
      await page.locator('[data-act="continue"]').click();
      await page.locator('[data-act="start"]').waitFor();
      assert.equal(await page.locator('.board.c7 .cell').count(), 49);
      assert.ok(await page.getByText('Reinforcements · 2', { exact: true }).isVisible());
      assert.ok(await page.getByText('Bench · 1', { exact: true }).isVisible());
      const lead = run.fight.bench[0];
      await page.getByLabel('First reserve').selectOption(lead);
      const savedLead = await page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')).reserveLead);
      assert.equal(savedLead, lead);
      assert.ok(await page.locator('.board .mutation-mark').first().isVisible());
      assert.ok(await page.locator('.board .badge-mini').first().isVisible());
      await page.close();
    }
  } finally { await browser.close(); }
});

// Unit keywords keep the ordinary rules and learned descriptions off the face of recruit cards.
test('unit lore and ability keywords are available without repeated rule paragraphs', () => {
  const Engine = require('../js/engine.js');
  for (const id of Object.keys(C.STARTS)) {
    C.setParty(id);
    for (const type of Object.keys(Engine.INFO)) {
      assert.ok(C.unitLore('player', type), id + ':' + type);
      assert.ok(C.unitLore('enemy', type), type);
      const keys = C.unitKeywords('player', type);
      assert.equal(new Set(keys.map(k => k.name)).size, keys.length);
      assert.ok(keys.every(k => k.text && !k.text.startsWith('Moves one square:')));
    }
  }
  C.setParty('grandarmy');
  assert.ok(C.unitKeywords('player', 'runner').some(k => k.name === 'Runner'));
  assert.ok(C.unitKeywords('player', 'sapper').some(k => k.name === 'Disarm'));
});

test('the Quarrymen’s Dynamite evolution occupies a single rare relic card and grants one branch', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const run = Run.newRun({ seed: 12, start: 'grandarmy' });
    run.act = 4;
    Run.giveRelic(run, 'silver_dagger');
    // The base rules' reward economy (docs/REWARD_ECONOMY.md 3): the evolution card, when due, takes the first of the
    // master's three relic cards, on the screen after its reward (as js/run.js chooseReward sets it).
    let options;
    for (let i = 0; i < 30; i++) {
      run.pos = 'evolution-' + i;
      options = Run.economySpoils(run, 'boss');
      if (options.some(o => o.evolution)) break;
    }
    assert.ok(options.some(o => o.evolution));
    assert.ok(options[0].evolution, 'the first of the three');
    run.screen = 'reward';
    run.pending = { options, boss: true, elite: false, victorySpoils: true };
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await page.goto(GAME_URL);
    await page.evaluate(r => localStorage.setItem('facedown.run', JSON.stringify(r)), run);
    await page.reload();
    await page.locator('[data-act="continue"]').click();
    assert.equal(await page.locator('.spoils .cards > article').count(), options.length, 'three relics');
    const evolution = page.locator('.ck-relic.rc-rare[data-relic="silver_dagger"]');
    assert.equal(await evolution.getByRole('button').count(), 2);
    await evolution.getByRole('button', { name: /^The Black Powder/ }).click();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')));
    assert.equal(saved.act, 5);
    assert.deepEqual(saved.relics, [...run.relics, 'black_powder']);
    assert.equal(saved.army.length, run.army.length);
    await page.close();
  } finally { await browser.close(); }
});
