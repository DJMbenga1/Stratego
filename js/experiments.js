/* None of Us May Wake: the combat laboratory's experimental rules (docs/COMBAT_LAB.md).
 *
 * Every rule and action here is held through a side mod named exp_<id>, which nothing sets outside the Battle
 * Laboratory (Lab.expMods; createGame's cfg.exp). With no exp_ mod set, none of this runs and a fight is the classic
 * fight. The mods are set on both sides alike, so both views print them, the horrors' sampled worlds carry them
 * (Search.worldFromView copies view.mods and view.memo), and a save keeps them on the game.
 *
 * State lives in s.memo[side] (public: both views hold it):
 *   coord:   { key, acts: [{ ids, tactical }] }  the baseline actions taken this turn (key: s.moves[side] when taken)
 *   xQueue:  { key, list: [extra] }               experimental extra moves waiting behind the established ones
 *   exploit: key                                   the turn Exploitation last armed
 *   pressure (enemy memo): { quiet, stage, low, depth, seen }
 *   manuscript (enemy memo): { r, c, by }
 *   shelves (enemy memo): { cells, next, open }
 *
 * The engine's hooks (coordinated turns, the queue, supported attacks) are in js/engine.js, marked EXPERIMENT. */
(function (root, factory) {
  const install = factory();
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.FD.Engine);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return function install(Engine) {
    if (Engine.ACTIONS.endTurn) return Engine;   // installed once
    const { INFO, TYPES, defineRule, defineAction, opponent, DIRS } = Engine;
    const MOVERS = TYPES.filter(t => INFO[t].mover);
    const on = (s, side, id) => !!(s && s.mods && s.mods[side] && s.mods[side]['exp_' + id]);
    const myTurn = (v, side) => v.phase === 'battle' && v.turn === side;
    const turnKey = (s, side) => (s.moves && s.moves[side]) || 0;
    const adj = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
    const live = (s, side) => s.pieces.filter(p => p.owner === side && p.alive && p.r >= 0);

    /* ---------- Coordinated turns (variant B) ----------
     * A side's baseline this turn: a maneuver (a move that does not attack) and a tactical action (a move or an attack),
     * by two different pieces, in either order. A first move that does not attack is counted as the maneuver, which
     * leaves the tactical action (strictly the wider of the two) for the second. A turn-using action (Prod, Survey,
     * Fortify, Swap) counts as one baseline action: Swap as the maneuver, the rest as the tactical action.
     * Extra moves from relics, doctrines and the rules (Forward!, Vengeance, Breakthrough, Steam...) are not baseline
     * actions: a move made under an armed extra spends the extra and leaves the baseline as it was. */
    function coordActs(s, side) {
      const c = s.memo && s.memo[side] && s.memo[side].coord;
      return c && c.key === turnKey(s, side) ? c.acts : [];
    }
    // The pieces a second baseline action may not use, and whether it may attack; null when the baseline does not
    // constrain this turn (off, not the side's turn, no action taken, or both taken).
    function coordLimit(s, side) {
      if (!on(s, side, 'coord') || s.phase !== 'battle' || s.turn !== side) return null;
      const acts = coordActs(s, side);
      if (acts.length !== 1) return null;
      return { not: acts[0].ids.slice(), attack: !acts[0].tactical, cls: acts[0].tactical ? 'maneuver' : 'tactical' };
    }
    // Filter one piece's moves by the baseline (the engine calls this from movesFor and legalMoves). An armed extra
    // move is the extra's own business: the baseline does not touch it.
    function coordFilter(s, p, moves) {
      if (!moves.length || !p) return moves;
      const ex = s.extra && s.extra[p.owner];
      if (ex && ex.armed) return moves;
      const L = coordLimit(s, p.owner);
      if (!L) return moves;
      if (L.not.indexOf(p.id) >= 0) return [];
      return L.attack ? moves : moves.filter(m => !m.attack && !m.pass);
    }
    function coordRecord(s, side, ids, tactical) {
      if (!on(s, side, 'coord')) return;
      const acts = coordActs(s, side).concat([{ ids: ids.slice(), tactical: !!tactical }]);
      s.memo[side].coord = { key: turnKey(s, side), acts };
    }
    // After a baseline action: whether the turn goes on for the second one (taken, and some legal move is left).
    function coordContinues(s, side) {
      if (!on(s, side, 'coord') || s.phase !== 'battle' || s.turn !== side) return false;
      return coordActs(s, side).length === 1 && Engine.legalMoves(s, side).some(m => !m.pass);
    }
    // Whether a turn-using action may be the baseline action now, and with which pieces.
    function coordAllowsAction(s, side, A, target) {
      if (!on(s, side, 'coord') || A.kind !== 'turn') return true;
      const ex = s.extra && s.extra[side];
      if (ex && ex.armed) return false;   // an armed extra move comes first
      const L = coordLimit(s, side);
      if (!L) return coordActs(s, side).length < 2;
      const cls = A.coordAs || 'tactical';
      if (L.cls === 'maneuver' && cls !== 'maneuver') return false;
      const ids = actionIds(target);
      return !ids.some(id => L.not.indexOf(id) >= 0);
    }
    const actionIds = t => (t && typeof t === 'object' ? ['by', 'a', 'b', 'id'].map(k => t[k]).filter(x => typeof x === 'string') : typeof t === 'string' ? [t] : []);

    /* ---------- The queue (the arbitration policy, docs/COMBAT_LAB.md 5) ----------
     * The established extra moves keep their order and their engine. An experimental extra move (Exploitation's
     * follow-up) never overwrites or preempts one: it waits in s.memo[side].xQueue and is armed by applyMove once no
     * extra move is armed or primed, in the same turn. One that finds no legal move under its lock is dropped. */
    function queueExtra(s, side, extra) {
      const q = s.memo[side].xQueue;
      const list = q && q.key === turnKey(s, side) ? q.list.slice() : [];
      list.push(extra);
      s.memo[side].xQueue = { key: turnKey(s, side), list };
    }
    function popQueue(s, side) {
      const q = s.memo && s.memo[side] && s.memo[side].xQueue;
      if (!q) return null;
      if (q.key !== turnKey(s, side) || !q.list.length) { delete s.memo[side].xQueue; return null; }
      const ex = s.extra && s.extra[side];
      if (ex && (ex.armed || ex.primed)) return null;
      while (q.list.length) {
        const next = q.list.shift();
        if (Engine.armExtra(s, side, next)) {
          if (!q.list.length) delete s.memo[side].xQueue;
          return next;
        }
      }
      delete s.memo[side].xQueue;
      return null;
    }

    /* ---------- End turn and Decline ---------- */
    defineAction({
      id: 'endTurn', key: 'F', kind: 'free', held: () => false,
      // Under coordinated turns, once a baseline action is taken: the rest of the turn is skipped (the second baseline
      // action, an armed extra move and anything queued). Never before the first action: passing is not a move.
      canUse: (v, side) => myTurn(v, side) && on(v, side, 'coord') && coordActs(v, side).length >= 1,
      targets: () => [null],
      apply(s, side) {
        s.extra[side] = null;
        if (s.memo[side]) delete s.memo[side].xQueue;
        s.passTurn = side;
        return { data: { kind: 'endTurn' } };
      },
    });
    defineAction({
      id: 'decline', key: 'D', kind: 'free', held: () => false,
      // An optional experimental extra move (Exploitation's follow-up) may be declined. The turn then goes on if the
      // baseline still has an action, and passes otherwise.
      canUse: (v, side) => myTurn(v, side) && !!(v.extra[side] && v.extra[side].armed && v.extra[side].optional),
      targets: () => [null],
      apply(s, side) {
        s.extra[side] = null;
        if (popQueue(s, side)) return { data: { kind: 'decline', next: true } };
        if (!coordContinues(s, side)) s.passTurn = side;
        return { data: { kind: 'decline' } };
      },
    });

    /* ---------- Exploitation (variant C) ----------
     * Once a turn, when a piece of the side wins an attack on a horror that was already revealed (truly, not a face it
     * wore), another piece of the side may step one square without attacking. It may be declined (D). */
    defineRule({
      id: 'exploit', mod: 'exp_exploit',
      on: {
        attackResolved(s, ctx, side, fx) {
          // A seized move (the other side moving this side's piece) is not this side's turn.
          if (s.seizeHold || ctx.side !== side || ctx.result !== 'attacker' || !ctx.defWasRevealed || ctx.defMask) return;
          if (s.memo[side].exploit === turnKey(s, side)) return;
          fx.memo(side, 'exploitReady', { key: turnKey(s, side), by: ctx.attacker.id });
        },
        // Queued, not armed: the engine arms it once the established extra moves are spent, and reports it then
        // (applyMove's EXPERIMENT block), so a follow-up that never finds a legal move is never reported.
        afterMove(s, ctx, side) {
          const r = s.memo[side] && s.memo[side].exploitReady;
          if (ctx.side !== side || !r) return;
          delete s.memo[side].exploitReady;
          if (r.key !== turnKey(s, side) || ctx.attackResult !== 'attacker') return;
          s.memo[side].exploit = turnKey(s, side);
          queueExtra(s, side, { lock: { not: [r.by] }, noAttack: true, oneStep: true, optional: true, src: 'exploit', by: r.by });
        },
      },
    });

    /* ---------- Probe ----------
     * Once a fight, free: a mover of the side beside a hidden piece of the other side learns how that piece's rank
     * compares with its own: above, equal or below. Both sides read the answer (the two pieces touched): the other side
     * learns the same comparison about the prober when its piece is a mover. A trap or the Volume answers too, as a
     * mover in its place would: a mover's kind is drawn from the prober's own pencil marks for that piece (Deduce on the
     * prober's view, weighted), so the answer says nothing the prober could not already expect, and every answer stays
     * true: it rules out only movers, never a stationary kind. One draw of the rules' dice is made whatever the target is,
     * so the dice never depend on its hidden kind. A piece whose kind its own side does not know (a bought horror) does
     * not probe. */
    const CMP = ['below', 'equal', 'above'];
    const cmpOf = (r, mine) => (r > mine ? 'above' : r === mine ? 'equal' : 'below');
    function probeTargets(v, side) {
      const out = [];
      for (const p of v.pieces) {
        // A disguised piece does not probe (the comparison would tell its true rank against its face).
        if (p.owner !== side || !p.alive || p.r < 0 || !p.type || !INFO[p.type].mover || p.mask || (p.borrowed && !p.revealed)) continue;
        for (const q of v.pieces) if (q.owner !== side && q.alive && q.r >= 0 && !q.revealed && adj(p, q)) out.push({ by: p.id, at: q.id });
      }
      return out;
    }
    // The pencil marks (js/deduce.js) are loaded after the rules everywhere (the page, the worker, Node), so they are
    // looked up when a probe is made, not at install.
    function deduceLib() {
      if (typeof require === 'function') { try { return require('./deduce.js'); } catch (e) { /* not Node */ } }
      const g = typeof self !== 'undefined' ? self : typeof globalThis !== 'undefined' ? globalThis : null;
      return (g && g.FD && g.FD.Deduce) || null;
    }
    /* The answer a trap or the Volume gives: that of a mover drawn from the prober's own marks for the piece (x in [0,1)).
     * If the marks leave it no mover (the prober already knows it never moves), any answer tells nothing new: the
     * answers some mover could give, by the side's own living counts. */
    function stationaryAnswer(s, side, q, mine, x) {
      const D = deduceLib();
      let ws = null;
      if (D && D.ofView) {
        try {
          const b = D.ofView(Engine.viewFor(s, side));
          const d = b && b.pieces && b.pieces[q.id];
          if (d && d.probs) ws = MOVERS.map(t2 => [t2, d.probs[t2] || 0]).filter(([, w]) => w > 0);
        } catch (e) { ws = null; }
      }
      if (ws && ws.length) {
        let total = 0;
        for (const [, w] of ws) total += w;
        let roll = x * total;
        for (const [t2, w] of ws) { roll -= w; if (roll < 0) return cmpOf(INFO[t2].rank, mine); }
        return cmpOf(INFO[ws[ws.length - 1][0]].rank, mine);
      }
      const left = t2 => (s.armies[q.owner][t2] || 0) - ((s.falls && s.falls[q.owner] && s.falls[q.owner][t2]) || 0);
      const can = CMP.filter(a => MOVERS.some(t2 => left(t2) > 0 && cmpOf(INFO[t2].rank, mine) === a));
      const pool = can.length ? can : CMP;
      return pool[Math.min(pool.length - 1, Math.floor(x * pool.length))];
    }
    defineAction({
      id: 'probe', key: 'P', kind: 'free', mod: 'exp_probe',
      uses: m => (m.exp_probe ? (typeof m.exp_probe === 'number' ? m.exp_probe : 1) : 0),
      canUse: (v, side) => myTurn(v, side) && ((v.uses && v.uses[side] && v.uses[side].probe) || 0) > 0,
      targets: probeTargets,
      apply(s, side, t, fx) {
        const p = Engine.byId(s, t.by), q = Engine.byId(s, t.at);
        if (!p || !q || !p.alive || !q.alive || !adj(p, q) || q.revealed || (p.borrowed && !p.revealed)) return false;
        const mine = INFO[p.type].rank, foe = q.owner;
        const x = fx.rand();   // always drawn, whatever the target is
        const answer = INFO[q.type].mover ? cmpOf(INFO[q.type].rank, mine) : stationaryAnswer(s, side, q, mine, x);
        // What the prober's side learns of the target: the movers whose rank disagrees with the answer.
        const outQ = MOVERS.filter(t2 => cmpOf(INFO[t2].rank, mine) !== answer);
        // statics: the card says "or a piece that never moves" (a probe never rules a trap or the Volume out).
        const cmp = answer === 'above' ? { at: mine + 1, high: true, ref: p.type, statics: true } : answer === 'below' ? { at: mine, high: false, ref: p.type, statics: true } : null;
        fx.learn(side, q.id, outQ, cmp ? { rule: 'probe', cmp } : 'probe');
        // What the other side learns of the prober: it is a mover, and, against a mover, the same comparison.
        const outP = TYPES.filter(t2 => !INFO[t2].mover);
        if (INFO[q.type].mover) {
          const theirs = INFO[q.type].rank;
          for (const t2 of MOVERS) {
            const rel = cmpOf(theirs, INFO[t2].rank);   // the target against a prober of kind t2
            if (rel !== answer) outP.push(t2);
          }
        }
        // An unreadable side (the Asylum: they learn nothing from your pieces' doings) gives nothing back.
        if (!p.revealed && !(s.mods[side] && s.mods[side].unreadable)) fx.learn(foe, p.id, outP, 'probe');
        fx.spend(side, 'probe');
        return { ids: [p.id, q.id], data: { kind: 'probe', answer } };
      },
    });

    /* ---------- Tactical swap ----------
     * Two orthogonally adjacent movers of the side trade squares, in the open, as the turn's action (under
     * coordinated turns, as the maneuver). Neither attacks. A piece that could not move now (held, resting, frozen,
     * pinned, a train's car) cannot swap; neither can a trap or the Volume. Both are seen to move one square. */
    function swapTargets(v, side) {
      const ps = v.pieces.filter(p => p.owner === side && p.alive && p.r >= 0 && !p.piled && p.type && INFO[p.type].mover && Engine.movesFor(v, p).length > 0);
      const out = [];
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        if (!adj(ps[i], ps[j])) continue;
        const [a, b] = [ps[i].id, ps[j].id].sort();
        out.push({ a, b });
      }
      return out;
    }
    defineAction({
      id: 'swap', key: 'M', kind: 'turn', coordAs: 'maneuver', mod: 'exp_swap',
      held: m => !!m.exp_swap,
      canUse: (v, side) => myTurn(v, side) && !(v.extra[side] && v.extra[side].armed) && swapTargets(v, side).length > 0,
      targets: swapTargets,
      apply(s, side, t, fx) {
        const a = Engine.byId(s, t.a), b = Engine.byId(s, t.b);
        if (!a || !b || !adj(a, b)) return false;
        for (const p of [a, b]) {
          p.lastFrom = [p.r, p.c]; p.moved = true; p.steps = (p.steps || 0) + 1; p.far = Math.max(p.far || 0, 1);
          if (s.movedThisTurn[side].indexOf(p.id) < 0) s.movedThisTurn[side].push(p.id);
        }
        fx.swap(a.id, b.id);
        return { ids: [a.id, b.id], data: { kind: 'swap' } };
      },
    });

    /* ---------- Anti-stall pressure ----------
     * Counted at the end of each full round (the horrors' turn end). Progress is public only: a new low in the pieces
     * standing (a raising does not reset it), a piece shown for the first time, or a side's mover reaching a row it
     * never reached before toward the other's back row. Rounds without progress: 4, a warning; 6, each side learns a
     * group of the other's pieces holding its Volume; 9, a group of two; 12, both Volumes are shown. Each step is
     * given once; progress resets the count, never what was given. */
    const PRESSURE = { warn: 4, wide: 6, narrow: 9, show: 12 };
    function volumeGroup(s, side, n) {
      const vol = s.pieces.find(p => p.owner === side && p.alive && p.type === 'banner');
      if (!vol || vol.revealed) return null;
      // Pieces that could be the Volume to anyone watching: hidden (no face shown), never seen to move, on the board. An
      // unreadable side's pieces all look unmoved (Engine.viewFor), so there any hidden piece may stand in the group.
      const blind = !!(s.mods[side] && s.mods[side].unreadable);
      const cands = s.pieces.filter(p => p.owner === side && p.alive && p.r >= 0 && !p.revealed && !p.mask && (blind || !p.moved) && p !== vol);
      for (let i = cands.length - 1; i > 0; i--) { const j = Math.floor(Engine.ruleRand(s) * (i + 1)); [cands[i], cands[j]] = [cands[j], cands[i]]; }
      return [vol.id].concat(cands.slice(0, Math.max(0, n - 1)).map(p => p.id)).sort();
    }
    function pressureMark(s) {
      const alive = s.pieces.filter(p => p.alive).length;
      const seen = s.pieces.filter(p => p.revealed).map(p => p.id);
      // A side's depth: its deepest living piece on the board, by square alone (public: no kind, no movement read).
      const depth = {};
      for (const side of ['player', 'enemy']) {
        let d = 0;
        for (const p of live(s, side)) if (p.r >= 0) d = Math.max(d, side === 'player' ? s.rows - 1 - p.r : p.r);
        depth[side] = d;
      }
      return { alive, seen, depth };
    }
    defineRule({
      id: 'pressure', mod: 'exp_pressure',
      on: {
        turnEnd(s, ctx, side, fx) {
          if (side !== 'enemy' || ctx.side !== 'enemy') return;
          const m = pressureMark(s);
          const P = s.memo.enemy.pressure || { quiet: 0, stage: 0, low: m.alive, seen: m.seen, depth: m.depth };
          const newSeen = m.seen.filter(id => P.seen.indexOf(id) < 0);
          const progress = m.alive < P.low || newSeen.length > 0 || ['player', 'enemy'].some(sd => m.depth[sd] > (P.depth[sd] || 0));
          const next = { quiet: progress ? 0 : P.quiet + 1, stage: P.stage, low: Math.min(P.low, m.alive), seen: P.seen.concat(newSeen), depth: { player: Math.max(P.depth.player || 0, m.depth.player), enemy: Math.max(P.depth.enemy || 0, m.depth.enemy) } };
          const out = [];
          const step = (stage, n) => {
            next.stage = stage;
            for (const sd of ['player', 'enemy']) {
              const group = volumeGroup(s, sd, n);
              if (group) fx.zone(opponent(sd), group, 'banner', 1, 'pressure');
            }
            out.push({ ids: [], data: { kind: 'pressure', stage, n } });
          };
          if (next.quiet >= PRESSURE.show && next.stage < 4) {
            next.stage = 4;
            const ids = [];
            for (const sd of ['player', 'enemy']) { const vol = s.pieces.find(p => p.owner === sd && p.alive && p.type === 'banner'); if (vol && fx.reveal(vol.id, 'rule')) ids.push(vol.id); }
            out.push({ ids, data: { kind: 'pressure', stage: 4 } });
          } else if (next.quiet >= PRESSURE.narrow && next.stage < 3) step(3, 2);
          else if (next.quiet >= PRESSURE.wide && next.stage < 2) step(2, 4);
          else if (next.quiet >= PRESSURE.warn && next.stage < 1) { next.stage = 1; out.push({ ids: [], data: { kind: 'pressure', stage: 1 } }); }
          fx.memo('enemy', 'pressure', next);
          return out.length ? out : undefined;
        },
      },
    });

    /* ---------- The Forbidden Manuscript ----------
     * A marked square at the board's centre (the open square nearest it). The first side to end a move there with a
     * mover reads it once: that piece is shown to both sides, and the side moves again at once with another piece
     * (attacks allowed). Then the Manuscript is spent. */
    function manuscriptSquare(s) {
      const cr = (s.rows - 1) / 2, cc = (s.cols - 1) / 2;
      let best = null, bd = Infinity;
      for (let r = s.deployRows; r < s.rows - s.deployRows; r++) for (let c = 0; c < s.cols; c++) {
        if (Engine.isLake(s, r, c)) continue;
        const d = Math.abs(r - cr) + Math.abs(c - cc) + (c < cc ? 0.01 : 0);
        if (d < bd) { bd = d; best = { r, c }; }
      }
      return best;
    }
    defineRule({
      id: 'manuscript', mod: 'exp_manuscript',
      on: {
        fightStart(s, ctx, side, fx) {
          if (side !== 'enemy' || (s.memo.enemy && s.memo.enemy.manuscript)) return;
          const at = manuscriptSquare(s);
          if (!at) return;
          fx.memo('enemy', 'manuscript', { r: at.r, c: at.c, by: null });
          return { ids: [], data: { kind: 'manuscriptPlaced', r: at.r, c: at.c } };
        },
        afterMove(s, ctx, side, fx) {
          const M = s.memo.enemy && s.memo.enemy.manuscript;
          if (s.seizeHold || side !== ctx.side || !M || M.by || !ctx.mover || !ctx.mover.alive || ctx.mover.r !== M.r || ctx.mover.c !== M.c) return;
          if (!INFO[ctx.mover.type].mover) return;
          fx.memo('enemy', 'manuscript', { r: M.r, c: M.c, by: side });
          fx.reveal(ctx.mover.id, 'rule');
          queueExtra(s, side, { lock: { not: [ctx.mover.id] }, src: 'manuscript' });
          return { ids: [ctx.mover.id], data: { kind: 'manuscript' } };
        },
      },
    });

    /* ---------- The Shifting Shelves ----------
     * Two neutral squares (open or shelved) are passages. Every 4 rounds they change: open ones shelve and shelved
     * ones open, said a round before (memo.enemy.shelves.next is the round they change on). A passage with a piece on
     * it, or one whose shelving would cut the board in two, stays as it is that time. */
    const SHELF_EVERY = 4;
    function connected(s, extraLake) {
      const open = (r, c) => Engine.inBounds(s, r, c) && !Engine.isLake(s, r, c) && !(extraLake && extraLake.some(x => x.r === r && x.c === c));
      let start = null, total = 0;
      for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) if (open(r, c)) { total++; if (!start) start = [r, c]; }
      if (!start) return false;
      const seen = new Set([start.join(',')]), stack = [start];
      while (stack.length) {
        const [r, c] = stack.pop();
        for (const [dr, dc] of DIRS) { const k = (r + dr) + ',' + (c + dc); if (!seen.has(k) && open(r + dr, c + dc)) { seen.add(k); stack.push([r + dr, c + dc]); } }
      }
      return seen.size === total;
    }
    function shelfCells(s) {
      // Choose two squares from the neutral rows by the rules' dice: one now shelved (not an Eye) and one now open,
      // in different columns, preferring squares that keep the board in one piece when shelved.
      const eyes = s.eyes || [];
      const isEye = (r, c) => eyes.some(([er, ec]) => er === r && ec === c);
      const shelved = [], open = [];
      for (let r = s.deployRows; r < s.rows - s.deployRows; r++) for (let c = 0; c < s.cols; c++) {
        if (isEye(r, c)) continue;
        (Engine.isLake(s, r, c) ? shelved : open).push({ r, c });
      }
      const pick = list => list.length ? list[Math.floor(Engine.ruleRand(s) * list.length)] : null;
      const a = pick(shelved);
      const okOpen = open.filter(x => (!a || x.c !== a.c) && connected(s, [x]));
      const b = pick(okOpen);
      // Each passage remembers the state the Shelves left it in: one another rule has changed since (Fortify, a flood)
      // is left alone from then on.
      return [a, b].filter(Boolean).map(x => ({ r: x.r, c: x.c, lake: Engine.isLake(s, x.r, x.c) }));
    }
    defineRule({
      id: 'shelves', mod: 'exp_shelves',
      on: {
        fightStart(s, ctx, side, fx) {
          if (side !== 'enemy' || (s.memo.enemy && s.memo.enemy.shelves)) return;
          const cells = shelfCells(s);
          if (!cells.length) return;
          fx.memo('enemy', 'shelves', { cells, next: 1 + SHELF_EVERY, changes: 0 });
          return { ids: [], data: { kind: 'shelvesPlaced', cells } };
        },
        turnEnd(s, ctx, side, fx) {
          if (side !== 'enemy' || ctx.side !== 'enemy') return;
          const S = s.memo.enemy && s.memo.enemy.shelves;
          if (!S) return;
          // turnCount counts the round just ended until checkEnd moves it on: the change lands as round `next` begins.
          if (s.turnCount + 1 === S.next - 1) return { ids: [], data: { kind: 'shelvesWarn', next: S.next } };
          if (s.turnCount + 1 !== S.next) return;
          const changed = [], cells = [];
          for (const x of S.cells) {
            const lake = Engine.isLake(s, x.r, x.c);
            const keep = () => cells.push(Object.assign({}, x));
            if (x.gone || lake !== x.lake) { cells.push(Object.assign({}, x, { gone: true })); continue; }
            const busy = Engine.pieceAt(s, x.r, x.c) || Engine.poolAt(s, x.r, x.c) || (s.burrow || []).some(([br, bc]) => br === x.r && bc === x.c);
            if (busy || (!lake && !connected(s, [x]))) { keep(); continue; }
            fx.terrain(x.r, x.c, !lake);
            cells.push({ r: x.r, c: x.c, lake: !lake });
            changed.push({ r: x.r, c: x.c, open: lake });
          }
          fx.memo('enemy', 'shelves', { cells, next: S.next + SHELF_EVERY, changes: (S.changes || 0) + 1 });
          return changed.length ? { ids: [], data: { kind: 'shelvesShift', changed } } : undefined;
        },
      },
    });

    /* ---------- The laboratory's boards ----------
     * Other sizes for the Battle Laboratory only (no floor deals them): 6 by 6, 5 by 8 and 6 by 8 (columns by rows), set up
     * two rows deep like every floor, with a few shelves turned half a turn about the centre so both sides meet the same
     * board. Named lab*, so no test or floor that reads the floors' boards (d1a to d6c, f1a to f6c) ever meets them. */
    Object.assign(Engine.BOARDS, {
      lab6x6: { cols: 6, rows: 6, deployRows: 2, maxTurns: 60, lakes: [[2, 1], [3, 4]], eyes: [], tide: false },
      lab5x8: { cols: 5, rows: 8, deployRows: 2, maxTurns: 60, lakes: [[3, 1], [4, 3]], eyes: [], tide: false },
      lab6x8: { cols: 6, rows: 8, deployRows: 2, maxTurns: 60, lakes: [[3, 1], [4, 4], [2, 3], [5, 2]], eyes: [], tide: false },
    });

    // The engine's hooks (js/engine.js, EXPERIMENT blocks) call these only for a side holding the switch.
    Object.assign(Engine.EXP_HOOKS, { coordFilter, coordRecord, coordContinues, coordAllowsAction, popQueue });
    Object.assign(Engine, {
      EXP_RULES: ['coord', 'exploit', 'probe', 'support', 'swap', 'forward', 'pressure', 'manuscript', 'shelves', 'intent'],
      expOn: on, coordActs, coordLimit, coordFilter, coordRecord, coordContinues, coordAllowsAction, queueExtra, popQueue,
      PRESSURE, manuscriptSquare, LAB_BOARDS: ['lab6x6', 'lab5x8', 'lab6x8'],
    });
    return Engine;
  };
});
