'use strict';
/* The Battle Laboratory (docs/COMBAT_LAB.md, js/lab.js): every expedition and board sets up, the classic fight is
 * untouched with every switch off, a lab fight never reaches progression, and a recorded fight replays exactly. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const Lab = require('../js/lab.js');

// A seeded player that plays any legal move of its own view, attacking when it can about half the time.
function seededPlayer(seed) {
  const rng = Engine.makeRng(seed);
  return g => {
    const legal = Engine.legalMoves(Engine.viewFor(g, 'player'), 'player').filter(m => m.pieceId);
    if (!legal.length) return null;
    const att = legal.filter(m => m.attack);
    const pool = att.length && rng() < 0.5 ? att : legal;
    const m = pool[Math.floor(rng() * pool.length)];
    return { pieceId: m.pieceId, r: m.r, c: m.c };
  };
}
// Plays a lab fight to its end (or a ply cap), recording telemetry as the interface does. Returns the record.
function playLab(run, playerSeed, maxPlies = 300) {
  run.aiSearchScale = 0;
  assert.ok(Run.lockLineup(run), Run.lockWhy(run));
  const g = run.fight.game;
  let now = 0;
  const T = Lab.newTelemetry(run, 'test', now);
  Run.beginFight(run);
  Lab.tBegin(T, g, now += 5);
  const pick = seededPlayer(playerSeed);
  for (let ply = 0; g.phase === 'battle' && ply < maxPlies; ply++) {
    if (g.turn === 'enemy') {
      Lab.tState(T, 'ai', now += 3);
      const ev = Run.enemyMove(run);
      Lab.tState(T, 'present', now += 2);
      Lab.tEvent(T, g, ev, now);
      Lab.tState(T, 'decide', now += 1);
      continue;
    }
    const mv = pick(g);
    if (!mv) break;
    Lab.tClick(T, 'select', now += 7);
    const ev = Run.playerMove(run, mv);
    Lab.tEvent(T, g, ev, now += 1, { move: mv });
  }
  return { T: Lab.tEnd(T, g, run, now += 1), g };
}

test('the switch catalog: ten rule switches the engine installs, seven interface switches', () => {
  assert.deepEqual(Lab.RULE_IDS, Engine.EXP_RULES);
  assert.equal(Lab.UI_IDS.length, 7);
  for (const x of Lab.RULE_SWITCHES.concat(Lab.UI_SWITCHES)) assert.ok(x.name && x.text, x.id);
  const d = Lab.defaults();
  assert.ok(Lab.RULE_IDS.every(id => d.exp[id] === false), 'every rule switch starts off');
  assert.ok(Lab.UI_IDS.every(id => d.ui[id] === true), 'every interface switch starts on');
});

test('normalize: unknown choices drop, numbers clamp, an encounter or master of another floor is refused', () => {
  const c = Lab.normalize({ start: 'nobody', act: 9, kind: 'boss', boss: 'curator', encounter: 'The Pulpit', terror: 8, seed: -4,
    army: 'huge', exp: { coord: 1, nonsense: true }, ui: { keepSel: false }, custom: { units: ['captain', 'banner', 'dragon'], relics: ['twin_glass', 'nope'] } });
  assert.equal(c.start, 'grandarmy');
  assert.equal(c.act, 6);
  assert.equal(c.boss, null, 'the Curator keeps floor I, not VI');
  assert.equal(c.encounter, null);
  assert.equal(c.terror, 5);
  assert.equal(c.seed, 0);
  assert.equal(c.army, 'opening');
  assert.deepEqual(Lab.expOf(c), { coord: 1 });
  assert.equal(c.ui.keepSel, false);
  assert.equal(c.ui.routes, true);
  assert.deepEqual(c.custom.units, ['captain']);
  assert.deepEqual(c.custom.relics, ['twin_glass']);
  assert.ok(!('nonsense' in c.exp));
});

test('every expedition, opened or not, sets up at every army stage, and the switches reach both sides', () => {
  for (const start of Lab.STARTS) for (const army of ['opening', 'moderate', 'full']) {
    const run = Lab.buildRun({ start, army, act: 2, exp: { coord: true, forward: true, probe: true } }, 31);
    assert.ok(Run.lockLineup(run), `${start} ${army}: ${Run.lockWhy(run)}`);
    const m = run.fight.game.mods;
    assert.ok(m.player.exp_coord && m.enemy.exp_coord, start);
    assert.ok(!m.player.exp_forward && m.enemy.exp_forward, 'forward deployment is the horrors\' own');
    assert.equal(run.startId, start);
  }
});

test('every master and encounter sets up on the laboratory boards (6x6, 5x8, 6x8), hosts trimmed to fit', () => {
  for (const board of Lab.LAB_BOARDS) {
    const B = Engine.BOARDS[board];
    assert.ok(B && B.deployRows === 2, board);
    for (let act = 1; act <= 6; act++) {
      for (const boss of C.BOSS_POOL[act]) {
        const run = Lab.buildRun({ start: 'kennel', kind: 'boss', act, boss, board, army: 'full' }, 40 + act);
        assert.ok(Run.lockLineup(run), `${board} ${boss}`);
        assert.equal(run.fight.boss, boss);
        assert.equal(run.fight.game.cols, B.cols);
        assert.equal(run.fight.game.rows, B.rows);
      }
      for (const name of Lab.options({ act, kind: 'elite' }).encounters) {
        const run = Lab.buildRun({ start: 'works', kind: 'elite', act, encounter: name, board }, 50 + act);
        assert.equal(run.fight.name, name);
        assert.ok(Run.lockLineup(run), `${board} ${name}`);
      }
    }
  }
});

test('classic control: with every switch off, a lab fight is the descent\'s fight, move for move', () => {
  for (const [start, act, kind, seed] of [['grandarmy', 1, 'fight', 3], ['burglars', 3, 'elite', 8], ['order', 4, 'boss', 12], ['watch', 6, 'fight', 21]]) {
    const lab = Lab.buildRun({ start, act, kind }, seed);
    // The same fight made the descent's way, with no lab at all.
    const plain = Run.newRun({ seed, start, terror: 0 });
    plain.act = act;
    Run.setupFight(plain, { id: 'lab', kind });
    assert.equal(lab.fight.board, plain.fight.board);
    assert.equal(lab.fight.name, plain.fight.name);
    assert.deepEqual(lab.fight.host, plain.fight.host);
    for (const r of [lab, plain]) { r.aiSearchScale = 0; Run.lockLineup(r); Run.beginFight(r); }
    const A = lab.fight.game, B = plain.fight.game;
    assert.deepEqual(JSON.parse(JSON.stringify(A)), JSON.parse(JSON.stringify(B)), `${start} ${act} ${kind}: the games match`);
    const pa = seededPlayer(seed), pb = seededPlayer(seed);
    for (let ply = 0; ply < 80 && A.phase === 'battle'; ply++) {
      if (A.turn === 'enemy') { Run.enemyMove(lab); Run.enemyMove(plain); }
      else { Run.playerMove(lab, pa(A)); Run.playerMove(plain, pb(B)); }
      assert.equal(Lab.stateHash(A), Lab.stateHash(B), `${start}: ply ${ply}`);
    }
    assert.ok(!Object.keys(A.mods.player).concat(Object.keys(A.mods.enemy)).some(k => k.startsWith('exp_')));
  }
});

test('telemetry: the time split adds up, counts follow the events, and a recorded fight replays exactly', () => {
  for (const [exp, seed] of [[{}, 5], [{ coord: true, support: true }, 6], [{ pressure: true, exploit: true }, 7]]) {
    const run = Lab.buildRun({ start: 'grandarmy', act: 2, exp }, seed);
    const { T, g } = playLab(run, seed);
    assert.equal(T.result.winner, g.winner || null);
    const total = Lab.STATES.reduce((a, k) => a + T.ms[k], 0);
    assert.equal(total, T.endAt - T.t0, 'every moment is in one state');
    assert.equal(T.timing.locked, T.ms.ai + T.ms.present);
    assert.equal(T.moves.player.quiet + T.moves.player.attacks, T.replay.inputs.length);
    assert.equal(T.casualties.enemy, g.pieces.filter(p => p.owner === 'enemy' && !p.alive).length);
    assert.ok(T.turns.player > 0 && T.clicks.select === T.replay.inputs.length);
    if (exp.coord) assert.ok(T.sequences > 0, 'coordinated turns make sequences');
    const entry = Lab.logEntry(T);
    assert.ok(!('seenPos' in entry) && !('known' in entry));
    const R = Lab.replay(entry.replay, { searchScale: 0 });
    assert.ok(R.ok, `replay ${JSON.stringify(exp)}: ${R.why || ''} ${R.hash} vs ${T.replay.hash}`);
    assert.equal(R.used, R.of);
  }
});

test('ratings and the log: kept in range, capped, summarized', () => {
  const run = Lab.buildRun({ start: 'dig', act: 1 }, 9);
  const { T } = playLab(run, 9, 40);
  Lab.tRate(T, { enjoyment: 7, pacing: 0, agency: '3', note: '  quick  ' });
  assert.deepEqual(T.ratings, { enjoyment: 5, pacing: 1, agency: 3 });
  assert.equal(T.note, 'quick');
  let log = [];
  for (let i = 0; i < Lab.LOG_MAX + 5; i++) log = Lab.appendLog(log, T);
  assert.equal(log.length, Lab.LOG_MAX);
  const S = Lab.summarize(log);
  assert.equal(S.n, Lab.LOG_MAX);
  assert.equal(S.r_enjoyment, 5);
});

test('isolation: the laboratory reads and writes no storage of its own, and the interface never saves or records a lab run', () => {
  const lab = fs.readFileSync(path.join(__dirname, '../js/lab.js'), 'utf8');
  assert.ok(!/localStorage|facedown\./.test(lab), 'lab.js is pure');
  assert.ok(Object.values(Lab.KEYS).every(k => k.startsWith('nouwm.lab.')));
  const ui = fs.readFileSync(path.join(__dirname, '../js/ui.js'), 'utf8');
  assert.match(ui, /function saveRun\(\) \{[^}]*run\.lab\) return;/);
  assert.match(ui, /function recordRunEnd\(\) \{[\s\S]{0,200}run\.lab\) return;/);
  // A lab run is a run: the descent's own fields are there, so nothing downstream needs a lab case.
  const run = Lab.buildRun({ start: 'asylum', act: 5, kind: 'elite', sanity: 3 }, 4);
  assert.equal(run.mode, 'run');
  assert.equal(run.sanity, 3);
  assert.ok(run.lab && run.lab.seed === 4);
});

test('the page, the worker and the one-file build load the experiments; only the page loads the laboratory', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.ok(html.indexOf('js/rules.js') < html.indexOf('js/experiments.js'));
  assert.ok(html.indexOf('js/run.js') < html.indexOf('js/lab.js') && html.indexOf('js/lab.js') < html.indexOf('js/ui.js'));
  const worker = fs.readFileSync(path.join(__dirname, '../js/horror-worker.js'), 'utf8');
  assert.match(worker, /'rules', 'experiments'/);
  assert.ok(!/'lab'/.test(worker));
  const build = fs.readFileSync(path.join(__dirname, '../tools/build-artifact.js'), 'utf8');
  assert.match(build, /'rules', 'experiments'/);
});
