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
    // Batch D: identification and what it pays.
    catalog('ordersNeverDelivered', 'orders_never_delivered', 'Orders Never Delivered', 'Drawing back from a horror already shown pays 6 silver, the first two times in each fight.', 'D');
    catalog('davidsStone', 'davids_stone', 'David’s Stone', 'The first of yours beaten by three ranks or more in each fight shows two hidden horrors near it.', 'D');
    catalog('pavlovsBell', 'pavlovs_bell', 'Pavlov’s Bell', 'Each trap’s first kill shows the nearest hidden horror mover, the first two in each fight.', 'D');
    catalog('allSeeingCoin', 'all_seeing_coin', 'The All-Seeing Coin', 'Every third horror identified pays 6 silver, at most 18 a fight.', 'D');
    catalog('notesDissection', 'notes_dissection', 'Notes from the Dissection', 'Every third horror identified restores 3 sanity.', 'D');
    catalog('priceOfKnowledge', 'price_of_knowledge', 'The Price of Knowledge', 'Each horror identified pays 5 silver and costs 1 sanity more.', 'D');
    catalog('theWitness', 'the_witness', 'The Witness', 'A soldier whose attack shows a hidden horror fights two ranks higher against it for the rest of the fight.', 'D');
    catalog('emptyCatalogue', 'empty_catalogue', 'The Empty Catalogue', 'Each horror identified fights one rank lower for the rest of the fight.', 'D');
    catalog('bookReadsBack', 'book_reads_back', 'The Book That Reads Back', 'The first three of yours the horrors identify in each fight each show a hidden horror mover.', 'D');
    catalog('omniscientEye', 'omniscient_eye', 'The Omniscient Eye', 'Pay 10 sanity to show every hidden horror mover.', 'D');
    catalog('forbiddenIndex', 'forbidden_index', 'The Forbidden Index', 'Three horror movers are shown before you arrange; the horrors see three of your movers.', 'D');
    catalog('forgottenFace', 'forgotten_face', 'The Forgotten Face', 'One of your shown soldiers may be hidden again in each fight, and the horrors forget what they knew of it.', 'D');
    catalog('anatomistsLens', 'anatomists_lens', 'The Anatomist’s Lens', 'A soldier that destroys a horror it knew in three fights learns an ability.', 'D');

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
      id: 'martyrsFinger', seen: 'all', mark: { key: 'finger', when: 'any' },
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
      id: 'borrowedUniform', seen: 'owner', mark: { key: 'uniform', when: 'any' },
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
      id: 'gospelOfRebirth', seen: 'owner', mark: { key: 'rebirth', when: 'any' },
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

    /* ---------- Batch D: identification ----------
     * Identified (the catalog's terms): a horror physically shown by a fight, a rule or an act (never one known as the
     * fight began, seen 'start'), or one its side's pencil facts have narrowed to a single kind (the Red Catalogue's
     * test). A rule that pays for identifications keeps the pieces it has counted in its own memo (by id), so a horror
     * hidden again and shown again, or seen and then deduced, is counted once a fight. */
    const { TYPES, opponent, byId } = Engine;
    function identified(s, side, q) {
      if (q.revealed) return q.seen !== 'start';
      const out = (s.facts && s.facts[side] && s.facts[side][q.id]) || [];
      if (!out.length) return false;
      let left = 0;
      for (const t of TYPES) if (out.indexOf(t) < 0 && ++left > 1) return false;
      return left === 1;
    }
    Engine.catalogIdentified = identified;
    const isMover = q => !!(q && INFO[q.type] && INFO[q.type].mover);
    // The other side's movers this side has identified and the rule's memo has not counted: [ids], in board order.
    function freshIds(s, side, key) {
      const was = (memoOf(s, side)[key] && memoOf(s, side)[key].ids) || [];
      return s.pieces.filter(q => q.owner !== side && isMover(q) && was.indexOf(q.id) < 0 && identified(s, side, q)).map(q => q.id);
    }
    // When identifications are read: after every move (either side's), after every action, and as each turn ends.
    const IDENT_EVENTS = ['afterMove', 'acted', 'turnEnd'];
    const onIdent = fn => IDENT_EVENTS.reduce((o, e) => Object.assign(o, { [e]: (s, ctx, side, fx) => s.phase === 'battle' ? fn(s, side, fx) : undefined }), {});
    // A count of identifications, paid on every third (the All-Seeing Coin, the Notes).
    function everyThird(s, side, fx, key, pay) {
      const fresh = freshIds(s, side, key);
      if (!fresh.length) return;
      const old = memoOf(s, side)[key] || { ids: [], paid: 0 };
      const ids = old.ids.concat(fresh), thirds = Math.floor(ids.length / 3) - Math.floor(old.ids.length / 3);
      const out = thirds ? pay(thirds, old.paid || 0) : null;
      fx.memo(side, key, { ids, paid: (old.paid || 0) + ((out && out.amount) || 0) });
      return out && out.entry;
    }
    // The hidden horror movers nearest a square (the Volume and traps never: they are no movers), nearest first, ties by
    // the rules' own dice.
    function nearestHidden(s, side, at, n, fx, skip) {
      const pool = s.pieces.filter(q => q.owner !== side && q.alive && !q.revealed && isMover(q) && (!skip || skip.indexOf(q.id) < 0))
        .map(q => ({ q, d: Math.abs(q.r - at[0]) + Math.abs(q.c - at[1]), t: fx.rand() }))
        .sort((a, b) => a.d - b.d || a.t - b.t);
      const ids = [];
      for (const { q } of pool) { if (ids.length >= n) break; if (fx.reveal(q.id, 'rule')) ids.push(q.id); }
      return ids;
    }

    defineRule({
      id: 'ordersNeverDelivered', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const p = ctx.attacker;
        if (!p || p.owner !== side || ctx.side !== side || ctx.result !== 'withdrew' || !ctx.defWasRevealed) return;
        const used = memoOf(s, side).ordersNeverDelivered || 0;
        if (used >= 2 * n(s, side, 'ordersNeverDelivered')) return;
        fx.memo(side, 'ordersNeverDelivered', used + 1);
        return { ids: [p.id], data: { silver: 6 } };
      } },
    });
    defineRule({
      id: 'davidsStone', seen: 'all',
      on: { attackResolved(s, ctx, side, fx) {
        const c = clashOf(ctx, side);
        if (!c || c.kind !== 'rank' || !c.lost || c.theirs - c.mine < 3 || memoOf(s, side).davidsStone) return;
        fx.memo(side, 'davidsStone', 1);
        const at = c.attacking ? [c.foe.r, c.foe.c] : [c.me.r, c.me.c];
        const ids = nearestHidden(s, side, at, 2 * n(s, side, 'davidsStone'), fx, fx.pending());
        return { ids: [c.me.id].concat(ids), data: { n: ids.length } };
      } },
    });
    defineRule({
      id: 'pavlovsBell', seen: 'all',
      on: { attackResolved(s, ctx, side, fx) {
        const t = ctx.defender, a = ctx.attacker;
        if (!t || t.owner !== side || t.type !== 'mine' || ctx.result !== 'defender' || !a || a.owner === side) return;
        const was = memoOf(s, side).pavlovsBell || { traps: [], n: 0 };
        if (was.traps.indexOf(t.id) >= 0 || was.n >= 2 * n(s, side, 'pavlovsBell')) return;
        const ids = nearestHidden(s, side, [t.r, t.c], 1, fx, fx.pending());
        fx.memo(side, 'pavlovsBell', { traps: was.traps.concat([t.id]), n: was.n + (ids.length ? 1 : 0) });
        if (ids.length) return { ids: [t.id].concat(ids), data: { n: 1 } };
      } },
    });
    defineRule({
      id: 'allSeeingCoin', seen: 'owner',
      on: onIdent((s, side, fx) => everyThird(s, side, fx, 'allSeeingCoin', (thirds, paid) => {
        const k = n(s, side, 'allSeeingCoin'), amount = Math.max(0, Math.min(6 * k * thirds, 18 * k - paid));
        return amount ? { amount, entry: { ids: [], data: { silver: amount } } } : null;
      })),
    });
    defineRule({
      id: 'notesDissection', seen: 'owner',
      on: onIdent((s, side, fx) => everyThird(s, side, fx, 'notesDissection', thirds => ({ amount: thirds, entry: { ids: [], data: { sanity: 3 * thirds * n(s, side, 'notesDissection') } } }))),
    });
    defineRule({
      id: 'priceOfKnowledge', seen: 'owner',
      on: onIdent((s, side, fx) => {
        const fresh = freshIds(s, side, 'priceOfKnowledge');
        if (!fresh.length) return;
        const old = memoOf(s, side).priceOfKnowledge || { ids: [] }, k = n(s, side, 'priceOfKnowledge');
        fx.memo(side, 'priceOfKnowledge', { ids: old.ids.concat(fresh) });
        return { ids: fresh, data: { silver: 5 * k * fresh.length, toll: k * fresh.length } };
      }),
    });
    // The Witness: the soldier whose attack showed a hidden horror (it stands, or rises again) fights two ranks higher a
    // copy against that horror for the rest of the fight (combatMark.witness: { horror id: 1 }, read by its growth).
    defineRule({
      id: 'theWitness', seen: 'owner',
      growth(s, p, foe, offense, mods) {
        const w = p.combatMark && p.combatMark.witness;
        return w && foe && w[foe.id] ? 2 * copies(mods, 'theWitness') : 0;
      },
      on: { attackResolved(s, ctx, side, fx) {
        const p = ctx.attacker, foe = ctx.defender;
        if (!p || p.owner !== side || ctx.side !== side || !foe || foe.owner === side || ctx.defWasRevealed || !isMover(p) || !isMover(foe) || !foe.alive) return;
        const w = (p.combatMark && p.combatMark.witness) || {};
        if (w[foe.id]) return;
        fx.combatMark(p.id, { witness: Object.assign({}, w, { [foe.id]: 1 }) });
        return { ids: [p.id, foe.id], data: { kind: 'witness' } };
      } },
    });
    // The Empty Catalogue: each horror identified fights one rank lower a copy for the rest of the fight, once a horror
    // (combatMark.emptyCatalogue, on the horror; a horror hidden and shown again is not lowered again).
    defineRule({
      id: 'emptyCatalogue', seen: 'all', mark: { key: 'emptyCatalogue', when: 'any' },
      on: onIdent((s, side, fx) => {
        const fresh = freshIds(s, side, 'emptyCatalogue').filter(id => byId(s, id).alive);
        if (!fresh.length) return;
        const old = memoOf(s, side).emptyCatalogue || { ids: [] }, k = n(s, side, 'emptyCatalogue');
        fx.memo(side, 'emptyCatalogue', { ids: old.ids.concat(fresh) });
        for (const id of fresh) { const q = byId(s, id); fx.combatMark(id, { emptyCatalogue: ((q.combatMark && q.combatMark.emptyCatalogue) || 0) - k }); }
        return { ids: fresh, data: { lower: k } };
      }),
    });
    // The Book That Reads Back: the first three of yours (a copy) the horrors newly identify in a fight each show one of
    // their hidden movers, chosen by the rules' dice. Counted by your piece: one hidden and found out again counts once.
    defineRule({
      id: 'bookReadsBack', seen: 'all',
      on: onIdent((s, side, fx) => {
        const o = opponent(side), old = memoOf(s, side).bookReadsBack || { ids: [] }, most = 3 * n(s, side, 'bookReadsBack');
        if (old.ids.length >= most) return;
        const mine = s.pieces.filter(q => q.owner === side && isMover(q) && old.ids.indexOf(q.id) < 0 && identified(s, o, q)).map(q => q.id).slice(0, most - old.ids.length);
        if (!mine.length) return;
        fx.memo(side, 'bookReadsBack', { ids: old.ids.concat(mine) });
        const shown = [], going = fx.pending();
        const pool = s.pieces.filter(q => q.owner === o && q.alive && !q.revealed && isMover(q) && going.indexOf(q.id) < 0);
        for (let i = 0; i < mine.length && pool.length; i++) {
          const q = pool.splice(Math.floor(fx.rand() * pool.length), 1)[0];
          if (fx.reveal(q.id, 'rule')) shown.push(q.id);
        }
        if (shown.length) return { ids: shown, data: { n: shown.length } };
      }),
    });
    // The Forbidden Index: the horrors see three of your movers (a copy) as the fight starts; the run shows you three of
    // theirs before you arrange (js/run.js lockLineup).
    defineRule({
      id: 'forbiddenIndex', seen: 'all',
      on: { deploy(s, ctx, side, fx) {
        if (side !== 'player') return;
        const pool = s.pieces.filter(q => q.owner === side && q.alive && !q.revealed && isMover(q)), ids = [];
        const want = 3 * n(s, side, 'forbiddenIndex');
        while (ids.length < want && pool.length) {
          const q = pool.splice(Math.floor(fx.rand() * pool.length), 1)[0];
          if (fx.reveal(q.id, 'rule')) ids.push(q.id);
        }
        if (ids.length) return { ids, data: { kind: 'indexRead', n: ids.length } };
      } },
    });
    // How many of the other side's movers a side has not seen, from public facts alone: the movers its army began with,
    // less those shown (standing or fallen).
    function hiddenMoversLeft(v, side) {
      const o = opponent(side), army = (v.armies && v.armies[o]) || {};
      let total = 0;
      for (const t of Object.keys(army)) if (INFO[t] && INFO[t].mover) total += army[t];
      const seen = v.pieces.filter(q => q.owner === o && q.type && (q.revealed || !q.alive) && isMover(q)).length;
      return Math.min(total - seen, v.pieces.filter(q => q.owner === o && q.alive && !q.revealed).length);
    }
    // The Omniscient Eye (key D): 10 sanity a use (the run's price, js/run.js useAction), and every hidden horror mover is
    // shown, free of its sighting price. No count: it has nothing left to show once used, until a horror is hidden again.
    Engine.defineAction({
      id: 'omniscientEye', key: 'D', kind: 'free', held: m => !!m.omniscientEye,
      // Offered while the horrors' public army holds more movers than you have seen (a view never shows a hidden type).
      canUse: (v, side) => v.phase === 'battle' && v.turn === side && !!v.mods[side].omniscientEye && hiddenMoversLeft(v, side) > 0,
      targets: () => [null],
      apply(s, side, t, fx) {
        const ids = s.pieces.filter(q => q.owner !== side && q.alive && !q.revealed && isMover(q)).map(q => q.id).filter(id => fx.reveal(id, 'act'));
        if (!ids.length) return false;
        return { rule: 'omniscientEye', ids, data: { kind: 'omniscient', n: ids.length } };
      },
    });
    defineRule({ id: 'omniscientEye', seen: 'all' });
    // The Forgotten Face (key A): one of your shown soldiers is hidden again, and the horrors forget every pencil fact
    // they hold of it. Once in each fight a copy (the memo's count, public). What the army is made of, and how a piece
    // has moved, stay as they were.
    Engine.defineAction({
      id: 'forgottenFace', key: 'A', kind: 'free', held: m => !!m.forgottenFace,
      canUse: (v, side) => v.phase === 'battle' && v.turn === side && !!v.mods[side].forgottenFace && ((v.memo[side] && v.memo[side].forgottenFace) || 0) < copies(v.mods[side], 'forgottenFace')
        && v.pieces.some(q => q.owner === side && q.alive && q.revealed && isMover(q)),
      targets: (v, side) => v.pieces.filter(q => q.owner === side && q.alive && q.revealed && isMover(q)).map(q => q.id),
      apply(s, side, id, fx) {
        const q = byId(s, id);
        fx.hide(id);   // hidden, and every pencil fact of it forgotten (js/engine.js forget)
        fx.memo(side, 'forgottenFace', ((s.memo[side] && s.memo[side].forgottenFace) || 0) + 1);
        return { rule: 'forgottenFace', ids: [q.id], data: { kind: 'forgotten' } };
      },
    });
    defineRule({ id: 'forgottenFace', seen: 'all' });
    // The Anatomist's Lens: the fight's record of soldiers that destroyed a horror they knew before they attacked (shown,
    // or narrowed to one kind by your facts); the run counts the fights (js/run.js catalogAfterFight).
    defineRule({
      id: 'anatomistsLens', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const p = ctx.attacker, foe = ctx.defender;
        if (!p || p.owner !== side || ctx.side !== side || ctx.result !== 'attacker' || !foe || foe.owner === side || !isMover(foe)) return;
        if (!ctx.defWasRevealed && !(memoOf(s, side).lensKnown || []).includes(foe.id)) return;
        const was = memoOf(s, side).anatomistsLens || {};
        if (was[p.id]) return;
        fx.memo(side, 'anatomistsLens', Object.assign({}, was, { [p.id]: 1 }));
        return { ids: [p.id], data: { kind: 'known' } };
      } },
    });
    // What the Lens knew before each attack: the horrors narrowed to one kind, kept as each move begins to be read (after
    // every move and action, as the identifications are).
    defineRule({
      id: 'anatomistsLensKnown', mod: 'anatomistsLens', seen: 'owner',
      on: onIdent((s, side, fx) => {
        const old = memoOf(s, side).lensKnown || [];
        const now = s.pieces.filter(q => q.owner !== side && q.alive && !q.revealed && isMover(q) && identified(s, side, q) && old.indexOf(q.id) < 0).map(q => q.id);
        if (now.length) fx.memo(side, 'lensKnown', old.concat(now));
      }),
    });

    Engine.CATALOG_RELICS = CATALOG_RELICS;
    Engine.catalogClashOf = clashOf;
    return Engine;
  };
});
