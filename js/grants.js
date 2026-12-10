/* None of Us May Wake: the action economy (docs/ACTION_ECONOMY.md).
 *
 * Feature flags, the registry of every source of extra actions (grants), and the policy that lets several earned
 * actions wait for one another instead of cancelling one another.
 *
 * Flags. Every rule built on the action economy was made behind a flag of its own, held as a side mod `xf_<id>` (public:
 * both views print it, the horrors' sampled worlds carry it, a save keeps it). Every flag is now a base rule, played in
 * every descent (standardFlags, below); Run.fightGame sets them from run.flags. A game made without them (a test's
 * hand-built fight, the classic rules a run names with 'classic') plays the classic rules. Engine.flagOn(s, side, id) reads one.
 *
 * Grants. A grant is an extra action a side has earned this turn: { src, type, lock, ...restrictions }. The engine's
 * one slot (s.extra[side]) is still where the action being taken waits, so every move filter, view and save reads it
 * as before. With the `grants` flag a grant that arrives while the slot is taken no longer refuses or overwrites: it
 * joins the side's pending list (s.memo[side].xQueue, the list the combat rules already used for Exploitation and the
 * Manuscript) and is armed, in order, when the slot frees, within the same turn. Each source declares here what it
 * grants and when it may grant (GRANT_SOURCES); the rules ask Engine.grantBlocked instead of testing the slot.
 * Without the flag grantBlocked answers each rule's old test, so classic play and every recorded fixture are
 * unchanged.
 *
 * Safety. A grant is never triggered by a move made under its own source (no self-triggering), one grant per rule per
 * event (the engine's event scope), and each source keeps its printed limits. The horrors' turn also has a ceiling of
 * moves (ACTION_CEILING) and of grants (GRANT_CEILING), and the emergency guard in js/engine.js (EMERGENCY_MOVES) ends
 * a horrors' turn that runs away. Yours has none: the owner's word, 7 December 2026. */
(function (root, factory) {
  const install = factory();
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.FD.Engine);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return function install(Engine) {
    if (Engine.GRANT_SOURCES) return Engine;
    const { defineAction } = Engine;

    /* ---------- Feature flags ----------
     * id: { name, group, text }. group: 'core' (the grant system), 'relic', 'ability', 'faction', 'rite', 'mutation'.
     * The text is what a flag changes, said for the owner's settings page (rules first). Each rule that reads a flag
     * names it beside its own code. */
    const XFLAGS = {
      grants: { name: 'Earned actions wait their turn', group: 'core',
        text: 'Extra moves no longer cancel one another: one earned while another waits joins a list and comes after it, in the same turn. Any of them may be declined. Your turn has no limit of moves; the horrors’ turn holds eight at most.' },
      /* The two actions (the owner, 9 Dec 2026: "Instead of relics providing 'move 1 square' we should be using move or
       * tactical action, to universalize the language and mechanic", and "generally remove once per turn limits on
       * relics"). Every extra action is one of the turn's two kinds: a maneuver (a move that does not attack; a runner
       * runs) or a tactical action (a move, an attack, or an action such as a prod). A kept step is a kept maneuver. A
       * relic has no once-a-turn limit and no "that has not moved this turn": a piece may act again and again, and only a
       * loop (a source granting again from a board it already granted from this turn) is stopped. docs/ACTION_ECONOMY.md
       * section 15. */
      twoActions: { name: 'Every extra action is a maneuver or a tactical action', group: 'core',
        text: 'Every extra action a relic, ability, rite or rule gives is a maneuver (a move that does not attack) or a tactical action (a move, an attack, or an action). Relics have no once-a-turn limits, and a piece may act again and again; only a loop is stopped.' },
    };
    const FLAG_PREFIX = 'xf_';
    const flagKey = id => FLAG_PREFIX + id;
    const flagOn = (s, side, id) => !!(s && s.mods && s.mods[side] && s.mods[side][FLAG_PREFIX + id]);
    // The flags a side holds, by id.
    const flagsOf = (s, side) => Object.keys((s && s.mods && s.mods[side]) || {}).filter(k => k.indexOf(FLAG_PREFIX) === 0 && s.mods[side][k]).map(k => k.slice(FLAG_PREFIX.length));
    function defineFlag(id, f) {
      if (!id || XFLAGS[id] && XFLAGS[id] !== f) throw new Error('Bad or repeated flag: ' + id);
      XFLAGS[id] = f;
      return f;
    }
    const grantsOn = (s, side) => flagOn(s, side, 'grants');
    // The base rules: every flag is a standard rule, played in every descent unless named off (the owner, 7 Dec 2026:
    // "I want everything implemented into the game as the base rules that all other features will be built upon").
    // There are no experimental rules. f.standard still marks the first three made standard (the Spare Spool's segments,
    // Committal's word, the sanity rebalance), which bank no action: experimentalOn, any flag but those, says a side may
    // hold kept actions (the J action and the bots read it).
    const standardFlags = () => Object.keys(XFLAGS);
    const experimentalOn = (s, side) => flagsOf(s, side).some(id => !(XFLAGS[id] && XFLAGS[id].standard));

    /* ---------- Grant types ----------
     * What a grant lets its soldier do. The engine reads the restrictions an extra carries (oneStep, noAttack,
     * attackOnly, openTarget, noVolume, lock); the type names them for the screen and the report. */
    const GRANT_TYPES = {
      // The two actions (twoActions): every grant below but Recon and Swap is armed as one of these two.
      maneuver: { name: 'Maneuver', text: 'a move that does not attack', noAttack: true },
      tactical: { name: 'Tactical action', text: 'a move, an attack, or an action' },
      step: { name: 'Step', text: 'one square, no attack', oneStep: true, noAttack: true },
      move: { name: 'Move', text: 'a move, no attack', noAttack: true },
      strike: { name: 'Strike', text: 'an attack only', attackOnly: true },
      act: { name: 'Act', text: 'a move or an attack' },
      recon: { name: 'Recon', text: 'learn of a hidden horror' },
      swap: { name: 'Swap', text: 'two pieces side by side trade squares' },
      command: { name: 'Command', text: 'another piece moves or attacks' },
      advance: { name: 'Advance', text: 'a move, then an attack by the same piece' },
      // Go again (js/combat.js goAgain; docs/ENGINE_REWORK.md): another turn's two actions, the same turn, by any pieces.
      // No extra action is armed: the turn's baseline holds another pair.
      again: { name: 'Go again', text: 'another turn’s two actions, this turn, by any pieces' },
    };

    /* ---------- Grant sources ----------
     * src: { type, origin ('relic' | 'tactic' | 'ability' | 'doctrine' | 'signature' | 'rule' | 'mutation' | 'rite'), what (who may
     * act, said for the screen), duringExtra ('allow': a move made under another grant may trigger it; 'never'),
     * selfChain (a move under this same source may trigger it again: only counted chains), declinable, triggers
     * (a move made under it may trigger other sources) }. Read by grantBlocked (when a source may grant), by the
     * screen (what an armed or pending grant is) and by docs/ACTION_ECONOMY.md section 4. */
    const GRANT_SOURCES = {};
    function defineGrant(src, g) {
      if (!src || GRANT_SOURCES[src]) throw new Error('Bad or repeated grant source: ' + src);
      GRANT_SOURCES[src] = Object.assign({ src, duringExtra: 'allow', selfChain: false, declinable: true, triggers: true }, g);
      return GRANT_SOURCES[src];
    }
    // The established sources (docs/ACTION_ECONOMY.md section 1), each with what it grants.
    defineGrant('forward', { type: 'command', origin: 'doctrine', what: 'a different piece' });
    defineGrant('redCatalogue', { type: 'command', origin: 'tactic', what: 'a different piece' });
    defineGrant('breakthrough', { type: 'step', origin: 'tactic', what: 'the piece that won' });
    defineGrant('chain', { type: 'command', origin: 'tactic', what: 'a piece that has not moved; only a revealed horror, never a book' });
    defineGrant('vengeance', { type: 'act', origin: 'tactic', what: 'the avenger', selfChain: true });
    defineGrant('steam', { type: 'act', origin: 'doctrine', what: 'the engine that rolled on' });
    defineGrant('marshalOrder', { type: 'command', origin: 'ability', what: 'a piece beside the marshal' });
    defineGrant('lockstep', { type: 'act', origin: 'ability', what: 'the 3' });
    defineGrant('fleet', { type: 'act', origin: 'ability', what: 'the runner' });
    defineGrant('theOpening', { type: 'command', origin: 'tactic', what: 'a piece beside the 3' });
    defineGrant('funeralBell', { type: 'step', origin: 'relic', what: 'a piece beside the returned piece' });
    defineGrant('redFuse', { type: 'act', origin: 'relic', what: 'the 1' });
    defineGrant('exploit', { type: 'step', origin: 'rule', what: 'another piece' });
    defineGrant('manuscript', { type: 'act', origin: 'rule', what: 'another piece' });
    // Free actions a source banks (used through their own buttons; listed for the screen and the audit).
    defineGrant('flywheel', { type: 'step', origin: 'ability', what: 'an engine with steam to spend', banked: true });
    defineGrant('specialistStep', { type: 'step', origin: 'ability', what: 'the Undertaker or the Living Mine', banked: true });
    defineGrant('ruthlessPursuit', { type: 'step', origin: 'relic', what: 'a piece beside the horror that drew back', banked: true });
    defineGrant('peoplesArmy', { type: 'step', origin: 'tactic', what: 'any piece', banked: true });
    defineGrant('emptyCartridge', { type: 'step', origin: 'relic', what: 'a rank 1 or 2', banked: true });
    defineGrant('rollingAdvance', { type: 'advance', origin: 'relic', what: 'the piece behind the winner', automatic: true });
    defineGrant('seatThief', { type: 'step', origin: 'ability', what: 'the defender that won', automatic: true });
    defineGrant('generalsWhistle', { type: 'command', origin: 'tactic', what: 'a Forward! use returned', resource: true });

    /* ---------- The ceiling (the horrors' alone) ----------
     * With the grant system on, a horrors' turn may hold up to ACTION_CEILING moves (two actions and six extra, or one
     * and seven in the classic rules), and they may be granted at most GRANT_CEILING extra actions in one turn, no more
     * than SOURCE_CEILING from one source. Your turn has no ceiling (Engine.uncapped): a broken build is yours to make.
     * The engine's emergency guard (EMERGENCY_MOVES) is separate and only stops a horrors' turn that runs away. */
    const ACTION_CEILING = 8;
    const GRANT_CEILING = 16;
    // No one source grants more than this in one turn, however its copies stack (Twin Glass, Copying Press).
    const SOURCE_CEILING = 6;
    const turnKey = (s, side) => (s.moves && s.moves[side]) || 0;
    function grantLog(s, side) {
      const g = s.memo && s.memo[side] && s.memo[side].grantLog;
      return g && g.key === turnKey(s, side) ? g : { key: turnKey(s, side), n: 0, src: {} };
    }
    function noteGrant(s, side, extra) {
      if (!s.memo || !s.memo[side]) return;
      const g = grantLog(s, side), src = (extra && extra.src) || 'extra';
      s.memo[side].grantLog = { key: g.key, n: g.n + 1, src: Object.assign({}, g.src, { [src]: (g.src[src] || 0) + 1 }) };
    }
    // The ceilings bind the horrors alone: your turn has none (Engine.uncapped, the owner's word of 7 December 2026).
    const ceilingHit = (s, side) => !Engine.uncapped(side) && grantLog(s, side).n >= GRANT_CEILING;
    /* A grant's id (gid) is counted in the game's own state (s.grantSeq), so a save and its reload, and a copy the
     * horrors think on, number their grants as the game does. A counter kept in this module ran on across games, and a
     * reloaded fight numbered its next grant differently (the ordeals' replay checks found it once every flag was a base
     * rule). The field appears only once the grant system has armed a grant. */

    /* ---------- The two actions (twoActions) ----------
     * A grant is armed as a maneuver or a tactical action. A maneuver: the piece moves as it moves (a runner runs), no
     * attack. A tactical action: the piece moves, attacks or takes an action (a Recon in place of it: reconInGrant).
     * What a grant may do is the kind alone: one square, an attack only, a revealed target, never a book and the like
     * are gone; who may take it (the lock) stays. An Advance is a maneuver, then a tactical action by the same piece.
     * Recon and Swap stay what they are. */
    const twoOn = (s, side) => flagOn(s, side, 'twoActions');
    // A Move that may attack (the Deathless' kept move) is a tactical action: a Move is a maneuver by its noAttack.
    const KIND_OF = { step: 'maneuver', move: 'tactical', maneuver: 'maneuver', strike: 'tactical', act: 'tactical', command: 'tactical', tactical: 'tactical' };
    const NOT_KIND = ['oneStep', 'attackOnly', 'noAttack', 'noVolume', 'openTarget', 'knownTarget', 'targetId', 'diagonalOnly', 'noHidden'];
    // The kind a grant is armed as: 'maneuver' or 'tactical' (or its own type: recon, swap).
    function kindOf(extra) {
      if (!extra) return null;
      const t = extra.type || (GRANT_SOURCES[extra.src] || {}).type;
      if (t === 'recon' || t === 'swap') return t;
      if (t === 'advance' || extra.then) return 'maneuver';
      if (extra.noAttack || extra.oneStep) return 'maneuver';
      if (extra.attackOnly) return 'tactical';
      return KIND_OF[t] || 'tactical';
    }
    /* The Field Service Pocket Book (docs/RELIC_AUDIT.md, phase 5c): a tactic's maneuver is a tactical action instead.
     * An advance and a two-part grant (then) keep their shape: what they give is the move they name. */
    const tacticSrc = src => (GRANT_SOURCES[src] || {}).origin === 'tactic';
    // Drill (phase 6, a rest site's step): one tactic sharpened, its maneuvers tactical actions, read the same way.
    const bookTurns = (s, side, extra) => {
      const m = s.mods && s.mods[side];
      if (!m || !extra || !tacticSrc(extra.src) || extra.then || (extra.type || (GRANT_SOURCES[extra.src] || {}).type) === 'advance') return false;
      const d = Engine.drillOf(m, extra.src);
      return !!(m.fieldServiceBook || (d && d.sharp));
    };
    function asTwo(s, side, extra) {
      if (!extra || !twoOn(s, side)) return extra;
      // Forward!'s primed second move: shaped as it is armed (its after, a kept grant drawn early, with it).
      if (extra.primed) return extra.after ? Object.assign({}, extra, { after: asTwo(s, side, extra.after) }) : extra;
      let k = kindOf(extra);
      if (k !== 'maneuver' && k !== 'tactical') return extra;
      if (k === 'maneuver' && bookTurns(s, side, extra)) k = 'tactical';
      const out = Object.assign({}, extra);
      for (const f of NOT_KIND) delete out[f];
      out.type = k;
      if (k === 'maneuver') out.noAttack = true;
      if (out.then) out.then = Object.assign({}, out.then, { type: 'tactical' });
      return out;
    }
    /* The loop breaker. A grant is refused when its source granted from this very board earlier in the turn (an earlier
     * move of the turn's: copies granted at once share their move): nothing new has happened since, so the turn would go
     * round. Every other grant stands; a turn of yours has no ceiling (Engine.uncapped). */
    const boardOf = s => s.pieces.filter(p => p.alive && p.r >= 0).map(p => p.id + ':' + p.r + ',' + p.c + (p.revealed ? '+' : '')).sort().join(' ');
    const stepOf = (s, side) => ((s.movedThisTurn && s.movedThisTurn[side]) || []).length;
    function loopsOf(s, side) {
      const L = s.memo && s.memo[side] && s.memo[side].loops;
      return L && L.key === turnKey(s, side) ? L : { key: turnKey(s, side), seen: {} };
    }
    function looped(s, side, extra) {
      if (!twoOn(s, side) || !extra || extra.gid || extra.primed) return false;
      const at = loopsOf(s, side).seen[(extra.src || 'extra') + '@' + boardOf(s)];
      return at != null && at < stepOf(s, side);
    }
    function markLoop(s, side, extra) {
      if (!twoOn(s, side) || !extra || !s.memo || !s.memo[side]) return;
      const L = loopsOf(s, side), k = (extra.src || 'extra') + '@' + boardOf(s);
      if (L.seen[k] != null) return;
      s.memo[side].loops = { key: L.key, seen: Object.assign({}, L.seen, { [k]: stepOf(s, side) }) };
    }
    /* The squares a kept maneuver may take (a kept step, drawn with J; the free steps' own actions): the piece's own
     * moves that do not attack, made with no extra move armed. A trap steps one square, as traps do. */
    function maneuverSquares(v, p) {
      if (!p || !p.alive || p.r < 0) return [];
      const free = Object.assign({}, v, { extra: { player: null, enemy: null } });
      return Engine.movesFor(free, p).filter(m => !m.attack && !m.burrow && !m.tunnel && !m.vault && !m.pile && !m.layTrap && !m.through &&
        !Engine.pieceAt(v, m.r, m.c) && !Engine.isLake(v, m.r, m.c) && (p.type !== 'mine' || Math.abs(m.r - p.r) + Math.abs(m.c - p.c) === 1));
    }

    /* ---------- The engine's hooks ---------- */
    const H = Engine.GRANT_HOOKS;
    H.shape = asTwo;
    Engine.bookTurns = bookTurns;
    H.looped = looped;
    H.markLoop = markLoop;
    H.on = grantsOn;
    H.ceilingHit = ceilingHit;
    H.maxMoves = (s, side, chainExtra) => ACTION_CEILING + (chainExtra || 0);
    // A grant as it is armed or queued: its type from its source, unless the rule that granted it named one.
    H.decorate = (s, side, extra) => {
      const G = GRANT_SOURCES[extra && extra.src];
      const out = Object.assign({}, extra);
      if (!out.type && G) out.type = G.type;
      if (!out.gid) out.gid = s.grantSeq = (Number.isSafeInteger(s.grantSeq) ? s.grantSeq : 0) + 1;
      return out;
    };
    // The slot is taken: the grant waits its turn on the pending list.
    H.queue = (s, side, extra) => {
      Engine.queueExtra(s, side, extra);
      noteGrant(s, side, extra);
      return true;
    };
    H.note = noteGrant;
    // The Echoed Order (a rite, phase 6b; js/rites.js): a tactic named this turn arms each of its actions once more a
    // reading (memo.echoed { key: the turn, srcs: { <tactic key>: readings } }). A twin never echoes again.
    const ECHO_MAX = 64;
    H.echoes = (s, side, extra) => {
      const E = s.memo && s.memo[side] && s.memo[side].echoed;
      if (!E || E.key !== turnKey(s, side) || !extra || extra.echo || extra.primed || !tacticSrc(extra.src)) return 0;
      return Math.min(ECHO_MAX, (E.srcs && E.srcs[extra.src]) || 0);
    };

    /* Whether a source may grant now. legacy: the rule's own test of the slot from before the grant system (an armed
     * or primed extra, a trigger that was itself an extra move, and the like), answered as it always was when the side
     * plays without the grants flag. With the flag: never a source triggered by a move made under itself (unless it is
     * a counted chain), never one marked duringExtra 'never' after a move under another grant, never past the ceiling.
     * The slot being taken is no longer a reason: the grant waits. */
    function grantBlocked(s, side, src, ctx, legacy) {
      if (!grantsOn(s, side)) return !!legacy;
      const P = GRANT_SOURCES[src] || {};
      const x = ctx && ctx.extra;
      if (x) {
        if (x.triggers === false) return true;
        if (P.duringExtra === 'never') return true;
        // selfChain 'classic': it sets itself off in the classic rules only (with the two actions each copy gives one
        // action each time it fires instead: the Relay Baton, the Side Drum).
        // The Echoing Order-Book (phase 5c): a tactic's own action may set it off again (the loop breaker still holds).
        if (x.src === src && !(P.selfChain === true || (P.selfChain === 'classic' && !twoOn(s, side))) &&
          !(P.origin === 'tactic' && s.mods && s.mods[side] && s.mods[side].echoingOrderBook)) return true;
      }
      if (!Engine.uncapped(side) && (grantLog(s, side).src[src] || 0) >= SOURCE_CEILING) return true;
      return ceilingHit(s, side);
    }
    /* Whether a banked free action (a step bought with steam, a banked step) may be taken now. legacy: its old test
     * (no extra move armed or primed). With the flag it may be taken while a grant waits: it moves a piece without
     * spending the grant, and the engine lets an armed grant left with no move lapse, as after any action. */
    function grantOpen(view, side, src, legacy) {
      if (!grantsOn(view, side)) return !!legacy;
      return !ceilingHit(view, side);
    }

    /* The grants a side holds this turn, armed first, then pending in order: { src, type, armed, primed, lock, oneStep,
     * noAttack, attackOnly, openTarget, noVolume, optional }. On a view it is what that side may know (the other side's
     * owner-only grants are not in its view: js/engine.js viewFor). */
    function pendingGrants(v, side) {
      const out = [];
      const ex = v && v.extra && v.extra[side];
      if (ex && (ex.armed || ex.primed)) out.push(Object.assign({}, ex, { armed: !!ex.armed, primed: !!ex.primed, pending: false }));
      const q = v && v.memo && v.memo[side] && v.memo[side].xQueue;
      // With the two actions a waiting grant is said as the kind it will be armed as (asTwo).
      if (q && q.key === turnKey(v, side)) for (const x of q.list || []) out.push(Object.assign({}, asTwo(v, side, x), { armed: false, pending: true }));
      return out;
    }
    const acted = (v, side) => ((v.movedThisTurn && v.movedThisTurn[side]) || []).length > 0 || (Engine.coordActs ? Engine.coordActs(v, side).length > 0 : false);
    const myTurn = (v, side) => v.phase === 'battle' && v.turn === side;

    /* ---------- Choosing among earned actions ----------
     * Take another first (U): with a grant armed and others pending, one of the pending is armed now and the armed one
     * waits at the head of the list. Decline all (Y): the armed grant and every pending one are passed up; the turn goes
     * on to the actions it has left, and passes otherwise. Neither takes an action. */
    defineAction({
      id: 'grantFirst', key: 'U', kind: 'free', held: m => !!(m && m[flagKey('grants')]),
      canUse: (v, side) => myTurn(v, side) && grantsOn(v, side) && !!(v.extra[side] && v.extra[side].armed) && pendingGrants(v, side).filter(x => x.pending).length > 0,
      targets: (v, side) => pendingGrants(v, side).filter(x => x.pending).map((x, i) => i),
      apply(s, side, i) {
        const q = s.memo[side].xQueue, cur = s.extra[side];
        if (!q || !cur || !q.list[i]) return false;
        const next = q.list[i];
        const rest = q.list.filter((_, j) => j !== i);
        const back = Object.assign({}, cur);
        delete back.armed;
        s.extra[side] = null;
        if (!Engine.armExtra(s, side, next)) { s.extra[side] = cur; return false; }
        s.memo[side].xQueue = { key: q.key, list: [back].concat(rest) };
        return { data: { kind: 'grantFirst', src: next.src, was: cur.src } };
      },
    });
    defineAction({
      id: 'declineAll', key: 'Y', kind: 'free', held: m => !!(m && m[flagKey('grants')]),
      endsGrants: true,
      canUse: (v, side) => myTurn(v, side) && grantsOn(v, side) && acted(v, side) && pendingGrants(v, side).some(x => x.armed || x.pending),
      targets: () => [null],
      apply(s, side) {
        const n = pendingGrants(s, side).filter(x => x.armed || x.pending).length;
        s.extra[side] = null;
        if (s.memo[side]) delete s.memo[side].xQueue;
        s.passTurn = side;
        return { data: { kind: 'declineAll', n } };
      },
    });

    /* Recon in place of an earned action. With the grants flag, a turn-using reconnaissance (the Prodding Rod, the Pilot’s
     * Sounding Lead) may be taken by a soldier an armed Act, Command or Recon grant allows, in place of that grant's
     * move; the turn then goes on to the grants still waiting (js/engine.js useAction), instead of passing. Without the
     * flag such actions are offered only with no extra move armed, as before. */
    const RECON_TYPES = { act: 1, command: 1, recon: 1, tactical: 1 };
    function reconInGrant(v, side, byId) {
      if (!grantsOn(v, side) || !myTurn(v, side) || (Engine.reconBarred && Engine.reconBarred(v, side))) return false;
      const ex = v.extra && v.extra[side];
      if (!ex || !ex.armed || !RECON_TYPES[ex.type || (GRANT_SOURCES[ex.src] || {}).type] || ex.attackOnly || ex.oneStep || ex.noAttack) return false;
      return byId == null ? true : Engine.lockAllows(v, side, ex.lock, byId);
    }
    H.reconInGrant = reconInGrant;

    H.blocked = grantBlocked;

    Object.assign(Engine, {
      XFLAGS, FLAG_PREFIX, flagKey, flagOn, flagsOf, defineFlag, grantsOn, standardFlags, experimentalOn,
      GRANT_TYPES, GRANT_SOURCES, defineGrant, ACTION_CEILING, GRANT_CEILING, SOURCE_CEILING,
      grantBlocked, grantOpen, pendingGrants, grantLog, reconInGrant,
      twoActionsOn: twoOn, actionKind: kindOf, maneuverSquares,
    });
    return Engine;
  };
});
