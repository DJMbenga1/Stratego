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
