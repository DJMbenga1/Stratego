'use strict';
/* The horrors in a browser (docs/AI.md 7, the browser check): Chromium through Playwright (preinstalled in Claude Code
 * cloud sessions; not a package dependency). Opens index.html (or the bundle) from file://, resumes a descent standing
 * in a fight, and
 *   - times the horrors' moves (Run.enemyMove on copies of the fight, 40 moves) unthrottled and at 4x CPU throttle,
 *   - times their search (P7) at skills 7 and 9 as the game slices it, unthrottled and at 4x (think, longest slice, cut),
 *     and plays a move on the board at skill 9 under throttle: keys pressed during the think move nothing, the hourglass
 *     shows, the horrors move once; a reload mid-think plays the same move as the Node game from that save,
 *   - takes screenshots of the floor card (its "How they play here" line), the fight, Fight rules (T) with the
 *     temperament, How to play's "How the horrors play" and the end card's "How they played." (P8) at 1400x1000 and
 *     390x844,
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
    report[tag + 'Temper'] = await page.evaluate(() => { const el = document.querySelector('.rif-temper'); return el ? el.textContent : null; });
    await page.keyboard.press('Escape');
    await page.evaluate(() => { const b = document.querySelector('[data-act="howto"]') || [...document.querySelectorAll('button')].find(x => /How to play/.test(x.textContent)); if (b) b.click(); });
    await page.waitForTimeout(300);
    const found = await page.evaluate(() => { const hs = [...document.querySelectorAll('h3')].find(x => /How the horrors play/.test(x.textContent)); if (hs) hs.scrollIntoView(); return !!hs; });
    report[tag + 'HowTo'] = found;
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/${tag}-howto.png` });
    // The end card's "How they played." line (P8): a Floor III fight with the Thimblerigger’s Cups held, at the turn limit, so that one
    // move of yours and one of theirs ends it.
    const endRun = Run.newRun({ seed: 7, start: 'grandarmy' });
    endRun.act = 3; endRun.newFloor = false;
    Run.giveRelic(endRun, 'shell_game');
    endRun.map.rows[0][0].kind = 'fight';
    Run.enterNode(endRun, endRun.map.rows[0][0].id);
    Run.lockLineup(endRun); Run.beginFight(endRun);
    if (endRun.fight.game.turn === 'enemy') Run.enemyMove(endRun);
    for (let i = 0; i < 6 && endRun.fight.game.phase === 'battle'; i++) {
      const gg = endRun.fight.game;
      if (gg.turn === 'player') Run.playerMove(endRun, Engine.legalMoves(Engine.viewFor(gg, 'player'), 'player').find(m => !m.attack));
      else Run.enemyMove(endRun);
    }
    endRun.fight.game.turnCount = endRun.fight.game.maxTurns;
    const em = Engine.legalMoves(Engine.viewFor(endRun.fight.game, 'player'), 'player').find(m => !m.attack);
    const ep = endRun.fight.game.pieces.find(p => p.id === em.pieceId);
    await page.evaluate(r => { localStorage.setItem('facedown.run', JSON.stringify(r)); }, endRun);
    await page.reload();
    await page.click('[data-act="continue"]');
    await page.waitForTimeout(500);
    await page.click(`.cell[data-r="${ep.r}"][data-c="${ep.c}"]`);
    await page.click(`.cell[data-r="${em.r}"][data-c="${em.c}"]`);
    await page.waitForSelector('.end-layout', { timeout: 8000 }).catch(() => null);
    await page.waitForTimeout(1500);   // the end card fades in
    report[tag + 'EndLine'] = await page.evaluate(() => { const el = document.querySelector('.end-layout'); if (el) el.scrollIntoView(); return el ? el.textContent : null; });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/${tag}-end.png` });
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
      // The search (P7, docs/AI.md 3.12): the horrors' think on copies of the same fight at skills 7 and 9, stepped in
      // 10 ms slices with the game's own guard, unthrottled and at 4x: think time, the longest slice and the cut rate.
      for (const rate of [1, 4]) {
        await cdp.send('Emulation.setCPUThrottlingRate', { rate });
        for (const skill of [7, 9]) {
          report[`think${skill}x${rate}`] = await page.evaluate(([r0, skill]) => {
            const { Run, Engine, AI } = window.FD;
            const ms = [], slices = [];
            let cut = 0, searched = 0;
            let run = JSON.parse(JSON.stringify(r0));
            run.aiSkillForce = skill;
            for (let k = 0; k < 40; k++) {
              if (run.fight.game.phase !== 'battle') { run = JSON.parse(JSON.stringify(r0)); run.aiSkillForce = skill; }
              const g = run.fight.game;
              if (g.turn === 'player') { Run.playerMove(run, AI.chooseMove(Engine.viewFor(g, 'player'), { rng: Engine.makeRng(k + 1) })); continue; }
              const t0 = performance.now();
              const T = Run.enemyThink(run);
              while (!T.done) { const s0 = performance.now(); T.step(10); slices.push(performance.now() - s0); }
              ms.push(performance.now() - t0);
              const R = T.job && T.job.result();
              if (R && R.searched) searched++;
              if (R && R.cut) cut++;
              Run.enemyCommit(run, T);
            }
            ms.sort((a, b) => a - b); slices.sort((a, b) => a - b);
            return { n: ms.length, searched, cut, median: +ms[ms.length >> 1].toFixed(0), p95: +ms[Math.floor(ms.length * 0.95)].toFixed(0), max: +ms[ms.length - 1].toFixed(0),
              longestSlice: +(slices.length ? slices[slices.length - 1] : 0).toFixed(1) };
          }, [run, skill]);
        }
      }
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      // The think in play: skill 9 at 4x, a move made on the board; every fixed key pressed while they think moves no
      // piece and throws nothing; the hourglass shows once the think outlasts the pause; the move is then played once.
      const r9 = JSON.parse(JSON.stringify(run));
      r9.aiSkillForce = 9;
      const g9 = r9.fight.game;
      const mv = Engine.legalMoves(g9, 'player').find(m => !m.attack) || Engine.legalMoves(g9, 'player')[0];
      const from = g9.pieces.find(p => p.id === mv.pieceId);
      await page.evaluate(r => { localStorage.setItem('facedown.run', JSON.stringify(r)); }, r9);
      await page.reload();
      await page.click('[data-act="continue"]');
      await page.waitForTimeout(400);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
      const enemyMoves = () => page.evaluate(() => { const r = JSON.parse(localStorage.getItem('facedown.run')); return r.fight.game.moves.enemy; });
      const m0 = await enemyMoves();
      await page.click(`.cell[data-r="${from.r}"][data-c="${from.c}"]`);
      await page.click(`.cell[data-r="${mv.r}"][data-c="${mv.c}"]`);
      const board0 = await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('facedown.run')).fight.game.pieces.filter(p => p.owner === 'player').map(p => [p.id, p.r, p.c])));
      for (const k of ['t', 'Escape', 'p', 'Escape', 'l', 'h', 'Escape', 'b', 'n', 'ArrowUp', 'ArrowLeft', 'Enter', 'f', 'r', 'g', 'c', 'x', 'm', 'Escape']) { await page.keyboard.press(k); await page.waitForTimeout(40); }
      await page.waitForTimeout(900);
      report.thinkShown = await page.evaluate(() => !!document.querySelector('.fight-id .think'));
      if (report.thinkShown) await page.screenshot({ path: `${out}/${tag}-think.png` });
      const board1 = await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('facedown.run')).fight.game.pieces.filter(p => p.owner === 'player').map(p => [p.id, p.r, p.c])));
      report.keysMovedNothing = board0 === board1 || (await enemyMoves()) > m0;
      await page.waitForFunction(m => JSON.parse(localStorage.getItem('facedown.run')).fight.game.moves.enemy > m, m0, { timeout: 60000 }).catch(() => null);
      await page.waitForTimeout(1500);
      report.enemyMovedOnce = (await enemyMoves()) - m0;
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      // A reload in the middle of a think: the thought is dropped, the horrors think again from the save, and play the
      // same move the Node game plays from that save (their own stream), once.
      await page.evaluate(r => { localStorage.setItem('facedown.run', JSON.stringify(r)); }, r9);
      await page.reload();
      await page.click('[data-act="continue"]');
      await page.waitForTimeout(300);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
      await page.click(`.cell[data-r="${from.r}"][data-c="${from.c}"]`);
      await page.click(`.cell[data-r="${mv.r}"][data-c="${mv.c}"]`);
      await page.waitForTimeout(150);
      const saved = await page.evaluate(() => localStorage.getItem('facedown.run'));
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      await page.reload();
      await page.click('[data-act="continue"]');
      await page.waitForFunction(m => JSON.parse(localStorage.getItem('facedown.run')).fight.game.moves.enemy > m, m0, { timeout: 60000 }).catch(() => null);
      await page.waitForTimeout(1500);
      const after = JSON.parse(await page.evaluate(() => localStorage.getItem('facedown.run')));
      const expect = JSON.parse(saved);
      if (expect.fight.game.turn === 'enemy') Run.enemyMove(expect);
      const pos = r => r.fight.game.pieces.map(p => [p.id, p.alive, p.r, p.c].join()).join(';');
      report.reloadSameMove = pos(after) === pos(expect);
      report.reloadMovedOnce = after.fight.game.moves.enemy - m0;
    }
    await page.close();
  }
  await browser.close();
  console.log(JSON.stringify(report, null, 1));
  if (errors.length) { console.log('CONSOLE ERRORS:\n' + errors.join('\n')); process.exitCode = 1; }
})();
