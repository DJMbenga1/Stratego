'use strict';
/* The stacking sweep (docs/STACKING.md 12, item 4): a fight with a relic or an ability held many times, on either side
 * or both, played by the horrors' AI on both sides (its actions too: trades, surveys, prods, dispatches, the kit, Stand
 * down), checked after every move and action: nothing throws, every fact and zone on either view is true, the depth
 * guard is never cut, moves a turn stay bounded, and results stay consistent within the simulation budget. Used by test/stack-sweep.test.js
 * (about fifty fights, in npm test) and test/sweep.js (the full grid, npm run sweep). */
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');

const ARMY = { warlord: 1, captain: 1, colonel: 1, major: 2, sapper: 1, runner: 2, seer: 1, assassin: 1, martyr: 1, mine: 2, banner: 1 };
const FLOORS = ['f1a', 'f2a', 'f3a', 'f4a', 'f5a', 'f6a'];
// Every relic whose rules reach a fight (provisions pay between fights, and are counted by relicEffects alone).
const RELIC_IDS = Object.keys(C.RELICS).filter(id => C.RELICS[id].mods && Object.keys(C.RELICS[id].mods).length);
const ABILITY_IDS = Object.keys(C.QUIRKS);
// The types an ability fits (Marked: every piece but the Volume, so a test of it is not a test of the book).
const fitting = q => Engine.TYPES.filter(t => t !== 'banner' && (C.QUIRKS[q].fits(t) || (q === 'marked' && t !== 'banner')) && (ARMY[t] || 0) > 0);

// The mods a side holds for these relics at n copies each, with `glass` Twin Glasses and `press` Copying Presses
// (their own records since the doublers stage: relicEffects gives the effective counts the rules read, 7.11).
function modsFor(relics, n, glass, press) {
  const ids = [];
  for (const id of relics) for (let k = 0; k < n; k++) ids.push(id);
  for (let k = 0; k < (glass || 0); k++) ids.push(C.GLASS);
  for (let k = 0; k < (press || 0); k++) ids.push(C.PRESS);
  const m = C.relicEffects(ids).mods;
  if (Engine.turnsEyes(m)) m.eyesTurned = true;
  return m;
}

/* One fight. spec: { seed, floor, sides: { player: { relics, n, abilities: [[q, type]], glass, press }, enemy: ... } }.
 * Returns { bad, turns, plies, ms, reason }. */
function sweepFight(spec) {
  const rng = Engine.makeRng(spec.seed);
  const board = Engine.BOARDS[spec.floor || 'f1a'];
  const side = k => spec.sides[k] || {};
  const mods = {};
  for (const k of ['player', 'enemy']) mods[k] = modsFor(side(k).relics || [], side(k).n || 1, side(k).glass, side(k).press);
  // The action economy's flags a side plays (ids, or 'all'): xf_<id> on its mods, as Run.fightGame sets them.
  for (const k of ['player', 'enemy']) for (const id of side(k).flags || []) {
    for (const f of id === 'all' ? Object.keys(Engine.XFLAGS) : [id]) if (Engine.XFLAGS[f]) mods[k][Engine.flagKey(f)] = 1;
  }
  const s = Engine.createGame(Object.assign({}, board, { armies: { player: ARMY, enemy: ARMY }, mods, seed: (spec.seed * 2654435761) >>> 0 }));
  for (const k of ['enemy', 'player']) {
    const lay = AI.chooseSetup(s, k, rng);
    // Each ability given n times to the first piece of a type it fits.
    for (const [q, t] of side(k).abilities || []) {
      const it = lay.find(x => x.type === t && !(x.quirks || []).length) || lay.find(x => x.type === t);
      if (it) it.quirks = (it.quirks || []).concat(Array(side(k).n || 1).fill(q));
      // A flagged ability plays only under its flag (Engine.quirkN): the game offers it only then, so the sweep holds both.
      const fk = Engine.flaggedQuirk(q);
      if (fk) Object.assign(s.mods[k], { [fk]: 1, xf_grants: 1 });
    }
    Engine.placeArmy(s, k, lay);
  }
  // Placement: masks where free (a disguise for each free one, a trap in the Lullaby's face under the Wreckers’ False Light),
  // the Runner’s Field Notes’ picks.
  for (const k of ['player', 'enemy']) {
    for (const p of s.pieces.filter(q => q.owner === k && q.type !== 'banner')) {
      const faces = Engine.TYPES.filter(t => t !== p.type && Engine.canMask(s, p, t));
      if (faces.length && rng() < 0.3 && !s.mods[k].maskDebt) Engine.setMask(s, p.id, faces[Math.floor(rng() * faces.length)]);
    }
    for (const c of AI.chooseDeploy(Engine.viewFor(s, k))) Engine.deployAction(s, k, c.id, c.target);
  }
  const t0 = Date.now();
  let bad = null, plies = 0;
  const look = (ev, what) => {
    if (!ev) return `${what}: an action the view offered was refused`;
    if ((ev.fired || []).some(e => e.data && e.data.tooDeep)) return `${what}: chained too deep`;
    return notesTrue(s) || bounded(s);
  };
  try {
    const startEv = {};
    Engine.startBattle(s, startEv);
    bad = look(startEv, 'start');
    const traded = { player: null, enemy: null };
    while (!bad && s.phase === 'battle' && plies++ < 4000) {
      const me = s.turn, key = s.moves[me];
      if (!traded[me] || traded[me].on !== key) traded[me] = { on: key, srcs: [] };
      const v = Engine.viewFor(s, me);
      const a = AI.chooseAction(v, { rng, traded: traded[me].srcs });
      if (a) {
        const ev = Engine.useAction(s, me, a.id, a.target);
        if (a.id === 'trade' && a.target) traded[me].srcs.push(a.target.src);
        bad = look(ev, a.id);
        continue;
      }
      // Now and then a random attack or move instead (spec.wild, 0.3 by default), so that the rules meet more fights
      // than the careful AI would offer them.
      const legal = rng() < (spec.wild != null ? spec.wild : 0.3) ? Engine.legalMoves(s, me) : null;
      const att = legal && legal.filter(x => x.attack);
      const pool = legal && legal.length ? (att.length && rng() < 0.7 ? att : legal) : null;
      const m = pool ? pool[Math.floor(rng() * pool.length)] : AI.chooseMove(v, { rng });
      if (!m) { bad = 'no move and the fight still on'; break; }
      bad = look(Engine.applyMove(s, m), 'move');
    }
    if (!bad && s.phase === 'over' && !s.winner) bad = 'finished without a result';
    if (!bad && s.phase === 'battle' && !Engine.legalMoves(s, s.turn).length) bad = 'no legal move at the simulation cutoff';
  } catch (e) {
    bad = 'threw: ' + (e && e.stack || e);
  }
  return { bad, capped: s.phase === 'battle' && !bad, turns: s.turnCount, plies, ms: Date.now() - t0, reason: s.reason };
}

// Every fact and zone on either side's notes is true.
function notesTrue(s) {
  for (const obs of ['player', 'enemy']) {
    for (const id in s.facts[obs]) {
      const p = Engine.byId(s, id);
      if (s.facts[obs][id].includes(p.type)) return `${obs} rules out the true ${p.type} of ${id}`;
    }
    for (const z of s.zones[obs]) {
      const n = z.ids.filter(id => { const p = Engine.byId(s, id); return p.alive && p.type === z.type; }).length;
      if (z.atLeast ? n < z.n : n !== z.n) return `${obs}'s zone ${JSON.stringify(z)} holds ${n}`;
    }
  }
  return null;
}
// What is stored stays within its bounds (docs/STACKING.md 3.4): uses, draw-backs and moves a turn.
const RUNAWAY_TURN = 400;
function bounded(s) {
  for (const side of ['player', 'enemy']) {
    const fb = Engine.fightBound(s, side);
    for (const k in s.uses[side]) if (!(s.uses[side][k] <= fb)) return `uses.${side}.${k} = ${s.uses[side][k]} past ${fb}`;
    for (const p of s.pieces) if (p.owner === side && (p.withdrawFrom || []).length > fb) return `${p.id} holds ${p.withdrawFrom.length} draw-backs`;
    // Your turn has no cap of moves (Engine.uncapped, the owner's word of 7 December 2026): each source stops at its own
    // printed limits, so a turn past RUNAWAY_TURN moves means a source that re-arms itself without one.
    const most = Engine.uncapped(side) ? RUNAWAY_TURN : Engine.maxMoves(s, side) + Engine.chainBound(s, side);
    if (s.movedThisTurn[side].length > most) return `${side} moved ${s.movedThisTurn[side].length} times in a turn`;
    for (const k in s.mods[side]) { const x = s.mods[side][k]; if (typeof x === 'number' && !(x <= Engine.MANY) && isFinite(x) === false) return `mods.${side}.${k} is ${x}`; }
  }
  return null;
}

// Scale the runtime allowance by the work done, since untimed battles can take
// different numbers of steps even when they use the same seed. perStep: the allowance a step in ms (12.5 by default).
function slowSweep(result, baseline, perStep) {
  const steps = Math.max(1, result.plies);
  return result.ms > Math.max(5000, (perStep || 5000 / 400) * steps, 4 * baseline.ms * steps / Math.max(1, baseline.plies));
}

module.exports = { ARMY, FLOORS, RELIC_IDS, ABILITY_IDS, fitting, modsFor, slowSweep, sweepFight, notesTrue };
