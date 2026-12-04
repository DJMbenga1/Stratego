'use strict';
// Compare two complete game revisions under the same battle and descent policies.
// node tools/playbot/battlefield.js /path/to/checkout [start] [descent|power] > results.json
const path = require('node:path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '../..'));
const Engine = require(path.join(root, 'js/engine.js'));
const Run = require(path.join(root, 'js/run.js'));
const { playFight, playDescent } = require(path.join(root, 'tools/playbot/sim.js'));
const { makePlayer } = require(path.join(root, 'tools/playbot/players.js'));

const builds = {
  grandarmy: { recruits: 'captain colonel major sapper seer runner', relics: 'professional_army forced_march' },
  dig: { recruits: 'sapper sapper sapper runner seer major', relics: 'engineers_union engineers_kit deep_recon', ability: ['sapper', 'wary'] },
  burglars: { recruits: 'assassin assassin runner runner sapper seer', relics: 'soft_shoes false_colors scout_report', ability: ['assassin', 'shade'] },
  order: { recruits: 'martyr martyr runner seer sapper captain', relics: 'conscription captured_orders', rites: ['quietMind', 'lateHour'] },
  kennel: { recruits: 'runner runner runner runner assassin assassin seer', relics: 'conscription human_wave', ability: ['runner', 'fleet'] },
  asylum: { recruits: 'seer seer assassin captain sapper runner', relics: 'scout_report deep_recon last_dispatch', ability: ['seer', 'wary'] },
  works: { recruits: 'colonel colonel colonel sapper captain runner', relics: 'engineers_kit engineers_union breakthrough', ability: ['sapper', 'wary'] },
  watch: { recruits: 'mine mine mine sapper captain runner', relics: 'iron_foundry surveyors_pegs tripwire', ability: ['mine', 'warden'] },
};
const expeditions = Object.keys(builds).filter(start => !process.argv[3] || start === process.argv[3]);
const mode = process.argv[4];
const samples = mode === 'power'
  ? ['opening', 'partial', 'full'].map(stage => ({ floor: 3, terror: 2, stage, kinds: ['fight'], seeds: [21, 22] }))
  : [
  { floor: 1, terror: 0, stage: 'opening' },
  { floor: 2, terror: 2, stage: 'opening' },
  { floor: 3, terror: 2, stage: 'partial' },
  { floor: 4, terror: 4, stage: 'partial' },
  { floor: 5, terror: 4, stage: 'full' },
  { floor: 6, terror: 5, stage: 'full' },
];
const cfg = { search: false, field: 'default' };
const results = [];
for (const start of expeditions) {
  if (mode === 'descent') {
    for (const seed of [1, 2, 3]) results.push(playDescent(seed, 'smart', { ...cfg, start, terror: seed - 1 }));
    continue;
  }
  for (const { floor, terror, stage, kinds = ['fight', 'elite', 'boss'], seeds } of samples) {
    const matches = kinds.flatMap((kind, i) => (seeds || [11 + i + floor * 3]).map(seed => ({ kind, seed })));
    for (const { kind, seed } of matches) {
      const run = Run.newRun({ seed, start, terror });
      run.act = floor;
      run.aiSearchScale = 0;
      const build = builds[start];
      const recruits = build.recruits.split(' ');
      if (stage === 'partial') for (const type of recruits.slice(0, 3)) Run.addUnit(run, type);
      if (stage === 'full') {
        const count = start === 'kennel' ? 13 : 14 - run.army.length;
        for (let n = 0; n < count; n++) Run.addUnit(run, recruits[n % recruits.length]);
      }
      if (stage !== 'opening') {
        const relics = build.relics.split(' ');
        for (const id of stage === 'partial' ? relics.slice(0, 1) : relics) Run.giveRelic(run, id);
        if (stage === 'full') {
          Run.giveRelic(run, 'twin_glass');
          Run.giveRelic(run, 'copying_press');
          if (build.ability) {
            const [type, ability] = build.ability;
            for (const u of run.army.filter(u => u.type === type)) u.quirks.push(ability, ability);
          }
          if (build.rites) run.ritebook.push(...build.rites);
        }
      }
      Run.setupFight(run, { id: run.map.rows[0][0].id, kind });
      const board = run.fight.board;
      const sanityBefore = run.sanity;
      const player = makePlayer('smart', cfg);
      const fight = playFight(run, player, Engine.makeRng(seed * 40503));
      results.push({ seed, stage, terror, board, sanityBefore, ...fight });
    }
  }
}
console.log(JSON.stringify(results));
