/* None of Us May Wake: the combat rules (docs/COMBAT.md).
 *
 * Coordinated turns (End turn), Exploitation (Decline), Probe, supported attacks, the tactical swap, the horrors'
 * forward deployment and intentions, anti-stall pressure, and the two battlefield conditions (the Forbidden
 * Manuscript, the Shifting Shelves). Each is held through a side mod of its own id, which Run.fightGame sets for every
 * fight of a descent (Run.combatOf); a game made without them (Engine.createGame with no cfg.combat, as the engine's own
 * tests make them) plays the classic rules. Exploitation and the Probe are no longer base rules (the owner, 9 Dec
 * 2026): a descent sets them on the horrors' side only from the Terrors (The Press, They Remember: Run.terrorCombat),
 * the Probe on yours only from the Sounding Cane, and a test may still name either in cfg.combat. Your own forms are an
 * ability (Exploitation, js/expansions.js) and a legendary relic (the Spirit Trumpet, below). The mods are set on both
 * sides alike (forwardDeploy and intent on the horrors only), so both views print them, the horrors' sampled worlds
 * carry them (Search.worldFromView copies view.mods and view.memo), and a save keeps them on the game.
 *
 * State lives in s.memo[side] (public: both views hold it, so nothing hidden may go there):
 *   coord:   { key, acts: [{ ids, tactical }] }  the baseline actions taken this turn (key: s.moves[side] when taken)
 *   xQueue:  { key, list: [extra] }               extra moves of these rules waiting behind the established ones
 *   exploit: key                                   the turn Exploitation last armed
 *   trumpet: { key, n }                            the Spirit Trumpet's reveals this turn
 *   pressure (enemy memo): { quiet, stage, low, depth, seen }
 *   manuscript (enemy memo): { r, c, by }
 *   shelves (enemy memo): { cells, next, open }
 *
 * The engine's hooks (coordinated turns, the queue, supported attacks, forward squares) are in js/engine.js, marked
 * "Combat rules". */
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
    const on = (s, side, id) => !!(s && s.mods && s.mods[side] && s.mods[side][id]);
    const myTurn = (v, side) => v.phase === 'battle' && v.turn === side;
    const turnKey = (s, side) => (s.moves && s.moves[side]) || 0;
    const adj = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
    const live = (s, side) => s.pieces.filter(p => p.owner === side && p.alive && p.r >= 0);

    /* ---------- Coordinated turns (variant B) ----------
     * A side's baseline this turn: a maneuver (a move that does not attack) and a tactical action (a move or an attack),
     * by two different pieces, in either order. A first move that does not attack is counted as the maneuver, which
     * leaves the tactical action (strictly the wider of the two) for the second. A turn-using action (Prod, Survey,
     * Fortify, Swap) counts as one baseline action: Swap as the maneuver, the rest as the tactical action.
     * Extra moves from relics, doctrines and the rules (Forward!, Take Up the Sword, Breakthrough, Steam...) are not baseline
     * actions: a move made under an armed extra spends the extra and leaves the baseline as it was, and refusing or
     * losing one (Stand down, Stay, Broken Spring, Decline, a lapse) leaves the baseline's actions as they were too
     * (js/engine.js, useAction). Under an ordeal's gate the second action is a move the gate allows; the gates give way
     * only when they alone leave the side no move (Engine.gatesLapse), never because the baseline has used a piece, so
     * what a give-way tells stays true. */
    function coordActs(s, side) {
      const c = s.memo && s.memo[side] && s.memo[side].coord;
      return c && c.key === turnKey(s, side) ? c.acts : [];
    }
    // Whether the side has acted this turn: a baseline action, or any move (one under an extra move included).
    const acted = (s, side) => coordActs(s, side).length > 0 || ((s.movedThisTurn && s.movedThisTurn[side]) || []).length > 0;

    /* ---------- Go again (docs/ENGINE_REWORK.md; the owner, 9 Dec 2026) ----------
     * Go again gives the side another turn's two actions (a maneuver and a tactical action, by two different pieces),
     * by any pieces, those that acted included, and it stays the same turn: what is once a turn is not given again, and
     * nothing that opens a turn (turnBegun) fires again. The baseline's actions come in pairs: the turn's own (acts 0
     * and 1), then one pair for each go again (2 and 3, 4 and 5...), each pair bound as the first is. The source of each
     * go again pays for it as its own rule says (once a fight, a horror destroyed, a price in sanity: the run reads
     * ev.againTaken, the source whose pair the action began). Your side alone goes again (Engine.uncapped): the horrors'
     * turn keeps its cap. memo.again: { key, n, srcs } (public: both views hold it), gone with the turn. Under the
     * classic rules (no coord: one move a turn) go again is one more move, a tactical action, by any piece. */
    function againOf(s, side) {
      const a = s.memo && s.memo[side] && s.memo[side].again;
      return a && a.key === turnKey(s, side) ? a : null;
    }
    // How many times the side has gone again this turn, and the baseline's actions the turn holds.
    const againCount = (s, side) => (againOf(s, side) || { n: 0 }).n;
    const coordAllowance = (s, side) => 2 * (1 + againCount(s, side));
    // Whether the side may go again now (the rule giving it asks; a source's own limits are its own).
    const againOpen = (s, side) => !!(s && s.phase === 'battle' && s.turn === side && Engine.uncapped(side) && s.memo && s.memo[side]);
    // The side's go-again record after one more from src: for a rule's fx.memo(side, 'again', ...).
    function againNext(s, side, src) {
      const a = againOf(s, side) || { key: turnKey(s, side), n: 0, srcs: [] };
      return { key: turnKey(s, side), n: a.n + 1, srcs: a.srcs.concat([src || 'again']) };
    }
    /* Go again, from a rule's effects (fx): the record under coord, or one more move in the classic rules. Returns the
     * entry the rule reports ({ data: { kind: 'again', src } }), or null when the side may not go again now. */
    const BELL_PAIRS = 64;
    function goAgain(s, side, src, fx) {
      if (!againOpen(s, side)) return null;
      if (on(s, side, 'coord')) {
        // The Third Bell (phase 5c): each copy adds another pair to the go again (its own source, so no price is paid
        // twice), at most BELL_PAIRS of them: more than a turn could take.
        const a = againNext(s, side, src), bells = Math.min(BELL_PAIRS, Engine.copies(s.mods && s.mods[side], 'thirdBell'));
        for (let i = 0; i < bells; i++) { a.n++; a.srcs.push('thirdBell'); }
        fx.memo(side, 'again', a);
      }
      else fx.arm(side, { src, type: 'tactical', optional: true, standDown: true, again: true });
      return { data: { kind: 'again', src } };
    }
    /* The round of the turn: the turn's own pair of actions (0), or the pair of a go again (1, 2...), from the moment
     * the pair before it was taken. { n, acts: the round's baseline actions, moved: the pieces that moved in the round
     * (under an extra move too) }. A turn with no go again is one round, as a turn always was. */
    function coordRound(s, side) {
      const acts = coordActs(s, side), n = Math.min(Math.floor(acts.length / 2), againCount(s, side));
      const all = (s.movedThisTurn && s.movedThisTurn[side]) || [];
      const from = n > 0 ? (acts[2 * n - 1].m || 0) : 0;
      return { n, acts: acts.slice(2 * n), moved: all.slice(from) };
    }
    // The source whose go-again pair the side's last baseline action began (null when it began none).
    function againBegun(s, side) {
      const n = coordActs(s, side).length, a = againOf(s, side);
      if (!a || n < 3 || n % 2 !== 1) return null;
      return a.srcs[(n - 3) / 2] || null;
    }

    // The pieces a pair's second baseline action may not use, and whether it may attack; null when the baseline does not
    // constrain this turn (off, not the side's turn, no action of the pair taken, or the turn's actions all taken).
    function coordLimit(s, side) {
      if (!on(s, side, 'coord') || s.phase !== 'battle' || s.turn !== side) return null;
      const acts = coordActs(s, side);
      if (acts.length % 2 !== 1 || acts.length >= coordAllowance(s, side)) return null;
      const a = acts[acts.length - 1];
      const spurs = Engine.copies(s.mods && s.mods[side], 'championsSpurs'), top = spurs ? spurred(s, side, spurs) : null;
      return { not: top ? a.ids.filter(id => !top.has(id)) : a.ids.slice(), attack: !a.tactical, cls: a.tactical ? 'maneuver' : 'tactical' };
    }
    /* The Champion's Spurs (phase 5c): the pieces of the side's highest rank may take both actions of a pair; each copy
     * takes the next rank down too (two copies: the 7s and the 6s, or the highest two ranks the side has left). */
    function spurred(s, side, n) {
      const ranks = [...new Set(s.pieces.filter(p => p.alive && p.owner === side && p.r >= 0 && INFO[p.type] && INFO[p.type].mover)
        .map(p => INFO[p.type].rank))].sort((a, b) => b - a).slice(0, n);
      return new Set(s.pieces.filter(p => p.alive && p.owner === side && p.r >= 0 && INFO[p.type] && INFO[p.type].mover && ranks.indexOf(INFO[p.type].rank) >= 0).map(p => p.id));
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
    // m: how many moves of the turn had been made as the action was taken (where a go-again pair's moves begin).
    function coordRecord(s, side, ids, tactical) {
      if (!on(s, side, 'coord')) return;
      const m = ((s.movedThisTurn && s.movedThisTurn[side]) || []).length;
      const acts = coordActs(s, side).concat([{ ids: ids.slice(), tactical: !!tactical, m }]);
      s.memo[side].coord = { key: turnKey(s, side), acts };
    }
    // After an action, a move or a refused extra move: whether the turn goes on for the baseline (an action of the two is
    // left, and some legal move for it). An extra move spent before the first baseline action leaves both.
    // Go again: a pair whose second action has no move left (no other piece can take it) is passed, and the next pair
    // begins (a record with no pieces, skip), so a go again is never lost to the pair before it.
    function coordContinues(s, side) {
      if (!on(s, side, 'coord') || s.phase !== 'battle' || s.turn !== side) return false;
      for (;;) {
        const acts = coordActs(s, side);
        if (acts.length >= coordAllowance(s, side)) return false;
        if (Engine.legalMoves(s, side).some(m => !m.pass)) return true;
        // A pair that cannot be finished skips its other half only when a go again's pair is still to come; the last
        // pair's open half is passed up, and the turn is said to end (coordPassSaid).
        if (acts.length % 2 !== 1 || acts.length + 1 >= coordAllowance(s, side)) return false;
        const m = ((s.movedThisTurn && s.movedThisTurn[side]) || []).length;
        s.memo[side].coord = { key: turnKey(s, side), acts: acts.concat([{ ids: [], tactical: !acts[acts.length - 1].tactical, m, skip: true }]) };
      }
    }
    // Whether a turn-using action may be the baseline action now, and with which pieces. An action that refuses the
    // armed extra move (Stand down) is no baseline action: it is always the side's to take.
    function coordAllowsAction(s, side, A, target) {
      if (!on(s, side, 'coord') || A.kind !== 'turn' || A.refusesExtra) return true;
      const ex = s.extra && s.extra[side];
      if (ex && ex.armed) return false;   // an armed extra move comes first
      const L = coordLimit(s, side);
      if (!L) return coordActs(s, side).length < coordAllowance(s, side);
      const cls = A.coordAs || 'tactical';
      if (L.cls === 'maneuver' && cls !== 'maneuver') return false;
      const ids = actionIds(target);
      return !ids.some(id => L.not.indexOf(id) >= 0);
    }
    // The pieces a turn-using action is made by or on: its target's piece ids (an object's by/a/b/id; Survey's target is
    // the sapper's id itself).
    const actionIds = t => (t && typeof t === 'object' ? ['by', 'a', 'b', 'id'].map(k => t[k]).filter(x => typeof x === 'string') : typeof t === 'string' ? [t] : []);

    /* ---------- The queue (the arbitration policy, docs/COMBAT.md 5) ----------
     * The established extra moves keep their order and their engine. An extra move of these rules (Exploitation's
     * follow-up) never overwrites or preempts one: it waits in s.memo[side].xQueue and is armed by applyMove once no
     * extra move is armed or primed, in the same turn. One that finds no legal move under its lock is dropped, and said
     * as offered and passed up (Decline's words; Engine expArmQueued): whether a piece could move may turn on hidden
     * kinds. */
    function queueExtra(s, side, extra) {
      const q = s.memo[side].xQueue;
      const list = q && q.key === turnKey(s, side) ? q.list.slice() : [];
      list.push(extra);
      s.memo[side].xQueue = { key: turnKey(s, side), list };
    }
    // The action economy (js/grants.js) queues every source's grant here when the grants flag is held.
    Engine.queueExtra = queueExtra;
    // lapsed(extra): called for each follow-up dropped because no piece its lock allows has a legal move. Whether one
    // has may turn on hidden kinds (a boxed-in mover beside hidden traps), so the engine says such a follow-up as offered
    // and passed up, as a declined one is (expArmQueued), never as nothing.
    function popQueue(s, side, lapsed) {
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
        if (lapsed && Engine.armRefusal(s, side, next) === 'no legal move') lapsed(next);
      }
      delete s.memo[side].xQueue;
      return null;
    }

    /* ---------- End turn and Decline ---------- */
    defineAction({
      id: 'endTurn', key: 'F', kind: 'free', held: () => false,
      // endsTurn: the engine passes the turn at once (a refused extra move would hand on to the baseline instead).
      endsTurn: true,
      // Under coordinated turns, once the side has acted this turn (a baseline action, or any move): the rest of the turn
      // is skipped (a baseline action left, an armed extra move and anything queued). Never before: passing is not a move.
      canUse: (v, side) => myTurn(v, side) && on(v, side, 'coord') && acted(v, side),
      targets: () => [null],
      apply(s, side) {
        s.extra[side] = null;
        if (s.memo[side]) delete s.memo[side].xQueue;
        s.passTurn = side;
        return { data: { kind: 'endTurn' } };
      },
    });
    // Stand down (js/rules.js) refuses an armed extra move: under coordinated turns it is no baseline action, and the
    // turn goes on to the baseline's actions left (js/engine.js, useAction).
    if (Engine.ACTIONS.standDown) Engine.ACTIONS.standDown.refusesExtra = true;
    defineAction({
      id: 'decline', key: 'Z', kind: 'free', held: () => false,
      // An optional extra move of these rules (the follow-ups of Exploitation and the Forbidden Manuscript) may be
      // declined. The turn then goes on to the next follow-up queued (said as the engine says one: expArmQueued), or to
      // the baseline's action left, and passes otherwise (Engine.useAction's hand-on, refusedGoesOn).
      // The action economy (js/grants.js, the grants flag): any armed grant may be declined, except the ones Stay (Z) and
      // Stand down (X) already answer, so two buttons never do one thing.
      canUse: (v, side) => myTurn(v, side) && !!(v.extra[side] && v.extra[side].armed) && (((on(v, side, 'exploit') || on(v, side, 'manuscript')) && !!v.extra[side].optional) ||
        (!!Engine.grantsOn && Engine.grantsOn(v, side) && !v.extra[side].stay && !v.extra[side].standDown)),
      targets: () => [null],
      apply(s, side) {
        s.extra[side] = null;
        s.passTurn = side;
        return { data: { kind: 'decline' } };
      },
    });

    /* ---------- Exploitation (variant C) ----------
     * Once a turn, when a piece of the side wins an attack on a horror that was already revealed (truly, not a face it
     * wore), another piece of the side may step one square without attacking. It may be declined (Z). */
    defineRule({
      id: 'exploit', mod: 'exploit',
      on: {
        attackResolved(s, ctx, side, fx) {
          // A seized move (the other side moving this side's piece) is not this side's turn.
          if (s.seizeHold || ctx.side !== side || ctx.result !== 'attacker' || !ctx.defWasRevealed || ctx.defMask) return;
          if (s.memo[side].exploit === turnKey(s, side)) return;
          fx.memo(side, 'exploitReady', { key: turnKey(s, side), by: ctx.attacker.id });
        },
        // Queued, not armed: the engine arms it once the established extra moves are spent, and reports it then
        // (applyMove's Combat rules block); one that finds no legal move is said as offered and passed up.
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
    // Held through the combat rule's mod (a count, or true for one) or the Sounding Cane's copies (js/accessions.js,
    // which gains them as the fight starts when the rule's mod is not set).
    defineAction({
      id: 'probe', key: 'O', kind: 'free', mod: 'probe',
      uses: m => (m.probe ? (typeof m.probe === 'number' ? m.probe : 1) : 0) + Engine.copies(m, 'soundingCane'),
      canUse: (v, side) => myTurn(v, side) && ((v.uses && v.uses[side] && v.uses[side].probe) || 0) > 0,
      targets: probeTargets,
      apply(s, side, t, fx) {
        const p = Engine.byId(s, t.by), q = Engine.byId(s, t.at);
        if (!p || !q || !p.alive || !q.alive || !adj(p, q) || q.revealed || (p.borrowed && !p.revealed)) return false;
        const fresh = Engine.firstLook ? Engine.firstLook(s, side, q) : false;
        const answer = compareWith(s, side, p, q, fx);
        fx.spend(side, 'probe');
        // Chain Scout (js/expansions.js): a probe by its holder keeps another Recon; the Unblinking (js/occult.js) one for
        // a horror it learned the first thing of.
        const more = Engine.afterRecon ? Engine.afterRecon(s, side, p, fx, null, q, fresh) : null;
        return [{ ids: [p.id, q.id], data: { kind: 'probe', answer } }].concat(more || []);
      },
    });
    /* ---------- The Spirit Trumpet (a legendary relic; the owner, 9 Dec 2026) ----------
     * The Probe made a relic: once a turn a copy, free (it takes no action), on its side's turn, a piece of the side
     * reveals a hidden horror beside it, without attacking. Any piece of the side may be the one beside it (a trap, the
     * book), so which piece stands there tells nothing of its kind, and nothing is learned of it. A trap or the book
     * is revealed as any horror is: the relic names no exception. A piece a rule cannot reveal (Lidless, the Hand of
     * Glory) stays hidden and the use is spent, as the Missing Courier's Dispatch's is. The turn's count is in
     * s.memo[side].trumpet ({ key: the turn, n: used }), public: every use is seen. The horrors never hold it. */
    const trumpetN = (m) => Math.min(Engine.MANY, Engine.copies(m, 'spiritTrumpet'));
    const trumpetUsed = (v, side) => { const t = v.memo && v.memo[side] && v.memo[side].trumpet; return t && t.key === turnKey(v, side) ? t.n : 0; };
    function trumpetTargets(v, side) {
      const out = [];
      for (const p of v.pieces) {
        if (p.owner !== side || !p.alive || p.r == null || p.r < 0) continue;
        for (const q of v.pieces) if (q.owner !== side && q.alive && q.r >= 0 && !q.revealed && adj(p, q)) out.push({ by: p.id, at: q.id });
      }
      return out;
    }
    // What is left of the turn's reveals (the fight screen's count on the button).
    Engine.trumpetLeft = (v, side) => Math.max(0, trumpetN(v.mods[side]) - trumpetUsed(v, side));
    defineAction({
      id: 'spiritTrumpet', key: 'O', kind: 'free', held: m => trumpetN(m) > 0,
      canUse: (v, side) => myTurn(v, side) && trumpetN(v.mods[side]) > trumpetUsed(v, side) && trumpetTargets(v, side).length > 0,
      targets: (v, side) => (trumpetN(v.mods[side]) > trumpetUsed(v, side) ? trumpetTargets(v, side) : []),
      apply(s, side, t, fx) {
        const p = Engine.byId(s, t.by), q = Engine.byId(s, t.at);
        if (!p || !q || !p.alive || !q.alive || p.owner !== side || q.owner === side || !adj(p, q) || q.revealed) return false;
        fx.memo(side, 'trumpet', { key: turnKey(s, side), n: trumpetUsed(s, side) + 1 });
        const shown = fx.reveal(q.id, 'rule');
        return shown ? { ids: [q.id], data: { kind: 'trumpet', type: q.type } } : { ids: [], data: { kind: 'blocked' } };
      },
    });

    /* The comparison a probe makes, p (side's) with q (a hidden piece beside it): what each side learns. Shared by the
     * Probe and every Recon an ability or relic grants (js/expansions.js): one rule of information for all of them. */
    function compareWith(s, side, p, q, fx) {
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
        return answer;
    }
    Engine.compareWith = compareWith;

    /* ---------- Tactical swap ----------
     * Two orthogonally adjacent movers of the side trade squares, in the open, as the turn's action (under
     * coordinated turns, as the maneuver). Neither attacks. Each must be able to make that one-square step onto the
     * other's square were it empty (Engine.swapStep: a piece held, resting, frozen, pinned, held down, kept by No
     * Retreat or another gate, or in a Works train cannot swap); neither can a trap or the Volume. Both are seen to move
     * one square, and a face either wears comes off as it would on that step (Engine.stepFaceBreaks). */
    function swapTargets(v, side) {
      if (!on(v, side, 'swap')) return [];
      // Combat rules (coord): never a piece the turn's first baseline action used (the targets offer only what
      // coordAllowsAction lets useAction take; js/rules.js keeps the turn-using actions' targets the same way).
      const L = coordLimit(v, side), used = L ? L.not : [];
      const ps = v.pieces.filter(p => p.owner === side && p.alive && p.r >= 0 && !p.piled && p.type && INFO[p.type].mover && used.indexOf(p.id) < 0);
      const back = swappedBack(v, side);
      const out = [];
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        if (!adj(ps[i], ps[j]) || !Engine.swapStep(v, ps[i], ps[j]) || !Engine.swapStep(v, ps[j], ps[i])) continue;
        const [a, b] = [ps[i].id, ps[j].id].sort();
        // No swapping back: the pair the side swapped on its own last turn may not trade squares again at once
        // (an undone swap is a free pass, and two sides could stall a fight with it; cf. Stratego's two-squares rule).
        if (back && back.a === a && back.b === b) continue;
        out.push({ a, b });
      }
      return out;
    }
    /* The pair this side swapped on its previous turn, if any (s.memo[side].swapped, public: both sides see a swap). */
    function swappedBack(v, side) {
      const m = v.memo && v.memo[side] && v.memo[side].swapped;
      return m && m.key === turnKey(v, side) - 1 ? m : null;
    }
    defineAction({
      id: 'swap', key: 'C', kind: 'turn', coordAs: 'maneuver', mod: 'swap',
      held: m => !!m.swap,
      canUse: (v, side) => myTurn(v, side) && on(v, side, 'swap') && !(v.extra[side] && v.extra[side].armed) && swapTargets(v, side).length > 0,
      targets: swapTargets,
      apply(s, side, t, fx) {
        const a = Engine.byId(s, t.a), b = Engine.byId(s, t.b);
        if (!a || !b || !adj(a, b) || !Engine.swapStep(s, a, b) || !Engine.swapStep(s, b, a)) return false;
        const pair = [a.id, b.id].sort(), back = swappedBack(s, side);
        if (back && back.a === pair[0] && back.b === pair[1]) return false;
        // The faces that come off, read before either piece moves (the gates read the position as the step begins).
        const broken = [[a, b], [b, a]].filter(([p, q]) => Engine.stepFaceBreaks(s, p, { pieceId: p.id, r: q.r, c: q.c, attack: null })).map(([p]) => p.id);
        for (const p of [a, b]) {
          p.lastFrom = [p.r, p.c]; p.moved = true; p.steps = (p.steps || 0) + 1; p.far = Math.max(p.far || 0, 1);
          if (s.movedThisTurn[side].indexOf(p.id) < 0) s.movedThisTurn[side].push(p.id);
        }
        fx.swap(a.id, b.id);
        if (s.memo && s.memo[side]) s.memo[side].swapped = { key: turnKey(s, side), a: pair[0], b: pair[1] };
        for (const id of broken) fx.unmask(id, 'move');
        return { ids: [a.id, b.id], data: { kind: 'swap' } };
      },
    });

    /* ---------- Anti-stall pressure ----------
     * Counted at the end of each full round (the horrors' turn end). Progress is public only: a new low in the pieces
     * standing (a raising does not reset it), a piece shown for the first time, or a side's mover reaching a row it
     * never reached before toward the other's back row. Rounds without progress (counted from the opening position,
     * set at the fight's start): 4, a warning; 6, every disguise on both sides falls, then each side learns a group of
     * the other's pieces holding its Volume; 9, a group of two; 12, both Volumes are shown. Each step is given once;
     * progress resets the count, never what was given. */
    const PRESSURE = { warn: 4, wide: 6, narrow: 9, show: 12 };
    /* A group of n of `side`'s pieces holding its Volume, for the other side. Every disguise falls before a group is
     * drawn (the group step's first effect), so no face, true or false, is in play. The Volume (a hidden piece then) is
     * drawn with pieces the watcher cannot tell from it by anything it sees or knows, read off the watcher's own view as
     * it will stand once the faces are off: hidden, on the board, seen to move exactly as the Volume was (an unreadable
     * side's pieces all look unmoved), and still possibly the Volume by the watcher's pencil marks (js/deduce.js: its
     * facts, gate marks, counts and the groups it was given before, so a narrower group never falls outside a wider
     * one). The other members are drawn evenly from those, so the group says nothing of which is the Volume beyond what
     * the watcher already believed. */
    function volumeGroup(s, side, n) {
      const vol = s.pieces.find(p => p.owner === side && p.alive && p.type === 'banner');
      if (!vol || vol.revealed) return null;
      const obs = opponent(side), v = Engine.viewFor(s, obs);
      for (const p of v.pieces) {
        const q = p.owner === side && Engine.byId(s, p.id);
        if (q && q.alive && q.mask && !q.revealed) Object.assign(p, { revealed: false, type: null, seen: null });
      }
      const fact = (o, id) => ((o && o[id]) || []).indexOf('banner') >= 0;
      const zs = (v.zones || []).filter(z => z.type === 'banner' && z.n === 1 && !z.atLeast && z.ids.indexOf(vol.id) >= 0);
      let marks = null;
      const D = deduceLib();
      if (D && D.ofView) { try { marks = D.ofView(v); } catch (e) { marks = null; } }
      const possible = id => {
        if (fact(v.facts, id) || fact(v.ruled, id) || zs.some(z => z.ids.indexOf(id) < 0)) return false;
        const d = marks && marks.pieces && marks.pieces[id];
        return !d || !d.cands || d.cands.indexOf('banner') >= 0;
      };
      const vv = v.pieces.find(p => p.id === vol.id);
      const cands = v.pieces.filter(p => p.owner === side && p.id !== vol.id && p.alive && p.r >= 0 && !p.piled && !p.revealed && !!p.moved === !!vv.moved && possible(p.id));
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
    const pressureMemo = m => ({ quiet: 0, stage: 0, low: m.alive, seen: m.seen, depth: m.depth });
    defineRule({
      id: 'pressure', mod: 'pressure',
      on: {
        // The yardstick is the opening position, so the first round counts as quiet only if it truly was.
        fightStart(s, ctx, side, fx) {
          if (side !== 'enemy' || (s.memo.enemy && s.memo.enemy.pressure)) return;
          fx.memo('enemy', 'pressure', pressureMemo(pressureMark(s)));
        },
        turnEnd(s, ctx, side, fx) {
          if (side !== 'enemy' || ctx.side !== 'enemy') return;
          const m = pressureMark(s);
          // A game that began without the fight's start (one built mid-battle) is measured from this round's end: this
          // round is the yardstick, not a quiet round.
          if (!s.memo.enemy.pressure) { fx.memo('enemy', 'pressure', pressureMemo(m)); return; }
          const P = s.memo.enemy.pressure;
          const newSeen = m.seen.filter(id => P.seen.indexOf(id) < 0);
          const progress = m.alive < P.low || newSeen.length > 0 || ['player', 'enemy'].some(sd => m.depth[sd] > (P.depth[sd] || 0));
          const next = { quiet: progress ? 0 : P.quiet + 1, stage: P.stage, low: Math.min(P.low, m.alive), seen: P.seen.concat(newSeen), depth: { player: Math.max(P.depth.player || 0, m.depth.player), enemy: Math.max(P.depth.enemy || 0, m.depth.enemy) } };
          const out = [];
          const step = (stage, n) => {
            next.stage = stage;
            // Every disguise on both sides falls first (said at the warning): a group then holds no face, true or false,
            // that could tell a disguise from a true one, nor a disguised Volume.
            const faces = s.pieces.filter(p => p.alive && p.mask).map(p => p.id);
            for (const id of faces) fx.unmask(id, 'pressure');
            for (const sd of ['player', 'enemy']) {
              const group = volumeGroup(s, sd, n);
              if (group) fx.zone(opponent(sd), group, 'banner', 1, 'pressure');
            }
            out.push({ ids: [], data: Object.assign({ kind: 'pressure', stage, n }, faces.length ? { faces: faces.length } : {}) });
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
     * A marked square in the middle of the board. The first side to end a move there with a mover reads it once: that
     * piece is shown to both sides, and the side moves again at once with another piece (attacks allowed). Then the
     * Manuscript is spent. */
    // Steps from each open square to the nearest open square of `row`, around shelving (pieces move, so they do not block).
    function stepsFrom(s, row) {
      const d = new Map(), q = [];
      for (let c = 0; c < s.cols; c++) if (!Engine.isLake(s, row, c)) { d.set(row * s.cols + c, 0); q.push([row, c]); }
      for (let i = 0; i < q.length; i++) {
        const [r, c] = q[i], k = d.get(r * s.cols + c);
        for (const [dr, dc] of DIRS) {
          const r2 = r + dr, c2 = c + dc, key = r2 * s.cols + c2;
          if (!Engine.inBounds(s, r2, c2) || Engine.isLake(s, r2, c2) || d.has(key)) continue;
          d.set(key, k + 1); q.push([r2, c2]);
        }
      }
      return d;
    }
    /* The square: an open square of the neutral rows that both sides can walk to, as near the one side's front row as the
     * other's (in steps around the shelving), off both sides' forward rows where the board allows it (the horrors may set
     * pieces there), and then the nearest the board's centre. x (the rules' dice, in [0,1)) settles a tie among equally
     * good squares; without it, the first of them. */
    function manuscriptSquare(s, x) {
      const cr = (s.rows - 1) / 2, cc = (s.cols - 1) / 2;
      const de = stepsFrom(s, s.deployRows - 1), dp = stepsFrom(s, s.rows - s.deployRows);
      const fwd = [Engine.forwardRow(s, 'enemy'), Engine.forwardRow(s, 'player')];
      const all = [];
      for (let r = s.deployRows; r < s.rows - s.deployRows; r++) for (let c = 0; c < s.cols; c++) {
        const k = r * s.cols + c;
        if (Engine.isLake(s, r, c) || Engine.pieceAt(s, r, c) || !de.has(k) || !dp.has(k)) continue;
        all.push({ r, c, key: [fwd.indexOf(r) >= 0 ? 1 : 0, Math.abs(de.get(k) - dp.get(k)), Math.abs(r - cr) + Math.abs(c - cc)] });
      }
      if (!all.length) return null;
      const better = (a, b) => { for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-9) return a[i] < b[i]; return false; };
      let best = all[0].key;
      for (const q of all) if (better(q.key, best)) best = q.key;
      const tied = all.filter(q => !better(best, q.key));
      const at = tied[x == null ? 0 : Math.min(tied.length - 1, Math.floor(x * tied.length))];
      return { r: at.r, c: at.c };
    }
    defineRule({
      id: 'manuscript', mod: 'manuscript',
      on: {
        fightStart(s, ctx, side, fx) {
          if (side !== 'enemy' || (s.memo.enemy && s.memo.enemy.manuscript)) return;
          // One draw of the rules' dice, made only where the condition is held, settles a tie between squares.
          const at = manuscriptSquare(s, Engine.ruleRand(s));
          if (!at) return;
          fx.memo('enemy', 'manuscript', { r: at.r, c: at.c, by: null });
          return { ids: [], data: { kind: 'manuscriptPlaced', r: at.r, c: at.c } };
        },
        afterMove(s, ctx, side, fx) {
          const M = s.memo.enemy && s.memo.enemy.manuscript;
          if (s.seizeHold || side !== ctx.side || !M || M.by || !ctx.mover || !ctx.mover.alive || ctx.mover.r !== M.r || ctx.mover.c !== M.c) return;
          // Any piece that ends a move here reads it, a trap that walks (the Gull Row Wards, the Pedlar’s Barrow, Creeping) too:
          // a square that ignored one would tell the other side it is a trap. Its follow-up may be declined (Z), so one
          // with no legal move is said as passed up (popQueue), never as nothing.
          fx.memo('enemy', 'manuscript', { r: M.r, c: M.c, by: side });
          // The Copyist's Gloves (an accession, js/accessions.js): the reader is not shown.
          if (!(s.mods[side] && s.mods[side].copyistsGloves)) fx.reveal(ctx.mover.id, 'rule');
          queueExtra(s, side, { lock: { not: [ctx.mover.id] }, optional: true, src: 'manuscript' });
          return { ids: [ctx.mover.id], data: { kind: 'manuscript' } };
        },
      },
    });

    /* ---------- The Shifting Shelves ----------
     * Two neutral squares (open or shelved) are passages. Every 4 rounds they change: open ones shelve and shelved
     * ones open, said a round before (memo.enemy.shelves.next is the round they change on). A passage with a piece on
     * it, or one whose shelving would cut the board in two, stays as it is that time. */
    const SHELF_EVERY = 4;
    // Whether every open square of the board is reachable from every other, with some squares set as shelved (lake
    // true) or open (lake false) in place of what they are now (a list of { r, c, lake }; a bare { r, c } is shelved).
    function connected(s, change) {
      const set = (r, c) => change && change.find(x => x.r === r && x.c === c);
      const open = (r, c) => { if (!Engine.inBounds(s, r, c)) return false; const x = set(r, c); return x ? x.lake === false : !Engine.isLake(s, r, c); };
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
      // A shelved passage must open onto the board (an open square beside it, the board still in one piece), never
      // into a pocket no piece could walk to; the open one must shelve without cutting the board, the two together too.
      const a = pick(shelved.filter(x => connected(s, [{ r: x.r, c: x.c, lake: false }])));
      const okOpen = open.filter(x => (!a || x.c !== a.c) && connected(s, [x]) && (!a || connected(s, [{ r: a.r, c: a.c, lake: false }, { r: x.r, c: x.c, lake: true }])));
      const b = pick(okOpen);
      // Each passage remembers the state the Shelves left it in: one another rule has changed since (Fortify, a flood)
      // is left alone from then on.
      return [a, b].filter(Boolean).map(x => ({ r: x.r, c: x.c, lake: Engine.isLake(s, x.r, x.c) }));
    }
    // The passages that may change now: not gone (another rule changed one since), nothing on it; each with the state
    // it would change to.
    function shelvesReady(s) {
      const S = s.memo && s.memo.enemy && s.memo.enemy.shelves, ready = [];
      if (!S) return ready;
      for (const x of S.cells) {
        const lake = Engine.isLake(s, x.r, x.c);
        if (x.gone || lake !== x.lake) continue;
        const busy = Engine.pieceAt(s, x.r, x.c) || Engine.poolAt(s, x.r, x.c) || (s.burrow || []).some(([br, bc]) => br === x.r && bc === x.c);
        if (!busy) ready.push({ r: x.r, c: x.c, lake: !lake });
      }
      // They change together if the board stays in one piece after (no passage cut off, none opening into a pocket);
      // otherwise the first that can change alone does, and the other stays as it is this time.
      let go = connected(s, ready) ? ready : [];
      if (!go.length && ready.length > 1) { const one = ready.find(x => connected(s, [x])); go = one ? [one] : []; }
      return go;
    }
    /* The Shelves change now: on their round (timed: the next change four rounds on), or by the Stack Key (js/accessions.js:
     * their count of rounds goes on as it was). Returns the squares changed. */
    function shiftShelves(s, fx, timed) {
      const S = s.memo.enemy && s.memo.enemy.shelves;
      if (!S) return [];
      const go = shelvesReady(s), changed = [], cells = [];
      for (const x of S.cells) {
        const lake = Engine.isLake(s, x.r, x.c);
        if (x.gone || lake !== x.lake) { cells.push(Object.assign({}, x, { gone: true })); continue; }
        if (!go.some(y => y.r === x.r && y.c === x.c)) { cells.push(Object.assign({}, x)); continue; }
        fx.terrain(x.r, x.c, !lake);
        cells.push({ r: x.r, c: x.c, lake: !lake });
        changed.push({ r: x.r, c: x.c, open: lake });
      }
      if (timed || changed.length) fx.memo('enemy', 'shelves', { cells, next: timed ? S.next + SHELF_EVERY : S.next, changes: (S.changes || 0) + 1 });
      return changed;
    }
    Engine.shelvesReady = shelvesReady;
    Engine.shiftShelves = shiftShelves;
    defineRule({
      id: 'shelves', mod: 'shelves',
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
          const changed = shiftShelves(s, fx, true);
          return changed.length ? { ids: [], data: { kind: 'shelvesShift', changed } } : undefined;
        },
      },
    });

    /* ---------- The objectives: the Breach and the Rout (Engine.defineVictory, js/engine.js) ----------
     * Two more ways to win, besides taking the Volume. Each is held through a side mod of its own id, on both sides
     * alike (an ordinary or elite fight may be dealt one: js/run.js objectiveOf). Both read only what both sides see:
     * squares, owners and the public counts (an army less its fallen pieces, which lie face up), never a hidden kind,
     * and every word they say is said to both sides. Their state is in s.memo.enemy (public, in both views). */
    const SIDES = ['player', 'enemy'];

    /* The Breach. A side wins when a piece of its has stood on the other side's back row (that side's last deployment
     * row) through the other side's whole turn: still there, still alive and still its when the turn comes back to it.
     * Any piece of the side counts, a mover in practice (a trap that walks or a Volume that moves counts too): a piece's
     * kind may be hidden, where it stands never is. Shelving, an Eye and the Volume's square stand as they are, and a
     * trap's square is reached only by beating the trap. A piece that reaches the row and is beaten, leaves it or
     * changes sides does not count. Said the moment a piece arrives (both sides see the threat) and when it wins.
     * Never both at once: only the side whose turn comes back is asked. When two passes in a row end the fight as a
     * turn ends, a piece that stood through that turn wins first (the passes would end the fight at that same moment).
     * s.memo.enemy.breach: { on: { player: [ids], enemy: [ids] } (the pieces standing there, as last said),
     *   held: { player: { key, ids } | null, enemy: ... } (a side's pieces on the row as its last turn ended; key: its
     *   turns finished then) }. */
    const breachRow = (s, side) => Engine.backRow(s, opponent(side));
    function breachers(s, side) {
      const row = breachRow(s, side), out = [];
      for (const p of s.pieces) if (p.owner === side && p.alive && p.r === row) out.push(p.id);
      return out.sort();
    }
    function breachMemo(s) {
      const m = s.memo.enemy;
      if (!m.breach) m.breach = { on: { player: [], enemy: [] }, held: { player: null, enemy: null } };
      return m.breach;
    }
    // The side's pieces recorded as its last turn ended that still stand on the row (only while that record is of the
    // turn just before: its key is the side's turns finished).
    function breachStanding(s, side) {
      const B = breachMemo(s), rec = B.held[side];
      if (!rec || rec.key !== turnKey(s, side)) return [];
      const row = breachRow(s, side);
      return rec.ids.filter(id => { const p = Engine.byId(s, id); return !!p && p.alive && p.owner === side && p.r === row; });
    }
    const arrival = (s, sd, id) => { const p = Engine.byId(s, id); return { side: sd, ids: [id], data: { kind: 'breach', side: sd, r: p.r, c: p.c } }; };
    defineRule({
      id: 'breach', mod: 'breach',
      on: {
        // Said as the fight starts, once (by the horrors' holding when they hold it), with any piece already there.
        fightStart(s, ctx, side, fx) {
          if ((side !== 'enemy' && on(s, 'enemy', 'breach')) || s.memo.enemy.breach) return;
          const standing = { player: breachers(s, 'player'), enemy: breachers(s, 'enemy') };
          fx.memo('enemy', 'breach', { on: standing, held: { player: null, enemy: null } });
          const out = [{ ids: [], data: { kind: 'breachLine' } }];
          for (const sd of SIDES) for (const id of standing[sd]) { const a = arrival(s, sd, id); out.push({ ids: a.ids, data: a.data }); }
          return out;
        },
      },
    });
    Engine.defineVictory({
      id: 'breach', mod: 'breach', order: 5, at: 'turnEnd',
      check(s, ev, me, when) {
        const them = opponent(me);
        if (when === 'ending') {
          if (!(ev && ev.pass && !ev.endTurn && (s.passStreak || 0) >= 2)) return null;
        } else if (when !== 'begun') return null;
        const still = breachStanding(s, them);
        if (still.length) return { winner: them, reason: 'breach', ids: still, data: { kind: 'breachWin', side: them } };
        // The turn has passed: what stands on the other side's back row as this side's turn ended.
        if (when === 'begun') breachMemo(s).held[me] = { key: turnKey(s, me), ids: breachers(s, me) };
        return null;
      },
      // After every move and action: a piece newly on the other side's back row is said, to both sides.
      announce(s) {
        const B = breachMemo(s), out = [];
        for (const sd of SIDES) {
          const now = breachers(s, sd), was = B.on[sd] || [];
          const fresh = now.filter(id => was.indexOf(id) < 0);
          if (fresh.length || now.length !== was.length) B.on[sd] = now;
          for (const id of fresh) out.push(arrival(s, sd, id));
        }
        return out;
      },
    });

    /* The Rout. A side whose movers fall to a third of the movers it set up (rounded down, at least 1) breaks, and the
     * other side wins at once. Its movers are counted on the public counts: its army of each mover kind less its fallen
     * pieces of that kind (they lie face up), and every piece still waiting in its kennel (public, by number), each
     * counted until it comes out. A raised, returned or reinforcing piece counts again once it stands on its side. The
     * set-up count is taken once, as the fight starts (or as a game made mid-fight is first asked), and never moves, so
     * no raising lifts the line, and a side never breaks before anything of its has fallen. Said as the fight starts
     * (each side's line), when a side is one fall from its line, and when one breaks. One stroke that breaks both (a
     * clash both lose): the side whose move or action struck it wins; a rule's doing with no side acting is a draw.
     * s.memo.enemy.rout: { n: { player, enemy } (set up), t: { player, enemy } (the lines), near: { player, enemy }
     *   (one fall from it was said, until the count rises past it again), said (the lines were said) }. */
    const routLine = n => Math.max(1, Math.floor(n / 3));
    function kennelWaiting(s, side) {
      const m = s.mods && s.mods[side];
      if (!m) return 0;
      const total = Array.isArray(m.kennel) ? m.kennel.length : (m.kennelCount || 0);
      const out = (s.memo && s.memo[side] && s.memo[side].kennel && s.memo[side].kennel.out) || 0;
      return Math.max(0, total - out);
    }
    // A side's movers by the public counts, the same on the state and on either view.
    function routCount(s, side) {
      const A = (s.armies && s.armies[side]) || {};
      let n = 0;
      for (const t of MOVERS) n += A[t] || 0;
      for (const p of s.pieces) if (p.owner === side && !p.alive && p.type && INFO[p.type] && INFO[p.type].mover) n--;
      return Math.max(0, n) + kennelWaiting(s, side);
    }
    // The Broken Colours (an accession): the other side's line one higher a copy, never at or past its whole army.
    const colours = (s, sd) => Math.min(Engine.MANY, Engine.copies(s.mods[opponent(sd)], 'brokenColours'));
    function routStart(s) {
      const n = { player: routCount(s, 'player'), enemy: routCount(s, 'enemy') };
      const line = sd => { const t = routLine(n[sd]), k = colours(s, sd); return k ? Math.max(t, Math.min(n[sd] - 1, t + k)) : t; };
      return { n, t: { player: line('player'), enemy: line('enemy') }, near: { player: false, enemy: false }, said: false };
    }
    function routMemo(s) {
      const m = s.memo.enemy;
      if (!m.rout) m.rout = routStart(s);
      return m.rout;
    }
    const routBroken = (s, R, sd) => { const n = routCount(s, sd); return n <= R.t[sd] && n < R.n[sd]; };
    defineRule({
      id: 'rout', mod: 'rout',
      on: {
        fightStart(s, ctx, side, fx) {
          if ((side !== 'enemy' && on(s, 'enemy', 'rout')) || s.memo.enemy.rout) return;
          const R = routStart(s), out = [{ ids: [], data: { kind: 'routLine', n: Object.assign({}, R.n), t: Object.assign({}, R.t) } }];
          R.said = true;
          for (const sd of SIDES) {
            const n = routCount(s, sd);
            if (n === R.t[sd] + 1) { R.near[sd] = true; out.push({ ids: [], data: { kind: 'routNear', side: sd, n, t: R.t[sd] } }); }
          }
          fx.memo('enemy', 'rout', R);
          return out;
        },
      },
    });
    Engine.defineVictory({
      id: 'rout', mod: 'rout', order: 30, at: 'move',
      check(s, ev, me) {
        const R = routMemo(s);
        const broke = SIDES.filter(sd => routBroken(s, R, sd));
        if (!broke.length) return null;
        let winner;
        if (broke.length === 1) winner = opponent(broke[0]);
        else { const E = ev || Engine.currentEvent(s), by = E && E.side; winner = by === 'player' || by === 'enemy' ? by : 'draw'; }
        return { winner, reason: 'rout', ids: [], data: { kind: 'routWin', side: broke.length === 1 ? broke[0] : 'both', winner,
          left: { player: routCount(s, 'player'), enemy: routCount(s, 'enemy') }, t: Object.assign({}, R.t) } };
      },
      announce(s) {
        const R = routMemo(s), out = [];
        if (!R.said) { R.said = true; out.push({ side: 'enemy', data: { kind: 'routLine', n: Object.assign({}, R.n), t: Object.assign({}, R.t) } }); }
        for (const sd of SIDES) {
          const n = routCount(s, sd);
          if (n > R.t[sd] + 1) R.near[sd] = false;
          else if (n === R.t[sd] + 1 && !R.near[sd]) { R.near[sd] = true; out.push({ side: sd, data: { kind: 'routNear', side: sd, n, t: R.t[sd] } }); }
        }
        return out;
      },
    });

    // The engine's hooks (js/engine.js, Combat rules blocks) call these only for a side holding coord, popQueue only
    // once a rule the side holds has queued an extra move.
    Object.assign(Engine.COMBAT_HOOKS, { coordActs, coordFilter, coordRecord, coordContinues, coordAllowsAction, popQueue, coordAllowance, againBegun });
    Object.assign(Engine, {
      COMBAT_RULES: ['coord', 'exploit', 'probe', 'support', 'swap', 'forwardDeploy', 'pressure', 'manuscript', 'shelves', 'intent', 'breach', 'rout'],
      // The objectives (the victory conditions a fight may be dealt), and what the screen and the horrors read of them.
      OBJECTIVES: ['breach', 'rout'],
      coordActs, coordLimit, coordFilter, coordRecord, coordContinues, coordAllowsAction, queueExtra, popQueue,
      coordAllowance, againOf, againCount, againOpen, againNext, goAgain, againBegun, coordRound, spurred,
      PRESSURE, manuscriptSquare,
      breachRow, breachers, breachStanding, routCount, routLine, kennelWaiting,
    });
    return Engine;
  };
});
