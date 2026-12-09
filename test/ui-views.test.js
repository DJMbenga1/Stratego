'use strict';
/* A redraw reads each side's view of the fight from one shared copy (Engine.viewsHeld, the 60-a-second pass of 9 Dec
 * 2026): drawing the fight must never write to a view or change the fight. With FD_CHECK_VIEWS set, the engine
 * fingerprints the fight and each shared view when first read and again when the drawing ends, and throws if either
 * changed. Every expedition's fight is opened with relics stacked and both doublers, and played for a few actions by
 * clicking (pieces, then a square to move to or attack, else End turn); the page must throw nothing. Skipped where
 * Playwright or its Chromium is not installed. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const Run = require('../js/run.js');
const C = require('../js/content.js');

let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { chromium = null; }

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

// One action of yours by clicking: a piece of yours that has not acted, then a square it may attack or move to (seeded);
// with none, End turn.
function act(seed) {
  let x = seed >>> 0;
  const rand = () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; };
  const cells = [...document.querySelectorAll('.board .cell')].filter(c => c.querySelector('.piece.you') && !c.querySelector('.acted-mark'));
  for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  for (const cell of cells) {
    if (!cell.querySelector('.piece.selected')) cell.click();
    const atk = [...document.querySelectorAll('.board .cell.can-attack')], mv = [...document.querySelectorAll('.board .cell.can-move')];
    if (!atk.length && !mv.length) continue;
    const pool = atk.length && (rand() < 0.5 || !mv.length) ? atk : mv;
    pool[Math.floor(rand() * pool.length)].click();
    return pool === atk ? 'attack' : 'move';
  }
  const end = document.querySelector('[data-act="action"][data-id="endTurn"]');
  if (end) { end.click(); return 'end'; }
  return 'none';
}
const state = () => {
  if (document.querySelector('.endcard')) return 'over';
  const st = document.querySelector('.fight-id .st');
  return st && st.dataset.ready === 'true' ? 'ready' : '';
};

test('drawing the fight never writes to its shared views nor changes the fight: every expedition, played by clicking', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  const server = await serveRepo(), url = `http://127.0.0.1:${server.address().port}/index.html`;
  try {
    for (const start of Object.keys(C.STARTS).filter(k => C.STARTS[k].signature)) {
      const run = Run.newRun({ seed: 11, start });
      run.act = 2; run.newFloor = false;
      for (const id of ['psalm', 'deep_recon', 'twin_glass', 'copying_press']) Run.giveRelic(run, id);
      run.map.rows[0][0].kind = 'fight';
      Run.enterNode(run, run.map.rows[0][0].id);
      Run.lockLineup(run);
      const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      await page.addInitScript(r => {
        window.FD_CHECK_VIEWS = true;
        localStorage.setItem('facedown.run', JSON.stringify(r));
        localStorage.setItem('facedown.settings', JSON.stringify({ v: 2, sound: false, anim: 'quick' }));
      }, run);
      await page.goto(url);
      await page.click('[data-act="continue"]');
      await page.waitForSelector('[data-act="start"]', { timeout: 5000 });
      await page.click('[data-act="start"]');
      await page.waitForFunction(state, null, { timeout: 20000 });
      for (let i = 0; i < 6; i++) {
        if (await page.evaluate(state) === 'over') break;
        await page.evaluate(act, 7000 + i);
        await page.waitForFunction(state, null, { timeout: 30000, polling: 50 }).catch(() => {});
      }
      assert.ok(await page.evaluate(() => window.FD_CHECK_VIEWS === true), `${start}: the check was on`);
      assert.deepEqual(errs, [], `${start}: nothing thrown`);
      await page.close();
    }
  } finally { await browser.close(); server.closeAllConnections?.(); server.close(); }
});
