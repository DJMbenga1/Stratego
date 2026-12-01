/* None of Us May Wake: the rules registry's contents (docs/ROGUELIKE.md 3.2-3.8).
 * Every rule that bends a fight, as a record the engine fires on its events (Engine.defineRule), and every
 * player-facing action (Engine.defineAction). The machinery (fire, fx, learn, forget, trade, the extra-move
 * guard) is in engine.js; this file holds only what each rule does.
 *
 * Loaded right after engine.js: in the browser it installs itself on window.FD.Engine; in Node, engine.js
 * calls require('./rules.js')(Engine) after setting module.exports.
 *
 * A rule: { id, mod?, quirk?, always?, uses?(mods, s, side), seen: 'all'|'owner', depth: 0|1,
 *           on: { event(s, ctx, side, fx) -> entry | [entries] | undefined },
 *           withdraws?(s, p), rescue?(s, { attacker, defender, result }, side), combat?: { stage, apply } }.
 * An entry is { ids, data, seen? }; the engine adds { rule, side } and pushes it to ev.fired.
 */
(function (root, factory) {
  const install = factory();
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.FD.Engine);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return function install(Engine) {
    if (Engine.RULES.withdraw) return Engine;   // installed once
    const { INFO, defineRule, defineAction, opponent } = Engine;

    /* ---------- Withdrawals ----------
     * A piece's own withdrawals (p.withdraws) are the sum of what these rules give it as the fight starts; the
     * first rule with a rescue that can save a losing attacker does, in this order. The withdraw rescue spends
     * them all and reports each under the rule that gave it (p.withdrawFrom), so Wary and sapperWithdraw fire as
     * themselves. */
    defineRule({
      id: 'withdraw', always: true,
      // A seer (the Medium, the Listener) can draw back from one attack that goes wrong each fight; the
      // Planchette (extraWithdraw) gives her more.
      withdraws: (s, p) => INFO[p.type].withdraw ? INFO[p.type].withdraw + (s.mods[p.owner].extraWithdraw || 0) : 0,
      rescue(s, ctx) {
        const p = ctx.attacker;
        if (!(p.withdraws > 0)) return null;
        p.withdraws--;
        // Report under the rule that gave this draw-back (an older save or a hand-set count: this rule's own).
        const from = Array.isArray(p.withdrawFrom) && p.withdrawFrom.length ? p.withdrawFrom.shift() : 'withdraw';
        return { rule: from, ids: [p.id, ctx.defender.id], data: { kind: 'withdraw', type: p.type, source: from } };
      },
    });
    defineRule({ id: 'sapperWithdraw', withdraws: (s, p) => (p.type === 'sapper' ? 1 : 0) });
    defineRule({ id: 'wary', quirk: 'wary', withdraws: () => 1 });
    defineRule({
      id: 'anyWithdraw',
      // A pool shared by the whole side (the Lantern relic; the Watchman's doctrine), counted in s.uses.
      uses: m => m.anyWithdraw || 0,
      rescue(s, ctx, side) {
        const u = s.uses[side];
        if (!(u.anyWithdraw > 0)) return null;
        u.anyWithdraw--;
        return { ids: [ctx.attacker.id, ctx.defender.id], data: { kind: 'withdraw', pool: true, left: u.anyWithdraw } };
      },
    });

    /* ---------- Shade: after it destroys a piece, it slips back into the dark; the other side forgets it. ---------- */
    defineRule({
      id: 'shade', quirk: 'shade', seen: 'all',
      on: {
        killed(s, ctx, side, fx) {
          if (ctx.killer !== ctx.piece || !ctx.attacked || ctx.capture || !ctx.piece.alive) return;
          fx.hide(ctx.piece.id);
          return { ids: [ctx.piece.id], data: { kind: 'shade' } };
        },
      },
    });

    /* ---------- Faces known from the start ---------- */
    // Marked: this piece starts every fight revealed.
    defineRule({
      id: 'marked', quirk: 'marked', depth: 1,
      on: {
        fightStart(s, ctx, side, fx) {
          if (ctx.piece.revealed) return;
          fx.reveal(ctx.piece.id, 'start');
          return { ids: [ctx.piece.id], data: { kind: 'marked' } };
        },
      },
    });
    // The Leaf of the Forty-first Volume: one random piece of the holder's (never one already shown) starts revealed.
    defineRule({
      id: 'exposeOne', depth: 1,
      on: {
        fightStart(s, ctx, side, fx) {
          const mine = s.pieces.filter(p => p.owner === side && p.alive && !p.revealed && !p.mask && !Engine.hasQuirk(p, 'marked'));
          if (!mine.length) return;
          const q = mine[Math.floor(fx.rand() * mine.length)];
          fx.reveal(q.id, 'start');
          return { ids: [q.id], data: { kind: 'exposed' } };
        },
      },
    });

    /* ---------- The Asylum's Case files (a run track, 3.8) ----------
     * One hidden enemy piece, never the book, is known as the fight starts for each master destroyed, up to three
     * (Run sets mods.caseFiles). Each is marked seen 'rule' in both views, so the horrors know it is known. No
     * budget: a reveal power-up works on its own printed limits (the owner's decision, 1 December 2026). */
    defineRule({
      id: 'caseFiles', depth: 1,
      on: {
        fightStart(s, ctx, side, fx) {
          const n = Math.min(3, s.mods[side].caseFiles || 0);
          const pool = s.pieces.filter(p => p.owner === opponent(side) && p.alive && !p.revealed && p.type !== 'banner');
          const out = [];
          for (let i = 0; i < n && pool.length; i++) {
            const p = pool.splice(Math.floor(fx.rand() * pool.length), 1)[0];
            fx.reveal(p.id, 'rule');
            out.push({ ids: [p.id], data: { kind: 'casefile' } });
          }
          return out;
        },
      },
    });

    /* ---------- Intelligence: comparisons learned from a death (docs/ROGUELIKE.md 2, tier 2) ----------
     * Final Transmission, Tripwire and Captured Orders each answer, for every hidden enemy piece beside a square,
     * one comparison: is it of rank `at` or higher? The answer is written as an exclusion (fx.learn), so the
     * pencil marks only ever get tighter and never lie, and it never names a piece on its own: a line that would
     * leave one kind on its high side (above a 6 there is only the 7) is drawn at the piece's own rank instead
     * ("rank 6 or higher"), and a line with nothing above it (a 7's) tells nothing and does not fire. Traps and
     * the Volume count as below every line. Each is seen by both sides with a public count of uses; a firing with
     * no hidden piece beside the square spends nothing. */
    const MOVERS = Engine.TYPES.filter(t => INFO[t].mover);
    const kindsFrom = at => MOVERS.filter(t => INFO[t].rank >= at);
    // The line for "outranks rank k": rank k+1 or higher, or rank k or higher when only one kind is above k.
    // null when no line drawn there can tell anything (or would name a piece).
    function lineAbove(k) {
      for (const at of [k + 1, k]) if (at >= 1 && kindsFrom(at).length >= 2) return at;
      return null;
    }
    const below = at => Engine.TYPES.filter(t => !(INFO[t].mover && INFO[t].rank >= at));
    // The hidden pieces of `owner` orthogonally beside square [r, c] (hidden from the other side), but `not`.
    function hiddenBeside(s, owner, r, c, not) {
      const out = [];
      for (const [dr, dc] of Engine.DIRS) {
        const q = Engine.pieceAt(s, r + dr, c + dc);
        if (q && q.alive && q.owner === owner && !q.revealed && (!not || not.indexOf(q.id) < 0)) out.push(q);
      }
      return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    }
    /* Learn, for each piece in `list`, which side of the line `at` it stands on, for the observer `side`. Returns
     * the entry for the report: ids [ref piece's id, then each piece's], the counts, and what the line was. */
    function compare(s, side, list, at, ref, fx, data) {
      let hi = 0;
      for (const q of list) {
        const high = INFO[q.type].mover && INFO[q.type].rank >= at;
        if (high) hi++;
        fx.learn(side, q.id, high ? below(at) : kindsFrom(at), { cmp: { at, high, ref: ref ? ref.type : null } });
      }
      fx.spend(side);
      return { ids: (ref ? [ref.id] : []).concat(list.map(q => q.id)),
        data: Object.assign({ kind: 'compare', at, n: list.length, hi, ref: ref ? ref.type : null, rank: ref ? INFO[ref.type].rank : null }, data || {}) };
    }

    // Final Transmission: twice a fight, when your 2 is destroyed by a horror that has a rank (never a trap), you
    // learn for each hidden horror beside that horror whether it outranks it. A draw-back is not a death.
    defineRule({
      id: 'transmission', uses: () => 2, seen: 'all',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece, k = ctx.killer;
          if (p.owner !== side || INFO[p.type].rank !== 2 || !INFO[p.type].mover) return;
          if (!k || k.owner === side || !INFO[k.type].mover || !(s.uses[side].transmission > 0)) return;
          const at = lineAbove(INFO[k.type].rank);
          if (at == null) return;
          const list = hiddenBeside(s, k.owner, k.r, k.c, [p.id]);
          if (!list.length) return;
          return compare(s, side, list, at, k, fx);
        },
      },
    });

    // Tripwire: up to three times a fight, when one of your traps destroys a horror that attacked it, you learn
    // for each hidden horror beside the square it attacked from whether it is rank 4 or higher.
    defineRule({
      id: 'tripwire', uses: () => 3, seen: 'all',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece, k = ctx.killer;
          if (p.owner === side || !k || k.owner !== side || k.type !== 'mine' || ctx.attacked || !ctx.from) return;
          if (!(s.uses[side].tripwire > 0)) return;
          const list = hiddenBeside(s, p.owner, ctx.from[0], ctx.from[1], [p.id]);
          if (!list.length) return;
          return compare(s, side, list, 4, p, fx, { trap: k.id });
        },
      },
    });

    // Captured Orders: twice a fight, when your piece wins an attack on a horror that has a rank, you learn for
    // each hidden horror beside the square it fell on whether it outranks it. A trap's kill, a draw-back, a tie
    // or a piece that takes its killer with it (both fall) does not fire it.
    defineRule({
      id: 'capturedOrders', uses: () => 2, seen: 'all',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece, k = ctx.killer;
          if (p.owner === side || !k || k.owner !== side || !ctx.attacked || ctx.result !== 'attacker') return;
          if (!INFO[p.type].mover || !(s.uses[side].capturedOrders > 0)) return;
          const at = lineAbove(INFO[p.type].rank);
          if (at == null) return;
          const list = hiddenBeside(s, p.owner, p.r, p.c, [p.id]);
          if (!list.length) return;
          return compare(s, side, list, at, p, fx);
        },
      },
    });
    Engine.lineAbove = lineAbove;

    /* ---------- The tools (docs/ROGUELIKE.md 5: Prodding Rod, Soft Shoes, Pincer) ---------- */

    // Soft Shoes: the holder's 1s may move two squares in a straight line across an empty square (and attack at the
    // end, as every two-square step does). Public: Deduce reads Engine.farTypes, so a two-square move by the
    // holder's side marks "a runner or a 1", and a longer one still marks a runner.
    defineRule({ id: 'softShoes', seen: 'all', moves: { span: 2, types: Engine.TYPES.filter(t => INFO[t].mover && INFO[t].rank === 1) } });

    // Pincer: the holder's attacking piece wins a tied fight if another of its pieces stands on the square just
    // beyond the defender, in the line of the attack (a run or a tunnel gives the same line). Positions are public,
    // so the odds on screen, the AI and the bot count it (Engine.fightOpts); the tie is named 'pincer'.
    defineRule({
      id: 'pincer', seen: 'all',
      positional(s, ctx) {
        if (!ctx.attacking || !ctx.foeAt) return null;
        const dr = Math.sign(ctx.foeAt[0] - ctx.at[0]), dc = Math.sign(ctx.foeAt[1] - ctx.at[1]);
        if ((dr !== 0) === (dc !== 0)) return null;   // not in a straight line (or the same square)
        const r = ctx.foeAt[0] + dr, c = ctx.foeAt[1] + dc;
        if (!Engine.inBounds(s, r, c)) return null;
        const f = Engine.pieceAt(s, r, c);
        if (!f || !f.alive || f.owner !== ctx.piece.owner || f.id === ctx.piece.id || f.id === ctx.foe || f.id === ctx.gone) return null;
        return 'steady';
      },
    });
    Engine.pincerAnvil = (s, att, def) => {
      // The friend that makes the anvil for att attacking def, or null (for the screen: which piece to light).
      const dr = Math.sign(def.r - att.r), dc = Math.sign(def.c - att.c);
      if ((dr !== 0) === (dc !== 0)) return null;
      const f = Engine.inBounds(s, def.r + dr, def.c + dc) && Engine.pieceAt(s, def.r + dr, def.c + dc);
      return f && f.alive && f.owner === att.owner && f.id !== att.id ? f : null;
    };

    // Prodding Rod: twice a fight, instead of moving, the holder's 3 (or a piece with Forgery-sense) prods one hidden
    // enemy piece beside it. A trap is revealed; anything else is marked "not a trap" (a fact, so the pencil marks
    // only tighten). The prodding piece is revealed: the act shows what it is. Uses public; the turn passes.
    const prodders = (view, side) => mine(view, side).filter(p => p.type === 'sapper' || Engine.hasQuirk(p, 'sense'));
    defineAction({
      id: 'prod', key: 'K', kind: 'turn', uses: m => (m.prod ? 2 : 0),
      canUse: (view, side) => myTurn(view, side) && !view.extra[side] && !view.movedThisTurn[side].length && (view.uses[side].prod || 0) > 0,
      targets(view, side) {
        const out = [];
        for (const p of prodders(view, side)) for (const [dr, dc] of Engine.DIRS) {
          const q = Engine.pieceAt(view, p.r + dr, p.c + dc);
          if (q && q.alive && q.owner !== side && !q.revealed) out.push({ by: p.id, at: q.id });
        }
        return out.sort((a, b) => (a.by + a.at < b.by + b.at ? -1 : 1));
      },
      apply(s, side, t, fx) {
        const p = Engine.byId(s, t.by), q = Engine.byId(s, t.at);
        const trap = q.type === 'mine';
        fx.reveal(p.id, 'act');
        if (trap) fx.reveal(q.id, 'rule');
        else fx.learn(side, q.id, ['mine'], 'prod');
        fx.spend(side, 'prod');
        return { ids: [p.id, q.id], data: { kind: 'prod', trap, by: p.type, sense: p.type !== 'sapper', left: Math.max(0, (s.uses[side].prod || 0) - 1) } };
      },
    });

    /* ---------- Actions ---------- */
    const mine = (view, side) => view.pieces.filter(p => p.owner === side && p.alive);
    const myTurn = (view, side) => view.phase === 'battle' && view.turn === side;

    // Forward! (the Grand Army): the next move this turn is followed by a second, by a different piece.
    defineAction({
      id: 'forward', key: 'Q', kind: 'free', uses: m => m.forward || 0,
      canUse: (view, side) => myTurn(view, side) && !view.extra[side] && !view.movedThisTurn[side].length && (view.uses[side].forward || 0) > 0 &&
        mine(view, side).filter(p => Engine.movesFor(view, p).length).length >= 2,
      targets: () => [null],
      apply(s, side, target, fx) {
        fx.spend(side, 'forward');
        fx.arm(side, { primed: true, lock: 'different', src: 'forward' });
        return { data: { kind: 'forward' } };
      },
    });

    // Sleight (the Burglars): two of the holder's unmoved hidden pieces trade identities, unseen. The other side
    // is told that a trade happened (the counter is public) but not which pieces: its notes are rewritten over
    // every piece that could have traded (Engine.trade).
    const sleightIds = (view, side) => mine(view, side).filter(p => !p.revealed && !p.moved && p.type !== 'banner').map(p => p.id).sort();
    defineAction({
      id: 'sleight', key: 'Q', kind: 'free', uses: m => m.sleight || 0,
      canUse: (view, side) => myTurn(view, side) && (view.uses[side].sleight || 0) > 0 && sleightIds(view, side).length >= 2,
      // A trade that would leave the holder no legal move (it boxes the only free piece in) is never offered: the
      // holder knows its own pieces, so the view can try each trade. Only a side whose every free piece is in the
      // pair needs the trial; a piece outside it keeps its moves (squares do not change, only faces).
      targets(view, side) {
        const ids = sleightIds(view, side), out = [];
        const v0 = Object.assign({}, view, { extra: null });
        const free = mine(view, side).filter(p => Engine.movesFor(v0, p).length).map(p => p.id);
        const keeps = (a, b) => {
          if (free.some(id => id !== a && id !== b)) return true;
          const pa = view.pieces.find(p => p.id === a), pb = view.pieces.find(p => p.id === b);
          const qa = Object.assign({}, pa, { type: pb.type, quirks: pb.quirks, moveOnce: pb.moveOnce });
          const qb = Object.assign({}, pb, { type: pa.type, quirks: pa.quirks, moveOnce: pa.moveOnce });
          const v = Object.assign({}, v0, { pieces: view.pieces.map(p => (p === pa ? qa : p === pb ? qb : p)) });
          return Engine.legalMoves(v, side).length > 0;
        };
        for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (keeps(ids[i], ids[j])) out.push({ a: ids[i], b: ids[j] });
        return out;
      },
      apply(s, side, t, fx) {
        fx.trade(t.a, t.b, Engine.sleightEligible(s, side));
        fx.spend(side, 'sleight');
        return { data: { kind: 'sleight' } };
      },
    });

    // Raise (the Order): a fallen piece rises, face down, on the back row. The run pays its sanity.
    defineAction({
      id: 'raise', key: 'Q', kind: 'free', uses: m => m.raise || 0,
      canUse: (view, side) => myTurn(view, side) && (view.uses[side].raise || 0) > 0,
      targets(view, side) {
        const [a, b] = Engine.zoneRows(view, side);
        let room = false;
        for (let r = a; r <= b && !room; r++) for (let c = 0; c < view.cols; c++) if (!Engine.isLake(view, r, c) && !Engine.pieceAt(view, r, c)) { room = true; break; }
        if (!room) return [];
        return view.pieces.filter(p => p.owner === side && !p.alive && p.type !== 'banner').map(p => p.id);
      },
      apply(s, side, id, fx) {
        fx.enter(side, id);
        fx.spend(side, 'raise');
        return { ids: [id], data: { kind: 'raise' } };
      },
    });

    return Engine;
  };
});
