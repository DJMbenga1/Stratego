'use strict';
/* The sound library in the game (js/sound/, js/audio.js; owner, 8 Dec 2026): every sound of the Sound Lab has the
 * owner's decision or waits on a round still to come, a name of the library plays the version chosen (silence plays
 * nothing, a sound not chosen yet the older one it replaces), the floor music follows the menus, a descent's map, a
 * fight and a master's fight, the Music setting stops it, and a recording named in js/sound/music-files.js plays in
 * place of a floor's theme. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const { pathToFileURL } = require('node:url');
let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { chromium = null; }

const ROOT = path.join(__dirname, '..');
const GAME_URL = process.env.STRATEGO_TEST_URL || pathToFileURL(path.join(ROOT, 'index.html')).href;
// The library's files in the order index.html loads them.
const LIB = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/js\/sound\/[a-z0-9-]+\.js/g);

// Values made in the sandbox are compared as plain data (another realm's arrays are not deep-equal to ours).
const plain = x => JSON.parse(JSON.stringify(x));
function load() {
  const sb = { console, Math, Object, Array, JSON, Float32Array, Promise, setTimeout, clearTimeout, setInterval, clearInterval };
  sb.self = sb;
  vm.createContext(sb);
  for (const f of LIB.concat(['js/audio.js'])) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sb, { filename: f });
  return sb;
}

test('index.html loads the whole library before js/audio.js, and the Sound Lab page loads the same files', () => {
  const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(LIB.length >= 12, LIB.join(' '));
  assert.ok(page.indexOf(LIB[LIB.length - 1]) < page.indexOf('js/audio.js'));
  const files = fs.readdirSync(path.join(ROOT, 'js', 'sound')).map(f => 'js/sound/' + f);
  assert.deepEqual(files.filter(f => !LIB.includes(f)), [], 'every file in js/sound/ is loaded');
  const lab = fs.readFileSync(path.join(ROOT, 'tools', 'sound-lab', 'index.html'), 'utf8');
  for (const f of LIB.filter(f => !/music-files/.test(f))) assert.ok(lab.includes('../../' + f), `the lab loads ${f}`);
});

test('every sound and floor has the owner\'s decision or waits on a round to come, and every pick names a variant there is', () => {
  const { Lab, FD } = load();
  const P = Lab.PICKS;
  for (const s of Lab.sounds) {
    const p = P[s.id];
    assert.ok(p, `${s.id} has a decision`);
    if (p.pick === 'again') { assert.ok(p.round >= 3, `${s.id} waits on round ${p.round}`); continue; }
    if (p.pick === 'silence') continue;
    assert.ok(s.variants[p.pick], `${s.id}: ${p.pick} is one of ${Object.keys(s.variants)}`);
    assert.equal(FD.Audio.chosen(s.id), p.pick);
  }
  for (const t of Lab.tracks) assert.equal(P['music:' + t.id].pick, 'keep', `${t.id} kept`);
  for (const k of Object.keys(P)) assert.ok(k.startsWith('music:') ? Lab.tracks.some(t => 'music:' + t.id === k) : Lab.sounds.some(s => s.id === k), `${k} is a sound or a floor`);
  assert.equal(FD.Audio.chosen('ui-hover'), 'silence', 'the owner: "Silence."');
  assert.equal(FD.Audio.chosen('brd-thinking'), 'silence', 'the owner: "Remove the tick while the horrors think."');
  assert.deepEqual(plain(Lab.sounds.filter(x => P[x.id].pick === 'again').map(x => x.id)), [], 'nothing waits on a round to come');
  // A sound waiting on a round to come plays the older sound it replaces, if it has one.
  for (const s of Lab.sounds.filter(x => P[x.id].pick === 'again')) assert.ok(!s.now || FD.Audio.names().includes(s.now), `${s.id} falls back to ${s.now}`);
  // One theme a floor, each with three levels.
  assert.deepEqual(plain(Lab.tracks.map(t => t.floor).sort()), [1, 2, 3, 4, 5, 6]);
});

test('a recording named in js/sound/music-files.js: one file, a file a level (a level left out plays the one below), stems, volume', () => {
  const { FD } = load();
  const A = FD.Audio;
  assert.deepEqual(plain(Object.keys(FD.MUSIC_FILES).filter(k => /^floor/.test(k)).map(k => FD.MUSIC_FILES[k])), [null, null, null, null, null, null], 'every floor plays its own theme as shipped');
  for (let f = 1; f <= 6; f++) assert.equal(A.recordingFor(f), null);
  FD.MUSIC_FILES.floor2 = 'audio/f2.mp3';
  assert.deepEqual(plain(A.recordingFor(2)), { files: ['audio/f2.mp3', 'audio/f2.mp3', 'audio/f2.mp3'], stems: false, volume: 0.14 });
  FD.MUSIC_FILES.floor3 = { map: 'audio/m.ogg', master: 'audio/x.ogg', volume: 0.3 };
  assert.deepEqual(plain(A.recordingFor(3)), { files: ['audio/m.ogg', 'audio/m.ogg', 'audio/x.ogg'], stems: false, volume: 0.3 });
  FD.MUSIC_FILES.floor4 = { fight: 'audio/d.ogg', stems: true };
  assert.deepEqual(plain(A.recordingFor(4)), { files: ['audio/d.ogg', 'audio/d.ogg', 'audio/d.ogg'], stems: true, volume: 0.14 });
  FD.MUSIC_FILES.volume = 2;
  assert.equal(A.recordingFor(2).volume, 1, 'no louder than the element can play');
});

/* The library's sounds left unwired, each with its reason. Everything else the game plays at its moment (js/ui.js). */
const UNWIRED = {
  'ui-set-out': 'Set out is the descent\'s start, and its sting (sting-set-out) is that moment\'s one sound.',
  'cond-stalemate': 'the apart count is never shown before the fight ends (js/engine.js, the apart rule: nothing is said before the end).',
  'exp-burg-take': 'counted into the silver as the fight ends, under the end card\'s sting: no moment of its own on the screen.',
  'exp-works-part': 'counted as the fight ends, under the end card\'s sting: no moment of its own on the screen.',
  'exp-order-tidemark': 'taken in the Binding itself, whose own sound (exp-order-binding) plays.',
  'exp-asy-held': 'a standing limit on a horror\'s moves, never an event.',
  'exp-works-rest': 'an engine resting is a turn it does not move: no event to play it on.',
  'san-rout': 'the rout\'s sanity is paid inside a fall\'s toll (one float, san-toll).',
  'occ-pact-pays': 'a pact pays out inside js/run.js, with no event the screen tells.',
};
// Ids the game builds from a family's prefix: the pressure's stage, a master's own waking.
const FAMILIES = [['cond-pressure-', /^cond-pressure-[1-4]$/], ['hor-wake-', /^hor-wake-/]];

test('every library sound but the silent ones is played by the game (named in js/ui.js), or listed as left unwired with its reason', () => {
  const { Lab, FD } = load();
  const ui = fs.readFileSync(path.join(ROOT, 'js', 'ui.js'), 'utf8');
  const named = id => ui.includes(`'${id}'`) || FAMILIES.some(([prefix, re]) => re.test(id) && ui.includes(`'${prefix}' +`));
  const missing = [];
  for (const s of Lab.sounds) {
    if (FD.Audio.chosen(s.id) === 'silence') { assert.ok(!(s.id in UNWIRED), `${s.id} is silent: no reason needed`); continue; }
    if (s.id in UNWIRED) { assert.ok(!named(s.id), `${s.id} is listed as unwired but the game plays it`); assert.ok(UNWIRED[s.id].length > 10, s.id); continue; }
    if (!named(s.id)) missing.push(s.id);
  }
  assert.deepEqual(missing, [], 'played nowhere and given no reason');
  for (const id of Object.keys(UNWIRED)) assert.ok(Lab.sounds.some(s => s.id === id), `${id} is a sound of the library`);
  // Every master's own waking is a master of the game's (the family's prefix builds it from the fight's master).
  const C = require('../js/content.js');
  for (const s of Lab.sounds.filter(x => /^hor-wake-/.test(x.id))) assert.ok(C.BOSSES[s.id.slice(9)], `${s.id} names a master`);
  // The game asks the library for every sound by name: no moment is left on the older synth's beeps (round 4 gave each
  // its own). Names built from a family's prefix are the families above.
  const asked = [...ui.matchAll(/(?:SND\.play|cheer)\(\s*'([a-z0-9-]+)'/g)].map(m => m[1]);
  assert.ok(asked.length > 100, 'the interface asks for its sounds by name');
  assert.deepEqual([...new Set(asked.filter(n => !Lab.sounds.some(x => x.id === n)))], [], 'every sound asked for is in the library');
  for (const m of ui.matchAll(/sound: '([a-z0-9-]+)'/g)) assert.ok(Lab.sounds.some(x => x.id === m[1]), `an omen's ${m[1]} is in the library`);
});

test('in the game: the floor music follows the menus, a descent\'s map and a fight, the Music setting, and a named recording', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      const Made = window.Audio;
      window.__tracks = [];
      window.Audio = function (src) { const a = new Made(src); window.__tracks.push(a); return a; };
    });
    await page.goto(GAME_URL);
    const state = () => page.evaluate(() => FD.Audio.musicState());
    let s = await state();
    assert.deepEqual([s.want.floor, s.floor], [null, null], 'none on the title');
    await page.locator('[data-act="quick"]').click();
    await page.waitForFunction(() => FD.Audio.musicState().floor === 1);
    s = await state();
    assert.deepEqual([s.floor, s.level, s.kind], [1, 1, 'synth'], 'a single fight: its floor\'s theme at the fight\'s level');
    // A library sound plays the version chosen; the hover is silent; a sound waiting on round 3 plays the older one.
    assert.deepEqual(await page.evaluate(() => [FD.Audio.play('clash-lose'), FD.Audio.play('ui-hover')]), [true, false]);
    // The Floor music setting.
    await page.evaluate(() => { FD.Audio.musicOn = false; FD.Audio.refresh(); });
    assert.equal((await state()).floor, null, 'Floor music off: none');
    await page.evaluate(() => { FD.Audio.musicOn = true; FD.Audio.refresh(); });
    assert.equal((await state()).floor, 1);
    // A recording named for the floor plays instead of its theme, at the volume asked.
    await page.evaluate(() => { FD.MUSIC_FILES.floor1 = { map: 'audio/the-door-that-should-not-open.mp3', volume: 0.2 }; FD.Audio.music(null); FD.Audio.music(1, 1); });
    s = await state();
    assert.equal(s.kind, 'file');
    await page.waitForFunction(() => window.__tracks.some(a => /the-door/.test(a.src) && !a.paused && a.volume > 0.19), null, { timeout: 8000 });
    await page.evaluate(() => { FD.MUSIC_FILES.floor1 = null; FD.Audio.music(null); });
    // A descent: the map plays Floor I's theme at the map's level.
    await page.goto(GAME_URL);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.locator('[data-act="starts"]').click();
    await page.locator('[data-act="begin"]').click();
    await page.waitForFunction(() => FD.Audio.musicState().floor === 1);
    s = await state();
    assert.deepEqual([s.floor, s.level, s.kind], [1, 0, 'synth'], 'the map and its rooms');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

/* The music breathes (owner, 8 Dec 2026: "the music in battles/map drones a bit too much ... make it fade away and come
 * back quietly, or respond to moments of action"; js/audio.js BREATH). With its numbers shortened: a theme plays, fades
 * away to a rest, and comes back quietly; a fight's drums follow the heat of the action, which cools; a clash in a rest
 * calls the music back at once, in a fight, never on the map; a fight beginning calls it back too. */
test('in the game: the floor music rests and comes back, and a fight\'s drums follow the action', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(GAME_URL);
    await page.locator('[data-act="quick"]').click();
    await page.waitForFunction(() => FD.Audio.musicState().floor === 1);
    const state = () => page.evaluate(() => FD.Audio.musicState());
    // Shorter breaths, and a fresh theme to take them.
    await page.evaluate(() => {
      Object.assign(FD.Audio.breath, { play: [1, 1], out: 0.6, rest: [1.5, 1.5], back: 0.6, rise: 0.6, wake: 0.3, heatHalf: 1 });
      FD.Audio.music(null); FD.Audio.music(1, 1);
    });
    let s = await state();
    assert.deepEqual([s.floor, s.level, s.phase], [1, 1, 'play']);
    assert.ok(s.heat >= 0.5, 'a fight begins warm');
    // A clash warms the heat, and the fight's layer rises above its bed toward full.
    await page.evaluate(() => { FD.Audio.stir('clash'); FD.Audio.stir('fall'); });
    s = await state();
    assert.ok(s.heat > 0.9, `a clash and a fall warm it: ${s.heat}`);
    await page.waitForFunction(() => FD.Audio.musicState().layers.fight > 0.7, null, { timeout: 5000 });
    // Quiet: the heat cools, the theme rests (silent), and its drums sink to their bed.
    await page.waitForFunction(() => FD.Audio.musicState().phase === 'rest', null, { timeout: 15000 });
    await page.waitForFunction(() => FD.Audio.musicState().presence < 0.15, null, { timeout: 5000 });
    s = await state();
    assert.ok(s.heat < 0.35, `cooled: ${s.heat}`);
    assert.ok(s.layers.fight < 0.7, `the drums sink toward their bed: ${s.layers.fight}`);
    // A clash in the rest calls it back at once.
    await page.evaluate(() => FD.Audio.stir('clash'));
    assert.equal((await state()).phase, 'play');
    await page.waitForFunction(() => FD.Audio.musicState().presence > 0.5, null, { timeout: 5000 });
    // Left alone, it rests and comes back of itself.
    await page.waitForFunction(() => FD.Audio.musicState().phase === 'rest', null, { timeout: 15000 });
    await page.waitForFunction(() => FD.Audio.musicState().phase === 'play', null, { timeout: 15000 });
    // On the map a clash never calls it back; a fight beginning does.
    await page.evaluate(() => { FD.Audio.music(null); FD.Audio.music(1, 0); });
    await page.waitForFunction(() => FD.Audio.musicState().phase === 'rest', null, { timeout: 15000 });
    await page.evaluate(() => FD.Audio.stir('clash'));
    assert.equal((await state()).phase, 'rest', 'the map keeps its rest');
    await page.evaluate(() => FD.Audio.music(1, 1));
    s = await state();
    assert.deepEqual([s.phase, s.level], ['play', 1], 'a fight beginning calls it back');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('the fight tells the music its moments: a move, a clash, a fall, an action, a master waking', () => {
  const ui = fs.readFileSync(path.join(ROOT, 'js', 'ui.js'), 'utf8');
  assert.match(ui, /SND\.stir\(ev\.woke \? 'wake' : ev\.attack \? 'clash' : ev\.action \? 'action' : ev\.pass \? null : 'move'\)/);
  assert.match(ui, /SND\.stir\('fall'\)/);
});
