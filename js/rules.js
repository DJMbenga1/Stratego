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

    /* ---------- Combat rules (coord): a turn-using action as the turn's tactical action ----------
     * Under coordinated turns (js/combat.js) a turn is two baseline actions by two different pieces, a maneuver and a
     * tactical action, in either order. A turn-using action (Prod, Survey, Fortify, Pick and shovel, the Shaft, the
     * Whistle, Burrow) is the tactical action, so it may open the turn, as in the classic rules, or follow the maneuver,
     * made by a piece that has not acted this turn. Without coord the classic test stands unchanged: no move made this
     * turn. Either way an extra move armed or primed comes first (canUse's !view.extra[side], as before).
     * Forward! and Cross-Reference are no turn-using actions: each is a free primer whose follow-up arms after the
     * turn's next move. They stay first-only (their own comments say why). The engine's useAction and canAction still ask
     * Engine.coordAllowsAction for every target; these tests keep what the targets offer to what that allows. */
    const coordOn = (v, side) => !!(v && v.mods && v.mods[side] && v.mods[side].coord) && typeof Engine.coordActs === 'function';
    // The pieces of `side` that have acted this turn: a baseline action's pieces (a swap's two, a whistle's dogs), and any
    // piece that moved, under an extra move too. A turn-using action is made instead of a move, so a piece that has moved
    // this turn, by any rule, has had its move.
    // Go again (js/combat.js): a go-again pair is a round of its own, by any pieces, those that acted before included, so
    // the pieces held are those of the round (Engine.coordRound; a turn with no go again is one round).
    function actedThisTurn(v, side) {
      const R = Engine.coordRound ? Engine.coordRound(v, side) : { acts: Engine.coordActs(v, side), moved: (v.movedThisTurn && v.movedThisTurn[side]) || [] };
      const out = R.moved.slice();
      for (const a of R.acts) for (const id of a.ids) if (out.indexOf(id) < 0) out.push(id);
      return out;
    }
    // Whether the turn has room for a turn-using action (its piece is checked by the targets): classic, no move made this
    // turn; under coord, the pair's tactical action unused (nothing of the pair done yet, or only its maneuver).
    function turnActionOpen(v, side) {
      if (!coordOn(v, side)) return !v.movedThisTurn[side].length;
      const acts = Engine.coordActs(v, side), all = Engine.coordAllowance ? Engine.coordAllowance(v, side) : 2;
      if (acts.length >= all) return false;
      return acts.length % 2 === 0 || !acts[acts.length - 1].tactical;
    }
    // Whether piece `id` may make a turn-using action: any in the classic rules (turnActionOpen asked that nothing moved);
    // under coord, only one that has not acted this turn.
    const freshPiece = (v, side, id) => !coordOn(v, side) || actedThisTurn(v, side).indexOf(id) < 0;
    Object.assign(Engine, { turnActionOpen, actedThisTurn });

    /* ---------- Withdrawals ----------
     * A piece's own withdrawals (p.withdraws) are the sum of what these rules give it as the fight starts; the
     * first rule with a rescue that can save a losing attacker does, in this order. The withdraw rescue spends
     * them all and reports each under the rule that gave it (p.withdrawFrom), so Wary and sapperWithdraw fire as
     * themselves. */
    defineRule({
      id: 'withdraw', always: true,
      // A seer (the Medium, the Listener) can draw back from one attack that goes wrong each fight; the Lodger's
      // doctrine (extraWithdraw) gives its seers more.
      withdraws: (s, p) => INFO[p.type].withdraw ? INFO[p.type].withdraw + (s.mods[p.owner].extraWithdraw || 0) : 0,
      rescue(s, ctx, side) {
        const p = ctx.attacker;
        if (!(p.withdraws > 0)) return null;
        // An attack it would lose outright is left to a free draw-back with no count (the Planchette, the Catalogue),
        // so the piece's own is kept for a trade, which those do not draw back from.
        // Asked with the real result (docs/STACKING.md 7.4): the Catalogue or Planchette held twice draws back from a trade
        // too, and then keeps the piece's own draw-back for good. At one copy none draws back from a trade.
        if (Engine.RULE_ORDER.some(id => { const r = Engine.RULES[id]; return r.free && r.drawsBack && Engine.ruleHeld(s, id, side) && r.drawsBack(s, p, ctx.result); })) return null;
        p.withdraws--;
        // Report under the rule that gave this draw-back (an older save or a hand-set count: this rule's own).
        const from = Array.isArray(p.withdrawFrom) && p.withdrawFrom.length ? p.withdrawFrom.shift() : 'withdraw';
        return { rule: from, ids: [p.id, ctx.defender.id], data: { kind: 'withdraw', type: p.type, source: from } };
      },
    });
    defineRule({ id: 'sapperWithdraw', withdraws: (s, p) => (p.type === 'sapper' ? 1 : 0) });
    // Wary: one draw-back a fight for each copy (docs/STACKING.md 8.3).
    defineRule({ id: 'wary', quirk: 'wary', withdraws: (s, p) => Engine.quirkN(s, p, 'wary') });
    /* Draw-backs with no count (no caps, the owner's decision of 1 December 2026): the Planchette's seers and the
     * Annotated Catalogue's 3s draw back from every attack they would lose, all fight, free (free: a piece's own
     * counted draw-back is not spent where one of these applies, and is kept for a trade); the Bull's-eye Lantern
     * (below) the same for every mover, at a price. None of the three draws back from a trade (lossOnly): an attack
     * where both fall (a tie, a martyr's or a Grudge piece's revenge) still trades, so a martyr still drags its
     * killer down and the Lantern charges nothing for it. A piece's own counted draw-backs (above) still do, once
     * each. drawsBack(s, p, result): whether the rule would save p from that result ('defender' when omitted), for
     * Engine.drawsBack, the odds on screen and the AI (positions, types and mods are what the owner knows). */
    /* The Planchette and the Annotated Catalogue are ladders (docs/STACKING.md 8.1): one copy draws back from a loss, two
     * from a trade as well, three also turn the piece that drew back face down again (the one forgetting of Shade; a
     * piece Marked three times stays shown). */
    const freeBack = (id, type) => {
      const n = (s, side) => Engine.copies(s.mods && s.mods[side], id);
      defineRule({
        id, free: true, lossOnly: true,
        drawsBack: (s, p, result) => p.type === type && (result !== 'both' || n(s, p.owner) >= 2),
        rescue(s, ctx, side) {
          if (ctx.attacker.type !== type || !(ctx.result === 'defender' || (ctx.result === 'both' && n(s, side) >= 2))) return null;
          return { ids: [ctx.attacker.id, ctx.defender.id], data: { kind: 'withdraw', type, source: id, trade: ctx.result === 'both' } };
        },
        on: {
          attackResolved(s, ctx, side, fx) {
            const p = ctx.attacker;
            if (ctx.side !== side || ctx.rescuedBy !== id || n(s, side) < 3 || !p.alive || !Engine.hideable(p)) return;
            fx.hide(p.id);
            return { ids: [p.id], data: { kind: 'rehide', type } };
          },
        },
      });
    };
    freeBack('planchette', 'seer');
    freeBack('catalogue', 'sapper');
    /* Steel (docs/VARIETY.md item 3, Nerve): once a fight a side steels itself (the action below; in a descent the
     * run pays C.SANITY.steel by floor, Run.steel). Until its turn ends, the first attack of its that would lose
     * draws back instead, and both pieces are still revealed. It is spent on that attack whatever the result, or
     * at the turn's end if no attack came: a wasted Steel is the bet. A trade still trades (lossOnly), as with the
     * Lantern. It is free in the withdraw rule's sense: a piece's own counted draw-back is kept where Steel saves it,
     * and it is asked before the Lantern, which then charges nothing. Kept in s.memo[side].steel (public: the press
     * is seen): { armed }. */
    const steeled = (s, side) => !!(s.memo && s.memo[side] && s.memo[side].steel && s.memo[side].steel.armed);
    Engine.steeled = steeled;
    defineRule({
      id: 'steel', free: true, lossOnly: true,
      drawsBack: (s, p, result) => !!INFO[p.type].mover && result !== 'both' && steeled(s, p.owner),
      rescue(s, ctx, side) {
        if (ctx.result !== 'defender' || !steeled(s, side)) return null;
        // The flagged orderly withdrawal (js/revisions.js steelStep) reads which attacker Steel drew back.
        s.memo[side].steel = Engine.flagOn(s, side, 'steelStep') ? { armed: false, rescued: ctx.attacker.id } : { armed: false };
        return { ids: [ctx.attacker.id, ctx.defender.id], data: { kind: 'withdraw', steel: true, type: ctx.attacker.type } };
      },
      on: {
        // Spent by the turn's first attack whatever it gave, and lapsed at the turn's end.
        attackResolved(s, ctx, side, fx) { if (ctx.side === side && steeled(s, side)) fx.memo(side, 'steel', { armed: false }); },
        turnEnd(s, ctx, side, fx) { if (ctx.side === side && steeled(s, side)) fx.memo(side, 'steel', { armed: false }); },
      },
    });
    defineRule({
      id: 'anyWithdraw',
      // A pool shared by the whole side (the Watchman's doctrine), counted in s.uses.
      uses: m => m.anyWithdraw || 0,
      drawsBack: (s, p) => INFO[p.type].mover && ((s.uses && s.uses[p.owner] && s.uses[p.owner].anyWithdraw) || 0) > 0,
      rescue(s, ctx, side) {
        const u = s.uses[side];
        if (!(u.anyWithdraw > 0)) return null;
        u.anyWithdraw--;
        return { ids: [ctx.attacker.id, ctx.defender.id], data: { kind: 'withdraw', pool: true, left: u.anyWithdraw } };
      },
    });
    /* The Regulars’ Manual (docs/ROGUELIKE.md 33): a pool of 3n draw-backs when the lineup fields 10 or fewer. Run sets
     * the pool at setup; here it is spent after a piece's own draw-backs and the free ones, before the Lantern,
     * and never when a trap destroyed the piece. */
    defineRule({
      id: 'armyWithdraw',
      uses: m => Engine.copies(m, 'armyWithdraw'),
      drawsBack: (s, p, result) => INFO[p.type].mover && result !== 'both' && ((s.uses && s.uses[p.owner] && s.uses[p.owner].armyWithdraw) || 0) > 0,
      rescue(s, ctx, side) {
        if (ctx.result !== 'defender' || ctx.defender.type === 'mine') return null;
        const u = s.uses[side];
        if (!(u.armyWithdraw > 0)) return null;
        u.armyWithdraw--;
        return { ids: [ctx.attacker.id, ctx.defender.id], data: { kind: 'withdraw', pool: true, army: true, left: u.armyWithdraw } };
      },
    });
    /* The Bull's-eye Lantern: every attack of the holder's that would lose draws back instead, all fight (not a
     * trade: lossOnly, above). The first three each fight are free (Engine.lanternFree); each after them is paid for in sanity by the run (Run:
     * C.LANTERN_SANITY, from the entry's data.paid; a fight outside a run, or a side with no sanity, pays nothing).
     * A price per use, not a count (the owner's decision of 1 December 2026). HANDOFF.md has the measurement:
     * unlimited and free, it lifted the forced-hold win rate by 12 points, and the two prices a fight could feel (a
     * piece of the holder's shown, a double move for the other side) did not bring it down, so it costs what the
     * run carries from fight to fight. Kept in s.memo[side].lanternBack (public): { used }. */
    // The Lantern's free draw-backs in a fight: three a copy (the relic audit, docs/RELIC_AUDIT.md).
    Engine.LANTERN_FREE = 3;
    Engine.lanternFree = m => Engine.LANTERN_FREE * Math.max(1, Engine.copies(m, 'lanternBack'));
    defineRule({
      id: 'lanternBack', seen: 'all', lossOnly: true,
      drawsBack: (s, p, result) => !!INFO[p.type].mover && result !== 'both',
      rescue(s, ctx, side) {
        const a = ctx.attacker;
        if (ctx.result !== 'defender') return null;
        if (!s.memo) s.memo = { player: {}, enemy: {} };
        if (!s.memo[side]) s.memo[side] = {};
        const used = ((s.memo[side].lanternBack && s.memo[side].lanternBack.used) || 0);
        s.memo[side].lanternBack = { used: used + 1 };
        // The first three each fight are free, three a copy held (docs/STACKING.md 8.1; the relic audit, docs/RELIC_AUDIT.md,
        // took the Regulars' Manual's free draw-backs into it); each after costs its price.
        return { ids: [a.id, ctx.defender.id], data: { kind: 'withdraw', lantern: true, n: used + 1, paid: used >= Engine.lanternFree(s.mods[side]) } };
      },
    });
    /* Whether piece p (of s or its owner's view) would draw back from an attack whose result would be `result`
     * ('defender': it would lose, the default; 'both': a trade): its own counted draw-backs (any result), or a rule
     * its side holds (the shared pool for any result; the Planchette, the Catalogue and the Lantern for a loss). */
    Engine.drawsBack = (s, p, result, against) => {
      // The Hollow Carapace (js/occult.js): a trap known to be one does not destroy it the first time.
      if (against && against.revealed && against.type === 'mine' && (result || 'defender') === 'defender' && Engine.GRANT_HOOKS.carapaceHolds && Engine.GRANT_HOOKS.carapaceHolds(s, p)) return true;
      if ((against && s.mods[against.owner].composure) || Engine.abilityHeld(s, p, 'gills') || Engine.abilityHeld(s, p, 'predatoryLimbs') || Engine.abilityHeld(s, p, 'manyMouths')) return false;
      if (!p || !p.type || !INFO[p.type]) return false;
      result = result || 'defender';
      if (p.withdraws > 0) return true;
      for (const id of Engine.RULE_ORDER) {
        const r = Engine.RULES[id];
        if (r.drawsBack && Engine.ruleHeld(s, id, p.owner) && r.drawsBack(s, p, result)) return true;
      }
      return false;
    };

    /* ---------- Shade: after it destroys a piece, it slips back into the dark; the other side forgets it. ----------
     * Copies (docs/STACKING.md 8.3): one after a kill by attacking; two after destroying an attacker as well; each copy
     * past two, once a fight, after one of its draw-backs (kept in the memo, public, written only when it happens). A
     * piece Marked three times is never hidden again (Engine.hideable). */
    defineRule({
      id: 'shade', quirk: 'shade', seen: 'all',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (ctx.killer !== p || ctx.capture || !p.alive || !Engine.hideable(p)) return;
          if (!ctx.attacked && Engine.quirkN(s, p, 'shade') < 2) return;
          fx.hide(p.id);
          return { ids: [p.id], data: { kind: 'shade' } };
        },
        attackResolved(s, ctx, side, fx) {
          const p = ctx.attacker;
          if (p !== ctx.piece || ctx.result !== 'withdrew' || !p.alive || !Engine.hideable(p)) return;
          const n = Engine.quirkN(s, p, 'shade') - 2, m = (s.memo && s.memo[side] && s.memo[side].shade) || {};
          if (n < 1 || (m[p.id] || 0) >= n) return;
          fx.memo(side, 'shade', Object.assign({}, m, { [p.id]: (m[p.id] || 0) + 1 }));
          fx.hide(p.id);
          return { ids: [p.id], data: { kind: 'shade', drew: true } };
        },
      },
    });

    /* ---------- The doublers (docs/STACKING.md 5) ----------
     * The Twin Glass and the Copying Press change no rule of their own: relicEffects has already raised every count
     * they double (mods.relicMult, mods.abilityMult, both public). Each only tells the report, once, as a fight starts,
     * with the factor it gives this fight. */
    defineRule({
      id: 'twinGlass', mod: 'twinGlass', seen: 'all',
      on: { fightStart(s, ctx, side) { const m = s.mods[side]; return { ids: [], data: { n: Math.max(2, m.relicMult || 2) } }; } },
    });
    defineRule({
      id: 'copyingPress', mod: 'copyingPress', seen: 'all',
      on: { fightStart(s, ctx, side) { const m = s.mods[side]; return { ids: [], data: { n: Math.max(2, m.abilityMult || 2) } }; } },
    });

    /* ---------- Faces known from the start ---------- */
    defineRule({ id: 'lidless', quirk: 'lidless', seen: 'all' });
    for (const id of ['gills', 'manyJointed']) defineRule({ id, quirk: id, seen: 'all' });
    defineRule({
      id: 'paleHunger', quirk: 'paleHunger', seen: 'all', depth: 1,
      on: { fightStart(s, ctx, side, fx) {
        fx.reveal(ctx.piece.id, 'paleHunger');
        return { ids: [ctx.piece.id], data: { feed: false } };
      } },
    });

    // Marked: this piece starts every fight revealed.
    defineRule({
      id: 'marked', quirk: 'marked', depth: 1,
      on: {
        fightStart(s, ctx, side, fx) {
          if (ctx.piece.revealed || Engine.abilityHeld(s, ctx.piece, 'lidless')) return;
          fx.reveal(ctx.piece.id, 'start');
          return { ids: [ctx.piece.id], data: { kind: 'marked' } };
        },
      },
    });
    /* The Leaf of the Forty-first Volume: one random piece of the holder's (never one already shown) starts revealed.
     * With n copies (docs/STACKING.md 8.1): n of the holder's pieces, the first drawn as at one copy (the Volume may be
     * it), the others never the Volume; and n - 1 hidden pieces of the other side's, never on its back row, and never
     * so many that fewer than two of its pieces stay hidden (the Volume is never found by elimination). */
    defineRule({
      id: 'exposeOne', depth: 1,
      on: {
        fightStart(s, ctx, side, fx) {
          const n = Math.max(1, Math.min(s.pieces.length, Engine.copies(s.mods[side], 'exposeOne')));
          const mine = s.pieces.filter(p => p.owner === side && p.alive && !p.revealed && !p.mask && !Engine.hasQuirk(p, 'marked') && !Engine.abilityHeld(s, p, 'lidless'));
          const out = [];
          for (let k = 0; k < n; k++) {
            const pool = k === 0 ? mine : mine.filter(p => p.type !== 'banner');
            if (!pool.length) break;
            const q = pool[Math.floor(fx.rand() * pool.length)];
            mine.splice(mine.indexOf(q), 1);
            fx.reveal(q.id, 'start');
            out.push({ ids: [q.id], data: { kind: 'exposed' } });
          }
          if (n > 1) {
            const o = opponent(side), br = Engine.backRow(s, o);
            const hidden = s.pieces.filter(p => p.owner === o && p.alive && !p.revealed);
            const theirs = hidden.filter(p => p.r !== br && !p.mask && p.type !== 'banner' && !Engine.abilityHeld(s, p, 'lidless')).sort((a, b) => (a.id < b.id ? -1 : 1));
            let left = hidden.length;
            for (let k = 1; k < n && theirs.length && left > 2; k++) {
              const q = theirs.splice(Math.floor(fx.rand() * theirs.length), 1)[0];
              left--;
              fx.reveal(q.id, 'rule');
              out.push({ ids: [q.id], data: { kind: 'leafSees', type: q.type } });
            }
          }
          return out.length ? out : undefined;
        },
      },
    });
    // Shaken (Nerve, docs/VARIETY.md item 3): a side whose nerve is low (in a descent, sanity under a quarter of its
    // limit as the fight is set up: Run sets mods.shaken) starts the fight with one random piece shown, never the
    // Volume and never one already going to be shown (the Leaf's pick, Marked).
    defineRule({
      id: 'shaken', depth: 1,
      on: {
        fightStart(s, ctx, side, fx) {
          const going = fx.pending();
          const mine = s.pieces.filter(p => p.owner === side && p.alive && !p.revealed && !p.mask && p.type !== 'banner' && !Engine.hasQuirk(p, 'marked') && !Engine.abilityHeld(s, p, 'lidless') && going.indexOf(p.id) < 0);
          if (!mine.length) return;
          const q = mine[Math.floor(fx.rand() * mine.length)];
          fx.reveal(q.id, 'start');
          return { ids: [q.id], data: { kind: 'shaken', type: q.type } };
        },
      },
    });

    /* The Plaster Mask (maskDebt): disguises past the side's free ones (mods.masks) are paid for as the fight starts,
     * one of the holder's pieces shown to the other side for each (Engine.masksOwed; a Two-faced piece's own face is
     * free), chosen by the rules' dice, never the Volume. Paying never gives a disguise away by the count: the price
     * is paid first by a hidden, undisguised piece of a kind no face is worn as (Two-faced faces included), then by
     * one of a kind whose count still has room for it beside the faces worn as that kind; when none is left, by a
     * disguised piece, whose face comes off; only then by a piece whose showing breaks a face by the count. A piece
     * already going to be shown as this fight starts (Marked, the piece the Leaf picks: fx.pending) never pays.
     * A price per disguise, not a count (the owner's decision of 1 December 2026). */
    defineRule({
      id: 'maskDebt', depth: 1,
      on: {
        fightStart(s, ctx, side, fx) {
          let n = Engine.masksOwed(s, side);
          if (n <= 0) return;
          // Under the Hand of Glory no face of yours may be shown to pay: a disguise it cannot pay for comes off instead
          // (a Two-faced piece's own face is free and stays).
          if (s.mods[side].handOfGlory) {
            const worn = s.pieces.filter(p => p.owner === side && p.alive && !p.revealed && p.mask && !Engine.hasQuirk(p, 'twofaced'));
            while (n-- > 0 && worn.length) fx.unmask(worn.splice(Math.floor(fx.rand() * worn.length), 1)[0].id, 'debt');
            return;
          }
          const going = fx.pending();
          const mine = s.pieces.filter(p => p.owner === side && p.alive);
          const pays = p => !Engine.abilityHeld(s, p, 'lidless');
          const bare = mine.filter(p => !p.revealed && !p.mask && p.type !== 'banner' && !Engine.hasQuirk(p, 'marked') && pays(p) && going.indexOf(p.id) < 0);
          // The face each piece will wear once this fight starts (a piece about to be shown wears none), and how many
          // will show as each kind: seen, about to be shown, or worn as a face.
          const face = {}, shownAs = {};
          for (const p of mine) face[p.id] = going.indexOf(p.id) < 0 && !p.revealed ? p.mask : null;
          for (const p of s.pieces) if (p.owner === side) {
            if (p.revealed || going.indexOf(p.id) >= 0) shownAs[p.type] = (shownAs[p.type] || 0) + 1;
            if (face[p.id]) shownAs[face[p.id]] = (shownAs[face[p.id]] || 0) + 1;
          }
          const faced = t => mine.some(p => face[p.id] === t);
          const room = t => (s.armies[side][t] || 0) - (shownAs[t] || 0) > 0;
          const masked = mine.filter(p => face[p.id] && pays(p));
          // Tiers, best first; each draw re-reads the counts, since a piece shown fills its kind's room.
          const tiers = [
            () => bare.filter(p => !faced(p.type)),
            () => bare.filter(p => faced(p.type) && room(p.type)),
            () => masked.filter(p => !Engine.hasQuirk(p, 'twofaced')),
            () => masked,
            () => bare,
          ];
          const out = [];
          while (n-- > 0) {
            const from = tiers.map(f => f()).find(l => l.length);
            if (!from) break;
            const q = from[Math.floor(fx.rand() * from.length)];
            for (const l of [bare, masked]) { const i = l.indexOf(q); if (i >= 0) l.splice(i, 1); }
            if (face[q.id]) { shownAs[face[q.id]]--; face[q.id] = null; }
            shownAs[q.type] = (shownAs[q.type] || 0) + 1;
            fx.reveal(q.id, 'start');
            out.push({ ids: [q.id], data: { kind: 'maskDebt', type: q.type } });
          }
          return out;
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
          const n = Math.min(3, s.mods[side].caseFiles || 0) + (s.mods[side].extraCaseFiles || 0);
          const pool = s.pieces.filter(p => p.owner === opponent(side) && p.alive && !p.revealed && p.type !== 'banner' && !Engine.abilityHeld(s, p, 'lidless'));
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
     * The Last Telegram, the Gamekeeper’s Tripwire and Captured Orders each answer, for every hidden enemy piece beside a square,
     * one comparison: is it of rank `at` or higher? The answer is written as an exclusion (fx.learn), so the
     * pencil marks only ever get tighter and never lie, and it never names a piece on its own: a line that would
     * leave one kind on its high side (above a 6 there is only the 7) is drawn at the piece's own rank instead
     * ("rank 6 or higher"), and a line with nothing above it (a 7's) tells nothing and does not fire. Traps and
     * the Volume count as below every line. Each is seen by both sides, and none has a count of uses: it fires every
     * time its moment comes (no caps, the owner's decision of 1 December 2026; the forced-hold measurement in
     * HANDOFF.md found the old counts of two and three never bound a fight). */
    const MOVERS = Engine.TYPES.filter(t => INFO[t].mover);
    const kindsFrom = at => MOVERS.filter(t => INFO[t].rank >= at);
    // The line for "outranks rank k": rank k+1 or higher, or rank k or higher when only one kind is above k.
    // null when no line drawn there can tell anything (or would name a piece).
    function lineAbove(k) {
      for (const at of [k + 1, k]) if (at >= 1 && kindsFrom(at).length >= 2) return at;
      return null;
    }
    const below = at => Engine.TYPES.filter(t => !(INFO[t].mover && INFO[t].rank >= at));
    // The hidden pieces of `owner` within `radius` squares of [r, c] (counting steps; hidden from the other side), but
    // `not`. At radius 1, the pieces orthogonally beside it (docs/STACKING.md 7.6).
    function hiddenWithin(s, owner, r, c, radius, not) {
      const out = [];
      for (const q of s.pieces) {
        if (!q.alive || q.owner !== owner || q.revealed || (not && not.indexOf(q.id) >= 0)) continue;
        const d = Math.abs(q.r - r) + Math.abs(q.c - c);
        if (d >= 1 && d <= radius) out.push(q);
      }
      return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    }
    // A comparison relic's radius: one square for each copy, never past the board's longest walk (rows + cols - 2).
    const radiusOf = (s, side, k) => Math.max(1, Math.min(s.rows + s.cols - 2, Engine.copies(s.mods[side], k)));
  // The Last Telegram / Signaller: the larger radius wins (docs/STACKING.md 7.6).
    const transmissionRad = (s, side, p) => Math.max(Engine.copies(s.mods[side], 'transmission') ? radiusOf(s, side, 'transmission') : 0,
      p && Engine.abilityHeld(s, p, 'signaller') ? Math.min(s.rows + s.cols - 2, Engine.quirkN(s, p, 'signaller')) : 0) || 1;
    const tripwireRad = (s, side, trap) => Math.max(Engine.copies(s.mods[side], 'tripwire') ? radiusOf(s, side, 'tripwire') : 0,
      trap ? Math.min(s.rows + s.cols - 2, Math.max(Engine.quirkN(s, trap, 'warden'), Engine.quirkN(s, trap, 'bellSnare') + Engine.quirkN(s, trap, 'signalBell'))) : 0) || 1;
    Engine.hiddenWithin = hiddenWithin;
    Engine.transmissionRad = transmissionRad;
    Engine.tripwireRad = tripwireRad;
    /* Learn, for each piece in `list`, which side of the line `at` it stands on, for the observer `side`. Returns
     * the entry for the report: ids [ref piece's id, then each piece's], the counts, and what the line was. */
    function compare(s, side, list, at, ref, fx, data) {
      let hi = 0;
      for (const q of list) {
        const high = INFO[q.type].mover && INFO[q.type].rank >= at;
        if (high) hi++;
        fx.learn(side, q.id, high ? below(at) : kindsFrom(at), { cmp: { at, high, ref: ref ? ref.type : null } });
      }
      return { ids: (ref ? [ref.id] : []).concat(list.map(q => q.id)),
        data: Object.assign({ kind: 'compare', at, n: list.length, hi, ref: ref ? ref.type : null, rank: ref ? INFO[ref.type].rank : null }, data || {}) };
    }

    // The Last Telegram / Signaller: when your 2 is destroyed by a ranked mover (Signaller fires for a Signaller
    // as well, with the larger radius when both are held). A draw-back is not a death.
    defineRule({
      id: 'transmission', seen: 'all',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece, k = ctx.killer;
          if (p.owner !== side || INFO[p.type].rank !== 2 || !INFO[p.type].mover) return;
          if (!k || k.owner === side || !INFO[k.type].mover) return;
          const viaSig = Engine.abilityHeld(s, p, 'signaller');
          if (!Engine.copies(s.mods[side], 'transmission') && !viaSig) return;
          const at = lineAbove(INFO[k.type].rank);
          if (at == null) return;
          const rad = transmissionRad(s, side, p), list = hiddenWithin(s, k.owner, k.r, k.c, rad, [p.id]);
          if (!list.length) return;
          const rule = viaSig && !Engine.copies(s.mods[side], 'transmission') ? 'signaller' : 'transmission';
          const entry = compare(s, side, list, at, k, fx, Object.assign({ via: rule }, rad > 1 ? { radius: rad } : null));
          return rule === 'signaller' ? Object.assign(entry, { rule: 'signaller' }) : entry;
        },
      },
    });
    defineRule({ id: 'signaller', quirk: 'signaller' });

    // The Gamekeeper’s Tripwire / Warden: when your trap destroys an attacker, with the larger radius (docs/STACKING.md 7.6).
    defineRule({
      id: 'tripwire', seen: 'all',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece, k = ctx.killer;
          if (p.owner === side || !k || k.owner !== side || k.type !== 'mine' || ctx.attacked || !ctx.from) return;
          const viaWarden = Engine.abilityHeld(s, k, 'warden');
          if (!Engine.copies(s.mods[side], 'tripwire') && !viaWarden) return;
          const rad = tripwireRad(s, side, k), list = hiddenWithin(s, p.owner, ctx.from[0], ctx.from[1], rad, [p.id]);
          if (!list.length) return;
          const rule = viaWarden && !Engine.copies(s.mods[side], 'tripwire') ? 'warden' : 'tripwire';
          const entry = compare(s, side, list, 4, p, fx, Object.assign({ trap: k.id, via: rule }, rad > 1 ? { radius: rad } : {}));
          if (rule === 'warden') return Object.assign(entry, { rule: 'warden' });
          return entry;
        },
      },
    });
    defineRule({ id: 'warden', quirk: 'warden' });

    // Bell Snares use the same comparison as the Gamekeeper’s Tripwire. The relic takes over when held.
    defineRule({
      id: 'bellSnare', always: true, seen: 'all',
      on: {
        killed(s, ctx, side, fx) {
          const victim = ctx.piece, trap = ctx.killer;
          if (!trap || trap.owner !== side || trap.type !== 'mine' || !(Engine.abilityHeld(s, trap, 'bellSnare') || Engine.abilityHeld(s, trap, 'signalBell')) ||
              victim.owner === side || ctx.attacked || !ctx.from || Engine.copies(s.mods[side], 'tripwire')) return;
          const radius = tripwireRad(s, side, trap);
          const list = hiddenWithin(s, victim.owner, ctx.from[0], ctx.from[1], radius, [victim.id]);
          if (list.length) return compare(s, side, list, 4, victim, fx, { trap: trap.id, radius });
        },
      },
    });

    // Recruiter: when the holder's piece with Recruiter destroys an enemy, the lowest fallen runner or seer rises.
    const RISES = Engine.TYPES.filter(t => t === 'runner' || t === 'seer');
    defineRule({
      id: 'recruiter', seen: 'all', always: true,
      on: {
        killed(s, ctx, side, fx) {
          const v = ctx.piece, k = ctx.killer;
          if (!k || k.owner !== side || v.owner === side || ctx.result !== 'attacker' || !Engine.abilityHeld(s, k, 'recruiter')) return;
          const cap = Engine.quirkN(s, k, 'recruiter');
          const used = (s.memo[side] && s.memo[side].recruiter && s.memo[side].recruiter[k.id]) || 0;
          if (used >= cap) return;
          const dead = s.pieces.filter(q => q.owner === side && !q.alive && RISES.indexOf(q.type) >= 0).sort((a, b) => INFO[a.type].rank - INFO[b.type].rank || (a.id < b.id ? -1 : 1));
          const q = dead[0];
          if (!q) { const prev = (s.memo[side] && s.memo[side].recruiter) || {}; fx.memo(side, 'recruiter', Object.assign({}, prev, { [k.id]: used })); return { ids: [k.id], data: { kind: 'refused', why: 'none' } }; }
          const at = Engine.backSquareNear(s, side, q.r, q.c, []);
          if (!at) return;
          fx.memo(side, 'recruiter', Object.assign({}, (s.memo[side] && s.memo[side].recruiter) || {}, { [k.id]: used + 1 }));
          fx.enter(side, q.id, { revealed: true, at });
          return { ids: [k.id, q.id], data: { kind: 'recruit', type: q.type, at } };
        },
      },
    });

    // Cartographer: when a 3 of the holder's clears a trap, learn how many traps are left in its row and rows behind.
    defineRule({
      id: 'cartographer', seen: 'all', always: true,
      on: {
        killed(s, ctx, side, fx) {
          const trap = ctx.piece, k = ctx.killer;
          if (trap.type !== 'mine' || !k || k.owner !== side || k.type !== 'sapper' || (ctx.result !== 'attacker' && ctx.result !== 'capture') || !ctx.attacked) return;
          if (!Engine.abilityHeld(s, k, 'cartographer')) return;
          const nRows = Math.min(2, Engine.quirkN(s, k, 'cartographer'));
          const o = opponent(side);
          const rows = [trap.r];
          const step = o === 'enemy' ? 1 : -1;
          for (let i = 1; i < nRows; i++) {
            const r = trap.r + step * i;
            if (r >= s.deployRows && r < s.rows - s.deployRows) rows.push(r);
          }
          let n = 0;
          const ids = [];
          for (const r of rows) for (const q of s.pieces) if (q.owner === o && q.alive && q.r === r) {
            ids.push(q.id);
            if (q.type === 'mine') n++;
          }
          if (!ids.length) return;
          fx.zone(side, ids, 'mine', n, 'cartographer');
          // The flagged conversion (js/expansions.js): a row found clear lets the 3 step on.
          if (!n && Engine.flagOn(s, side, 'cartographer') && s.turn === side) fx.memo(side, 'safeGround', k.id);
          return { ids: [k.id, trap.id], data: { kind: 'cartographer', n, rows: rows.length } };
        },
      },
    });
    defineRule({
      id: 'groundreader', always: true, seen: 'owner',
      on: {
        moved(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner !== side || !ctx.from || ctx.how !== 'step' ||
              (p.groundReads || 0) >= Engine.quirkN(s, p, 'groundreader')) return;
          const hidden = hiddenWithin(s, opponent(side), p.r, p.c, 1);
          if (!hidden.length) return;
          const n = hidden.filter(q => q.type === 'mine').length;
          fx.count(p.id, 'groundReads');
          // The flagged conversion (js/expansions.js): safe ground (no trap beside it) lets it step on.
          if (!n && Engine.flagOn(s, side, 'groundreader') && s.turn === side) fx.memo(side, 'safeGround', p.id);
          fx.zone(side, hidden.map(q => q.id), 'mine', n, 'groundreader');
          return { ids: [p.id], data: { n, total: hidden.length } };
        },
      },
    });
    defineRule({ id: 'decoy', quirk: 'decoy' });
    defineRule({ id: 'mason', quirk: 'mason' });
    defineRule({ id: 'bodyguard', quirk: 'bodyguard', seen: 'all' });

    // Captured Orders (the relic audit's rework, the Last Telegram merged in): when a horror falls to your attack, or a
    // piece of yours falls to theirs, you learn for each hidden horror beside the square whether it outranks the piece
    // that fell. A trap's kill, a draw-back, a tie or a piece that takes its killer with it (both fall) does not fire it.
    defineRule({
      id: 'capturedOrders', seen: 'all', each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece, k = ctx.killer;
          if (!k || !ctx.attacked || ctx.result !== 'attacker' || !INFO[p.type].mover || !INFO[k.type].mover) return;
          const own = p.owner === side;
          if (own ? k.owner === side : k.owner !== side) return;
          const at = lineAbove(INFO[p.type].rank);
          if (at == null) return;
          const rad = radiusOf(s, side, 'capturedOrders'), list = hiddenWithin(s, opponent(side), p.r, p.c, rad, [p.id, k.id]);
          if (!list.length) return;
          return compare(s, side, list, at, p, fx, Object.assign(own ? { own: true } : {}, rad > 1 ? { radius: rad } : null));
        },
      },
    });
    Engine.lineAbove = lineAbove;

    /* ---------- The tools (docs/ROGUELIKE.md 5: Prodding Rod, Soft Shoes, the Netmender’s Pincers) ---------- */

    // Soft Shoes (the relic audit's rework): the holder's 1s move as runners do, any distance in a straight line across
    // empty squares, and attack at the end. Public: Deduce reads Engine.farTypes, so a run by the holder's side marks
    // "a runner or a 1". One copy does all it can (a runner's reach).
    defineRule({ id: 'softShoes', seen: 'all', moves: { span: 99, types: Engine.TYPES.filter(t => INFO[t].mover && INFO[t].rank === 1) } });

    // The Netmender’s Pincers (the relic audit's rework): a horror with two or more of the holder's pieces beside it
    // fights two ranks lower (two more a copy); the rank is in the fight's growth (Engine.fightOpts), so the odds on
    // screen, the AI and the bot count it. The rule is positional so that the horrors' search builds every fight whole
    // (Engine.posRulesHeld) while it is held: the rank reads the squares beside, never one piece alone.
    defineRule({ id: 'pincer', seen: 'all', positional: () => null });
    /* The audit's new relics (docs/RELIC_AUDIT.md, phase 5c). The Iron Shutters fire as a horror attacks (js/engine.js,
     * the attack); the rest are read where they act: the Field Service Pocket Book (js/grants.js asTwo, js/revisions.js
     * bankOf), the Third Bell (js/combat.js goAgain), the Brevet Ribbon (Engine.rankNamed), the Echoing Order-Book
     * (js/grants.js grantBlocked), the Champion's Spurs (js/combat.js coordLimit), the Steel Gorget (js/engine.js decide). */
    defineRule({ id: 'ironShutters', seen: 'all' });
    /* How many of the other side's pieces stand beside p (at its square, or `at`): the Pincers bite at two. */
    Engine.pinnedBy = (s, p, at) => {
      const [r, c] = at || [p.r, p.c];
      let k = 0;
      for (const [dr, dc] of Engine.DIRS) {
        const q = Engine.inBounds(s, r + dr, c + dc) && Engine.pieceAt(s, r + dr, c + dc);
        if (q && q.alive && q.owner !== p.owner) k++;
      }
      return k;
    };

    // Prodding Rod: instead of moving, the holder's 3 (or a piece with Forgery-sense) prods one hidden enemy piece
    // beside it. A trap is revealed; anything else is marked "not a trap" (a fact, so the pencil marks only tighten).
    // The prodding piece is revealed: the act shows what it is, and the turn passes. No count of uses (no caps, the
    // owner's decision of 1 December 2026): each prod is priced by the turn and the prodder's face.
    const prodders = (view, side) => mine(view, side).filter(p => p.type === 'sapper' || Engine.hasQuirk(p, 'sense'));
    defineAction({
      id: 'prod', key: 'K', kind: 'turn', held: m => !!m.prod,
      // Combat rules (coord): the tactical action, first or after the maneuver (turnActionOpen); classic: before any move.
      // The grants flag (js/grants.js): or in place of an armed Act or Command, by a soldier its lock allows.
      canUse: (view, side) => myTurn(view, side) && ((!view.extra[side] && turnActionOpen(view, side)) || Engine.reconInGrant(view, side)) && !!view.mods[side].prod,
      // The first piece met in each straight line within n squares (n the copies held, docs/STACKING.md 8.1), if it is a
      // hidden piece of the other side's: the board's edge, a lake or any piece ends the line. One copy: beside it.
      // Combat rules (coord): never by a piece that has acted this turn.
      targets(view, side) {
        const out = [], n = Math.max(1, Math.min(7, Engine.copies(view.mods[side], 'prod')));
        const inGrant = !!(view.extra[side] && view.extra[side].armed);
        for (const p of prodders(view, side).filter(q => inGrant ? Engine.reconInGrant(view, side, q.id) : freshPiece(view, side, q.id))) for (const [dr, dc] of Engine.DIRS) {
          for (let k = 1; k <= n; k++) {
            const r = p.r + dr * k, c = p.c + dc * k;
            if (!Engine.inBounds(view, r, c) || Engine.isLake(view, r, c)) break;
            const q = Engine.pieceAt(view, r, c);
            if (!q) continue;
            if (q.alive && q.owner !== side && !q.revealed) out.push({ by: p.id, at: q.id });
            break;
          }
        }
        return out.sort((a, b) => (a.by + a.at < b.by + b.at ? -1 : 1));
      },
      apply(s, side, t, fx) {
        const p = Engine.byId(s, t.by), q = Engine.byId(s, t.at);
        const trap = q.type === 'mine';
        fx.reveal(p.id, 'act');
        if (trap) fx.reveal(q.id, 'rule');
        else fx.learn(side, q.id, ['mine'], 'prod');
        return { ids: [p.id, q.id], data: { kind: 'prod', trap, by: p.type, sense: p.type !== 'sapper' } };
      },
    });

    /* ---------- Tempo (docs/ROGUELIKE.md 5: The Hobnailed Boots, the Draft Wheel, Take Up the Sword) ---------- */

    // The Hobnailed Boots (the Grand Army's relic): one more Forward! a fight (the relic's mods.forward), and Forward! may
    // move the same piece twice when its first move is not an attack (the action's freeAfterStep). Each step is one
    // square, so nothing about either move is hidden. It fires when it made the difference: the same piece made both
    // moves, or the Forward! was the one only the Hobnailed Boots gave.
    defineRule({
      id: 'forcedMarch', seen: 'all',
      on: {
        afterMove(s, ctx, side) {
          const x = ctx.extra;
          if (ctx.side !== side || !x || x.src !== 'forward') return;
          const moved = s.movedThisTurn[side] || [];
          const same = moved.length >= 2 && moved[moved.length - 1] === ctx.mover.id && moved[moved.length - 2] === ctx.mover.id;
          if (!same && !x.bonus) return;
          return { ids: [ctx.mover.id], data: { kind: 'march', same, bonus: !!x.bonus, type: ctx.mover.type } };
        },
      },
    });

    // The Draft Wheel: every second piece of the holder's that falls (the second, the fourth, the sixth...), its
    // lowest-ranked fallen 1 or 2 stands up again, face up, on the empty square of its back row nearest where it fell.
    // Face up because both sides saw it fall. No count of uses (no caps, the owner's decision of 1 December 2026):
    // each rising is paid for by two falls. With the back row full, or no 1 or 2 fallen, the rising is owed and
    // comes with a later fall. Among several of the lowest rank, the piece that has just fallen, else the first by id.
    const RISERS = Engine.TYPES.filter(t => INFO[t].mover && (INFO[t].rank === 1 || INFO[t].rank === 2));
    // Whether Drowned will stand this fallen piece up again (read by Drowned, and by the Draft Wheel so as not to spend a
    // rising on it first): it is dead, holds Drowned with a rising left, and was not sung away by the Hymn (whose
    // vessel falls into the risen piece and is not to come back as well).
    function drownedRises(s, side, p, cause) {
      if (!p || p.owner !== side || p.alive || !Engine.hasQuirk(p, 'drowned') || s.phase !== 'battle' || cause === 'hymn') return false;
      if (!s.mods[side] || !s.mods[side].drowned) return false;
      const used = (s.memo[side] && s.memo[side].drowned) || [];
      return used.filter(x => x === p.id).length < Math.min(Engine.fightBound(s, side), Engine.quirkN(s, p, 'drowned'));
    }
    // Every second fall (the relic audit made the Draft Wheel an uncommon, by twos: docs/RELIC_AUDIT.md).
    const CONSCRIPT_EVERY = 2;
    defineRule({
      id: 'conscription', seen: 'all',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (p.owner !== side || p.type === 'banner' || s.phase !== 'battle') return;
          // Falls are counted as they happen (kept in s.memo; a fall is public), not as the dead now lying, so a
          // piece raised in between (Raise, the Restorer's mend) does not undo one of the three. owed: risings
          // earned and not yet stood up.
          const cm = (s.memo && s.memo[side] && s.memo[side].conscription) || null;
          const falls = ((cm && cm.falls) || 0) + 1;
          // Each second fall owes one rising for each copy held (docs/STACKING.md 8.1), stored within what a fight could use.
          const per = Math.min(Engine.fightBound(s, side), Engine.copies(s.mods[side], 'conscription'));
          let owed = Math.min(Engine.fightBound(s, side), ((cm && cm.owed) || 0) + (falls % CONSCRIPT_EVERY === 0 ? per : 0));
          fx.memo(side, 'conscription', { falls, owed });
          if (!owed) return;
          const dead = s.pieces.filter(q => q.owner === side && !q.alive && q.type !== 'banner');
          // The lowest first; among the lowest, the piece that has just fallen, then the first by id.
          // A piece Drowned is about to raise is left to it (its rising is its own; this one goes to another).
          const pool = dead.filter(q => RISERS.indexOf(q.type) >= 0 && !(q === p && (drownedRises(s, side, q, ctx.cause) || hollowReturns(s, side, q, ctx.cause)))).sort((a, b) => INFO[a.type].rank - INFO[b.type].rank ||
            (a === p ? -1 : b === p ? 1 : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
          const out = [], taken = [];
          // The evolutions (js/catalog-relics.js, docs/RELIC_CATALOG.md): the Spare Slips stands up the next lowest
          // fallen 1s and 2s with each conscript (a copy each, where there is room; they are no conscripts themselves, so
          // they bring no more and owe nothing); the Picked Slips lends each conscript the abilities the run planned for
          // it as the fight started (memo.chosenMuster, yours alone; the first rising only) and keeps it a free step.
          const people = Math.min(Engine.fightBound(s, side), Engine.copies(s.mods[side], 'peoplesMuster'));
          const chosen = Math.min(Engine.fightBound(s, side), Engine.copies(s.mods[side], 'chosenMuster'));
          const raised = new Set();
          const plan = chosen ? Object.assign({}, (s.memo[side] && s.memo[side].chosenMuster) || {}) : null;
          const bank = [];
          for (const q of pool) {
            if (!owed) break;
            if (raised.has(q.id)) continue;
            const at = Engine.backSquareNear(s, side, q.r, q.c, taken);
            if (!at) break;
            taken.push(at);
            raised.add(q.id);
            fx.enter(side, q.id, { revealed: true, at });
            owed--;
            out.push({ ids: [q.id], data: { kind: 'conscript', type: q.type, at, falls } });
            if (chosen) {
              const lent = (plan[q.id] || []).slice(0, chosen);
              for (const quirk of lent) fx.lend(q.id, quirk);
              delete plan[q.id];
              bank.push(Object.assign({ src: 'chosenMuster', type: 'step', by: q.id, free: true }, chosen > 1 ? { n: chosen } : {}));
              out.push({ rule: 'chosenMuster', ids: [q.id], data: { type: q.type, n: lent.length } });
            }
            for (let k = 0; k < people; k++) {
              const x = pool.find(y => !raised.has(y.id));
              const at2 = x && Engine.backSquareNear(s, side, x.r, x.c, taken);
              if (!at2) break;
              taken.push(at2);
              raised.add(x.id);
              fx.enter(side, x.id, { revealed: true, at: at2 });
              out.push({ rule: 'peoplesMuster', ids: [x.id], data: { type: x.type, at: at2 } });
            }
          }
          if (!out.length) return;
          fx.memo(side, 'conscription', { falls, owed });
          if (chosen) fx.memo(side, 'chosenMuster', plan);
          if (bank.length) fx.memo(side, 'bank', ((s.memo[side] && s.memo[side].bank) || []).concat(bank));
          return out;
        },
      },
    });
    Engine.CONSCRIPT_EVERY = CONSCRIPT_EVERY;

    // Take Up the Sword: when one of the holder's 5s, 6s or 7s is destroyed, on the holder's next turn one of its pieces that
    // stood beside it may move twice (one avenger; it does not stack: a second officer falling before then only adds
    // its neighbours to the same chance). Every living piece of the holder beside it is listed, traps and the Volume
    // too (one that cannot move simply never moves): the list and its count are public, and leaving out the ones
    // that cannot move would tell the other side which hidden pieces are traps. Kept in s.memo (public): { among, on }, live on the holder's turn whose
    // count of finished turns is `on`. After the avenger's first move that turn the second is armed (the arm guard
    // grants it only with a legal move); the chance lapses at the end of that turn.
    const vengeanceOf = (s, side) => (s.memo && s.memo[side] && s.memo[side].vengeance) || null;
    const liveTurn = (s, side) => ((s.moves && s.moves[side]) || 0) + (s.turn === side ? 1 : 0);
    // Whether Take Up the Sword arms an extra move after this move (afterMove's ctx): 'chain' for the next link of a counted
    // chain, 'first' for the avenger's first move, else false. Fleet reads it too: both rules arm from the same
    // afterMove, before either arm is applied, so Fleet stands aside when Take Up the Sword’s move is owed (its run again
    // waits for a later run, Take Up the Sword move itself included).
    const avengeArms = (s, ctx, side) => {
      const m = ctx.mover, x = ctx.extra;
      if (!m || ctx.side !== side || s.turn !== side) return false;
      // The action economy (js/grants.js): with the grants flag an armed extra move no longer stops the avenger; its
      // move waits behind it.
      if (x && x.src === 'vengeance' && x.left > 0) return m.alive && !Engine.grantBlocked(s, side, 'vengeance', ctx, s.extra[side]) && x.lock.only === m.id ? 'chain' : false;
      const v = vengeanceOf(s, side);
      if (!v || v.on !== ((s.moves && s.moves[side]) || 0)) return false;
      if (!m.alive || v.among.indexOf(m.id) < 0 || Engine.grantBlocked(s, side, 'vengeance', x && x.src === 'vengeance' ? null : ctx, s.extra[side])) return false;
      if ((s.movedThisTurn[side] || []).filter(id => id === m.id).length !== 1) return false;
      return 'first';
    };
    Engine.avengeArms = avengeArms;
    defineRule({
      id: 'vengeance', seen: 'all',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          // A fall with no killer (the Drowning Vault's sea, Seen Is Spent's toll) has no one to avenge.
          if (p.owner !== side || !(INFO[p.type] && INFO[p.type].mover && Engine.rankNamed(s, side, p, 5, 7, 'vengeance')) || s.phase !== 'battle' || (!ctx.killer && (ctx.cause === 'drown' || ctx.cause === 'spent'))) return;
          const ids = [];
          for (const [dr, dc] of Engine.DIRS) {
            const q = Engine.pieceAt(s, p.r + dr, p.c + dc);
            if (q && q.alive && q.owner === side) ids.push(q.id);
          }
          if (!ids.length) return;
          const on = liveTurn(s, side), cur = vengeanceOf(s, side);
          const among = cur && cur.on === on ? cur.among.concat(ids.filter(id => cur.among.indexOf(id) < 0)) : ids;
          fx.memo(side, 'vengeance', { among: among.sort(), on, fell: p.type });
          return { ids: [p.id].concat(ids.sort()), data: { kind: 'vengeance', fell: p.type, n: ids.length, stacked: !!(cur && cur.on === on) } };
        },
        afterMove(s, ctx, side, fx) {
          const m = ctx.mover, x = ctx.extra, will = avengeArms(s, ctx, side);
          if (!will) return;
          // A chain (docs/STACKING.md 7.8): with n copies the avenger moves 1 + n times, each extra move armed after the
          // last, counting itself down (`left`); it passes the three-moves-a-turn limit, bounded by chainBound, and from
          // its second extra move on it may be stood down (the action standDown).
          if (will === 'chain') {
            fx.arm(side, { lock: { only: m.id }, src: 'vengeance', counted: true, left: x.left - 1, standDown: true });
            return { ids: [m.id], data: { kind: 'avenge', type: m.type, chain: true, left: x.left } };
          }
          fx.memo(side, 'vengeance', null);
          const n = Math.min(Engine.chainBound(s, side), Engine.copies(s.mods[side], 'vengeance'));
          fx.arm(side, n > 1 ? { lock: { only: m.id }, src: 'vengeance', counted: true, left: n - 1 } : { lock: { only: m.id }, src: 'vengeance' });
          return { ids: [m.id], data: { kind: 'avenge', type: m.type } };
        },
        turnEnd(s, ctx, side, fx) {
          const v = vengeanceOf(s, side);
          if (ctx.side === side && v && v.on < ((s.moves && s.moves[side]) || 0)) fx.memo(side, 'vengeance', null);
        },
      },
    });
    /* The pieces of `side` that may move twice in its next turn by public rules (for the AI's threat count, which
     * reads only a view): every piece while the Hobnailed Boots has a Forward! left, else Take Up the Sword’s avengers. Returns
     * { all: bool, ids: [] }. */
    // times (only when above two): how many moves such a piece may make in that turn (Take Up the Sword’s chain held more than
    // once: 1 + its copies, public; docs/STACKING.md 7.8). Without it, two.
    Engine.doubleMovers = (view, side) => {
      const m = view.mods && view.mods[side], u = view.uses && view.uses[side];
      if (m && m.forcedMarch && u && u.forward > 0) return { all: true, ids: [] };
      // The side's next (or current) turn is the one whose count of finished turns is view.moves[side].
      const v = view.memo && view.memo[side] && view.memo[side].vengeance;
      const on = v && v.on === ((view.moves && view.moves[side]) || 0);
      const n = on ? Math.min(Engine.chainBound(view, side), Engine.copies(m, 'vengeance')) : 0;
      return Object.assign({ all: false, ids: on ? v.among.slice() : [] }, n > 1 ? { times: 1 + n } : {});
    };

    /* ---------- Deception (docs/ROGUELIKE.md 5 and 3.6, roguelike pass 5) ----------
     * Every unseen trade goes through Engine.trade, which rewrites what the other side knows over the public set of
     * pieces that could have traded (marks loosen, never lie). The trades a side holds are offered by one action,
     * Trade (key I): each source is a record { id (its rule), held(mods), targets(view, side), eligible(s, side, t),
     * known?, volume?, trap? } added by Engine.defineTrade. A target is { src, a, b, swap }: swap false is a feint,
     * both go face down and nothing is traded, which the other side cannot tell from a trade (where the pair is
     * public, a trade that always traded would name where the revealed piece went). The partner rules: a trap or the
     * Volume is never traded, except the Coal-Hole Cover’s trap and the False-Bottomed Valise’s Volume (their sources say so). */
    const TRADES = [];
    Engine.TRADES = TRADES;
    Engine.defineTrade = t => {
      if (!t || !t.id || !Engine.RULES[t.id] || TRADES.some(x => x.id === t.id)) throw new Error('Bad or repeated trade: ' + (t && t.id));
      TRADES.push(t);
      return t;
    };
    const tradeTarget = (src, a, b, swap) => ({ src, a, b, swap: swap !== false });
    Engine.tradeTarget = tradeTarget;

    // The Wreckers’ False Light: the holder's traps wear disguises free of its count, and one may wear the Volume's face
    // (Engine.canMask); the other side's marks doubt every face from the start (Deduce's opts.shownMay, from the
    // public mod). The rule fires when a dressed trap is attacked, so the report names the face that was a trap: it
    // took the attacker (held), the attacker drew back from it (drew: the trap stands), or the attacker cleared it.
    defineRule({
      id: 'falseColors', seen: 'all',
      on: {
        attackResolved(s, ctx, side) {
          const q = ctx.defender;
          if (!q || q.owner !== side || q.type !== 'mine' || !ctx.defMask) return;
          return { ids: [q.id, ctx.attacker.id], data: { kind: 'falseColors', face: ctx.defMask, att: ctx.attacker.type, held: ctx.result === 'defender', drew: ctx.result === 'withdrew' } };
        },
      },
    });

    // The Informer’s Letters: once a fight, free of the turn, a revealed piece of the holder's and an unmoved hidden
    // piece of its within two squares go face down, traded or not as the holder chooses, unseen. Neither may be a trap or the
    // Volume, and the partner wears no disguise (a face that came off would show which). The pair is public, so the
    // other side keeps "one of these two is the revealed rank" (a zone), what it knew of both, and the partner rule
    // itself (neither is a trap or the Volume: opts.known). It differs from the Burglars' sleight, which never
    // touches a revealed piece.
    // Twice a fight a copy (the relic audit took the Painted-Over Portrait into it: docs/RELIC_AUDIT.md).
    defineRule({ id: 'counterintel', seen: 'all', uses: m => Math.min(Engine.MANY, 2 * Engine.copies(m, 'counterintel')) });
    const CI_NOT = ['mine', 'banner'];
    // The partner stands within two squares, counting steps (roguelike pass 5, bot stage: beside it alone, the bot
    // found a partner in under a fight in five; within two, in one in three; HANDOFF.md).
    const CI_REACH = 2;
    Engine.defineTrade({
      id: 'counterintel', held: m => !!m.counterintel, known: CI_NOT,
      targets(view, side) {
        if (!((view.uses[side] && view.uses[side].counterintel) > 0)) return [];
        const out = [];
        for (const a of mine(view, side)) {
          if (!a.revealed || CI_NOT.indexOf(a.type) >= 0) continue;
          for (const b of view.pieces) {
            if (b === a || b.owner !== side || !b.alive || b.revealed || b.moved || b.mask || CI_NOT.indexOf(b.type) >= 0) continue;
            if (Math.abs(a.r - b.r) + Math.abs(a.c - b.c) > CI_REACH) continue;
            out.push(tradeTarget('counterintel', a.id, b.id, true), tradeTarget('counterintel', a.id, b.id, false));
          }
        }
        return out;
      },
      eligible: (s, side, t) => [t.a, t.b],
    });

    // What the other side sees as a piece of `side` that may have traded: unmoved and hidden as far as it knows (a
    // disguise looks like a face known from the start, an unreadable side's pieces all look unmoved). The partner
    // rules are the holder's own, so traps and the Volume are counted too (Engine.sleightEligible).
    const unseenIds = (s, side) => Engine.sleightEligible(s, side);
    const dist = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c);
    // A partner: an unmoved, hidden, undisguised piece of the holder's, never a trap or the Volume (the partner rules).
    const partnerOk = (b, side) => b && b.owner === side && b.alive && !b.revealed && !b.moved && !b.mask && b.type !== 'mine' && b.type !== 'banner';
    // A chance a rule readies for the holder's next turn (the Coal-Hole Cover, the Thimblerigger’s Cups): kept in s.memo (public), live on
    // the holder's turn whose count of finished turns is `on`, and lapsing when that turn ends. A piece shown as the
    // fight starts is ready on its side's first turn.
    const nextTurn = (s, side, start) => start ? ((s.moves && s.moves[side]) || 0) : liveTurn(s, side);
    const readyOn = (view, side, key) => {
      const m = view.memo && view.memo[side] && view.memo[side][key];
      return m && m.on === ((view.moves && view.moves[side]) || 0) && myTurn(view, side) ? m : null;
    };
    // A chance readied during the holder's own turn while one is live (the Thimblerigger’s Cups: an Eye or a rule shows a piece
    // between Forward!'s two moves) is for the next turn, and waits beside the live one in `later`, so the live one
    // is not lost before its turn ends; when that turn ends, `later` takes its place.
    const lapse = key => function (s, ctx, side, fx) {
      const m = s.memo && s.memo[side] && s.memo[side][key], now = (s.moves && s.moves[side]) || 0;
      if (ctx.side === side && m && m.on < now) fx.memo(side, key, m.later && m.later.on >= now ? m.later : null);
    };

    // The ready traps of the Coal-Hole Cover memo: { ids, on } since save version 6, { id, on } before (docs/STACKING.md 3.5).
    const pitIds = m => (m ? (Array.isArray(m.ids) ? m.ids : m.id != null ? [m.id] : []) : []);
    // The Coal-Hole Cover: once a fight, when one of the holder's traps destroys an attacker, on the holder's next turn it may
    // trade places, unseen, with an unmoved hidden piece of the holder's beside it (never another trap or the Volume;
    // no disguise). The other side's notes are rewritten over the trap and every piece beside it that it sees as
    // unmoved and hidden: at least one of them is a trap, and what it knew of them is kept where true of all.
    defineRule({
      id: 'coveredPit', seen: 'all', uses: m => Engine.copies(m, 'coveredPit'),
      on: {
        attackResolved(s, ctx, side, fx) {
          const q = ctx.defender;
          if (!q || q.owner !== side || q.type !== 'mine' || ctx.result !== 'defender' || s.phase !== 'battle') return;
          if (!(Engine.usesLeft(s, side, 'coveredPit') > 0)) return;
          // The memo holds a list of ready traps (docs/STACKING.md 3.5), as many as the uses left, the latest last: one copy
          // readies the latest trap, as ever.
          const on = nextTurn(s, side), cur = s.memo && s.memo[side] && s.memo[side].coveredPit;
          const keep = cur && cur.on === on ? pitIds(cur).filter(id => id !== q.id) : [];
          fx.memo(side, 'coveredPit', { ids: keep.concat([q.id]).slice(-Engine.usesLeft(s, side, 'coveredPit')), on });
        },
        turnEnd: lapse('coveredPit'),
      },
    });
    Engine.defineTrade({
      id: 'coveredPit', held: m => !!m.coveredPit, trap: true,
      used(s, side, t, fx) {
        const m = s.memo[side] && s.memo[side].coveredPit, ids = m ? pitIds(m).filter(id => id !== t.a) : [];
        fx.memo(side, 'coveredPit', ids.length ? { ids, on: m.on } : null);
      },
      targets(view, side) {
        const m = readyOn(view, side, 'coveredPit');
        if (!m || !(Engine.usesLeft(view, side, 'coveredPit') > 0)) return [];
        const out = [];
        for (const id of pitIds(m)) {
          const a = view.pieces.find(p => p.id === id);
          if (!a || !a.alive || a.owner !== side || a.type !== 'mine') continue;
          for (const [dr, dc] of Engine.DIRS) {
            const b = Engine.pieceAt(view, a.r + dr, a.c + dc);
            if (partnerOk(b, side)) out.push(tradeTarget('coveredPit', a.id, b.id, true), tradeTarget('coveredPit', a.id, b.id, false));
          }
        }
        return out;
      },
      eligible(s, side, t) {
        const a = Engine.byId(s, t.a), u = unseenIds(s, side);
        return [t.a].concat(s.pieces.filter(p => p.owner === side && p.alive && p !== a && dist(p, a) === 1 && u.indexOf(p.id) >= 0).map(p => p.id));
      },
    });

    // The False-Bottomed Valise (the Burglars): once a fight, while the holder's Volume is hidden, it trades places unseen with
    // an unmoved hidden piece of the holder's within two squares (counting steps; never a trap; no disguise). The
    // other side's notes are rewritten over every piece it sees as unmoved and hidden, wherever the Volume stands, so
    // the set tells nothing of its square. The one Volume relocation a fight (Engine.trade counts it). A Volume the
    // tide has shown stays where it is.
    defineRule({ id: 'elasticDefense', seen: 'all', uses: m => Engine.copies(m, 'elasticDefense') });
    Engine.defineTrade({
      id: 'elasticDefense', held: m => !!m.elasticDefense, volume: true,
      targets(view, side) {
        if (!(Engine.usesLeft(view, side, 'elasticDefense') > 0)) return [];
        const a = view.pieces.find(p => p.owner === side && p.alive && p.type === 'banner' && !p.revealed);
        if (!a) return [];
        const out = [];
        for (const b of mine(view, side)) if (b !== a && dist(a, b) <= 2 && partnerOk(b, side)) out.push(tradeTarget('elasticDefense', a.id, b.id, true), tradeTarget('elasticDefense', a.id, b.id, false));
        return out;
      },
      eligible: (s, side) => unseenIds(s, side),
    });

    // The Thimblerigger’s Cups: when one of the holder's pieces is revealed without a fight (as the fight starts, by an Eye, a
    // twist or a rule; never the tide, which shows only the Volume), on the holder's next turn it may trade places,
    // unseen, with an unmoved hidden piece of the holder's within two squares (never a trap or the Volume, on either
    // side; no disguise). No count: every such reveal readies one. The other side's notes are rewritten over the
    // revealed piece and every piece within two squares of it that it sees as unmoved and hidden: at least one of
    // them is the revealed rank.
    // The Thimblerigger’s Cups’ reach: two squares at one copy, one more for each copy (docs/STACKING.md 8.1); targets and the set the
    // other side's notes are rewritten over read the same reach.
    const shellReach = (v, side) => 1 + Math.max(1, Math.min(v.rows + v.cols, Engine.copies(v.mods && v.mods[side], 'shellGame')));
    defineRule({
      id: 'shellGame', seen: 'all', each: 'piece',
      on: {
        revealed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner !== side || ctx.cause === 'fight' || ctx.cause === 'tide' || p.type === 'mine' || p.type === 'banner') return;
          const on = nextTurn(s, side, ctx.cause === 'start'), cur = s.memo && s.memo[side] && s.memo[side].shellGame;
          const add = m => ({ ids: (m && m.on === on ? m.ids.filter(id => id !== p.id) : []).concat([p.id]).sort(), on });
          // The live chance (this turn's) stays while its turn lasts; the new one waits for the next (lapse).
          const live = cur && cur.on < on && cur.on === ((s.moves && s.moves[side]) || 0) && s.turn === side;
          if (cur && cur.on === on) fx.memo(side, 'shellGame', Object.assign({}, cur, add(cur)));
          else if (live) fx.memo(side, 'shellGame', Object.assign({}, cur, { later: add(cur.later) }));
          else fx.memo(side, 'shellGame', add(null));
        },
        turnEnd: lapse('shellGame'),
      },
    });
    Engine.defineTrade({
      id: 'shellGame', held: m => !!m.shellGame,
      used(s, side, t, fx) {
        const m = s.memo[side] && s.memo[side].shellGame, ids = m ? m.ids.filter(id => id !== t.a) : [];
        fx.memo(side, 'shellGame', ids.length ? Object.assign({}, m, { ids }) : (m && m.later) || null);
      },
      targets(view, side) {
        const m = readyOn(view, side, 'shellGame');
        if (!m) return [];
        const out = [];
        for (const id of m.ids) {
          const a = view.pieces.find(p => p.id === id);
          if (!a || !a.alive || a.owner !== side || !a.revealed || a.type === 'mine' || a.type === 'banner') continue;
          for (const b of mine(view, side)) if (b !== a && dist(a, b) <= shellReach(view, side) && partnerOk(b, side)) out.push(tradeTarget('shellGame', a.id, b.id, true), tradeTarget('shellGame', a.id, b.id, false));
        }
        return out;
      },
      eligible(s, side, t) {
        const a = Engine.byId(s, t.a), u = unseenIds(s, side);
        return [t.a].concat(s.pieces.filter(p => p.owner === side && p.alive && p !== a && dist(p, a) <= shellReach(s, side) && u.indexOf(p.id) >= 0).map(p => p.id));
      },
    });

    /* ---------- Intelligence and the reveal power-ups (docs/ROGUELIKE.md 5, roguelike pass 6) ----------
     * The Pilot’s Sounding Lead and the Runner’s Field Notes tell what never names a piece (a count over a row, a comparison); the Missing Courier’s
     * Dispatch and the Masonry Lens show a piece outright, each priced in sanity by the run (Run: C.SANITY.dispatch and
     * C.SANITY.turnedEye, paid as Steel's is and felt by the grief masters), with no count of uses (no caps, the owner's
     * decisions of 1 December 2026): each use has its own price and moment. Every reveal goes through fx.reveal, and
     * none can show the Volume: The Missing Courier’s Dispatch never reaches the other side's back row, and the Masonry Lens’ Eyes stand off
     * it. A piece the other side sees as hidden is one neither face up nor wearing a face (a disguise looks like a face
     * known from the start, so a rule that counted it would tell which faces are false). */
    const seenHidden = p => p && p.alive && !p.revealed && !p.mask;

    // The Pilot’s Sounding Lead: once a fight, instead of moving, a 3 of the holder's surveys: for each of the other side's
    // two deployment rows, the holder learns how many traps stand among the pieces there it sees as hidden (a zone:
    // exactly n of them). Rows, not halves: the Volume always stands on its back row, so the count never points at
    // its side of the board. The surveying 3 is revealed (the act shows what it is), and the turn passes.
    defineAction({
      id: 'survey', key: 'Y', kind: 'turn', uses: m => Engine.copies(m, 'survey'),
      // Combat rules (coord): the tactical action, by a 3 that has not acted this turn (turnActionOpen, freshPiece).
      canUse: (view, side) => myTurn(view, side) && ((!view.extra[side] && turnActionOpen(view, side)) || Engine.reconInGrant(view, side)) && (view.uses[side].survey || 0) > 0,
      targets: (view, side) => mine(view, side).filter(p => p.type === 'sapper' && (view.extra[side] && view.extra[side].armed ? Engine.reconInGrant(view, side, p.id) : freshPiece(view, side, p.id))).map(p => p.id).sort(),
      apply(s, side, id, fx) {
        const p = Engine.byId(s, id), o = opponent(side);
        fx.reveal(p.id, 'act');
        // A new survey replaces the counts the side's older surveys left (docs/STACKING.md 8.1): the zones stay few.
        fx.unzone(side, 'survey');
        const rows = [Engine.frontRow(s, o), Engine.backRow(s, o)].map(r => {
          const ids = s.pieces.filter(q => q.owner === o && q.r === r && seenHidden(q)).map(q => q.id).sort();
          const n = ids.filter(x => Engine.byId(s, x).type === 'mine').length;
          if (ids.length) fx.zone(side, ids, 'mine', n, 'survey');
          return { n, of: ids.length };
        });
        fx.spend(side, 'survey');
        return { ids: [p.id], data: { kind: 'survey', by: p.type, front: rows[0], back: rows[1] } };
      },
    });

    // The Runner’s Field Notes: at placement, for each runner the holder fields, it picks one hidden piece on the other side's
    // front row (the deploy action 'scout', key U; the other side is placed first, so a square names a piece); as the
    // fight starts it learns for each whether it is rank 4 or higher (a comparison, as the Gamekeeper’s Tripwire’s). No other count:
    // the runners are the price (the owner's no-caps rule; the plan's "up to three" is dropped).
    const scoutPicks = (s, side) => ((s.deployChoices && s.deployChoices[side]) || []).filter(c => c.id === 'scout').map(c => c.target);
    // One pick for each runner fielded, times the copies held (docs/STACKING.md 8.1); the front row bounds what is picked.
    const scoutRoom = (s, side) => ((s.armies && s.armies[side] && s.armies[side].runner) || 0) * Math.max(1, Math.min(16, Engine.copies(s.mods && s.mods[side], 'scoutReport')));
    Engine.scoutPicks = scoutPicks;
    Engine.scoutRoom = scoutRoom;
    defineAction({
      id: 'scout', key: 'U', kind: 'deploy', held: m => !!m.scoutReport,
      canUse: (view, side) => view.phase === 'deploy' && !!view.mods[side].scoutReport && scoutRoom(view, side) > 0,
      // Every piece of the other side's on its front row that the holder sees as hidden; a second pick of one takes
      // it back.
      targets(view, side) {
        const o = opponent(side), fr = Engine.frontRow(view, o);
        return view.pieces.filter(p => p.owner === o && p.r === fr && seenHidden(p)).map(p => p.id).sort();
      },
      apply(s, side, id) {
        const cur = s.deployChoices[side], i = cur.findIndex(c => c.id === 'scout' && c.target === id);
        if (i >= 0) { cur.splice(i, 1); return true; }
        if (scoutPicks(s, side).length >= scoutRoom(s, side)) return false;
        cur.push({ id: 'scout', target: id });
        return true;
      },
    });
    defineRule({
      id: 'scoutReport', seen: 'all',
      on: {
        deploy(s, ctx, side, fx) {
          const o = opponent(side), fr = Engine.frontRow(s, o);
          const list = scoutPicks(s, side).slice(0, scoutRoom(s, side)).map(id => Engine.byId(s, id))
            .filter((q, i, a) => q && q.owner === o && q.r === fr && seenHidden(q) && a.indexOf(q) === i);
          if (!list.length) return;
          return compare(s, side, list.sort((a, b) => (a.id < b.id ? -1 : 1)), 4, null, fx, { kind: 'scout', of: scoutRoom(s, side) });
        },
      },
    });

    // The Missing Courier’s Dispatch: when one of the holder's runners falls, on the holder's next turn (a chance kept in the memo,
    // public, lapsing when that turn ends, as the Coal-Hole Cover’s) it may reveal one hidden piece of the other side's within
    // two squares of where the runner fell: not its killer, never one on the other side's back row (where the Volume
    // stands), free of the turn. The run charges its sanity for each (C.SANITY.dispatch). No count: every runner that
    // falls with a piece in reach readies one.
    const DISPATCH_REACH = 2;
    const dispatchCands = (v, side, at, killer) => {
      const o = opponent(side), br = Engine.backRow(v, o);
      return v.pieces.filter(q => q.owner === o && seenHidden(q) && q.id !== killer && q.r !== br &&
        Math.abs(q.r - at[0]) + Math.abs(q.c - at[1]) <= DISPATCH_REACH).sort((a, b) => (a.id < b.id ? -1 : 1));
    };
    Engine.dispatchCands = dispatchCands;
    defineRule({
      id: 'lastDispatch', seen: 'all', each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner !== side || p.type !== 'runner' || s.phase !== 'battle') return;
          const killer = ctx.killer ? ctx.killer.id : null, at = [p.r, p.c];
          if (!dispatchCands(s, side, at, killer).length) return;
          const on = nextTurn(s, side), cur = s.memo && s.memo[side] && s.memo[side].lastDispatch;
          // Each runner's word is one entry with the sights it has left (`left`: one, at one copy).
          const left = Math.max(1, Math.min(Engine.fightBound(s, side), Engine.copies(s.mods[side], 'lastDispatch')));
          const add = m => ({ list: (m && m.on === on ? m.list : []).concat([{ at, killer, left }]), on });
          // A chance live this turn stays while its turn lasts; one readied in the holder's own turn waits for the next.
          const live = cur && cur.on < on && cur.on === ((s.moves && s.moves[side]) || 0) && s.turn === side;
          if (cur && cur.on === on) fx.memo(side, 'lastDispatch', Object.assign({}, cur, add(cur)));
          else if (live) fx.memo(side, 'lastDispatch', Object.assign({}, cur, { later: add(cur.later) }));
          else fx.memo(side, 'lastDispatch', add(null));
          return { ids: [p.id], data: { kind: 'ready', at, now: on === ((s.moves && s.moves[side]) || 0) && s.turn !== side } };
        },
        turnEnd: lapse('lastDispatch'),
      },
    });
    defineAction({
      id: 'dispatch', key: 'U', kind: 'free', held: m => !!m.lastDispatch,
      canUse: (view, side) => myTurn(view, side) && !!readyOn(view, side, 'lastDispatch'),
      // { k: which runner's word (the memo's list), at: the piece to reveal }.
      targets(view, side) {
        const m = readyOn(view, side, 'lastDispatch');
        if (!m) return [];
        const out = [];
        m.list.forEach((d, k) => { for (const q of dispatchCands(view, side, d.at, d.killer)) out.push({ k, at: q.id }); });
        return out;
      },
      apply(s, side, t, fx) {
        const m = s.memo[side].lastDispatch, d = m.list[t.k], q = Engine.byId(s, t.at);
        const shown = fx.reveal(q.id, 'rule');
        // A word with sights left stays; its last sight spends it (an entry saved before version 6 has one).
        const list = [];
        m.list.forEach((x, i) => { if (i !== t.k) list.push(x); else if ((x.left || 1) > 1) list.push(Object.assign({}, x, { left: x.left - 1 })); });
        fx.memo(side, 'lastDispatch', list.length ? Object.assign({}, m, { list }) : m.later || null);
        return shown ? { rule: 'lastDispatch', ids: [q.id], data: { kind: 'dispatch', type: q.type, at: d.at.slice() } }
          : { rule: 'lastDispatch', data: { kind: 'blocked' } };
      },
    });

    // The Masonry Lens: the holder's switch (the deploy action 'eyes', key E at placement; mods.eyesTurned) turns the Eyes in
    // the Wall on the other side for the fight. From the first move on, after every move, each open Eye reveals the
    // first hidden piece of the other side's that stands beside it (the piece that has just moved, else the first by
    // id), then closes for the fight (the memo's `closed`, public). The Eyes stand in the middle rows, off every back
    // row, so they never show the Volume. The run charges its sanity for each sight (C.SANITY.turnedEye). No count
    // beyond the Eyes themselves: one sight each.
    defineAction({
      id: 'eyes', key: 'E', kind: 'deploy', held: m => Engine.turnsEyes(m),
      canUse: (view, side) => view.phase === 'deploy' && Engine.turnsEyes(view.mods[side]),
      targets: () => [true, false],
      apply(s, side, on) { s.mods[side].eyesTurned = !!on; return true; },
    });
    defineRule({
      id: 'turnedEye', mod: 'eyesTurned', seen: 'all', depth: 1,
      on: {
        afterMove(s, ctx, side, fx) {
          if (s.phase !== 'battle' || !Engine.turnsEyes(s.mods[side]) || Engine.eyesTurner(s) !== side) return;
          const o = opponent(side), m = s.memo && s.memo[side] && s.memo[side].turnedEye;
          // The Eyes never see the pieces of a side that holds the Hand Mirror, whoever turned them (docs/STACKING.md 7.7).
          if (s.mods[o] && s.mods[o].mirror) return;
          const seen = Engine.eyeSeen(m), sights = Engine.eyeSights(s, side), taken = [], out = [];
          for (const [r, c] of s.eyes || []) {
            if (side === 'player' && out.length >= ctx.playerEyeSights) break;
            if ((seen[r + ',' + c] || 0) >= sights) continue;
            const beside = [];
            for (const [dr, dc] of Engine.DIRS) {
              const q = Engine.inBounds(s, r + dr, c + dc) && Engine.pieceAt(s, r + dr, c + dc);
              if (q && q.owner === o && q.alive && !q.revealed && !Engine.abilityHeld(s, q, 'lidless') && taken.indexOf(q.id) < 0) beside.push(q);
            }
            if (!beside.length) continue;
            const q = beside.find(x => ctx.mover && x.id === ctx.mover.id) || beside.sort((a, b) => (a.id < b.id ? -1 : 1))[0];
            taken.push(q.id);
            fx.reveal(q.id, 'eye');
            seen[r + ',' + c] = (seen[r + ',' + c] || 0) + 1;
            out.push({ ids: [q.id], data: { kind: 'sight', at: [r, c], type: q.type } });
          }
          if (!out.length) return;
          fx.memo(side, 'turnedEye', { seen });
          return out;
        },
      },
    });

    /* ---------- Fortification and engineering (docs/ROGUELIKE.md 5, roguelike pass 6) ----------
     * Engineer's Kit changes the ground (fx.terrain), Salt Circle bends the fight at the Volume (a combat stage), and
     * the Gull Row Wards lets traps run (a movement rule). All three are public: the ground is on both views, the circle's
     * charge is a public counter, and the movement rule is the holder's public mod (Deduce reads Engine.staticSteps and
     * Engine.farTypes, so a piece that has moved, or run, may still be a trap to the other side's marks). */

    // Engineer's Kit: once a fight, instead of moving, a 3 of the holder's raises a barricade on an empty square beside
    // it, or clears a square of shelving, water or barricade beside it. Never an Eye, never in a deployment row, and a
    // barricade never cuts the board in two: every open square must still reach every other (pieces aside), so no
    // piece is walled off and the two sides always meet. Nor is one raised that would leave either side nothing to do:
    // its holder must keep a legal move (its own pieces are known to it), and the other side a piece that may move
    // (hidden, or a known mover) with an empty square or a piece of the holder's beside it. The 3 is revealed (the
    // act shows what it is) and the turn passes. What it raised and cleared is kept in the memo (public), for the
    // board's drawing; the ground itself is the lake grid both views copy.
    const midRow = (v, r) => r >= v.deployRows && r < v.rows - v.deployRows;
    const eyeAt = (v, r, c) => (v.eyes || []).some(([er, ec]) => er === r && ec === c);
    // Do the open squares of a lake grid make one region (pieces aside)?
    function oneRegion(v, grid) {
      let total = 0, start = -1;
      for (let i = 0; i < grid.length; i++) if (grid[i] !== 1) { total++; if (start < 0) start = i; }
      if (!total) return false;
      const seen = new Uint8Array(grid.length), stack = [start];
      seen[start] = 1;
      let n = 0;
      while (stack.length) {
        const i = stack.pop(), r = Math.floor(i / v.cols), c = i % v.cols;
        n++;
        for (const [dr, dc] of Engine.DIRS) {
          const r2 = r + dr, c2 = c + dc;
          if (r2 < 0 || r2 >= v.rows || c2 < 0 || c2 >= v.cols) continue;
          const j = r2 * v.cols + c2;
          if (grid[j] !== 1 && !seen[j]) { seen[j] = 1; stack.push(j); }
        }
      }
      return n === total;
    }
    Engine.oneRegion = oneRegion;
    // A barricade on (r, c), tried on the holder's view: the board stays whole and both sides keep something to do.
    function barricadeKeeps(view, side, r, c) {
      const grid = view.lakeGrid.slice();
      grid[r * view.cols + c] = 1;
      if (!oneRegion(view, grid)) return false;
      const v = Object.assign({}, view, { lakeGrid: grid, extra: { player: null, enemy: null } });
      if (!Engine.legalMoves(v, side).length) return false;
      const o = opponent(side);
      return v.pieces.some(q => {
        if (q.owner !== o || !q.alive || (q.revealed && q.type && !(INFO[q.type].mover || q.type === 'mine' && Engine.trapsWalk(v.mods[o])))) return false;
        return Engine.DIRS.some(([dr, dc]) => {
          const r2 = q.r + dr, c2 = q.c + dc;
          if (!Engine.inBounds(v, r2, c2) || Engine.isLake(v, r2, c2)) return false;
          const x = Engine.pieceAt(v, r2, c2);
          return !x || x.owner === side;
        });
      });
    }
    Engine.barricadeKeeps = barricadeKeeps;
    // The squares a side's Engineer's Kit raised (still standing) and cleared, from its memo (public).
    Engine.barricades = s => {
      const out = [];
      for (const side of ['player', 'enemy']) {
        const m = s.memo && s.memo[side] && s.memo[side].fortify;
        for (const [r, c] of (m && m.raised) || []) if (Engine.isLake(s, r, c) && !out.some(x => x[0] === r && x[1] === c)) out.push([r, c]);
      }
      return out;
    };
    const masonLeft = (s, side, id) => {
      const m = s.memo && s.memo[side] && s.memo[side].mason;
      if (!m || m[id] == null) return 0;
      return m[id];
    };
    const fortifyPiece = (view, side, p, out) => {
      for (const [dr, dc] of Engine.DIRS) {
        const r = p.r + dr, c = p.c + dc;
        if (!Engine.inBounds(view, r, c) || !midRow(view, r) || eyeAt(view, r, c)) continue;
        if (Engine.isLake(view, r, c)) out.push({ by: p.id, r, c, raise: false });
        else if (!Engine.pieceAt(view, r, c) && barricadeKeeps(view, side, r, c)) out.push({ by: p.id, r, c, raise: true });
      }
    };
    // The Engineer’s Wheeled Gabion (an evolution, js/catalog-relics.js): the Kit has as many uses again a copy, and these come
    // first and are free (the turn's move is left). memo.bastion counts the free uses taken (public, as the Kit's are).
    const bastionFree = (s, side) => {
      const m = s.mods[side], k = Engine.copies(m, 'wanderingBastion');
      if (!k) return 0;
      const taken = (s.memo && s.memo[side] && s.memo[side].bastion) || 0;
      return Math.max(0, Math.min(Engine.MANY, k * Engine.copies(m, 'fortify')) - taken);
    };
    Engine.bastionFree = bastionFree;
    defineAction({
      id: 'fortify', key: 'J', kind: 'turn', uses: m => Math.min(Engine.MANY, Engine.copies(m, 'fortify') * (1 + Engine.copies(m, 'wanderingBastion'))),
      // The flagged Mason (js/expansions.js): a mason's own barricade work is a maneuver: the turn's move is left.
      // The Engineer’s Wheeled Gabion’s free uses leave it too.
      keepsTurn: (s, side, t) => (Engine.flagOn(s, side, 'mason') && !!t && !Engine.copies(s.mods[side], 'fortify') && Engine.abilityHeld(s, Engine.byId(s, t.by), 'mason')) ||
        (!!t && Engine.copies(s.mods[side], 'fortify') > 0 && bastionFree(s, side) > 0),
      canUse: (view, side) => {
        // Combat rules (coord): the tactical action, first or after the maneuver (turnActionOpen); classic: before any move.
        if (view.turn !== side || view.extra[side] || !turnActionOpen(view, side)) return false;
        if ((view.uses[side].fortify || 0) > 0) return true;
        return mine(view, side).some(p => p.type === 'sapper' && Engine.hasQuirk(p, 'mason') && masonLeft(view, side, p.id) > 0);
      },
      // Combat rules (coord): never by a 3 that has acted this turn.
      targets(view, side) {
        const out = [];
        for (const p of mine(view, side).filter(q => q.type === 'sapper' && freshPiece(view, side, q.id) && ((view.uses[side].fortify || 0) > 0 || masonLeft(view, side, q.id) > 0)).sort((a, b) => (a.id < b.id ? -1 : 1))) fortifyPiece(view, side, p, out);
        return out;
      },
      apply(s, side, t, fx) {
        const p = Engine.byId(s, t.by), at = [t.r, t.c];
        const same = x => x[0] === t.r && x[1] === t.c;
        const was = Engine.barricades(s).some(same);
        const m = (s.memo[side] && s.memo[side].fortify) || { raised: [], cleared: [] };
        const mason = Engine.abilityHeld(s, p, 'mason');
        fx.reveal(p.id, 'act');
        fx.terrain(t.r, t.c, t.raise ? 1 : 0);
        fx.memo(side, 'fortify', t.raise ? { raised: m.raised.filter(x => !same(x)).concat([at]), cleared: m.cleared.filter(x => !same(x)) }
          : { raised: m.raised.filter(x => !same(x)), cleared: m.cleared.filter(x => !same(x)).concat([at]) });
        if (mason && !Engine.copies(s.mods[side], 'fortify')) {
          const mm = (s.memo[side] && s.memo[side].mason) || {};
          fx.memo(side, 'mason', Object.assign({}, mm, { [p.id]: Math.max(0, (mm[p.id] || 0) - 1) }));
        } else fx.spend(side, 'fortify');
        const rule = mason && !Engine.copies(s.mods[side], 'fortify') ? 'mason' : 'fortify';
        const free = rule === 'fortify' && bastionFree(s, side) > 0;
        if (free) fx.memo(side, 'bastion', ((s.memo[side] && s.memo[side].bastion) || 0) + 1);
        return { rule, ids: [p.id], data: Object.assign({ kind: rule === 'mason' ? 'mason' : 'fortify', raise: !!t.raise, at, by: p.type, barricade: was }, free ? { free: true } : {}) };
      },
    });
    Engine.barricadeOk = barricadeKeeps;

    // Salt Circle: the first piece of the other side's to attack the holder's Volume each fight is destroyed, unless
    // it is a 3, which takes it as usual (with St. Wren’s Candle Stubs, a 3 is destroyed too). The fight shows the Volume, as
    // every fight shows both pieces, and it can never be hidden again (no trade moves a revealed Volume). The charge
    // is a public counter (s.uses), so the stage is a pure function of what fightOpts builds from either view, and
    // the odds on screen, the AI and the bot all see it. It is spent on the attack it decided, a draw-back included
    // (the circle held, and was seen).
    defineRule({
      id: 'saltCircle', seen: 'all', uses: m => Engine.copies(m, 'saltCircle'),
      combat: {
        stage: 'salt',
        active: (o, att, def) => def === 'banner' && !!(o.defMods && o.defMods.saltCircle) && !!(o.defUses && o.defUses.saltCircle > 0),
        apply: (r, att, def, o) => (r === 'capture' && (att !== 'sapper' || (o.defMods && o.defMods.wardsHold)) ? 'defender' : r),
      },
      on: {
        attackResolved(s, ctx, side, fx) {
          if (!ctx.defender || ctx.defender.owner !== side || (ctx.by || []).indexOf('saltCircle') < 0) return;
          fx.spend(side, 'saltCircle');
          return { ids: [ctx.attacker.id, ctx.defender.id], data: { kind: 'salt', att: ctx.attacker.type, drew: ctx.result === 'withdrew' } };
        },
      },
    });

    // The Gull Row Wards: the holder's traps step as the Pedlar’s Barrow’s do, as often as it likes, and run: a trap may move
    // in a straight line over empty squares as far as a runner can, never attacking (a trap is not a mover), and still
    // destroys whatever attacks it. Public: the other side's marks keep a trap possible for a piece that has moved or
    // run (Engine.staticSteps, Engine.farTypes), so a long move no longer proves a runner. Its firing (a trap's run of
    // two squares or more) is told only to its holder: to the other side it was a move like any other.
    defineRule({
      id: 'walkingWards', seen: 'owner', moves: { span: 99, types: ['mine'] },
      on: {
        moved(s, ctx, side) {
          const p = ctx.piece;
          if (!p || p.owner !== side || p.type !== 'mine' || ctx.side !== side || !(ctx.span > 1)) return;
          return { ids: [p.id], data: { kind: 'run', span: ctx.span, from: ctx.from.slice(), to: ctx.to.slice() } };
        },
      },
    });

    /* ---------- Counted abilities and ladders (docs/STACKING.md 7.2, 7.5, 7.8 and 8) ---------- */

    // Barbed: a trap with two or more barbs that bite stands, and the piece that cleared it falls (decide); each time a
    // barb holds so, one is spent (p.barbs, set as the fight starts). A barb that holds is a trap's kill: The Gamekeeper’s Tripwire,
    // the Coal-Hole Cover and St. Wren’s Candle Stubs x3 answer it as any other. It is spent even when the clearer draws back.
    defineRule({
      id: 'barbed', quirk: 'barbed', seen: 'all',
      on: {
        attackResolved(s, ctx, side, fx) {
          const q = ctx.defender;
          if (q !== ctx.piece || (ctx.would || ctx.result) !== 'defender' || (ctx.by || []).indexOf('barbed') < 0) return;
          fx.barb(q.id);
          return { ids: [q.id, ctx.attacker.id], data: { kind: 'barb', left: Math.max(0, (q.barbs || 1) - 1), drew: ctx.result === 'withdrew' } };
        },
      },
    });

    // St. Wren’s Candle Stubs x3: a trap of the holder's that destroys a piece attacking it goes face down again (the one forgetting).
    defineRule({
      id: 'litCorners', mod: 'wardsHold', seen: 'all',
      on: {
        killed(s, ctx, side, fx) {
          const k = ctx.killer;
          if (!k || k.owner !== side || k.type !== 'mine' || ctx.attacked || !k.alive || !k.revealed) return;
          if (Engine.copies(s.mods[side], 'wardsHold') < 3 || !Engine.hideable(k)) return;
          fx.hide(k.id);
          return { ids: [k.id], data: { kind: 'rehide' } };
        },
      },
    });

    // Fleet x2 and up: N - 1 times a fight, after a run of two squares or more that did not attack, the piece may run
    // again at once (an extra move it may stand down, inside the horrors' three moves a turn; your turn has no cap).
    // Never from its second run. Its count is kept on the piece (p.fleetRuns, in no view of the other side's) and the firing is told to its holder
    // only: the other side sees a second run when one is made, and never what a piece that stood down holds.
    defineRule({
      id: 'fleet', quirk: 'fleet', seen: 'owner',
      on: {
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover;
          if (p !== ctx.piece || ctx.side !== side || s.turn !== side || !p.alive || ctx.attack || !(ctx.span >= 2)) return;
          // The action economy (js/grants.js): without the grants flag, as before; with it, a run again waits behind
          // any other earned move instead of standing aside, and never follows a run made under its own grant.
          if (Engine.grantBlocked(s, side, 'fleet', ctx, (ctx.extra && ctx.extra.src === 'fleet') || s.extra[side] || avengeArms(s, ctx, side))) return;
          const n = Engine.quirkN(s, p, 'fleet') - 1;
          if (n < 1 || (p.fleetRuns || 0) >= Math.min(n, Engine.fightBound(s, side))) return;
          fx.arm(side, { lock: { only: p.id }, src: 'fleet', standDown: true });
          fx.count(p.id, 'fleetRuns');
          return { ids: [p.id], data: { kind: 'fleet', type: p.type } };
        },
      },
    });


    // Relics: actual game events only. No reserve/return conflation, no hidden-rank guess as a fact.
    const relicDist = (p, q) => Math.abs(p.r - q.r) + Math.abs(p.c - q.c);
    // The two actions (js/grants.js): a free step is a kept maneuver, the piece's own moves that do not attack (a runner
    // runs; engine shiftPiece, MANEUVER_SHIFTS). twoOf(v, side): whether the side plays them.
    const twoOf = (v, side) => !!(Engine.twoActionsOn && Engine.twoActionsOn(v, side));
    const maneuverTo = (v, p) => Engine.maneuverSquares(v, p).map(m => ({ by: p.id, r: m.r, c: m.c }));
    const relicHidden = (s, side, at, radius) => s.pieces.filter(p => p.alive && p.owner !== side &&
      !p.revealed && !p.mask && !p.piled && INFO[p.type]?.mover && relicDist(p, at) >= 1 && relicDist(p, at) <= radius)
      .sort((a, b) => relicDist(a, at) - relicDist(b, at) || a.r - b.r || a.c - b.c);
    const rankFact = (s, side, fx, candidates, at, ref) => {
      for (const p of candidates) {
        const high = INFO[p.type].rank >= at;
        const out = high ? below(at) : kindsFrom(at);
        if (!out.length || out.every(t => (s.facts[side]?.[p.id] || []).includes(t))) continue;
        fx.learn(side, p.id, out, { cmp: { at, high, ...(ref ? { ref } : {}) } });
        return { ids: [p.id], data: { high, at, square: [p.r, p.c] }, seen: 'owner' };
      }
      return null;
    };
    defineRule({
      id: 'surveyorsChain', seen: 'owner',
      on: { killed(s, ctx, side, fx) {
        const p = ctx.piece, used = s.memo[side]?.surveyorsChain || 0;
        if (s.phase !== 'battle' || ctx.side !== side || p?.owner === side || p?.type !== 'mine' ||
            ctx.result !== 'attacker' || !ctx.killer?.alive || used >= Engine.copies(s.mods[side], 'surveyorsChain')) return;
        const report = rankFact(s, side, fx, relicHidden(s, side, p, 1), 4);
        if (!report) return;
        fx.memo(side, 'surveyorsChain', used + 1);
        return report;
      } },
    });
    const lowRelicMover = p => p?.alive && INFO[p.type]?.mover && INFO[p.type].rank <= 2;
    defineRule({
      id: 'emptyCartridge', each: 'piece', seen: 'owner',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece, old = s.memo[side]?.emptyCartridge || {};
          if (s.phase !== 'battle' || p?.owner !== side || !INFO[p.type]?.mover || INFO[p.type].rank > 2 ||
              ctx.cause === 'hymn' || (old.used || 0) >= Engine.copies(s.mods[side], 'emptyCartridge')) return;
          const ready = s.moves[side] + (s.turn === side ? 1 : 0);
          fx.memo(side, 'emptyCartridge', { ...old, used: (old.used || 0) + 1, charges: [...(old.charges || []), { dead: p.id, ready }] });
          return { ids: [p.id], data: { kind: 'bank' } };
        },
        turnEnd(s, ctx, side, fx) {
          const old = s.memo[side]?.emptyCartridge;
          if (ctx.side === side && old) fx.memo(side, 'emptyCartridge', { ...old, charges: old.charges.filter(c => c.ready >= s.moves[side]) });
        },
      },
    });
    defineAction({
      id: 'emptyCartridge', key: 'V', kind: 'free', held: m => !!m.emptyCartridge,
      canUse(v, side) {
        const old = v.memo[side]?.emptyCartridge;
        const steps = old?.stepTurn === v.moves[side] ? old.steps : 0;
        // The action economy (js/grants.js): with the grants flag the banked step may be taken at any point of the turn.
        return myTurn(v, side) && Engine.grantOpen(v, side, 'emptyCartridge', !v.extra[side] && v.movedThisTurn[side].length === steps) &&
          steps < Engine.maxMoves(v, side) - 1 && (old?.charges || []).some(c => c.ready === v.moves[side]);
      },
      targets(v, side) {
        const charges = (v.memo[side]?.emptyCartridge?.charges || []).filter(c => c.ready === v.moves[side]);
        return mine(v, side).filter(p => lowRelicMover(p) && charges.some(c => c.dead !== p.id))
          .flatMap(p => Engine.movesFor(v, p).filter(m => (relicDist(p, m) === 1 || twoOf(v, side) && (m.r === p.r || m.c === p.c)) && !m.attack && !m.burrow && !m.tunnel && !m.vault && !m.pile && !m.layTrap && !Engine.pieceAt(v, m.r, m.c) && !Engine.isLake(v, m.r, m.c) && (!Engine.poolAt(v, m.r, m.c) || Engine.poolAt(v, m.r, m.c).owner === side))
          .map(m => ({ by: p.id, r: m.r, c: m.c })));
      },
      apply(s, side, t, fx) {
        const old = s.memo[side].emptyCartridge, p = Engine.byId(s, t.by);
        const i = old.charges.findIndex(c => c.ready === s.moves[side] && c.dead !== p.id);
        if (i < 0) return false;
        fx.memo(side, 'emptyCartridge', { ...old, stepTurn: s.moves[side], steps: (old.stepTurn === s.moves[side] ? old.steps : 0) + 1, charges: old.charges.filter((_, j) => j !== i) });
        // Count this step against the engine's extra-move budget, while leaving the normal move available.
        s.movedThisTurn[side].push(p.id);
        fx.shift(p.id, t.r, t.c, 'emptyCartridge');
        return { ids: [p.id], data: { kind: 'step' } };
      },
    });
    const lossesSoFar = (s, side) => Object.values(s.falls?.[side] || {}).reduce((total, count) => total + count, 0);
    defineRule({
      id: 'secondMuster', seen: 'owner',
      rises(s, p) { if (p.combatMark) p.combatMark.secondMuster = 0; },
      on: {
        reserveEntered(s, ctx, side, fx) {
          if (ctx.side !== side || s.phase !== 'battle' || s.memo[side]?.secondMuster?.used) return;
          const p = ctx.piece;
          const choices = s.pieces.filter(q => q.alive && q.owner === side && q.id !== p.id &&
            INFO[q.type]?.mover && relicDist(p, q) === 1).map(q => q.id);
          fx.memo(side, 'secondMuster', { used: true, choices, losses: lossesSoFar(s, side) });
          if (choices.length) return { ids: [p.id], data: { kind: 'ready' } };
        },
        attackResolved(s, ctx, side, fx) {
          if (ctx.side === side && ctx.attacker.combatMark?.secondMuster)
            fx.combatMark(ctx.attacker.id, { secondMuster: 0 });
        },
        killed(s, ctx, side, fx) {
          const old = s.memo[side]?.secondMuster;
          if (ctx.piece?.owner === side && old?.choices?.length && lossesSoFar(s, side) > (old.losses ?? 0)) {
            fx.memo(side, 'secondMuster', { used: true, choices: [] });
          }
        },
      },
    });
    defineAction({
      id: 'secondMuster', key: 'V', kind: 'free', held: m => !!m.secondMuster,
      canUse: (v, side) => myTurn(v, side) && !!v.memo[side]?.secondMuster?.choices?.length,
      targets(v, side) { return mine(v, side).filter(p => INFO[p.type]?.mover && v.memo[side]?.secondMuster?.choices?.includes(p.id)).map(p => p.id); },
      apply(s, side, id, fx) {
        // The flagged Muster (js/revisions.js): the chosen soldier banks one Strike a copy instead of a rank.
        if (s.mods[side].xf_secondMuster) {
          // One counted entry (n copies), never a list as long as the count.
          const n = Engine.copies(s.mods[side], 'secondMuster');
          fx.memo(side, 'bank', Engine.bankOf(s, side).concat([Object.assign({ src: 'secondMuster', type: 'strike', by: id, attackOnly: true, optional: true, standDown: true }, n > 1 ? { n } : {})]));
        } else fx.combatMark(id, { secondMuster: Engine.copies(s.mods[side], 'secondMuster') });
        fx.memo(side, 'secondMuster', { used: true, choices: [] });
        return { ids: [id], data: { kind: 'chosen', rank: Engine.copies(s.mods[side], 'secondMuster') } };
      },
    });
    defineRule({
      id: 'tidePsalter', seen: 'owner',
      rises(s, p) {
        if (INFO[p.type]?.mover) p.combatMark = { ...p.combatMark, psalterReturned: p.fallCause !== 'hymn' };
      },
      on: { attackResolved(s, ctx, side, fx) {
        const p = ctx.attacker;
        if (ctx.side !== side || ctx.result !== 'attacker' || !p.combatMark?.psalterReturned ||
            p.combatMark.psalterPaid || s.turned?.ids?.[ctx.defender.id]) return;
        fx.combatMark(p.id, { psalterPaid: true });
        return { ids: [p.id], data: { amount: 5 * Engine.copies(s.mods[side], 'tidePsalter') } };
      } },
    });
    defineAction({
      id: 'brokenSpring', key: 'V', kind: 'free', held: m => !!m.brokenSpring,
      canUse: (v, side) => myTurn(v, side) && v.extra[side]?.armed && v.extra[side].src === 'steam' && !v.extra[side].sprung,
      targets(v, side) {
        const p = Engine.byId(v, v.extra[side]?.lock?.only);
        if (!p?.alive || p.owner !== side) return [];
        return mine(v, side).filter(q => q.id !== p.id && Engine.isEngine(v.mods[side], q.type, q.quirks) &&
          (q.steam || 0) < Engine.steamCap(v, q) && relicDist(p, q) <= 1 + Engine.copies(v.mods[side], 'brokenSpring')).map(q => q.id);
      },
      apply(s, side, id, fx) {
        const q = Engine.byId(s, id), p = Engine.byId(s, s.extra[side]?.lock?.only);
        const at = new Map([[id, Math.min(Engine.steamCap(s, q), (q.steam || 0) + 1)]]);
        // The Spring-Loaded Valve (an evolution of the Spring's, js/catalog-relics.js): a steam a copy more, each to an engine
        // within the Spring's reach of the rolling one with room (the one that took the first among them), the emptiest
        // first, then the nearest, then by id. Each is the transfer's own steam: nothing passes on from it.
        const shared = [], more = Engine.copies(s.mods[side], 'dividedCurrent');
        const now = x => (at.has(x.id) ? at.get(x.id) : x.steam || 0);
        for (let i = 0; i < more && p; i++) {
          const reach = 1 + Engine.copies(s.mods[side], 'brokenSpring');
          const pool = mine(s, side).filter(x => x.id !== p.id && Engine.isEngine(s.mods[side], x.type, x.quirks) &&
            relicDist(p, x) <= reach && now(x) < Engine.steamCap(s, x))
            .sort((a, b) => now(a) - now(b) || relicDist(p, a) - relicDist(p, b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
          if (!pool.length) break;
          at.set(pool[0].id, now(pool[0]) + 1);
          shared.push(pool[0].id);
        }
        for (const [x, v] of at) fx.steam(x, v);
        const current = shared.length ? [{ rule: 'dividedCurrent', ids: shared, data: { kind: 'shared', n: shared.length } }] : [];
        // The flagged Spring (js/revisions.js): the roll-on stays armed, once a roll.
        if (s.mods[side].xf_brokenSpring) { s.extra[side] = Object.assign({}, s.extra[side], { sprung: true }); return [{ ids: [id], data: { kind: 'transfer', kept: true } }].concat(current); }
        s.extra[side] = null;
        s.passTurn = side;
        return [{ ids: [id], data: { kind: 'transfer' } }].concat(current);
      },
    });
    function takeChalk(s, p, side, fx) {
      const marks = s.memo[side]?.watchChalk || [];
      if (!p?.alive || p.piled || p.owner !== side || !INFO[p.type]?.mover || !marks.some(m => m.r === p.r && m.c === p.c)) return;
      fx.memo(side, 'watchChalk', marks.filter(m => m.r !== p.r || m.c !== p.c));
      // The flagged Chalk (js/revisions.js): a Strike at once on the side's own turn, or banked when it entered on the other's.
      if (s.mods[side].xf_watchChalk) {
        const n = Engine.copies(s.mods[side], 'watchChalk'), g = { src: 'watchChalk', type: 'strike', attackOnly: true, optional: true, standDown: true };
        const now = s.turn === side && s.phase === 'battle' && !(s.extra[side] && (s.extra[side].armed || s.extra[side].primed)) &&
          !Engine.armRefusal(s, side, Object.assign({ lock: { only: p.id } }, g));
        if (now) fx.arm(side, Object.assign({ lock: { only: p.id } }, g));
        // The rest are kept: one counted entry (n copies), never a list as long as the count.
        const keep = n - (now ? 1 : 0);
        if (keep > 0) fx.memo(side, 'bank', Engine.bankOf(s, side).concat([Object.assign({ by: p.id }, g, keep > 1 ? { n: keep } : {})]));
        return { ids: [p.id], data: { kind: 'claimed', strike: n }, seen: 'owner' };
      }
      fx.combatMark(p.id, { watchChalk: (p.combatMark?.watchChalk || 0) + Engine.copies(s.mods[side], 'watchChalk') });
      return { ids: [p.id], data: { kind: 'claimed', rank: Engine.copies(s.mods[side], 'watchChalk') }, seen: 'owner' };
    }
    defineRule({
      id: 'watchChalk', seen: 'owner', each: 'piece',
      rises(s, p) { if (p.combatMark) p.combatMark.watchChalk = 0; },
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (s.phase !== 'battle' || p?.owner !== side) return;
          const cleared = p.type === 'mine' && ctx.side !== side && ctx.result === 'attacker' && !!ctx.killer?.alive;
          // The tactic (js/revisions.js; 10 Dec 2026): any horror's attack on a trap of yours marks the square it came from
          // (afterMove, below), so a cleared trap wipes nothing; any other fall of yours wipes the marks.
          if (s.mods[side].xf_watchChalk && cleared) return;
          if (!cleared) {
            if (s.memo[side]?.watchChalk?.length) fx.memo(side, 'watchChalk', null);
            return;
          }
          // The classic rules: a cleared trap's square is marked.
          fx.memo(side, 'watchChalk', [{ r: p.r, c: p.c }]);
          return { ids: [p.id], data: { kind: 'mark' } };
        },
        moved(s, ctx, side, fx) { return takeChalk(s, ctx.piece, side, fx); },
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover;
          // The tactic: a horror that attacked a trap of yours, cleared it or fell to it, leaves its square marked. Until
          // 10 Dec 2026 only a cleared trap did, and the bots never saw it (docs/combat-results/BALANCE.md).
          if (ctx.side !== side) {
            const d = ctx.defenderId ? Engine.byId(s, ctx.defenderId) : null;
            if (s.mods[side].xf_watchChalk && s.phase === 'battle' && ctx.attack && d && d.owner === side && d.type === 'mine' && ctx.from) {
              const [r, c] = ctx.from, marks = (s.memo[side]?.watchChalk || []).filter(m => m.r !== r || m.c !== c);
              fx.memo(side, 'watchChalk', marks.concat([{ r, c }]));
              return { ids: [d.id], data: { kind: 'mark' } };
            }
          }
          if (p && ctx.from && (p.r !== ctx.from[0] || p.c !== ctx.from[1])) return takeChalk(s, p, side, fx);
        },
        entered(s, ctx, side, fx) { return takeChalk(s, ctx.piece, side, fx); },
        reserveEntered(s, ctx, side, fx) { return takeChalk(s, ctx.piece, side, fx); },
        attackResolved(s, ctx, side, fx) {
          if (ctx.side === side && ctx.attacker.combatMark?.watchChalk) fx.combatMark(ctx.attacker.id, { watchChalk: 0 });
        },
      },
    });
    function safeEmptySquare(s, side, at) {
      return Engine.inBounds(s, ...at) && !Engine.isLake(s, ...at) && !Engine.pieceAt(s, ...at) &&
        !Engine.wireCells(s, opponent(side)).some(([r, c]) => r === at[0] && c === at[1]);
    }

    defineRule({
      id: 'counterfeitObituary', seen: 'all',
      on: { killed(s, ctx, side, fx) {
        const used = s.memo[side]?.counterfeitObituary || 0;
        if (ctx.result !== 'attacker' || !ctx.attacked || ctx.killer?.owner !== side ||
            ctx.piece.owner === side || !INFO[ctx.piece.type].mover || !ctx.from ||
            used >= Engine.copies(s.mods[side], 'counterfeitObituary') || !safeEmptySquare(s, side, ctx.from)) return;
        fx.enter(side, { type: ctx.piece.type }, { at: ctx.from, revealed: true });
        fx.memo(side, 'counterfeitObituary', used + 1);
        return { ids: [ctx.piece.id], data: { at: ctx.from } };
      } },
    });

    defineRule({
      id: 'lullabyLegs', seen: 'all',
      on: { killed(s, ctx, side, fx) {
        const used = s.memo[side]?.lullabyLegs || 0;
        if (ctx.result !== 'attacker' || !ctx.attacked || ctx.piece.owner !== side ||
            ctx.piece.type !== 'mine' || !ctx.killer?.alive || ctx.killer.owner === side ||
            used >= Engine.copies(s.mods[side], 'lullabyLegs')) return;
        const book = s.pieces.find(p => p.owner === side && p.alive && p.type === 'banner');
        if (!book) return;
        const away = ([r, c]) => Math.abs(r - ctx.killer.r) + Math.abs(c - ctx.killer.c);
        const at = Engine.DIRS.map(([dr, dc]) => [book.r + dr, book.c + dc])
          .find(square => away(square) > away([book.r, book.c]) && safeEmptySquare(s, side, square));
        if (!at) return;
        fx.reveal(book.id, 'act');
        fx.shift(book.id, ...at, 'lullabyLegs');
        fx.memo(side, 'lullabyLegs', used + 1);
        return { ids: [book.id], data: { at } };
      } },
    });

    defineRule({
      id: 'seatThief', always: true, seen: 'all',
      on: { killed(s, ctx, side, fx) {
        const p = ctx.killer;
        if (ctx.result !== 'defender' || !p?.alive || p.owner !== side || p.under?.length || p.piled || s.memo[side]?.train?.ids.includes(p.id) ||
            ctx.piece.owner === side || !ctx.from || !Engine.abilityHeld(s, p, 'seatThief') ||
            (p.seatThefts || 0) >= Engine.quirkN(s, p, 'seatThief') || !safeEmptySquare(s, side, ctx.from)) return;
        fx.shift(p.id, ...ctx.from, 'seatThief');
        fx.count(p.id, 'seatThefts');
        return { ids: [p.id], data: { at: ctx.from } };
      } },
    });

    defineRule({
      id: 'unpostedLetter', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const p = ctx.attacker, used = s.memo[side]?.unpostedLetter || 0;
        if (ctx.side === side || ctx.result !== 'withdrew' || !p.revealed || p.mask ||
            used >= Engine.copies(s.mods[side], 'unpostedLetter')) return;
        const at = INFO[p.type].rank + 1;
        if (at > 7) return;
        const report = rankFact(s, side, fx, relicHidden(s, side, p, 2).filter(q => q.id !== p.id), at, p.type);
        if (!report) return;
        fx.memo(side, 'unpostedLetter', used + 1);
        return report;
      } },
    });

    defineRule({
      id: 'funeralBell',
      on: {
        entered(s, ctx, side, fx) {
          const p = ctx.piece;
          if (s.phase !== 'battle' || ctx.side !== side || s.turn !== side || Engine.grantBlocked(s, side, 'funeralBell', null, s.extra[side])) return;
          const old = s.memo[side]?.funeralBell || {};
          const spent = old.turn === s.turnCount ? old.spent : 0;
          // The two actions: no once a turn; each copy gives one maneuver each time.
          if (!twoOf(s, side) && spent >= Engine.copies(s.mods[side], 'funeralBell')) return;
          // The Funeral Bell’s Rope (an evolution of the Bell's, js/catalog-relics.js) widens this step: the soldiers it
          // reaches keep a step of their own, so the Bell's goes only to those it leaves (never two for one soldier).
          const marched = Engine.marchCovers ? Engine.marchCovers(s, side, p) : [];
          const friends = Engine.DIRS.map(([dr, dc]) => Engine.pieceAt(s, p.r + dr, p.c + dc))
            .filter(q => q?.owner === side && INFO[q.type].mover && marched.indexOf(q.id) < 0).map(q => q.id);
          if (!friends.length || !friends.some(id => Engine.movesFor(s, Engine.byId(s, id))
              .some(m => !Engine.pieceAt(s, m.r, m.c)))) return;
          for (let i = 0, k = twoOf(s, side) ? Engine.copies(s.mods[side], 'funeralBell') : 1; i < k; i++)
            fx.arm(side, { lock: { among: friends }, src: 'funeralBell', ifEmpty: true, ownerOnly: true, noAttack: true, oneStep: true, standDown: true });
          fx.memo(side, 'funeralBell', { turn: s.turnCount, spent: spent + 1 }, true);
          return { ids: [p.id], data: { kind: 'funeralBell' } };
        },
      },
    });
    defineRule({
      id: 'redCatalogue', each: 'piece',
      on: {
        revealed(s, ctx, side, fx) {
          if (s.phase !== 'battle' || ctx.cause !== 'fight' || ctx.piece.owner === side || !INFO[ctx.piece.type].mover || s.mods[side].xf_redCatalogue) return;
          const old = s.memo[side]?.redCatalogue || {}, seen = old.seen || [];
          if (seen.includes(ctx.piece.id)) return;
          const grant = (seen.length + 1) % 4 === 0 ? Engine.copies(s.mods[side], 'redCatalogue') : 0;
          fx.memo(side, 'redCatalogue', { seen: seen.concat(ctx.piece.id), owed: (old.owed || 0) + grant });
        },
      },
    });
    // The flagged Catalogue: an entry owed, the slot free, and a soldier that has not moved this turn able to act.
    const catalogueAct = (v, side) => myTurn(v, side) && !(v.extra[side] && (v.extra[side].armed || v.extra[side].primed)) &&
      (v.memo[side]?.xCatalogue?.owed || 0) > 0 && (!v.movedThisTurn[side].length || !Engine.armRefusal(v, side, { lock: twoOf(v, side) ? null : { not: v.movedThisTurn[side].slice() } }));
    // Combat rules (coord): Consult the Catalogue stays first-only, as Forward! does (see there): it takes no baseline
    // action but primes a follow-up by a different piece that arms after the turn's next move, so it is taken before
    // the turn's first move.
    defineAction({
      id: 'redCatalogue', key: 'X', kind: 'free', held: m => !!m.redCatalogue,
      canUse: (v, side) => v.mods[side].xf_redCatalogue ? catalogueAct(v, side) :
        myTurn(v, side) && Engine.grantOpen(v, side, 'redCatalogue', !v.extra[side]) && !(v.extra[side] && v.extra[side].primed) && !v.movedThisTurn[side].length && !!v.memo[side]?.redCatalogue?.owed &&
        mine(v, side).filter(p => Engine.movesFor(v, p).length).length >= 2,
      targets: () => [null],
      apply(s, side, target, fx) {
        // The flagged Catalogue (js/revisions.js): an entry spent arms one action, a move or an attack, at once.
        if (s.mods[side].xf_redCatalogue) {
          const x = s.memo[side].xCatalogue;
          // Before the turn's first move it primes (the action comes after that move, by any soldier); after it, it arms.
          if (!s.movedThisTurn[side].length) s.extra[side] = { primed: true, anyone: true, src: 'redCatalogue', type: 'act' };
          else if (!Engine.armExtra(s, side, { lock: twoOf(s, side) ? null : { not: s.movedThisTurn[side].slice() }, src: 'redCatalogue', type: 'act', optional: true, standDown: true })) return false;
          fx.memo(side, 'xCatalogue', { ...x, owed: x.owed - 1 });
          return { data: { kind: 'entry' } };
        }
        const old = s.memo[side].redCatalogue;
        fx.arm(side, { primed: true, lock: 'different', src: 'redCatalogue' });
        fx.memo(side, 'redCatalogue', { ...old, owed: old.owed - 1 });
        return { data: { kind: 'redCatalogue' } };
      },
    });
    defineRule({
      id: 'ruthlessPursuit',
      on: {
        attackResolved(s, ctx, side, fx) {
          if (ctx.side === side || ctx.result !== 'withdrew') return;
          const p = ctx.attacker;
          fx.memo(side, 'ruthlessPursuit', { at: [p.r, p.c], left: Engine.copies(s.mods[side], 'ruthlessPursuit') });
        },
        turnEnd(s, ctx, side, fx) {
          if (ctx.side === side && s.memo[side]?.ruthlessPursuit) fx.memo(side, 'ruthlessPursuit', null);
        },
      },
    });
    defineAction({
      id: 'ruthlessPursuit', key: 'V', kind: 'free', held: m => !!m.ruthlessPursuit,
      canUse: (v, side) => myTurn(v, side) && Engine.grantOpen(v, side, 'ruthlessPursuit', !v.extra[side]) && !!v.memo[side]?.ruthlessPursuit?.left,
      targets(v, side) {
        const at = v.memo[side]?.ruthlessPursuit?.at;
        if (!at) return [];
        return mine(v, side).filter(p => INFO[p.type].mover && distanceTo(p, at) === 1).flatMap(p => twoOf(v, side) ? maneuverTo(v, p) :
          Engine.movesFor(v, p).filter(m => Math.abs(p.r - m.r) + Math.abs(p.c - m.c) === 1 &&
            distanceTo(m, at) <= 2 && !Engine.isLake(v, m.r, m.c) && !Engine.pieceAt(v, m.r, m.c))
            .map(m => ({ by: p.id, r: m.r, c: m.c })));
      },
      apply(s, side, t, fx) {
        const old = s.memo[side].ruthlessPursuit;
        fx.shift(t.by, t.r, t.c, 'ruthlessPursuit');
        fx.memo(side, 'ruthlessPursuit', { ...old, left: old.left - 1 });
        return { ids: [t.by], data: { kind: 'ruthlessPursuit' } };
      },
    });
    function distanceTo(p, at) { return Math.abs(p.r - at[0]) + Math.abs(p.c - at[1]); }
    const nearbyMovers = (s, p, side) => Engine.DIRS.map(([dr, dc]) => Engine.pieceAt(s, p.r + dr, p.c + dc))
      .filter(q => q?.owner === side && INFO[q.type].mover);
    defineRule({
      id: 'specialistStep', always: true, each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          if (!s.mods[side].specialistStep || s.phase !== 'battle') return;
          const { piece, killer } = ctx;
          if (ctx.cause === 'hymn' || piece.type === 'banner') return;
          if (piece.owner === side) for (const q of nearbyMovers(s, piece, side)) {
            const count = Engine.quirkN(s, q, 'wakeStep');
            if (count) fx.combatMark(q.id, { steps: (q.combatMark?.steps || 0) + count });
          }
          if (piece.owner !== side && killer?.owner === side && killer.alive && killer.type === 'mine') {
            const count = Engine.quirkN(s, killer, 'livingMine');
            if (count) fx.combatMark(killer.id, { steps: (killer.combatMark?.steps || 0) + count });
          }
        },
      },
    });
    defineAction({
      id: 'specialistStep', key: 'X', kind: 'free', held: m => !!m.specialistStep,
      canUse: (v, side) => myTurn(v, side) && Engine.grantOpen(v, side, 'specialistStep', !v.extra[side]) && !!v.mods[side].specialistStep,
      targets(v, side) {
        return mine(v, side).filter(p => p.combatMark?.steps > 0 && !Engine.bound(v, p) &&
          (Engine.abilityHeld(v, p, 'wakeStep') || Engine.abilityHeld(v, p, 'livingMine'))).flatMap(p => p.type !== 'mine' && twoOf(v, side) ? maneuverTo(v, p) :
          Engine.guardPost(v, p, Engine.DIRS.map(([dr, dc]) => ({ by: p.id, r: p.r + dr, c: p.c + dc }))
            .filter(t => Engine.inBounds(v, t.r, t.c) && !Engine.isLake(v, t.r, t.c) && !Engine.pieceAt(v, t.r, t.c) &&
              (p.type === 'mine' || Engine.movesFor(v, p).some(m => m.r === t.r && m.c === t.c)))));
      },
      apply(s, side, t, fx) {
        const p = Engine.byId(s, t.by);
        fx.combatMark(p.id, { steps: p.combatMark.steps - 1 });
        fx.shift(t.by, t.r, t.c, 'specialistStep');
        return { ids: [t.by], data: { kind: 'specialistStep' } };
      },
    });
    const assassination = (p, ctx) => p?.type === 'assassin' && ctx.attackResult === 'attacker' && INFO[ctx.defeated]?.rank > 1;
    defineRule({
      id: 'redFuse',
      uses: m => Engine.copies(m, 'redFuse') * Engine.copies(m, 'assassinKillsCaptain'),
      on: {
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover;
          if (ctx.side !== side || !assassination(p, ctx) || !p.alive || Engine.grantBlocked(s, side, 'redFuse', ctx, ctx.extra || s.extra[side]) || !s.uses[side].redFuse) return;
          fx.arm(side, { lock: { only: p.id }, src: 'redFuse', ifEmpty: true, standDown: true });
          fx.spend(side, 'redFuse');
          return { ids: [p.id], data: { kind: 'redFuse' } };
        },
      },
    });
    defineRule({
      id: 'blackPowder',
      on: {
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover;
          if (ctx.side !== side || !assassination(p, ctx) || !p.alive) return;
          const n = Engine.copies(s.mods[side], 'blackPowder') * Engine.copies(s.mods[side], 'assassinKillsCaptain');
          if (!n || s.mods[side].xf_blackPowder) return;
          const friends = nearbyMovers(s, p, side).filter(q => q.type === 'assassin');
          if (!friends.length) return;
          for (const q of friends) fx.combatMark(q.id, { assassinOrder: (q.combatMark?.assassinOrder || 0) + n });
          return { ids: [p.id], data: { kind: 'blackPowder' } };
        },
      },
    });
    defineRule({
      id: 'marshalOrder', quirk: 'marshalOrder',
      on: {
        afterMove(s, ctx, side, fx) {
          const p = ctx.piece;
          if (p !== ctx.mover || ctx.side !== side || ctx.attackResult !== 'attacker' || !p.alive ||
              Engine.grantBlocked(s, side, 'marshalOrder', ctx, ctx.extra || s.extra[side]) || (p.marshalOrders || 0) >= Engine.quirkN(s, p, 'marshalOrder')) return;
          const friends = nearbyMovers(s, p, side).map(q => q.id);
          if (!friends.length) return;
          fx.arm(side, { src: 'marshalOrder', ifEmpty: true, ownerOnly: true, lock: { among: friends }, standDown: true });
          fx.count(p.id, 'marshalOrders');
          return { ids: [p.id], data: { kind: 'marshalOrder' } };
        },
      },
    });
    defineRule({
      id: 'colonelsFace', always: true, each: 'piece',
      on: {
        revealed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (p.owner !== side || ctx.previousFace !== 'warlord' || !Engine.abilityHeld(s, p, 'colonelsFace')) return;
          // The flagged conversion (js/expansions.js): the assassins beside it strike instead of fighting higher.
          if (Engine.flagOn(s, side, 'colonelsFace')) return;
          const count = Engine.quirkN(s, p, 'colonelsFace');
          for (const q of nearbyMovers(s, p, side)) if (q.type === 'assassin') {
            fx.combatMark(q.id, { assassinOrder: (q.combatMark?.assassinOrder || 0) + count });
          }
        },
        attackResolved(s, ctx, side, fx) {
          const p = ctx.attacker;
          if (p.owner === side && p.type === 'assassin' && p.combatMark?.assassinOrder) fx.combatMark(p.id, { assassinOrder: 0 });
        },
      },
    });
    const catalogBattle = (s, side) => s.memo[side]?.catalogBattle || {};
    const catalogMods = ['lastWill', 'martyrsTestament', 'huntingLedger', 'familiarFace',
      'bloodOnBayonet', 'neverRelent', 'rollingAdvance', 'generalsWhistle', 'theOpening'];
    const nearestMover = (s, side, p) => {
      const distance = q => Math.abs(q.r - p.r) + Math.abs(q.c - p.c);
      return s.pieces.filter(q => q.alive && !q.piled && q.owner === side && INFO[q.type].mover)
        .sort((a, b) => distance(a) - distance(b) || a.id.localeCompare(b.id))[0];
    };
    defineRule({
      id: 'catalogBattle', always: true, each: 'piece',
      on: {
        attackResolved(s, ctx, side, fx) {
          if (ctx.side !== side) return;
          const m = s.mods[side];
          if (!catalogMods.some(id => m[id])) return;
          const before = catalogBattle(s, side);
          const { attacker: a, defender: d } = ctx;
          const didWin = ctx.result === 'attacker';
          const sameTurn = before.attackTurn === s.turnCount;
          const after = {
            ...before, attackTurn: s.turnCount, attacks: (before.attacks || 0) + Number(didWin),
            wonThisTurn: { ...(sameTurn ? before.wonThisTurn : {}), [a.id]: (sameTurn ? before.wonThisTurn?.[a.id] || 0 : 0) + Number(didWin) },
          };
          if (m.lastWill && a.combatMark?.lastWill) fx.combatMark(a.id, { lastWill: 0 });
          if (m.huntingLedger && ctx.defWasRevealed) after.hunted = { ...before.hunted, [d.id]: true };
          if (m.familiarFace && ctx.defWasRevealed && INFO[d.type].rank === before.familiar) after.familiar = null;
          if (m.familiarFace && didWin && INFO[d.type].mover) after.familiar = INFO[d.type].rank;
          // Each soldier's own bonus (fixed: a single ledger let another soldier's attack wipe it).
          if (m.bloodOnBayonet) { after.bayonets = Object.assign({}, before.bayonets); if (didWin) after.bayonets[a.id] = s.turnCount; else delete after.bayonets[a.id]; delete after.bayonet; }
          // The flagged Whistle (js/revisions.js) gives its order after the move and returns the Forward! there too.
          if (m.generalsWhistle && didWin && after.attacks % 3 === 0) {
            const capacity = Math.min(Engine.fightBound(s, side), Engine.copies(m, 'forward'));
            const spent = capacity - (s.uses[side].forward || 0);
            if (spent > 0) fx.gain(side, 'forward', Math.min(spent, Engine.copies(m, 'generalsWhistle')));
          }
          fx.memo(side, 'catalogBattle', after);
        },
        killed(s, ctx, side, fx) {
          const m = s.mods[side], old = catalogBattle(s, side);
          const p = ctx.piece, killer = ctx.killer;
          if (s.phase !== 'battle' || !p || !INFO[p.type].mover || ctx.cause === 'hymn') return;
          if (m.lastWill && !m.xf_lastWill && p.owner === side) {
            const q = nearestMover(s, side, p);
            if (q) {
              fx.combatMark(q.id, { lastWill: (q.combatMark?.lastWill || 0) + Engine.copies(m, 'lastWill') });
              return { ids: [q.id], data: { kind: 'lastWill' }, seen: 'owner' };
            }
          }
          if (!m.martyrsTestament || !killer?.alive || killer.owner !== side || p.owner === side ||
              INFO[killer.type].rank >= INFO[p.type].rank) return;
          const used = old.raisedTurn === s.turnCount && old.raisedActingSide === s.turn ? old.raised || 0 : 0;
          if (used >= Engine.copies(m, 'martyrsTestament')) return;
          const dead = s.pieces.find(q => !q.alive && q.owner === side && INFO[q.type].rank === 1);
          const at = dead && Engine.backSquareNear(s, side, dead.r, dead.c);
          if (!at) return;
          fx.enter(side, dead.id, { at, revealed: true });
          fx.memo(side, 'catalogBattle', { ...old, raisedTurn: s.turnCount, raisedActingSide: s.turn, raised: used + 1 });
          return { ids: [dead.id], data: { kind: 'martyrsTestament' } };
        },
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover, m = s.mods[side], old = catalogBattle(s, side);
          if (ctx.side !== side || ctx.attackResult !== 'attacker' || !p?.alive) return;
          const entries = [];
          const wins = old.wonThisTurn?.[p.id] || 0;
          if (wins && wins % 2 === 0 && wins / 2 <= Engine.copies(m, 'neverRelent')) {
            fx.hide(p.id);
            entries.push({ ids: [p.id], data: { kind: 'neverRelent' } });
          }
          const rolls = old.rollTurn === s.turnCount ? old.rolls || 0 : 0;
          if (m.rollingAdvance && ctx.from && rolls < Engine.copies(m, 'rollingAdvance')) {
            const [r, c] = ctx.from, dr = Math.sign(p.r - r), dc = Math.sign(p.c - c);
            const q = Engine.pieceAt(s, r - dr, c - dc);
            if (q?.owner === side && INFO[q.type].mover && !Engine.pieceAt(s, r, c) &&
                Engine.movesFor(s, q).some(move => move.r === r && move.c === c)) {
              fx.shift(q.id, r, c, 'rollingAdvance');
              fx.memo(side, 'catalogBattle', { ...old, rollTurn: s.turnCount, rolls: rolls + 1 });
              entries.push({ ids: [q.id], data: { kind: 'rollingAdvance' } });
            }
          }
          return entries;
        },
      },
    });
    /* Inspector Hale's Reward (the relic audit, docs/RELIC_AUDIT.md): each horror the side destroys, by any means (an
     * attack won, a horror that attacks and falls, a trap, a rule), pays 5 silver a copy, 10 if it was revealed before
     * it fell; the run pays it as the fight is won (g.memo.player.haleReward). Their book is no horror. */
    defineRule({
      id: 'investigatorsReward', seen: 'owner', each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece, killer = ctx.killer;
          if (s.phase !== 'battle' || !p || p.owner === side || p.type === 'banner' || ctx.cause === 'hymn') return;
          if (killer && killer.owner !== side) return;
          const was = ctx.wasRevealed == null ? !!p.revealed : !!ctx.wasRevealed;
          const silver = (was ? 10 : 5) * Engine.copies(s.mods[side], 'investigatorsReward');
          fx.memo(side, 'haleReward', ((s.memo[side] && s.memo[side].haleReward) || 0) + silver);
          return { ids: [p.id], data: { silver, revealed: was } };
        },
      },
    });
    defineRule({
      id: 'theOpening', uses: m => m.theOpening,
      on: {
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover;
          if (ctx.side !== side || !ctx.clearedTrap || !p.alive || Engine.grantBlocked(s, side, 'theOpening', ctx, ctx.extra || s.extra[side]) || !s.uses[side].theOpening) return;
          const friends = Engine.DIRS.map(([dr, dc]) => Engine.pieceAt(s, p.r + dr, p.c + dc))
            .filter(q => q?.owner === side && INFO[q.type].mover);
          if (!friends.length) return;
          // The flagged Pathfinder’s Tape (js/revisions.js): an Advance, a move and then an attack by the same soldier.
          fx.arm(side, Object.assign({ lock: { among: friends.map(q => q.id) }, src: 'theOpening', ifEmpty: true, ownerOnly: true, standDown: true },
            s.mods[side].xf_theOpening ? { type: 'advance', optional: true, then: { attackOnly: true, type: 'strike', optional: true, standDown: true } } : {}));
          fx.spend(side, 'theOpening');
          return { ids: [p.id], data: { kind: 'theOpening' } };
        },
      },
    });
    // Fight growth belongs to the soldier and is shown alongside its revealed abilities.
    const markGrowth = (p, fx, update) => {
      fx.combatMark(p.id, update(p.combatMark || {}));
    };
    defineRule({
      id: 'combatGrowth', always: true,
      on: {
        moved(s, ctx, side, fx) {
          const p = ctx.piece;
          if (p?.owner === side && Engine.abilityHeld(s, p, 'patientHunter')) {
            markGrowth(p, fx, () => ({ huntLoss: Engine.armyLoss(s, opponent(p.owner)) }));
          }
        },
        attackResolved(s, ctx, side, fx) {
          const p = ctx.attacker;
          if (p.owner === side && ['blooded', 'battleRhythm', 'brotherhood', 'patientHunter'].some(q => Engine.abilityHeld(s, p, q))) {
            const win = ctx.result === 'attacker' ? 1 : 0;
            markGrowth(p, fx, m => ({
              // The Flat-Noted Bugle (js/catalog-relics.js): a draw-back keeps the streak as it was.
              wins: (m.wins || 0) + win, streak: win ? (m.streak || 0) + 1 : ctx.result === 'withdrew' && s.mods[side].falseRetreat ? m.streak || 0 : 0,
              huntLoss: Engine.armyLoss(s, opponent(p.owner)), friends: 0,
            }));
          }
          const d = ctx.defender;
          if (d.owner === side && Engine.abilityHeld(s, d, 'brotherhood')) {
            markGrowth(d, fx, () => ({ friends: 0 }));
          }
        },
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (p?.owner !== side || p.type === 'banner') return;
          for (const [dr, dc] of Engine.DIRS) {
            const ally = Engine.pieceAt(s, p.r + dr, p.c + dc);
            if (ally?.owner !== side || !Engine.abilityHeld(s, ally, 'brotherhood')) continue;
            markGrowth(ally, fx, mark => ({ friends: (mark.friends || 0) + 1 }));
          }
        },
      },
    });
    defineRule({
      id: 'lockstep', quirk: 'lockstep', seen: 'all',
      on: {
        afterMove(s, ctx, side, fx) {
          const p = ctx.piece;
          if (p !== ctx.mover || ctx.side !== side || !ctx.clearedTrap || !p.alive || p.type !== 'sapper') return;
          if (Engine.grantBlocked(s, side, 'lockstep', ctx, ctx.extra || s.extra[side]) || (p.locksteps || 0) >= Engine.quirkN(s, p, 'lockstep')) return;
          fx.arm(side, { lock: { only: p.id }, src: 'lockstep', standDown: true });
          fx.count(p.id, 'locksteps');
          return { ids: [p.id], data: { kind: 'lockstep' } };
        },
      },
    });

    /* ---------- Masters that wake (docs/VARIETY.md item 2) ----------
     * A master's wake is printed in its box: its trigger (a turn, or so many falls), the burst that comes at once and
     * the twists it has awake. At the end of every turn, either side's, the master's side checks its trigger from
     * public counts (Engine.wakeLeft: the turn, s.falls); once it is met the master wakes, once a fight, and the fight
     * goes on under its awake twists (fx.wake: Engine.wakeUp runs the burst through the twists' own paths). */
    defineRule({
      id: 'wake', always: true, seen: 'all', depth: 1,
      on: {
        armyReduced(s, ctx, side, fx) {
          const w = s.wake;
          if (!w || s.awake || w.side !== side || s.phase !== 'battle' || Engine.wakeLeft(s) !== 0) return;
          fx.wake(side);
          return { ids: [], data: { kind: 'woke', burst: w.quiet ? null : w.burst, when: Object.assign({}, w.when), turn: s.turnCount } };
        },
      },
    });

    /* ---------- Actions ---------- */
    const mine = (view, side) => view.pieces.filter(p => p.owner === side && p.alive);
    const myTurn = (view, side) => view.phase === 'battle' && view.turn === side;

    // Forward! (the Grand Army): the next move this turn is followed by a second, by a different piece. The Hobnailed Boots
    // (its relic adds one Forward! a fight through mods.forward) lets the same piece make both moves when the first
    // is not an attack (freeAfterStep: the engine lifts the lock after such a step), so one piece that can move is
    // enough to call it. The use that only the Hobnailed Boots gave is the bonus one (the last of two or more).
    defineRule({
      id: 'fourthRegiment',
      rank(s, p, type, rank, at) {
        if (INFO[type].rank !== 4) return rank;
        let support = 0;
        for (const [dr, dc] of Engine.DIRS) {
          const ally = Engine.pieceAt(s, at[0] + dr, at[1] + dc);
          if (ally && ally.id !== p.id && ally.owner === p.owner && ally.revealed && ally.seen === 'fight' && INFO[ally.type]?.rank === 4) support++;
        }
        return support >= 2 ? rank + Engine.copies(s.mods[p.owner], 'fourthRegiment') : rank;
      },
    });
    defineAction({
      id: 'peoplesArmy', mod: 'peoplesSteps', key: 'G', kind: 'free', uses: m => m.peoplesSteps || 0,
      canUse: (view, side) => myTurn(view, side) && Engine.grantOpen(view, side, 'peoplesArmy', !view.extra[side]) && !!view.uses[side].peoplesArmy,
      targets(view, side) {
        const out = [];
        for (const p of mine(view, side)) {
          if (!INFO[p.type].mover) continue;
          if (twoOf(view, side)) { out.push(...maneuverTo(view, p)); continue; }
          for (const m of Engine.movesFor(view, p)) {
            if (Math.abs(p.r - m.r) + Math.abs(p.c - m.c) !== 1 ||
                Engine.isLake(view, m.r, m.c) || Engine.pieceAt(view, m.r, m.c)) continue;
            out.push({ by: p.id, r: m.r, c: m.c });
          }
        }
        return out;
      },
      apply(s, side, t, fx) {
        fx.shift(t.by, t.r, t.c, 'peoplesArmy');
        fx.spend(side, 'peoplesArmy');
        return { ids: [t.by], data: { kind: 'peoplesArmy' } };
      },
    });
    /* Combat rules (coord): Forward! stays first-only (no move made this turn), unlike the turn-using actions. It is no
     * baseline action: it primes a follow-up that arms after the turn's next move. Taken first, that follow-up falls
     * after the turn's first action and before its second, and with the Hobnailed Boots the piece that stepped may strike
     * next (step, then strike: freeAfterStep reads that first move). Taken after the maneuver, the follow-up could only
     * trail the turn's last action, the tactical one: after an attack the Hobnailed Boots’ same piece never follows, and
     * if that action were a turn-using action or End turn, the primed move would lapse with its use spent. */
    defineAction({
      id: 'forward', key: 'Q', kind: 'free', uses: m => m.forward || 0,
      canUse: (view, side) => myTurn(view, side) && Engine.grantOpen(view, side, 'forward', !view.extra[side]) && !(view.extra[side] && view.extra[side].primed) && !view.movedThisTurn[side].length && (view.uses[side].forward || 0) > 0 &&
        mine(view, side).filter(p => Engine.movesFor(view, p).length).length >= (view.mods[side].forcedMarch && !view.mods[side].xf_forcedMarch ? 1 : 2),
      targets: () => [null],
      apply(s, side, target, fx) {
        // The flagged Hobnailed Boots (js/revisions.js) marches on through its own action instead of lifting this lock.
        const march = !!s.mods[side].forcedMarch && !s.mods[side].xf_forcedMarch;
        // The bonus uses are the last n, n the copies of the Hobnailed Boots (docs/STACKING.md 8.1): one copy, the last.
        const bonus = march && (s.mods[side].forward || 0) >= 2 && (s.uses[side].forward || 0) <= Engine.copies(s.mods[side], 'forcedMarch');
        fx.spend(side, 'forward');
        fx.arm(side, { primed: true, lock: 'different', src: 'forward', freeAfterStep: march, bonus });
        return { data: { kind: 'forward', march, bonus } };
      },
    });

    /* Does swapping the faces of a and b (two pieces of `side`) leave it a legal move? The holder knows its own
     * pieces, so the view can try it. An extra move armed this turn (Forward!'s second, Take Up the Sword’s) counts with its
     * lock: a swap between a turn's two moves must leave a move the lock allows, or the turn would have none (the
     * engine would pass it, but a swap is never offered that throws the armed move away). A side with a free piece
     * outside the pair keeps its moves (squares do not change, only faces). */
    const swapKeepsMove = (view, side, a, b) => {
      const ex = view.extra && view.extra[side];
      const v0 = ex && ex.armed && view.turn === side ? view : Object.assign({}, view, { extra: null });
      const free = mine(view, side).filter(p => Engine.movesFor(v0, p).length).map(p => p.id);
      if (free.some(id => id !== a && id !== b)) return true;
      const pa = view.pieces.find(p => p.id === a), pb = view.pieces.find(p => p.id === b);
      // Both end face down (a lock that only revealed pieces may move under counts that).
      const qa = Object.assign({}, pa, { type: pb.type, quirks: pb.quirks, moveOnce: pb.moveOnce, revealed: false });
      const qb = Object.assign({}, pb, { type: pa.type, quirks: pa.quirks, moveOnce: pa.moveOnce, revealed: false });
      return Engine.legalMoves(Object.assign({}, v0, { pieces: view.pieces.map(p => (p === pa ? qa : p === pb ? qb : p)) }), side).length > 0;
    };
    // Sleight (the Burglars): two of the holder's unmoved hidden pieces trade identities, unseen. The other side
    // is told that a trade happened (the counter is public) but not which pieces: its notes are rewritten over
    // every piece that could have traded (Engine.trade).
    // Never a trap or the Volume (the partner rules, docs/ROGUELIKE.md 3.6): the holder's own restriction, so the
    // other side's notes are still rewritten over every unmoved piece it sees (Engine.sleightEligible).
    const sleightIds = (view, side) => mine(view, side).filter(p => !p.revealed && !p.moved && p.type !== 'banner' && p.type !== 'mine' && !Engine.bound(view, p)).map(p => p.id).sort();
    defineAction({
      id: 'sleight', key: 'Q', kind: 'free', uses: m => m.sleight || 0,
      canUse: (view, side) => myTurn(view, side) && (view.uses[side].sleight || 0) > 0 && sleightIds(view, side).length >= 2,
      // A trade that would leave the holder no legal move (it boxes the only free piece in) is never offered: the
      // holder knows its own pieces, so the view can try each trade. Only a side whose every free piece is in the
      // pair needs the trial; a piece outside it keeps its moves (squares do not change, only faces).
      targets(view, side) {
        const ids = sleightIds(view, side), out = [];
        const keeps = (a, b) => swapKeepsMove(view, side, a, b);
        for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (keeps(ids[i], ids[j])) out.push({ a: ids[i], b: ids[j] });
        return out;
      },
      apply(s, side, t, fx) {
        fx.trade(t.a, t.b, Engine.sleightEligible(s, side));
        fx.spend(side, 'sleight');
        // The Burglars' quiet step (a flag, js/expansions.js): the pair keeps one move, the owner's own news.
        const step = Engine.afterSleight ? Engine.afterSleight(s, side, t, fx) : null;
        return step ? [{ data: { kind: 'sleight' } }, step] : { data: { kind: 'sleight' } };
      },
    });

    // Trade (I): every unseen trade a side holds (Engine.TRADES: The Informer’s Letters, and the later deception relics),
    // free of the turn. The target names its source; the source's own uses are spent (a once-a-fight action stays
    // once a fight). The entry fires under the source's rule, so its sentence, icon and tally are its own; it says
    // which pieces (a public pair or set) and the revealed rank, never whether they traded.
    const tradesHeld = (m) => TRADES.filter(t => t.held(m || {}));
    // A trade that would leave the holder no legal move (the only free piece traded onto a boxed-in square) is never
    // offered: the holder knows its own pieces, so the view can try it, as Sleight's targets do. A feint changes no
    // face, and a side with a free piece outside the pair keeps its moves.
    // Between a turn's two moves (an armed extra move), a trade never touches a piece that has moved this turn or one
    // the armed move's lock names: the locks and the turn's moves are kept by piece, and a trade moves faces, so it
    // would let one rank move twice where the rule says a different piece (Forward!), or hand Take Up the Sword’s second
    // move to another rank (roguelike pass 5, review fixes).
    const lockIds = ex => {
      const l = ex && ex.lock;
      return !l || typeof l !== 'object' ? [] : [].concat(l.only ? [l.only] : [], l.among || [], l.not || []);
    };
    const tradeKeeps = (view, side, t) => {
      // A piece Marked three times is never hidden again (docs/STACKING.md 7.5).
      if ([t.a, t.b].some(id => !Engine.hideable(view.pieces.find(p => p.id === id)))) return false;
      // A bound piece (Skin for Skin's skinned, the Glutton's fed, the Rider's ridden: Engine.bound) is never traded,
      // so it is never offered either (Engine.trade would refuse it after the use was spent).
      if ([t.a, t.b].some(id => Engine.bound(view, view.pieces.find(p => p.id === id)))) return false;
      const ex = view.extra && view.extra[side];
      if (view.movedThisTurn[side].length || (ex && ex.armed)) {
        const held = view.movedThisTurn[side].concat(lockIds(ex));
        if (held.indexOf(t.a) >= 0 || held.indexOf(t.b) >= 0) return false;
      }
      // Combat rules (coord): between a turn's two baseline actions, the pieces of the first (a Prod's or a Survey's,
      // which move nothing) are held too: the baseline's "another piece" is kept by piece, as the locks are.
      if (coordOn(view, side) && (Engine.coordRound ? Engine.coordRound(view, side).acts : Engine.coordActs(view, side)).some(a => a.ids.indexOf(t.a) >= 0 || a.ids.indexOf(t.b) >= 0)) return false;
      return t.swap === false || swapKeepsMove(view, side, t.a, t.b);
    };
    defineAction({
      id: 'trade', key: 'I', kind: 'free', held: m => tradesHeld(m).length > 0,
      canUse: (view, side) => myTurn(view, side) && tradesHeld(view.mods[side]).some(t => Engine.usesLeft(view, side, t.id) > 0),
      targets(view, side) {
        const out = [];
        for (const t of tradesHeld(view.mods[side])) if (Engine.usesLeft(view, side, t.id) > 0) out.push(...t.targets(view, side).filter(x => tradeKeeps(view, side, x)));
        return out;
      },
      apply(s, side, t, fx) {
        const src = TRADES.find(x => x.id === t.src);
        if (!src) return false;
        const a = Engine.byId(s, t.a), b = Engine.byId(s, t.b);
        const shown = [a, b].filter(p => p.revealed).map(p => p.type);
        const elig = src.eligible(s, side, t);
        fx.trade(t.a, t.b, elig, { swap: t.swap !== false, known: src.known || null, why: src.id, trap: !!src.trap, volume: !!src.volume });
        if (src.uses !== false && s.uses[side] && src.id in s.uses[side]) fx.spend(side, src.id);
        if (src.used) src.used(s, side, t, fx);
        // The entry names the public set (the pieces the other side's notes were rewritten over), never the pair
        // where the pair is the holder's secret (the False-Bottomed Valise’s Volume, the Thimblerigger’s Cups’ partner), and the revealed
        // rank; never whether they traded.
        return { rule: src.id, ids: elig.slice(), data: { kind: 'trade', src: src.id, shown, n: elig.length } };
      },
      // One sentence for the holder, for a target (the screen's hint and the bot's notes): what it will do.
      explain(view, side, t) {
        const a = view.pieces.find(p => p.id === t.a), b = view.pieces.find(p => p.id === t.b);
        const n = x => (x && x.type ? x.type : 'piece');
        return t.swap === false ? `${n(a)} and ${n(b)} go face down, untraded` : `${n(a)} and ${n(b)} trade places, face down`;
      },
    });
    /* The target for a pair and a choice (trade or feint) when more than one source offers it (a revealed piece
     * the Informer’s Letters and the Thimblerigger’s Cups could both hide): a source with no count first, so a counted use is kept;
     * then the order the sources were defined in. */
    Engine.tradePick = (view, side, a, b, swap) => {
      const ts = Engine.ACTIONS.trade.targets(view, side).filter(t => t.a === a && t.b === b && t.swap === (swap !== false));
      const free = ts.find(t => Engine.usesLeft(view, side, t.src) === Infinity);
      return free || ts[0] || null;
    };

    for (const id of ['lateHour', 'misplacedBook', 'quietMind', 'trueName', 'exchangedFaces']) {
      defineRule({ id, seen: 'all', mod: id });
    }
    defineRule({
      id: 'clearedAisle', seen: 'all',
      on: { deploy(s, ctx, side, fx) {
        const foe = opponent(side), front = Engine.frontRow(s, foe);
        for (const p of s.pieces.filter(p => p.owner === foe && p.r === front)) fx.learn(side, p.id, ['mine'], 'clearedAisle');
        return { data: {} };
      } },
    });
    defineRule({
      id: 'secondCatalogue', seen: 'owner',
      on: { killed(s, ctx, side, fx) {
        if (ctx.side !== side || !ctx.attacked || !ctx.piece || ctx.piece.id !== ctx.hiddenDefender || !ctx.to) return;
        const ids = [], [row, col] = ctx.to;
        const step = side === 'player' ? -1 : 1;
        for (let n = 1; n <= Engine.copies(s.mods[side], 'secondCatalogue'); n++) {
          const p = Engine.inBounds(s, row + n * step, col) && Engine.pieceAt(s, row + n * step, col);
          if (!p || p.owner === side || p.revealed) continue;
          fx.learn(side, p.id, p.type === 'mine' ? Engine.TYPES.filter(t => t !== 'mine') : ['mine'], 'secondCatalogue');
          ids.push(p.id);
        }
        if (ids.length) return { ids, data: {} };
      } },
    });
    defineRule({
      id: 'sellFace', seen: 'all',
      on: { fightStart(s, ctx, side, fx) {
        const pending = fx.pending();
        // Under the Hand of Glory no face of yours may be shown by a rule: every face sold is short, and paid as one.
        const pool = s.mods[side].handOfGlory ? [] : mine(s, side).filter(p => !p.revealed && p.type !== 'banner' && !Engine.abilityHeld(s, p, 'lidless') && !pending.includes(p.id));
        const count = Engine.copies(s.mods[side], 'sellFace'), out = [];
        for (let i = 0; i < count && pool.length; i++) {
          const p = pool.splice(Math.floor(fx.rand() * pool.length), 1)[0];
          fx.reveal(p.id, 'start');
          out.push({ ids: [p.id], data: {} });
        }
        if (out.length < count) out.push({ data: { short: count - out.length } });
        return out;
      } },
    });
    defineRule({
      id: 'nameFaces', seen: 'all',
      on: { fightStart(s, ctx, side, fx) {
        const pending = fx.pending();
        const pool = s.mods[side].handOfGlory ? [] : mine(s, side).filter(p => !p.revealed && p.type !== 'banner' && !p.mask && !Engine.abilityHeld(s, p, 'lidless') && !pending.includes(p.id));
        const count = Engine.copies(s.mods[side], 'nameFaces') * 2, out = [];
        for (let i = 0; i < count && pool.length; i++) {
          const p = pool.splice(Math.floor(fx.rand() * pool.length), 1)[0];
          fx.reveal(p.id, 'start');
          out.push({ ids: [p.id], data: {} });
        }
        if (out.length < count) out.push({ data: { short: count - out.length } });
        return out;
      } },
    });
    const bookPartners = (s, side) => mine(s, side).filter(p => !p.revealed && !p.mask && !p.moved && !Engine.bound(s, p));
    const hiddenFoe = (s, side) => s.pieces.filter(p => p.owner === opponent(side) && p.alive && !p.revealed && p.r !== Engine.backRow(s, p.owner));
    Engine.defineTrade({
      id: 'misplacedBook', action: 'rite', held: () => false, volume: true, trap: true,
      eligible: (s, side) => bookPartners(s, side).map(p => p.id),
      targets(view, side) {
        if ((view.volumeMoves && view.volumeMoves[side]) > 0) return [];
        const pool = bookPartners(view, side), book = pool.find(p => p.type === 'banner');
        return book ? pool.filter(p => p !== book && tradeKeeps(view, side, { a: book.id, b: p.id }))
          .map(p => ({ id: 'misplacedBook', a: book.id, b: p.id })) : [];
      },
    });
    defineAction({
      id: 'rite', key: 'V', kind: 'free', uses: m => m.rite || 0,
      canUse: (view, side) => myTurn(view, side) && (view.uses[side].rite || 0) > 0,
      targets(view, side, only) {
        const m = view.memo[side];
        const out = [];
        if (view.tide && !view.tideTurned && !m.lateHour && !view.mods[side].soldHour) out.push({ id: 'lateHour' });
        if (!m.quietMind) out.push({ id: 'quietMind' });
        if (!m.trueName) for (const rank of [1, 2, 3, 4, 5, 6, 7, 'mine']) out.push({ id: 'trueName', rank });
        if (mine(view, side).some(p => !p.revealed && p.type !== 'banner' && !Engine.abilityHeld(view, p, 'lidless'))) {
          for (const p of hiddenFoe(view, side)) out.push({ id: 'exchangedFaces', piece: p.id });
        }
        out.push(...TRADES.find(t => t.id === 'misplacedBook').targets(view, side));
        // The occult overhaul's rites (js/rites.js, docs/OCCULT_OVERHAUL.md section 6): each lists its own targets.
        for (const id in Engine.RITE_DEFS || {}) if (!only || only === id) out.push(...Engine.RITE_DEFS[id].targets(view, side));
        // The rites that buy an action (the flag riteActions): each names a soldier on the board.
        if (Engine.flagOn(view, side, 'riteActions') && Engine.EXPANSIONS && Engine.EXPANSIONS.actionRites) {
          for (const id of Object.keys(Engine.EXPANSIONS.actionRites)) {
            if (only && only !== id) continue;
            for (const p of mine(view, side).filter(q => q.r >= 0 && INFO[q.type] && INFO[q.type].mover)) out.push({ id, piece: p.id });
          }
        }
        return only ? out.filter(t => t.id === only) : out;
      },
      apply(s, side, t, fx) {
        const data = {}, ids = [];
        // The form the rite is read in (js/rites.js: 0 ordinary, 1 Inscribed, 2 Forbidden), as the run set it.
        const form = (s.memo[side] && s.memo[side].riteForms && s.memo[side].riteForms[t.id]) || 0;
        if (form) data.form = form;
        switch (t.id) {
          case 'lateHour':
            fx.memo(side, 'lateHour', true);
            if (form) fx.memo(side, 'lateTier', form);
            break;
          case 'quietMind':
            fx.memo(side, 'quietMind', true);
            if (form) fx.memo(side, 'quietTier', form);
            break;
          case 'trueName':
            fx.memo(side, 'trueName', t.rank);
            if (form) fx.memo(side, 'trueNameTier', form);
            data.rank = t.rank;
            break;
          case 'misplacedBook': {
            const trade = TRADES.find(x => x.id === t.id);
            const candidates = trade.eligible(s, side);
            if (!Engine.trade(s, side, t.a, t.b, candidates, t.id, trade)) return false;
            // All eligible squares could have received the Volume. The identities of the pair stay private.
            s.zones[opponent(side)].push({ ids: candidates, type: 'banner', n: 1, why: t.id });
            if (form && Engine.RITE_FORM_HOOKS) Engine.RITE_FORM_HOOKS.misplacedBook(s, side, t, fx, form);
            break;
          }
          case 'exchangedFaces': {
            const id = Engine.callOne(s, side, 'rule', p => p.type !== 'banner' && !Engine.abilityHeld(s, p, 'lidless'));
            ids.push(id);
            if (fx.reveal(t.piece, 'rule')) ids.push(t.piece);
            if (form && Engine.RITE_FORM_HOOKS) Engine.RITE_FORM_HOOKS.exchangedFaces(s, side, t, fx, form);
            break;
          }
          default: {
            const R = Engine.RITE_DEFS && Engine.RITE_DEFS[t.id];
            if (R) {
              const got = R.apply(s, side, t, fx, form);
              if (!got) return false;
              ids.push(...(got.ids || []));
              Object.assign(data, got.data || {});
              break;
            }
            const A = Engine.flagOn(s, side, 'riteActions') && Engine.EXPANSIONS && Engine.EXPANSIONS.actionRites && Engine.EXPANSIONS.actionRites[t.id];
            const p = A && Engine.byId(s, t.piece);
            if (!p || !p.alive || p.owner !== side || p.r < 0 || !INFO[p.type].mover) return false;
            const list = ((s.memo[side] && s.memo[side].bank) || []).concat([Object.assign({ src: 'riteActions', by: p.id, rite: t.id }, A)]);
            fx.memo(side, 'bank', list);
            ids.push(p.id);
            data.kept = A.type;
          }
        }
        fx.spend(side, 'rite');
        // How many rites this side has read this fight (the Order's Consecrated reads it, js/expansions.js).
        if (Engine.flagOn(s, side, 'consecrated')) fx.memo(side, 'ritesRead', ((s.memo[side] && s.memo[side].ritesRead) || 0) + 1);
        return { rule: t.id, ids, data };
      },
    });

    // Raise (the Order): a fallen piece rises, face down, on the back row. The run pays its sanity.
    defineAction({
      id: 'raise', key: 'Q', kind: 'free', uses: m => m.raise || 0,
      canUse: (view, side) => myTurn(view, side) && (view.uses[side].raise || 0) > 0,
      targets(view, side) {
        // Room where a piece stands up (Engine.entryFree: its rows, or the nearest dry row once the sea has them).
        if (!Engine.entryFree(view, side).length) return [];
        // The Vessel (a flagged tide-mark, js/expansions.js) gave itself once: it is never raised.
        return view.pieces.filter(p => p.owner === side && !p.alive && p.type !== 'banner' && !Engine.abilityHeld(view, p, 'theVessel')).map(p => p.id);
      },
      apply(s, side, id, fx) {
        const piece = Engine.byId(s, id);
        piece.raisedBy = 'raise';
        fx.enter(side, id);
        fx.spend(side, 'raise');
        return { ids: [id], data: { kind: 'raise' } };
      },
    });

    // Steel (Nerve): once a fight, free of the turn, the side steels itself for this turn's attack (the steel rule
    // above). In a descent the run pays its sanity (Run.useAction checks and pays it); mods.steel is set only there.
    defineAction({
      id: 'steel', key: 'E', kind: 'free', uses: m => (m.steel ? 1 : 0),
      // Never under the Nailed General Order (docs/RELIC_CATALOG.md batch E): nothing of yours draws back.
      canUse: (view, side) => myTurn(view, side) && (view.uses[side].steel || 0) > 0 && !steeled(view, side) && !view.mods[side].orderOfNoRetreat,
      targets: () => [null],
      apply(s, side, target, fx) {
        fx.spend(side, 'steel');
        fx.memo(side, 'steel', { armed: true });
        return { data: { kind: 'steel' } };
      },
    });

    // Stand down (X; docs/STACKING.md 7.8): an extra move granted by a stacked count (Take Up the Sword chain from its second
    // extra move on, Fleet's run again) is a "may": the side may refuse it, and the turn passes. At one copy of
    // everything no such extra move is armed, so the action is never offered and every armed move is made as ever.
    defineAction({
      id: 'standDown', key: 'X', kind: 'turn',
      canUse: (view, side) => myTurn(view, side) && !!(view.extra[side] && view.extra[side].armed && view.extra[side].standDown),
      targets: () => [null],
      apply(s, side) {
        const src = (s.extra[side] && s.extra[side].src) || null;
        s.extra[side] = null;
        // Fleet's run again is the holder's to know (its rule is seen by the owner, and no view of the other side's
        // shows a Fleet extra): standing it down is told to the holder only, and for the other side the turn simply
        // passes, as after a single run. Take Up the Sword chain is public, and so is refusing it.
        return src === 'fleet' ? { data: { kind: 'standDown', src }, seen: 'owner' } : { data: { kind: 'standDown', src } };
      },
    });

    /* ---------- Roguelike pass 7: mobility (docs/ROGUELIKE.md 9, 24, 36) ----------
     * Pinning is Engine.pinOf (positions only). Breakthrough and Chain of Command arm an extra move after a kill
     * by attacking. Breakthrough resolves first: the step, then the chain, and the step is one square or Stay (Z). */
    const emptyBeside = (s, p) => Engine.DIRS.some(([dr, dc]) => {
      const r = p.r + dr, c = p.c + dc;
      return Engine.inBounds(s, r, c) && !Engine.isLake(s, r, c) && !Engine.pieceAt(s, r, c);
    });
    // The flagged Signaller’s Flags (js/revisions.js): a Strike, by any soldier that has not moved, hidden or not.
    const chainExtra = (s, side) => Object.assign({
      // The two actions: any piece of yours, the one that destroyed included (no "has not moved this turn").
      lock: twoOf(s, side) ? null : { not: (s.movedThisTurn[side] || []).slice() },
      noHidden: true, noVolume: true, openTarget: true, src: 'chain',
      standDown: Engine.copies(s.mods[side], 'chain') >= 2,
    }, s.mods[side].xf_chainCommand ? { noHidden: false, attackOnly: true, type: 'strike', standDown: true, optional: true } : {});
    // The killer, when this side destroyed a piece by attacking and still stands.
    const killerOf = (ctx, side) => {
      if (!ctx || (ctx.cause && ctx.cause !== 'fight') || ctx.side !== side || !ctx.attacked) return null;
      const k = ctx.killer;
      if (!k || k.owner !== side || !k.alive) return null;
      if (ctx.piece && ctx.piece.owner === side && ctx.piece !== k) return null;
      return k;
    };
    defineRule({ id: 'pinningFire' });
    defineRule({
      id: 'breakthrough',
      uses: m => 2 * Engine.copies(m, 'breakthrough'),
      on: {
        killed(s, ctx, side, fx) {
          const k = killerOf(ctx, side);
          if (!k || !((s.uses[side] || {}).breakthrough > 0) || !emptyBeside(s, k)) return;
          const n = Engine.copies(s.mods[side], 'breakthrough');
          fx.spend(side, 'breakthrough');
          // The action economy (js/grants.js): with the grants flag the chain no longer waits on this step by a pairing of
          // the two rules; it arms on its own and waits on the pending list.
          fx.arm(side, {
            lock: { only: k.id }, noAttack: true, oneStep: true, src: 'breakthrough', stay: true,
            standDown: n >= 2, thenChain: !Engine.grantsOn(s, side) && ((s.uses[side] || {}).chain || 0) > 0,
          });
          return { ids: [k.id], data: { kind: 'breakthrough', type: k.type } };
        },
      },
    });
    defineRule({
      id: 'chain',
      uses: m => 3 * Engine.copies(m, 'chain'),
      on: {
        killed(s, ctx, side, fx) {
          const k = killerOf(ctx, side);
          if (!k || !((s.uses[side] || {}).chain > 0)) return;
          // Breakthrough takes this kill's extra move; the chain is armed after the step, or when the piece stays. With the
          // grants flag the chain is armed now and waits behind the step on the pending list.
          if (!Engine.grantsOn(s, side) && ((s.uses[side] || {}).breakthrough || 0) > 0 && emptyBeside(s, k)) return;
          fx.spend(side, 'chain');
          fx.arm(side, chainExtra(s, side));
          return { ids: [k.id], data: { kind: 'chain', type: k.type } };
        },
        afterMove(s, ctx, side, fx) {
          const x = ctx.extra;
          if (!x || x.src !== 'breakthrough' || !x.thenChain || ctx.side !== side) return;
          if (!((s.uses[side] || {}).chain > 0)) return;
          fx.spend(side, 'chain');
          fx.arm(side, chainExtra(s, side));
          return { ids: [ctx.mover.id], data: { kind: 'chain', after: true } };
        },
      },
    });
    // Stay (Z): decline Breakthrough’s step. A chain that was waiting on that kill still comes.
    defineAction({
      id: 'stay', key: 'Z', kind: 'free',
      held: () => false,
      canUse: (view, side) => myTurn(view, side) && !!(view.extra[side] && view.extra[side].armed && view.extra[side].stay),
      targets: () => [null],
      apply(s, side) {
        const x = s.extra[side];
        s.extra[side] = null;
        if (x && x.thenChain && (s.uses[side].chain || 0) > 0 && Engine.armExtra(s, side, chainExtra(s, side))) {
          s.uses[side].chain--;
          return { data: { kind: 'stay', chained: true } };
        }
        s.passTurn = side;
        return { data: { kind: 'stay' } };
      },
    });

    /* ---------- The expeditions' themes (docs/EXPEDITIONS.md) ----------
     * Each expedition holds one signature action (key G; the Grand Army's is Steel, E), once a fight, and some
     * hold a doctrine rule beside it. The horrors hold none of them. */
    const distOf = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c);
    const lakeNotEye = (v, r, c) => Engine.inBounds(v, r, c) && Engine.isLake(v, r, c) && !(v.eyes || []).some(([er, ec]) => er === r && ec === c);
    const lakesBeside = (v, r, c) => Engine.DIRS.map(([dr, dc]) => [r + dr, c + dc]).filter(([r2, c2]) => lakeNotEye(v, r2, c2)).map(([r2, c2]) => r2 * v.cols + c2);

    // Light feet (the Burglars): their 1s and 3s step up to two squares in a straight line. Public, as Soft Shoes.
    defineRule({ id: 'lightFeet', seen: 'all', moves: { span: 2, types: ['assassin', 'martyr', 'sapper'] } });

    // Pick and shovel (the Dig): instead of moving, a 3 knocks down a square of shelving, water or rock beside it
    // (never an Eye); it stays open for the fight. Clearing never cuts the board, so no check is needed. The 3 is
    // revealed: the act shows what it is.
    defineAction({
      id: 'demolish', key: 'J', kind: 'turn', uses: m => m.demolish || 0,
      // The flagged maneuvers (js/expansions.js digManeuvers): knocking shelving down leaves the turn's move.
      keepsTurn: (s, side) => Engine.flagOn(s, side, 'digManeuvers'),
      // Combat rules (coord): the tactical action, by a 3 that has not acted this turn (turnActionOpen, freshPiece).
      canUse: (view, side) => myTurn(view, side) && !view.extra[side] && turnActionOpen(view, side) && (view.uses[side].demolish || 0) > 0,
      targets(view, side) {
        const out = [];
        for (const p of mine(view, side).filter(q => q.type === 'sapper' && freshPiece(view, side, q.id)).sort((a, b) => (a.id < b.id ? -1 : 1)))
          for (const [dr, dc] of Engine.DIRS) if (lakeNotEye(view, p.r + dr, p.c + dc)) out.push({ by: p.id, r: p.r + dr, c: p.c + dc });
        return out;
      },
      apply(s, side, t, fx) {
        const p = Engine.byId(s, t.by), m = (s.memo[side] && s.memo[side].demolish) || { cleared: [] };
        fx.reveal(p.id, 'act');
        fx.terrain(t.r, t.c, 0);
        fx.memo(side, 'demolish', { cleared: m.cleared.concat([[t.r, t.c]]) });
        fx.spend(side, 'demolish');
        // The flagged Open Passage (js/revisions.js): the 3 keeps a free step.
        if (Engine.flagOn(s, side, 'openPassage')) fx.memo(side, 'bank', Engine.reviseBank(s, side, { src: 'openPassage', type: 'step', by: p.id, free: true }));
        return { ids: [p.id], data: { kind: 'demolish', at: [t.r, t.c] } };
      },
    });

    // The Shaft (the Dig): instead of moving, a piece beside shelving or water drops under the floor and comes up on
    // an empty square beside another square of shelving or water. To the other side it is a one-square move.
    defineAction({
      id: 'shaft', key: 'G', kind: 'turn', uses: m => (m.shaft ? 1 : 0),
      // The flagged Shaft (js/expansions.js shaftStrike): the soldier that came up may step or strike at once.
      keepsTurn: (s, side, t) => Engine.flagOn(s, side, 'shaftStrike') && !!t && Engine.shaftFollows && Engine.shaftFollows(s, side, t),
      // Combat rules (coord): the tactical action, by a piece that has not acted this turn (turnActionOpen, freshPiece).
      canUse: (view, side) => myTurn(view, side) && !view.extra[side] && turnActionOpen(view, side) && (view.uses[side].shaft || 0) > 0,
      // { by, r, c }
      targets(view, side) {
        const out = [], ends = [];
        for (let r = 0; r < view.rows; r++) for (let c = 0; c < view.cols; c++) {
          if (Engine.isLake(view, r, c) || Engine.pieceAt(view, r, c)) continue;
          const ls = lakesBeside(view, r, c);
          if (ls.length) ends.push({ r, c, ls });
        }
        for (const p of mine(view, side).filter(q => INFO[q.type].mover && Engine.movesFor(view, q).length >= 0 && freshPiece(view, side, q.id)).sort((a, b) => (a.id < b.id ? -1 : 1))) {
          const mine0 = lakesBeside(view, p.r, p.c);
          if (!mine0.length) continue;
          for (const e of ends) if (e.ls.some(x => mine0.indexOf(x) < 0)) out.push({ by: p.id, r: e.r, c: e.c });
        }
        return out;
      },
      apply(s, side, t, fx) {
        const p = Engine.byId(s, t.by), from = [p.r, p.c];
        fx.shift(p.id, t.r, t.c, 'shaft');
        fx.spend(side, 'shaft');
        if (Engine.flagOn(s, side, 'shaftStrike') && Engine.shaftFollows && Engine.shaftFollows(s, side, t))
          fx.arm(side, { lock: { only: p.id }, oneStep: true, src: 'shaftStrike', type: 'act', standDown: true, optional: true });
        return { ids: [p.id], data: { kind: 'shaft', from, to: [t.r, t.c] } };
      },
    });

    // The Jemmy (the Burglars): free of the turn, a piece of the holder's beside a hidden piece of the other side's
    // (never one on its back row, where the Volume stands) peeks at it. The holder learns what it is (its facts, its
    // own); the other side is told a lock was picked, never where.
    defineAction({
      id: 'jemmy', key: 'G', kind: 'free', uses: m => (m.jemmy ? 1 : 0),
      canUse: (view, side) => myTurn(view, side) && (view.uses[side].jemmy || 0) > 0,
      // { by, at }
      targets(view, side) {
        const o = opponent(side), br = Engine.backRow(view, o), out = [];
        const known = q => (view.facts[q.id] || []).length >= Engine.TYPES.length - 1;
        for (const p of mine(view, side).sort((a, b) => (a.id < b.id ? -1 : 1)))
          for (const q of view.pieces.filter(x => x.owner === o && seenHidden(x) && x.r !== br && distOf(p, x) === 1 && !known(x)).sort((a, b) => (a.id < b.id ? -1 : 1)))
            out.push({ by: p.id, at: q.id });
        return out;
      },
      apply(s, side, t, fx) {
        const q = Engine.byId(s, t.at);
        fx.learn(side, q.id, Engine.TYPES.filter(x => x !== q.type), 'jemmy');
        fx.spend(side, 'jemmy');
        // The flagged Jemmy (js/revisions.js jemmyStep): the peeker keeps a free step.
        if (Engine.flagOn(s, side, 'jemmyStep')) fx.memo(side, 'bank', Engine.reviseBank(s, side, { src: 'jemmyStep', type: 'step', by: t.by, free: true }));
        return [{ ids: [t.by, q.id], data: { kind: 'peek', type: q.type }, seen: 'owner' }, { ids: [], data: { kind: 'picked' }, seen: 'all', other: true }];
      },
    });

    // The Hymn (the Order): free of the turn, two of the holder's pieces side by side are sung into one for the
    // fight. Both are revealed (the act shows them); `at` leaves the board as fallen (it may be raised), and `by`
    // rises one rank above the higher of the two (up to the top) with both pieces' abilities.
    const HYMN_RISE = { 1: 'runner', 2: 'sapper', 3: 'major', 4: 'colonel', 5: 'captain', 6: 'warlord', 7: 'warlord' };
    const hymnTo = (a, b) => HYMN_RISE[Math.max(INFO[a].rank, INFO[b].rank)];
    Engine.hymnTo = hymnTo;
    defineAction({
      id: 'hymn', key: 'G', kind: 'free', uses: m => (m.hymn ? 1 : 0),
      canUse: (view, side) => myTurn(view, side) && (view.uses[side].hymn || 0) > 0,
      // { by: the piece that stays, at: the piece sung into it }
      targets(view, side) {
        const ps = mine(view, side).filter(p => INFO[p.type].mover).sort((a, b) => (a.id < b.id ? -1 : 1)), out = [];
        for (const a of ps) for (const b of ps) if (a !== b && distOf(a, b) === 1) out.push({ by: a.id, at: b.id });
        // Never one that leaves the side nothing that may move (the pair are its last movers and the one that stays
        // is boxed in): the holder knows its own pieces, so the view can try it.
        return out.filter(t => {
          const rest = ps.filter(p => p.id !== t.at);
          return rest.some(p => p.id !== t.by) || Engine.movesFor(Object.assign({}, view, { extra: { player: null, enemy: null } }), Object.assign({}, ps.find(p => p.id === t.by))).length > 0;
        });
      },
      apply(s, side, t, fx) {
        const a = Engine.byId(s, t.by), b = Engine.byId(s, t.at), to = hymnTo(a.type, b.type);
        fx.reveal(a.id, 'act'); fx.reveal(b.id, 'act');
        fx.fuse(a.id, b.id, to);
        fx.spend(side, 'hymn');
        return { ids: [a.id, b.id], data: { kind: 'hymn', from: a.type, gone: b.type, to } };
      },
    });

    // The Whistle (the Kennel): instead of moving, the holder names a square and every dog of its pack steps one
    // square toward it, nearest first, where the way is open (never an attack). Each dog that steps is known, to the
    // other side, to be a dog.
    // only (optional): the ids of the dogs that may answer (the Kennel's Pack Leader calls those near it).
    const whistlePlan = (v, side, r, c, only) => {
      const pk = v.mods[side].pack || [], plan = [], max = v.mods[side].stackMax || 0;
      const occ = new Map();
      for (const q of v.pieces) if (q.alive && q.r >= 0) occ.set(q.r * v.cols + q.c, { id: q.id, n: 1 + ((q.under && q.under.length) || q.pile || 0), owner: q.owner, type: q.type });
      // Combat rules (coord): after the maneuver, a dog that has acted this turn stays where it is (the turn's second
      // action is by other pieces); it still stands in the others' way.
      const done = coordOn(v, side) ? actedThisTurn(v, side) : null;
      const dogs = mine(v, side).filter(p => p.r >= 0 && pk.indexOf(p.type) >= 0 && !(done && done.indexOf(p.id) >= 0) && (!only || only.indexOf(p.id) >= 0)).sort((a, b) => (Math.abs(a.r - r) + Math.abs(a.c - c)) - (Math.abs(b.r - r) + Math.abs(b.c - c)) || (a.id < b.id ? -1 : 1));
      for (const p of dogs) {
        const d0 = Math.abs(p.r - r) + Math.abs(p.c - c);
        if (!d0) continue;
        const carried = (p.under && p.under.length) || p.pile || 0;
        const steps = Engine.DIRS.map(([dr, dc]) => [p.r + dr, p.c + dc])
          .filter(([r2, c2]) => {
            if (!Engine.inBounds(v, r2, c2) || Engine.isLake(v, r2, c2) || Math.abs(r2 - r) + Math.abs(c2 - c) >= d0) return false;
            const o = occ.get(r2 * v.cols + c2);
            if (!o) return true;
            // A dog that carries a pile moves it whole and never piles onto another (Engine.canPile); a pile has room
            // for one more while it holds fewer than the stack.
            return max > 1 && !carried && o.owner === side && pk.indexOf(o.type) >= 0 && o.n < max;
          })
          .sort((a, b) => Math.abs(b[0] - p.r) * Math.abs(r - p.r) + Math.abs(b[1] - p.c) * Math.abs(c - p.c) - (Math.abs(a[0] - p.r) * Math.abs(r - p.r) + Math.abs(a[1] - p.c) * Math.abs(c - p.c)));
        if (!steps.length) continue;
        const [r2, c2] = steps[0];
        const key = r2 * v.cols + c2, o = occ.get(key);
        occ.delete(p.r * v.cols + p.c);
        if (o) { o.n++; plan.push({ id: p.id, r: r2, c: c2, pile: o.id }); }
        else { occ.set(key, { id: p.id, n: 1 + carried, owner: side, type: p.type }); plan.push({ id: p.id, r: r2, c: c2 }); }
      }
      return plan;
    };
    Engine.whistlePlan = whistlePlan;
    defineAction({
      id: 'whistle', key: 'G', kind: 'turn', uses: m => (m.whistle ? 1 : 0),
      // The Kennel's collective maneuver (a flag, js/expansions.js): the Whistle keeps the turn's move (under
      // coordinated turns it is the maneuver; the dogs that stepped take no other action).
      keepsTurn: (s, side) => Engine.flagOn(s, side, 'whistleManeuver'),
      maneuverNames: true,
      // Combat rules (coord): the tactical action, first or after the maneuver (turnActionOpen); the dogs that step are its
      // pieces (whistlePlan leaves out one that has acted; js/engine.js useAction records those that step).
      canUse: (view, side) => myTurn(view, side) && !view.extra[side] && turnActionOpen(view, side) && (view.uses[side].whistle || 0) > 0,
      // { r, c }: a square some dog would step toward.
      targets(view, side) {
        const out = [];
        for (let r = 0; r < view.rows; r++) for (let c = 0; c < view.cols; c++) if (!Engine.isLake(view, r, c) && whistlePlan(view, side, r, c).length) out.push({ r, c });
        return out;
      },
      apply(s, side, t, fx) {
        const plan = whistlePlan(s, side, t.r, t.c), o = opponent(side), pk = s.mods[side].pack || [];
        const notDog = Engine.TYPES.filter(x => pk.indexOf(x) < 0);
        for (const st of plan) {
          if (st.pile) fx.pile(st.id, st.pile);
          else fx.shift(st.id, st.r, st.c, 'whistle');
          if (!s.mods[side].unreadable) fx.learn(o, st.id, notDog, 'whistle');
        }
        fx.spend(side, 'whistle');
        return { ids: plan.map(x => x.id), data: { kind: 'whistle', at: [t.r, t.c], n: plan.length } };
      },
    });

    // The Restraint (the Asylum): free of the turn, a revealed piece of the other side's that moves is strapped down:
    // it cannot move or attack for its next three turns.
    const RESTRAINT_LOSSES = 1;
    // One horror strapped down, as the Restraint does it (the Night Nurse’s Report of the revised catalog restrains by
    // the same hand: js/catalog-relics.js). `records` carries the committal records written in the same action.
    function restrainOne(s, side, id, fx, records) {
      fx.hold(id, RESTRAINT_LOSSES);
      // A record of the committal for each horror strapped down (the committalRecords flag): a second Restraint never
      // overwrites the first. Without it, the one slot.
      if (s.mods[side].committal && Engine.flagOn(s, side, 'committalRecords')) {
        const was = (records && records.committals) || (s.memo[side] && s.memo[side].committals) || {};
        const now = Object.assign({}, was, { [id]: Engine.armyLoss(s, opponent(side)) + RESTRAINT_LOSSES });
        if (records) records.committals = now;
        fx.memo(side, 'committals', now);
      } else if (s.mods[side].committal) fx.memo(side, 'committal', { id, loss: Engine.armyLoss(s, opponent(side)) + RESTRAINT_LOSSES });
    }
    Engine.restrainOne = restrainOne;
    Engine.RESTRAINT_LOSSES = RESTRAINT_LOSSES;
    defineAction({
      // The Leather Restraints (the revised catalog, batch I5): one more use a copy.
      id: 'restraint', key: 'G', kind: 'free', uses: m => (m.restraint ? 1 + Engine.copies(m, 'leatherRestraints') : 0),
      canUse: (view, side) => myTurn(view, side) && (view.uses[side].restraint || 0) > 0,
      targets: (view, side) => view.pieces.filter(q => q.owner === opponent(side) && q.alive && q.revealed && q.type && INFO[q.type].mover).map(q => q.id).sort(),
      apply(s, side, id, fx) {
        restrainOne(s, side, id, fx);
        fx.spend(side, 'restraint');
        return { ids: [id], data: { kind: 'restraint', losses: RESTRAINT_LOSSES } };
      },
    });

    // Treatment (the Asylum's track): a piece of the other side's destroyed while held (the Restraint) or
    // held down. The run pays its sanity back (Run: C.SANITY.treatment).
    defineRule({
      id: 'treatment', seen: 'all', each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner === side) return;
          const held = Engine.heldNow(s, p);
          let n = 0;
          for (const [dr, dc] of Engine.DIRS) {
            const q = Engine.inBounds(s, p.r + dr, p.c + dc) && Engine.pieceAt(s, p.r + dr, p.c + dc);
            if (q && q.owner === side && q.alive) n++;
          }
          if (ctx.killer && ctx.killer.owner === side && ctx.from && ctx.killer.r === p.r && ctx.killer.c === p.c && Math.abs(ctx.from[0] - p.r) + Math.abs(ctx.from[1] - p.c) === 1) n++;
          if (!held && !(s.mods[side].holdDown && n >= 2)) return;
          return { ids: [p.id], data: { kind: 'treated' } };
        },
      },
    });

    // Overhaul (the Works): free of the turn, a fallen machine of the holder's (mods.overhaul lists the kinds) is
    // rebuilt, face down, on its back row. The run pays its parts.
    defineAction({
      id: 'overhaul', key: 'G', kind: 'free', uses: m => (m.overhaul && m.overhaul.length ? 1 : 0),
      canUse: (view, side) => myTurn(view, side) && (view.uses[side].overhaul || 0) > 0,
      targets(view, side) {
        const kinds = view.mods[side].overhaul || [];
        if (!Engine.entryFree(view, side).length) return [];
        return view.pieces.filter(p => p.owner === side && !p.alive && kinds.indexOf(p.type) >= 0).map(p => p.id).sort();
      },
      apply(s, side, id, fx) {
        fx.enter(side, id);
        fx.spend(side, 'overhaul');
        return { ids: [id], data: { kind: 'overhaul' } };
      },
    });

    // Both anchors are chosen explicitly and shown to the other side. The wire follows their positions.
    const segmentsLeft = (v, side) => (Engine.wireSegments ? Engine.wireSegments(v, side) : 0);
    defineAction({
      id: 'drawWire', key: 'G', kind: 'free', uses: m => (m.drawWire ? 1 : 0),
      // A redraw (the Watch's flagged wireRedraw and Extended Spool, js/expansions.js): once the wire's own use is
      // spent, or while it stands, it is drawn again to reconnect it or to move it to new anchors. One wire at a time.
      // A segment (the Spare Spool, a flagged Watch relic, js/expansions.js): once the wire is drawn, each copy draws
      // it once more in the fight between another pair of traps, added beside the links that stand and never moving
      // them. A redraw is offered only while no segment is.
      canUse: (view, side) => myTurn(view, side) && view.mods[side].layLine &&
        (((view.uses[side].drawWire || 0) > 0 && !view.memo[side].wire) || segmentsLeft(view, side) > 0 ||
          (Engine.wireRedraws ? Engine.wireRedraws(view, side) : 0) > 0),
      targets(view, side) {
        const traps = mine(view, side).filter(p => p.type === 'mine');
        const out = [], links = [view.memo[side].wire].concat(view.memo[side].wireSegs || []).filter(Boolean);
        for (let i = 0; i < traps.length; i++) for (let j = i + 1; j < traps.length; j++) {
          const a = traps[i], b = traps[j];
          if (!Engine.wireBetween(view, a, b).length) continue;
          if (links.some(w => (w.a === a.id && w.b === b.id) || (w.a === b.id && w.b === a.id))) continue;
          out.push({ by: a.id, at: b.id }, { by: b.id, at: a.id });
        }
        return out;
      },
      apply(s, side, t, fx) {
        const mem = s.memo[side], link = { a: t.by, b: t.at };
        if (!mem.wire && (s.uses[side].drawWire || 0) > 0) {
          fx.memo(side, 'wire', link);
          fx.spend(side, 'drawWire');
        } else if (segmentsLeft(s, side) > 0) {
          // A segment stands beside the wire; with the wire itself fallen it takes the wire's place.
          if (mem.wire) fx.memo(side, 'wireSegs', (mem.wireSegs || []).concat([link]));
          else fx.memo(side, 'wire', link);
          fx.memo(side, 'wireSegDrawn', (mem.wireSegDrawn || 0) + 1);
        } else {
          fx.memo(side, 'wire', link);
          fx.memo(side, 'wireRedrawn', (mem.wireRedrawn || 0) + 1);
        }
        for (const id of [t.by, t.at]) if (!Engine.byId(s, id).revealed) fx.reveal(id, 'act');
        return { ids: [t.by, t.at], data: { kind: 'wire' }, seen: 'all' };
      },
    });

    // The kennel (the Kennel's field of up to 20): the pieces past the board's room wait in the kennel (mods.kennel,
    // public, in order). Each time a piece of the holder's falls, the next comes out, shown, on an empty square of its
    // rows (the back row first); one owed while the rows are full comes out when there is room, at its turn's end.
    const kennelOut = (s, side, fx, owed) => {
      // The Barracks Door (js/catalog-relics.js): nothing waiting comes out, and nothing is owed.
      if (s.phase === 'battle' && s.mods[side].doorThatCloses) return [];
      const list = s.mods[side].kennel || [], m = (s.memo[side] && s.memo[side].kennel) || { out: 0, owed: 0 };
      let out = m.out, left = m.owed + owed;
      // Room on the squares a piece stands up on (Engine.entryFree): its rows, or the nearest dry row once the sea has
      // taken them (the Drowning Vault). Pieces already queued this event are not on the board yet, so each takes one.
      let room = Engine.entryFree(s, side).length;
      const ids = [];
      while (left > 0 && out < list.length && room > 0) {
        const spec = list[out];
        const id = (side === 'player' ? 'p' : 'e') + 'k' + out;
        fx.enter(side, { type: spec.type, unit: spec.unit || null, quirks: spec.quirks || [], admitted: spec.admitted, id }, { revealed: true });
        ids.push(id); out++; left--; room--;
      }
      if (out >= list.length) left = 0;
      if (out !== m.out || left !== m.owed) fx.memo(side, 'kennel', { out, owed: left });
      return ids;
    };
    Engine.kennelOut = kennelOut;
    defineRule({
      id: 'kennel', seen: 'all', each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          if (!ctx.piece || ctx.piece.owner !== side || ctx.piece.type === 'banner' || s.phase !== 'battle') return;
          // The Kennel's Den Mother (a flagged ability, js/expansions.js) calls one more.
          const more = Engine.denMotherCall ? Engine.denMotherCall(s, side, ctx.piece, fx) : 0;
          const ids = kennelOut(s, side, fx, 1 + more);
          return ids.length ? { ids, data: { kind: 'kennel', n: ids.length } } : undefined;
        },
        turnEnd(s, ctx, side, fx) {
          const m = s.memo[side] && s.memo[side].kennel;
          if (ctx.side !== side || !m || !m.owed || s.phase !== 'battle') return;
          const ids = kennelOut(s, side, fx, 0);
          return ids.length ? { ids, data: { kind: 'kennel', n: ids.length } } : undefined;
        },
      },
    });

    /* ---------- The expeditions, second pass (docs/EXPEDITIONS.md): one feature of its own kind each ---------- */

    // Orders of the day (the Grand Army): one order chosen at placement (the deploy action 'orders', key O), secret
    // (s.orders, on its own side's view only) until it shows: Hold the line when it wins a tie, Advance as the fight
    // starts (the Forward! counter shows it). Fix bayonets (Steel free) and No quarter (kills count double for
    // Veterans) are the run's. Volley (once a fight, a lost attack is followed by another at the same horror) is in
    // js/expansions.js, with the grants; it shows when it fires.
    const ORDERS = ['hold', 'advance', 'bayonets', 'noQuarter', 'volley'];
    Engine.ORDERS = ORDERS;
    defineAction({
      // The Colour Party (a variant, docs/ACCESSIONS.md 4) is dealt its order (ordersDealt): never chosen.
      id: 'orders', key: 'O', kind: 'deploy', held: m => !!m.orders && !m.ordersDealt,
      canUse: (view, side) => view.phase === 'deploy' && !!view.mods[side].orders && !view.mods[side].ordersDealt,
      targets: () => ORDERS.slice(),
      apply(s, side, id) { s.orders = Object.assign({}, s.orders, { [side]: id }); return true; },
    });
    defineRule({
      id: 'orders', seen: 'all',
      on: {
        fightStart(s, ctx, side, fx) {
          if (!s.orders || s.orders[side] !== 'advance') return;
          fx.gain(side, 'forward', 1);
          fx.memo(side, 'orders', { shown: 'advance' });
          return { ids: [], data: { kind: 'order', order: 'advance' } };
        },
        attackResolved(s, ctx, side, fx) {
          if (!ctx.defender || ctx.defender.owner !== side || (ctx.by || []).indexOf('hold') < 0) return;
          if (s.memo[side] && s.memo[side].orders) return;
          fx.memo(side, 'orders', { shown: 'hold' });
          return { ids: [ctx.defender.id], data: { kind: 'order', order: 'hold' } };
        },
      },
    });

    // Laying the walls (the Dig): at placement, up to mods.layWalls times, a square of shelving or water in the middle
    // rows (never an Eye) is moved to an empty square of the middle rows, so long as the board stays whole. The count
    // is kept in the memo (public: the walls are in plain sight).
    const midSq = (v, r, c) => r >= v.deployRows && r < v.rows - v.deployRows;
    const eyeSq = (v, r, c) => (v.eyes || []).some(([er, ec]) => er === r && ec === c);
    const laid = (v, side) => ((v.memo && v.memo[side] && v.memo[side].lay) || { n: 0 }).n;
    defineAction({
      id: 'lay', key: 'W', kind: 'deploy', held: m => !!m.layWalls,
      canUse: (view, side) => view.phase === 'deploy' && laid(view, side) < (view.mods[side].layWalls || 0),
      // { from: [r, c], to: [r, c] }
      targets(view, side) {
        const out = [], from = [], to = [];
        for (let r = 0; r < view.rows; r++) for (let c = 0; c < view.cols; c++) {
          if (!midSq(view, r, c) || eyeSq(view, r, c)) continue;
          if (Engine.isLake(view, r, c)) from.push([r, c]);
          else if (!Engine.pieceAt(view, r, c)) to.push([r, c]);
        }
        for (const f of from) for (const t of to) {
          const g = view.lakeGrid.slice();
          g[f[0] * view.cols + f[1]] = 0; g[t[0] * view.cols + t[1]] = 1;
          if (Engine.oneRegion(view, g)) out.push({ from: f, to: t });
        }
        return out;
      },
      apply(s, side, t) {
        s.lakeGrid[t.from[0] * s.cols + t.from[1]] = 0;
        s.lakeGrid[t.to[0] * s.cols + t.to[1]] = 1;
        s.memo[side].lay = { n: laid(s, side) + 1 };
        return true;
      },
    });

    // Steam (the Works): at the end of its side's turn, every engine that did not move builds one steam (one for each
    // action its side took, under the flag steamActs), up to full
    // (Engine.steamCap: three, more with a Pressure Chamber). Moving spends it; at full steam a winning attack rolls on (the engine's applyMove).
    defineRule({
      id: 'steam', seen: 'all',
      on: {
        turnEnd(s, ctx, side, fx) {
          if (ctx.side !== side || s.phase !== 'battle') return;
          const moved = (s.movedThisTurn && s.movedThisTurn[side]) || [];
          const engines = s.pieces.filter(p => p.owner === side && p.alive && Engine.isEngine(s.mods[side], p.type, p.quirks));
          const steam = new Map(engines.map(p => [p.id, p.steam || 0]));
          const excess = new Map(), over = new Map();
          // Steam for every action (a Works flag, js/expansions.js): a steam for each action the side took this turn.
          const per0 = Engine.flagOn && Engine.flagOn(s, side, 'steamActs') ? Math.max(1, Math.min(Engine.MANY, moved.length)) : 1;
          // The Foundry (the Works' variant, docs/ACCESSIONS.md 4): steam builds twice as fast.
          const per = s.mods[side].foundry ? Math.min(Engine.MANY, per0 * 2) : per0;
          for (const p of engines) {
            if (moved.includes(p.id) || p.steamShift === s.moves[side] - 1) continue;
            const generated = steam.get(p.id) + per + Engine.quirkN(s, p, 'condenser');
            steam.set(p.id, Math.min(Engine.steamCap(s, p), generated));
            over.set(p.id, generated - steam.get(p.id));
            excess.set(p.id, Math.min(generated - steam.get(p.id), Engine.quirkN(s, p, 'steamTransmission')));
          }
          const passed = new Map();
          for (const p of engines) {
            let left = excess.get(p.id) || 0;
            for (const q of engines) {
              if (!left || Math.abs(p.r - q.r) + Math.abs(p.c - q.c) !== 1) continue;
              const grant = Math.min(left, Engine.steamCap(s, q) - steam.get(q.id));
              steam.set(q.id, steam.get(q.id) + grant);
              left -= grant;
              passed.set(p.id, (passed.get(p.id) || 0) + grant);
            }
          }
          // The Spring-Latched Firebox (an evolution of the Broken Spring's, js/catalog-relics.js): what an engine within two
          // squares of a furnace built past full, less what it passed on, goes into the nearest furnace with room (then by
          // id), up to its full. Only steam built this turn moves, once, so nothing circles between engines.
          const furnaces = Engine.copies(s.mods[side], 'centralFurnace') && Engine.copies(s.mods[side], 'brokenSpring') && Engine.furnacesOf
            ? Engine.furnacesOf(s, side).map(id => engines.find(p => p.id === id)).filter(Boolean) : [];
          let stoked = 0;
          const fed = [];
          if (furnaces.length) for (const p of engines) {
            if (!over.has(p.id)) continue;
            let left = over.get(p.id) - (passed.get(p.id) || 0);
            const near = furnaces.filter(f => f.id !== p.id && Math.abs(p.r - f.r) + Math.abs(p.c - f.c) <= 2)
              .sort((a, b) => (Math.abs(p.r - a.r) + Math.abs(p.c - a.c)) - (Math.abs(p.r - b.r) + Math.abs(p.c - b.c)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
            for (const f of near) {
              if (left <= 0) break;
              const grant = Math.min(left, Engine.steamCap(s, f) - steam.get(f.id));
              if (grant <= 0) continue;
              steam.set(f.id, steam.get(f.id) + grant);
              left -= grant;
              stoked += grant;
              if (fed.indexOf(f.id) < 0) fed.push(f.id);
            }
          }
          for (const p of engines) if (steam.get(p.id) !== (p.steam || 0)) fx.steam(p.id, steam.get(p.id));
          if (stoked) return { rule: 'centralFurnace', ids: fed, data: { kind: 'stoked', n: stoked }, seen: 'owner' };
        },
      },
    });

    const flywheelCost = (s, p) => Math.max(1, Engine.STEAM_FULL + 1 - Engine.quirkN(s, p, 'flywheel'));
    defineAction({
      id: 'flywheel', key: 'X', kind: 'free', held: m => !!m.hasFlywheel,
      canUse: (v, side) => myTurn(v, side) && Engine.grantOpen(v, side, 'flywheel', !v.extra[side]) && !!v.mods[side].hasFlywheel,
      targets(v, side) {
        return mine(v, side).filter(p => Engine.abilityHeld(v, p, 'flywheel') &&
          (p.steam || 0) >= flywheelCost(v, p)).flatMap(p => twoOf(v, side) ? maneuverTo(v, p) : Engine.movesFor(v, p)
          .filter(m => Math.abs(p.r - m.r) + Math.abs(p.c - m.c) === 1 && !Engine.isLake(v, m.r, m.c) && !Engine.pieceAt(v, m.r, m.c))
          .map(m => ({ by: p.id, r: m.r, c: m.c })));
      },
      apply(s, side, t, fx) {
        const p = Engine.byId(s, t.by);
        fx.steam(p.id, p.steam - flywheelCost(s, p));
        fx.shift(p.id, t.r, t.c, 'flywheel');
        return { ids: [p.id], data: { kind: 'flywheel' } };
      },
    });
    // The Mob (the Kennel): at the end of its side's turn, a piece of the other side's (never the Volume) with three or
    // more of the holder's 1s and 2s beside it is dragged down.
    const lowDog = q => q && q.alive && INFO[q.type] && INFO[q.type].mover && INFO[q.type].rank <= 2;
    defineRule({
      id: 'mob', seen: 'all',
      on: {
        turnEnd(s, ctx, side, fx) {
          if (ctx.side !== side || s.phase !== 'battle') return;
          const o = opponent(side), out = [];
          for (const q of s.pieces.filter(x => x.owner === o && x.alive && x.type !== 'banner').sort((a, b) => (a.id < b.id ? -1 : 1))) {
            const dogs = Engine.DIRS.map(([dr, dc]) => Engine.inBounds(s, q.r + dr, q.c + dc) && Engine.pieceAt(s, q.r + dr, q.c + dc))
              .filter(x => x && x.owner === side && lowDog(x)).sort((a, b) => (a.id < b.id ? -1 : 1));
            if (dogs.length < 3) continue;
            fx.slay(q.id, dogs[0].id, 'mob');
            out.push({ ids: [q.id], data: { kind: 'mob', type: q.type, n: dogs.length } });
          }
          return out;
        },
      },
    });

    // Committal (the Asylum): a piece the Restraint strapped down that is still held when its side loses the next piece
    // (RESTRAINT_LOSSES: the loss-based trigger, not a count of turns) turns to the holder's side for the rest of the
    // fight, face up (the run pays its sanity). The Restraint notes it in the memo: one slot, or under the
    // committalRecords flag one record for each horror strapped down (memo.committals, id: the loss it waits for).
    // Under the committalConsent flag a horror whose loss has come does not turn at once: it waits, still strapped
    // down, for its holder to authorise the committal (Authorise, paying its sanity: js/run.js commit) or to decline it
    // (Decline committal, nothing paid; it stays theirs). An offer stands through the holder's next whole turn, then
    // lapses: memo.committalAsk keeps, for each horror, the count of the holder's turns (s.moves) at which it lapses.
    const commitOrAsk = (s, side, q, fx, asks) => {
      if (Engine.flagOn(s, side, 'committalConsent')) {
        asks[q.id] = ((s.moves && s.moves[side]) || 0) + (s.turn === side ? 2 : 1);
        return { ids: [q.id], data: { kind: 'committalAsk', type: q.type } };
      }
      fx.convert(q.id, side);
      return { ids: [q.id], data: { kind: 'committal', type: q.type } };
    };
    const askMemo = (s, side, fx, asks) => {
      if (Object.keys(asks).length) fx.memo(side, 'committalAsk', Object.assign({}, (s.memo[side] && s.memo[side].committalAsk) || {}, asks));
    };
    defineRule({
      id: 'committal', seen: 'all',
      on: {
        armyReduced(s, ctx, side, fx) {
          const o = opponent(side), recs = s.memo[side] && s.memo[side].committals, asks = {};
          if (recs && Object.keys(recs).length && s.phase === 'battle') {
            const left = Object.assign({}, recs), out = [];
            for (const id of Object.keys(recs).sort()) {
              const q = Engine.byId(s, id);
              if (!q || !q.alive || q.owner !== o) { delete left[id]; continue; }
              if (Engine.armyLoss(s, o) < recs[id]) continue;
              out.push(commitOrAsk(s, side, q, fx, asks));
              delete left[id];
            }
            fx.memo(side, 'committals', left);
            askMemo(s, side, fx, asks);
            return out;
          }
          const m = s.memo[side] && s.memo[side].committal;
          if (!m || s.phase !== 'battle') return;
          const q = Engine.byId(s, m.id);
          if (!q || !q.alive || q.owner !== o) { fx.memo(side, 'committal', null); return; }
          if (Engine.armyLoss(s, o) < (m.loss ?? 1)) return;
          const e = commitOrAsk(s, side, q, fx, asks);
          fx.memo(side, 'committal', null);
          askMemo(s, side, fx, asks);
          return e;
        },
        // An offer not answered by the end of the holder's next whole turn is declined (s.moves counts the turn ending).
        turnEnd(s, ctx, side, fx) {
          const a = ctx.side === side && s.memo[side] && s.memo[side].committalAsk;
          if (!a) return;
          const done = (s.moves && s.moves[side]) || 0, gone = Object.keys(a).filter(id => done >= a[id]).sort();
          if (!gone.length) return;
          const left = Object.assign({}, a);
          for (const id of gone) delete left[id];
          fx.memo(side, 'committalAsk', Object.keys(left).length ? left : null);
          return { ids: gone, data: { kind: 'committalLapse' } };
        },
      },
    });
    const committalAsked = (v, side) => Object.keys((v.memo[side] && v.memo[side].committalAsk) || {})
      .filter(id => { const q = Engine.byId(v, id); return q && q.alive && q.owner === opponent(side); }).sort();
    const answerCommittal = (s, side, id, fx) => {
      const left = Object.assign({}, s.memo[side].committalAsk);
      delete left[id];
      fx.memo(side, 'committalAsk', Object.keys(left).length ? left : null);
    };
    defineAction({
      id: 'authorise', key: 'L', kind: 'free', held: m => !!(m && m.committal && m.xf_committalConsent),
      canUse: (view, side) => myTurn(view, side) && committalAsked(view, side).length > 0,
      targets: (view, side) => committalAsked(view, side),
      apply(s, side, id, fx) {
        const q = Engine.byId(s, id);
        answerCommittal(s, side, id, fx);
        fx.convert(id, side);
        return { ids: [id], data: { kind: 'committal', type: q.type }, seen: 'all' };
      },
    });
    defineAction({
      id: 'declineCommittal', key: 'R', kind: 'free', held: m => !!(m && m.committal && m.xf_committalConsent),
      canUse: (view, side) => myTurn(view, side) && committalAsked(view, side).length > 0,
      targets: (view, side) => committalAsked(view, side),
      apply(s, side, id, fx) {
        const q = Engine.byId(s, id);
        answerCommittal(s, side, id, fx);
        return { ids: [id], data: { kind: 'committalDeclined', type: q.type }, seen: 'all' };
      },
    });

    // Offerings (the Order): every second piece of the holder's that falls (never the Volume) adds a raising this fight.
    defineRule({
      id: 'offerings', seen: 'all', each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner !== side || p.type === 'banner' || s.phase !== 'battle' || ctx.cause === 'hymn') return;
          const n = ((s.memo[side] && s.memo[side].offerings) || 0) + 1;
          fx.memo(side, 'offerings', n);
          if (n % 2) return;
          fx.gain(side, 'raise', 1);
          return { ids: [p.id], data: { kind: 'offering' } };
        },
      },
    });

    // Drowned (a tide-mark): it starts every fight revealed, and once a fight for each copy, as it falls, it rises
    // again, face down, on its side's back row (mods.drowned: the Order; the memo keeps which have risen, public).
    /* A reserve called in: the first source that has a use left and a reserve that fits sends it. The Post's Reserve Roll
     * (the relic audit's rework, `every`) has no limit a fight: each fall sends a reserve a copy. */
    function callReserve(s, side, fx, sources, column) {
      if (side !== 'player' || !s.reserveRoster?.length) return;
      if (!Engine.backSquareNear(s, side, 0, column)) return;
      const used = s.memo[side]?.reservePayoff || {};
      for (const [id, fits, every] of sources) {
        const k = Engine.copies(s.mods[side], id);
        if (!k || (!every && (used[id] || 0) >= k)) continue;
        const sent = [];
        for (const u of s.reserveRoster) {
          if (sent.length >= (every ? k : 1)) break;
          if (fits(INFO[u.type].rank) && !s.pieces.some(p => p.unit === u.unit) && sent.indexOf(u) < 0) sent.push(u);
        }
        if (!sent.length) continue;
        for (const recruit of sent) fx.enter(side, recruit, { reserveSource: id, column });
        return;
      }
    }
    defineRule({
      id: 'reservePayoff', always: true, seen: 'all', each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (s.phase !== 'battle' || p?.owner !== side || !INFO[p.type]?.mover ||
              ctx.cause === 'hymn' || drownedRises(s, side, p, ctx.cause) ||
              hollowReturns(s, side, p, ctx.cause)) return;
          const sources = [
            ['emergencyCommission', rank => INFO[p.type].rank >= 4 && rank >= 4],
            ['secondLine', rank => rank <= 2],
            ['reserveBattalion', () => true, true],
          ];
          return callReserve(s, side, fx, sources, p.c);
        },
        turnEnd(s, ctx, side, fx) {
          if (s.phase !== 'battle' || ctx.side !== side || Engine.moverCount(s, side) > 3) return;
          return callReserve(s, side, fx, [['finalMuster', () => true]], (s.cols - 1) / 2);
        },
      },
    });
    // Hollow Return, and Second Heart (a mutation, once a fight however many copies): the piece itself returns on its
    // side's back row the first time it falls (never a Hymn's vessel). Either is a return the other risers leave alone.
    const hollowOnly = (s, side, p, cause) => p && p.owner === side && !p.alive &&
      s.phase === 'battle' && cause !== 'hymn' && Engine.abilityHeld(s, p, 'hollowReturn') &&
      ((s.memo[side]?.hollowReturn || {})[p.id] || 0) < Engine.quirkN(s, p, 'hollowReturn') &&
      !!Engine.backSquareNear(s, side, p.r, p.c);
    const secondHeart = (s, side, p, cause) => p && p.owner === side && !p.alive &&
      s.phase === 'battle' && cause !== 'hymn' && Engine.abilityHeld(s, p, 'secondHeart') &&
      !((s.memo[side]?.secondHeart || {})[p.id]) && !!Engine.backSquareNear(s, side, p.r, p.c);
    const hollowReturns = (s, side, p, cause) => hollowOnly(s, side, p, cause) || secondHeart(s, side, p, cause);
    Object.assign(Engine, { secondHeartReturns: secondHeart, hollowOnlyReturns: hollowOnly, drownedRises });
    defineRule({
      id: 'hollowReturn', always: true, seen: 'all', depth: 1, each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!hollowOnly(s, side, p, ctx.cause) || drownedRises(s, side, p, ctx.cause)) return;
          fx.enter(side, p.id, { reserveSource: 'hollowReturn', column: p.c });
        },
      },
    });
    defineRule({
      id: 'drowned', seen: 'all', depth: 1, each: 'piece',
      on: {
        fightStart(s, ctx, side, fx) {
          const out = [];
          for (const p of s.pieces) if (p.owner === side && Engine.abilityHeld(s, p, 'drowned') && fx.reveal(p.id, 'start')) {
            out.push({ ids: [p.id], data: { kind: 'shown' } });
          }
          return out;
        },
        killed(s, ctx, side, fx) {
          // Each copy of Drowned is one more rising a fight (docs/STACKING.md: an add ability); the memo lists one id a
          // rising, so a piece rises while it has risen fewer times than its count.
          const p = ctx.piece, used = (s.memo[side] && s.memo[side].drowned) || [];
          if (!drownedRises(s, side, p, ctx.cause)) return;
          fx.enter(side, p.id);
          fx.memo(side, 'drowned', used.concat([p.id]));
          return { ids: [p.id], data: { kind: 'rose' } };
        },
      },
    });

    /* ---------- The masters' ordeals (docs/ORDEALS.md), stage 1: the owner's four ----------
     * An ordeal is held by the side whose pieces it bends (s.mods[side]['ord_' + id], its params or true; createGame
     * sets it from s.ordeals). None touches a relic or an ability, so none has copies to count (docs/STACKING.md). */
    const ordParams = (s, side, id) => { const v = s.mods && s.mods[side] && s.mods[side]['ord_' + id]; return v && typeof v === 'object' ? v : {}; };
    function lossPulse(s, side, id, step, fx, army = side) {
      const n = Math.floor(Engine.armyLoss(s, army) / step);
      const key = id + 'Loss';
      if (n <= (s.memo[side]?.[key] || 0)) return false;
      fx.memo(side, key, n);
      return true;
    }
    const RANK_KINDS = r => Engine.TYPES.filter(t => INFO[t].mover && INFO[t].rank === r);
    /* The Frost (the Vigil) and the Pinning (the Mare): each turn some ranks of the holder's are frozen and cannot move
     * or attack, never its last; the next are shown a turn ahead. memo.frost = { now, next } (public); the bag the draws
     * come from is in no view (Engine.ordealDraw). Draws are of the ranks that still have a living mover; with k ranks
     * frozen a turn, at most (living ranks - 1) are. */
    const frostMemo = (s, side) => (s.memo && s.memo[side] && s.memo[side].frost) || null;
    // The ranks frozen for a side's turn: this turn's while it is that side's turn, else the next (the one it plays next).
    Engine.frozenRanks = (s, side) => { const f = frostMemo(s, side); return f ? (f.now || []) : []; };
    function freezeRule(id, defRanks) {
      const many = (s, side) => Math.max(0, Math.min(ordParams(s, side, id).ranks || defRanks, Engine.liveRanks(s, side).length - 1));
      const drawSet = (s, side, k, not) => {
        let out = Engine.ordealDraw(s, side, k, not);
        if (out.length < k) out = out.concat(Engine.ordealDraw(s, side, k - out.length, out)).sort((a, b) => b - a);
        return out;
      };
      defineRule({
        id, mod: 'ord_' + id, seen: 'all',
        // A frozen piece neither moves nor attacks; it defends as ever. Traps and the Volume have no rank.
        gate: (s, p, move, type) => !INFO[type] || !INFO[type].mover || Engine.frozenRanks(s, p.owner).indexOf(INFO[type].rank) < 0,
        // A hidden piece that moves is not of a frozen rank (movement evidence; docs/ORDEALS.md 3.11 "Honest").
        learns(s, p) {
          const fr = Engine.frozenRanks(s, p.owner);
          return fr.length ? { out: [].concat(...fr.map(RANK_KINDS)), data: { ranks: fr.slice() } } : null;
        },
        on: {
          fightStart(s, ctx, side, fx) {
            const k = many(s, side), now = drawSet(s, side, k, []), next = drawSet(s, side, k, now);
            fx.memo(side, 'frost', { now, next });
          },
          // The holder's turn begins when the other side's ends: this turn's ranks are the ones shown, those still with a
          // living mover, made up from the bag if one has gone; and the next are drawn.
          turnEnd(s, ctx, side, fx) {
            if (ctx.side === side || s.phase !== 'battle') return;
            if (!lossPulse(s, side, id, 1, fx)) return;
            const f = frostMemo(s, side) || { now: [], next: [] }, live = Engine.liveRanks(s, side), k = many(s, side);
            let now = (f.next || []).filter(r => live.indexOf(r) >= 0).slice(0, k);
            if (now.length < k) now = now.concat(drawSet(s, side, k - now.length, now)).sort((a, b) => b - a);
            fx.memo(side, 'frost', { now, next: drawSet(s, side, k, now) });
          },
        },
      });
    }
    freezeRule('frost', 1);
    freezeRule('pinning', 2);

    /* The Looking-Glass (the Follower, the Unpicker): the holder's ranks fight upside down, 7 as 1 and 1 as 7; its 4s are
     * unchanged, and each rank keeps its work (the 3 clears traps, runners fly, the assassin strikes a piece that
     * fights at 7 or more, the martyr drags its killer down). The Turning Glass (the Sleeper): the same on turns n+1 to
     * 2n, 3n+1 to 4n and so on (n = 5; 4 at depth 3), and as printed between; the log says when it turns. */
    const flip = r => Engine.TOP_RANK + 1 - r;
    defineRule({ id: 'lookingGlass', mod: 'ord_lookingGlass', seen: 'all', rank: (s, p, t, r) => flip(r) });
    const glassTurned = (s, side) => Math.floor(Engine.armyLoss(s, side) /
      (ordParams(s, side, 'turningGlass').n || 2)) % 2 === 1;
    Engine.glassTurned = glassTurned;
    defineRule({
      id: 'turningGlass', mod: 'ord_turningGlass', seen: 'all',
      rank: (s, p, t, r) => glassTurned(s, p.owner) ? flip(r) : r,
      on: {
        turnEnd(s, ctx, side, fx) {
          if (s.phase !== 'battle') return;
          const now = glassTurned(s, side);
          if (now === !!s.memo[side]?.glassWasTurned) return;
          fx.memo(side, 'glassWasTurned', now);
          return { ids: [], data: { kind: now ? 'turned' : 'righted' } };
        },
      },
    });


    /* ---------- The ordeals, stage 2: the fight's arithmetic (docs/ORDEALS.md 3.3 to 3.21) ----------
     * Each reads only public facts (the kind, squares, the turn, the memo's marks: meals, skins, ebbs, struck, fought),
     * so the engine, the odds on screen, the horrors' view and Deduce agree. None touches a relic; the Heavy Coat
     * reads abilities: one rank for each copy an ability counts as (Engine.quirkN: the Copying Press counts as it
     * says, "as if each had learned it twice"), curses aside (docs/STACKING.md). */
    const memoOf = (s, side, key) => (s.memo && s.memo[side] && s.memo[side][key]) || null;
    const others = side => Engine.opponent(side);
    const near4 = (s, r, c) => Engine.DIRS.map(([dr, dc]) => [r + dr, c + dc]).filter(([a, b]) => Engine.inBounds(s, a, b));
    // Out of Place (the Tall Curator): the holder's pieces fight k ranks lower where the fight is fought on the other
    // side's two back rows (the defender's square), never below 1. byFight: the AI builds such fights whole.
    defineRule({
      id: 'outOfPlace', mod: 'ord_outOfPlace', seen: 'all', byFight: true,
      rank: (s, p, t, r, at, fightAt) => { const q = fightAt || at; return q && Engine.inZone(s, others(p.owner), q[0], q[1]) ? r - (ordParams(s, p.owner, 'outOfPlace').k || 1) : r; },
    });
    // The Brand (the Watchman): one rank of the holder's is misfiled: it fights as 1 (the rest, its lost work and
    // abilities, is the engine's: Engine.branded). The rank is dealt with the descent (params.rank, 'mine' for traps).
    defineRule({ id: 'brand', mod: 'ord_brand', seen: 'all', rank: (s, p, t, r) => (Engine.branded(s.mods[p.owner], t) ? 1 : r) });
    // The Pretender (the Mourner): the holder's highest rank with a living mover (by the public counts) fights as 1.
    // Harsh: the two highest.
    defineRule({
      id: 'pretender', mod: 'ord_pretender', seen: 'all',
      rank: (s, p, t, r) => { const top = Engine.liveRanksPublic(s, p.owner).slice(0, ordParams(s, p.owner, 'pretender').crowns || 1); return top.indexOf(INFO[t].rank) >= 0 ? 1 : r; },
      on: {
        // When the last of the crowned rank falls, the crown passes: told to both sides.
        killed(s, ctx, side) {
          const p = ctx.piece;
          if (p.owner !== side || !INFO[p.type] || !INFO[p.type].mover) return;
          const live = Engine.liveRanksPublic(s, side), was = INFO[p.type].rank;
          if (live.indexOf(was) >= 0 || !live.length || live[0] > was) return;
          return { ids: [], data: { kind: 'crown', from: was, to: live[0] } };
        },
      },
    });
    // The Heavy Coat (the Unpicker): one rank lower for each ability a piece holds, by its count (curses aside).
    const coatOf = (s, p) => {
      let n = 0;
      const seen = {};
      for (const q of p.quirks || []) { if (seen[q] || Engine.isCurse(q)) continue; seen[q] = 1; n += Engine.quirkN(s, p, q); }
      return n;
    };
    Engine.coatOf = coatOf;
    defineRule({ id: 'heavyCoat', mod: 'ord_heavyCoat', seen: 'all', rank: (s, p, t, r) => r - coatOf(s, p) * (ordParams(s, p.owner, 'heavyCoat').k || 1) });
    // The Glutton (the Lodger): each of the holder's movers that destroys a piece of the other side's fights k ranks
    // higher for the rest of the fight (memo.fed: { id: meals }, public: a meal happens in a fight, which shows both).
    // A horror that falls loses its meals; a fed one is never traded or shuffled.
    defineRule({
      id: 'glutton', mod: 'ord_glutton', seen: 'all', each: 'piece',
      rank: (s, p, t, r) => { const f = memoOf(s, p.owner, 'fed'); return f && f[p.id] ? r + f[p.id] * (ordParams(s, p.owner, 'glutton').k || 1) : r; },
      binds: (s, p) => { const f = memoOf(s, p.owner, 'fed'); return !!(f && f[p.id]); },
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece, k = ctx.killer, fed = Object.assign({}, memoOf(s, side, 'fed'));
          if (p.owner === side) { if (fed[p.id]) { delete fed[p.id]; fx.memo(side, 'fed', fed); } return; }
          if (!k || k.owner !== side || !k.alive || !INFO[k.type] || !INFO[k.type].mover) return;
          fed[k.id] = (fed[k.id] || 0) + 1;
          fx.memo(side, 'fed', fed);
          return { ids: [k.id, p.id], data: { kind: 'meal', n: fed[k.id] } };
        },
      },
    });
    // Skin for Skin (the Restorer): a mover of the holder's that destroys one of the other side's movers and stands
    // takes that mover's fighting rank for the rest of the fight (memo.skin: { id: rank }, public). Binding.
    defineRule({
      id: 'skinForSkin', mod: 'ord_skinForSkin', seen: 'all', each: 'piece',
      rank: (s, p, t, r) => { const k = memoOf(s, p.owner, 'skin'); return k && k[p.id] != null ? k[p.id] : r; },
      binds: (s, p) => { const k = memoOf(s, p.owner, 'skin'); return !!(k && k[p.id] != null); },
      // A skinned piece that falls and stands up again comes back in its own skin.
      rises(s, p) { const m = s.memo && s.memo[p.owner]; if (m && m.skin && m.skin[p.id] != null) delete m.skin[p.id]; },
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece, k = ctx.killer;
          if (p.owner === side || !INFO[p.type] || !INFO[p.type].mover || !k || k.owner !== side || !k.alive || !INFO[k.type].mover) return;
          const skin = Object.assign({}, memoOf(s, side, 'skin')), was = Engine.rankOf(s, k, k.type), to = Engine.rankOf(s, p, p.type);
          skin[k.id] = to;
          fx.memo(side, 'skin', skin);
          return { ids: [k.id, p.id], data: { kind: 'skin', from: was, to } };
        },
      },
    });
    // The Ebb (the Climber): at the end of every nth round, each mover of the holder's that has not yet fought (memo
    // fought: attacked, was attacked, drew back, met a trap) sinks one rank (memo.ebb: { id: n }), never below 1.
    defineRule({
      id: 'ebb', mod: 'ord_ebb', seen: 'all',
      rank: (s, p, t, r) => { const e = memoOf(s, p.owner, 'ebb'); return e && e[p.id] ? r - e[p.id] : r; },
      // A piece that stands up again comes back at its own rank, and has not fought since.
      rises(s, p) { const m = s.memo && s.memo[p.owner]; if (!m) return; for (const k of ['ebb', 'fought']) if (m[k] && m[k][p.id] != null) delete m[k][p.id]; },
      on: {
        attackResolved(s, ctx, side, fx) {
          const f = Object.assign({}, memoOf(s, side, 'fought'));
          let n = 0;
          for (const q of [ctx.attacker, ctx.defender]) if (q && q.owner === side && !f[q.id]) { f[q.id] = 1; n++; }
          if (n) fx.memo(side, 'fought', f);
        },
        turnEnd(s, ctx, side, fx) {
          if (ctx.side === side || s.phase !== 'battle') return;
          if (!lossPulse(s, side, 'ebb', ordParams(s, side, 'ebb').n || 2, fx)) return;
          const f = memoOf(s, side, 'fought') || {}, e = Object.assign({}, memoOf(s, side, 'ebb')), ids = [];
          for (const q of s.pieces) if (q.owner === side && q.alive && INFO[q.type] && INFO[q.type].mover && !f[q.id]) { e[q.id] = (e[q.id] || 0) + 1; ids.push(q.id); }
          if (!ids.length) return;
          fx.memo(side, 'ebb', e);
          return { ids, data: { kind: 'ebb', n: ids.length } };
        },
      },
    });
    // The First Stitch (the Restorer): each of the holder's movers of rank min to 7 is stitched once: the first fight
    // that would destroy it leaves it standing ('held' where it alone would fall; the other piece alone falls where both
    // would). Its unstruck pieces carry the flag (memo.struck: { id: 1 }, public: only a fight strikes, and shows both).
    const stitchMin = (o, side) => { const m = side === 'att' ? o.attMods : o.defMods, v = m && m.ord_firstStitch; return (v && typeof v === 'object' && v.min) || 5; };
    const stitchable = (t, min) => !!(INFO[t] && INFO[t].mover && INFO[t].rank >= min);
    defineRule({
      id: 'firstStitch', mod: 'ord_firstStitch', seen: 'all',
      flag: { name: 'stitch', of: (s, p) => { const k = memoOf(s, p.owner, 'struck'); return !(k && k[p.id]); } },
      combat: {
        stage: 'stitch',
        active: o => !!((o.attFlags && o.attFlags.stitch) || (o.defFlags && o.defFlags.stitch)),
        apply(r, att, def, o) {
          if (o.defFlags && o.defFlags.stitch && stitchable(def, stitchMin(o, 'def'))) {
            if (r === 'attacker') return 'held';
            if (r === 'both') return 'defender';
          }
          if (o.attFlags && o.attFlags.stitch && stitchable(att, stitchMin(o, 'att'))) {
            if (r === 'defender') return 'held';
            if (r === 'both') return 'attacker';
          }
          return r;
        },
      },
      on: {
        attackResolved(s, ctx, side, fx) {
          if (!ctx.by || ctx.by.indexOf('firstStitch') < 0) return;
          const q = [ctx.attacker, ctx.defender].find(x => x && x.owner === side);
          if (!q) return;
          fx.memo(side, 'struck', Object.assign({}, memoOf(s, side, 'struck'), { [q.id]: 1 }));
          return { ids: [q.id], data: { kind: 'stitched', held: ctx.result === 'held' } };
        },
      },
    });
    // Close Quarters (the Mourner): when two pieces whose fighting ranks are k or fewer apart (but not equal) fight,
    // both fall; a strike holds, and so does Ironclad on the higher of the two. Both sides alike.
    const ordOf = (o, id) => (o.attMods && o.attMods['ord_' + id]) || (o.defMods && o.defMods['ord_' + id]);
    const ordP = (o, id) => { const v = ordOf(o, id); return v && typeof v === 'object' ? v : {}; };
    defineRule({
      id: 'closeQuarters', mod: 'ord_closeQuarters', seen: 'all',
      combat: {
        stage: 'close',
        active: o => !!ordOf(o, 'closeQuarters'),
        apply(r, att, def, o, X) {
          if (!INFO[att].mover || !INFO[def].mover || X.strike || r === 'capture') return r;
          const gap = Math.abs(X.ra - X.rd);
          if (gap < 1 || gap > (ordP(o, 'closeQuarters').k || 1)) return r;
          if ((X.ra > X.rd ? X.ironA : X.ironD) > 0) return r;
          return 'both';
        },
      },
    });
    // The Lesser Hand (the Moth-Mother): a piece that attacks one k or more ranks above it wins. Ironclad (the stage
    // after) and an engine refuse it, as they refuse the strike. Both sides alike.
    defineRule({
      id: 'lesserHand', mod: 'ord_lesserHand', seen: 'all',
      combat: {
        stage: 'exception',
        active: o => !!ordOf(o, 'lesserHand'),
        apply(r, att, def, o, X) {
          if (!INFO[att].mover || !INFO[def].mover || X.engine) return r;
          return X.rd - X.ra >= (ordP(o, 'lesserHand').k || 4) ? 'attacker' : r;
        },
      },
    });
    // Wet Powder (the Vigil): a trap of the holder's stops only an attacker fighting below min; one of min or more clears
    // it, as a 3 does (Barbed, the stage after, still bites).
    defineRule({
      id: 'wetPowder', mod: 'ord_wetPowder', seen: 'all',
      combat: {
        stage: 'iron',
        active: o => !!(o.defMods && o.defMods.ord_wetPowder),
        apply(r, att, def, o, X) {
          const v = o.defMods.ord_wetPowder, min = (v && typeof v === 'object' && v.min) || 5;
          return def === 'mine' && r === 'defender' && INFO[att].mover && X.ra >= min ? 'attacker' : r;
        },
      },
    });

    /* ---------- The ordeals, stage 3: moves and sight (docs/ORDEALS.md 3.4 to 3.27) ---------- */
    // Weary Feet (the Tall Curator): a piece of the holder's that moved in its last turn (or its last two, harsh) rests
    // this one (memo.rested: the ids, public: everyone saw them move). A gate: it gives way when nothing else can move.
    defineRule({
      id: 'wearyFeet', mod: 'ord_wearyFeet', seen: 'all',
      gate: (s, p) => { const r = memoOf(s, p.owner, 'rested'); return !(r && r.indexOf(p.id) >= 0); },
      // A raised or risen piece enters unrested (3.4 Edges): its moves before it fell are forgotten.
      rises(s, p) {
        const m = s.memo && s.memo[p.owner];
        if (!m) return;
        if (Array.isArray(m.rested)) m.rested = m.rested.filter(id => id !== p.id);
        if (Array.isArray(m.restHist)) m.restHist = m.restHist.map(l => l.filter(id => id !== p.id));
        // One that moved, fell and stood up again this same turn (Drowned) is not rested by that move either.
        if (s.turn === p.owner) m.restRisen = (m.restRisen || []).concat([p.id]);
      },
      on: {
        turnEnd(s, ctx, side, fx) {
          if (ctx.side !== side || s.phase !== 'battle') return;
          const k = ordParams(s, side, 'wearyFeet').turns || 1;
          const risen = memoOf(s, side, 'restRisen') || [];
          const now = ((s.movedThisTurn && s.movedThisTurn[side]) || []).filter((id, i, l) => l.indexOf(id) === i && risen.indexOf(id) < 0);
          if (risen.length) fx.memo(side, 'restRisen', null);
          const hist = [now].concat(memoOf(s, side, 'restHist') || []).slice(0, k);
          fx.memo(side, 'restHist', hist);
          fx.memo(side, 'rested', [].concat(...hist).filter((id, i, l) => l.indexOf(id) === i));
        },
      },
    });
    // No Retreat (the Follower): a move of the holder's may not end nearer its own back row than it began (harsh:
    // forward only, but along the back row).
    defineRule({
      id: 'noRetreat', mod: 'ord_noRetreat', seen: 'all',
      gate: (s, p, move) => {
        const fwd = p.owner === 'player' ? -1 : 1, d = (move.r - p.r) * fwd;
        if (ordParams(s, p.owner, 'noRetreat').forward) return d > 0 || (d === 0 && p.r === Engine.backRow(s, p.owner));
        return d >= 0;
      },
    });
    // The Undertow (the Unpicker): while a piece of the holder's that has moved (any piece, harsh) stands beside one of
    // the other side's, its move must be an attack, by any piece. Public facts only (moved, squares), so a walking trap
    // compels as any piece does. When it has no attack at all the undertow gives way, and each hidden piece of its
    // beside one of the other side's is known to have had no attack: not a mover, unless it may be resting, held or
    // Hollow (the Order's tide-mark), when nothing is sure.
    const besideFoe = (s, p) => near4(s, p.r, p.c).some(([r, c]) => { const q = Engine.pieceAt(s, r, c); return q && q.alive && q.owner !== p.owner; });
    const compelled = (s, side) => {
      const any = !!ordParams(s, side, 'undertow').any;
      for (const q of s.pieces) if (q.owner === side && q.alive && (any || q.moved) && besideFoe(s, q)) return true;
      return false;
    };
    Engine.undertowOn = compelled;
    defineRule({
      id: 'undertow', mod: 'ord_undertow', seen: 'all',
      gate: (s, p, move) => !!move.attack || !compelled(s, p.owner),
      holdsTurn: (s, side) => compelled(s, side),
      lapse: (s, side) => ({
        out(s2, q) {
          if (s2.turnCount % 2 === 0 || (s2.mods[side] && s2.mods[side].drowned) || Engine.heldNow(s2, q) || Engine.heldDown(s2, q) || !besideFoe(s2, q)) return [];
          return Engine.TYPES.filter(t => INFO[t].mover);
        },
      }),
    });
    // The Rider (the Mare): before the holder's move on every nth round the other side chooses, from its own view, one
    // of the holder's pieces marked moved with an empty square or a foe beside it (Engine.CHOOSERS.pickPuppet); the
    // first move of that turn must be that piece's (memo.rider: { id, turn }, public). If it cannot move, the turn is
    // free and the ridden piece is shown (the other side would read why).
    const riderNow = (s, side) => {
      const R = memoOf(s, side, 'rider');
      if (!R || R.turn !== s.turnCount || s.turn !== side || ((s.movedThisTurn && s.movedThisTurn[side]) || []).length) return null;
      const q = Engine.byId(s, R.id);
      return q && q.alive ? R : null;
    };
    Engine.riderNow = riderNow;
    // The pieces the other side may choose, on its view: the holder's that it sees marked moved, with an empty square
    // or one of its own beside them.
    const puppets = (v, side) => v.pieces.filter(q => q.owner === side && q.alive && q.moved && near4(v, q.r, q.c).some(([r, c]) => {
      if (Engine.isLake(v, r, c)) return false;
      const x = Engine.pieceAt(v, r, c);
      return !x || x.owner !== side;
    }));
    Engine.puppets = puppets;
    defineRule({
      id: 'rider', mod: 'ord_rider', seen: 'all',
      gate: (s, p) => { const R = riderNow(s, p.owner); return !R || R.id === p.id; },
      holdsTurn: (s, side) => !!riderNow(s, side),
      lapse: (s, side) => { const R = riderNow(s, side); return R ? { reveal: [R.id] } : {}; },
      binds: (s, p) => { const R = riderNow(s, p.owner); return !!(R && R.id === p.id); },
      on: {
        turnEnd(s, ctx, side, fx) {
          if (ctx.side === side || s.phase !== 'battle') return;
          const next = s.turnCount + (ctx.side === 'enemy' ? 1 : 0);
          if (!lossPulse(s, side, 'rider', ordParams(s, side, 'rider').n || 2, fx)) return;
          const v = Engine.viewFor(s, others(side)), cands = puppets(v, side).map(q => q.id);
          if (!cands.length) return;
          let id = Engine.CHOOSERS.pickPuppet ? Engine.CHOOSERS.pickPuppet(v, side) : null;
          if (cands.indexOf(id) < 0) id = cands[0];
          fx.memo(side, 'rider', { id, turn: next });
          return { ids: [id], data: { kind: 'ridden', turn: next } };
        },
      },
    });
    // Moving Day (the Lodger): before the holder's move on every nth round the other side swaps two of the holder's
    // pieces that stand side by side, chosen from its own view (Engine.CHOOSERS.pickSwap). Not a move: neither is marked.
    const swapPairs = (v, side) => {
      const out = [];
      for (const a of v.pieces) {
        if (a.owner !== side || !a.alive) continue;
        for (const [r, c] of [[a.r + 1, a.c], [a.r, a.c + 1]]) { const b = Engine.inBounds(v, r, c) && Engine.pieceAt(v, r, c); if (b && b.owner === side && b.alive) out.push([a.id, b.id]); }
      }
      return out;
    };
    Engine.swapPairs = swapPairs;
    defineRule({
      id: 'movingDay', mod: 'ord_movingDay', seen: 'all', depth: 1,
      on: {
        turnEnd(s, ctx, side, fx) {
          if (ctx.side === side || s.phase !== 'battle') return;
          const next = s.turnCount + (ctx.side === 'enemy' ? 1 : 0);
          if (!lossPulse(s, side, 'movingDay', ordParams(s, side, 'movingDay').n || 2, fx)) return;
          const v = Engine.viewFor(s, others(side)), pairs = swapPairs(v, side);
          if (!pairs.length) return;
          let pr = Engine.CHOOSERS.pickSwap ? Engine.CHOOSERS.pickSwap(v, side) : null;
          if (!pr || !pairs.some(x => (x[0] === pr[0] && x[1] === pr[1]) || (x[0] === pr[1] && x[1] === pr[0]))) pr = pairs[0];
          fx.swap(pr[0], pr[1]);
          fx.memo(side, 'swapped', { ids: pr.slice(), turn: next });
          return { ids: pr.slice(), data: { kind: 'swap', turn: next } };
        },
      },
    });
    // Seen Is Spent (the Sleeper): at the end of the other side's move on every nth round, the holder's highest face-up
    // mover of rank min or more falls with no killer (among equals, the one nearest the other side's back row, then the
    // leftmost). Printed rank: nobody chooses, nothing is drawn.
    const spentNext = (s, side) => {
      const min = ordParams(s, side, 'seenIsSpent').min || 5, far = Engine.backRow(s, others(side));
      let best = null;
      for (const q of s.pieces) {
        if (q.owner !== side || !q.alive || !q.revealed || !INFO[q.type] || !INFO[q.type].mover || INFO[q.type].rank < min) continue;
        const k = [-INFO[q.type].rank, Math.abs(q.r - far), q.c];
        if (!best || k[0] < best.k[0] || (k[0] === best.k[0] && (k[1] < best.k[1] || (k[1] === best.k[1] && k[2] < best.k[2])))) best = { q, k };
      }
      return best ? best.q : null;
    };
    Engine.spentNext = spentNext;
    defineRule({
      id: 'seenIsSpent', mod: 'ord_seenIsSpent', seen: 'all', depth: 1,
      on: {
        turnEnd(s, ctx, side, fx) {
          if (ctx.side === side || s.phase !== 'battle') return;
          if (!lossPulse(s, side, 'seenIsSpent', ordParams(s, side, 'seenIsSpent').n || 3, fx, opponent(side))) return;
          const q = spentNext(s, side);
          if (!q) return;
          fx.slay(q.id, null, 'spent');
          return { ids: [q.id], data: { kind: 'spent', type: q.type } };
        },
      },
    });
    // Old Habits (the Watchman): a piece of the holder's set where a piece of its rank (a mover), or of its kind (a trap,
    // the Volume), stood at the start of its last fight (or its last three, harsh) starts this fight face up. The old
    // setups are s.oldSetup (the run's record, in no view: the horrors are never given it). No face is put on such a
    // piece (Engine.unmaskable).
    const habitKey = t => (INFO[t] && INFO[t].mover ? 'r' + INFO[t].rank : t);
    const habitOf = (s, p) => (s.oldSetup || []).some(e => e && e.r === p.r && e.c === p.c && e.k === habitKey(p.type));
    Engine.habitOf = habitOf;
    defineRule({
      id: 'oldHabits', mod: 'ord_oldHabits', seen: 'all', depth: 1,
      noMask: (s, p) => !Engine.abilityHeld(s, p, 'lidless') && habitOf(s, p),
      on: {
        fightStart(s, ctx, side, fx) {
          const out = [];
          for (const q of s.pieces) if (q.owner === side && habitOf(s, q) && fx.reveal(q.id, 'start')) {
            out.push({ ids: [q.id], data: { kind: 'habit' } });
          }
          return out;
        },
      },
    });
    // Family Likeness (the Sleeper): when a piece of the holder's is shown, every hidden piece of its rank is shown with
    // it (both 2s share a rank, and both 1s; harsh: the ranks either side too). Engine.reveal asks it, as one volley.
    defineRule({
      id: 'familyLikeness', mod: 'ord_familyLikeness', seen: 'all',
      alsoReveals(s, p) {
        if (!INFO[p.type] || !INFO[p.type].mover) return [];
        const r = INFO[p.type].rank, w = ordParams(s, p.owner, 'familyLikeness').spread || 0;
        return s.pieces.filter(q => q !== p && q.owner === p.owner && q.alive && !q.revealed && INFO[q.type] && INFO[q.type].mover && Math.abs(INFO[q.type].rank - r) <= w).map(q => q.id);
      },
    });
    // Candles for the Dead (the Moth-Mother): where a piece of the other side's falls a candle is set (the square it
    // attacked from, if it fell attacking), and it burns all fight (memo.candles, public); after every move each hidden
    // piece of the holder's on a candle or within radius of one is shown. The Hand Mirror shuts them, as it shuts the
    // Eyes. Not an Eye: no sanity.
    defineRule({
      id: 'candles', mod: 'ord_candles', seen: 'all', each: 'piece', depth: 1,
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (p.owner === side) return;
          const at = ctx.attacked === false && ctx.from ? ctx.from : [p.r, p.c], list = (memoOf(s, side, 'candles') || []).slice();
          if (list.some(x => x[0] === at[0] && x[1] === at[1])) return;
          list.push([at[0], at[1]]);
          fx.memo(side, 'candles', list);
          return { ids: [p.id], data: { kind: 'candle', at: at.slice() } };
        },
        afterMove(s, ctx, side, fx) {
          const list = memoOf(s, side, 'candles');
          if (!list || !list.length || (s.mods[side] && s.mods[side].mirror)) return;
          const rad = ordParams(s, side, 'candles').radius || 1, ids = [];
          for (const q of s.pieces) if (q.owner === side && list.some(x => Math.abs(x[0] - q.r) + Math.abs(x[1] - q.c) <= rad) && fx.reveal(q.id, 'rule')) ids.push(q.id);
          if (ids.length) return { ids, data: { kind: 'lit' } };
        },
      },
    });

    /* ---------- The ordeals, stage 4: the board and the bench (docs/ORDEALS.md 3.20, 3.28) ---------- */
    // The Drowning Vault (the Mare): at the end of the other side's move on turn at[i] (20, then 40) the sea takes the
    // i-th row from each edge (both back rows, then the rows before them): every piece there drowns, and each Volume
    // floats a row forward, shown (Engine's floodRows). The rows are marked `warn` turns ahead (from turns 17 and 37).
    // memo.vault = { warned, flooded } (rows; public) and the water itself (lakeGrid) are in every view, and both sides
    // drown alike. Its turns are fixed, so depth 3 does not bring it sooner.
    const vaultLosses = (s, side) => {
      const at = ordParams(s, side, 'drowningVault').at || [1 / 3, 2 / 3];
      const initial = Engine.openingCount(s, side);
      return at.map((value, i) => Math.max(1, Math.ceil((value < 1 ? value : (i + 1) / 3) * initial)));
    };
    const vaultRows = (s, i) => [i, s.rows - 1 - i].filter((r, k, l) => l.indexOf(r) === k);
    const vaultHolder = s => ['player', 'enemy'].find(sd => s.mods && s.mods[sd] && s.mods[sd].ord_drowningVault) || null;
    // The sea as both sides see it: { warned: rows marked now, flooded: rows taken, next: the turn it next comes in, rows
    // it takes then }, or null when no one holds the Vault.
    Engine.vaultOf = s => {
      const side = vaultHolder(s);
      if (!side) return null;
      const at = vaultLosses(s, side), m = memoOf(s, side, 'vault') || {};
      const flooded = (m.flooded || []).slice(), i = at.findIndex((t, k) => vaultRows(s, k).some(r => flooded.indexOf(r) < 0));
      return { warned: (m.warned || []).filter(r => flooded.indexOf(r) < 0), flooded, next: i >= 0 ? at[i] : null, rows: i >= 0 ? vaultRows(s, i) : [] };
    };
    defineRule({
      id: 'drowningVault', mod: 'ord_drowningVault', seen: 'all', depth: 1,
      on: {
        turnEnd(s, ctx, side, fx) {
          if (ctx.side === side || s.phase !== 'battle') return;
          const at = vaultLosses(s, side), loss = Engine.armyLoss(s, side);
          const m = memoOf(s, side, 'vault') || {}, warned = (m.warned || []).slice(), flooded = (m.flooded || []).slice();
          for (let i = 0; i < at.length; i++) {
            const rows = vaultRows(s, i);
            if (rows.every(r => flooded.indexOf(r) >= 0)) continue;
            if (loss >= at[i]) {
              const here = s.pieces.filter(q => q.alive && rows.indexOf(q.r) >= 0);
              const drowned = here.filter(q => q.type !== 'banner').map(q => q.id), floated = here.filter(q => q.type === 'banner').map(q => q.id);
              fx.memo(side, 'vault', { warned: warned.filter(r => rows.indexOf(r) < 0), flooded: flooded.concat(rows) });
              fx.flood(rows);
              return { ids: drowned.concat(floated), data: { kind: 'flood', rows: rows.slice(), drowned: drowned.length, floated: floated.length, turn: s.turnCount } };
            }
            if (loss >= at[i] - 1 && rows.some(r => warned.indexOf(r) < 0)) {
              fx.memo(side, 'vault', { warned: warned.concat(rows.filter(r => warned.indexOf(r) < 0)), flooded });
              return { ids: [], data: { kind: 'rising', rows: rows.slice(), at: at[i] } };
            }
            return;
          }
        },
      },
    });

    // Turncoats (the Climber): run-level. The pieces of yours the run turned join the host as the lineup is locked
    // (Run.hostFor), and are pieces of the horrors' like any other; the game keeps which they are in s.turned (no view:
    // they are indistinguishable from the horrors' own of their kind, and the army list counts them). The log names
    // them as the battle begins.
    defineRule({
      id: 'turncoats', mod: 'ord_turncoats', seen: 'all',
      on: {
        fightStart(s, ctx, side) {
          const l = (s.turned && s.turned.list) || [];
          if (!l.length) return;
          return { ids: [], data: { kind: 'turned', types: l.map(x => x.type) } };
        },
      },
    });

    /* ---------- The sanity pass (docs/SANITY.md 4 and 6) ----------
     * Both rules belong to the player's side in a descent (the run sets the mods; a quick fight has no sanity), and
     * both read only what is on the board for both sides: the Eyes' squares, a Cyclops already shown, and the pieces
     * shown by fear go through fx.reveal, so both views see them. The run charges the sanity (js/run.js). */
    // The stare: at the end of each of the holder's turns, each open Eye with a piece of the holder's beside it stares,
    // and so does each shown, living Cyclops of the other side's (its 7). One an Eye or Cyclops, not one a piece; a
    // piece that only passed by mid-turn is not counted. The Hand Mirror shuts both; an Eye the holder has turned (the Masonry
    // Lens, or two Mirrors) watches the horrors and never stares. A hidden Cyclops never stares: that would tell where it stands.
    const besideOf = (s, side, r, c) => Engine.DIRS.some(([dr, dc]) => { const q = Engine.inBounds(s, r + dr, c + dc) && Engine.pieceAt(s, r + dr, c + dc); return !!(q && q.owner === side && q.alive); });
    defineRule({
      id: 'stare', mod: 'stare', seen: 'all',
      on: {
        turnEnd(s, ctx, side) {
          if (ctx.side !== side || s.phase !== 'battle' || (s.mods[side] && s.mods[side].mirror)) return;
          const out = [], o = opponent(side);
          // The sanity rebalance (a flag): an Eye stares only at a piece of yours that moved this turn and stands beside
          // it, so a piece left beside an Eye is not paid for again each turn (and a turn of many moves pays once).
          const moved = Engine.flagOn(s, side, 'sanityRebalance') ? new Set((s.movedThisTurn && s.movedThisTurn[side]) || []) : null;
          const near = (r, c) => moved ? Engine.DIRS.some(([dr, dc]) => { const q = Engine.inBounds(s, r + dr, c + dc) && Engine.pieceAt(s, r + dr, c + dc); return !!(q && q.owner === side && q.alive && moved.has(q.id)); }) : besideOf(s, side, r, c);
          if (Engine.eyesTurner(s) !== side) for (const [r, c] of Engine.openEyes(s)) if (near(r, c)) out.push({ ids: [], data: { kind: 'eye', at: [r, c] } });
          for (const p of s.pieces) {
            if (p.owner !== o || !p.alive || !p.revealed || p.type !== 'warlord' || (s.turned && s.turned.ids && s.turned.ids[p.id])) continue;
            if (near(p.r, p.c)) out.push({ ids: [p.id], data: { kind: 'cyclops', at: [p.r, p.c] } });
          }
          return out.length ? out : undefined;
        },
      },
    });
    // Fear (Broken): a side whose mind is at zero as the fight is set up (mods.broken, the count to show) starts with
    // that many of its hidden pieces face up instead of Shaken's one; and the run calls `call` for each further loss
    // of sanity in the fight (Engine.callRule), one more. Chosen by the rules' dice, never the Volume, never a disguised
    // or a Lidless piece, never one already going to be shown.
    const fearPool = (s, side, going) => s.pieces.filter(p => p.owner === side && p.alive && !p.revealed && !p.mask && p.type !== 'banner' &&
      !Engine.hasQuirk(p, 'lidless') && (going || []).indexOf(p.id) < 0);
    const fearShow = (s, side, fx, n, going, cause) => {
      const pool = fearPool(s, side, going), out = [];
      for (let k = 0; k < n && pool.length; k++) {
        const q = pool.splice(Math.floor(fx.rand() * pool.length), 1)[0];
        fx.reveal(q.id, cause);
        out.push({ ids: [q.id], data: { kind: 'fear', type: q.type } });
      }
      return out.length ? out : undefined;
    };
    // The Asylum, under half sanity: once a fight, move one horror, even into its own side. Not either Volume.
    defineAction({
      // The Day-Room Clock (the revised catalog, batch I5): one more use a copy (the Seize is only under half sanity).
      id: 'seize', key: 'H', kind: 'free', uses: m => (m.seize ? 1 + Engine.copies(m, 'lucidInterval') : 0),
      canUse: (view, side) => myTurn(view, side) && Engine.mindLow(view) && (view.uses[side].seize || 0) > 0,
      targets: view => view.seizable || [],
      apply(s, side, t, fx) {
        const ev = Engine.playSeized(s, side, t);
        if (!ev) return false;
        fx.spend(side, 'seize');
        return { ids: [t.by], data: { kind: 'seize', at: [t.r, t.c] } };
      },
    });

    // The Order, at or above half sanity: a piece of yours that falls on an empty square leaves flood. You walk it.
    // The first horror to enter it falls, and the flood dries. Raise still stands the piece on the back row.
    // The sanity the fight's rites cost still counts toward both lines (Engine.floodHigh, Engine.floodLucid).
    defineRule({
      id: 'tidepool', mod: 'tidepool', seen: 'all',
      on: {
        killed(s, ctx, side, fx) {
          if (!Engine.floodHigh(s)) return;
          const p = ctx.piece;
          if (!p || p.owner !== side || p.type === 'banner' || ctx.cause === 'hymn' || ctx.cause === 'tide' || ctx.cause === 'drown') return;
          if (Engine.pieceAt(s, p.r, p.c) || Engine.isLake(s, p.r, p.c) || Engine.poolAt(s, p.r, p.c)) return;
          if (!fx.pool) return;
          fx.pool(p.r, p.c, p.id);
          return { ids: [p.id], data: { kind: 'tidepool', at: [p.r, p.c] } };
        },
        turnEnd(s, ctx, side, fx) {
          if (ctx.side !== side || !Engine.floodLucid(s)) return;
          const mine = (s.pools || []).filter(p => p.owner === side);
          if (!mine.length) return;
          // A pool laid this turn is still fresh: spreading clears that, and only an older pool with a free
          // square beside it is worth a line in the report.
          const room = mine.some(p => !p.fresh && Engine.DIRS.some(([dr, dc]) => {
            const r = p.r + dr, c = p.c + dc;
            return Engine.inBounds(s, r, c) && !Engine.isLake(s, r, c) && !Engine.pieceAt(s, r, c) && !Engine.poolAt(s, r, c)
              && !(s.eyes || []).some(([er, ec]) => er === r && ec === c);
          }));
          fx.spread();
          if (!room) return;
          return { ids: [], data: { kind: 'spread' } };
        },
      },
    });

    // The Burglars: once a fight (twice at 100 silver), buy one hidden horror onto your side. You do not learn it.
    defineAction({
      id: 'buyoff', key: 'S', kind: 'free', uses: m => m.buyoff || 0,
      canUse: (view, side) => myTurn(view, side) && (view.uses[side].buyoff || 0) > 0,
      targets: () => [null],
      apply(s, side, _t, fx) {
        const pool = s.pieces.filter(p => p.owner !== side && p.alive && !p.revealed && p.type !== 'banner' && !p.borrowed);
        if (!pool.length) return false;
        const p = pool[Math.floor(fx.rand() * pool.length)];
        fx.borrow(p.id, side);
        fx.spend(side, 'buyoff');
        // Bribery's first errand (a flag, js/expansions.js): the horror bought keeps a move.
        const errand = Engine.afterBuyoff ? Engine.afterBuyoff(s, side, p, fx) : null;
        return errand ? [{ ids: [p.id], data: { kind: 'buyoff' } }, errand] : { ids: [p.id], data: { kind: 'buyoff' } };
      },
    });

    /* A veteran (the Grand Army's Veterans): a piece with 5 kills, those of the descent before this fight (p.career, its
     * unit's kills, written as the fight starts) and this fight's together: the kill of its first veteran's reward
     * (Run.VETERAN_AT; owner, 8 Dec 2026, with the rewards' new cadence: 3 before). */
    const VETERAN = 5;
    Engine.VETERAN = VETERAN;
    Engine.veteran = p => !!p && ((p.career || 0) + (p.kills || 0)) >= VETERAN;
    /* Morale (the Grand Army): when a veteran of yours destroys a horror, in its attack or its defence, every horror
     * that moves and stands beside the veteran falters: it makes no attack on its side's next turn (Engine.falterNow,
     * public). Never the Volume or a trap, which never attack. */
    defineRule({
      id: 'falter', mod: 'morale', seen: 'all',
      on: {
        killed(s, ctx, side, fx) {
          const k = ctx.killer, v = ctx.piece;
          if (s.phase !== 'battle' || !k || !k.alive || k.owner !== side || !v || v.owner === side || !Engine.veteran(k)) return;
          const ids = [];
          for (const [dr, dc] of Engine.DIRS) {
            const q = Engine.pieceAt(s, k.r + dr, k.c + dc);
            if (!q || !q.alive || q.owner === side || !INFO[q.type] || !INFO[q.type].mover) continue;
            fx.falter(q.id);
            ids.push(q.id);
          }
          return ids.length ? { ids: [k.id].concat(ids), data: { kind: 'falter', n: ids.length } } : undefined;
        },
      },
    });
    // The Grand Army: the tenth time its veterans (5 kills) destroy a kind of horror, that kind starts face up later
    // (owner, 8 Dec 2026: the second time, before, came far too soon). The count is the descent's (run.remembered).
    Engine.MEMORY_AT = 10;
    defineRule({
      id: 'memory', mod: 'memory', seen: 'all',
      on: {
        fightStart(s, ctx, side, fx) {
          const types = s.mods[side].knownRanks || [];
          if (!types.length) return;
          const ids = [];
          for (const p of s.pieces) if (p.alive && p.owner !== side && types.indexOf(p.type) >= 0 && fx.reveal(p.id, 'memory')) ids.push(p.id);
          return ids.length ? { ids, data: { kind: 'memory', n: ids.length } } : undefined;
        },
        killed(s, ctx, side, fx) {
          const k = ctx.killer, v = ctx.piece;
          if (!k || k.owner !== side || !Engine.veteran(k) || !v || v.owner === side || v.type === 'banner') return;
          const m = Object.assign({}, (s.memo[side] && s.memo[side].memory) || {});
          m[v.type] = (m[v.type] || 0) + 1;
          fx.memo(side, 'memory', m);
          const total = (((s.mods[side].memoryCounts || {})[v.type]) || 0) + m[v.type];
          return { ids: [k.id, v.id], data: { kind: 'remember', type: v.type, n: m[v.type], total, of: Engine.MEMORY_AT } };
        },
      },
    });

    // The Dig's burrow: during the fight, a 3 beside shelving, water, or the stone around the board opens a mouth
    // there, instead of moving, and is revealed. Never an Eye, never a barricade. The second mouth joins the two.
    // A piece that steps into one comes out beside the other. Either side may, so the mouths are public.
    // The Undercroft Catalogue (the revised catalog, batch I2): a second network a copy, two more mouths each,
    // cut once the network before it is joined (js/engine.js burrowPairs).
    const burrowNets = m => 1 + Engine.copies(m, 'libraryBeneath');
    defineAction({
      id: 'burrow', key: 'L', kind: 'turn', uses: m => (m.burrow ? 2 * burrowNets(m) : 0),
      // The flagged maneuvers (js/expansions.js digManeuvers): opening a mouth leaves the turn's move.
      keepsTurn: (s, side) => Engine.flagOn(s, side, 'digManeuvers'),
      // Combat rules (coord): the tactical action, by a 3 that has not acted this turn (turnActionOpen, freshPiece).
      canUse: (view, side) => myTurn(view, side) && !view.extra[side] && turnActionOpen(view, side) && (view.uses[side].burrow || 0) > 0 && (view.burrow || []).length < 2 * burrowNets(view.mods[side]),
      targets(view, side) {
        const out = [];
        for (const p of mine(view, side).filter(q => q.type === 'sapper' && freshPiece(view, side, q.id)).sort((a, b) => (a.id < b.id ? -1 : 1)))
          for (const [dr, dc] of Engine.DIRS) if (Engine.mouthOpen(view, p.r + dr, p.c + dc)) out.push({ by: p.id, r: p.r + dr, c: p.c + dc });
        return out;
      },
      apply(s, side, t, fx) {
        const p = Engine.byId(s, t.by);
        if (!p || !p.alive || p.owner !== side || p.type !== 'sapper') return false;
        if (!Engine.mouthOpen(s, t.r, t.c)) return false;
        if (!Engine.DIRS.some(([dr, dc]) => p.r + dr === t.r && p.c + dc === t.c)) return false;
        s.burrow = s.burrow || [];
        fx.reveal(p.id, 'act');
        s.burrow.push([t.r, t.c]);
        fx.spend(side, 'burrow');
        // The flagged burrow run (js/expansions.js burrowRun): the network done, the soldier nearest the new mouth keeps
        // a move (the burrow is open to it, as to anyone).
        if (s.burrow.length % 2 === 0 && Engine.flagOn(s, side, 'burrowRun') && Engine.burrowRunner) {
          const q = Engine.burrowRunner(s, side, t);
          if (q) fx.memo(side, 'bank', Engine.reviseBank(s, side, { src: 'burrowRun', type: 'move', by: q.id, noAttack: true, optional: true, standDown: true }));
        }
        return { ids: [p.id], data: { kind: s.burrow.length % 2 === 1 ? 'open' : 'join', at: [t.r, t.c], n: s.burrow.length } };
      },
    });

    // The Works: at four engines, couple a line of them. The front's one step takes every car. They still rest.
    defineAction({
      id: 'couple', key: 'C', kind: 'deploy', uses: m => (m.train ? 1 : 0),
      canUse: (view, side) => view.phase === 'deploy' && !!view.mods[side].train && !!Engine.longestTrain(view, side),
      targets: (view, side) => (Engine.longestTrain(view, side) ? [null] : []),
      apply(s, side) {
        const ids = Engine.longestTrain(s, side);
        if (!ids) return false;
        s.memo[side].train = { ids };
        return true;
      },
    });
    defineRule({
      id: 'train', mod: 'train', seen: 'all',
      on: {
        fightStart(s, ctx, side, fx) {
          const tr = s.memo[side] && s.memo[side].train;
          if (!tr) return;
          if (!Engine.trainOk(s, side, tr.ids)) { fx.memo(side, 'train', null); return; }
          return { ids: tr.ids.slice(), data: { kind: 'couple', n: tr.ids.length } };
        },
      },
    });

    defineRule({
      id: 'fear', mod: 'broken', seen: 'all', depth: 1,
      on: { fightStart(s, ctx, side, fx) { return fearShow(s, side, fx, Math.max(1, s.mods[side].broken | 0), fx.pending(), 'start'); } },
      call(s, ctx, side, fx) { return fearShow(s, side, fx, 1, [], 'rule'); },
    });

    // Add the Standard after ordeals set a mover's fighting rank.
    defineRule({
      id: 'gildedStandard',
      rank: (s, p, t, r) => Math.max(1, r) + Engine.copies(s.mods[p.owner], 'gildedStandard'),
    });

    return Engine;
  };
});
