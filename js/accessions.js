/* None of Us May Wake: the accessions in the fight (docs/ACCESSIONS.md; docs/UNLOCKS_AUDIT.md section 5).
 *
 * Rules of the game, with no flag: each is a card sealed in the register until its deed is done, then dealt like any
 * other (the owner, 8 Dec 2026, plays with every one open). Each reads its copies through Engine.copies; the horrors
 * never hold any of them. What a card does outside the fight (silver, sanity, the map, the rest site) is in js/run.js.
 *
 * Here, the masters' trophies (each master's own twist turned to your side):
 * - The Curator's Shelf-Mark (key K): your hidden pieces that have not moved trade places among themselves at random,
 *   never the Volume, and the horrors forget what they knew of them. Once a fight a copy, for its sanity.
 * - The Watchman's Lamp (key L): the 3x3 of theirs that hides the most is shown. Once a fight a copy, for its sanity.
 * - The Restorer's Thread: at your third fall, and every third after, your strongest fallen piece stands up again,
 *   hidden, on your back row. Once a fight a copy.
 * - The Follower's Glass (key ;): the horror that moved last is shown. Once a fight a copy, for its sanity.
 * - The Moth-Mother's Wick: where one of yours falls a candle burns all fight; a horror on it or beside it (a step
 *   more a copy past the first) is shown.
 * And the rest of the register's fight rules:
 * - The Sounding Cane: the Probe (O), once a fight a copy: a piece of yours beside a hidden horror learns whether it
 *   ranks above, level with or below it (js/combat.js; no longer a base rule, the owner, 9 Dec 2026).
 * - The Medal for Gallantry: a Heroic Defence (one of yours of lower printed rank holds against a horror that attacked
 *   it) keeps a free Step for the defender (its sanity is the run's).
 * - The Reaper's Ledger (Two at a Stroke, a tactic): each horror after the first to fall on your turn grants a Command, a copy each.
 * - The Parley Flag (key ,): show one of your hidden pieces, then learn how a hidden horror beside it compares with it,
 *   as a Probe does. Once a fight a copy.
 * - The Stack Key (key '): the Shifting Shelves change now; their count of rounds goes on. Once a fight a copy.
 * - The Book of Exchanges (lore): once a fight a copy, after one of yours is shown, it keeps a Swap.
 * - The Marshal Below (a pact): your first kill in each fight grants a Command, a copy each.
 * - The Lodger's Rent-Book (key /): after every 2 losses in their host, a copy each, you may swap two of their pieces
 *   that stand side by side: a free action, kept until used.
 * - The Unpicker's Needle: while a horror that has moved stands beside a trap of yours they have seen (any piece of
 *   yours shown, from the second copy), their move must be an attack. A gate held on their side (needleGate).
 * - The Mare's Bridle (key \): after every 2 losses in their host, a copy each, you may name a horror that has moved,
 *   with an open square or one of yours beside it: their next move must be its move (a gate on their side, bridleGate).
 * - The Twice-Told Tale: your signature may be used once more each fight a copy (its price is the run's).
 * The Broken Colours (the Rout's line) and the Copyist's Gloves (the Manuscript) are read in js/combat.js; the Warded
 * Tome is the engine's tomeWarded; the Hand of Glory is read by the engine's canReveal. */
(function (root, factory) {
  const install = factory();
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.FD.Engine);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return function install(Engine) {
    if (Engine.ACCESSIONS) return Engine;
    const { INFO, defineRule, defineAction, defineGrant, opponent, byId, copies } = Engine;
    const mover = p => !!(p && p.alive && !p.piled && INFO[p.type] && INFO[p.type].mover);
    const rankOf = p => (p && INFO[p.type] && INFO[p.type].mover ? INFO[p.type].rank : 0);
    const memoOf = (s, side) => (s.memo && s.memo[side]) || {};
    const battleTurn = (v, side) => v.phase === 'battle' && v.turn === side;
    const left = (v, side, id) => ((v.uses && v.uses[side] && v.uses[side][id]) || 0) > 0;
    const n = (m, k) => Math.min(Engine.MANY, copies(m, k));
    const ACC = {};

    /* ---------- The Curator's Shelf-Mark ---------- */
    const shelfMarkable = (v, side) => v.pieces.filter(p => p.owner === side && p.alive && p.r >= 0 && !p.revealed && !p.mask && !p.moved &&
      p.type !== 'banner' && !p.borrowed && !p.piled);
    defineAction({
      id: 'shelfMark', key: 'K', kind: 'free', uses: m => n(m, 'shelfMark'),
      canUse: (v, side) => battleTurn(v, side) && left(v, side, 'shelfMark') && new Set(shelfMarkable(v, side).map(p => p.type)).size > 1,
      targets: () => [null],
      apply(s, side, t, fx) {
        const list = shelfMarkable(s, side);
        if (new Set(list.map(p => p.type)).size < 2) return false;
        const fields = Engine.IDENTITY_FIELDS.concat(['steam']);
        const ids = list.map((p, i) => ({ from: i, id: Object.fromEntries(fields.map(k => [k, p[k]])) }));
        for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(fx.rand() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
        list.forEach((p, i) => { for (const k of fields) { if (ids[i].id[k] === undefined) delete p[k]; else p[k] = ids[i].id[k]; } });
        // What is a soldier's own follows its identity to its new square, as a trade's does: a kept action (the bank);
        // a Lidless mark seen on the old square stays with no one.
        const to = {};
        ids.forEach((x, i) => { to[list[x.from].id] = list[i].id; });
        const bank = s.memo && s.memo[side] && s.memo[side].bank;
        if (bank && bank.length) s.memo[side].bank = bank.map(x => (to[x.by] ? Object.assign({}, x, { by: to[x.by] }) : x));
        for (const p of list) delete p.lidlessSeen;
        // The notes the horrors held go with the shuffle, and so do those on your hidden Volume where it stands unmoved:
        // a note left on it alone would say which of your unmoved pieces was never on the shelf.
        const book = s.pieces.filter(p => p.owner === side && p.alive && p.type === 'banner' && !p.revealed && !p.moved && p.r >= 0);
        Engine.forget(s, list.map(p => p.id).concat(book.map(p => p.id)));
        fx.spend(side, 'shelfMark');
        return { ids: [], data: { kind: 'shelfMark', n: list.length } };
      },
    });
    defineRule({ id: 'shelfMark', seen: 'all' });

    /* ---------- The Watchman's Lamp ---------- */
    // The 3x3 of the other side's that hides the most (ties to the first, reading by rows): its hidden pieces' ids.
    function lampSquare(s, side) {
      const foe = opponent(side);
      const hid = q => q && q.owner === foe && q.alive && !q.revealed && !Engine.abilityHeld(s, q, 'lidless');
      let best = [];
      for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) {
        const ids = [];
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          const q = Engine.inBounds(s, r + dr, c + dc) && Engine.pieceAt(s, r + dr, c + dc);
          if (hid(q)) ids.push(q.id);
        }
        if (ids.length > best.length) best = ids;
      }
      return best;
    }
    ACC.lampSquare = lampSquare;
    defineAction({
      id: 'watchLamp', key: 'L', kind: 'free', uses: m => n(m, 'watchLamp'),
      canUse: (v, side) => battleTurn(v, side) && left(v, side, 'watchLamp') && v.pieces.some(q => q.owner !== side && q.alive && !q.revealed),
      targets: () => [null],
      apply(s, side, t, fx) {
        const ids = lampSquare(s, side);
        if (!ids.length) return false;
        for (const id of ids) fx.reveal(id, 'act');
        fx.spend(side, 'watchLamp');
        return { ids, data: { kind: 'watchLamp', n: ids.length } };
      },
    });
    defineRule({ id: 'watchLamp', seen: 'all' });

    /* ---------- The Restorer's Thread ---------- */
    defineRule({
      id: 'restorersThread', mod: 'restorersThread', seen: 'all', depth: 1, each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          // The Hymn's vessel is given up, not fallen (the descent counts it so too): no fall, never raised.
          if (!p || p.owner !== side || p.type === 'banner' || p.temp || p.fallCause === 'hymn' || s.phase !== 'battle') return;
          const m = memoOf(s, side).thread || { falls: 0, used: 0 };
          const falls = m.falls + 1, k = n(s.mods[side], 'restorersThread');
          let used = m.used, out;
          if (falls % 3 === 0 && used < k) {
            const fallen = s.pieces.filter(q => q.owner === side && !q.alive && q.type !== 'banner' && !q.temp && !q.borrowed && q.fallCause !== 'hymn' && q.r != null)
              .sort((a, b) => rankOf(b) - rankOf(a) || (a.type === 'mine') - (b.type === 'mine') || (a.id < b.id ? -1 : 1));
            if (fallen.length && Engine.entryFree(s, side).length) {
              used++;
              fx.enter(side, fallen[0].id);
              out = { ids: [fallen[0].id], data: { kind: 'thread', falls } };
            }
          }
          fx.memo(side, 'thread', { falls, used });
          return out;
        },
      },
    });

    /* ---------- The Follower's Glass ---------- */
    // The horror that moved last, kept on the holder's memo as it moves (a move is seen by both sides; an unreadable
    // side, the Asylum, shows no id of it). The horrors never hold the Glass.
    const lastMoved = (v, side) => { const id = memoOf(v, side).followed; const q = id && byId(v, id); return q && q.alive && !q.revealed ? q : null; };
    defineRule({
      id: 'followersTrail', mod: 'followersGlass', seen: 'owner',
      on: { afterMove(s, ctx, side, fx) {
        const q = ctx.mover;
        if (!q || ctx.side === side || q.owner === side || s.phase !== 'battle' || (s.mods[q.owner] && s.mods[q.owner].unreadable)) return;
        if (memoOf(s, side).followed !== q.id) fx.memo(side, 'followed', q.id);
      } },
    });
    defineAction({
      id: 'followersGlass', key: ';', kind: 'free', uses: m => n(m, 'followersGlass'),
      canUse: (v, side) => battleTurn(v, side) && left(v, side, 'followersGlass') && !!lastMoved(v, side),
      targets: () => [null],
      apply(s, side, t, fx) {
        const q = lastMoved(s, side);
        if (!q) return false;
        fx.reveal(q.id, 'act');
        fx.spend(side, 'followersGlass');
        return { ids: [q.id], data: { kind: 'followersGlass' } };
      },
    });
    defineRule({ id: 'followersGlass', seen: 'all' });

    /* ---------- The Moth-Mother's Wick ---------- */
    const wickReach = m => n(m, 'mothWick');
    const candles = (s, side) => memoOf(s, side).candles || [];
    const nearCandle = (s, side, q) => candles(s, side).some(([r, c]) => Math.abs(q.r - r) + Math.abs(q.c - c) <= wickReach(s.mods[side]));
    ACC.candles = candles;
    defineRule({
      id: 'mothWick', mod: 'mothWick', seen: 'all', depth: 1, each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner !== side || p.type === 'banner' || s.phase !== 'battle' || p.r == null || p.r < 0) return;
          const at = [p.r, p.c];
          if (candles(s, side).some(([r, c]) => r === at[0] && c === at[1])) return;
          const list = candles(s, side).concat([at]);
          fx.memo(side, 'candles', list);
          const reach = wickReach(s.mods[side]);
          const ids = s.pieces.filter(q => q.owner !== side && q.alive && !q.revealed && q.r >= 0 && Math.abs(q.r - at[0]) + Math.abs(q.c - at[1]) <= reach).map(q => q.id);
          for (const id of ids) fx.reveal(id, 'rule');
          return { ids, data: { kind: 'candle', at } };
        },
        afterMove(s, ctx, side, fx) {
          const q = ctx.mover;
          if (!q || ctx.side === side || !q.alive || q.revealed || s.phase !== 'battle' || !nearCandle(s, side, q)) return;
          fx.reveal(q.id, 'rule');
          return { ids: [q.id], data: { kind: 'candleLit' } };
        },
      },
    });

    /* ---------- The Sounding Cane ---------- */
    defineRule({
      id: 'soundingCane', mod: 'soundingCane', seen: 'owner',
      // The Probe's uses count the Cane's copies (js/combat.js) where the rule's own mod seeded them; else they start here.
      on: { fightStart(s, ctx, side, fx) {
        if (s.mods[side].probe) return;
        fx.gain(side, 'probe', n(s.mods[side], 'soundingCane'));
      } },
    });

    /* ---------- The Medal for Gallantry ---------- */
    defineGrant('gallantryMedal', { type: 'step', origin: 'relic', what: 'the piece that held', banked: true });
    defineRule({
      id: 'gallantryMedal', mod: 'gallantryMedal', seen: 'all',
      on: { attackResolved(s, ctx, side, fx) {
        const a = ctx.attacker, d = ctx.defender;
        if (ctx.side === side || ctx.result !== 'defender' || !a || !d || d.owner !== side || !mover(d)) return;
        if (!(rankOf(d) && rankOf(a) && rankOf(d) < rankOf(a))) return;
        const bank = (memoOf(s, side).bank || []).concat([{ src: 'gallantryMedal', type: 'step', by: d.id, free: true }]);
        fx.memo(side, 'bank', bank);
        return { ids: [d.id], data: { kind: 'heroic', k: n(s.mods[side], 'gallantryMedal') } };
      } },
    });

    /* ---------- The Reaper's Ledger and the Marshal Below ---------- */
    // Horrors (not the Volume) fallen so far: the count a move or action of yours is measured from.
    const fallenFoes = (s, side) => s.pieces.filter(q => q.owner !== side && !q.alive && q.type !== 'banner').length;
    defineGrant('reapersLedger', { type: 'command', origin: 'tactic', what: 'another piece' });
    defineGrant('marshalBelow', { type: 'command', origin: 'rule', what: 'another piece' });
    // The soldiers a Command may go to: any of yours that moves and has not moved this turn.
    // With the two actions (js/grants.js) any mover of yours but the one that set it off: none need be unmoved.
    const commandable = (s, side, not) => s.pieces.filter(q => q.owner === side && mover(q) && q.id !== not && ((Engine.twoActionsOn && Engine.twoActionsOn(s, side)) || (s.movedThisTurn[side] || []).indexOf(q.id) < 0)).map(q => q.id).sort();
    function commands(s, side, fx, src, k, not, ctx) {
      const among = commandable(s, side, not);
      if (!among.length) return 0;
      let given = 0;
      for (let i = 0; i < k; i++) {
        if (Engine.grantBlocked(s, side, src, ctx, false)) break;
        fx.arm(side, { lock: { among }, src, type: 'command', standDown: true, optional: true });
        given++;
      }
      return given;
    }
    function reap(s, ctx, side, fx, by) {
      const m = memoOf(s, side), base = m.reaperBase == null ? 0 : m.reaperBase, now = fallenFoes(s, side);
      fx.memo(side, 'reaperBase', now);
      const out = [];
      // Two at a Stroke: each horror after the first to fall on your turn (m.reaperTurn: the count as your turn began).
      // Until 10 Dec 2026 two had to fall to one move or action, and the bots never saw it (docs/combat-results/BALANCE.md,
      // Tactics that rarely fire).
      const turn = m.reaperTurn == null ? 0 : m.reaperTurn, past = Math.max(0, now - turn) - Math.max(1, base - turn);
      if (now > base && past > 0 && s.mods[side].reapersLedger) {
        const got = commands(s, side, fx, 'reapersLedger', past * n(s.mods[side], 'reapersLedger'), by, ctx);
        if (got) out.push({ rule: 'reapersLedger', ids: by ? [by] : [], data: { kind: 'stroke', n: now - base, past, got } });
      }
      // A kill of this move or action (a horror fallen since it was measured), never one the horrors' own turn made.
      if (now > base && !m.marshalled && s.mods[side].marshalBelow) {
        fx.memo(side, 'marshalled', 1);
        const got = commands(s, side, fx, 'marshalBelow', n(s.mods[side], 'marshalBelow'), by, ctx);
        if (got) out.push({ rule: 'marshalBelow', ids: by ? [by] : [], data: { kind: 'firstKill', got } });
      }
      return out;
    }
    for (const id of ['reapersLedger', 'marshalBelow']) {
      defineRule({
        id, mod: id, seen: 'all',
        on: {
          fightStart(s, ctx, side, fx) { if (memoOf(s, side).reaperBase == null) fx.memo(side, 'reaperBase', fallenFoes(s, side)); },
          // Your turn's count starts where the horrors' turn left it.
          turnBegun(s, ctx, side, fx) { if (id === 'reapersLedger' && ctx.side === side && s.phase === 'battle') fx.memo(side, 'reaperTurn', fallenFoes(s, side)); },
          // Your move or action is measured; the horrors' turn (a horror on your trap) moves the count on unmeasured.
          afterMove(s, ctx, side, fx) {
            if (s.phase !== 'battle') return;
            if (ctx.side !== side) { fx.memo(side, 'reaperBase', fallenFoes(s, side)); return; }
            // One rule reports for both: the first held in rule order.
            if (id === 'marshalBelow' && s.mods[side].reapersLedger) return;
            const out = reap(s, ctx, side, fx, ctx.mover && ctx.mover.id);
            return out.length ? out.map(o => Object.assign({ rule: o.rule }, o)) : undefined;
          },
          acted(s, ctx, side, fx) {
            if (s.phase !== 'battle' || ctx.side !== side) return;
            if (id === 'marshalBelow' && s.mods[side].reapersLedger) return;
            const out = reap(s, ctx, side, fx, null);
            return out.length ? out : undefined;
          },
        },
      });
    }

    /* ---------- The Parley Flag ---------- */
    const parleyTargets = (v, side) => {
      const out = [];
      for (const p of v.pieces) {
        if (p.owner !== side || !p.alive || p.revealed || p.type === 'banner' || p.r < 0 || (p.borrowed && !p.revealed)) continue;
        for (const [dr, dc] of Engine.DIRS) {
          const q = Engine.pieceAt(v, p.r + dr, p.c + dc);
          if (q && q.owner !== side && q.alive && !q.revealed) out.push({ by: p.id, at: q.id, r: q.r, c: q.c });
        }
      }
      return out;
    };
    defineAction({
      id: 'parleyFlag', key: ',', kind: 'free', uses: m => n(m, 'parleyFlag'),
      canUse: (v, side) => battleTurn(v, side) && left(v, side, 'parleyFlag') && parleyTargets(v, side).length > 0,
      targets: parleyTargets,
      apply(s, side, t, fx) {
        const p = byId(s, t && t.by), q = byId(s, t && t.at);
        if (!p || !q || !parleyTargets(s, side).some(x => x.by === p.id && x.at === q.id)) return false;
        fx.reveal(p.id, 'act');
        const answer = Engine.compareWith(s, side, p, q, fx);
        fx.spend(side, 'parleyFlag');
        return { ids: [p.id, q.id], data: { kind: 'parley', answer } };
      },
    });
    defineRule({ id: 'parleyFlag', seen: 'all' });

    /* ---------- The Stack Key ---------- */
    defineAction({
      id: 'stackKey', key: '\'', kind: 'free', uses: m => n(m, 'stackKey'),
      canUse: (v, side) => battleTurn(v, side) && left(v, side, 'stackKey') && !!(Engine.shelvesReady && Engine.shelvesReady(v).length),
      targets: () => [null],
      apply(s, side, t, fx) {
        const changed = Engine.shiftShelves ? Engine.shiftShelves(s, fx, false) : [];
        if (!changed.length) return false;
        fx.spend(side, 'stackKey');
        return { ids: [], data: { kind: 'shelvesShift', changed, key: true } };
      },
    });
    defineRule({ id: 'stackKey', seen: 'all' });

    /* ---------- The Book of Exchanges (lore) ---------- */
    defineGrant('bookExchanges', { type: 'swap', origin: 'lore', what: 'the piece that was revealed', banked: true });
    defineRule({
      id: 'bookExchanges', mod: 'bookExchanges', seen: 'owner', each: 'piece',
      on: { revealed(s, ctx, side, fx) {
        const p = ctx.piece;
        if (!p || p.owner !== side || !mover(p) || s.phase !== 'battle') return;
        const used = memoOf(s, side).exchanges || 0;
        if (used >= n(s.mods[side], 'bookExchanges')) return;
        fx.memo(side, 'exchanges', used + 1);
        fx.memo(side, 'bank', (memoOf(s, side).bank || []).concat([{ src: 'bookExchanges', type: 'swap', by: p.id, at: s.turnCount || 0 }]));
        return { ids: [p.id], data: { kind: 'exchange' } };
      },
      // Shown by the clash it fell in (the reveal comes before the fall): the swap was never its to keep, and the use
      // goes back to the book for the next soldier shown.
      killed(s, ctx, side, fx) {
        const p = ctx.piece;
        if (!p || p.owner !== side) return;
        const bank = memoOf(s, side).bank || [];
        const i = bank.findIndex(x => x.src === 'bookExchanges' && x.by === p.id && x.at === (s.turnCount || 0));
        if (i < 0) return;
        fx.memo(side, 'bank', bank.slice(0, i).concat(bank.slice(i + 1)));
        fx.memo(side, 'exchanges', Math.max(0, (memoOf(s, side).exchanges || 0) - 1));
      } },
    });

    /* ---------- The Lodger's Rent-Book and the Mare's Bridle: what their host's losses earn ---------- */
    // The number of times `step` more of the other side's host has been lost since the count began (memo[key]).
    function hostPulse(s, side, key, step, fx) {
      const k = Math.floor(Engine.armyLoss(s, opponent(side)) / step), was = memoOf(s, side)[key] || 0;
      if (k <= was) return 0;
      fx.memo(side, key, k);
      return k - was;
    }
    for (const [id, mod, key] of [['rentBook', 'rentBook', 'rentLoss'], ['bridle', 'maresBridle', 'bridleLoss']]) {
      const earn = (s, side, fx) => {
        if (s.phase !== 'battle') return;
        const got = hostPulse(s, side, key, 2, fx);
        if (!got) return;
        // Kept uses saturate at Engine.MANY, as every count does (docs/STACKING.md).
        const have = (s.uses && s.uses[side] && s.uses[side][id]) || 0;
        const k = Math.min(got * n(s.mods[side], mod), Math.max(0, Engine.MANY - have));
        if (!k) return;
        fx.gain(side, id, k);
        return { rule: id, ids: [], data: { kind: 'earned', n: k } };
      };
      defineRule({
        id: id + 'Earned', mod, seen: 'owner', each: 'piece',
        on: {
          fightStart(s, ctx, side, fx) { if (memoOf(s, side)[key] == null) fx.memo(side, key, Math.floor(Engine.armyLoss(s, opponent(side)) / 2)); },
          killed(s, ctx, side, fx) { return ctx.piece && ctx.piece.owner !== side ? earn(s, side, fx) : undefined; },
          turnEnd(s, ctx, side, fx) { return earn(s, side, fx); },
        },
      });
    }
    // The Rent-Book: two of their pieces side by side swap squares (as Moving Day swaps yours). Not a move: neither is
    // marked, and every note follows its piece.
    const rentPairs = (v, side) => (Engine.swapPairs ? Engine.swapPairs(v, opponent(side)) : []).filter(([a, b]) => {
      const x = byId(v, a), y = byId(v, b);
      return x && y && x.r >= 0 && y.r >= 0 && !x.piled && !y.piled;
    }).map(([a, b]) => ({ a, b }));
    defineAction({
      id: 'rentBook', key: '/', kind: 'free', mod: 'rentBook', held: m => !!m.rentBook,
      canUse: (v, side) => battleTurn(v, side) && left(v, side, 'rentBook') && rentPairs(v, side).length > 0,
      targets: rentPairs,
      apply(s, side, t, fx) {
        const x = byId(s, t && t.a), y = byId(s, t && t.b);
        if (!x || !y || !rentPairs(s, side).some(q => (q.a === x.id && q.b === y.id) || (q.a === y.id && q.b === x.id))) return false;
        fx.swap(x.id, y.id);
        fx.spend(side, 'rentBook');
        return { ids: [x.id, y.id], data: { kind: 'swap' } };
      },
    });
    defineRule({ id: 'rentBook', seen: 'all' });

    // The Bridle: one horror that has moved, with an open square or one of yours beside it, named for their next move.
    const bridleNow = (s, side) => {
      const B = memoOf(s, opponent(side)).bridle;
      if (!B || B.turn !== s.turnCount || s.turn !== side || ((s.movedThisTurn && s.movedThisTurn[side]) || []).length) return null;
      const q = byId(s, B.id);
      return q && q.alive ? B : null;
    };
    Engine.bridleNow = bridleNow;
    const bridleTargets = (v, side) => {
      const B = memoOf(v, side).bridle;
      if (B && B.turn === v.turnCount) return [];
      return (Engine.puppets ? Engine.puppets(v, opponent(side)) : []).filter(q => q.r >= 0).map(q => q.id);
    };
    defineAction({
      id: 'bridle', key: '\\', kind: 'free', mod: 'maresBridle', held: m => !!m.maresBridle,
      canUse: (v, side) => battleTurn(v, side) && left(v, side, 'bridle') && bridleTargets(v, side).length > 0,
      targets: bridleTargets,
      apply(s, side, id, fx) {
        if (bridleTargets(s, side).indexOf(id) < 0) return false;
        fx.memo(side, 'bridle', { id, turn: s.turnCount });
        fx.spend(side, 'bridle');
        return { ids: [id], data: { kind: 'named' } };
      },
    });
    defineRule({
      id: 'bridleGate', mod: 'bridleGate', seen: 'all',
      gate: (s, p) => { const B = bridleNow(s, p.owner); return !B || B.id === p.id; },
      holdsTurn: (s, side) => !!bridleNow(s, side),
      // If it cannot move, their turn is free of it and it is shown (the Rider's give-way).
      lapse: (s, side) => { const B = bridleNow(s, side); return B ? { reveal: [B.id] } : {}; },
      binds: (s, p) => { const B = bridleNow(s, p.owner); return !!(B && B.id === p.id); },
    });
    defineRule({ id: 'bridle', seen: 'all' });

    /* ---------- The Unpicker's Needle ---------- */
    // Public facts only: a horror marked moved beside a piece of yours they have seen (a trap; any, from the second copy).
    function needled(s, side) {
      const k = copies(s.mods[side], 'needleGate');
      if (!k) return false;
      for (const q of s.pieces) {
        if (q.owner !== side || !q.alive || !q.moved || q.r == null || q.r < 0) continue;
        for (const [dr, dc] of Engine.DIRS) {
          const x = Engine.inBounds(s, q.r + dr, q.c + dc) && Engine.pieceAt(s, q.r + dr, q.c + dc);
          // The face they have seen: its own, or a disguise (the horrors' view shows a disguised piece as what it wears).
          const face = x && x.owner !== side && x.alive ? (x.revealed ? x.type : x.mask || null) : null;
          if (face && (k >= 2 || face === 'mine')) return true;
        }
      }
      return false;
    }
    Engine.needled = needled;
    defineRule({
      id: 'needleGate', mod: 'needleGate', seen: 'all',
      gate: (s, p, move) => !!move.attack || !needled(s, p.owner),
      holdsTurn: (s, side) => needled(s, side),
    });

    /* ---------- The Twice-Told Tale ---------- */
    // Once the side's signature (mods.twiceSig, the run's) has no use left, it is given one more, a copy each a fight.
    defineRule({
      id: 'twiceTold', mod: 'twiceTold', seen: 'owner',
      on: { acted(s, ctx, side, fx) {
        const m = s.mods[side], sig = m && m.twiceSig;
        if (s.phase !== 'battle' || ctx.side !== side || !sig || ctx.action !== sig) return;
        if (((s.uses[side] && s.uses[side][sig]) || 0) > 0) return;
        const told = memoOf(s, side).told || 0;
        if (told >= n(m, 'twiceTold')) return;
        fx.memo(side, 'told', told + 1);
        fx.gain(side, sig, 1);
        return { ids: [], data: { kind: 'told', sig } };
      } },
    });
    Engine.PRIVATE_MEMO.push('told', 'rentLoss', 'bridleLoss');

    /* ---------- The expeditions' variants (docs/ACCESSIONS.md 4) ----------
     * The Hollow Choir (the Order's): every mover of its side that falls (never a piece of this fight only, nor one the
     * Hymn fused away) rises once a fight, face up, on its side's back row as its side's next turn ends; where the rows
     * are full it stays down. The count of its side's turns ended is public (memo choirTurns), and so is the list. */
    const soul = p => (p.unit && p.unit !== 'tome' ? 'u' + p.unit : p.id);
    defineRule({
      id: 'hollowChoir', mod: 'hollowChoir', seen: 'all', each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner !== side || s.phase !== 'battle' || p.temp || !INFO[p.type] || !INFO[p.type].mover || ctx.cause === 'hymn') return;
          const M = memoOf(s, side).choir || {}, k = soul(p);
          if (M[k]) return;
          // Its side's next turn's end: the one after this, if it fell on its own side's turn.
          const at = (memoOf(s, side).choirTurns || 0) + (s.turn === side ? 2 : 1);
          fx.memo(side, 'choir', Object.assign({}, M, { [k]: { id: p.id, at } }));
          return { ids: [p.id], data: { kind: 'choirWaits' } };
        },
        turnEnd(s, ctx, side, fx) {
          if (ctx.side !== side || s.phase !== 'battle') return;
          const T = (memoOf(s, side).choirTurns || 0) + 1, M = Object.assign({}, memoOf(s, side).choir || {});
          fx.memo(side, 'choirTurns', T);
          const ids = [], taken = [];
          for (const k of Object.keys(M)) {
            const e = M[k];
            if (e.done || e.at > T) continue;
            M[k] = Object.assign({}, e, { done: true });
            const p = byId(s, e.id);
            if (!p || p.alive) continue;
            // Its own back row only, the square nearest where it fell: where the row is full, it stays down.
            const at = Engine.backSquareNear(s, side, p.r, p.c, taken);
            if (!at) continue;
            taken.push(at);
            fx.enter(side, e.id, { revealed: true, at });
            ids.push(e.id);
          }
          if (Object.keys(M).length) fx.memo(side, 'choir', M);
          if (ids.length) return { ids, data: { kind: 'choir', n: ids.length } };
        },
      },
    });

    /* Bedlam (the Asylum's): as the fight begins, each hidden mover of its side that may wear a face puts on the face of
     * another kind its army fields, never more faces of a kind than the army holds (Engine.maskRoom: a count that would
     * give the face away), on the fight's own dice. The faces hold when moving (the variant's masksHold) and come off in
     * a fight, as every disguise does; its own side's view is untouched. */
    defineRule({
      id: 'bedlam', mod: 'bedlam', seen: 'owner',
      on: {
        fightStart(s, ctx, side, fx) {
          // Never one going to be shown as this fight starts (Glass Skin, Marked, a face paid): it starts face up.
          const going = fx.pending();
          const list = s.pieces.filter(p => p.owner === side && p.alive && p.r >= 0 && !p.revealed && !p.mask && going.indexOf(p.id) < 0 && mover(p) && Engine.hideable(p) && !Engine.unmaskable(s, p));
          const kinds = Engine.TYPES.filter(t => INFO[t].mover && (s.armies[side][t] || 0) > 0);
          const room = {};
          for (const t of kinds) room[t] = Engine.maskRoom(s, { id: null, owner: side }, t);
          const worn = [];
          for (const p of list) {
            const faces = kinds.filter(t => t !== p.type && room[t] > 0);
            if (!faces.length) continue;
            const t = faces[Math.floor(fx.rand() * faces.length)];
            room[t]--;
            fx.mask(p.id, t);   // a face only on a piece still hidden and bare when it applies
            worn.push(p.id);
          }
          if (worn.length) return { ids: worn, data: { kind: 'bedlam', n: worn.length } };
        },
      },
    });

    Engine.ACCESSIONS = ACC;
    return Engine;
  };
});
