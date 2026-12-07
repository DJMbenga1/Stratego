/* None of Us May Wake: the revised relic catalog (docs/RELIC_CATALOG.md), built in batches.
 *
 * Every relic here has a flag of its own in the group 'catalog' (Settings, Experimental rules: New relics from the
 * catalog). A relic is dealt only while its flag is on (js/run.js relicOpen) and plays only while its flag is on
 * (js/content.js relicEffects reads the run's flags), so a descent with no flag never meets one and plays as before.
 *
 * The rules read the clash record (Engine.explain's clash: the ranks the two fought at after every growth, and what
 * decided it), passed with attackResolved as ctx.clash and kept nowhere else: no view or save holds it. A payout is an
 * entry's data.silver or data.sanity, which the run pays (js/run.js act) and rewrites to what was paid. A soldier's
 * development is counted after the fight (js/run.js catalogAfterFight) from what a rule wrote in the fight's memo. */
(function (root, factory) {
  const install = factory();
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.FD.Engine);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return function install(Engine) {
    if (Engine.CATALOG_RELICS) return Engine;
    const { INFO, defineRule, defineFlag, defineGrant, copies } = Engine;

    /* ---------- The flags ----------
     * One a relic: its id is the relic's rule (and mod) id, its record names the relic. */
    const CATALOG_RELICS = {};
    function catalog(id, relic, name, text, batch) {
      defineFlag(id, { group: 'catalog', name, relic, batch, text });
      CATALOG_RELICS[relic] = id;
    }
    // Batch A: ties and precise defeats.
    catalog('twinGraves', 'twin_graves', 'Twin Graves', 'A tie in which your soldier and a horror both fall pays 6 silver.', 'A');
    catalog('stalemateBell', 'stalemate_bell', 'The Stalemate Bell', 'Once a round, a fight at equal ranks restores 2 sanity.', 'A');
    catalog('narrowDefeat', 'narrow_defeat', 'A Narrow Defeat', 'The first two clashes in each fight that you lose by exactly one rank pay 6 silver each.', 'A');
    catalog('martyrsFinger', 'martyrs_finger', 'The Martyr’s Finger', 'A horror that beats your soldier by exactly two ranks fights two ranks lower for the rest of the fight.', 'A');
    catalog('greatLeveller', 'great_leveller', 'The Great Leveller', 'Ranks exactly two apart tie.', 'A');
    // Batch B: the army and its development.
    catalog('cartographersEye', 'cartographers_eye', 'The Cartographer’s Eye', 'Two hidden horror movers are shown as each fight starts.', 'B');
    catalog('beggarsCrown', 'beggars_crown', 'The Beggar’s Crown', 'The first rank 1 you recruit on each floor learns one more ability.', 'B');
    catalog('forgottenRegiment', 'forgotten_regiment', 'The Forgotten Regiment', 'Each rank 1 you field restores 2 sanity as the fight starts, at most 6.', 'B');
    catalog('borrowedUniform', 'borrowed_uniform', 'The Borrowed Uniform', 'The first of yours to rise again in a fight fights two ranks higher in its next clash.', 'B');
    catalog('cowardsMedal', 'cowards_medal', 'The Coward’s Medal', 'Drawing back from losing attacks in three fights teaches an ability.', 'B');
    catalog('childrensCrusade', 'childrens_crusade', 'The Children’s Crusade', 'A rank 1 that wins by its rank learns an ability when the fight is won.', 'B');
    catalog('oldCollar', 'old_collar', 'The Old Collar', 'A Kennel dog of rank 1 or 2 standing at the end of three won fights learns an ability.', 'B');
    catalog('gospelOfRebirth', 'gospel_of_rebirth', 'The Gospel of Rebirth', 'Each rise again adds a rank for the rest of the fight, up to three.', 'B');
    // Batch C: traps and wire.
    catalog('travellingSnare', 'travelling_snare', 'The Travelling Snare', 'A trap that destroys a horror and stands may step once more.', 'C');
    catalog('spoolBlackWire', 'spool_black_wire', 'Spool of Black Wire', 'The Watch’s wire may be drawn twice more in each fight.', 'C');
    catalog('watchmansReel', 'watchmans_reel', 'The Watchman’s Reel', 'Every second move of your traps lets the wire be drawn once more, up to twice.', 'C');
    defineGrant('travellingSnare', { type: 'step', origin: 'relic', what: 'the walking trap that destroyed a horror', banked: true });

    /* ---------- The clash, from one side ----------
     * A clash your soldier fought with a horror, attacking or attacked: { me, foe, attacking, kind, mine, theirs (the
     * ranks each fought at), res (the result the ranks gave: a draw-back reads the fight it drew back from), lost, won }.
     * Null for any other clash (two of yours, a trap, the Volume, a clash with no record). */
    function clashOf(ctx, side) {
      const a = ctx.attacker, d = ctx.defender, k = ctx.clash;
      if (!a || !d || !k) return null;
      const attacking = a.owner === side;
      const me = attacking ? a : d, foe = attacking ? d : a;
      if (me.owner !== side || foe.owner === side || !INFO[me.type] || !INFO[me.type].mover) return null;
      const res = ctx.result === 'withdrew' ? ctx.would : ctx.result;
      if (!res || res === 'held') return null;
      const mine = attacking ? k.ra : k.rd, theirs = attacking ? k.rd : k.ra;
      const lost = attacking ? res === 'defender' : res === 'attacker';
      const won = attacking ? res === 'attacker' : res === 'defender';
      return { me, foe, attacking, kind: k.kind, mine, theirs, res, lost, won };
    }
    // An ordinary defeat by exactly n ranks: the ranks decided it (no strike, trap, revenge, Ironclad or tie claim).
    const lostBy = (c, n) => !!c && c.kind === 'rank' && c.lost && c.theirs - c.mine === n;
    const memoOf = (s, side) => (s.memo && s.memo[side]) || {};
    const n = (s, side, id) => copies(s.mods && s.mods[side], id);

    /* ---------- Batch A ---------- */
    defineRule({
      id: 'twinGraves', seen: 'owner',
      on: { attackResolved(s, ctx, side) {
        const c = clashOf(ctx, side);
        if (!c || ctx.result !== 'both' || (c.kind !== 'tie' && c.kind !== 'levelled')) return;
        return { ids: [c.me.id], data: { silver: 6 * n(s, side, 'twinGraves') } };
      } },
    });
    defineRule({
      id: 'stalemateBell', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const c = clashOf(ctx, side);
        if (!c || (c.kind !== 'tie' && c.kind !== 'tieWon' && c.kind !== 'levelled')) return;
        // Once a round: the round is the game's turnCount (it turns over after the horrors move).
        if (memoOf(s, side).stalemateBell === s.turnCount) return;
        fx.memo(side, 'stalemateBell', s.turnCount);
        return { ids: [c.me.id], data: { sanity: 2 * n(s, side, 'stalemateBell') } };
      } },
    });
    defineRule({
      id: 'narrowDefeat', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const c = clashOf(ctx, side);
        if (!lostBy(c, 1)) return;
        const used = memoOf(s, side).narrowDefeat || 0;
        if (used >= 2 * n(s, side, 'narrowDefeat')) return;
        fx.memo(side, 'narrowDefeat', used + 1);
        return { ids: [c.me.id], data: { silver: 6 } };
      } },
    });
    defineRule({
      id: 'martyrsFinger', seen: 'all',
      on: { attackResolved(s, ctx, side, fx) {
        const c = clashOf(ctx, side);
        if (!lostBy(c, 2) || !c.foe.alive) return;
        // Each horror once a copy: the count follows the horror's piece (memo, public: the horror's rank is lowered in
        // the open, as its mark is).
        const marked = memoOf(s, side).martyrsFinger || {}, times = marked[c.foe.id] || 0;
        if (times >= n(s, side, 'martyrsFinger')) return;
        fx.memo(side, 'martyrsFinger', Object.assign({}, marked, { [c.foe.id]: times + 1 }));
        fx.combatMark(c.foe.id, { finger: ((c.foe.combatMark && c.foe.combatMark.finger) || 0) - 2 });
        return { ids: [c.foe.id], data: { lower: 2 } };
      } },
    });
    // The Great Leveller: a stage of decide, after the plain comparison and every growth, before the strikes, Ironclad,
    // the tie claims and the revenges. Two movers whose ranks differ by exactly two (two or three with two copies, and
    // so on) tie; a strike that has already won is left alone.
    defineRule({
      id: 'greatLeveller', seen: 'all',
      combat: { stage: 'level', apply(r, att, def, o, k) {
        if (k.strike || r === 'both' || !INFO[att].mover || !INFO[def].mover) return r;
        // A revenge is left to the revenges (a martyr, a Grudge, a Hollow on the losing side): both fall by it as before.
        const lostType = r === 'attacker' ? def : att, lostN = (r === 'attacker' ? o.defN : o.attN) || {};
        const lostQ = (r === 'attacker' ? o.defQuirks : o.attQuirks) || [];
        if (INFO[lostType].martyr || lostN.grudge || lostN.hollow || lostQ.indexOf('grudge') >= 0 || lostQ.indexOf('hollow') >= 0) return r;
        const c = Math.max(copies(o.attMods, 'greatLeveller'), copies(o.defMods, 'greatLeveller'));
        const diff = Math.abs(k.ra - k.rd);
        return diff >= 2 && diff <= 1 + c ? 'both' : r;
      } },
    });

    /* ---------- Batch B ---------- */
    defineRule({
      id: 'cartographersEye', seen: 'all',
      on: { fightStart(s, ctx, side, fx) {
        const want = 2 * n(s, side, 'cartographersEye');
        const going = fx.pending();
        const pool = s.pieces.filter(p => p.owner !== side && p.alive && !p.revealed && INFO[p.type] && INFO[p.type].mover && going.indexOf(p.id) < 0);
        const ids = [];
        while (ids.length < want && pool.length) {
          const p = pool.splice(Math.floor(fx.rand() * pool.length), 1)[0];
          if (fx.reveal(p.id, 'rule')) ids.push(p.id);
        }
        if (ids.length) return { ids, data: { n: ids.length } };
      } },
    });
    defineRule({
      id: 'borrowedUniform', seen: 'owner',
      // The first `copies` of yours to rise again in a fight: two ranks higher in the next clash (the growth reads the
      // mark; the clash spends it).
      rises(s, p) {
        if (!INFO[p.type] || !INFO[p.type].mover) return;
        const m = s.memo[p.owner] || (s.memo[p.owner] = {});
        if ((m.borrowedUniform || 0) >= n(s, p.owner, 'borrowedUniform')) return;
        m.borrowedUniform = (m.borrowedUniform || 0) + 1;
        p.combatMark = Object.assign({}, p.combatMark, { uniform: 2 });
      },
      on: { attackResolved(s, ctx, side, fx) {
        for (const p of [ctx.attacker, ctx.defender]) if (p && p.owner === side && p.combatMark && p.combatMark.uniform) fx.combatMark(p.id, { uniform: 0 });
      } },
    });
    defineRule({
      id: 'gospelOfRebirth', seen: 'owner',
      rises(s, p) {
        if (!INFO[p.type] || !INFO[p.type].mover) return;
        const most = 3 * n(s, p.owner, 'gospelOfRebirth');
        const was = (p.combatMark && p.combatMark.rebirth) || 0;
        if (was < most) p.combatMark = Object.assign({}, p.combatMark, { rebirth: was + 1 });
      },
    });
    // The Children's Crusade and the Coward's Medal write what a soldier did in the fight (memo, by piece); the run
    // teaches the ability after the fight (js/run.js catalogAfterFight).
    defineRule({
      id: 'childrensCrusade', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const c = clashOf(ctx, side);
        if (!c || !c.won || INFO[c.me.type].rank !== 1 || (c.kind !== 'rank' && c.kind !== 'tieWon')) return;
        const was = memoOf(s, side).childrensCrusade || {};
        if (was[c.me.id]) return;
        fx.memo(side, 'childrensCrusade', Object.assign({}, was, { [c.me.id]: 1 }));
        return { ids: [c.me.id], data: { kind: 'won' } };
      } },
    });
    defineRule({
      id: 'cowardsMedal', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const p = ctx.attacker;
        if (!p || p.owner !== side || ctx.side !== side || ctx.result !== 'withdrew' || !INFO[p.type].mover) return;
        const was = memoOf(s, side).cowardsMedal || {};
        if (was[p.id]) return;
        fx.memo(side, 'cowardsMedal', Object.assign({}, was, { [p.id]: 1 }));
        return { ids: [p.id], data: { kind: 'withdrew' } };
      } },
    });

    /* ---------- Batch C ---------- */
    defineRule({
      id: 'travellingSnare', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const t = ctx.defender, a = ctx.attacker;
        if (!t || t.owner !== side || t.type !== 'mine' || ctx.result !== 'defender' || !a || a.owner === side) return;
        const k = n(s, side, 'travellingSnare');
        if (!Engine.trapsWalk(s.mods[side])) {
          fx.count(t.id, 'moveOnce', k);
          return { ids: [t.id], data: { kind: 'step', n: k } };
        }
        // A trap that walks freely keeps a free step instead, once a round.
        if (memoOf(s, side).travellingSnare === s.turnCount) return;
        fx.memo(side, 'travellingSnare', s.turnCount);
        const bank = ((s.memo[side] && s.memo[side].bank) || []).concat([Object.assign({ src: 'travellingSnare', type: 'step', by: t.id, free: true }, k > 1 ? { n: k } : {})]);
        fx.memo(side, 'bank', bank);
        return { ids: [t.id], data: { kind: 'kept', n: k } };
      } },
    });
    defineRule({
      id: 'watchmansReel', seen: 'owner',
      on: { moved(s, ctx, side, fx) {
        const p = ctx.piece;
        if (!p || p.owner !== side || p.type !== 'mine' || ctx.side !== side || !s.mods[side].layLine) return;
        const was = memoOf(s, side).watchmansReel || { moves: 0, earned: 0 };
        const moves = was.moves + 1, gain = moves % 2 === 0 && was.earned < 2 * n(s, side, 'watchmansReel') ? 1 : 0;
        fx.memo(side, 'watchmansReel', { moves, earned: was.earned + gain });
        if (gain) return { ids: [p.id], data: { kind: 'redraw' } };
      } },
    });
    // Draw the Wire's redraws (js/expansions.js wireRedraws): two a Spool, and what the Reel earned.
    Engine.wireExtra = (v, side) => {
      const m = v.mods && v.mods[side];
      if (!m) return 0;
      const reel = (v.memo && v.memo[side] && v.memo[side].watchmansReel) || null;
      return 2 * copies(m, 'spoolBlackWire') + (m.watchmansReel && reel ? reel.earned || 0 : 0);
    };

    Engine.CATALOG_RELICS = CATALOG_RELICS;
    Engine.catalogClashOf = clashOf;
    return Engine;
  };
});
