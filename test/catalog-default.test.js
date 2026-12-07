'use strict';
/* The revised relic catalog is on by default (owner, 7 Dec 2026; docs/RELIC_CATALOG.md): Settings, Experimental rules,
 * starts at New relics from the catalog (group:catalog and the grant system), a setting saved before (v 2) at Off is
 * moved to it once, and Off chosen since plays the classic relics. Skipped where Playwright or its Chromium is not
 * installed (it is in Claude Code cloud sessions; GitHub's runner has neither). */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('node:url');
const Engine = require('../js/engine.js');
require('../js/content.js');
require('../js/run.js');

let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { chromium = null; }
const GAME_URL = process.env.STRATEGO_TEST_URL || pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const CATALOG = Object.keys(Engine.XFLAGS).filter(k => Engine.XFLAGS[k].group === 'catalog');

// A page whose storage holds `settings` (or nothing) before the game loads; a descent begun from the wheel.
async function begin(browser, settings) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  if (settings) await ctx.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('facedown.settings', s); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify(settings));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(GAME_URL);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('facedown.settings') || 'null'));
  await page.locator('[data-act="starts"]').click();
  await page.locator('[data-act="begin"]').click();
  await page.waitForFunction(() => !!localStorage.getItem('facedown.run'));
  const run = await page.evaluate(() => JSON.parse(localStorage.getItem('facedown.run')));
  await ctx.close();
  return { stored, flags: Object.keys(run.flags || {}).filter(k => run.flags[k]), errors };
}

test('the catalog is on by default: a new player, and a setting saved at Off before, deal the catalog; Off chosen since does not', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    assert.ok(CATALOG.length > 100);
    const fresh = await begin(browser, null);
    assert.deepEqual(fresh.errors, []);
    assert.ok(CATALOG.every(k => fresh.flags.indexOf(k) >= 0), 'every catalog flag in a new player’s descent');
    assert.ok(fresh.flags.indexOf('grants') >= 0, 'and the grant system they lean on');
    assert.ok(fresh.flags.indexOf('rewardEconomy') < 0, 'the revised rewards stay off');
    const old = await begin(browser, { v: 2, experimental: 'off', anim: 'off', sound: false });
    assert.deepEqual([old.stored.v, old.stored.experimental, old.stored.anim], [3, 'catalog', 'off'], 'moved once, the rest kept');
    assert.ok(CATALOG.every(k => old.flags.indexOf(k) >= 0));
    const chosen = await begin(browser, { v: 3, experimental: 'off', anim: 'off', sound: false });
    assert.equal(chosen.stored.experimental, 'off');
    assert.deepEqual(chosen.flags.filter(k => CATALOG.indexOf(k) >= 0 || k === 'grants'), [], 'Off plays the classic relics');
    const grants = await begin(browser, { v: 2, experimental: 'grants', anim: 'off', sound: false });
    assert.equal(grants.stored.experimental, 'grants', 'another choice is kept');
  } finally {
    await browser.close();
  }
});
