'use strict';
/* There are no experimental rules (the owner, 7 Dec 2026: "I want everything implemented into the game as the base rules
 * that all other features will be built upon"): every flag is a base rule (Engine.standardFlags), played in every
 * descent, and Settings has no Experimental rules. A descent saved without a rule takes it as it loads; one named off
 * ({ id: 0 }, '-id', or 'classic' for every flag, the tests' way to compare with the classic rules) stays off. The
 * browser part is skipped where Playwright or its Chromium is not installed (it is in Claude Code cloud sessions;
 * GitHub's runner has neither). */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('node:url');
const Engine = require('../js/engine.js');
require('../js/content.js');
const Run = require('../js/run.js');

let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { chromium = null; }
const GAME_URL = process.env.STRATEGO_TEST_URL || pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const ALL = Object.keys(Engine.XFLAGS);
const on = run => Run.flagsOfRun(run);

test('every flag is a base rule: a new descent plays them all; one named off, or every one under classic, stays off through a save', () => {
  assert.ok(ALL.length > 250);
  assert.deepEqual(Engine.standardFlags().slice().sort(), ALL.slice().sort());
  for (const start of Object.keys(require('../js/content.js').STARTS)) assert.deepEqual(on(Run.newRun({ seed: 3, start })).sort(), ALL.slice().sort(), start);
  const less = Run.newRun({ seed: 3, start: 'watch', flags: ['-rewardEconomy'] });
  assert.equal(less.flags.rewardEconomy, 0);
  assert.equal(on(less).length, ALL.length - 1);
  const classic = Run.newRun({ seed: 3, start: 'watch', flags: ['classic'] });
  assert.deepEqual(on(classic), []);
  assert.deepEqual(on(Run.newRun({ seed: 3, start: 'watch', flags: ['classic', 'grants'] })), ['grants']);
  // A save keeps what was named off, and gives a descent saved before a rule existed (or without it) that rule.
  for (const r of [less, classic]) assert.deepEqual(on(Run.sanitize(JSON.parse(JSON.stringify(r)))), on(r));
  const old = JSON.parse(JSON.stringify(Run.newRun({ seed: 5, start: 'grandarmy' })));
  old.flags = { sanityRebalance: 1, committalConsent: 1, wireSegments: 1 };
  assert.deepEqual(on(Run.sanitize(old)).sort(), ALL.slice().sort());
});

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
  await page.keyboard.press('Escape');
  await page.evaluate(() => { const b = document.querySelector('[data-act="settings"], [data-act="menu"]'); if (b) b.click(); });
  const select = await page.locator('#opt-experimental').count();
  await ctx.close();
  return { stored, flags: Object.keys(run.flags || {}).filter(k => run.flags[k]), errors, select };
}

test("an expedition's own rules play only in its own descent: every army's fights carry its faction flags and no other's", () => {
  // With every flag a base rule, an expedition's own rule (a faction flag naming its party) must not reach another army:
  // the Burglars' Clean Getaway or the Asylum's Clinical Insight in a Grand Army fight (Run.factionFlagOpen).
  const C = require('../js/content.js');
  const faction = ALL.filter(k => Engine.XFLAGS[k].group === 'faction' && Engine.XFLAGS[k].party);
  const parties = new Set(faction.map(k => Engine.XFLAGS[k].party));
  for (const start of Object.keys(C.STARTS)) {
    const run = Run.newRun({ seed: 11, start });
    assert.equal(on(run).length, ALL.length, start + ' holds every flag');
    Run.enterNode(run, run.map.rows[0].find(x => x.kind === 'fight').id);
    assert.ok(Run.lockLineup(run), Run.lockWhy(run));
    const m = run.fight.game.mods.player;
    const own = faction.filter(k => m[Engine.flagKey(k)]);
    assert.deepEqual(own.sort(), faction.filter(k => Engine.XFLAGS[k].party === run.startId).sort(), start);
    assert.ok(parties.has(run.startId) && own.length > 0, start + ' plays rules of its own');
    // Everything else stays on: the core, relic, ability, catalog and reward rules, and the faction rule with no party.
    for (const k of ALL) if (faction.indexOf(k) < 0) assert.equal(m[Engine.flagKey(k)], 1, start + ' ' + k);
    assert.equal(m[Engine.flagKey('expeditionFixes')], 1);
  }
});

test('the game plays every rule: a new player and one with an old Experimental setting both descend with every flag; Settings offers none', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const fresh = await begin(browser, null);
    assert.deepEqual(fresh.errors, []);
    assert.deepEqual(ALL.filter(k => fresh.flags.indexOf(k) < 0), [], 'every flag in a new player’s descent');
    assert.equal(fresh.select, 0, 'no Experimental rules in Settings');
    for (const was of [{ v: 2, experimental: 'off' }, { v: 4, experimental: 'off' }, { v: 3, experimental: 'grants' }]) {
      const old = await begin(browser, Object.assign({ anim: 'off', sound: false }, was));
      assert.deepEqual([old.stored.v, 'experimental' in old.stored, old.stored.anim], [5, false, 'off'], JSON.stringify(was));
      assert.deepEqual(ALL.filter(k => old.flags.indexOf(k) < 0), [], JSON.stringify(was));
    }
  } finally {
    await browser.close();
  }
});
