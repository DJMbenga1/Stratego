/* None of Us May Wake: the flagged revisions of the action economy (docs/ACTION_ECONOMY.md section 3).
 *
 * Each revision here changes one relic so that its power comes as an extra action instead of (or beside) a rank, and
 * is switched by a flag of its own (Engine.defineFlag; a side mod `xf_<id>`, set from run.flags). Without its flag a
 * relic plays exactly as before: the old rule reads the flag and stands aside only when it is on.
 *
 * The bank. A grant earned when it cannot be taken at once (on the other side's turn, or for a soldier that must wait)
 * is banked: s.memo[side].bank, a list of { src, type, by, lock, restrictions } the owner alone sees (js/engine.js
 * viewFor). Draw (J) arms one of them on the owner's turn; a banked grant lasts the fight, or until its soldier falls.
 *
 * Counting. Every revision counts its own uses in s.memo[side].rev[id] ({ fight, turn, key }): per fight and per turn
 * limits that copies raise (docs/STACKING.md), separate from the turn's ceiling of grants (js/grants.js). */
(function (root, factory) {
  const install = factory();
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.FD.Engine);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return function install(Engine) {
    if (Engine.REVISIONS) return Engine;
    const { INFO, defineRule, defineAction, defineFlag, defineGrant, opponent } = Engine;
    const C = (m, k) => Engine.copies(m, k);
    const on = (s, side, id, mod) => Engine.flagOn(s, side, id) && !!(s.mods[side] && s.mods[side][mod]);
    const turnKey = (s, side) => (s.moves && s.moves[side]) || 0;
    const myTurn = (v, side) => v.phase === 'battle' && v.turn === side;
    const mine = (v, side) => v.pieces.filter(p => p.owner === side && p.alive);
    const mover = p => !!(p && p.alive && !p.piled && INFO[p.type] && INFO[p.type].mover);
    const dist = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c);
    const beside = (s, at, side) => Engine.DIRS.map(([dr, dc]) => Engine.pieceAt(s, at.r + dr, at.c + dc)).filter(q => q && q.owner === side && q.alive);
    // A move made while the slot is taken, or under another extra move, is refused as the old single slot refused it,
    // unless the side plays with the grants flag (then the grant waits its turn on the pending list).
    const slotTaken = (s, side) => !!(s.extra[side] && (s.extra[side].armed || s.extra[side].primed));
    const blocked = (s, side, src, ctx) => Engine.grantBlocked(s, side, src, ctx, slotTaken(s, side) || !!(ctx && ctx.extra));
    /* The two actions (js/grants.js twoActions): no relic here is once a turn, none asks for a piece that has not moved
     * this turn; a relic that gave one action a turn a copy gives one for each copy each time it fires (perTurn). */
    const two = (s, side) => !!(Engine.twoActionsOn && Engine.twoActionsOn(s, side));
    const perTurn = (s, side, id, n) => !two(s, side) && count(s, side, id).turn >= n;
    const armEach = (s, side, fx, n, x) => { for (let i = 0, k = two(s, side) ? n : 1; i < k; i++) fx.arm(side, Object.assign({}, x)); };

    /* ---------- Counting ---------- */
    function count(s, side, id) {
      const r = (s.memo[side] && s.memo[side].rev && s.memo[side].rev[id]) || {};
      return { fight: r.fight || 0, turn: r.key === turnKey(s, side) ? r.turn || 0 : 0 };
    }
    function counted(s, side, id, fx) {
      const c = count(s, side, id);
      const rev = Object.assign({}, (s.memo[side] && s.memo[side].rev) || {}, { [id]: { fight: c.fight + 1, turn: c.turn + 1, key: turnKey(s, side) } });
      fx.memo(side, 'rev', rev, true);
    }

    const livingOf = (s, side) => s.pieces.filter(p => p.owner === side && p.alive).length;
    /* ---------- The bank ---------- */
    // A banked grant may last only to a turn of its side's (b.until: Empty Flesh's step, js/occult.js).
    /* The Field Service Pocket Book (phase 5c): a tactic's kept maneuver is read as a kept tactical action, its soldier's
     * move armed when drawn (the bank keeps what was written; each reader sees the book's reading). */
    const asBook = (v, side, b) => {
      if (!b.free || b.type !== 'step' || !Engine.bookTurns || !Engine.bookTurns(v, side, b)) return b;
      const out = Object.assign({}, b, { type: 'move', optional: true, standDown: true, book: true });
      delete out.free; delete out.to; delete out.toward;
      return out;
    };
    const bankOf = (v, side) => ((v.memo && v.memo[side] && v.memo[side].bank) || []).filter(b => { const p = Engine.byId(v, b.by); return p && p.alive && p.owner === side && (b.until == null || ((v.moves && v.moves[side]) || 0) <= b.until); })
      .map(b => asBook(v, side, b));
    const banked = (s, side, g) => bankOf(s, side).concat([g]);
    // Drawing a kept grant removes it, and with it any other of its group (one choice kept for two soldiers). A counted
    // entry (n copies of one kept action, as an ability held many times keeps them at the fight's start) gives up one;
    // a counted group (n choices, each for all its soldiers: the Clear Flame, the Whispering Dark) gives up one choice,
    // a copy from each of its entries. However many copies a side holds, the bank keeps one entry a soldier.
    const drop = (list, i) => {
      const b = list[i];
      if (!b) return list;
      const hit = (x, j) => j === i || (b.group && x.group === b.group);
      if (b.n > 1) return list.flatMap((x, j) => !hit(x, j) ? [x] : (x.n || 1) > 1 ? [Object.assign({}, x, { n: x.n - 1 })] : []);
      return list.filter((x, j) => !hit(x, j));
    };
    const bankExtra = b => {
      const x = Object.assign({}, b, { lock: { only: b.by } });
      delete x.by; delete x.group; delete x.n;
      return x;
    };
    // Draw (J): arm a banked grant. It is a free action; the grant it arms is then the turn's extra move.
    /* Draw (J): take a banked grant. A banked Step marked free is taken at once, as the free steps are (a shift: no
     * move of the turn's). Any other is an extra move: before the turn's first move it primes, and is armed after that
     * move (in the classic rules a turn's one move would otherwise be spent on it); after a move it is armed at once. */
    const firstOfTurn = (v, side) => !(v.movedThisTurn[side] || []).length && !(Engine.coordActs && Engine.coordActs(v, side).length);
    // A kept step may name its square (b.to: the Mourning Band’s) or a place to close on (b.toward: the Gnawed
    // Whistle's); the step is then only to that square, or to one nearer the place.
    const near = (a, at) => Math.abs(a.r - at[0]) + Math.abs(a.c - at[1]);
    // seen (optional, one listing's): the squares each soldier may step to, made once however many kept steps it holds.
    const stepsOf = (v, b, seen) => {
      const p = Engine.byId(v, b.by);
      if (!p || !p.alive || Engine.bound(v, p) || (Engine.rootedHolds && Engine.rootedHolds(v, p))) return [];
      if (b.to || b.toward) return stepsTo(v, p, seen).filter(t => (!b.to || (t.r === b.to[0] && t.c === b.to[1])) && (!b.toward || near(t, b.toward) < near(p, b.toward)));
      return stepsTo(v, p, seen);
    };
    const stepsTo = (v, p, seen) => {
      if (seen && seen.has(p.id)) return seen.get(p.id);
      // The two actions (js/grants.js): a kept step is a kept maneuver, the piece's own moves that do not attack (a runner
      // runs). A trap keeps its one square.
      if (p.type !== 'mine' && Engine.twoActionsOn && Engine.twoActionsOn(v, p.owner)) {
        const out = Engine.maneuverSquares(v, p).map(m => ({ r: m.r, c: m.c }));
        if (seen) seen.set(p.id, out);
        return out;
      }
      // The soldier's own moves, made once (not once a square) and only if an empty square asks for them.
      let mv = null;
      const steps = () => mv || (mv = Engine.movesFor(Object.assign({}, v, { extra: { player: null, enemy: null } }), p));
      // A trap's kept step honours the Volume's guard (a flagged rule of the Watch's, js/engine.js guardPost).
      const out = Engine.guardPost(v, p, Engine.DIRS.map(([dr, dc]) => ({ r: p.r + dr, c: p.c + dc }))
        .filter(t => Engine.inBounds(v, t.r, t.c) && !Engine.isLake(v, t.r, t.c) && !Engine.pieceAt(v, t.r, t.c) &&
          (p.type === 'mine' || steps().some(m => m.r === t.r && m.c === t.c && !m.attack))));
      if (seen) seen.set(p.id, out);
      return out;
    };
    /* A kept Recon (js/expansions.js): its soldier compares itself, as a probe does, with a hidden horror beside it.
     * A kept Swap: its soldier trades squares with a friend beside it, both seen to move. Both are free (no move of the
     * turn's), on the owner's turn. */
    const reconTargets = (v, b) => {
      const p = Engine.byId(v, b.by);
      if (!p || !p.alive || p.r == null || p.r < 0 || (p.borrowed && !p.revealed)) return [];
      // A Recon the Unblinking kept (js/occult.js) is for a different horror than the one that earned it (b.not).
      // The Borrowed Eye's two (js/rites.js) bar each other's horror: b.not may be a list.
      const not = [].concat(b.not == null ? [] : b.not);
      return Engine.DIRS.map(([dr, dc]) => Engine.pieceAt(v, p.r + dr, p.c + dc)).filter(q => q && q.alive && q.owner !== p.owner && !q.revealed && not.indexOf(q.id) < 0);
    };
    const swapTargets = (v, b) => {
      const p = Engine.byId(v, b.by);
      if (!p || !p.alive || p.r == null || p.r < 0 || p.piled || !INFO[p.type].mover) return [];
      return Engine.DIRS.map(([dr, dc]) => Engine.pieceAt(v, p.r + dr, p.c + dc))
        .filter(q => q && q.alive && q.owner === p.owner && !q.piled && INFO[q.type] && INFO[q.type].mover && Engine.swapStep(v, p, q) && Engine.swapStep(v, q, p));
    };
    // A kept look is refused while a relic shuts every look (the Inkless Contract: Engine.reconBarred).
    const drawable = (v, side, b, seen) => b.type === 'recon' ? !(Engine.reconBarred && Engine.reconBarred(v, side)) && reconTargets(v, b).length > 0 : b.type === 'swap' ? swapTargets(v, b).length > 0 :
      b.free ? stepsOf(v, b, seen).length > 0 : !slotTaken(v, side) && (firstOfTurn(v, side) || !Engine.armRefusal(v, side, bankExtra(b)));
    defineAction({
      id: 'drawBanked', key: 'J', kind: 'free', held: m => !!(m && (m.keptLooks || Object.keys(m).some(k => k.indexOf('xf_') === 0 && m[k] && !(Engine.XFLAGS[k.slice(3)] || {}).standard))),
      canUse: (v, side) => { const seen = new Map(); return myTurn(v, side) && Engine.grantOpen(v, side, 'bank', true) && bankOf(v, side).some(b => drawable(v, side, b, seen)); },
      targets(v, side) {
        const out = [], seen = new Map();
        bankOf(v, side).forEach((b, i) => {
          if (!drawable(v, side, b, seen)) return;
          if (b.type === 'recon') for (const q of reconTargets(v, b)) out.push({ i, by: b.by, src: b.src, r: q.r, c: q.c, at: q.id });
          else if (b.type === 'swap') for (const q of swapTargets(v, b)) out.push({ i, by: b.by, src: b.src, r: q.r, c: q.c, with: q.id });
          else if (b.free) for (const t of stepsOf(v, b, seen)) out.push({ i, by: b.by, src: b.src, r: t.r, c: t.c });
          else { const p = Engine.byId(v, b.by); out.push({ i, by: b.by, src: b.src, r: p.r, c: p.c }); }
        });
        return out;
      },
      apply(s, side, t, fx) {
        const list = bankOf(s, side), b = list[t.i];
        if (!b || b.by !== t.by) return false;
        if (b.type === 'recon') {
          const p = Engine.byId(s, b.by), q = Engine.byId(s, t.at);
          if (!q || !reconTargets(s, b).some(x => x.id === q.id)) return false;
          const fresh = Engine.firstLook ? Engine.firstLook(s, side, q) : false;
          const answer = Engine.compareWith(s, side, p, q, fx);
          let rest = drop(list, t.i);
          // A Recon of the Borrowed Eye's (b.eye) bars its horror to the other of its pair.
          if (b.eye) rest = rest.map(x => x.eye === b.eye ? Object.assign({}, x, { not: [].concat(x.not == null ? [] : x.not, q.id) }) : x);
          fx.memo(side, 'bank', rest);
          const more = Engine.afterRecon ? Engine.afterRecon(s, side, p, fx, rest, q, fresh && b.src !== 'unblinking') : null;
          return [{ ids: [p.id, q.id], data: { kind: 'recon', src: b.src, answer }, seen: 'all' }].concat(more || []);
        }
        if (b.type === 'swap') {
          const p = Engine.byId(s, b.by), q = Engine.byId(s, t.with);
          if (!q || !swapTargets(s, b).some(x => x.id === q.id)) return false;
          const broken = [[p, q], [q, p]].filter(([a, c]) => Engine.stepFaceBreaks(s, a, { pieceId: a.id, r: c.r, c: c.c, attack: null })).map(([a]) => a.id);
          for (const a of [p, q]) { a.lastFrom = [a.r, a.c]; a.moved = true; a.steps = (a.steps || 0) + 1; a.far = Math.max(a.far || 0, 1); }
          fx.swap(p.id, q.id);
          for (const id of broken) fx.unmask(id, 'move');
          fx.memo(side, 'bank', drop(list, t.i));
          return { ids: [p.id, q.id], data: { kind: 'swap', src: b.src } };
        }
        if (b.free) fx.shift(b.by, t.r, t.c, 'bank');
        else if (firstOfTurn(s, side)) s.extra[side] = { primed: true, src: b.src, type: b.type, after: bankExtra(b) };
        else if (!Engine.armExtra(s, side, bankExtra(b))) return false;
        fx.memo(side, 'bank', drop(list, t.i));
        return { ids: [b.by], data: { kind: 'draw', src: b.src, type: b.type }, seen: 'owner' };
      },
    });
    defineGrant('bank', { type: 'act', origin: 'rule', what: 'a piece holding a banked action', banked: true });

    const REVISIONS = {};
    function revision(id, f) {
      defineFlag(id, Object.assign({ group: 'relic' }, f));
      REVISIONS[id] = f;
    }

    /* ---------- 1. The Hobnailed Boots ----------
     * Was: one more Forward! a fight, and Forward!'s second move may go to the same piece after a step. Now: the extra
     * Forward! stays (Forward! keeps its lock: a different soldier); and twice a fight a copy, before a turn's first
     * move, March (an action) primes it: if that move is not an attack, the same soldier moves again at once, no
     * attack (js/engine.js applyMove reads primed.same). */
    revision('forcedMarch', { relic: 'forced_march', name: 'The Hobnailed Boots: march on',
      text: 'One more Forward! a fight. Twice a fight, before your turn’s first move, you may call a march: if that move does not attack, the same piece gets another maneuver. Each copy adds two marches.' });
    defineGrant('forcedMarch', { type: 'move', origin: 'relic', what: 'the piece that moved first' });
    defineAction({
      id: 'forcedMarch', key: 'Q', kind: 'free', held: m => !!(m && m.forcedMarch && m.xf_forcedMarch),
      canUse: (v, side) => !!v.mods[side].xf_forcedMarch && !!v.mods[side].forcedMarch && myTurn(v, side) && !slotTaken(v, side) && !(v.movedThisTurn[side] || []).length && Engine.grantOpen(v, side, 'forcedMarch', true) &&
        count(v, side, 'forcedMarch').fight < 2 * C(v.mods[side], 'forcedMarch'),
      targets: () => [null],
      apply(s, side, t, fx) {
        s.extra[side] = { primed: true, same: true, src: 'forcedMarch', type: 'move' };
        counted(s, side, 'forcedMarch', fx);
        return { data: { kind: 'march' } };
      },
    });

    /* ---------- 2. Chain of Command ----------
     * Was: a kill by attack arms a move by a soldier that has not moved, against a revealed horror only. Now: a Strike:
     * another soldier, revealed or not, must attack a revealed horror (never the Volume). js/rules.js chainExtra reads
     * the flag. */
    revision('chainCommand', { relic: 'chain_of_command', name: 'Chain of Command: a strike',
      text: 'Three times a fight, when one of your pieces destroys a horror by attacking, a piece of yours gets a tactical action. Each copy adds three.' });

    /* ---------- 3. The Black Powder ----------
     * Was: after an assassination, assassins beside the assassin fight higher on their next attack. Now: one of them
     * may strike at once; copies times the Silver Dagger's copies a fight. */
    revision('blackPowder', { relic: 'black_powder', name: 'The Black Powder: a second blade',
      text: 'When your striking 1 destroys a horror above rank 1, another 1 of yours beside it gets a tactical action. Once a fight for each copy (times the Silver Dagger’s copies).' });
    defineGrant('blackPowder', { type: 'strike', origin: 'relic', what: 'a 1 beside the striking 1' });
    defineRule({
      id: 'xBlackPowder', mod: 'xf_blackPowder',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, m = s.mods[side];
        if (ctx.side !== side || !m.blackPowder || p.type !== 'assassin' || ctx.attackResult !== 'attacker' || !(INFO[ctx.defeated] && INFO[ctx.defeated].rank > 1) || !p.alive) return;
        if (blocked(s, side, 'blackPowder', ctx) || count(s, side, 'blackPowder').fight >= C(m, 'blackPowder') * C(m, 'assassinKillsCaptain')) return;
        const friends = beside(s, p, side).filter(q => q.type === 'assassin').map(q => q.id);
        if (!friends.length) return;
        fx.arm(side, { lock: { among: friends }, attackOnly: true, src: 'blackPowder', type: 'strike', ownerOnly: true, standDown: true, optional: true });
        counted(s, side, 'blackPowder', fx);
        return { ids: [p.id], data: { kind: 'strike' } };
      } },
    });

    /* ---------- 4. Blood Up ----------
     * Was: the winner of an attack fights higher on its next attack this turn (one ledger a side: another soldier's
     * attack wiped it). Now the bonus is the soldier's own (fixed for everyone, js/rules.js) and, once a turn a copy,
     * the winner may strike again at once if a horror stands beside it. */
    revision('bayonet', { relic: 'blood_on_bayonet', name: 'Blood Up: strike again',
      text: 'A piece that wins an attack fights one rank higher in its next attack this turn, and gets another tactical action if a horror stands beside it. Each copy adds one rank.' });
    defineGrant('bayonet', { type: 'strike', origin: 'tactic', what: 'the piece that won' });
    defineRule({
      id: 'xBayonet', mod: 'xf_bayonet',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, m = s.mods[side];
        if (ctx.side !== side || !m.bloodOnBayonet || ctx.attackResult !== 'attacker' || !p.alive || blocked(s, side, 'bayonet', ctx)) return;
        if (perTurn(s, side, 'bayonet', C(m, 'bloodOnBayonet'))) return;
        if (!beside(s, p, opponent(side)).length) return;
        fx.arm(side, { lock: { only: p.id }, attackOnly: true, src: 'bayonet', type: 'strike', standDown: true, optional: true });
        counted(s, side, 'bayonet', fx);
        return { ids: [p.id], data: { kind: 'strike' } };
      } },
    });

    /* ---------- 5. Whistle Up ----------
     * Was: every third attack won gave back a spent Forward! (the Grand Army's alone). Now, for any expedition: every
     * third attack won gives one soldier that has not moved this turn an action at once (a move or an attack). It still
     * gives back a spent Forward! when there is one. */
    revision('generalsWhistle', { relic: 'generals_whistle', name: 'Whistle Up: a sounded order',
      text: 'Every third attack you win gives back a spent Forward!, and another piece of yours gets a tactical action. Each copy gives one more.' });
    defineRule({
      id: 'xWhistle', mod: 'xf_generalsWhistle',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, m = s.mods[side];
        if (ctx.side !== side || !m.generalsWhistle || ctx.attackResult !== 'attacker') return;
        const led = (s.memo[side] && s.memo[side].catalogBattle) || {};
        if (!led.attacks || led.attacks % 3 !== 0 || led.whistled === led.attacks || blocked(s, side, 'generalsWhistle', ctx)) return;
        fx.memo(side, 'catalogBattle', Object.assign({}, led, { whistled: led.attacks }));
        // Each order needs a soldier that has not moved this turn: past the side's living pieces nothing more could happen.
        for (let i = 0, k = Math.min(C(m, 'generalsWhistle'), livingOf(s, side)); i < k; i++)
          fx.arm(side, { lock: { not: two(s, side) ? [p.id] : [...new Set((s.movedThisTurn[side] || []).concat([p.id]))] }, src: 'generalsWhistle', type: 'act', standDown: true, optional: true });
        return { ids: [p.id], data: { kind: 'order' } };
      } },
    });

    /* ---------- 6. Through the Breach ----------
     * Was: a trap cleared arms a move by a soldier beside the one that cleared it. Now an Advance: that soldier moves,
     * then may attack. */
    revision('theOpening', { relic: 'the_opening', name: 'Through the Breach: through the breach',
      text: 'When one of your pieces clears a trap, a piece beside it gets a maneuver, then a tactical action. Once a fight for each copy.' });

    /* ---------- 7. Cross-Reference ----------
     * Was: every fourth horror revealed in combat banked a Forward!-like second move (taken before the turn's first).
     * Now: every third different horror identified (revealed by any means, or narrowed to one kind by what you know)
     * gives an action: Consult (X) at any point of your turn arms one move or attack by a soldier that has not moved. */
    revision('redCatalogue', { relic: 'red_catalogue', name: 'Cross-Reference: entries taken',
      text: 'Every third different horror you identify (seen, or narrowed to one kind by what you know) is an entry: at any point of your turn, spend one and a piece of yours gets a tactical action. Each copy adds one action an entry.' });
    const identified = (s, side, q) => (q.revealed && q.seen !== 'start') || (!q.revealed && (() => {
      const out = (s.facts && s.facts[side] && s.facts[side][q.id]) || [];
      return Engine.TYPES.filter(t => out.indexOf(t) < 0).length === 1;
    })());
    defineRule({
      id: 'xRedCatalogue', mod: 'xf_redCatalogue',
      on: { turnEnd(s, ctx, side, fx) { return readCatalogue(s, side, fx); }, afterMove(s, ctx, side, fx) { return readCatalogue(s, side, fx); } },
    });
    function readCatalogue(s, side, fx) {
      if (!s.mods[side].redCatalogue || s.phase !== 'battle') return;
      const old = s.memo[side].xCatalogue || { ids: [], owed: 0 };
      const fresh = s.pieces.filter(q => q.owner === opponent(side) && INFO[q.type] && INFO[q.type].mover && old.ids.indexOf(q.id) < 0 && identified(s, side, q)).map(q => q.id);
      if (!fresh.length) return;
      const ids = old.ids.concat(fresh);
      const entries = Math.floor(ids.length / 3) - Math.floor(old.ids.length / 3);
      fx.memo(side, 'xCatalogue', { ids, owed: old.owed + entries * C(s.mods[side], 'redCatalogue') });
      return entries ? { ids: [], data: { kind: 'entry', n: entries }, seen: 'owner' } : undefined;
    }

    /* ---------- 8. Mob ----------
     * Was: an attacker fought one rank higher against a horror with three or more of your pieces around it. Now: when
     * such a horror is destroyed, another of the soldiers around it may attack at once. Once a turn a copy. */
    revision('killingField', { relic: 'killing_field', name: 'Mob: closing in',
      text: 'When you destroy a horror with three or more of your pieces around it (the attacker counts), another of those pieces gets a tactical action. Each copy adds one.' });
    defineGrant('killingField', { type: 'strike', origin: 'tactic', what: 'a piece around the fallen horror' });
    defineRule({
      id: 'xKillingField', mod: 'xf_killingField',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, m = s.mods[side];
        if (ctx.side !== side || !m.killingField || ctx.attackResult !== 'attacker' || !p.alive || ctx.defeated === 'mine' || blocked(s, side, 'killingField', ctx)) return;
        if (perTurn(s, side, 'killingField', C(m, 'killingField'))) return;
        const friends = beside(s, p, side).filter(q => mover(q));
        if (beside(s, p, side).length + 1 < 3 || !friends.length) return;
        armEach(s, side, fx, C(m, 'killingField'), { lock: { among: friends.map(q => q.id) }, attackOnly: true, src: 'killingField', type: 'strike', ownerOnly: true, standDown: true, optional: true });
        counted(s, side, 'killingField', fx);
        return { ids: [p.id], data: { kind: 'strike' } };
      } },
    });

    /* ---------- 9. Column ----------
     * Was: an attacker with a friend directly behind it fought one rank higher. Now: when such an attack wins, the
     * friend behind may follow: one move, no attack. Once a turn a copy. */
    revision('spearhead', { relic: 'spearhead', name: 'Column: the column follows',
      text: 'When one of your pieces wins an attack with a piece of yours directly behind it, that piece gets a maneuver to follow. Each copy adds one.' });
    defineGrant('spearhead', { type: 'move', origin: 'tactic', what: 'the piece behind the attacker' });
    defineRule({
      id: 'xSpearhead', mod: 'xf_spearhead',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, m = s.mods[side];
        if (ctx.side !== side || !m.spearhead || ctx.attackResult !== 'attacker' || !p.alive || !ctx.from || blocked(s, side, 'spearhead', ctx)) return;
        if (perTurn(s, side, 'spearhead', C(m, 'spearhead'))) return;
        const [r, c] = ctx.from, dr = Math.sign(p.r - r), dc = Math.sign(p.c - c);
        if (dr && dc) return;
        const q = Engine.pieceAt(s, r - dr, c - dc);
        if (!q || q.owner !== side || !mover(q)) return;
        armEach(s, side, fx, C(m, 'spearhead'), { lock: { only: q.id }, noAttack: true, src: 'spearhead', type: 'move', ownerOnly: true, standDown: true, optional: true });
        counted(s, side, 'spearhead', fx);
        return { ids: [q.id], data: { kind: 'follow' } };
      } },
    });

    /* ---------- 10. Bodyguard ----------
     * Was: ranks 1-3 beside a friendly 6 or 7 revealed in combat fought one rank higher. Now: a rank 1-3 that moves
     * away from such an officer without attacking may take one more step. Once a turn a copy. */
    revision('officersGuard', { relic: 'officers_guard', name: 'Bodyguard: sent forward',
      text: 'When one of your ranks 1–3 makes a move that does not attack from beside a 6 or 7 of yours revealed by an attack, it gets another maneuver. Each copy adds one.' });
    defineGrant('officersGuard', { type: 'step', origin: 'tactic', what: 'the rank 1–3 that moved' });
    defineRule({
      id: 'xOfficersGuard', mod: 'xf_officersGuard',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, m = s.mods[side];
        if (ctx.side !== side || !m.officersGuard || ctx.attack || !mover(p) || !Engine.rankNamed(s, side, INFO[p.type].rank, 1, 3, 'officersGuard') || !ctx.from || blocked(s, side, 'officersGuard', ctx)) return;
        if (perTurn(s, side, 'officersGuard', C(m, 'officersGuard'))) return;
        const from = { r: ctx.from[0], c: ctx.from[1] };
        if (!beside(s, from, side).some(q => q.revealed && q.seen === 'fight' && Engine.rankNamed(s, side, INFO[q.type].rank, 6, 7, 'officersGuard'))) return;
        armEach(s, side, fx, C(m, 'officersGuard'), { lock: { only: p.id }, oneStep: true, noAttack: true, src: 'officersGuard', type: 'step', standDown: true, optional: true });
        counted(s, side, 'officersGuard', fx);
        return { ids: [p.id], data: { kind: 'step' } };
      } },
    });

    /* ---------- 11. Shoulder to Shoulder ----------
     * Was: a rank 4 with two friendly rank 4s revealed in combat beside it fought one rank higher. Now: when a rank 4
     * wins an attack, another rank 4 within two squares may move or attack at once. Once a turn a copy. */
    revision('fourthRegiment', { relic: 'fourth_regiment', name: 'Shoulder to Shoulder: the regiment answers',
      text: 'When one of your rank 4s wins an attack, another rank 4 within two squares gets a tactical action. Each copy adds one.' });
    defineGrant('fourthRegiment', { type: 'act', origin: 'tactic', what: 'another rank 4 within two squares' });
    defineRule({
      id: 'xFourthRegiment', mod: 'xf_fourthRegiment',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, m = s.mods[side];
        if (ctx.side !== side || !m.fourthRegiment || ctx.attackResult !== 'attacker' || !p.alive || !Engine.rankNamed(s, side, INFO[p.type].rank, 4, 4, 'fourthRegiment') || blocked(s, side, 'fourthRegiment', ctx)) return;
        if (perTurn(s, side, 'fourthRegiment', C(m, 'fourthRegiment'))) return;
        const near = mine(s, side).filter(q => q.id !== p.id && mover(q) && Engine.rankNamed(s, side, INFO[q.type].rank, 4, 4, 'fourthRegiment') && dist(p, q) <= 2).map(q => q.id);
        if (!near.length) return;
        armEach(s, side, fx, C(m, 'fourthRegiment'), { lock: { among: near }, src: 'fourthRegiment', type: 'act', ownerOnly: true, standDown: true, optional: true });
        counted(s, side, 'fourthRegiment', fx);
        return { ids: [p.id], data: { kind: 'answer' } };
      } },
    });

    /* ---------- 12. Close the Ranks ----------
     * Was: when your mover fell, the nearest friendly mover fought higher on its next attack. Now: it banks a Strike
     * (taken with Draw on your turn). A soldier holds at most one banked Will a copy. */
    revision('lastWill', { relic: 'last_will', name: 'Close the Ranks: an errand for the fallen',
      text: 'When one of your pieces falls, the nearest piece of yours keeps a tactical action for later. It holds one for each copy.' });
    defineGrant('lastWill', { type: 'strike', origin: 'tactic', what: 'the piece nearest the fallen', banked: true });
    defineRule({
      id: 'xLastWill', mod: 'xf_lastWill',
      on: { killed(s, ctx, side, fx) {
        const p = ctx.piece, m = s.mods[side];
        if (!m.lastWill || s.phase !== 'battle' || !p || p.owner !== side || !INFO[p.type].mover || ctx.cause === 'hymn') return;
        const q = s.pieces.filter(x => x.owner === side && mover(x) && x.id !== p.id).sort((a, b) => dist(a, p) - dist(b, p) || (a.id < b.id ? -1 : 1))[0];
        if (!q || bankOf(s, side).filter(b => b.src === 'lastWill' && b.by === q.id).length >= C(m, 'lastWill')) return;
        fx.memo(side, 'bank', banked(s, side, { src: 'lastWill', type: 'strike', by: q.id, attackOnly: true, optional: true, standDown: true }));
        return { ids: [q.id], data: { kind: 'bank' }, seen: 'owner' };
      } },
    });

    /* ---------- 13. Second Muster ----------
     * Was: the neighbour chosen when the first fresh reserve arrives fights higher on its next attack. Now it banks one
     * Strike a copy (taken with Draw). js/rules.js's secondMuster action reads the flag. */
    revision('secondMuster', { relic: 'second_muster', name: 'Second Muster: the new arrivals fall in',
      text: 'When your first fresh reserve arrives each fight, choose a piece of yours beside it before another of yours falls. It keeps a tactical action for later. Each copy adds one.' });
    defineGrant('secondMuster', { type: 'strike', origin: 'tactic', what: 'the piece chosen beside the reserve', banked: true });

    /* ---------- 14. The Broken Spring ----------
     * Was: instead of an engine's full-steam roll-on, one steam went to another engine (the roll-on was lost). Now the
     * transfer leaves the roll-on armed; once a roll. js/rules.js's brokenSpring action reads the flag. */
    revision('brokenSpring', { relic: 'broken_spring', name: 'The Broken Spring: a shared boiler',
      text: 'When an engine rolls on at full steam, it may also pass one steam to another engine of yours within two squares, and still roll on. Each copy adds a square of reach.' });

    /* ---------- 15. The Watchman's Chalk ----------
     * Was: the first friendly mover to enter a cleared trap's marked square fought higher on its next attack. Now it may
     * attack at once on entering (on your turn), or banks the attack (when it entered on the other side's). */
    revision('watchChalk', { relic: 'watchmans_chalk', name: 'Chalk Mark: the marked door',
      text: 'When a horror clears one of your traps, its square is marked until another of your pieces falls. The first piece of yours to enter it gets a tactical action at once (kept for later, J, if it entered on the horrors’ turn). Each copy adds one.' });
    defineGrant('watchChalk', { type: 'strike', origin: 'tactic', what: 'the piece on the chalk mark' });

    /* ---------- 16. Read Them All ----------
     * Was: while every surviving horror mover was revealed in combat, your pieces fought one rank higher. Now: while
     * every surviving horror mover is identified (seen, or narrowed to one kind by what you know), the first move of
     * each of your turns is followed by a move, no attack, by another soldier. Each copy adds one. */
    revision('perfectReading', { relic: 'perfect_reading', name: 'Read Them All: the board laid bare',
      text: 'While every surviving horror that moves is identified (seen, or narrowed to one kind by what you know), the first move of each of your turns is followed by a move, no attack, by another piece. Each copy adds one.' });
    defineGrant('perfectReading', { type: 'move', origin: 'tactic', what: 'another piece', duringExtra: 'never' });
    const allRead = (s, side) => {
      const left = s.pieces.filter(q => q.owner === opponent(side) && q.alive && INFO[q.type] && INFO[q.type].mover);
      return left.length > 0 && left.every(q => identified(s, side, q));
    };
    defineRule({
      id: 'xPerfectReading', mod: 'xf_perfectReading',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, m = s.mods[side];
        if (ctx.side !== side || !m.perfectReading || ctx.extra || (s.movedThisTurn[side] || []).length !== 1 || !allRead(s, side) || blocked(s, side, 'perfectReading', ctx)) return;
        // Each move is by a soldier that has not moved this turn: past the side's living pieces nothing more could happen.
        for (let i = 0, k = Math.min(C(m, 'perfectReading'), livingOf(s, side)); i < k; i++)
          fx.arm(side, { lock: two(s, side) && p ? { not: [p.id] } : 'different', noAttack: true, src: 'perfectReading', type: 'move', standDown: true, optional: true });
        return { ids: p && p.alive ? [p.id] : [], data: { kind: 'move' } };
      } },
    });

    /* ---------- 17. The Cape Hunt’s Game Book and 18. The Unmarked Casualty Return (silver at the end of a fight, js/run.js) ---------- */
    revision('grandHunt', { relic: 'grand_hunt', name: 'The Cape Hunt’s Game Book: the quarry taken',
      text: 'Win a fight by taking their book or meeting its objective and earn 18 silver (each copy adds 18). Wiping out every horror earns nothing more.' });
    revision('perfectExpedition', { relic: 'perfect_expedition', name: 'The Unmarked Casualty Return: few graves',
      text: 'Win a fight losing at most one piece and earn 12 silver; losing none, 18 (each copy adds as much again).' });
    const huntPays = reason => reason === 'banner' || reason === 'breach' || reason === 'rout';

    /* ---------- The expeditions' prototypes (docs/ACTION_ECONOMY.md section 6) ----------
     * One action engine for each expedition, each by its own road, each behind its own flag (group 'faction'). */
    const proto = (id, f) => defineFlag(id, Object.assign({ group: 'faction' }, f));
    const bankStep = (s, side, by, src, fx) => fx.memo(side, 'bank', banked(s, side, { src, type: 'step', by, free: true }));

    // The Grand Army: Steel's draw-back is a withdrawal in good order (the attacker may step one square at once), and
    // Press the Advantage: when Forward!'s second move wins an attack, the soldier that made the first may strike.
    proto('steelStep', { name: 'Steel: an orderly withdrawal', party: 'grandarmy',
      text: 'When Steel draws your attacker back from a loss, it gets a maneuver.' });
    defineGrant('steelStep', { type: 'step', origin: 'signature', what: 'the steeled attacker that drew back' });
    proto('pressAdvantage', { name: 'Press the Advantage', party: 'grandarmy',
      text: 'When the second move of a Forward! wins an attack, the piece that made the first move gets a tactical action.' });
    defineGrant('pressAdvantage', { type: 'strike', origin: 'doctrine', what: 'the piece that made the Forward!’s first move' });
    defineRule({
      id: 'xGrandArmy', always: true,
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (ctx.side !== side || !p) return;
        if (Engine.flagOn(s, side, 'steelStep') && ctx.attackResult === 'withdrew' && p.alive && s.memo[side] && s.memo[side].steel && s.memo[side].steel.rescued === p.id &&
            !Engine.grantBlocked(s, side, 'steelStep', ctx, slotTaken(s, side))) {
          fx.memo(side, 'steel', { armed: false });
          fx.arm(side, { lock: { only: p.id }, oneStep: true, noAttack: true, src: 'steelStep', type: 'step', standDown: true, optional: true });
          return { ids: [p.id], data: { kind: 'steelStep' } };
        }
        if (Engine.flagOn(s, side, 'pressAdvantage') && ctx.extra && ctx.extra.src === 'forward' && ctx.attackResult === 'attacker' &&
            !Engine.grantBlocked(s, side, 'pressAdvantage', { extra: null }, slotTaken(s, side))) {
          const first = Engine.byId(s, (s.movedThisTurn[side] || [])[0]);
          if (!first || !first.alive || first.id === p.id) return;
          fx.arm(side, { lock: { only: first.id }, attackOnly: true, src: 'pressAdvantage', type: 'strike', standDown: true, optional: true });
          return { ids: [first.id], data: { kind: 'press' } };
        }
      } },
    });

    // The Dig: Open Passage: the 3 that knocks down shelving keeps a free step for later (through what it opened).
    proto('openPassage', { name: 'Open Passage', party: 'dig',
      text: 'When a 3 knocks down shelving, water or rock, it keeps a maneuver for later in the fight.' });
    defineGrant('openPassage', { type: 'step', origin: 'signature', what: 'the 3 that dug', banked: true });
    // The Burglars: the Jemmy's peeker keeps a free step (in and out), and Clean Getaway: a 1 that wins an attack may
    // step one square at once, without attacking, once a turn.
    proto('jemmyStep', { name: 'The Jemmy: in and out', party: 'burglars',
      text: 'The piece that picks a lock with the Jemmy keeps a maneuver for later in the fight.' });
    defineGrant('jemmyStep', { type: 'step', origin: 'signature', what: 'the piece that used the Jemmy', banked: true });
    proto('cleanGetaway', { name: 'Clean Getaway', party: 'burglars',
      text: 'Once a turn, when one of your 1s wins an attack, it gets a maneuver.' });
    defineGrant('cleanGetaway', { type: 'step', origin: 'doctrine', what: 'the 1 that won' });
    // The Order: Death Is a Door: a piece the Raise stands up keeps a free step.
    proto('deathDoor', { name: 'Death Is a Door', party: 'order',
      text: 'A piece you Raise keeps a maneuver for later in the fight.' });
    defineGrant('deathDoor', { type: 'step', origin: 'doctrine', what: 'the piece that rose', banked: true });
    // The Kennel: The Chase: when a dog wins an attack, another dog within two squares may run to it (a move, no attack).
    proto('theChase', { name: 'The Chase', party: 'kennel',
      text: 'Once a turn, when one of your dogs wins an attack, another dog within two squares gets a maneuver.' });
    defineGrant('theChase', { type: 'move', origin: 'doctrine', what: 'another dog within two squares' });
    // The Works: Overdrive: once a fight, an engine at full steam vents it: after your next move it moves or attacks.
    proto('overdrive', { name: 'Overdrive', party: 'works',
      text: 'Once a fight, before your turn’s first move, an engine at full steam may vent it all: after that move, the engine gets another tactical action.' });
    defineGrant('overdrive', { type: 'act', origin: 'doctrine', what: 'the engine that vented' });
    // The Watch: Sound the Alarm: a horror destroyed by a trap or the wire gives the nearest soldier a kept attack (three
    // a fight); Recover the Line: every third such kill returns one salvage part (two a fight).
    proto('soundAlarm', { name: 'Sound the Alarm', party: 'watch',
      text: 'When a trap or the wire destroys a horror, the piece nearest it keeps a tactical action for later in the fight. Three a fight.' });
    defineGrant('soundAlarm', { type: 'strike', origin: 'doctrine', what: 'the piece nearest the trap’s kill', banked: true });
    proto('recoverLine', { name: 'Recover the Line', party: 'watch',
      text: 'Every third horror your traps or wire destroy returns one salvage part for a portable trap. Two a fight.' });
    defineRule({
      id: 'xExpeditions', always: true, each: 'piece',
      on: {
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover;
          if (ctx.side !== side || !p || !p.alive || ctx.attackResult !== 'attacker') return;
          if (Engine.flagOn(s, side, 'cleanGetaway') && INFO[p.type].rank === 1 && count(s, side, 'cleanGetaway').turn < 1 && !blocked(s, side, 'cleanGetaway', ctx)) {
            fx.arm(side, { lock: { only: p.id }, oneStep: true, noAttack: true, src: 'cleanGetaway', type: 'step', standDown: true, optional: true });
            counted(s, side, 'cleanGetaway', fx);
            return { ids: [p.id], data: { kind: 'getaway' } };
          }
          const pack = s.mods[side].pack || [];
          if (Engine.flagOn(s, side, 'theChase') && pack.indexOf(p.type) >= 0 && count(s, side, 'theChase').turn < 1 && !blocked(s, side, 'theChase', ctx)) {
            const dogs = mine(s, side).filter(q => q.id !== p.id && pack.indexOf(q.type) >= 0 && mover(q) && dist(p, q) <= 2).map(q => q.id);
            if (!dogs.length) return;
            fx.arm(side, { lock: { among: dogs }, noAttack: true, src: 'theChase', type: 'move', ownerOnly: true, standDown: true, optional: true });
            counted(s, side, 'theChase', fx);
            return { ids: [p.id], data: { kind: 'chase' } };
          }
        },
        killed(s, ctx, side, fx) {
          const p = ctx.piece, k = ctx.killer;
          if (s.phase !== 'battle' || !p || p.owner === side || !INFO[p.type] || !INFO[p.type].mover) return;
          const trapKill = (k && k.owner === side && k.type === 'mine') || ctx.result === 'wire';
          if (!trapKill) return;
          const out = [];
          if (Engine.flagOn(s, side, 'soundAlarm') && count(s, side, 'soundAlarm').fight < 3) {
            const q = s.pieces.filter(x => x.owner === side && mover(x)).sort((a, b) => dist(a, p) - dist(b, p) || (a.id < b.id ? -1 : 1))[0];
            if (q) {
              fx.memo(side, 'bank', banked(s, side, { src: 'soundAlarm', type: 'strike', by: q.id, attackOnly: true, optional: true, standDown: true }));
              counted(s, side, 'soundAlarm', fx);
              out.push({ ids: [q.id], data: { kind: 'alarm' }, seen: 'owner' });
            }
          }
          if (Engine.flagOn(s, side, 'recoverLine')) {
            const r = s.memo[side].recoverLine || { kills: 0, parts: 0 };
            const kills = r.kills + 1, give = kills % 3 === 0 && r.parts < 2 && Number.isSafeInteger(s.memo[side].trapBag);
            fx.memo(side, 'recoverLine', { kills, parts: r.parts + (give ? 1 : 0) });
            if (give) { fx.memo(side, 'trapBag', s.memo[side].trapBag + 1); out.push({ ids: [], data: { kind: 'salvage' } }); }
          }
          return out;
        },
        entered(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!Engine.flagOn(s, side, 'deathDoor') || s.phase !== 'battle' || !p || p.owner !== side || !mover(p) || !p.raisedBy) return;
          bankStep(s, side, p.id, 'deathDoor', fx);
          return { ids: [p.id], data: { kind: 'door' }, seen: 'owner' };
        },
      },
    });
    defineAction({
      id: 'overdrive', key: 'O', kind: 'free', held: m => !!(m && m.xf_overdrive),
      canUse: (v, side) => !!v.mods[side].xf_overdrive && myTurn(v, side) && !slotTaken(v, side) && firstOfTurn(v, side) && count(v, side, 'overdrive').fight < 1 &&
        Engine.ACTIONS.overdrive.targets(v, side).length > 0,
      targets: (v, side) => mine(v, side).filter(p => Engine.isEngine(v.mods[side], p.type, p.quirks) && (p.steam || 0) >= Engine.steamCap(v, p)).map(p => p.id).sort(),
      apply(s, side, id, fx) {
        fx.steam(id, 0);
        s.extra[side] = { primed: true, lock: { only: id }, src: 'overdrive', type: 'act' };
        counted(s, side, 'overdrive', fx);
        return { ids: [id], data: { kind: 'overdrive' } };
      },
    });

    /* ---------- The abilities (docs/ACTION_ECONOMY.md section 4) ----------
     * Blooded stays the rank that grows with wins. Battle Rhythm becomes tempo: a soldier that wins two attacks in a
     * row may attack again at once (once a turn a copy), instead of a rank a win in a row. Brotherhood becomes resolve
     * kept for later: when a friend beside it falls, it keeps an attack (one held a copy), instead of a rank. */
    defineFlag('battleRhythm', { group: 'ability', name: 'Battle Rhythm: the second wind', replaces: true,
      text: 'After it wins two attacks in a row, it may attack again at once. Once a turn for each copy.' });
    defineGrant('battleRhythm', { type: 'strike', origin: 'ability', what: 'the piece in rhythm' });
    defineFlag('brotherhood', { group: 'ability', name: 'Brotherhood: an oath kept', replaces: true,
      text: 'When a friend beside it falls, it keeps an attack for later in the fight. It holds one for each copy.' });
    defineGrant('brotherhood', { type: 'strike', origin: 'ability', what: 'the sworn brother', banked: true });
    defineRule({
      id: 'xAbilities', always: true,
      on: {
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover;
          if (ctx.side !== side || !p || !p.alive || ctx.attackResult !== 'attacker' || !Engine.flagOn(s, side, 'battleRhythm')) return;
          const n = Engine.quirkN(s, p, 'battleRhythm');
          const streak = (p.combatMark && p.combatMark.streak) || 0;
          if (!n || streak < 2 || streak % 2 !== 0 || count(s, side, 'battleRhythm').turn >= n || blocked(s, side, 'battleRhythm', ctx)) return;
          fx.arm(side, { lock: { only: p.id }, attackOnly: true, src: 'battleRhythm', type: 'strike', standDown: true, optional: true });
          counted(s, side, 'battleRhythm', fx);
          return { ids: [p.id], data: { kind: 'rhythm' } };
        },
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!Engine.flagOn(s, side, 'brotherhood') || s.phase !== 'battle' || !p || p.owner !== side || p.type === 'banner') return;
          let bank = bankOf(s, side);
          const ids = [];
          for (const q of beside(s, p, side)) {
            const n = Engine.quirkN(s, q, 'brotherhood');
            if (!n || bank.filter(b => b.src === 'brotherhood' && b.by === q.id).length >= n) continue;
            bank = bank.concat([{ src: 'brotherhood', type: 'strike', by: q.id, attackOnly: true, optional: true, standDown: true }]);
            ids.push(q.id);
          }
          if (!ids.length) return;
          fx.memo(side, 'bank', bank);
          return { ids, data: { kind: 'oath' }, seen: 'owner' };
        },
      },
    });

    /* ---------- The expeditions' corrections (docs/ACTION_ECONOMY.md section 6) ----------
     * expeditionFixes: the Works' trailing engines count as moved for steam (js/engine.js dragTrain). */
    defineFlag('expeditionFixes', { group: 'faction', name: 'Expedition corrections',
      text: 'Corrections the audit found: an engine dragged in a train has moved (it builds no steam that turn and its steam is spent), and Seize’s price is a loss of sanity the report and the grieving masters count.' });

    /* The bank and the hooks js/rules.js and js/run.js read. */
    Object.assign(Engine, {
      REV: { count, counted, banked, bankOf, blocked, slotTaken, beside, mine, mover, dist, firstOfTurn, myTurn, identified },
      REVISIONS, bankOf, revisionCount: count,
      reviseBank: (s, side, g) => banked(s, side, g),
      reviseIdentified: identified,
      grandHuntPays: (flagged, reason) => flagged ? huntPays(reason) : reason === 'movers',
      perfectExpeditionPays: (flagged, falls) => flagged ? (falls === 0 ? 18 : falls <= 1 ? 12 : 0) : (falls === 0 ? 12 : 0),
    });
    return Engine;
  };
});
