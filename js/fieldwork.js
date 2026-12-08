/* None of Us May Wake: the expeditions' fieldwork (docs/EXPEDITION_AUDIT.md section 4), the fight's side.
 *
 * Rules of the game, with no flag (the owner, 7 Dec 2026: no experimental rules). Each belongs to one expedition, as its
 * doctrine, its track or a relic only it is dealt; the horrors never hold any of it.
 *
 * Here: the Dig's artefacts (the Smoked Mirror, the Miner's Lamp, the Lead Curse Tablet), relics drawn only from its
 * buried finds (js/run.js artefactFor). What the run does with them (their sanity, the finds, the dig site) is in
 * js/run.js. The Kennel's Scent, its doctrine, is the last. The Grand Army's morale, diagonal support and Volley are with
 * its other rules (js/rules.js, js/engine.js, js/expansions.js); the Watch's strongroom is in js/engine.js. */
(function (root, factory) {
  const install = factory();
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.FD.Engine);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return function install(Engine) {
    if (Engine.FIELDWORK) return Engine;
    const { INFO, defineRule, defineAction, opponent, byId, copies } = Engine;
    const mover = p => !!(p && INFO[p.type] && INFO[p.type].mover);
    const memoOf = (s, side) => (s.memo && s.memo[side]) || {};
    const battleTurn = (v, side) => v.phase === 'battle' && v.turn === side;
    const FIELDWORK = {};

    /* ---------- The Dig's artefacts ----------
     * The Smoked Mirror (key Y): for no move or action and its sanity (js/run.js ARTEFACT_PRICE), you learn which row the
     * horrors' Volume stands on (then there is nothing more for it to show): a count of one among the horrors on that row (fx.zone), so the pencil marks
     * keep every one of them a possible Volume and never more. The row is yours alone (seen: 'owner'); that you looked is
     * public (the memo). */
    defineAction({
      id: 'smokedMirror', key: 'Y', kind: 'free', held: m => !!m.smokedMirror,
      canUse: (v, side) => battleTurn(v, side) && !!v.mods[side].smokedMirror && !memoOf(v, side).smokedMirror &&
        !!(v.armies && v.armies[opponent(side)] && v.armies[opponent(side)].banner),
      targets: () => [null],
      apply(s, side, t, fx) {
        const vol = s.pieces.find(q => q.owner !== side && q.alive && q.type === 'banner');
        if (!vol) return false;
        const ids = s.pieces.filter(q => q.owner !== side && q.alive && q.r === vol.r).map(q => q.id);
        fx.memo(side, 'smokedMirror', 1);
        fx.zone(side, ids, 'banner', 1);
        return { rule: 'smokedMirror', ids: [], data: { kind: 'mirror', row: vol.r, n: ids.length } };
      },
    });
    defineRule({ id: 'smokedMirror', seen: 'owner' });

    /* The Miner's Lamp (key U): for no move or action, a soldier of yours lifts a lamp and is shown: it pays with its own
     * face, its price each time (no count: a lamp for every soldier you will show). For the rest of the fight a piece of
     * either side that ends a move within reach of a lit lamp, counted in steps (|dr| + |dc|), is shown: two steps, one
     * more for each copy past the first. A lamp goes out with its bearer. Where the lamps hang is public (the memo), for
     * both sides and the board to see. */
    const lampReach = m => 1 + Math.min(Engine.MANY, copies(m, 'minersLamp'));
    FIELDWORK.lampReach = lampReach;
    const bearers = (s, side) => (memoOf(s, side).minersLamp && memoOf(s, side).minersLamp.bearers) || [];
    function litBy(s, side, r, c) {
      const reach = lampReach(s.mods[side]);
      return bearers(s, side).map(id => byId(s, id)).filter(b => b && b.alive && Math.abs(b.r - r) + Math.abs(b.c - c) <= reach);
    }
    Engine.lampLit = (s, side, r, c) => litBy(s, side, r, c).length > 0;
    Engine.lampBearers = (s, side) => bearers(s, side).filter(id => { const b = byId(s, id); return b && b.alive; });
    const lampFree = (v, side) => v.pieces.filter(q => q.owner === side && q.alive && mover(q) && bearers(v, side).indexOf(q.id) < 0).map(q => q.id).sort();
    defineAction({
      id: 'minersLamp', key: 'U', kind: 'free', held: m => !!m.minersLamp,
      canUse: (v, side) => battleTurn(v, side) && !!v.mods[side].minersLamp && lampFree(v, side).length > 0,
      targets: lampFree,
      apply(s, side, id, fx) {
        const p = byId(s, id);
        if (!p || !p.alive || p.owner !== side) return false;
        fx.reveal(id, 'act');
        fx.memo(side, 'minersLamp', { bearers: bearers(s, side).concat([id]) });
        return { rule: 'minersLamp', ids: [id], data: { kind: 'lamp' } };
      },
    });
    defineRule({
      id: 'minersLamp', mod: 'minersLamp', seen: 'all',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (s.phase !== 'battle' || !p || !p.alive || p.revealed) return;
        const lit = litBy(s, side, p.r, p.c).filter(b => b.id !== p.id);
        if (!lit.length) return;
        fx.reveal(p.id, 'lamp');
        return { ids: [p.id, lit[0].id], data: { kind: 'lit' } };
      } },
    });

    /* The Lead Curse Tablet (key Q): for no move or action and its sanity, each time (no count), curse a horror, hidden or
     * shown: it fights one rank lower for the rest of the fight, one more for each copy past the first (combatMark.curse,
     * read by fightPair's marks, so the clash, the odds on screen and the horrors' search agree). A curse on a trap or
     * the Volume changes nothing (a mark counts only between movers). A horror may be cursed again. */
    defineAction({
      id: 'curseTablet', key: 'Q', kind: 'free', held: m => !!m.curseTablet,
      canUse: (v, side) => battleTurn(v, side) && !!v.mods[side].curseTablet && v.pieces.some(q => q.owner !== side && q.alive),
      targets: (v, side) => v.pieces.filter(q => q.owner !== side && q.alive).map(q => q.id).sort(),
      apply(s, side, id, fx) {
        const q = byId(s, id);
        if (!q || !q.alive || q.owner === side) return false;
        const k = Math.min(Engine.MANY, copies(s.mods[side], 'curseTablet'));
        fx.combatMark(id, { curse: Math.max(-Engine.MANY, ((q.combatMark && q.combatMark.curse) || 0) - k) });
        return { rule: 'curseTablet', ids: [id], data: { kind: 'curse', k } };
      },
    });
    defineRule({ id: 'curseTablet', seen: 'all', mark: { key: 'curse', when: 'any' } });
    // The curse tells nothing of the horror: every view carries it, hidden or shown (js/engine.js publicMarks).
    if (Engine.PUBLIC_MARKS.indexOf('curse') < 0) Engine.PUBLIC_MARKS.push('curse');

    /* ---------- The Kennel's Scent (its doctrine) ----------
     * As the fight begins, each dog (the side's pack: mods.pack) on its front row noses across the middle: for its file,
     * you learn how many traps stand among the horrors set up in that file (fx.zone, a count over those pieces, so the
     * pencil marks keep each of them a possible trap and never more). Printed limits: the dogs on the front row, their
     * files, once a fight. Yours alone (seen: 'owner'). */
    defineRule({
      id: 'scent', mod: 'scent', seen: 'owner',
      on: { fightStart(s, ctx, side, fx) {
        const m = s.mods[side] || {}, pack = m.pack || [];
        const front = Engine.frontRow(s, side), foe = opponent(side);
        const [a, b] = Engine.zoneRows(s, foe);
        const dogs = s.pieces.filter(q => q.owner === side && q.alive && q.r === front && pack.indexOf(q.type) >= 0);
        const files = [...new Set(dogs.map(q => q.c))].sort((x, y) => x - y);
        const out = [];
        for (const c of files) {
          const ids = s.pieces.filter(q => q.owner === foe && q.alive && q.c === c && q.r >= a && q.r <= b).map(q => q.id);
          if (!ids.length) continue;
          const n = ids.filter(id => byId(s, id).type === 'mine').length;
          fx.zone(side, ids, 'mine', n);
          out.push({ c, n, k: ids.length });
        }
        if (out.length) return { ids: dogs.filter(q => out.some(f => f.c === q.c)).map(q => q.id), data: { files: out } };
      } },
    });

    Engine.FIELDWORK = FIELDWORK;
    return Engine;
  };
});
