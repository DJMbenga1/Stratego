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

    Engine.OCCULT = { held, hiddenFoes };
    return Engine;
  };
});
