/* None of Us May Wake: the combo relics (docs/COMBOS.md).
 *
 * The owner, 9 Dec 2026: "we need way more of the game to be stuff like: when one of your rank 2,3,4 move, move another
 * ... We want players to be able to combo, have huge turns where they move all of their pieces." Eighteen relics whose
 * whole rule is an extra action, each on its own trigger: a rank's move, a kill by a rank, a hold in defence, a loss,
 * a trap's kill, a count of attacks, the first turn, a small army, another relic's extra move. Built on the action
 * economy (js/grants.js): every action they give is a grant in the registry, waits its turn on the pending list, and may
 * be declined (Z).
 *
 * Each relic has a flag of its own in the group 'combo', a base rule on in every descent (js/grants.js standardFlags):
 * dealt only while its flag is on (js/run.js relicOpen) and played only while it is (js/content.js relicEffects), so a
 * descent under the classic rules never meets one. Each reads its copies through Engine.copies.
 *
 * How they chain. A source never triggers itself (js/grants.js grantBlocked), except where it says it goes on (the
 * Cutler's Whetstone, the Domino Box, the Parade Mace, the Butcher's Bill, the Bandmaster's Metronome, and the marches
 * below); a move made under one relic's action may trigger every other. Each is bounded by its own count (once a turn
 * a copy) or by the pieces that have not moved this turn, so a turn of yours, which has no ceiling (Engine.uncapped),
 * always ends.
 *
 * Marches. The relics that let many pieces move (the Reveille Bugle, the Regimental Fife, the Giant's Tooth, the Gilded
 * Finial) arm one action at a time over a pool of pieces (extra.pool): each piece of the pool that moves arms the next,
 * until the pool is spent or you decline (Z), which ends the march.
 *
 * First thing on your next turn. A counter earned on the horrors' turn (the Fencing Master's Glove, the Widow's Pocket
 * Pistol, the Snare-Setter's Flag) waits in the side's memo and is armed as your turn begins (the engine's turnBegun
 * event), before your two actions.
 *
 * Honesty. A rule whose lock or trigger turns on a hidden piece's rank (a 2, 3 or 4 that moved; your pieces of lower
 * rank) arms its action ownerOnly and reports to you alone: the horrors' view never holds it (js/engine.js viewFor). */
(function (root, factory) {
  const install = factory();
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.FD.Engine);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return function install(Engine) {
    if (Engine.COMBO_RELICS) return Engine;
    const { INFO, defineRule, defineFlag, defineGrant, opponent } = Engine;

    /* ---------- The flags ---------- */
    // Sixteen are tactics (js/content.js TACTICS, docs/ENGINE_REWORK.md section 4), two stay relics (the Parade Mace, the
    // Butcher's Bill: the exceptions that act on every move or kill). Each card's mods are { <flag>: 1 }.
    const COMBO_RELICS = {}, COMBO_TACTICS = {};
    function combo(id, relic, name, text) {
      defineFlag(id, { group: 'combo', name, relic, text });
      COMBO_RELICS[relic] = id;
    }
    function tactic(id, card, name, text) {
      defineFlag(id, { group: 'combo', name, tactic: card, text });
      COMBO_TACTICS[card] = id;
    }
    tactic('relayBaton', 'relay_baton', 'Relay', 'When your 2, 3 or 4 moves: another piece gets a maneuver.');
    tactic('skirmishDrum', 'skirmish_drum', 'Skirmish Line', 'When your 1 or 2 moves: another 1 or 2 gets a tactical action.');
    tactic('secondsCard', 'seconds_card', 'Second Blade', 'When an attack of yours loses or draws back: a piece beside that horror gets a tactical action.');
    tactic('reveilleBugle', 'reveille_bugle', 'Reveille', 'When a fight begins: each of your movers gets a maneuver, one after another.');
    tactic('regimentalFife', 'regimental_fife', 'Fall In', 'When a piece of yours moves without attacking: each piece that stood beside it gets a maneuver.');
    tactic('snareFlag', 'snare_flag', 'Sound the Alarm', 'When a trap of yours is revealed: a piece within two squares of it gets a tactical action.');
    tactic('sabreKnot', 'sabre_knot', 'Follow Me In', 'When your 6 or 7 destroys a horror: a lower rank gets a maneuver, then a tactical action.');
    tactic('fencingGlove', 'fencing_glove', 'Riposte', 'When a horror attacks your 4 or 5 and falls: a lower rank gets a tactical action first thing next turn.');
    tactic('widowsPistol', 'widows_pistol', 'Avenge', 'When a horror’s attack destroys a piece of yours: a piece beside it gets a tactical action first thing next turn.');
    tactic('cutlersWhetstone', 'cutlers_whetstone', 'Press the Attack', 'When your 5 destroys a horror: it gets a tactical action, and goes on while it wins.');
    tactic('giantsTooth', 'giants_tooth', 'Giant-Killer', 'When a piece of yours destroys a higher rank: every other mover gets a maneuver.');
    tactic('rearguardFlask', 'rearguard_flask', 'Rearguard', 'When your turn begins and six or fewer of your movers stand: a piece gets a tactical action.');
    tactic('metronome', 'metronome', 'Cadence', 'When you make your second attack of a turn, and every second one after: another piece gets a tactical action.');
    tactic('gildedFinial', 'gilded_finial', 'Rally to the Colours', 'When your 7 destroys a horror: each piece within two squares of it gets a tactical action.');
    tactic('dominoBox', 'domino_box', 'Dominoes', 'When a piece of yours destroys a horror: the next rank down gets a tactical action, and so on down.');
    tactic('doubleStruck', 'double_struck_medal', 'Follow Through', 'When a piece of yours takes an extra action: another piece gets a tactical action.');
    combo('paradeMace', 'parade_mace', 'The Parade Mace', 'Every move is followed by a maneuver by another piece.');
    combo('butchersBill', 'butchers_bill', 'The Butcher’s Bill', 'Every horror destroyed by attacking gives another piece a tactical action.');

    /* ---------- The grants they give (js/grants.js registry) ---------- */
    // A relay or a drum may set off its own next copy (each copy once a turn): two Batons pass the move on twice.
    // With the two actions neither sets itself off (each copy gives one action each time instead): selfChain 'classic'.
    defineGrant('relayBaton', { type: 'move', origin: 'tactic', what: 'another piece', selfChain: 'classic' });
    defineGrant('skirmishDrum', { type: 'act', origin: 'tactic', what: 'another 1 or 2', selfChain: 'classic' });
    defineGrant('secondsCard', { type: 'strike', origin: 'tactic', what: 'a piece beside the horror that held' });
    defineGrant('reveilleBugle', { type: 'step', origin: 'tactic', what: 'each mover in turn', selfChain: true });
    defineGrant('regimentalFife', { type: 'step', origin: 'tactic', what: 'each piece that stood beside the mover', selfChain: true });
    defineGrant('snareFlag', { type: 'strike', origin: 'tactic', what: 'a piece within two squares of the trap' });
    defineGrant('sabreKnot', { type: 'advance', origin: 'tactic', what: 'a piece of lower rank' });
    defineGrant('fencingGlove', { type: 'strike', origin: 'tactic', what: 'a piece of lower rank near the one that held' });
    defineGrant('widowsPistol', { type: 'strike', origin: 'tactic', what: 'a piece beside the horror' });
    defineGrant('cutlersWhetstone', { type: 'strike', origin: 'tactic', what: 'the 5 that won', selfChain: true });
    defineGrant('giantsTooth', { type: 'step', origin: 'tactic', what: 'each other mover in turn', selfChain: true });
    defineGrant('rearguardFlask', { type: 'act', origin: 'tactic', what: 'any piece' });
    defineGrant('metronome', { type: 'act', origin: 'tactic', what: 'another piece', selfChain: true });
    defineGrant('gildedFinial', { type: 'act', origin: 'tactic', what: 'each piece within two squares of the 7 in turn', selfChain: true });
    defineGrant('dominoBox', { type: 'act', origin: 'tactic', what: 'a piece of the next rank down', selfChain: true });
    defineGrant('doubleStruck', { type: 'act', origin: 'tactic', what: 'another piece' });
    defineGrant('paradeMace', { type: 'move', origin: 'relic', what: 'another piece', selfChain: true });
    defineGrant('butchersBill', { type: 'act', origin: 'relic', what: 'another piece', selfChain: true });

    /* ---------- Helpers ---------- */
    const copies = (s, side, k) => Math.min(Engine.MANY, Engine.copies(s.mods[side], k));
    const turnKey = (s, side) => (s.moves && s.moves[side]) || 0;
    const battleTurn = (s, side) => s.phase === 'battle' && s.turn === side;
    const memoOf = (s, side) => (s.memo && s.memo[side]) || {};
    const printed = p => (p && INFO[p.type] && INFO[p.type].rank) || 0;
    const onBoard = p => !!(p && p.alive && !p.piled && p.r >= 0);
    const isMover = p => onBoard(p) && !!(INFO[p.type] && INFO[p.type].mover);
    const steps = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c);
    /* The two actions (js/grants.js twoActions; the owner, 9 Dec 2026: "generally remove once per turn limits on
     * relics"): no relic here counts its firings a turn, and none asks for a piece that has not moved this turn; a piece
     * may act again and again. "Another piece" is one other than the piece that set it off. What bounds a turn is the
     * loop breaker (js/grants.js looped), a source never setting itself off unless it says it goes on, and you: decline. */
    const two = (s, side) => !!(Engine.twoActionsOn && Engine.twoActionsOn(s, side));
    const moved = (s, side, id) => !two(s, side) && ((s.movedThisTurn && s.movedThisTurn[side]) || []).indexOf(id) >= 0;
    // "Another piece": with the two actions, one other than p; in the classic rules, one that has not moved this turn.
    const other = (s, side, p) => two(s, side) ? { not: [p.id] } : 'different';
    // The movers of a side that have not moved this turn, by id (with the two actions, every mover).
    const fresh = (s, side, pred) => s.pieces.filter(q => q.owner === side && isMover(q) && !moved(s, side, q.id) && (!pred || pred(q))).map(q => q.id).sort();
    const besideOf = (s, at, side) => Engine.DIRS.map(([dr, dc]) => Engine.pieceAt(s, at.r + dr, at.c + dc)).filter(q => q && q.alive && q.owner === side);
    const slotTaken = (s, side) => !!(s.extra[side] && (s.extra[side].armed || s.extra[side].primed));
    // Whether a source may grant now: the grant system's policy, or (a hand-built fight with no grants flag) the old
    // single slot, which a second extra move would overwrite.
    const blocked = (s, side, src, ctx) => Engine.grantBlocked(s, side, src, ctx, slotTaken(s, side) || !!(ctx && ctx.extra));
    // This turn's count of a rule's firings, and this fight's (memo cb_<id>, public: the relics are).
    function tally(s, side, id) {
      const m = memoOf(s, side)['cb_' + id];
      return { turn: m && m.key === turnKey(s, side) ? m.turn || 0 : 0, fight: (m && m.fight) || 0 };
    }
    function tallied(s, side, id, fx) {
      const t = tally(s, side, id);
      fx.memo(side, 'cb_' + id, { key: turnKey(s, side), turn: t.turn + 1, fight: t.fight + 1 }, true);
    }
    const spentThisTurn = (s, side, id) => !two(s, side) && tally(s, side, id).turn >= copies(s, side, id);
    // With the two actions a rule that gave one action a turn a copy gives one for each copy each time it fires.
    const each = (s, side, id, x) => Array.from({ length: two(s, side) ? copies(s, side, id) : 1 }, () => Object.assign({}, x));
    /* Arm the extras a rule gives, each checked first: an extra with no legal move under its lock is left out, so one
     * that could not be taken never spends the others (the engine refuses every arm of a firing if one is refused).
     * Without the grant system one at most (the single slot). Returns how many were armed. */
    function give(s, side, fx, extras) {
      let n = 0;
      for (const x of extras) {
        if (n && !Engine.grantsOn(s, side)) break;
        if (Engine.armRefusal(s, side, x)) continue;
        fx.arm(side, x);
        n++;
      }
      return n;
    }
    // A march: one action at a time over a pool of pieces (extra.pool); the first armed here.
    // perCopy: with the two actions each copy starts a march of its own (the Fife, the Tooth, the Finial).
    function march(s, side, fx, src, ids, shape, perCopy) {
      if (!ids.length) return 0;
      const x = Object.assign({ src, lock: { among: ids.slice() }, pool: ids.slice(), optional: true }, shape);
      return give(s, side, fx, perCopy ? each(s, side, src, x) : [x]);
    }
    // The next step of a march, after a move made under it: the pool's pieces that have not moved, still standing.
    function marchOn(s, side, fx, ctx) {
      const x = ctx.extra;
      if (!x || !Array.isArray(x.pool) || !battleTurn(s, side)) return 0;
      const rest = x.pool.filter(id => { const q = Engine.byId(s, id); return id !== (ctx.mover && ctx.mover.id) && isMover(q) && q.owner === side && !moved(s, side, id); });
      if (!rest.length) return 0;
      const next = Object.assign({}, x, { lock: { among: rest }, pool: rest });
      for (const k of ['armed', 'gid', 'primed']) delete next[k];
      return give(s, side, fx, [next]);
    }
    const ACT = { type: 'act' };
    const MOVE = { type: 'move', noAttack: true };
    const STEP = { type: 'step', oneStep: true, noAttack: true };
    const STRIKE = { type: 'strike', attackOnly: true };
    // The extras a side earned on the other side's turn, armed as its own begins (memo cb_<id>_due: a list).
    const dueKey = id => 'cb_' + id + '_due';
    function owe(s, side, fx, id, entry) {
      const due = (memoOf(s, side)[dueKey(id)] || []).slice();
      if (two(s, side)) { for (let i = 0; i < copies(s, side, id); i++) due.push(entry); fx.memo(side, dueKey(id), due); return true; }
      if (due.length >= copies(s, side, id)) return false;
      due.push(entry);
      fx.memo(side, dueKey(id), due);
      return true;
    }
    function payDue(s, side, fx, id, extraOf) {
      const due = memoOf(s, side)[dueKey(id)];
      if (!due || !due.length) return null;
      fx.memo(side, dueKey(id), null);
      const extras = due.map(extraOf).filter(Boolean);
      const n = extras.length ? give(s, side, fx, extras) : 0;
      // A counter with no attack to make lapses unsaid (clearing the list is this firing's effect).
      return n ? { data: { kind: 'counter', n } } : undefined;
    }

    /* ---------- The Relay Baton (common) ----------
     * When one of your 2s, 3s or 4s moves (any move, an attack too), another piece of yours that has not moved this turn
     * may move, no attack. Once a turn a copy. Owner-only: the trigger says the mover's rank. */
    defineRule({
      id: 'relayBaton', mod: 'relayBaton', seen: 'owner',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (ctx.side !== side || !battleTurn(s, side) || !Engine.rankNamed(s, side, p, 2, 4, 'relayBaton') || spentThisTurn(s, side, 'relayBaton') || blocked(s, side, 'relayBaton', ctx)) return;
        if (!give(s, side, fx, each(s, side, 'relayBaton', Object.assign({ src: 'relayBaton', lock: other(s, side, p), ownerOnly: true, optional: true }, MOVE)))) return;
        tallied(s, side, 'relayBaton', fx);
        return { ids: [p.id], data: { kind: 'relay' } };
      } },
    });

    /* ---------- The Skirmishers' Side Drum (common) ----------
     * When one of your 1s or 2s moves, another 1 or 2 of yours that has not moved this turn may move or attack. Once a
     * turn a copy. Owner-only. */
    defineRule({
      id: 'skirmishDrum', mod: 'skirmishDrum', seen: 'owner',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (ctx.side !== side || !battleTurn(s, side) || !Engine.rankNamed(s, side, p, 1, 2, 'skirmishDrum') || spentThisTurn(s, side, 'skirmishDrum') || blocked(s, side, 'skirmishDrum', ctx)) return;
        const ids = fresh(s, side, q => q.id !== p.id && Engine.rankNamed(s, side, q, 1, 2, 'skirmishDrum'));
        if (!ids.length || !give(s, side, fx, each(s, side, 'skirmishDrum', Object.assign({ src: 'skirmishDrum', lock: { among: ids }, ownerOnly: true, optional: true }, ACT)))) return;
        tallied(s, side, 'skirmishDrum', fx);
        return { ids: [p.id], data: { kind: 'drum' } };
      } },
    });

    /* ---------- The Duelling Second's Card (common) ----------
     * When an attack of yours loses (your piece falls) or draws back, a piece of yours beside that horror that has not
     * moved this turn may attack that horror at once. Once a turn a copy. Public: the clash revealed both. */
    defineRule({
      id: 'secondsCard', mod: 'secondsCard', seen: 'all',
      on: { afterMove(s, ctx, side, fx) {
        if (ctx.side !== side || !battleTurn(s, side) || !ctx.attack) return;
        if (ctx.attackResult !== 'defender' && ctx.attackResult !== 'withdrew') return;
        const h = Engine.byId(s, ctx.defenderId);
        if (!onBoard(h) || h.owner === side || spentThisTurn(s, side, 'secondsCard') || blocked(s, side, 'secondsCard', ctx)) return;
        const ids = besideOf(s, h, side).filter(q => isMover(q) && !moved(s, side, q.id)).map(q => q.id).sort();
        if (!ids.length || !give(s, side, fx, each(s, side, 'secondsCard', Object.assign({ src: 'secondsCard', lock: { among: ids }, targetId: h.id, optional: true }, STRIKE)))) return;
        tallied(s, side, 'secondsCard', fx);
        return { ids: [h.id], data: { kind: 'second' } };
      } },
    });

    /* ---------- The Reveille Bugle (common) ----------
     * On your first turn of each fight (your first n turns with n copies), before your two actions, your movers may each
     * step one square, no attack, one after another. Decline (Z) ends the march. */
    function reveille(s, side, fx) {
      if (!battleTurn(s, side) || turnKey(s, side) >= copies(s, side, 'reveilleBugle')) return;
      const ids = fresh(s, side);
      if (!march(s, side, fx, 'reveilleBugle', ids, STEP)) return;
      return { ids: [], data: { kind: 'reveille', n: ids.length } };
    }
    defineRule({
      id: 'reveilleBugle', mod: 'reveilleBugle', seen: 'all',
      on: {
        fightStart(s, ctx, side, fx) { return reveille(s, side, fx); },
        turnBegun(s, ctx, side, fx) { if (ctx.side === side) return reveille(s, side, fx); },
        afterMove(s, ctx, side, fx) {
          if (ctx.side !== side || !ctx.extra || ctx.extra.src !== 'reveilleBugle') return;
          if (marchOn(s, side, fx, ctx)) return { ids: [], data: { kind: 'march' } };
        },
      },
    });

    /* ---------- The Regimental Fife (common) ----------
     * When one of your pieces moves without attacking, each piece of yours that stood beside the square it left and has
     * not moved this turn may step one square, no attack, one after another. Once a turn a copy. */
    defineRule({
      id: 'regimentalFife', mod: 'regimentalFife', seen: 'all',
      on: { afterMove(s, ctx, side, fx) {
        if (ctx.side !== side || !battleTurn(s, side)) return;
        if (ctx.extra && ctx.extra.src === 'regimentalFife') { if (marchOn(s, side, fx, ctx)) return { ids: [], data: { kind: 'march' } }; return; }
        const p = ctx.mover;
        if (ctx.attack || !p || !p.alive || !ctx.from || spentThisTurn(s, side, 'regimentalFife') || blocked(s, side, 'regimentalFife', ctx)) return;
        const at = { r: ctx.from[0], c: ctx.from[1] };
        const ids = besideOf(s, at, side).filter(q => q.id !== p.id && isMover(q) && !moved(s, side, q.id)).map(q => q.id).sort();
        if (!march(s, side, fx, 'regimentalFife', ids, STEP, true)) return;
        tallied(s, side, 'regimentalFife', fx);
        return { ids: [p.id], data: { kind: 'fife', n: ids.length } };
      } },
    });

    /* ---------- The Snare-Setter's Flag (common): Sound the Alarm ----------
     * When one of your traps is revealed in the battle (an attack on it, your own Draw the Wire or vault, a horror's
     * Probe or any rule; never at the start), a piece of yours within two squares of where it stood gets a tactical
     * action: at once on your turn, first thing on your next should it happen on theirs. A trap is revealed once a fight,
     * so each trap sounds once. Until 10 Dec 2026 only a trap that destroyed a horror did, and the bots met it in one
     * fight in ten (docs/combat-results/BALANCE.md, Tactics that rarely fire). */
    const flagStrike = (s, side, at) => {
      const ids = s.pieces.filter(q => q.owner === side && isMover(q) && steps(q, at) <= 2).map(q => q.id).sort();
      return ids.length ? Object.assign({ src: 'snareFlag', lock: { among: ids }, optional: true }, STRIKE) : null;
    };
    defineRule({
      id: 'snareFlag', mod: 'snareFlag', seen: 'all',
      on: {
        revealed(s, ctx, side, fx) {
          const t = ctx.piece;
          if (!t || t.type !== 'mine' || t.owner !== side || ctx.cause === 'start' || s.phase !== 'battle' || t.r == null || t.r < 0) return;
          const at = { r: t.r, c: t.c };
          if (battleTurn(s, side)) {
            if (spentThisTurn(s, side, 'snareFlag')) return;
            const x = flagStrike(s, side, at);
            if (!x || !give(s, side, fx, each(s, side, 'snareFlag', x))) return;
            tallied(s, side, 'snareFlag', fx);
            return { ids: [t.id], data: { kind: 'counter', n: 1 } };
          }
          if (owe(s, side, fx, 'snareFlag', at)) return { ids: [t.id], data: { kind: 'owed' } };
        },
        turnBegun(s, ctx, side, fx) { if (ctx.side === side) return payDue(s, side, fx, 'snareFlag', at => flagStrike(s, side, at)); },
      },
    });

    /* ---------- The Sabre Knot (uncommon) ----------
     * When one of your 6s or 7s destroys a horror by attacking, a piece of yours of lower rank that has not moved this
     * turn may move or attack; after a move, it may attack too (an Advance). Once a turn a copy. Owner-only. */
    defineRule({
      id: 'sabreKnot', mod: 'sabreKnot', seen: 'owner',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, r = printed(p);
        if (ctx.side !== side || !battleTurn(s, side) || !Engine.rankNamed(s, side, p, 6, 7, 'sabreKnot') || ctx.attackResult !== 'attacker' || spentThisTurn(s, side, 'sabreKnot') || blocked(s, side, 'sabreKnot', ctx)) return;
        const ids = fresh(s, side, q => q.id !== p.id && printed(q) < r);
        if (!ids.length || !give(s, side, fx, each(s, side, 'sabreKnot', { src: 'sabreKnot', type: 'advance', lock: { among: ids }, ownerOnly: true, optional: true,
          then: Object.assign({ optional: true }, STRIKE) }))) return;
        tallied(s, side, 'sabreKnot', fx);
        return { ids: [p.id], data: { kind: 'sabre' } };
      } },
    });

    /* ---------- The Fencing Master's Glove (uncommon) ----------
     * When a horror attacks one of your 4s or 5s and falls, a piece of yours of lower rank within two squares of your
     * piece may attack first thing on your next turn. Once a round a copy. Owner-only: the lock names lower ranks. */
    const riposte = (s, side, due) => {
      const d = Engine.byId(s, due.by), at = onBoard(d) ? d : due;
      const ids = s.pieces.filter(q => q.owner === side && isMover(q) && q.id !== due.by && printed(q) < due.rank && steps(q, at) <= 2).map(q => q.id).sort();
      return ids.length ? Object.assign({ src: 'fencingGlove', lock: { among: ids }, ownerOnly: true, optional: true }, STRIKE) : null;
    };
    defineRule({
      id: 'fencingGlove', mod: 'fencingGlove', seen: 'owner',
      on: {
        attackResolved(s, ctx, side, fx) {
          const d = ctx.defender, a = ctx.attacker;
          if (!d || !a || d.owner !== side || a.owner === side || ctx.result !== 'defender' || s.phase !== 'battle') return;
          const r = printed(d);
          if (!Engine.rankNamed(s, side, d, 4, 5, 'fencingGlove')) return;
          if (owe(s, side, fx, 'fencingGlove', { by: d.id, rank: r, r: d.r, c: d.c })) return { ids: [d.id], data: { kind: 'owed' } };
        },
        turnBegun(s, ctx, side, fx) { if (ctx.side === side) return payDue(s, side, fx, 'fencingGlove', due => riposte(s, side, due)); },
      },
    });

    /* ---------- The Widow's Pocket Pistol (uncommon) ----------
     * When a horror's attack destroys one of your pieces, a piece of yours beside that horror may attack it first thing on
     * your next turn. Once a round a copy. Public. */
    const pistol = (s, side, due) => {
      const h = Engine.byId(s, due.at);
      if (!onBoard(h) || h.owner === side) return null;
      const ids = besideOf(s, h, side).filter(isMover).map(q => q.id).sort();
      return ids.length ? Object.assign({ src: 'widowsPistol', lock: { among: ids }, targetId: h.id, optional: true }, STRIKE) : null;
    };
    defineRule({
      id: 'widowsPistol', mod: 'widowsPistol', seen: 'all',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece, k = ctx.killer;
          if (!p || p.owner !== side || !k || k.owner === side || !ctx.attacked || ctx.cause !== 'fight' || s.phase !== 'battle' || battleTurn(s, side)) return;
          if (owe(s, side, fx, 'widowsPistol', { at: k.id })) return { ids: [p.id], data: { kind: 'owed' } };
        },
        turnBegun(s, ctx, side, fx) { if (ctx.side === side) return payDue(s, side, fx, 'widowsPistol', due => pistol(s, side, due)); },
      },
    });

    /* ---------- The Cutler's Whetstone (uncommon) ----------
     * When one of your 5s destroys a horror by attacking, it may attack again at once, and again after each attack it
     * wins under it. Once a turn a copy (a run goes on as long as it wins). Public: the clash revealed it. */
    defineRule({
      id: 'cutlersWhetstone', mod: 'cutlersWhetstone', seen: 'all',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (ctx.side !== side || !battleTurn(s, side) || !Engine.rankNamed(s, side, p, 5, 5, 'cutlersWhetstone') || !onBoard(p) || ctx.attackResult !== 'attacker') return;
        const goingOn = !!(ctx.extra && ctx.extra.src === 'cutlersWhetstone');
        if (!goingOn && (spentThisTurn(s, side, 'cutlersWhetstone') || blocked(s, side, 'cutlersWhetstone', ctx))) return;
        const whet = Object.assign({ src: 'cutlersWhetstone', lock: { only: p.id }, optional: true }, STRIKE);
        if (!give(s, side, fx, goingOn ? [whet] : each(s, side, 'cutlersWhetstone', whet))) return;
        if (!goingOn) tallied(s, side, 'cutlersWhetstone', fx);
        return { ids: [p.id], data: { kind: goingOn ? 'again' : 'whet' } };
      } },
    });

    /* ---------- The Giant's Tooth (uncommon) ----------
     * When one of your pieces destroys a horror of higher rank by attacking (a striking 1 on a 7 counts), every other
     * mover of yours that has not moved this turn may step one square, no attack, one after another. Once a turn a copy. */
    defineRule({
      id: 'giantsTooth', mod: 'giantsTooth', seen: 'all',
      on: { afterMove(s, ctx, side, fx) {
        if (ctx.side !== side || !battleTurn(s, side)) return;
        if (ctx.extra && ctx.extra.src === 'giantsTooth') { if (marchOn(s, side, fx, ctx)) return { ids: [], data: { kind: 'march' } }; return; }
        const p = ctx.mover, foe = INFO[ctx.defeated];
        if (ctx.attackResult !== 'attacker' || !foe || !foe.mover || foe.rank <= printed(p) || spentThisTurn(s, side, 'giantsTooth') || blocked(s, side, 'giantsTooth', ctx)) return;
        const ids = fresh(s, side, q => q.id !== p.id);
        if (!march(s, side, fx, 'giantsTooth', ids, STEP, true)) return;
        tallied(s, side, 'giantsTooth', fx);
        return { ids: [p.id], data: { kind: 'giant', n: ids.length } };
      } },
    });

    /* ---------- The Rearguard's Flask (uncommon) ----------
     * While six or fewer of your movers stand, each of your turns begins with a move or attack by any piece of yours.
     * Each copy adds one. */
    const REARGUARD = 6;
    function rearguard(s, side, fx) {
      if (!battleTurn(s, side)) return;
      const left = s.pieces.filter(q => q.owner === side && q.alive && INFO[q.type] && INFO[q.type].mover).length;
      if (!left || left > REARGUARD) return;
      const n = copies(s, side, 'rearguardFlask');
      const got = give(s, side, fx, Array.from({ length: Math.min(n, left) }, () => Object.assign({ src: 'rearguardFlask', optional: true }, ACT)));
      if (got) return { ids: [], data: { kind: 'rearguard', n: got } };
    }
    defineRule({
      id: 'rearguardFlask', mod: 'rearguardFlask', seen: 'all',
      on: {
        fightStart(s, ctx, side, fx) { return rearguard(s, side, fx); },
        turnBegun(s, ctx, side, fx) { if (ctx.side === side) return rearguard(s, side, fx); },
      },
    });
    Engine.REARGUARD = REARGUARD;

    /* ---------- The Bandmaster's Metronome (rare) ----------
     * Every second attack you make in a turn, win or lose (the second, the fourth...), lets a piece of yours that has not
     * moved this turn move or attack. Each copy adds one. Attacks made under it count too. */
    defineRule({
      id: 'metronome', mod: 'metronome', seen: 'all',
      on: { afterMove(s, ctx, side, fx) {
        if (ctx.side !== side || !battleTurn(s, side) || !ctx.attack) return;
        const m = memoOf(s, side).cb_beats, key = turnKey(s, side);
        const beats = (m && m.key === key ? m.n : 0) + 1;
        fx.memo(side, 'cb_beats', { key, n: beats });
        // An odd beat is only counted (the memo is this firing's effect; nothing is said).
        if (beats % 2 || blocked(s, side, 'metronome', ctx)) return;
        const n = Math.min(copies(s, side, 'metronome'), fresh(s, side).length);
        const got = give(s, side, fx, Array.from({ length: n }, () => Object.assign({ src: 'metronome', lock: other(s, side, ctx.mover), optional: true }, ACT)));
        if (got) return { ids: [ctx.mover.id], data: { kind: 'tick', beats, n: got } };
      } },
    });

    /* ---------- The Gilded Finial (rare) ----------
     * When your 7 destroys a horror by attacking, every piece of yours within two squares of it that has not moved this
     * turn may move or attack, one after another. Once a turn a copy. */
    defineRule({
      id: 'gildedFinial', mod: 'gildedFinial', seen: 'all',
      on: { afterMove(s, ctx, side, fx) {
        if (ctx.side !== side || !battleTurn(s, side)) return;
        if (ctx.extra && ctx.extra.src === 'gildedFinial') { if (marchOn(s, side, fx, ctx)) return { ids: [], data: { kind: 'march' } }; return; }
        const p = ctx.mover;
        if (!Engine.rankNamed(s, side, p, 7, 7, 'gildedFinial') || ctx.attackResult !== 'attacker' || !onBoard(p) || spentThisTurn(s, side, 'gildedFinial') || blocked(s, side, 'gildedFinial', ctx)) return;
        const ids = fresh(s, side, q => q.id !== p.id && steps(q, p) <= 2);
        if (!march(s, side, fx, 'gildedFinial', ids, ACT, true)) return;
        tallied(s, side, 'gildedFinial', fx);
        return { ids: [p.id], data: { kind: 'finial', n: ids.length } };
      } },
    });

    /* ---------- The Domino Box (rare) ----------
     * When one of your pieces destroys a horror by attacking, a piece of yours of the next rank down (the highest rank
     * below it among your pieces that have not moved this turn) may move or attack. If that piece destroys a horror too,
     * the next rank down after it may, and so on. Once a turn a copy (a fall of dominoes counts once). Owner-only. */
    defineRule({
      id: 'dominoBox', mod: 'dominoBox', seen: 'owner',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, r = printed(p);
        if (ctx.side !== side || !battleTurn(s, side) || ctx.attackResult !== 'attacker' || r < 2) return;
        const goingOn = !!(ctx.extra && ctx.extra.src === 'dominoBox');
        if (!goingOn && (spentThisTurn(s, side, 'dominoBox') || blocked(s, side, 'dominoBox', ctx))) return;
        const below = fresh(s, side, q => q.id !== p.id && printed(q) < r);
        const top = below.reduce((m, id) => Math.max(m, printed(Engine.byId(s, id))), 0);
        const ids = below.filter(id => printed(Engine.byId(s, id)) === top);
        if (!ids.length || !give(s, side, fx, goingOn ? [Object.assign({ src: 'dominoBox', lock: { among: ids }, ownerOnly: true, optional: true }, ACT)] : each(s, side, 'dominoBox', Object.assign({ src: 'dominoBox', lock: { among: ids }, ownerOnly: true, optional: true }, ACT)))) return;
        if (!goingOn) tallied(s, side, 'dominoBox', fx);
        return { ids: [p.id], data: { kind: goingOn ? 'falls' : 'domino', rank: top } };
      } },
    });

    /* ---------- The Double-Struck Medal (rare) ----------
     * The first extra move you make each turn (a move another relic, an ability or a rule gave you) is followed by
     * another: a piece of yours that has not moved this turn may move or attack. Each copy echoes one more a turn. */
    defineRule({
      id: 'doubleStruck', mod: 'doubleStruck', seen: 'owner',
      on: { afterMove(s, ctx, side, fx) {
        const x = ctx.extra;
        if (ctx.side !== side || !battleTurn(s, side) || !x || x.src === 'doubleStruck' || spentThisTurn(s, side, 'doubleStruck') || blocked(s, side, 'doubleStruck', ctx)) return;
        if (!give(s, side, fx, each(s, side, 'doubleStruck', Object.assign({ src: 'doubleStruck', lock: other(s, side, ctx.mover), ownerOnly: true, optional: true }, ACT)))) return;
        tallied(s, side, 'doubleStruck', fx);
        return { ids: [ctx.mover.id], data: { kind: 'echo', of: x.src || null } };
      } },
    });

    /* ---------- The Parade Mace (legendary) ----------
     * Every move you make, any piece's, its own included, is followed by another: a piece of yours that has not moved
     * this turn may move, no attack (from the second copy, move or attack). It goes on until every piece has moved or
     * you decline (Z). */
    defineRule({
      id: 'paradeMace', mod: 'paradeMace', seen: 'all',
      on: { afterMove(s, ctx, side, fx) {
        if (ctx.side !== side || !battleTurn(s, side) || blocked(s, side, 'paradeMace', ctx)) return;
        const shape = copies(s, side, 'paradeMace') >= 2 ? ACT : MOVE;
        if (!give(s, side, fx, [Object.assign({ src: 'paradeMace', lock: other(s, side, ctx.mover), optional: true }, shape)])) return;
        return { ids: [ctx.mover.id], data: { kind: 'parade' } };
      } },
    });

    /* ---------- The Butcher's Bill (legendary) ----------
     * Every horror you destroy by attacking lets a piece of yours that has not moved this turn move or attack at once
     * (a kill under it counts too). Each copy adds one for each kill. */
    defineRule({
      id: 'butchersBill', mod: 'butchersBill', seen: 'all',
      on: { afterMove(s, ctx, side, fx) {
        if (ctx.side !== side || !battleTurn(s, side) || ctx.attackResult !== 'attacker' || blocked(s, side, 'butchersBill', ctx)) return;
        const n = Math.min(copies(s, side, 'butchersBill'), fresh(s, side).length);
        const got = give(s, side, fx, Array.from({ length: n }, () => Object.assign({ src: 'butchersBill', lock: other(s, side, ctx.mover), optional: true }, ACT)));
        if (got) return { ids: [ctx.mover.id], data: { kind: 'bill', n: got } };
      } },
    });


    /* ---------- The expeditions' starting tactics (docs/ENGINE_REWORK.md section 11) ----------
     * Each expedition sets out with one tactic in its own theme (C.STARTS[id].tactics) and is the only one dealt more
     * copies of it (C.TACTICS[id].party). The Watch's is Sound the Alarm, above. Each gives its action each time its
     * prerequisite is met, a copy one action, and none sets itself off (js/grants.js grantBlocked): a move made under its
     * own action never meets its prerequisite again. Open the Throttle goes again, once a fight a copy. */
    tactic('closeOrder', 'close_order', 'Close Order', 'When a piece of yours takes a maneuver to a square beside another of yours: another piece gets a maneuver.');
    tactic('intoGallery', 'into_gallery', 'Into the Gallery', 'When a piece of yours comes out of a tunnel: it gets a tactical action.');
    tactic('slipAway', 'slip_away', 'Slip Away', 'When a piece of yours destroys a horror by attacking from behind: it gets a tactical action.');
    tactic('tideReturns', 'tide_returns', 'The Tide Returns', 'When a piece of yours stands up again: it gets a tactical action.');
    tactic('runThemDown', 'run_them_down', 'Run Them Down', 'When a dog of yours takes a maneuver: another dog gets a maneuver.');
    tactic('orderlies', 'orderlies', 'Orderlies', 'When a piece of yours holds a horror down: it gets a tactical action.');
    tactic('openThrottle', 'open_throttle', 'Open the Throttle', 'When an engine of yours destroys a horror by attacking: go again. Once a fight.');
    defineGrant('closeOrder', { type: 'move', origin: 'tactic', what: 'another piece' });
    defineGrant('intoGallery', { type: 'act', origin: 'tactic', what: 'the piece that came out of a tunnel' });
    defineGrant('slipAway', { type: 'act', origin: 'tactic', what: 'the piece that attacked from behind' });
    defineGrant('tideReturns', { type: 'act', origin: 'tactic', what: 'the piece that stood up again' });
    defineGrant('runThemDown', { type: 'move', origin: 'tactic', what: 'another dog' });
    defineGrant('orderlies', { type: 'act', origin: 'tactic', what: 'the piece that held a horror down' });
    defineGrant('openThrottle', { type: 'again', origin: 'tactic', what: 'any pieces (go again)' });

    /* Close Order (the Grand Army): a move of yours that does not attack (a maneuver, the turn's or an extra one) and
     * ends beside another piece of yours gives another piece a maneuver. Public: the squares are. */
    defineRule({
      id: 'closeOrder', mod: 'closeOrder', seen: 'all',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (ctx.side !== side || !battleTurn(s, side) || ctx.attack || !onBoard(p) || spentThisTurn(s, side, 'closeOrder') || blocked(s, side, 'closeOrder', ctx)) return;
        if (!besideOf(s, p, side).some(q => q.id !== p.id)) return;
        if (!give(s, side, fx, each(s, side, 'closeOrder', Object.assign({ src: 'closeOrder', lock: other(s, side, p), optional: true }, MOVE)))) return;
        tallied(s, side, 'closeOrder', fx);
        return { ids: [p.id], data: { kind: 'closeOrder' } };
      } },
    });

    /* Into the Gallery (the Dig): a piece of yours that comes out of a tunnel, a burrow or the Shaft (the engine's moved
     * event, how), or wins an attack made through a tunnel or burrow (afterMove's tunnel), gets a tactical action. The
     * pieces that came out wait in memo cb_galleryOut until the move or action that brought them out is over, so a move
     * made under the Gallery's own action is known (ctx.extra) and gives none. Owner-only: a burrow's way is yours. */
    const OUT_OF = ['tunnel', 'burrow', 'shaft'];
    function gallery(s, side, fx, ctx, also) {
      const out = (memoOf(s, side).cb_galleryOut || []).concat(also || []);
      if (!out.length) return;
      if (memoOf(s, side).cb_galleryOut) fx.memo(side, 'cb_galleryOut', null);
      if (!battleTurn(s, side) || blocked(s, side, 'intoGallery', ctx)) return;
      const extras = [];
      for (const id of out) {
        const p = Engine.byId(s, id);
        if (isMover(p) && p.owner === side) extras.push(...each(s, side, 'intoGallery', Object.assign({ src: 'intoGallery', lock: { only: id }, ownerOnly: true, optional: true }, ACT)));
      }
      const n = extras.length ? give(s, side, fx, extras) : 0;
      if (n) return { ids: out, data: { kind: 'gallery', n } };
    }
    defineRule({
      id: 'intoGallery', mod: 'intoGallery', seen: 'owner',
      on: {
        moved(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner !== side || OUT_OF.indexOf(ctx.how) < 0 || !isMover(p) || !battleTurn(s, side)) return;
          fx.memo(side, 'cb_galleryOut', (memoOf(s, side).cb_galleryOut || []).concat([p.id]));
        },
        afterMove(s, ctx, side, fx) {
          if (ctx.side !== side) return;
          const won = ctx.tunnel && ctx.attack && ctx.attackResult === 'attacker' && isMover(ctx.mover) ? [ctx.mover.id] : [];
          return gallery(s, side, fx, ctx, won);
        },
        acted(s, ctx, side, fx) { if (ctx.side === side) return gallery(s, side, fx, ctx); },
      },
    });

    /* Slip Away (the Burglars): a piece of yours that destroys a horror by attacking from behind (the engine's backstab)
     * gets a tactical action: to slip away, or to strike again. Public: the clash revealed it. */
    defineRule({
      id: 'slipAway', mod: 'slipAway', seen: 'all',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (ctx.side !== side || !battleTurn(s, side) || !ctx.backstab || ctx.attackResult !== 'attacker' || !onBoard(p) || spentThisTurn(s, side, 'slipAway') || blocked(s, side, 'slipAway', ctx)) return;
        if (!give(s, side, fx, each(s, side, 'slipAway', Object.assign({ src: 'slipAway', lock: { only: p.id }, optional: true }, ACT)))) return;
        tallied(s, side, 'slipAway', fx);
        return { ids: [p.id], data: { kind: 'slipAway' } };
      } },
    });

    /* The Tide Returns (the Order): a mover of yours that stands up again (the engine's rises hook: the Raise, the
     * Drowned, Hollow Return, Second Heart, every rising by its id) gets a tactical action, after the move or action that raised
     * it, or first thing on your turn when it rose on theirs. The hook runs inside the rising, so it only notes the piece
     * (memo cb_tideDue); a rising is public. */
    function tide(s, side, fx, ctx) {
      const due = memoOf(s, side).cb_tideDue;
      if (!due || !due.length || !battleTurn(s, side)) return;
      fx.memo(side, 'cb_tideDue', null);
      if (blocked(s, side, 'tideReturns', ctx)) return;
      const extras = [];
      for (const id of due) {
        const p = Engine.byId(s, id);
        if (isMover(p) && p.owner === side) extras.push(...each(s, side, 'tideReturns', Object.assign({ src: 'tideReturns', lock: { only: id }, optional: true }, ACT)));
      }
      const n = extras.length ? give(s, side, fx, extras) : 0;
      if (n) return { ids: due, data: { kind: 'tide', n } };
    }
    defineRule({
      id: 'tideReturns', mod: 'tideReturns', seen: 'all',
      rises(s, p) {
        if (!isMover(p) || p.temp || s.phase !== 'battle') return;
        const m = s.memo[p.owner] || (s.memo[p.owner] = {});
        m.cb_tideDue = (m.cb_tideDue || []).concat([p.id]);
      },
      on: {
        afterMove(s, ctx, side, fx) { if (ctx.side === side) return tide(s, side, fx, ctx); },
        acted(s, ctx, side, fx) { if (ctx.side === side) return tide(s, side, fx, ctx); },
        turnBegun(s, ctx, side, fx) { if (ctx.side === side) return tide(s, side, fx, null); },
      },
    });

    /* Run Them Down (the Kennel): a dog of yours (a type of its pack, mods.pack) that moves without attacking gives
     * another dog a maneuver. Owner-only: the trigger says the mover is a dog. */
    const isDog = (s, side, p) => isMover(p) && (((s.mods && s.mods[side] && s.mods[side].pack) || []).indexOf(p.type) >= 0);
    defineRule({
      id: 'runThemDown', mod: 'runThemDown', seen: 'owner',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (ctx.side !== side || !battleTurn(s, side) || ctx.attack || !isDog(s, side, p) || spentThisTurn(s, side, 'runThemDown') || blocked(s, side, 'runThemDown', ctx)) return;
        const ids = fresh(s, side, q => q.id !== p.id && isDog(s, side, q));
        if (!ids.length || !give(s, side, fx, each(s, side, 'runThemDown', Object.assign({ src: 'runThemDown', lock: { among: ids }, ownerOnly: true, optional: true }, MOVE)))) return;
        tallied(s, side, 'runThemDown', fx);
        return { ids: [p.id], data: { kind: 'pack' } };
      } },
    });

    /* Orderlies (the Asylum): a move of yours after which a horror beside the mover is held down (js/engine.js heldDown:
     * two or more of your pieces beside it, the Attendant's Grip counting more) that was not before it gives the mover a
     * tactical action, one for each horror it held. Owner-only: a hidden Grip may be what holds. */
    const gripOf = (s, q) => 1 + (q.quirks && q.quirks.length && Engine.hasQuirk(q, 'attendantsGrip') ? Engine.quirkN(s, q, 'attendantsGrip') : 0);
    function heldBefore(s, h, side, p, from) {
      let n = 0;
      for (const [dr, dc] of Engine.DIRS) {
        const r = h.r + dr, c = h.c + dc;
        if (p && from && r === from[0] && c === from[1]) { n += gripOf(s, p); continue; }
        const q = Engine.pieceAt(s, r, c);
        if (q && q !== p && q.owner === side && q.alive) n += gripOf(s, q);
      }
      return n >= 2;
    }
    defineRule({
      id: 'orderlies', mod: 'orderlies', seen: 'owner',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (ctx.side !== side || !battleTurn(s, side) || !onBoard(p) || !(s.mods[side] && s.mods[side].holdDown) || spentThisTurn(s, side, 'orderlies') || blocked(s, side, 'orderlies', ctx)) return;
        const held = besideOf(s, p, opponent(side)).filter(h => onBoard(h) && Engine.heldDown(s, h) && !heldBefore(s, h, side, p, ctx.from));
        if (!held.length) return;
        const extras = [];
        for (let i = 0; i < held.length; i++) extras.push(...each(s, side, 'orderlies', Object.assign({ src: 'orderlies', lock: { only: p.id }, ownerOnly: true, optional: true }, ACT)));
        if (!give(s, side, fx, extras)) return;
        tallied(s, side, 'orderlies', fx);
        return { ids: [p.id].concat(held.map(h => h.id)), data: { kind: 'orderlies', n: held.length } };
      } },
    });

    /* Open the Throttle (the Works): an engine of yours that destroys a horror by attacking goes again (js/combat.js goAgain),
     * once a fight a copy. Public: the kill is. Until 10 Dec 2026 only an engine at full steam did (afterMove's steamed),
     * and the bots met it in one fight in twenty (docs/combat-results/BALANCE.md, Tactics that rarely fire). */
    defineRule({
      id: 'openThrottle', mod: 'openThrottle', seen: 'all',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (ctx.side !== side || !battleTurn(s, side) || !p || p.owner !== side || !Engine.isEngine(s.mods[side], p.type, p.quirks) ||
          ctx.attackResult !== 'attacker' || !Engine.againOpen || !Engine.againOpen(s, side)) return;
        if (tally(s, side, 'openThrottle').fight >= copies(s, side, 'openThrottle')) return;
        const out = Engine.goAgain(s, side, 'openThrottle', fx);
        if (!out) return;
        tallied(s, side, 'openThrottle', fx);
        return { ids: p ? [p.id] : [], data: { kind: 'openThrottle', again: true } };
      } },
    });

    /* ---------- The builds' tactics (docs/ENGINE_REWORK.md section 4.5, phase 4) ----------
     * One or two for each build the drafts had none for: the engine (Hem In), the champion (Rampage, Stand Fast), the
     * assassin (Cut and Run) and the occultist (Kindred Flesh); the swarm's Mob and the fortress's Riposte and Sound the
     * Alarm are above or in the catalog. A copy gives one action each time; Rampage goes on while its piece wins. */
    tactic('hemIn', 'hem_in', 'Hem In', 'When a piece of yours takes a maneuver to a square beside a hidden horror that another of yours stands beside: it gets a tactical action.');
    tactic('rampage', 'rampage', 'Rampage', 'When your highest rank destroys a horror by attacking: it gets a tactical action, and goes on while it wins.');
    tactic('standFast', 'stand_fast', 'Stand Fast', 'When a horror attacks your highest rank and falls: it gets a tactical action first thing next turn.');
    tactic('cutAndRun', 'cut_and_run', 'Cut and Run', 'When your 1 attacks: if it wins, it gets a maneuver; either way, another piece gets a tactical action.');
    tactic('kindredFlesh', 'kindred_flesh', 'Kindred Flesh', 'When a piece of yours with a mutation destroys a horror by attacking: another with a mutation gets a tactical action.');
    tactic('rippleFlesh', 'ripple_flesh', 'Ripple in the Flesh', 'When a piece of yours with a mutation moves: another with a mutation gets a maneuver.');
    tactic('fleshAnswers', 'flesh_answers', 'The Flesh Answers', 'When a piece of yours with a mutation falls: each other piece of yours with a mutation gets a tactical action first thing next turn.');
    defineGrant('hemIn', { type: 'act', origin: 'tactic', what: 'the piece that hemmed the horror in' });
    defineGrant('rampage', { type: 'act', origin: 'tactic', what: 'your highest rank, while it wins', selfChain: true });
    defineGrant('standFast', { type: 'act', origin: 'tactic', what: 'your highest rank that held' });
    defineGrant('cutAndRun', { type: 'act', origin: 'tactic', what: 'the 1 that won (a maneuver), and another piece' });
    defineGrant('kindredFlesh', { type: 'act', origin: 'tactic', what: 'another piece with a mutation' });
    defineGrant('rippleFlesh', { type: 'move', origin: 'tactic', what: 'another piece with a mutation' });
    defineGrant('fleshAnswers', { type: 'act', origin: 'tactic', what: 'each other piece with a mutation' });
    // Your highest printed rank among your movers on the board (a tie: each of them is).
    const highest = (s, side) => s.pieces.filter(q => q.owner === side && isMover(q)).reduce((m, q) => Math.max(m, printed(q)), 0);
    const mutated = p => !!(Engine.mutationsOf && onBoard(p) && Engine.mutationsOf(p) > 0);

    /* Hem In (the engine): a move of yours that does not attack and ends beside a hidden horror that another piece of yours
     * already stands beside gives the piece that moved a tactical action (to attack it, say). Public: the squares are,
     * and so is a horror's being hidden. */
    defineRule({
      id: 'hemIn', mod: 'hemIn', seen: 'all',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (ctx.side !== side || !battleTurn(s, side) || ctx.attack || !onBoard(p) || spentThisTurn(s, side, 'hemIn') || blocked(s, side, 'hemIn', ctx)) return;
        const hemmed = besideOf(s, p, opponent(side)).filter(h => onBoard(h) && !h.revealed && besideOf(s, h, side).some(q => q.id !== p.id));
        if (!hemmed.length) return;
        if (!give(s, side, fx, each(s, side, 'hemIn', Object.assign({ src: 'hemIn', lock: { only: p.id }, optional: true }, ACT)))) return;
        tallied(s, side, 'hemIn', fx);
        return { ids: [p.id].concat(hemmed.map(h => h.id)), data: { kind: 'hemIn' } };
      } },
    });

    /* Rampage (the champion): your highest rank (printed, among your movers on the board) that destroys a horror by
     * attacking gets a tactical action, and again after each attack it wins under it. Owner-only: that it is your highest
     * rank is yours to know. */
    defineRule({
      id: 'rampage', mod: 'rampage', seen: 'owner',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (ctx.side !== side || !battleTurn(s, side) || !onBoard(p) || ctx.attackResult !== 'attacker' || printed(p) < highest(s, side)) return;
        const goingOn = !!(ctx.extra && ctx.extra.src === 'rampage');
        if (!goingOn && (spentThisTurn(s, side, 'rampage') || blocked(s, side, 'rampage', ctx))) return;
        const go = Object.assign({ src: 'rampage', lock: { only: p.id }, ownerOnly: true, optional: true }, ACT);
        if (!give(s, side, fx, goingOn ? [go] : each(s, side, 'rampage', go))) return;
        if (!goingOn) tallied(s, side, 'rampage', fx);
        return { ids: [p.id], data: { kind: goingOn ? 'rampageOn' : 'rampage' } };
      } },
    });

    /* Stand Fast (the champion): a horror that attacks your highest rank and falls leaves it a tactical action first thing
     * on your next turn. Owner-only, as Riposte is. */
    defineRule({
      id: 'standFast', mod: 'standFast', seen: 'owner',
      on: {
        attackResolved(s, ctx, side, fx) {
          const d = ctx.defender, a = ctx.attacker;
          if (!d || !a || d.owner !== side || a.owner === side || ctx.result !== 'defender' || s.phase !== 'battle' || !isMover(d) || printed(d) < highest(s, side)) return;
          if (owe(s, side, fx, 'standFast', { by: d.id })) return { ids: [d.id], data: { kind: 'owed' } };
        },
        turnBegun(s, ctx, side, fx) {
          if (ctx.side !== side) return;
          return payDue(s, side, fx, 'standFast', due => { const d = Engine.byId(s, due.by); return isMover(d) && d.owner === side ? Object.assign({ src: 'standFast', lock: { only: d.id }, ownerOnly: true, optional: true }, ACT) : null; });
        },
      },
    });

    /* Cut and Run (the assassin): your 1 that attacks (it learns what it hit, win or lose) gives another piece of yours a
     * tactical action, and if it won (the striking 1 on a 7), it gets a maneuver first to get away. Public: the clash
     * revealed the 1. */
    defineRule({
      id: 'cutAndRun', mod: 'cutAndRun', seen: 'all',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (ctx.side !== side || !battleTurn(s, side) || !p || !ctx.attack || !Engine.rankNamed(s, side, p, 1, 1, 'cutAndRun') || spentThisTurn(s, side, 'cutAndRun') || blocked(s, side, 'cutAndRun', ctx)) return;
        const won = ctx.attackResult === 'attacker' && onBoard(p);
        const run = Object.assign({ src: 'cutAndRun', lock: { only: p.id }, optional: true }, MOVE);
        const strike = Object.assign({ src: 'cutAndRun', lock: other(s, side, p), optional: true }, ACT);
        const extras = [];
        for (let i = 0; i < (two(s, side) ? copies(s, side, 'cutAndRun') : 1); i++) {
          if (won) extras.push(Object.assign({}, run));
          extras.push(Object.assign({}, strike));
        }
        if (!give(s, side, fx, extras)) return;
        tallied(s, side, 'cutAndRun', fx);
        return { ids: [p.id], data: { kind: won ? 'cutAndRun' : 'cutAndRunLost' } };
      } },
    });

    /* Kindred Flesh (the occultist): a piece of yours with a mutation that destroys a horror by attacking gives another of
     * yours with a mutation a tactical action. Owner-only: the lock names your mutated pieces. Never sets itself off. */
    defineRule({
      id: 'kindredFlesh', mod: 'kindredFlesh', seen: 'owner',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (ctx.side !== side || !battleTurn(s, side) || !mutated(p) || ctx.attackResult !== 'attacker' || spentThisTurn(s, side, 'kindredFlesh') || blocked(s, side, 'kindredFlesh', ctx)) return;
        const ids = fresh(s, side, q => q.id !== p.id && mutated(q));
        if (!ids.length || !give(s, side, fx, each(s, side, 'kindredFlesh', Object.assign({ src: 'kindredFlesh', lock: { among: ids }, ownerOnly: true, optional: true }, ACT)))) return;
        tallied(s, side, 'kindredFlesh', fx);
        return { ids: [p.id], data: { kind: 'kindred', n: ids.length } };
      } },
    });

    /* Ripple in the Flesh (the occultist, phase 6b; docs/ENGINE_REWORK.md section 10): a piece of yours with a mutation
     * that moves (an attack too) gives another of yours with a mutation a maneuver. Never sets itself off (the maneuver it
     * gives sets off no Ripple), as the Relay. Owner-only: the lock names your mutated pieces. */
    defineRule({
      id: 'rippleFlesh', mod: 'rippleFlesh', seen: 'owner',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (ctx.side !== side || !battleTurn(s, side) || !p || p.owner !== side || !(Engine.mutationsOf && Engine.mutationsOf(p) > 0) || spentThisTurn(s, side, 'rippleFlesh') || blocked(s, side, 'rippleFlesh', ctx)) return;
        const ids = fresh(s, side, q => q.id !== p.id && mutated(q));
        if (!ids.length || !give(s, side, fx, each(s, side, 'rippleFlesh', Object.assign({ src: 'rippleFlesh', lock: { among: ids }, ownerOnly: true, optional: true }, MOVE)))) return;
        tallied(s, side, 'rippleFlesh', fx);
        return { ids: [p.id], data: { kind: 'ripple', n: ids.length } };
      } },
    });

    /* The Flesh Answers (the occultist, phase 6b): a piece of yours with a mutation that falls, on either side's turn and
     * however it falls, leaves each other piece of yours with a mutation a tactical action first thing on your next turn
     * (one each a copy, for each piece that fell). Owner-only: which of your pieces were changed is yours to know. */
    defineRule({
      id: 'fleshAnswers', mod: 'fleshAnswers', seen: 'owner',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner !== side || s.phase !== 'battle' || !(Engine.mutationsOf && Engine.mutationsOf(p) > 0)) return;
          if (owe(s, side, fx, 'fleshAnswers', { by: p.id })) return { ids: [p.id], data: { kind: 'owed' } };
        },
        turnBegun(s, ctx, side, fx) {
          if (ctx.side !== side) return;
          const due = memoOf(s, side)[dueKey('fleshAnswers')];
          if (!due || !due.length) return;
          fx.memo(side, dueKey('fleshAnswers'), null);
          const ids = s.pieces.filter(q => q.owner === side && isMover(q) && mutated(q)).map(q => q.id).sort();
          const extras = [];
          for (let i = 0; i < due.length; i++) for (const id of ids) extras.push(Object.assign({ src: 'fleshAnswers', lock: { only: id }, ownerOnly: true, optional: true }, ACT));
          const n = extras.length ? give(s, side, fx, extras) : 0;
          return n ? { ids, data: { kind: 'counter', n } } : undefined;
        },
      },
    });

    // What a side has earned and not yet been given is its own (the counters waiting for its turn are public: the
    // clashes that earned them were; the beats of the Metronome too).
    // The tallies of the owner-only relics say a hidden piece's rank moved or won: in no view of the other side's.
    Engine.PRIVATE_MEMO.push('cb_relayBaton', 'cb_skirmishDrum', 'cb_sabreKnot', 'cb_fencingGlove', 'cb_fencingGlove_due', 'cb_dominoBox', 'cb_doubleStruck', 'cb_runThemDown', 'cb_orderlies', 'cb_intoGallery', 'cb_galleryOut', 'cb_rampage', 'cb_standFast', 'cb_standFast_due', 'cb_kindredFlesh', 'cb_rippleFlesh', 'cb_fleshAnswers', 'cb_fleshAnswers_due');
    Engine.COMBO_RELICS = COMBO_RELICS;
    Engine.COMBO_TACTICS = COMBO_TACTICS;
    Engine.comboTally = tally;
    return Engine;
  };
});
