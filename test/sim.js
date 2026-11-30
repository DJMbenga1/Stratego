'use strict';
/* AI vs AI simulation: how fights end and how long they take.
 * Usage: node test/sim.js [games] [preset]
 */
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');

const games = +process.argv[2] || 200;
const presets = process.argv[3] ? [process.argv[3]] : Object.keys(Engine.PRESETS);

for (const preset of presets) {
  const tally = { player: 0, enemy: 0, draw: 0 };
  const reasons = {};
  let plies = 0, fights = 0, minesHit = 0;
  const t0 = Date.now();
  for (let g = 0; g < games; g++) {
    const rng = Engine.makeRng(g + 1);
    const s = Engine.createGame(preset);
    Engine.placeArmy(s, 'enemy', AI.chooseSetup(s, 'enemy', rng));
    Engine.placeArmy(s, 'player', AI.chooseSetup(s, 'player', rng));
    Engine.startBattle(s);
    while (!s.winner) {
      const ev = Engine.applyMove(s, AI.chooseMove(Engine.viewFor(s, s.turn), { rng }));
      plies++;
      if (ev.attack) { fights++; if (ev.attack.defType === 'mine' && ev.type !== 'sapper') minesHit++; }
    }
    tally[s.winner]++;
    reasons[s.reason] = (reasons[s.reason] || 0) + 1;
  }
  const ms = Date.now() - t0;
  console.log(`${preset}: ${games} games`);
  console.log('  winners  ', tally);
  console.log('  endings  ', reasons);
  console.log(`  avg moves per side ${(plies / games / 2).toFixed(1)}, fights per game ${(fights / games).toFixed(1)}, mine deaths per game ${(minesHit / games).toFixed(2)}`);
  console.log(`  ${(ms / plies).toFixed(2)} ms per AI move`);
}
