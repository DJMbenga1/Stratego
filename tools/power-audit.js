'use strict';
/* The power audit (docs/ACTION_ECONOMY.md section 8; the owner's addenda of 7 December 2026): every relic, ability,
 * mutation and rite by the power it gives, its primary and secondary dimension of the ten, and the audit's verdict.
 *
 * node tools/power-audit.js [--out docs/POWER_AUDIT.md]
 *
 * Dimensions: printed rank, effective strength, horizontal development, army size, action generation, information,
 * battlefield control, mobility, survivability, economy. A relic's are read from its tags and its mods, an ability's
 * from its text; the hand notes below (VERDICT) override and give the reason. The verdicts: preserve, migrate (a flagged
 * revision exists), convertible (a rank that could become an action), redundant, weak, contradictory, overpowered. */
const fs = require('fs');
const path = require('path');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');

const DIMS = ['printed rank', 'effective strength', 'horizontal development', 'army size', 'action generation', 'information',
  'battlefield control', 'mobility', 'survivability', 'economy'];
const TAG_DIM = { swarm: 'army size', attrition: 'survivability', fort: 'battlefield control', deceive: 'information', intel: 'information',
  engineer: 'battlefield control', tempo: 'action generation', flank: 'effective strength', elite: 'printed rank', trap: 'battlefield control', probe: 'information' };
const TEXT_DIM = [
  [/silver|price|trader|parts/i, 'economy'],
  [/moves? again|extra move|may move|may step|free step|attack at once|strike|Forward!/i, 'action generation'],
  [/learn|reveal|shown?|face up|identif|outranks/i, 'information'],
  [/fights? .*rank|rank higher|combat rank|one rank/i, 'effective strength'],
  [/draws? back|survive|does not fall|stands up|rises|raise/i, 'survivability'],
  [/two squares|any distance|runs?|steps up to/i, 'mobility'],
  [/trap|wire|shelving|square is marked|lake|water/i, 'battlefield control'],
  [/reserve|joins|field|recruit/i, 'army size'],
  [/ability|abilities|learns? .*ability/i, 'horizontal development'],
  [/rank \d+ (rises|becomes)|promot|rises one rank/i, 'printed rank'],
];
function textDims(text) {
  const out = [];
  for (const [re, d] of TEXT_DIM) if (re.test(text || '') && out.indexOf(d) < 0) out.push(d);
  return out;
}
const REV_RELIC = {};
for (const [id, f] of Object.entries(Engine.REVISIONS || {})) REV_RELIC[f.relic] = id;

// The audit's hand notes: verdict and reason (owner's addenda: favour changing content over deleting it).
const VERDICT = {
  generals_whistle: ['migrate', 'Gave back spent Forward! uses only: dead outside the Grand Army (weak). Flagged: an Act for any expedition.'],
  red_catalogue: ['migrate', 'Its primed second move duplicated Forward! (redundant). Flagged: identification by any means buys an action at any point of the turn.'],
  forced_march: ['migrate', 'Rode on Forward!\'s lock. Flagged: a march of its own, the same soldier, no attack.'],
  chain_of_command: ['migrate', 'Moved only revealed soldiers (contradicted hidden play). Flagged: a Strike by any soldier.'],
  spearhead: ['migrate', 'A positional rank that overlapped the combat rules\' support (convertible). Flagged: the column follows.'],
  killing_field: ['migrate', 'A rank against surrounded horrors (convertible). Flagged: a Strike by a surrounding soldier.'],
  officers_guard: ['migrate', 'A rank for low ranks beside officers (convertible). Flagged: a Step after leaving the officer.'],
  fourth_regiment: ['migrate', 'Needed three revealed 4s together (weak). Flagged: a 4\'s win calls another 4.'],
  last_will: ['migrate', 'A rank on the nearest mover (convertible). Flagged: a kept Strike.'],
  second_muster: ['migrate', 'A rank once a fight (weak). Flagged: kept Strikes.'],
  broken_spring: ['migrate', 'Cost the roll-on it paid for (contradictory). Flagged: transfer and still roll on.'],
  watchmans_chalk: ['migrate', 'A rank on the chalk mark (convertible). Flagged: a Strike on entering.'],
  perfect_reading: ['migrate', 'Ignored identification by deduction (contradictory: the owner\'s "learn by attacking" counts deduction as knowing). Flagged: identified by any means, a Move a turn.'],
  grand_hunt: ['migrate', 'Paid for extermination, the slowest win (contradictory). Flagged: pays for the Volume or an objective.'],
  perfect_expedition: ['migrate', 'No casualty at all (near-impossible past Floor III: weak). Flagged: forgives one.'],
  black_powder: ['migrate', 'A rank on adjacent assassins (convertible). Flagged: a second blade strikes.'],
  blood_on_bayonet: ['migrate', 'Its one-slot ledger lost the bonus to another soldier\'s attack (bug, fixed for all). Flagged: the winner strikes again.'],
  the_opening: ['migrate', 'A plain move (convertible). Flagged: an Advance, move then attack.'],
  shield_wall: ['preserve', 'Defensive rank: no action form fits a defender (the defender has no turn).'],
  pincer: ['preserve', 'Overlaps support (both reward a second attacker beside the target); kept: The Netmender’s Pincers is the flank build\'s core.'],
  breakthrough: ['preserve', 'A Step; the grants flag removes its pairing with the Signaller’s Flags.'],
  vengeance: ['preserve', 'A counted chain; its exception for Fleet is replaced by the grant policy under the flag.'],
  rolling_advance: ['preserve', 'A forced movement (automatic); kept as is.'],
  peoples_army: ['preserve', 'Banked steps: already an action economy relic.'],
  empty_cartridge_box: ['preserve', 'A banked step; with the grants flag it may be taken at any point of the turn.'],
  ruthless_pursuit: ['preserve', 'A banked step after a draw-back.'],
  copying_press: ['preserve', 'Doubles every ability: tested against the grant ceilings (test/revisions.test.js).'],
  twin_glass: ['preserve', 'Doubles every relic: tested against the grant ceilings.'],
  lantern: ['preserve', 'Survivability; its overlap with Steel is the Grand Army\'s (docs/ACTION_ECONOMY.md section 6).'],
  human_wave: ['preserve', 'Army size: the field exception the owner likes.'],
};
const Q_VERDICT = {
  blooded: ['preserve', 'Rank growth by wins: the vertical road, kept distinct from Battle Rhythm.'],
  battleRhythm: ['migrate', 'Duplicated Blooded (a rank by wins in a row). Flagged: a Strike on a second win in a row.'],
  brotherhood: ['migrate', 'A rank for friends fallen beside it (convertible). Flagged: a kept Strike.'],
  patientHunter: ['convertible', 'A rank that grows while the enemy loses pieces; could bank a Step a loss. Not built.'],
  standardBearer: ['convertible', 'A rank to attackers beside the revealed bearer; could give the bearer a Step after their win. Not built.'],
  slayer: ['preserve', 'A matchup rank: no action form.'], iron: ['preserve', 'Survivability.'], grudge: ['preserve', 'A matchup rank.'],
  shade: ['preserve', 'Information denial.'], steady: ['preserve', 'Survivability.'], rally: ['preserve', 'Support.'],
  barbed: ['preserve', 'Battlefield control.'], quick: ['preserve', 'Mobility.'], fleet: ['preserve', 'A counted chain of runs.'],
  sense: ['preserve', 'Information (Forgery-sense).'],
  colonelsFace: ['convertible', 'Deception rank; a Swap with a neighbour could carry it. Not built.'],
  groundreader: ['preserve', 'Information; it already says facts, no action needed.'],
  cartographer: ['convertible', 'Could give a Step toward a square it read. Not built.'],
  signaller: ['convertible', 'Could give a Command to a soldier it signals. Not built.'],
  warden: ['convertible', 'Could give a Step to guard a trap. Not built.'], mason: ['preserve', 'Battlefield control.'],
  bodyguard: ['convertible', 'Could give a Swap into the threatened square. Not built.'], recruiter: ['preserve', 'Army size.'],
  hollowReturn: ['preserve', 'Survivability (a return); Death Is a Door gives its Raise a step.'],
  gills: ['preserve', 'Mutation: water; its action form (a step through water) is the Dig\'s, kept distinct.'],
  manyJointed: ['preserve', 'Mutation: mobility.'], lidless: ['preserve', 'Mutation: information denial.'], paleHunger: ['preserve', 'Mutation: sanity for kills.'],
  creeping: ['preserve', 'A trap\'s walk; the Living Mine no longer spends it.'], dropGrate: ['preserve', 'A trap; its free steps keep Creeping\'s charge.'],
  marshalOrder: ['preserve', 'A Command; ifEmpty no longer refuses under the grants flag.'], lockstep: ['preserve', 'A sapper\'s Act after a first-move trap clear.'],
  wakeStep: ['preserve', 'A banked step.'], livingMine: ['preserve', 'A banked step; it no longer spends Creeping\'s charge (fixed).'],
};

// Pass 2 (js/expansions.js, docs/ACTION_ECONOMY.md section 12): the conversions and the mutation forms are built, behind
// their flags; their rows say what the flag does instead of what could be done.
const X = Engine.EXPANSIONS || {};
const Q_FLAG = {};
for (const [id, cv] of Object.entries(X.conversions || {})) {
  const was = ((Q_VERDICT[id] && Q_VERDICT[id][1]) || '').replace(/ ?Not built\.$/, '').replace(/^Could give .*$/, '').replace(/;[^.;]*could [^.]*\./i, '.');
  Q_VERDICT[id] = ['migrate', (was ? was + ' ' : '') + `Flagged (${cv.name}): ${cv.text}`];
}
for (const f of X.mutationForms || []) {
  const m = Object.keys(C.QUIRKS).filter(k => f.indexOf(k) === 0).sort((a, b) => b.length - a.length)[0];
  if (!m || !Engine.XFLAGS[f]) continue;
  Q_FLAG[m] = f;
  Q_VERDICT[m] = ['migrate', `Mutation. Flagged (${Engine.XFLAGS[f].name}): ${Engine.XFLAGS[f].text}`];
}

function relicRows() {
  return Object.entries(C.RELICS).map(([id, r]) => {
    const dims = [];
    for (const t of r.tags || []) { const d = TAG_DIM[t]; if (d && dims.indexOf(d) < 0) dims.push(d); }
    for (const d of textDims(r.baseText || r.text)) if (dims.indexOf(d) < 0) dims.push(d);
    if (REV_RELIC[id] && dims.indexOf('action generation') < 0) dims.splice(1, 0, 'action generation');
    const v = VERDICT[id] || (REV_RELIC[id] ? ['migrate', 'Flagged revision.'] : ['preserve', '']);
    return { kind: 'relic', id, name: r.name, primary: dims[0] || 'economy', secondary: dims[1] || '', verdict: v[0], note: v[1], flag: REV_RELIC[id] || '' };
  });
}
function bookRows(kind, book, verdicts) {
  return Object.entries(book).map(([id, q]) => {
    const dims = textDims(q.text);
    const v = verdicts[id] || ['preserve', ''];
    const flag = q.flag || Q_FLAG[id] || (Engine.XFLAGS[id] ? id : '');
    // A flag that gives an action (js/grants.js): new content leads with it; a converted or mutated one has it second.
    if (flag && (Engine.GRANT_SOURCES || {})[flag] && dims[0] !== 'action generation') {
      if (dims.indexOf('action generation') >= 0) dims.splice(dims.indexOf('action generation'), 1);
      dims.splice(v[0] === 'migrate' && dims.length ? 1 : 0, 0, 'action generation');
    }
    return { kind, id, name: q.name, primary: dims[0] || 'effective strength', secondary: dims[1] || '', verdict: v[0], note: v[1], flag };
  });
}

function main() {
  const out = (process.argv.indexOf('--out') > 0 && process.argv[process.argv.indexOf('--out') + 1]) || path.join(__dirname, '../docs/POWER_AUDIT.md');
  const rows = relicRows().concat(bookRows('ability', C.QUIRKS, Q_VERDICT), bookRows('mutation', C.MUTATIONS || {}, Q_VERDICT), bookRows('rite', C.RITES || {}, {}));
  const count = {};
  for (const r of rows) { const k = r.kind + '|' + r.primary; count[k] = (count[k] || 0) + 1; }
  const L = ['# The power audit', '',
    'Generated by `node tools/power-audit.js` (docs/ACTION_ECONOMY.md section 8). Every relic, ability, mutation and rite by',
    'the dimension of power it gives first and second, of the ten the owner named, with the audit\'s verdict. A relic\'s',
    'dimensions come from its tags and its printed text, an ability\'s from its text; the hand notes in the tool give the',
    'verdicts that are not "preserve" and their reasons. "migrate" means a flagged revision exists (docs/ACTION_ECONOMY.md',
    'section 3); "convertible" a rank that could become an action, not built.', '',
    '## How the power is spread', '',
    '| Dimension | Relics | Abilities | Mutations | Rites |', '| --- | --- | --- | --- | --- |'];
  for (const d of DIMS) L.push(`| ${d} | ${count['relic|' + d] || 0} | ${count['ability|' + d] || 0} | ${count['mutation|' + d] || 0} | ${count['rite|' + d] || 0} |`);
  const gaps = DIMS.filter(d => !(count['relic|' + d] || 0) || !(count['ability|' + d] || 0));
  L.push('', `Thin dimensions (no relic or no ability leads with them): ${gaps.length ? gaps.join(', ') : 'none'}.`, '');
  for (const kind of ['relic', 'ability', 'mutation', 'rite']) {
    L.push(`## ${kind[0].toUpperCase() + kind.slice(1)}s`, '', '| Name | Primary | Secondary | Verdict | Flag | Note |', '| --- | --- | --- | --- | --- | --- |');
    for (const r of rows.filter(x => x.kind === kind).sort((a, b) => a.name.localeCompare(b.name)))
      L.push(`| ${r.name} | ${r.primary} | ${r.secondary || '–'} | ${r.verdict} | ${r.flag ? '`' + r.flag + '`' : '–'} | ${r.note || ''} |`);
    L.push('');
  }
  fs.writeFileSync(out, L.join('\n'));
  process.stdout.write(`${rows.length} entries; thin: ${gaps.join(', ') || 'none'}\n`);
}
if (require.main === module) main();
module.exports = { DIMS, VERDICT, Q_VERDICT };
