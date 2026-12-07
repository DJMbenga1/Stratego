'use strict';
/* Every new rule is on by default (owner, 7 Dec 2026: "I want all new features on for default"): Settings,
 * Experimental rules, starts at Every new rule, relic and reward ('all': every flag, the revised relic catalog, the grant
 * system and the revised reward economy among them). A setting saved at the default it had before (Off before v 3, New
 * relics from the catalog at v 3) is moved to it once; Off chosen since plays the classic rules and relics, and another
 * choice is kept. Skipped where Playwright or its Chromium is not installed (it is in Claude Code cloud sessions;
 * GitHub's runner has neither). */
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
const ALL = Object.keys(Engine.XFLAGS);
const CATALOG = ALL.filter(k => Engine.XFLAGS[k].group === 'catalog');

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

test('every new rule is on by default: a new player, and a setting saved at the old default, play every flag; Off chosen since does not', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    assert.ok(CATALOG.length > 100 && ALL.length > CATALOG.length);
    const fresh = await begin(browser, null);
    assert.deepEqual(fresh.errors, []);
    assert.deepEqual(ALL.filter(k => fresh.flags.indexOf(k) < 0), [], 'every flag in a new player’s descent');
    for (const k of ['grants', 'rewardEconomy', 'wireSegments']) assert.ok(fresh.flags.indexOf(k) >= 0, k);
    const old = await begin(browser, { v: 2, experimental: 'off', anim: 'off', sound: false });
    assert.deepEqual([old.stored.v, old.stored.experimental, old.stored.anim], [4, 'all', 'off'], 'Off, the default before v 3, moved once; the rest kept');
    assert.deepEqual(ALL.filter(k => old.flags.indexOf(k) < 0), []);
    const v3 = await begin(browser, { v: 3, experimental: 'catalog', anim: 'off', sound: false });
    assert.equal(v3.stored.experimental, 'all', 'the catalog, the default at v 3, moved once');
    const chosen = await begin(browser, { v: 3, experimental: 'off', anim: 'off', sound: false });
    assert.equal(chosen.stored.experimental, 'off');
    assert.deepEqual(chosen.flags.filter(k => !Engine.XFLAGS[k].standard), [], 'Off plays the classic rules and relics (the standard rules only)');
    const grants = await begin(browser, { v: 2, experimental: 'grants', anim: 'off', sound: false });
    assert.equal(grants.stored.experimental, 'grants', 'another choice is kept');
    const cat = await begin(browser, { v: 2, experimental: 'catalog', anim: 'off', sound: false });
    assert.equal(cat.stored.experimental, 'catalog', 'the catalog chosen before it was the default is kept');
  } finally {
    await browser.close();
  }
});
