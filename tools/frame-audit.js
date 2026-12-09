#!/usr/bin/env node
'use strict';
/* Frame audit: how smoothly the game draws, measured in the browser (60 frames a second is 16.7 ms a frame).
 *
 *   node tools/frame-audit.js [--throttle 1] [--secs 4] [--turns 10] [--only fight] [--json out.json] [--root dir]
 *                             [--width 1366 --height 768] [--frames] [--css "rules"] [--js file]
 *
 * It serves the game over http, opens Chromium with Playwright and, on each screen a player spends time on (the title,
 * the expedition wheel, the map, the reward's cards dealt and the pointer over them, a shop, a reading room, the Army
 * tab opened and scrolled, a fight standing still, the pointer over the board, a fight played by clicking; --only
 * rooms for the rooms and the Army tab),
 * records every frame the page draws (requestAnimationFrame), the long animation frames with the scripts in them, and
 * Chromium's own counts of style, layout and script time (CDP Performance.getMetrics). Nothing in the game changes.
 * --throttle 4 slows the CPU four times (a phone, roughly). --frames lists every long frame (over 50 ms) with its
 * scripts. --root measures another checkout (a baseline worktree) on the same seeds. For an experiment, --css lays
 * rules over the game's (say, one animation paused) and --js runs a script in the page once its own have loaded.
 * Headless Chromium has no GPU: it composites in software, so a frame it misses with the main thread idle is the
 * compositor's, which a real machine draws on its GPU. Compare runs with each other, not with a monitor; a played fight
 * differs from run to run (the horrors' moves), so compare its script and long frames rather than its frame count. */
const http = require('http');
const fs = require('fs');
const path = require('path');

const arg = (name, dflt) => { const i = process.argv.indexOf('--' + name); return i < 0 ? dflt : process.argv[i + 1]; };
const ROOT = path.resolve(arg('root', path.join(__dirname, '..')));
const Run = require(path.join(ROOT, 'js', 'run.js'));
const THROTTLE = +arg('throttle', 1), SECS = +arg('secs', 4), TURNS = +arg('turns', 10), ONLY = arg('only', '');
const W = +arg('width', 1366), H = +arg('height', 768);
const JSON_OUT = arg('json', null);
const CSS = arg('css', '');   // extra rules laid over the game's (an experiment: say, one animation paused)
const JS = arg('js', '');     // a script file run in the page once it has loaded its own (an experiment)

function serve() {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.mp3': 'audio/mpeg', '.json': 'application/json', '.svg': 'image/svg+xml' };
  const server = http.createServer((req, res) => {
    const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok(server)));
}

function mapRun(seed, act = 1) {
  const run = Run.newRun({ seed, start: 'grandarmy' });
  if (act > 1) { run.act = act; run.map = Run.generateMap(run); }
  run.newFloor = false;
  return run;
}
function fightRun(seed, act = 1) {
  const run = mapRun(seed, act);
  const node = run.map.rows[0][0];
  node.kind = 'fight';
  Run.enterNode(run, node.id);
  Run.lockLineup(run);
  return run;
}

// A room of the first floor: the reward after a fight, a shop, a reading room.
function roomRun(seed, kind) {
  const run = mapRun(seed, 1);
  Run.enterNode(run, run.map.rows[0][0].id);
  run.fight = null;
  if (kind === 'reward') { run.screen = 'reward'; run.pending = { options: Run.battleRewardOptions(run, 'fight'), mixedReward: true }; }
  if (kind === 'shop') Run.openShop(run);
  if (kind === 'reading') Run.openReading(run);
  return run;
}

// In the page from the first script: every frame's time, and the long animation frames with their scripts.
function recorder() {
  const R = window.__frames = { on: false, t: [], loaf: [] };
  const tick = now => { if (R.on) R.t.push(now); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  try {
    new PerformanceObserver(list => {
      if (!R.on) return;
      for (const e of list.getEntries()) R.loaf.push({
        dur: e.duration, block: e.blockingDuration, render: e.renderStart ? e.startTime + e.duration - e.renderStart : 0,
        style: e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0,
        scripts: (e.scripts || []).map(s => ({ dur: s.duration, inv: s.invoker, src: (s.sourceURL || '').split('/').pop() + ':' + (s.sourceFunctionName || '?'), at: s.sourceCharPosition, layout: s.forcedStyleAndLayoutDuration })),
      });
    }).observe({ type: 'long-animation-frame', buffered: false });
  } catch (e) { /* no LoAF */ }
}

// One action as a player (tools/pace-audit.js): a soldier, then a lit square; else End turn; else pass.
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
  const pass = document.querySelector('[data-act="pass"]');
  if (pass) { pass.click(); return 'pass'; }
  return 'none';
}
const state = () => {
  const st = document.querySelector('.fight-id .st');
  if (document.querySelector('.endcard')) return 'over';
  return st && st.dataset.ready === 'true' ? 'ready' : '';
};

const METRICS = ['TaskDuration', 'ScriptDuration', 'RecalcStyleDuration', 'LayoutDuration', 'RecalcStyleCount', 'LayoutCount'];
async function metrics(cdp) {
  const { metrics: m } = await cdp.send('Performance.getMetrics');
  const o = {};
  for (const x of m) if (METRICS.includes(x.name)) o[x.name] = x.value;
  return o;
}

async function measure(page, cdp, name, body) {
  await page.evaluate(() => { const R = window.__frames; R.t.length = 0; R.loaf.length = 0; R.on = true; });
  const m0 = await metrics(cdp), t0 = Date.now();
  await body();
  const m1 = await metrics(cdp), secs = (Date.now() - t0) / 1000;
  const R = await page.evaluate(() => { const R = window.__frames; R.on = false; return { t: R.t.slice(), loaf: R.loaf.slice() }; });
  const dt = [];
  for (let i = 1; i < R.t.length; i++) dt.push(R.t[i] - R.t[i - 1]);
  const sorted = dt.slice().sort((a, b) => a - b), q = p => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : 0;
  // A frame missed: an interval of more than one and a half vsyncs. Frames missed: the vsyncs lost in all of them.
  const missed = dt.filter(d => d > 25).reduce((s, d) => s + Math.round(d / 16.67) - 1, 0);
  const per = k => ((m1[k] - m0[k]) * 1000 / secs);
  const scripts = {};
  for (const l of R.loaf) for (const s of l.scripts) scripts[s.src] = (scripts[s.src] || 0) + s.dur;
  const top = Object.entries(scripts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${Math.round(v)}`);
  const res = {
    name, secs: +secs.toFixed(1), frames: R.t.length, fps: +(R.t.length / secs).toFixed(1),
    p50: +q(.5).toFixed(1), p95: +q(.95).toFixed(1), p99: +q(.99).toFixed(1), worst: +(sorted[sorted.length - 1] || 0).toFixed(1),
    janky: dt.filter(d => d > 25).length, missed,
    scriptMsPerS: +per('ScriptDuration').toFixed(1), styleMsPerS: +per('RecalcStyleDuration').toFixed(1), layoutMsPerS: +per('LayoutDuration').toFixed(1),
    taskMsPerS: +per('TaskDuration').toFixed(1), stylesPerS: +((m1.RecalcStyleCount - m0.RecalcStyleCount) / secs).toFixed(1), layoutsPerS: +((m1.LayoutCount - m0.LayoutCount) / secs).toFixed(1),
    loafs: R.loaf, loaf: R.loaf.length, loafWorst: Math.round(Math.max(0, ...R.loaf.map(l => l.dur))), top,
  };
  console.log(`${name.padEnd(30)} ${String(res.fps).padStart(5)} fps  p50 ${String(res.p50).padStart(5)}  p95 ${String(res.p95).padStart(5)}  p99 ${String(res.p99).padStart(6)}  worst ${String(res.worst).padStart(6)}  janky ${String(res.janky).padStart(3)} (missed ${String(missed).padStart(3)})  | script ${String(res.scriptMsPerS).padStart(5)}  style ${String(res.styleMsPerS).padStart(5)} (${res.stylesPerS}/s)  layout ${String(res.layoutMsPerS).padStart(5)} (${res.layoutsPerS}/s)  task ${String(res.taskMsPerS).padStart(5)} ms/s${top.length ? `\n${''.padEnd(32)}long frames ${res.loaf} (worst ${res.loafWorst} ms): ${top.join(', ')}` : ''}`);
  return res;
}

async function open(browser, url, saved, settings) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  await page.addInitScript(recorder);
  await page.addInitScript(([saved, settings]) => {
    if (saved) localStorage.setItem('facedown.run', JSON.stringify(saved));
    localStorage.setItem('facedown.settings', JSON.stringify(Object.assign({ v: 2, sound: false }, settings)));
  }, [saved, settings || {}]);
  if (JS) await page.addInitScript(src => addEventListener('DOMContentLoaded', () => { (0, eval)(src); }), fs.readFileSync(JS, 'utf8'));
  if (CSS) await page.addInitScript(css => addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = css; document.head.append(st); }), CSS);
  await page.goto(url);
  return { page, cdp, errors };
}

const idle = page => page.waitForTimeout(SECS * 1000);
// The pointer swept over a region, a step a frame, back and forth.
async function sweep(page, selector, steps = 240) {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) return;
  for (let i = 0; i < steps; i++) {
    const t = i / steps, row = Math.floor(t * 6), u = (t * 6) % 1;
    const x = box.x + box.width * (row % 2 ? 1 - u : u) * 0.96 + box.width * 0.02, y = box.y + box.height * (row + 0.5) / 6;
    await page.mouse.move(x, y);
    await page.waitForTimeout(16);
  }
}

(async () => {
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { console.error('Playwright is not installed.'); process.exit(1); }
  const server = await serve();
  const url = `http://127.0.0.1:${server.address().port}/index.html`;
  const browser = await chromium.launch();
  const results = [];
  const want = name => !ONLY || name.toLowerCase().includes(ONLY.toLowerCase());
  console.log(`Frame audit | ${W}x${H}${THROTTLE > 1 ? ` | CPU x${THROTTLE}` : ''} | ${ROOT}`);
  try {
    if (want('title') || want('wheel')) {
      const { page, cdp, errors } = await open(browser, url, null);
      await page.waitForTimeout(800);
      if (want('title')) results.push(await measure(page, cdp, 'title, idle', () => idle(page)));
      const startBtn = page.locator('[data-act="new"], [data-act="starts"]').first();
      if (want('wheel') && await startBtn.count()) {
        await startBtn.click(); await page.waitForTimeout(800);
        results.push(await measure(page, cdp, 'wheel, idle', () => idle(page)));
        results.push(await measure(page, cdp, 'wheel, turning', async () => { for (let i = 0; i < 8; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(450); } }));
      }
      if (errors.length) console.log('  errors:', errors.slice(0, 3).join(' | '));
      await page.close();
    }
    if (want('map')) {
      const { page, cdp, errors } = await open(browser, url, mapRun(7, 3));
      await page.locator('[data-act="continue"]').click();
      await page.waitForTimeout(1200);
      results.push(await measure(page, cdp, 'map, idle', () => idle(page)));
      results.push(await measure(page, cdp, 'map, pointer over it', () => sweep(page, '.map')));
      if (errors.length) console.log('  errors:', errors.slice(0, 3).join(' | '));
      await page.close();
    }
    // The rooms between fights: the cards dealt (and the pointer over them, which tilts them), a shop, a reading room,
    // and the Army tab (opened, then scrolled).
    for (const kind of ['reward', 'shop', 'reading']) {
      const name = { reward: 'reward, dealt', shop: 'shop, opened', reading: 'reading room, opened' }[kind];
      if (!want(name) && !want('rooms')) continue;
      const { page, cdp, errors } = await open(browser, url, roomRun(7, kind));
      results.push(await measure(page, cdp, name, async () => { await page.locator('[data-act="continue"]').click(); await idle(page); }));
      if (kind === 'reward') results.push(await measure(page, cdp, 'reward, pointer over the cards', () => sweep(page, 'body')));
      if (kind === 'shop' && (want('army') || want('rooms'))) {
        await page.locator('[data-act="leave"]').first().click();
        await page.waitForTimeout(800);
        results.push(await measure(page, cdp, 'army, opened', async () => { await page.locator('[data-act="tab"][data-id="army"]').first().click(); await idle(page); }));
        await page.mouse.move(W / 2, H / 2);
        results.push(await measure(page, cdp, 'army, scrolled', async () => { for (let i = 0; i < 60; i++) { await page.mouse.wheel(0, i < 30 ? 60 : -60); await page.waitForTimeout(32); } }));
      }
      if (errors.length) console.log('  errors:', errors.slice(0, 3).join(' | '));
      await page.close();
    }
    if (want('fight')) {
      const { page, cdp, errors } = await open(browser, url, fightRun(11, 1), { anim: 'full' });
      await page.locator('[data-act="continue"]').click();
      await page.locator('[data-act="start"]').waitFor();
      results.push(await measure(page, cdp, 'fight lineup, idle', () => idle(page)));
      await page.keyboard.press('F');
      await page.waitForFunction(state, null, { timeout: 30000 });
      await page.waitForTimeout(600);
      results.push(await measure(page, cdp, 'fight, idle', () => idle(page)));
      results.push(await measure(page, cdp, 'fight, pointer over board', () => sweep(page, '.board')));
      await page.mouse.move(2, 2);
      results.push(await measure(page, cdp, 'fight, played', async () => {
        for (let i = 0; i < TURNS * 2; i++) {
          if (await page.evaluate(state) === 'over') break;
          await page.evaluate(act, 11000 + i);
          try { await page.waitForFunction(state, null, { timeout: 30000, polling: 50 }); } catch (e) { errors.push('stuck'); break; }
          await page.waitForTimeout(120);
        }
      }));
      if (errors.length) console.log('  errors:', errors.slice(0, 3).join(' | '));
      await page.close();
    }
  } finally { await browser.close(); server.close(); }
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(results, null, 1));
  if (process.argv.includes('--frames')) for (const r of results) for (const l of r.loafs || []) console.log(r.name, Math.round(l.dur), 'render', Math.round(l.render), 'style+layout', Math.round(l.style), l.scripts.map(s => `${s.inv} -> ${s.src}@${s.at} ${Math.round(s.dur)} (forced ${Math.round(s.layout)})`).join(' ; '));
})();
