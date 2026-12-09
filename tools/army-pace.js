#!/usr/bin/env node
/* The army's pace (docs/ARMY_PACE.md): how fast pieces and relics come, floor by floor.
 *
 *   node tools/army-pace.js [--seeds 30] [--floors 2] [--path fights|random] [--policy piece|mixed|relic]
 *                           [--design alternate|before|every|half|early|big|masters] [--reset]
 *
 * Walks the real maps of Floors I to --floors (Run.generateMap, Run.enterNode) for every expedition, wins every fight and
 * deals each room's screens with the run's own functions (battleRewardOptions, economySpoils, recruitRoomOffers, the
 * Antiquary's shelf, the curio). Records, at each fight: your roster, your field (the roster up to the field cap and the
 * board's 13 places), the horrors of the room's host (less the Volume; traps counted on both sides) and the relics held.
 *
 * --path fights prefers fights, elites and recruit rooms where the map allows (the default); random takes any link.
 * --policy is the player, where one screen offers both a piece and a relic (any --design but today): piece takes the piece,
 *   mixed takes it only while its roster is no larger than the last host, relic takes the relic. Elsewhere every player
 *   takes a piece from each screen that offers one (the smart bot does, 119 of 124 drafts), the first relic of each relic
 *   choice, and the cheapest relic at the Antiquary when the purse allows. Events' own pieces, the trader's pieces and
 *   each expedition's own growth are not dealt.
 * --design models where pieces are offered. alternate (the default) is the game since 9 Dec 2026, dealt by the run's own
 *   Run.relicWin and Run.relicWinOptions. Every other design but before puts a relic card, drawn by the ordinary table,
 *   on an ordinary win's screen beside its training card, and shows at most one piece card on a screen:
 *     before   the game until 9 Dec 2026: two pieces and a training card on every win, no relic on an ordinary win;
 *     every    a piece on every win (idea A1; --a1 is the same);
 *     half     a piece on every other ordinary win, and on every elite and master;
 *     early    a piece on every win on Floor I, then only from elites, masters and recruit rooms;
 *     alternate the game (the owner, 9 Dec 2026): ordinary wins alternate, a piece, then a choice of three relics,
 *              then a piece (the count runs through the descent; --reset starts each floor with a piece, a model only);
 *              an ordinary win gives one or the other, never both; elites and masters give both;
 *     big      pieces only from elites, masters and recruit rooms (idea A2);
 *     masters  pieces only from masters and recruit rooms.
 *   Where an ordinary screen holds no piece, its third card is a second relic. The elite's and the master's relic
 *   choices follow as now. Floor VI's master ends the descent with no screen.
 * Deterministic: the same arguments print the same numbers. */
'use strict';
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const { INFO } = Engine;

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const SEEDS = Math.max(1, +arg('seeds', 30) | 0), PATH = arg('path', 'fights'), POLICY = arg('policy', 'piece');
const FLOORS = Math.max(1, Math.min(C.ACTS.length, +arg('floors', 2) | 0));
const DESIGN = argv.includes('--a1') ? 'every' : arg('design', 'alternate') === 'today' ? 'before' : arg('design', 'alternate');
if (!['before', 'every', 'half', 'early', 'alternate', 'big', 'masters'].includes(DESIGN)) throw new Error('--design: alternate, before, every, half, early, big or masters');
const RESET = argv.includes('--reset');
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
// Whether a victory's screen holds a piece card under the design (n: the ordinary wins so far, this one counted).
const offersPiece = (kind, n, act) => DESIGN === 'before' || DESIGN === 'every' || (DESIGN === 'half' && (kind !== 'fight' || n % 2 === 1))
  || (DESIGN === 'early' && (kind !== 'fight' || act === 1)) || (DESIGN === 'alternate' && (kind !== 'fight' || n % 2 === 1)) || (DESIGN === 'big' && kind !== 'fight') || (DESIGN === 'masters' && kind === 'boss');
const PARTIES = Object.keys(C.STARTS).filter(id => id !== 'library');
const FIGHTS = ['fight', 'elite', 'boss'];

function descent(start, seed) {
  const run = Run.newRun({ seed, start, unlocks: 'all' });
  const rng = Engine.makeRng(Engine.hashOf(seed, 'army pace', start));
  const fights = [], got = { fight: 0, elite: 0, boss: 0, room: 0 }, relics = { start: run.relics.length, fight: 0, elite: 0, boss: 0, shop: 0, curio: 0 };
  const shown = { screens: 0, pieces: 0, relicScreens: 0, relics: 0 };
  let lastHost = 0, ordinary = 0;
  const takesPiece = relicCard => !relicCard || POLICY === 'piece' || (POLICY === 'mixed' && run.army.length <= lastHost);
  for (let act = 1; act <= FLOORS; act++) {
    if (act > 1) { run.act = act; run.map = Run.generateMap(run); run.pos = null; }
    if (RESET) { ordinary = 0; run.stats.ordinaryWins = 0; }
    run.screen = 'map';
    for (let guard = 0; guard < 20; guard++) {
      const ids = Run.availableNodes(run);
      if (!ids.length) break;
      const liked = PATH === 'fights' ? ids.filter(i => FIGHTS.concat('recruit').includes(Run.nodeById(run, i).kind)) : [];
      const pool = liked.length ? liked : ids;
      const id = pool[Math.floor(rng() * pool.length)];
      const kind = Run.nodeById(run, id).kind;
      Run.enterNode(run, id);
      if (FIGHTS.includes(kind)) {
        const f = run.fight;
        lastHost = Engine.armySize(Run.hostFor(run, f.lineup || Run.defaultFielded(run))) - 1;
        fights.push({ act, kind, roster: run.army.length, field: Math.min(run.army.length, Run.fieldCap(run), 13), host: lastHost, relics: run.relics.length });
        run.fight = null; run.screen = 'map';
        if (kind === 'boss' && act >= C.ACTS.length) break;   // the Floor VI master ends the descent: no screen
        if (kind === 'fight') { ordinary++; run.stats.ordinaryWins = ordinary; }
        Run.silver(run, kind === 'boss' ? C.SILVER.boss : kind === 'elite' ? 31 : 18);
        const opts = Run.battleRewardOptions(run, kind);
        // The game's alternation deals a relic win by its own functions; the other designs are models.
        const game = DESIGN === 'alternate' && !RESET;
        const piece = game ? !(kind === 'fight' && Run.relicWin(run)) : offersPiece(kind, ordinary, act);
        const choice = game && !piece ? Run.relicWinOptions(run) : null;
        const relicCard = choice ? (choice[0] && choice[0].id) || null
          : DESIGN !== 'before' && kind === 'fight' && !(DESIGN === 'alternate' && piece) ? Run.relicDraw(run, 'lane', { table: 'ordinary', affinity: true }) : null;
        const more = choice ? choice.length - 1 : relicCard && !piece ? 1 : 0;
        const units = piece ? opts.filter(o => o.kind === 'unit') : [];
        shown.screens++; shown.pieces += DESIGN === 'before' || game ? units.length : Math.min(1, units.length);
        if (relicCard) { shown.relics += 1 + more; shown.relicScreens++; }
        const unit = units.find(o => !o.sanity), drill = opts.find(o => o.kind !== 'unit' && o.kind !== 'relic');
        if (unit && takesPiece(relicCard)) { if (Run.takeOffer(run, unit)) got[kind]++; }
        else if (relicCard) { Run.giveRelic(run, relicCard); relics.fight++; }
        else if (drill) Run.takeOffer(run, Run.choiceOf(drill, 0));
        const spoils = Run.economySpoils(run, kind);
        if (spoils.length) { shown.relicScreens++; shown.relics += spoils.length; }
        if (spoils[0]) { Run.giveRelic(run, spoils[0].evolution ? spoils[0].choices[0].id : spoils[0].id); relics[kind]++; }
        if (kind === 'boss') break;
      } else if (kind === 'recruit') {
        const offers = (run.pending && run.pending.offers) || [];
        shown.screens++; shown.pieces += offers.length;
        if (offers[0] && Run.takeOffer(run, offers[0])) got.room++;
      } else if (kind === 'shop') {
        const cheap = ((run.pending && run.pending.relics) || []).slice().sort((a, b) => a.price - b.price)[0];
        if (cheap && run.silver >= cheap.price) { Run.silver(run, -cheap.price); Run.giveRelic(run, cheap.id); relics.shop++; }
      } else if (kind === 'event') {
        for (const c of run.catalogQueue || []) if (c.curio && c.options[0]) { Run.giveRelic(run, c.options[0].id); relics.curio++; }
        delete run.catalogQueue;
      }
      run.pending = null; run.screen = 'map';
    }
  }
  return { start, fights, end: { roster: run.army.length, relics: run.relics.length }, got, relics, shown };
}

const all = [];
for (const start of PARTIES) for (let seed = 1; seed <= SEEDS; seed++) all.push(descent(start, seed));
const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0).toFixed(1);
const meanOf = k => Object.fromEntries(Object.keys(all[0][k]).map(x => [x, +(all.reduce((a, d) => a + d[k][x], 0) / all.length).toFixed(2)]));
console.log(`${all.length} descents; Floors I to ${ROMAN[FLOORS - 1]}; path ${PATH}; player ${POLICY}; design ${DESIGN}${RESET ? ' (each floor starts with a piece)' : ''}\n`);
console.log('| Fight | Your roster | You field | Bench | Horrors | Relics you hold |\n| --- | ---: | ---: | ---: | ---: | ---: |');
for (let act = 1; act <= FLOORS; act++) for (const kind of FIGHTS) {
  const f = all.flatMap(d => d.fights).filter(r => r.act === act && r.kind === kind);
  if (f.length) console.log(`| Floor ${ROMAN[act - 1]}, ${kind === 'boss' ? 'master' : kind === 'fight' ? 'ordinary' : kind} | ${mean(f.map(r => r.roster))} | ${mean(f.map(r => r.field))} | ${mean(f.map(r => r.roster - r.field))} | ${mean(f.map(r => r.host))} | ${mean(f.map(r => r.relics))} |`);
}
console.log(`\nEnd of Floor ${ROMAN[FLOORS - 1]}: roster ${mean(all.map(d => d.end.roster))}, relics ${mean(all.map(d => d.end.relics))}`);
for (const p of PARTIES) { const e = all.filter(d => d.start === p); console.log(`  ${p}: roster ${mean(e.map(d => d.end.roster))}, relics ${mean(e.map(d => d.end.relics))}`); }
console.log('Pieces gained by source', JSON.stringify(meanOf('got')));
console.log('Relics by source', JSON.stringify(meanOf('relics')));
console.log('Screens and cards shown (the Antiquary aside)', JSON.stringify(meanOf('shown')));
