'use strict';
/* A browser smoke test of the fight screen with each action relic held (the stacking pass's review: the coach's
 * left-over tip() calls threw on the deploy and battle screens). Each run enters a Floor III fight, locks the lineup,
 * opens the deploy screen, starts the fight and checks the page threw nothing and the fight is in battle. The Hand
 * Mirror held twice, or once under the Twin Glass, must show the Eyes switch (E). Skipped where Playwright or its
 * Chromium is not installed (it is in Claude Code cloud sessions; GitHub's runner has neither). */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const Run = require('../js/run.js');

let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { chromium = null; }

const ROOT = path.join(__dirname, '..');
function fightRun(relics) {
  for (let seed = 2; seed < 60; seed++) {
    const run = Run.newRun({ seed, start: 'grandarmy' });
    run.act = 3; run.newFloor = false;
    for (const id of relics) Run.giveRelic(run, id);
    run.map.rows[0][0].kind = 'fight';
    Run.enterNode(run, run.map.rows[0][0].id);
    Run.lockLineup(run);
    if ((run.fight.game.eyes || []).length) return run;
  }
  throw new Error('no Floor III fight with an Eye');
}

test('the fight screen renders and starts with every action relic held, and the Eyes switch shows for the Mirror x2', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const cases = [
      [['deep_recon'], false], [['scout_report'], false], [['turned_eye'], true], [['engineers_kit'], false], [['last_dispatch'], false],
      [['psalm', 'psalm'], true], [['psalm', 'twin_glass'], true], [['psalm'], false],
    ];
    for (const [relics, eyes] of cases) {
      const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      await page.goto('file://' + path.join(ROOT, 'index.html'));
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
  const C = require('../js/content.js');
  try {
    for (const start of Object.keys(C.STARTS).filter(k => C.STARTS[k].signature)) {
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
        await page.goto('file://' + path.join(ROOT, 'index.html'));
        await page.evaluate(r => localStorage.setItem('facedown.run', JSON.stringify(r)), run);
        await page.reload();
        await page.click('[data-act="continue"]');
        await page.waitForSelector('[data-act="start"]', { timeout: 5000 });
        await page.click('[data-act="start"]');
        await page.waitForTimeout(250);
        const sig = C.STARTS[start].signature;
        const shown = await page.$$eval('[data-act]', (els, nm) => els.some(e => (e.textContent || '').indexOf(nm) >= 0), sig.name);
        assert.ok(shown, `${start}: ${sig.name} on the screen`);
        const plaques = await page.$$eval('.relics .relic-btn', els => els.length);
        assert.equal(plaques, new Set(run.relics).size, `${start}: one button a relic, however many held`);
        assert.deepEqual(errs, [], `${start} at ${vp.width}`);
        await page.close();
      }
    }
  } finally { await browser.close(); }
});
