'use strict';
/* The Battle Laboratory (docs/ACTION_ECONOMY.md section 9): one fight per seed for each archetype build, played twice on
 * the same seed, once under the classic rules (Run.setFlags 'classic': every flag off) and once under the base rules
 * (every flag, as every descent plays them), so that each pair differs only by the action economy and the rules built on it. Reads the playbot's fight records (tools/playbot/sim.js) and writes a table.
 *
 * node tools/playbot/lab.js [--seeds 6] [--floor 3] [--kind naive|smart] [--only swarm,elite] [--out docs/combat-results/LAB.md]
 *
 * The builds name no archetype to the player: they exist only here, as controls. Each is a party and the relics that
 * build leans on, and for the pass-2 builds the abilities its pieces hold (cfg.quirks, [type, ability] pairs); nothing in
 * the game deals rewards by archetype. */
const fs = require('fs');
const path = require('path');
const { playFloorFight } = require('./sim.js');

const ARCHETYPES = {
  swarm: { start: 'kennel', relics: ['reserve_battalion', 'second_line', 'peoples_army', 'human_wave'], extra: ['assassin', 'martyr', 'runner'] },
  elite: { start: 'grandarmy', relics: ['officers_commission', 'professional_army', 'gilded_standard', 'fourth_regiment'] },
  champion: { start: 'grandarmy', relics: ['iron_resolve', 'blood_on_bayonet', 'executioners_contract'] },
  mobileTraps: { start: 'watch', relics: ['walking_wards', 'tripwire', 'dynamite', 'watchmans_chalk'] },
  actionEngine: { start: 'grandarmy', relics: ['breakthrough', 'vengeance', 'the_opening', 'generals_whistle', 'forced_march'] },
  sacrifice: { start: 'order', relics: ['martyrs_testament', 'funeral_bell', 'last_will', 'conscription'] },
  recon: { start: 'asylum', relics: ['red_catalogue', 'perfect_reading', 'captured_orders', 'deep_recon'] },
  mutations: { start: 'library', relics: ['grimoire', 'psalm', 'elder_sign'] },
  formations: { start: 'grandarmy', relics: ['spearhead', 'shield_wall', 'killing_field', 'officers_guard'] },
  assassination: { start: 'burglars', relics: ['silver_dagger', 'black_powder', 'red_fuse', 'anatomical_studies'] },
  economic: { start: 'works', relics: ['letters_of_credit', 'benefactor', 'investigators_reward', 'gilded_blade', 'broken_spring'] },
  hybrid: { start: 'dig', relics: ['rolling_advance', 'second_muster', 'hunting_ledger', 'pincer'] },
  // Pass 2 (docs/ACTION_ECONOMY.md section 12): builds that hold the new and converted abilities, the Works' fittings, the
  // Watch's refits and the mutation forms. Off, each held ability is inert; on, it plays as its flag writes it.
  newAbilities: { start: 'grandarmy', relics: [], quirks: [['runner', 'quickstep'], ['seer', 'fieldScout'], ['assassin', 'readiedBlade'],
    ['sapper', 'vanguard'], ['seer', 'chainScout'], ['captain', 'opportunist'], ['major', 'relentless'], ['warlord', 'commandingPresence'],
    ['runner', 'unseenHand'], ['martyr', 'deathlessAdvance'], ['captain', 'perfectInstinct']] },
  conversions: { start: 'grandarmy', relics: [], quirks: [['assassin', 'patientHunter'], ['captain', 'standardBearer'], ['sapper', 'groundreader'],
    ['runner', 'cartographer'], ['seer', 'signaller'], ['major', 'warden'], ['martyr', 'bodyguard'], ['warlord', 'recruiter']] },
  steamWorks: { start: 'works', relics: [], quirks: [['captain', 'pressureChamber'], ['sapper', 'reinforcedPiston'], ['runner', 'auxiliaryDrive'],
    ['assassin', 'emergencyValve'], ['warlord', 'synchronizedGears'], ['seer', 'counterweight']] },
  trapRefits: { start: 'watch', relics: [], quirks: [['mine', 'reinforcedSpring'], ['mine', 'foldingMechanism'], ['mine', 'signalBell'], ['mine', 'ratchet']] },
  mutationForms: { start: 'library', relics: [], quirks: [['runner', 'gills'], ['assassin', 'manyJointed'], ['seer', 'lidless'], ['sapper', 'paleHunger']] },
};

function parse(argv) {
  const a = {};
  for (let i = 2; i < argv.length; i++) a[argv[i].replace(/^--/, '')] = argv[++i];
  return a;
}

// One fight's numbers (tools/playbot/sim.js playFight's record).
function measure(t, ms) {
  const fired = t.fired || {};
  const grantRules = ['breakthrough', 'chain', 'vengeance', 'marshalOrder', 'theOpening', 'funeralBell', 'redFuse', 'lockstep', 'fleet', 'steam',
    'xForcedMarch', 'xBlackPowder', 'xBayonet', 'xWhistle', 'xRedCatalogue', 'xKillingField', 'xSpearhead', 'xOfficersGuard', 'xFourthRegiment',
    'xLastWill', 'xPerfectReading', 'xGrandArmy', 'xExpeditions', 'xAbilities', 'drawBanked', 'forcedMarch', 'overdrive',
    // Pass 2 (js/expansions.js, docs/ACTION_ECONOMY.md section 12).
    'xNewAbilities', 'xConversions', 'xGrandArmyVeterans', 'xDig', 'xBurglars', 'xOrder', 'xKennel', 'xAsylum', 'xWorks', 'xWatch', 'xMutations'];
  const synergy = Object.entries(fired).filter(([k]) => grantRules.indexOf(k.split('|')[0]) >= 0 && k.endsWith('|player')).reduce((n, [, v]) => n + v, 0);
  const declined = ['decline', 'standDown', 'stay', 'declineAll'].reduce((n, k) => n + (fired[k + '|player'] || 0), 0);
  const turns = t.turns || 0;
  // The combat telemetry's own count of the player's moves in each of its turns (sim.js cmbTurn).
  const S = (t.cmb && t.cmb.side && t.cmb.side.player) || {};
  const playerMoves = Object.entries(S.movesPerTurn || {}).reduce((n, [k, v]) => n + (+k) * v, 0);
  const playerTurns = Object.values(S.movesPerTurn || {}).reduce((n, v) => n + v, 0);
  return {
    won: t.won ? 1 : 0, turns, attacks: (t.attacks || []).length,
    actionsPerTurn: playerTurns ? playerMoves / playerTurns : 0,
    synergy, declined, grantActs: t.grantActs || 0,
    casualties: (t.myDead || []).length, clicks: (S.decisions || 0) + Object.values(t.actions || {}).reduce((n, v) => n + v, 0),
    cands: t.cands15 == null ? null : t.cands15, timeout: t.timeout ? 1 : 0, ms,
  };
}
const mean = (xs, k) => { const v = xs.map(x => x[k]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const f1 = x => x == null ? '–' : (Math.round(x * 10) / 10).toFixed(1);
const pct = x => x == null ? '–' : Math.round(x * 100) + '%';

function main() {
  const a = parse(process.argv);
  const seeds = +a.seeds || 6, floor = +a.floor || 3, kind = a.kind || 'naive';
  const only = a.only ? a.only.split(',') : Object.keys(ARCHETYPES);
  const rows = [];
  for (const name of only) {
    const A = ARCHETYPES[name];
    if (!A) throw new Error('no archetype ' + name);
    const arms = { off: [], on: [] };
    for (let i = 0; i < seeds; i++) {
      const seed = 1000 + i;
      for (const arm of ['off', 'on']) {
        const cfg = { start: A.start, relics: A.relics, extra: A.extra || [], quirks: A.quirks, flags: arm === 'on' ? undefined : ['classic'] };
        const t0 = Date.now();
        let t;
        try { t = playFloorFight(seed, floor, kind, cfg, 'fight'); }
        catch (e) { arms[arm].push({ error: String(e && e.message || e) }); continue; }
        arms[arm].push(measure(t, Date.now() - t0));
      }
      process.stderr.write(`${name} ${i + 1}/${seeds}\n`);
    }
    rows.push({ name, A, arms });
  }
  const lines = [
    '# The Battle Laboratory',
    '',
    `Generated by \`node tools/playbot/lab.js --seeds ${seeds} --floor ${floor} --kind ${kind}\` (docs/ACTION_ECONOMY.md section 9). Each build fought`,
    `${seeds} floor-${floor} fights on matched seeds, once under the classic rules, every flag off (off), and once under the base rules, every flag (on). The`,
    'player is the playbot; with the flags it takes a kept action, a march or Overdrive as soon as one is open, and an',
    'armed grant like any other move. Small samples: read the direction of a change, not its size.',
    '',
    '| Build | Party | Won off / on | Turns | Player moves a turn | Attacks | Grants fired (player) | Passed up | Kept actions taken | Casualties | Decisions and actions | Errors |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const r of rows) {
    const ok = arm => r.arms[arm].filter(x => !x.error);
    const both = k => `${f1(mean(ok('off'), k))} / ${f1(mean(ok('on'), k))}`;
    const errs = r.arms.off.concat(r.arms.on).filter(x => x.error);
    lines.push(`| ${r.name} | ${r.A.start} | ${pct(mean(ok('off'), 'won'))} / ${pct(mean(ok('on'), 'won'))} | ${both('turns')} | ${both('actionsPerTurn')} | ${both('attacks')} | ${both('synergy')} | ${both('declined')} | ${both('grantActs')} | ${both('casualties')} | ${both('clicks')} | ${errs.length ? errs.length + ': ' + errs[0].error.slice(0, 60) : '0'} |`);
  }
  lines.push('', 'Columns: each pair is off / on. "Grants fired" counts the player\'s firings of every rule that gives an extra action;',
    '"Passed up" counts Decline, Stand down, Stay and Decline all; "Decisions and actions" is the playbot\'s clicks.', '');
  const out = a.out || path.join(__dirname, '../../docs/combat-results/LAB.md');
  fs.writeFileSync(out, lines.join('\n'));
  process.stdout.write(lines.join('\n') + '\n');
}

if (require.main === module) main();
module.exports = { ARCHETYPES, measure };
