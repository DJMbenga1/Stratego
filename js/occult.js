/* None of Us May Wake: the occult overhaul in a fight (docs/OCCULT_OVERHAUL.md).
 *
 * Rules of the game, with no flag (the owner, 7 Dec 2026: "I want every change to just go straight into the main game
 * without a way to turn it off"). The mutations' printed lines are in js/content.js (MUTATIONS); what moves differently
 * (Phase Flesh, the Long Arm, Stone Bones' rest), what fights differently (Stone Bones in defence, Phase Flesh alone)
 * and what never draws back (Predatory Limbs) are the engine's (js/engine.js, js/rules.js), beside the rules they bend.
 * Here: the mutations that act on a fight's events, each through the grant system (js/grants.js) as every earned
 * action is, and the prices the run charges for them (GRANT_SOURCES[src].price, read by js/run.js).
 *
 * Every mutation is a change of the flesh: a second copy on one soldier adds nothing (C.MUTATIONS' stack, max 1), so
 * each limit here is once a fight or once a turn for the soldier, however many copies the Copying Press makes. */
(function (root, factory) {
  const install = factory();
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.FD.Engine);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return function install(Engine) {
    if (Engine.OCCULT) return Engine;
    const { INFO, defineRule, defineGrant } = Engine;
    const { count, counted, bankOf, blocked } = Engine.REV;
    // A count kept for one soldier follows the soldier (its unit), not the square, as js/expansions.js keeps them.
    const soul = p => (p.unit && p.unit !== 'tome' ? 'u' + p.unit : p.id);
    const pid = (id, p) => id + ':' + soul(p);
    const held = (s, p, id) => !!(p && p.quirks && p.quirks.indexOf(id) >= 0 && Engine.abilityHeld(s, p, id));
    const hiddenFoes = (s, p, side) => Engine.DIRS.map(([dr, dc]) => Engine.pieceAt(s, p.r + dr, p.c + dc))
      .filter(q => q && q.alive && q.owner !== side && !q.revealed);
    const foesBeside = (s, p, side) => Engine.DIRS.map(([dr, dc]) => Engine.pieceAt(s, p.r + dr, p.c + dc))
      .filter(q => q && q.alive && q.owner !== side);

    /* The grants the mutations earn: who may act, the action, and a price in sanity where the mutation names one (paid
     * when the action is taken, never for one declined; the run checks it can be paid before it is offered). */
    defineGrant('predatoryLimbs', { type: 'step', origin: 'mutation', what: 'the soldier with Predatory Limbs' });
    defineGrant('secondArm', { type: 'strike', origin: 'mutation', what: 'the soldier with the Second Arm', price: 2 });
    defineGrant('unblinking', { type: 'recon', origin: 'mutation', what: 'the Unblinking soldier', banked: true, price: 1 });

    defineRule({
      id: 'occultFlesh', always: true, seen: 'all',
      on: {
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover;
          if (ctx.side !== side || !p || !p.alive || p.r < 0 || s.phase !== 'battle') return;
          const won = ctx.attack && (ctx.attackResult === 'attacker' || ctx.attackResult === 'capture');
          if (!won) return;
          // Predatory Limbs: once a turn, after its attack destroys a horror, one square more, no attack.
          if (held(s, p, 'predatoryLimbs') && !(ctx.extra && ctx.extra.src === 'predatoryLimbs') && count(s, side, pid('predatoryLimbs', p)).turn < 1 &&
              !blocked(s, side, 'predatoryLimbs', ctx)) {
            fx.arm(side, { lock: { only: p.id }, oneStep: true, noAttack: true, src: 'predatoryLimbs', type: 'step', standDown: true, optional: true });
            counted(s, side, pid('predatoryLimbs', p), fx);
            return { ids: [p.id], data: { kind: 'predatoryLimbs' } };
          }
          // The Second Arm: once a fight, after it wins an attack, an attack on a horror beside it, for its price (never
          // from an attack the Second Arm itself made). The run offers it only while the price can be paid.
          if (held(s, p, 'secondArm') && !(ctx.extra && ctx.extra.src === 'secondArm') && count(s, side, pid('secondArm', p)).fight < 1 &&
              foesBeside(s, p, side).length && !(Engine.occultPurse && !Engine.occultPurse(s, side, 'secondArm')) && !blocked(s, side, 'secondArm', ctx)) {
            fx.arm(side, { lock: { only: p.id }, oneStep: true, attackOnly: true, src: 'secondArm', type: 'strike', standDown: true, optional: true, price: 2 });
            counted(s, side, pid('secondArm', p), fx);
            return { ids: [p.id], data: { kind: 'secondArm' } };
          }
        },
      },
    });

    /* Second Heart: the first time it falls in a fight it stands up again on its side's back row (as Hollow Return does,
     * and after it: a soldier holding both returns twice). The engine's enter effect keeps it by the piece's id. */
    defineRule({
      id: 'secondHeart', always: true, seen: 'all', depth: 1, each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner !== side || !Engine.secondHeartReturns(s, side, p, ctx.cause)) return;
          if (Engine.hollowOnlyReturns(s, side, p, ctx.cause) || (Engine.drownedRises && Engine.drownedRises(s, side, p, ctx.cause))) return;
          fx.enter(side, p.id, { reserveSource: 'secondHeart', column: p.c });
        },
      },
    });

    /* The Brood Within: the first time its host falls in a fight, a rank 1 of the brood crawls out on an empty square
     * beside where it fell (else anywhere on its side's rows), shown, for that fight only (p.temp, no unit: never a
     * roster soldier, no toll, no rout, never a host itself). The Barracks Door shuts it out, as every fresh piece. */
    defineRule({
      id: 'broodWithin', always: true, seen: 'all', each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner !== side || s.phase !== 'battle' || p.temp || !held(s, p, 'broodWithin') || ctx.cause === 'hymn') return;
          const done = (s.memo[side] && s.memo[side].brood) || {};
          if (done[soul(p)] || (s.mods[side] && s.mods[side].doorThatCloses)) return;
          const r0 = ctx.r != null ? ctx.r : p.r, c0 = ctx.c != null ? ctx.c : p.c;
          const at = Engine.DIRS.map(([dr, dc]) => [r0 + dr, c0 + dc]).concat([[r0, c0]])
            .find(([r, c]) => Engine.inBounds(s, r, c) && !Engine.isLake(s, r, c) && !Engine.pieceAt(s, r, c));
          if (!at && !Engine.entryFree(s, side).length) return;
          const n = Object.keys(done).length;
          const id = (side === 'player' ? 'p' : 'e') + 'brood' + n;
          fx.memo(side, 'brood', Object.assign({}, done, { [soul(p)]: id }));
          fx.enter(side, { type: 'runner', temp: true, id }, at ? { at, revealed: true, past: true } : { revealed: true, past: true });
          return { ids: [id], data: { kind: 'brood', host: p.id } };
        },
      },
    });

    /* The Unblinking: once a turn, when its Recon teaches its side the first thing it knows of a hidden horror, it keeps
     * another Recon, for a different horror, for 1 sanity when it is drawn. A Recon the Unblinking kept never keeps
     * another (no chain of its own), and a horror already pencilled teaches nothing new. */
    const before = Engine.afterRecon;
    Engine.afterRecon = function afterRecon(s, side, p, fx, list, q, fresh) {
      const out = [].concat((before && before(s, side, p, fx, list)) || []);
      if (p && p.alive && held(s, p, 'unblinking') && q && fresh && count(s, side, pid('unblinking', p)).turn < 1 &&
          !(Engine.occultPurse && !Engine.occultPurse(s, side, 'unblinking'))) {
        const kept = (list || bankOf(s, side)).concat([{ src: 'unblinking', type: 'recon', by: p.id, not: q.id, price: 1 }]);
        fx.memo(side, 'bank', kept);
        counted(s, side, pid('unblinking', p), fx);
        out.push({ ids: [p.id], data: { kind: 'unblinking' }, seen: 'owner' });
      }
      return out.length ? out : null;
    };
    // Whether a Recon of `side` on q teaches it the first thing it knows (no pencil mark yet, never seen in the fight).
    Engine.firstLook = (s, side, q) => !!(q && !q.revealed && !((s.facts && s.facts[side] && s.facts[side][q.id]) || []).length);

    /* ---------- Milestone 3: the rest of the catalogue (docs/OCCULT_OVERHAUL.md section 5) ---------- */
    defineGrant('borrowedLimbs', { type: 'step', origin: 'mutation', what: 'the soldier with Borrowed Limbs' });
    defineGrant('echoFlesh', { type: 'recon', origin: 'mutation', what: 'the soldier nearest a fallen Echo Flesh', banked: true });
    defineGrant('emptyFlesh', { type: 'step', origin: 'mutation', what: 'the soldier with Empty Flesh', banked: true });
    defineGrant('theDeathless', { type: 'move', origin: 'mutation', what: 'the risen Deathless soldier', banked: true, price: 3 });
    defineGrant('perfectSpecimen', { type: 'move', origin: 'relic', what: 'a soldier of four mutations or more', banked: true });
    const PRICE = { theDeathless: 3 };
    const mover = q => !!(q && q.type && INFO[q.type] && INFO[q.type].mover);
    const around = (s, r, c) => [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
      .map(([dr, dc]) => Engine.pieceAt(s, r + dr, c + dc)).filter(Boolean);
    // The distinct mutations a soldier holds (the Black Anatomy, the Perfect Specimen, the Joined Flesh read it).
    const mutationsOf = p => {
      const ids = Engine.MUTATION_IDS || [], out = [];
      for (const q of (p && p.quirks) || []) if (ids.indexOf(q) >= 0 && out.indexOf(q) < 0) out.push(q);
      return out.length;
    };
    const memoOf = (s, side) => (s.memo && s.memo[side]) || {};

    /* Borrowed Limbs: once a fight, after its first move that is not an attack (the turn's own move), one square more,
     * no attack; taking it shows the soldier (an act that spends its face: a Lidless one too). */
    defineRule({
      id: 'borrowedLimbs', always: true, seen: 'all',
      on: {
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover;
          if (ctx.side !== side || !p || !p.alive || p.r < 0 || s.phase !== 'battle' || !held(s, p, 'borrowedLimbs')) return;
          if (ctx.extra && ctx.extra.src === 'borrowedLimbs') {
            if (!p.revealed) fx.reveal(p.id, 'act');
            return { ids: [p.id], data: { kind: 'limbsShown' } };
          }
          if (ctx.attack || ctx.extra || count(s, side, pid('borrowedLimbs', p)).fight >= 1 || blocked(s, side, 'borrowedLimbs', ctx)) return;
          fx.arm(side, { lock: { only: p.id }, oneStep: true, noAttack: true, src: 'borrowedLimbs', type: 'step', standDown: true, optional: true });
          counted(s, side, pid('borrowedLimbs', p), fx);
          return { ids: [p.id], data: { kind: 'borrowedLimbs' } };
        },
      },
    });

    /* Borrowed Skin: once a fight, after its attack destroys a horror that moves, it slips out of sight wearing that
     * horror's rank (fx.skin: hidden, and a disguise of the horror's kind; what the horrors learned of it before stays
     * learned, so a pencil mark that the rank contradicts tears the skin at once). The run charges the price when the
     * skin comes off (memo skin, private: the horrors never learn which soldier wears it). */
    defineRule({
      id: 'borrowedSkin', always: true, seen: 'owner',
      on: {
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover, foe = ctx.defenderId && Engine.byId(s, ctx.defenderId);
          if (ctx.side !== side || !p || !p.alive || p.r < 0 || s.phase !== 'battle' || !ctx.attack || ctx.attackResult !== 'attacker') return;
          if (!held(s, p, 'borrowedSkin') || !foe || foe.alive || !mover(foe) || !Engine.hideable(p) || Engine.unmaskable(s, p)) return;
          if (count(s, side, pid('borrowedSkin', p)).fight >= 1) return;
          fx.skin(p.id, foe.type);
          fx.memo(side, 'wornSkin', Object.assign({}, memoOf(s, side).wornSkin, { [p.id]: foe.type }));
          counted(s, side, pid('borrowedSkin', p), fx);
          return { ids: [p.id], data: { kind: 'skin', face: foe.type } };
        },
      },
    });
    Engine.PRIVATE_MEMO.push('wornSkin');   // never 'skin': the Skin for Skin ordeal's ranks are public

    /* Echo Flesh: the first time it falls in a fight, it compares itself, as a probe does, with each hidden horror around
     * it (the eight squares about where it fell), and the nearest soldier of yours within two squares keeps a Recon. */
    defineRule({
      id: 'echoFlesh', always: true, seen: 'all', each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner !== side || s.phase !== 'battle' || p.temp || !held(s, p, 'echoFlesh') || ctx.cause === 'hymn') return;
          const done = memoOf(s, side).echo || {};
          if (done[soul(p)]) return;
          fx.memo(side, 'echo', Object.assign({}, done, { [soul(p)]: 1 }));
          const r0 = ctx.r != null ? ctx.r : p.r, c0 = ctx.c != null ? ctx.c : p.c;
          const ids = [];
          for (const q of around(s, r0, c0)) {
            if (!q.alive || q.owner === side || q.revealed) continue;
            Engine.compareWith(s, side, p, q, fx);
            ids.push(q.id);
          }
          const near = s.pieces.filter(q => q.alive && q.owner === side && q.id !== p.id && q.r >= 0 && mover(q) && Math.abs(q.r - r0) + Math.abs(q.c - c0) <= 2)
            .sort((a, b) => (Math.abs(a.r - r0) + Math.abs(a.c - c0)) - (Math.abs(b.r - r0) + Math.abs(b.c - c0)) || (a.id < b.id ? -1 : 1))[0];
          if (near) fx.memo(side, 'bank', bankOf(s, side).concat([{ src: 'echoFlesh', type: 'recon', by: near.id }]));
          return { ids: ids.concat(near ? [near.id] : []), data: { kind: 'echo', heard: ids.length, kept: near ? near.id : null } };
        },
      },
    });

    /* The Unseen Mouth: it starts face up (as Pale Hunger does: Lidless never hides it), and once a fight, when its
     * attack destroys a horror of rank 5 or higher that its side had identified, the run returns its sanity. */
    defineRule({
      id: 'unseenMouth', always: true, seen: 'all',
      on: {
        fightStart(s, ctx, side, fx) {
          const who = s.pieces.filter(p => p.alive && p.owner === side && p.r >= 0 && !p.revealed && held(s, p, 'unseenMouth'));
          if (!who.length) return;
          for (const p of who) fx.reveal(p.id, 'paleHunger');
          return { ids: who.map(p => p.id), data: { kind: 'mouthShown' } };
        },
        attackResolved(s, ctx, side, fx) {
          const p = ctx.attacker, foe = ctx.defender;
          if (ctx.side !== side || !p || p.owner !== side || ctx.result !== 'attacker' || !foe || !mover(foe) || INFO[foe.type].rank < 5) return;
          if (!held(s, p, 'unseenMouth') || count(s, side, pid('unseenMouth', p)).fight >= 1) return;
          // Known before the blow: shown, or narrowed to one kind by its side's marks (the attack itself shows it after).
          const marks = (s.facts && s.facts[side] && s.facts[side][foe.id]) || [];
          const known = ctx.defWasRevealed || Engine.TYPES.filter(t => marks.indexOf(t) < 0).length === 1;
          if (!known) return;
          counted(s, side, pid('unseenMouth', p), fx);
          return { ids: [p.id, foe.id], data: { kind: 'mouth' } };
        },
      },
    });

    /* Empty Flesh: never a disguise (noMask); once a fight, when the horrors (on their turn) or the house (an Eye, a
     * twist, the tide) show it, it keeps a free step for this turn of yours or the next (b.until: the last of its side's
     * turns it lasts, read by bankOf). */
    defineRule({
      id: 'emptyFlesh', always: true, seen: 'all', each: 'piece',
      noMask: (s, p) => held(s, p, 'emptyFlesh'),
      on: {
        revealed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner !== side || !p.alive || p.r < 0 || s.phase !== 'battle' || !held(s, p, 'emptyFlesh')) return;
          if (!(s.turn !== side || ['eye', 'twist', 'tide'].indexOf(ctx.cause) >= 0) || ['start', 'paleHunger'].indexOf(ctx.cause) >= 0) return;
          if (count(s, side, pid('emptyFlesh', p)).fight >= 1) return;
          const until = ((s.moves && s.moves[side]) || 0) + (s.turn === side ? 1 : 0);
          fx.memo(side, 'bank', bankOf(s, side).concat([{ src: 'emptyFlesh', type: 'step', by: p.id, free: true, until }]));
          counted(s, side, pid('emptyFlesh', p), fx);
          return { ids: [p.id], data: { kind: 'emptyFlesh' } };
        },
      },
    });

    /* The Deathless: once a fight, when a rule of its side stands it up again (Second Heart, Hollow Return, the Drowned,
     * a raising rite, Conscription: the engine's 'entered', a piece returning by its id), it keeps a move that may attack,
     * for 3 sanity when it is drawn (only while the run can pay it: Engine.occultPurse). It never rises by itself. */
    defineRule({
      id: 'theDeathless', always: true, seen: 'all', each: 'piece',
      on: {
        entered(s, ctx, side, fx) {
          const p = ctx.piece;
          if (s.phase !== 'battle' || !p || p.owner !== side || !p.alive || !held(s, p, 'theDeathless')) return;
          if (count(s, side, pid('theDeathless', p)).fight >= 1 || (Engine.occultPurse && !Engine.occultPurse(s, side, 'theDeathless'))) return;
          fx.memo(side, 'bank', bankOf(s, side).concat([{ src: 'theDeathless', type: 'move', by: p.id, price: PRICE.theDeathless }]));
          counted(s, side, pid('theDeathless', p), fx);
          return { ids: [p.id], data: { kind: 'theDeathless' } };
        },
      },
    });

    /* The Hollow Carapace: the engine's attack (js/engine.js) asks Engine.carapaceHolds before a trap destroys the
     * attacker; it survives where it stood, once a fight, both shown and the trap standing. Not a draw-back: Gills and
     * Predatory Limbs, which never draw back, still survive by it. Its lower attack is the engine's growth. */
    defineRule({ id: 'hollowCarapace', quirk: 'hollowCarapace', seen: 'all' });
    Engine.GRANT_HOOKS.carapaceHolds = (s, p) => !!(p && held(s, p, 'hollowCarapace') && !((memoOf(s, p.owner).carapace || {})[soul(p)]));
    Engine.GRANT_HOOKS.carapaceSpent = (s, p) => {
      if (!s.memo[p.owner]) s.memo[p.owner] = {};
      s.memo[p.owner].carapace = Object.assign({}, s.memo[p.owner].carapace, { [soul(p)]: 1 });
    };

    /* The Black Anatomy (a relic): a soldier attacks one rank higher a copy for every two distinct mutations it holds. */
    defineRule({
      id: 'blackAnatomy', seen: 'all',
      growth(s, p, foe, offense, mods) { return offense ? Math.floor(mutationsOf(p) / 2) * Engine.copies(mods, 'blackAnatomy') : 0; },
    });
    /* The Perfect Specimen (a relic): as a fight starts, each soldier of four distinct mutations or more keeps a move,
     * no attack, a copy (a Rooted soldier never takes it; a resting Stone Bones waits). */
    defineRule({
      id: 'perfectSpecimen', seen: 'all',
      on: {
        fightStart(s, ctx, side, fx) {
          const k = Engine.copies(s.mods[side], 'perfectSpecimen');
          const who = s.pieces.filter(p => p.alive && p.owner === side && p.r >= 0 && mover(p) && mutationsOf(p) >= 4);
          if (!k || !who.length) return;
          const add = [];
          // A counted entry, one a soldier (the copies may run to Engine.MANY).
          for (const p of who) add.push(Object.assign({ src: 'perfectSpecimen', type: 'move', by: p.id, noAttack: true }, k > 1 ? { n: k } : {}));
          fx.memo(side, 'bank', bankOf(s, side).concat(add));
          return { ids: who.map(p => p.id), data: { kind: 'specimen', n: Math.min(Engine.MANY, who.length * k) } };
        },
      },
    });
    /* ---------- The Register's new flesh (docs/ACCESSIONS.md, docs/UNLOCKS_AUDIT.md 5.6) ----------
     * The Taken Mantle and the Mirrored Flesh mark the soldier for the fight (combatMark, public once the clash has shown
     * it; the engine's growth reads it, js/engine.js); the Glass Skin and the Many Mouths act on a clash's end. A copy
     * past the first adds nothing (one change of the flesh). */
    const rankOf = q => (q && INFO[q.type] && INFO[q.type].rank) || 0;
    // A soldier's rank as the Mantle left it (never lower than its own).
    const wornRank = p => Math.max(rankOf(p), (p.combatMark && p.combatMark.mantle) || 0);
    defineRule({
      id: 'takenMantle', always: true, seen: 'all',
      on: {
        attackResolved(s, ctx, side, fx) {
          const p = ctx.attacker, foe = ctx.defender;
          if (ctx.side !== side || !p || p.owner !== side || !foe || s.phase !== 'battle') return;
          const out = [];
          // The Mirrored Flesh: its first clash with a horror that moves is fought (whatever came of it); one rank lower after.
          if (held(s, p, 'mirroredFlesh') && mover(foe) && !(p.combatMark && p.combatMark.mirror)) {
            fx.combatMark(p.id, { mirror: 1 });
            out.push({ rule: 'mirroredFlesh', ids: [p.id, foe.id], data: { kind: 'mirror', turned: 8 - rankOf(p) } });
          }
          if (ctx.result === 'attacker' && held(s, p, 'takenMantle') && mover(foe) && rankOf(foe) > wornRank(p)) {
            fx.combatMark(p.id, { mantle: rankOf(foe) });
            out.push({ ids: [p.id, foe.id], data: { kind: 'mantle', rank: rankOf(foe) } });
          }
          return out;
        },
      },
    });
    defineRule({ id: 'mirroredFlesh', quirk: 'mirroredFlesh', seen: 'all' });

    /* The Glass Skin: it starts every fight face up (as Pale Hunger: a Lidless one too); when it beats a horror that moves,
     * attacking or defending, every hidden horror of that rank beside where it stands is shown. */
    defineRule({
      id: 'glassSkin', always: true, seen: 'all',
      on: {
        fightStart(s, ctx, side, fx) {
          const who = s.pieces.filter(p => p.alive && p.owner === side && p.r >= 0 && !p.revealed && held(s, p, 'glassSkin'));
          if (!who.length) return;
          for (const p of who) fx.reveal(p.id, 'paleHunger');
          return { ids: who.map(p => p.id), data: { kind: 'glassShown' } };
        },
        afterMove(s, ctx, side, fx) {
          if (!ctx.attack || s.phase !== 'battle') return;
          let p, beaten;
          if (ctx.side === side && ctx.attackResult === 'attacker') { p = ctx.mover; beaten = ctx.defeated; }
          else if (ctx.side !== side && ctx.attackResult === 'defender') { p = ctx.defenderId && Engine.byId(s, ctx.defenderId); beaten = ctx.mover && ctx.mover.type; }
          if (!p || p.owner !== side || !p.alive || p.r < 0 || !held(s, p, 'glassSkin') || !beaten || !INFO[beaten] || !INFO[beaten].mover) return;
          const r = INFO[beaten].rank;
          const shown = hiddenFoes(s, p, side).filter(q => mover(q) && rankOf(q) === r);
          if (!shown.length) return;
          for (const q of shown) fx.reveal(q.id, 'rule');
          return { ids: [p.id].concat(shown.map(q => q.id)), data: { kind: 'glass', rank: r, n: shown.length } };
        },
      },
    });

    /* The Many Mouths: when its attack wins, the highest shown horror beside it that moves and has a lower rank than its
     * own (the Mantle's, if it took one) falls too, by its hand (a tie of ranks: the first in reading order). It never
     * draws back (js/rules.js, js/engine.js). */
    defineRule({
      id: 'manyMouths', always: true, seen: 'all',
      on: {
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover;
          if (ctx.side !== side || !ctx.attack || ctx.attackResult !== 'attacker' || !p || !p.alive || p.r < 0 || s.phase !== 'battle' || !held(s, p, 'manyMouths')) return;
          const mine = wornRank(p);
          const prey = foesBeside(s, p, side).filter(q => q.revealed && !q.mask && mover(q) && rankOf(q) < mine)
            .sort((a, b) => rankOf(b) - rankOf(a) || a.r - b.r || a.c - b.c)[0];
          if (!prey) return;
          fx.slay(prey.id, p.id, 'manyMouths');
          return { ids: [p.id, prey.id], data: { kind: 'mouths', type: prey.type } };
        },
      },
    });

    Engine.mutationsOf = Engine.GRANT_HOOKS.mutationsOf = mutationsOf;

    Engine.OCCULT = { held, hiddenFoes };
    return Engine;
  };
});
