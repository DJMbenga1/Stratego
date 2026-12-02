'use strict';
/* Prototype: the horrors' honest search, from a VIEW only (Engine.viewFor(g, side)): it can never read hidden state.
 * PIMC: sample worlds of the other side's hidden pieces from this side's pencil marks (Deduce), play each candidate
 * forward in each world with both sides on the (fast) one-ply AI reading their own views of that world, score with the
 * bot's evaluate (negated for the horrors), average. Anytime: worlds are added until a deadline or K. */
const B = '/tmp/claude-0/-home-user/bf1afbb7-1a7a-57c8-89c7-96a526d66b46/scratchpad/base';
const Engine = require(B + '/js/engine.js');
const Deduce = require(B + '/js/deduce.js');
const AI = require(B + '/js/ai.js');          // the fast copy when hook.js is on
const P = require(B + '/tools/playbot/players.js');
const { INFO } = Engine;
const chooseMove0 = AI.chooseMove;              // the one-ply policy (kept even if AI.chooseMove is patched)
const now = () => Number(process.hrtime.bigint()) / 1e6;

function clone(o) { return JSON.parse(JSON.stringify(o)); }

/* players.worldFromView, for either side. */
function worldFromView(view, pick, rng) {
  const me = view.side, opp = Engine.opponent(me), om = view.mods[opp];
  const w = clone({
    presetId: null, cols: view.cols, rows: view.rows, deployRows: view.deployRows, maxTurns: view.maxTurns,
    lakeGrid: view.lakeGrid, armies: view.armies, mods: view.mods, twists: view.twists, eyes: view.eyes, tide: view.tide,
    wake: view.wake || null, awake: !!view.awake, awakeAtRoot: !!view.awake, awakeAt: view.awakeAt || 0, wokeTurn: view.wokeTurn || 0, falls: view.falls || { player: {}, enemy: {} },
    lastMoved: { player: null, enemy: null }, facts: { [me]: view.facts, [opp]: {} },
    rngState: ((rng() * 4294967295) >>> 0) || 1, phase: view.phase, turn: view.turn, turnCount: view.turnCount,
    moves: view.moves ? { player: view.moves.player, enemy: view.moves.enemy } : { player: 0, enemy: 0 }, tideTurned: !!(view.tide && view.turnCount >= view.tide), winner: null, reason: null, lastMove: null, history: [],
    uses: view.uses, extra: view.extra, movedThisTurn: view.movedThisTurn, memo: view.memo || { player: {}, enemy: {} },
    factWhy: { [me]: view.factWhy, [opp]: {} }, zones: { [me]: view.zones, [opp]: [] }, deployChoices: { player: [], enemy: [] },
    ruleRng: ((rng() * 4294967295) >>> 0) || 1,
    pieces: view.pieces,
  });
  for (const p of w.pieces) {
    if (p.owner !== opp) continue;
    if (p.id in pick) p.type = pick[p.id];
    if (!p.type) p.type = 'runner';
    p.mask = null; p.unit = null; p.kills = 0; p.lastFrom = null;
    p.withdraws = INFO[p.type].withdraw && !p.revealed ? INFO[p.type].withdraw + ((om && om.extraWithdraw) || 0) : 0;
    p.moveOnce = p.type === 'mine' && om && om.wardsMove ? 1 : 0;
  }
  return w;
}
function sampleWorld(view, belief, rng) {
  const opp = Engine.opponent(view.side);
  const hidden = view.pieces.filter(p => p.owner === opp && p.alive && !p.revealed);
  for (let attempt = 0; attempt < 30; attempt++) {
    const rem = Object.assign({}, belief.remaining), pick = {};
    const order = hidden.slice().sort(() => rng() - 0.5);
    let ok = true;
    for (const p of order) {
      const b = belief.pieces[p.id];
      const cands = (b ? b.cands : Object.keys(rem)).filter(t => rem[t] > 0);
      if (!cands.length) { ok = false; break; }
      let tot = 0; for (const t of cands) tot += (b && b.probs[t]) || 0.01;
      let roll = rng() * tot, t = cands[cands.length - 1];
      for (const x of cands) { roll -= (b && b.probs[x]) || 0.01; if (roll <= 0) { t = x; break; } }
      pick[p.id] = t; rem[t]--;
    }
    if (ok) return worldFromView(view, pick, rng);
  }
  return null;
}
const evalFor = (s, side, cfg) => {
  let v = (side === 'player' ? 1 : -1) * P.evaluate(s, cfg);
  // cfg.scout: a living scout of this side is worth more while the other side still hides pieces (its probes to come).
  if (cfg.scout) {
    const opp = Engine.opponent(side);
    let hid = 0, all = 0; for (const p of s.pieces) if (p.owner === opp && p.alive) { all++; if (!p.revealed) hid++; }
    const share = all ? hid / all : 0;
    for (const p of s.pieces) if (p.owner === side && p.alive && p.type === 'runner') v += cfg.scout * share;
  }
  return v;
};

/* opts: { samples K (max worlds), depth, width, deadline ms (anytime), temp (playout temperature), rng } */
function searchMove(view, opts) {
  opts = opts || {};
  const rng = opts.rng || Math.random, side = view.side;
  const scored = AI.scoreMoves(view, { noise: false }).sort((a, b) => b.s - a.s);
  if (!scored.length) return null;
  if (scored.length === 1) return scored[0].m;
  const cands = scored.slice(0, opts.width || 8);
  const belief = AI.beliefs(view);
  const K = opts.samples || 8, depth = opts.depth || 6, t0 = now(), dl = opts.deadline || Infinity;
  const tot = new Float64Array(cands.length); let k = 0;
  const cfg = opts.evalCfg || {};
  for (; k < K; k++) {
    if (k >= (opts.minSamples || 2) && now() - t0 > dl) break;
    const w = sampleWorld(view, belief, rng); if (!w) continue;
    const seed = (rng() * 4e9) >>> 0;
    for (let i = 0; i < cands.length; i++) {
      const s = clone(w), r = Engine.makeRng(seed);   // common random numbers across candidates
      try { Engine.applyMove(s, cands[i].m); } catch (e) { tot[i] -= 999; continue; }
      for (let ply = 0; ply < depth && s.phase === 'battle'; ply++) {
        const mv = chooseMove0(Engine.viewFor(s, s.turn), { rng: r, temperature: opts.temp != null ? opts.temp : 0.25 });
        if (!mv) break;
        Engine.applyMove(s, mv);
      }
      tot[i] += evalFor(s, side, cfg);
    }
  }
  let bi = 0; for (let i = 1; i < cands.length; i++) if (tot[i] > tot[bi]) bi = i;
  if (opts.tele) opts.tele.push({ k, ms: now() - t0 });
  return cands[bi].m;
}
module.exports = { searchMove, sampleWorld, worldFromView };
