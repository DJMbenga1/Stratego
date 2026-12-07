'use strict';
/* The stacking sweep, the npm test tier (docs/STACKING.md 12, item 4): every relic that reaches a fight, and every
 * ability on a piece it fits, held twenty times by both sides at once, one fight each on a board that rotates through
 * the six floors; then one fight with everything twenty times and two Twin Glasses and two Copying Presses on the
 * player's side. Each simulation has a step budget, throws nothing, keeps every fact and zone true after every move and
 * action, and checks runtime against a per-step allowance and its twin with nothing held. The full grid (n = 1, 2,
 * 5 and 20, either side, every fitting piece, every floor, doublers on and off) is npm run sweep (test/sweep.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('./sweep-kit.js');

function check(spec, label, perStep) {
  const r = K.sweepFight(spec);
  assert.equal(r.bad, null, `${label}: ${r.bad}`);
  if (r.ms > 5000) {
    const base = K.sweepFight({ seed: spec.seed, floor: spec.floor, sides: {} });
    assert.ok(!K.slowSweep(r, base, perStep), `${label}: ${r.ms} ms for ${r.plies} steps against ${base.ms} ms for ${base.plies} steps`);
  }
  return r;
}

test('the sweep: every relic held twenty times by both sides, one fight each, every floor in turn', () => {
  K.RELIC_IDS.forEach((id, i) => {
    const side = { relics: [id], n: 20 };
    check({ seed: 500 + i, floor: K.FLOORS[i % K.FLOORS.length], sides: { player: side, enemy: side } }, id);
  });
});

test('the sweep: every ability twenty times on a piece it fits, both sides, one fight each', () => {
  K.ABILITY_IDS.forEach((q, i) => {
    const t = K.fitting(q)[0];
    const side = { abilities: [[q, t]], n: 20 };
    check({ seed: 700 + i, floor: K.FLOORS[i % K.FLOORS.length], sides: { player: side, enemy: side } }, `${q} on the ${t}`);
  });
});

test('the sweep: everything twenty times, two Twin Glasses and two Copying Presses on the player\'s side', () => {
  const abilities = [];
  const used = {};
  for (const q of K.ABILITY_IDS) {
    // Spread the abilities over the army, a type each where one is free.
    const t = K.fitting(q).find(x => !used[x]) || K.fitting(q)[0];
    used[t] = true;
    abilities.push([q, t]);
  }
  // Every flagged ability plays under its flag here (the action economy's pass 2, docs/ACTION_ECONOMY.md 12): some forty
  // more abilities in play make a step about a fifth heavier than the fight was before them, so its allowance is 16 ms a
  // step, not 12.5. It still catches a runaway (the Copying Press saturating a kept action's count once hung it).
  // The revised catalog's relics (js/catalog-relics.js) make it heavier again: about 15 ms a step without them, 17.5 to
  // 20 with them (measured on one machine, run to run), chiefly the Cartographer's Eye, which at these counts shows every
  // hidden horror as the fight starts, so the horrors' search weighs a board it knows (the catalog's own code is a
  // quarter of a percent of the profile). The catalog's batch F (its kept and given actions) makes it heavier again: the
  // horrors, holding five Locksmith's Hands, take up to five more moves a turn, and each is weighed twice (stand down,
  // then the move: js/ai.js chooseStandDown, chooseMove), on a fight that runs 940 steps where it ran 755; with the
  // bank's listing made once a soldier (js/revisions.js stepsTo) that is 24 to 26 ms a step on one machine. Its allowance
  // is 32 ms, a margin over that noise; a runaway is many times it.
  const r = check({ seed: 901, floor: 'f4a', sides: { player: { relics: K.RELIC_IDS, n: 20, abilities, glass: 2, press: 2 }, enemy: { relics: K.RELIC_IDS, n: 5 } } }, 'everything', 32);
  assert.ok(r.plies > 0);
});
