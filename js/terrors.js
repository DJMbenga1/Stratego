/* None of Us May Wake: the Terrors in the fight (docs/TERRORS.md 15; the owner, 8 Dec 2026).
 *
 * Rules of the game, with no flag: each holds only in a descent set out at its Terror (Run.hasTerror), and the run
 * switches it on for the horrors' side as the fight begins. What a Terror does outside the fight (the Tithe at the
 * stair, They Remember's Old Habits, the Vault Keeps Both's second master) is in js/run.js.
 *
 * Here:
 * - The Press (Terror 1): the horrors' strongest piece fights with Relentless in every fight; in an elite or master
 *   fight their two strongest do (Engine.terrorPress, after the horrors' grants).
 * - The Unquiet Host (Terror 4): the first horror to fall in a fight rises again, face down, on their back row (the
 *   first two from Floor IV). mods.enemy.terror_unquiet is how many may rise. A fallen horror waits until the move
 *   that felled it has ended, then stands up by its id (Engine's enterPiece: forgotten, then a fresh body); what the
 *   player knew of it stays in the player's notes, since it was seen to fall. */
(function (root, factory) {
  const install = factory();
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.FD.Engine);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return function install(Engine) {
    if (Engine.TERRORS) return Engine;
    const { INFO, defineRule } = Engine;
    const mover = p => !!(p && INFO[p.type] && INFO[p.type].mover);
    const rankOf = p => (INFO[p.type] && INFO[p.type].rank) || 0;
    const memoOf = (s, side, key) => (s.memo && s.memo[side] && s.memo[side][key]) || null;

    /* The Press (Terror 1). kind: the fight's ('fight', 'elite', 'boss'). The horrors' grants (js/expansions.js) give
     * an elite's or master's strongest Relentless already; the Press gives it to the next as well, and in an ordinary
     * fight to the strongest. Returns the ids given it. */
    Engine.terrorPress = (g, kind) => {
      const m = g.mods.enemy;
      m.xf_grants = 1; m.xf_relentless = 1;
      const top = g.pieces.filter(p => p.owner === 'enemy' && p.alive && p.type !== 'banner' && mover(p))
        .sort((a, b) => rankOf(b) - rankOf(a) || (a.id < b.id ? -1 : 1));
      const n = kind === 'elite' || kind === 'boss' ? 2 : 1, out = [];
      for (const p of top.slice(0, n)) {
        if ((p.quirks || []).indexOf('relentless') >= 0) continue;
        p.quirks = (p.quirks || []).concat(['relentless']);
        out.push(p.id);
      }
      return out;
    };

    /* The Unquiet Host (Terror 4). memo.unquiet = { n: risen so far, wait: [ids fallen, to rise] }, public. */
    defineRule({
      id: 'unquiet', mod: 'terror_unquiet', seen: 'all', depth: 1, each: 'piece',
      on: {
        killed(s, ctx, side) {
          const p = ctx.piece, cap = (s.mods[side] && s.mods[side].terror_unquiet) | 0;
          if (!p || p.owner !== side || !mover(p) || p.temp || s.phase !== 'battle') return;
          if (s.turned && s.turned.ids && s.turned.ids[p.id]) return;   // one of yours the host turned (Turncoats) stays down
          const m = memoOf(s, side, 'unquiet') || { n: 0, wait: [] };
          if (m.n + m.wait.length >= cap || m.wait.indexOf(p.id) >= 0) return;
          (s.memo[side] = s.memo[side] || {}).unquiet = { n: m.n, wait: m.wait.concat([p.id]) };
        },
        afterMove(s, ctx, side, fx) {
          const m = memoOf(s, side, 'unquiet');
          if (!m || !m.wait.length || s.phase !== 'battle') return;
          // Each rises on a free square of their back row (as printed), nearest the column it fell in; one with no
          // room there waits for a later move. Only what rose is told, and only it spends the rising.
          const ids = [], taken = [], wait = [], types = {};
          let n = m.n;
          for (const id of m.wait) {
            const p = Engine.byId(s, id);
            if (!p || p.alive) { n++; continue; }   // up already by another rule: its rising is spent
            const at = Engine.backSquareNear(s, side, 0, Number.isInteger(p.c) && p.c >= 0 ? p.c : (s.cols - 1) / 2, taken);
            if (!at) { wait.push(id); continue; }
            taken.push(at); ids.push(id); n++;
            types[id] = p.type;
            fx.enter(side, id, { at });
            fx.learn(Engine.opponent(side), id, Engine.TYPES.filter(t => t !== types[id]), 'unquiet');
          }
          fx.memo(side, 'unquiet', { n, wait });
          if (ids.length) return { ids, data: { kind: 'risen', types: ids.map(id => types[id]) } };
        },
      },
    });

    Engine.TERRORS = true;
    return Engine;
  };
});
