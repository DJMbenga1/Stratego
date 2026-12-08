'use strict';
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const Run = require('../js/run.js');

/* Plays a whole run with the AI on both sides of every fight. Choices are
 * random (opts.smart false) or simple and sensible, like a cautious human. */
function autoplay(seed, opts) {
  opts = opts || {};
  const smart = opts.smart !== false;
  const rng = Engine.makeRng(seed);
  const run = Run.newRun({ seed, start: opts.start, deathRule: opts.deathRule });
  let steps = 0;
  const log = [];
  const movers = () => run.army.filter(u => Engine.INFO[u.type].mover).length;
  const shaken = () => run.sanity < run.maxSanity * 0.55;
  while (run.screen !== 'over' && steps++ < 3000) {
    if (run.screen === 'map') {
      const nodes = Run.availableNodes(run);
      assert.ok(nodes.length > 0, 'no reachable node');
      let pick = nodes[Math.floor(rng() * nodes.length)];
      if (smart) {
        const score = id => {
          const k = Run.nodeById(run, id).kind;
          if (k === 'camp') return shaken() ? 5 : 1;
          if (k === 'recruit') return movers() < 6 ? 4 : 2;
          if (k === 'shop') return run.silver >= 40 ? 3 : 1;
          if (k === 'elite') return !shaken() && movers() >= 6 ? 2.5 : 0;
          if (k === 'event') return 1.5;
          return 2;
        };
        pick = nodes.slice().sort((x, y) => score(y) - score(x) + (rng() - 0.5))[0];
      }
      Run.enterNode(run, pick);
      // The lineup step: swap one bench piece in for the first of the lineup (Run.benchSwap works only here), then lock.
      if (Run.inLineup(run)) {
        if (run.fight.bench.length) assert.ok(Run.benchSwap(run, run.fight.lineup[0], run.fight.bench[0]));
        if (Run.lockWhy(run)) assert.ok(Run.benchSwap(run, run.fight.lineup[0], run.army.find(u => u.type !== 'mine' && run.fight.bench.indexOf(u.uid) >= 0).uid));
        assert.ok(Run.lockLineup(run), Run.lockWhy(run) || '');
      }
    } else if (run.screen === 'fight') {
      const f = run.fight, g = f.game;
      if (g.mods.player.masks) {
        const p = g.pieces.find(x => x.owner === 'player' && x.type !== 'warlord' && x.type !== 'banner');
        const fake = p && Object.keys(g.armies.player).find(t => t !== p.type && t !== 'banner');   // no disguise shows the book
        if (fake) assert.ok(Engine.setMask(g, p.id, fake));
      }
      Run.beginFight(run);
      // The bound on plies: 400 under the classic rules, twice that under coordinated turns (two actions a turn).
      const cap = 400 * (g.mods.player.coord || g.mods.enemy.coord ? 2 : 1);
      let plies = 0;
      while (g.phase === 'battle') {
        if (g.turn === 'player') {
          Run.playerMove(run, AI.chooseMove(Engine.viewFor(g, 'player'), { rng }));
        } else Run.enemyMove(run, rng);
        assert.ok(++plies < cap, 'fight did not end');
      }
      const sum = Run.endFight(run);
      log.push(`${sum.kind} ${sum.won ? 'won' : 'lost'} ${sum.name}`);
    } else if (run.screen === 'reward') {
      const o = run.pending.options;
      let i = Math.floor(rng() * o.length);
      if (smart && movers() < 7 && o.some(x => x.kind === 'unit')) i = o.findIndex(x => x.kind === 'unit');
      if (Run.chooseReward(run, i) == null) Run.chooseReward(run, null);
    } else if (run.screen === 'stair') {
      // The stair after a master (pass 4): take what there is room for, then go down.
      for (let k = 0; k < 6 && run.screen === 'stair'; k++) { const i = run.pending.offers.findIndex((o, j) => !Run.stairWhy(run, j)); if (i < 0 || !Run.stairPick(run, i)) break; }
      if (run.screen === 'stair') Run.stairDone(run);
    } else if (run.screen === 'find') {
      // The Dig's find (pass 4): keep one of the relics, or (now and then) leave them.
      Run.takeFind(run, rng() < 0.85 ? Math.floor(rng() * run.pending.find.length) : null);
    } else if (run.screen === 'recruit') {
      Run.recruitPick(run, Math.floor(rng() * run.pending.offers.length));
    } else if (run.screen === 'shop') {
      const p = run.pending;
      if (smart && shaken()) Run.buy(run, 'rest');
      for (let i = 0; i < p.units.length; i++) if (smart ? movers() < 8 : rng() < 0.4) Run.buy(run, 'unit', i);
      for (let i = 0; i < p.relics.length; i++) if (rng() < 0.4) Run.buy(run, 'relic', i);
      Run.leave(run);
    } else if (run.screen === 'tithe') {
      const d = Run.titheDefault(run);
      if (!d || !Run.payTithe(run, d[0], d[1])) { run.pending = null; run.screen = 'map'; }
    } else if (run.screen === 'pact-stair') {
      Run.settlePacts(run);
    } else if (run.screen === 'reading') {
      Run.leave(run);
    } else if (run.screen === 'camp') {
      const pr = run.army.filter(Run.canPromote);
      if (pr.length && !(smart && shaken()) && rng() < 0.5) Run.campTrain(run, pr[0].uid); else Run.campRest(run);
    } else if (run.screen === 'event') {
      const opts = Run.eventOptions(run);
      const ok = opts.map((o, i) => o.ok ? i : -1).filter(i => i >= 0);
      Run.eventChoose(run, ok[Math.floor(rng() * ok.length)]);
      Run.eventDone(run);
    } else throw new Error('Unknown screen ' + run.screen);
    JSON.parse(JSON.stringify(run)); // state must stay plain JSON
  }
  return { run, log, steps };
}

module.exports = { autoplay };
