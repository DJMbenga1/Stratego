'use strict';
/* The horrors in a browser (docs/AI.md 7, the browser check): Chromium through Playwright (preinstalled in Claude Code
 * cloud sessions; not a package dependency). Opens index.html (or the bundle) from file://, resumes a descent standing
 * in a fight, and
 *   - times the horrors' moves (Run.enemyMove on copies of the fight, 40 moves) unthrottled and at 4x CPU throttle,
 *   - takes screenshots of the floor card (its "How they play here" line), the fight, Fight rules (T) and How to play's
 *     "How the horrors play" at 1400x1000 and 390x844,
 *   - fails on any console error.
 * node tools/browser-check.js [--bundle] [--floor 6] [--kind boss] [--out dir]
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const Engine = require('../js/engine.js');
const Run = require('../js/run.js');

const args = {};
for (let i = 2; i < process.argv.length; i++) { const k = process.argv[i].replace(/^--/, ''); const v = process.argv[i + 1]; if (v && !v.startsWith('--')) { args[k] = v; i++; } else args[k] = true; }
const floor = +args.floor || 6, kind = args.kind || 'boss', out = args.out || 'shots';
fs.mkdirSync(out, { recursive: true });
const page0 = args.bundle ? path.resolve(__dirname, '../dist/none-of-us-may-wake.html') : path.resolve(__dirname, '../index.html');

function fightRun(seed) {
  const run = Run.newRun({ seed, start: 'grandarmy' });
  run.act = floor; run.newFloor = false;
  for (const t of ['seer', 'runner', 'martyr', 'captain', 'sapper', 'assassin', 'runner', 'captain'].slice(0, floor + 2)) Run.addUnit(run, t);
  run.map.rows[0][0].kind = kind === 'boss' ? 'fight' : kind;
  if (kind === 'boss') { run.pos = run.map.rows[2][0].id; Run.enterNode(run, run.map.rows[3][0].id); }
  else Run.enterNode(run, run.map.rows[0][0].id);
  Run.lockLineup(run);
  Run.beginFight(run);
  if (run.fight.game.turn === 'enemy') Run.enemyMove(run);
  return run;
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const report = {};
  for (const [w, h, tag] of [[1400, 1000, 'desktop'], [390, 844, 'phone']]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('console', m => { if (m.type() === 'error') errors.push(tag + ': ' + m.text()); });
    page.on('pageerror', e => errors.push(tag + ': ' + e.message));
    await page.goto('file://' + page0);
    // The floor card's line (P5): a descent standing on the Floor III map.
    const mapRun = Run.newRun({ seed: 7, start: 'grandarmy' });
    mapRun.act = 3; mapRun.newFloor = false;
    await page.evaluate(r => { localStorage.setItem('facedown.run', JSON.stringify(r)); }, mapRun);
    await page.reload();
    await page.click('[data-act="continue"]');
    await page.waitForTimeout(400);
    report[tag + 'FloorLine'] = await page.evaluate(() => { const el = document.querySelector('.floor-ai'); return el ? el.textContent : null; });
    await page.evaluate(() => { const el = document.querySelector('.floor-ai'); if (el) el.scrollIntoView(); });
    await page.screenshot({ path: `${out}/${tag}-map.png` });
    const run = fightRun(7);
    await page.evaluate(r => { localStorage.setItem('facedown.run', JSON.stringify(r)); }, run);
    await page.reload();
    await page.click('[data-act="continue"]');
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/${tag}-fight.png` });
    await page.keyboard.press('t');
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/${tag}-rules.png` });
    report[tag + 'RulesLine'] = await page.evaluate(() => { const el = document.querySelector('.rif-ai'); return el ? el.textContent : null; });
    await page.keyboard.press('Escape');
    await page.evaluate(() => { const b = document.querySelector('[data-act="howto"]') || [...document.querySelectorAll('button')].find(x => /How to play/.test(x.textContent)); if (b) b.click(); });
    await page.waitForTimeout(300);
    const found = await page.evaluate(() => { const hs = [...document.querySelectorAll('h3')].find(x => /How the horrors play/.test(x.textContent)); if (hs) hs.scrollIntoView(); return !!hs; });
    report[tag + 'HowTo'] = found;
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/${tag}-howto.png` });
    if (tag === 'desktop') {
      // The horrors' think, on copies of a Floor VI master's fight: unthrottled, then at 4x CPU throttle.
      const cdp = await page.context().newCDPSession(page);
      for (const rate of [1, 4]) {
        await cdp.send('Emulation.setCPUThrottlingRate', { rate });
        report['ms' + rate] = await page.evaluate(r0 => {
          const { Run } = window.FD;
          const ms = [];
          let run = JSON.parse(JSON.stringify(r0));
          for (let k = 0; k < 40; k++) {
            const g = run.fight.game;
            if (g.phase !== 'battle') run = JSON.parse(JSON.stringify(r0));
            const gg = run.fight.game;
            if (gg.turn === 'player') {
              const v = window.FD.Engine.viewFor(gg, 'player');
              const m = window.FD.AI.chooseMove(v, { rng: window.FD.Engine.makeRng(k + 1) });
              Run.playerMove(run, m);
              continue;
            }
            const t0 = performance.now();
            Run.enemyMove(run);
            ms.push(performance.now() - t0);
          }
          ms.sort((a, b) => a - b);
          return { n: ms.length, median: +ms[Math.floor(ms.length / 2)].toFixed(1), p95: +ms[Math.floor(ms.length * 0.95)].toFixed(1), max: +ms[ms.length - 1].toFixed(1) };
        }, run);
      }
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    }
    await page.close();
  }
  await browser.close();
  console.log(JSON.stringify(report, null, 1));
  if (errors.length) { console.log('CONSOLE ERRORS:\n' + errors.join('\n')); process.exitCode = 1; }
})();
