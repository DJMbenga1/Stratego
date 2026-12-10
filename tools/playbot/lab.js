'use strict';
/* The Battle Laboratory (docs/ACTION_ECONOMY.md section 9): one fight per seed for each archetype build, played twice on
 * the same seed, once under the classic rules (Run.setFlags 'classic': every flag off) and once under the base rules
 * (every flag, as every descent plays them), so that each pair differs only by the action economy and the rules built on it. Reads the playbot's fight records (tools/playbot/sim.js) and writes a table.
 *
 * node tools/playbot/lab.js [--seeds 6] [--floor 3] [--kind naive|smart] [--only swarm,elite] [--out docs/combat-results/LAB.md]
 * node tools/playbot/lab.js --occult 1 [--seeds 6] [--floor 3] [--kind smart --search 0] [--only brood,lucid] [--out docs/combat-results/LAB-OCCULT.md]
 *
 * The builds name no archetype to the player: they exist only here, as controls. Each is a party and the relics that
 * build leans on, and for the pass-2 builds the abilities its pieces hold (cfg.quirks, [type, ability] pairs); nothing in
 * the game deals rewards by archetype. */
const fs = require('fs');
const path = require('path');
const { playFloorFight } = require('./sim.js');

const ARCHETYPES = {
  swarm: { start: 'kennel', relics: ['reserve_battalion', 'second_line', 'human_wave'], tactics: ['peoples_army'], extra: ['assassin', 'martyr', 'runner'] },
  elite: { start: 'grandarmy', relics: ['professional_army', 'gilded_standard'], tactics: ['officers_commission', 'fourth_regiment'] },
  champion: { start: 'grandarmy', relics: ['iron_resolve', 'executioners_contract'], tactics: ['blood_on_bayonet'] },
  mobileTraps: { start: 'watch', relics: ['walking_wards', 'tripwire', 'dynamite'], tactics: ['watchmans_chalk'] },
  actionEngine: { start: 'grandarmy', relics: ['forced_march'], tactics: ['breakthrough', 'vengeance', 'the_opening', 'generals_whistle'] },
  sacrifice: { start: 'order', relics: ['martyrs_testament', 'funeral_bell', 'conscription'], tactics: ['last_will'] },
  recon: { start: 'asylum', relics: ['captured_orders', 'deep_recon'], tactics: ['red_catalogue', 'perfect_reading'] },
  mutations: { start: 'library', relics: ['grimoire', 'psalm', 'elder_sign'] },
  formations: { start: 'grandarmy', relics: ['shield_wall'], tactics: ['spearhead', 'killing_field', 'officers_guard'] },
  assassination: { start: 'burglars', relics: ['silver_dagger', 'black_powder', 'red_fuse', 'anatomical_studies'] },
  // Letters of Credit were retired (docs/COMBOS.md section 5); the build's other silver relics came back.
  economic: { start: 'works', relics: ['benefactor', 'investigators_reward', 'gilded_blade', 'broken_spring'] },
  // The combo relics (docs/COMBOS.md): a turn of many moves.
  // Since phase 2 of the engine rework (docs/ENGINE_REWORK.md) sixteen of them are tactics: Relay, Skirmish Line, Follow
  // Me In, Dominoes; Reveille, Fall In, Giant-Killer.
  combos: { start: 'grandarmy', relics: ['butchers_bill'], tactics: ['relay_baton', 'skirmish_drum', 'sabre_knot', 'domino_box'] },
  comboMarch: { start: 'kennel', relics: ['parade_mace'], tactics: ['reveille_bugle', 'regimental_fife', 'giants_tooth'] },
  hybrid: { start: 'dig', relics: ['rolling_advance', 'hunting_ledger', 'pincer'], tactics: ['second_muster'] },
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

/* The occult builds (docs/OCCULT_OVERHAUL.md section 8, the brief's section 22): `--occult` fights each twice on the same
 * seed, once as the bare army (plain: the same party, the same added units and the same state of mind, nothing of the
 * occult) and once with its parts (built). Both arms play the base rules. The parts are given, not bought, so the table
 * reads what the parts do in a fight; what a pact or a gift pays between fights (a master's gift, a floor's) is not in
 * it, and the Indebted build holds only the pacts that act in a fight. units: added to both arms; quirks: mutations and
 * abilities (built only); readRites: the rites the bot reads, first with a target first; mind: lucid, steady or shaken. */
const OCCULT = {
  fleshLegion: { start: 'library', units: ['runner', 'assassin'], relics: ['flesh_catalogue', 'black_anatomy'], tactics: ['perfect_specimen'], lore: ['unnaturalLineage'],
    quirks: [['captain', 'secondHeart'], ['captain', 'predatoryLimbs'], ['major', 'paleHunger'], ['runner', 'gills'], ['sapper', 'stoneBones'],
      ['seer', 'lidless'], ['martyr', 'echoFlesh'], ['runner', 'manyJointed']] },
  forbiddenChoir: { start: 'order', relics: ['black_communion'], lore: ['firstLanguage', 'endlessVerse', 'hereticsGospel', 'finalChapter'],
    rites: ['summoning', 'stolenSecond', 'procession', 'borrowedEye', 'drawnBlade', 'lateHour'], readRites: ['drawnBlade', 'stolenSecond', 'borrowedEye', 'summoning', 'procession'] },
  indebted: { start: 'grandarmy', pacts: ['hungryShelf', 'longTable', 'borrowedHours', 'borrowedRegiment', 'debtOfBlood'] },
  lucid: { start: 'asylum', relics: ['ordered_mind', 'physicians_lantern'], lore: ['clearFlame', 'rollNames'], mind: 'lucid' },
  madCongregation: { start: 'asylum', relics: ['whispering_dark', 'broken_seal', 'edge_of_madness'], lore: ['lastThought'], mind: 'shaken',
    quirks: [['runner', 'gills'], ['assassin', 'predatoryLimbs'], ['captain', 'secondHeart'], ['major', 'paleHunger']] },
  immortalOfficers: { start: 'grandarmy', relics: ['unquiet_champion', 'gospel_of_rebirth'], pacts: ['hollowThrone'], mind: 'shaken',
    quirks: [['captain', 'secondHeart'], ['captain', 'stoneBones'], ['major', 'impossibleAnatomy'], ['major', 'secondHeart'], ['warlord', 'stoneBones']] },
  brood: { start: 'kennel', relics: ['dark_assembly', 'inverted_crown'], pacts: ['borrowedRegiment'], rites: ['unnaturalHost'], readRites: ['unnaturalHost'], mind: 'shaken',
    quirks: [['runner', 'broodWithin'], ['assassin', 'broodWithin'], ['martyr', 'broodWithin']] },
  procession: { start: 'order', relics: ['tide_stained_psalter', 'black_communion', 'gospel_of_rebirth'], lore: ['bookOfReturning'],
    rites: ['emptyGrave', 'procession'], readRites: ['emptyGrave', 'procession'], quirks: [['martyr', 'theDeathless'], ['runner', 'theDeathless']] },
  minefield: { start: 'watch', relics: ['walking_wards', 'spare_spool'], lore: ['geometryTeeth'], pacts: ['circleBelow'], rites: ['teethBeneath'], readRites: ['teethBeneath'] },
  unchanged: { start: 'grandarmy', relics: ['professional_army'], tactics: ['officers_commission'], lore: ['bookUnchanged'], mind: 'lucid' },
  // The brief's hybrids: the occult beside a military, relic or expedition plan.
  mutatedAssassins: { start: 'burglars', relics: ['silver_dagger', 'anatomical_studies'], quirks: [['assassin', 'borrowedSkin'], ['assassin', 'predatoryLimbs'], ['runner', 'unseenMouth']],
    rites: ['drawnBlade'], readRites: ['drawnBlade'] },
  ritualSwarm: { start: 'kennel', lore: ['endlessVerse'], rites: ['drawnBlade', 'stolenSecond', 'hastenedStep'], readRites: ['stolenSecond', 'drawnBlade', 'hastenedStep'],
    quirks: [['runner', 'joinedFlesh'], ['martyr', 'joinedFlesh']] },
  occultEngineering: { start: 'works', lore: ['bookUnchanged'], rites: ['borrowedStep', 'hastenedStep'], readRites: ['hastenedStep', 'borrowedStep'], quirks: [['sapper', 'stoneBones'], ['martyr', 'secondHeart']] },
  lucidPurse: { start: 'grandarmy', relics: ['benefactor', 'ordered_mind', 'price_of_knowledge'], lore: ['clearFlame'], mind: 'lucid' },
  pactOfficers: { start: 'grandarmy', relics: [], tactics: ['officers_commission'], pacts: ['hollowThrone', 'debtOfBlood'], quirks: [['captain', 'secondHeart'], ['major', 'stoneBones']] },
  sacrificialIntel: { start: 'asylum', relics: ['martyrs_testament', 'funeral_bell'], tactics: ['red_catalogue'], lore: ['grammarGrief'], rites: ['borrowedEye'], readRites: ['borrowedEye'],
    quirks: [['seer', 'echoFlesh']] },
};
// The rules of the occult (js/occult.js, js/rites.js, js/minds.js, the mutations and the rite action): a fight's firings of
// them by the player.
let occultRules = null;
function occultFired(fired) {
  if (!occultRules) {
    const Engine = require('../../js/engine.js'), C = require('../../js/content.js');
    const txt = ['occult', 'rites', 'minds'].map(f => fs.readFileSync(path.join(__dirname, '../../js', f + '.js'), 'utf8')).join('\n');
    occultRules = new Set(Object.keys(Engine.RULES).filter(id => C.MUTATIONS[id] || txt.includes("'" + id + "'")).concat(['rite']));
  }
  return Object.entries(fired || {}).filter(([k]) => k.endsWith('|player') && occultRules.has(k.split('|')[0])).reduce((n, [, v]) => n + v, 0);
}

function occultTable(a, seeds, floor, kind) {
  const only = a.only ? a.only.split(',') : Object.keys(OCCULT);
  const rows = [];
  for (const name of only) {
    const B = OCCULT[name];
    if (!B) throw new Error('no occult build ' + name);
    const arms = { plain: [], built: [] };
    for (let i = 0; i < seeds; i++) {
      const seed = 1000 + i;
      for (const arm of ['plain', 'built']) {
        const cfg = Object.assign(arm === 'plain' ? { start: B.start, units: B.units, mind: B.mind } : Object.assign({}, B), { keptSteps: 'careful' },
          a.search === '0' ? { search: false } : {});
        const t0 = Date.now();
        let t;
        try { t = playFloorFight(seed, floor, kind, cfg, 'fight'); }
        catch (e) { arms[arm].push({ error: String(e && e.message || e) }); continue; }
        arms[arm].push(Object.assign(measure(t, Date.now() - t0), { occult: occultFired(t.fired) }));
      }
      process.stderr.write(`${name} ${i + 1}/${seeds}\n`);
    }
    rows.push({ name, B, arms });
  }
  const lines = [
    '# The Battle Laboratory: the occult builds',
    '',
    `Generated by \`node tools/playbot/lab.js --occult 1 --seeds ${seeds} --floor ${floor} --kind ${kind}${a.search === '0' ? ' --search 0' : ''}\` (docs/OCCULT_OVERHAUL.md section 8). Each build`,
    `fought ${seeds} floor-${floor} fights on matched seeds, once as the bare army (plain: the same party, units and state of mind) and once`,
    'with its occult parts (built), both under the base rules. The parts are given, not bought; what pays between fights',
    '(a master\'s gift, a floor\'s, the Reading Room) is not here. The player is the playbot: it reads only the rites its build',
    'lists, and takes a kept action as soon as one is open, but a kept free step only forward onto a square with no horror',
    'beside it (else it keeps it). Read the direction of a change more than its size.',
    '',
    '| Build | Party | Parts | Won plain / built | Turns | Attacks | Occult firings | Kept actions taken | Casualties | Decisions and actions | Errors |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const r of rows) {
    const ok = arm => r.arms[arm].filter(x => !x.error);
    const both = k => `${f1(mean(ok('plain'), k))} / ${f1(mean(ok('built'), k))}`;
    const errs = r.arms.plain.concat(r.arms.built).filter(x => x.error);
    const parts = ['relics', 'pacts', 'lore', 'rites', 'quirks'].reduce((n, k) => n + ((r.B[k] || []).length), 0);
    lines.push(`| ${r.name} | ${r.B.start}${r.B.mind ? ', ' + r.B.mind : ''} | ${parts} | ${pct(mean(ok('plain'), 'won'))} / ${pct(mean(ok('built'), 'won'))} | ${both('turns')} | ${both('attacks')} | ${both('occult')} | ${both('grantActs')} | ${both('casualties')} | ${both('clicks')} | ${errs.length ? errs.length + ': ' + errs[0].error.slice(0, 60) : '0'} |`);
  }
  lines.push('', 'Columns: each pair is plain / built. "Parts" counts the relics, pacts, lore, rites and mutations given; "Occult firings"',
    'counts the player\'s firings of the rules of the occult (the mutations, the rites and their reading, the minds relics).', '');
  return lines;
}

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
    'xNewAbilities', 'xConversions', 'xGrandArmyVeterans', 'xDig', 'xBurglars', 'xOrder', 'xKennel', 'xAsylum', 'xWorks', 'xWatch', 'xMutations',
    // The combo relics (js/combos.js, docs/COMBOS.md): each rule's id is its flag.
    ...Object.values(require('../../js/engine.js').COMBO_RELICS || {}), ...Object.values(require('../../js/engine.js').COMBO_TACTICS || {})];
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
  if (a.occult) {
    const lines = occultTable(a, seeds, floor, kind);
    fs.writeFileSync(a.out || path.join(__dirname, '../../docs/combat-results/LAB-OCCULT.md'), lines.join('\n'));
    process.stdout.write(lines.join('\n') + '\n');
    return;
  }
  const only = a.only ? a.only.split(',') : Object.keys(ARCHETYPES);
  const rows = [];
  for (const name of only) {
    const A = ARCHETYPES[name];
    if (!A) throw new Error('no archetype ' + name);
    const arms = { off: [], on: [] };
    for (let i = 0; i < seeds; i++) {
      const seed = 1000 + i;
      for (const arm of ['off', 'on']) {
        const cfg = { start: A.start, relics: A.relics, tactics: A.tactics, extra: A.extra || [], quirks: A.quirks, flags: arm === 'on' ? undefined : ['classic'] };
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
module.exports = { ARCHETYPES, OCCULT, measure, occultFired };
