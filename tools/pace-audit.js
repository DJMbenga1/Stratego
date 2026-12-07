#!/usr/bin/env node
'use strict';
/* Presentation audit (docs/COMBAT_LAB.md, "Presentation audit (main game)"): where the time goes between your input
 * and the next moment you can act, measured in the browser.
 *
 *   node tools/pace-audit.js [--turns 12] [--fights 3] [--throttle 1] [--anim full,quick,off] [--file] [--json out.json] [--debug]
 *                            [--setup skill] [--root ../other-checkout]
 *
 * It serves the game over http (so the horrors think on their worker; --file also measures file://, where they think
 * in slices on the page), opens Chromium with Playwright, and plays descent fights by clicking the board as a player
 * would: one of your soldiers, then a lit square (an attack about half the time), a second action when the turn allows
 * one, End turn (F) otherwise. The page records its own timing points in window.__pace (js/ui.js paceMark): every event
 * told, every think of the horrors, every scene, every moment the board opens again. This script only reads them.
 * Nothing here changes the game. --setup keeps the setups whose name holds the word (say "skill" for the Floor VI fight
 * at skill 9, the longest thinks); --root serves another checkout of the game (a baseline worktree, say) so two
 * versions can be measured on the same seeds, one after the other, with the same horrors' code. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const arg = (name, dflt) => { const i = process.argv.indexOf('--' + name); return i < 0 ? dflt : process.argv[i + 1]; };
const flag = name => process.argv.indexOf('--' + name) >= 0;
const ROOT = path.resolve(arg('root', path.join(__dirname, '..')));
const SETUP = arg('setup', '');
const Run = require(path.join(ROOT, 'js', 'run.js'));
const TURNS = +arg('turns', 12), FIGHTS = +arg('fights', 3), THROTTLE = +arg('throttle', 1);
const ANIMS = String(arg('anim', 'full')).split(',');
const JSON_OUT = arg('json', null);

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

// A descent fight at its lineup step: Floor I by default, or a deeper floor with the horrors' skill forced.
function fightRun(seed, { act = 1, skill = null, combat } = {}) {
  const run = Run.newRun(Object.assign({ seed, start: 'grandarmy' }, combat ? { combat } : {}));
  if (act > 1) { run.act = act; run.map = Run.generateMap(run); }
  const node = run.map.rows[0][0];
  node.kind = 'fight';
  Run.enterNode(run, node.id);
  Run.lockLineup(run);
  if (skill != null) run.fight.skill = skill;
  return run;
}

// One action as a player: a soldier, then a lit square; else End turn; else pass. Runs in the page.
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
// 'over', 'ready' (the board waits for you), or '' (not yet: a falsy value, so waitForFunction keeps waiting).
const state = () => {
  const st = document.querySelector('.fight-id .st');
  if (document.querySelector('.endcard')) return 'over';
  return st && st.dataset.ready === 'true' ? 'ready' : '';
};

async function playFight(browser, url, run, anim, label) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  if (THROTTLE > 1) { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE }); }
  await page.addInitScript(([saved, anim]) => {
    window.__pace = [];
    localStorage.setItem('facedown.run', JSON.stringify(saved));
    localStorage.setItem('facedown.settings', JSON.stringify({ v: 2, anim, sound: false }));
  }, [run, anim]);
  await page.goto(url);
  await page.locator('[data-act="continue"]').click();
  await page.locator('[data-act="start"]').waitFor();
  await page.keyboard.press('F');
  await page.waitForFunction(state, null, { timeout: 30000 });
  await page.evaluate(() => { window.__pace.length = 0; });
  const acts = [];
  for (let i = 0; i < TURNS * 2; i++) {
    if (await page.evaluate(state) === 'over') break;
    acts.push(await page.evaluate(act, run.seed * 1000 + i));
    try { await page.waitForFunction(state, null, { timeout: 30000, polling: 5 }); } catch (e) { errors.push('stuck: ' + e.message); break; }
  }
  const log = await page.evaluate(() => window.__pace.slice());
  if (flag('debug')) console.log('  acts', acts.join(' '), '| marks', log.length);
  await page.close();
  return { label, anim, acts, log, errors };
}

// Every input of yours to the next moment you can act, cut into what filled it.
function analyse(log) {
  const out = [];
  for (let i = 0; i < log.length; i++) {
    const e = log[i];
    if (e.name !== 'event' || e.side !== 'player') continue;
    let j = i + 1;
    const rec = { t0: e.t, kind: e.attack ? 'attack' : e.action ? 'action' : 'move', foe: [], thinks: [], scenes: [], slides: [] };
    for (; j < log.length; j++) {
      const f = log[j];
      if (f.name === 'ready') { rec.wait = f.t - e.t; break; }
      if (f.name === 'event' && f.side === 'player') break;
      if (f.name === 'event') rec.foe.push(f.t - e.t);
      if (f.name === 'thought') rec.thinks.push(f.ms);
      if (f.name === 'scene') rec.scenes.push(f.ms);
      if (f.name === 'slide') rec.slides.push([f.side, f.ms]);
    }
    if (rec.wait == null) continue;
    rec.handover = rec.foe.length > 0;
    out.push(rec);
  }
  return out;
}
const q = (xs, p) => { if (!xs.length) return null; const s = xs.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const r0 = x => x == null ? '-' : Math.round(x);
function summary(recs) {
  const own = recs.filter(r => !r.handover), hand = recs.filter(r => r.handover);
  const row = (name, xs) => `${name.padEnd(46)} n=${String(xs.length).padStart(3)}  median ${String(r0(q(xs, .5))).padStart(5)}  p90 ${String(r0(q(xs, .9))).padStart(5)}  max ${String(r0(q(xs, 1))).padStart(5)}`;
  const lines = [];
  lines.push(row('your quiet move, turn stays yours: wait', own.filter(r => r.kind === 'move').map(r => r.wait)));
  lines.push(row('your attack, turn stays yours: wait', own.filter(r => r.kind === 'attack').map(r => r.wait)));
  lines.push(row('turn handed over: input -> board open again', hand.map(r => r.wait)));
  lines.push(row('  input -> their first action', hand.map(r => r.foe[0])));
  lines.push(row('  their first -> second action', hand.filter(r => r.foe.length > 1).map(r => r.foe[1] - r.foe[0])));
  lines.push(row('  their last action -> board open', hand.map(r => r.wait - r.foe[r.foe.length - 1])));
  lines.push(row('  one think of theirs (wall time)', hand.flatMap(r => r.thinks)));
  lines.push(row('  their decisions a turn', hand.map(r => r.foe.length)));
  lines.push(row('  scenes (any clash, either side)', recs.flatMap(r => r.scenes)));
  lines.push(row('  slides: yours', recs.flatMap(r => r.slides.filter(s => s[0] === 'player').map(s => s[1]))));
  lines.push(row('  slides: theirs', recs.flatMap(r => r.slides.filter(s => s[0] === 'enemy').map(s => s[1]))));
  return lines.join('\n');
}

(async () => {
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { console.error('Playwright is not installed.'); process.exit(1); }
  const server = await serve();
  const httpUrl = `http://127.0.0.1:${server.address().port}/index.html`;
  const fileUrl = pathToFileURL(path.join(ROOT, 'index.html')).href;
  const browser = await chromium.launch();
  const results = [];
  const setups = [
    { name: 'Floor I fight, combat rules', opts: {} },
    { name: 'Floor VI fight, skill 9, combat rules', opts: { act: 6, skill: 9 } },
    { name: 'Floor I fight, classic rules', opts: { combat: {} } },
  ];
  try {
    for (const anim of ANIMS) for (const where of flag('file') ? ['http', 'file'] : ['http']) for (const s of setups.filter(x => x.name.toLowerCase().includes(SETUP.toLowerCase()))) {
      const recs = [], errors = [];
      for (let k = 0; k < FIGHTS; k++) {
        const run = fightRun(11 + k, s.opts);
        const res = await playFight(browser, where === 'http' ? httpUrl : fileUrl, run, anim, s.name);
        recs.push(...analyse(res.log)); errors.push(...res.errors);
      }
      const head = `${s.name} | anim ${anim} | ${where === 'http' ? 'worker (http)' : 'slices (file://)'}${THROTTLE > 1 ? ` | CPU x${THROTTLE}` : ''}`;
      console.log(`\n${head}\n${summary(recs)}${errors.length ? `\n  errors: ${errors.slice(0, 3).join(' | ')}` : ''}`);
      results.push({ head, recs, errors });
    }
  } finally { await browser.close(); server.close(); }
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(results, null, 1));
})();
