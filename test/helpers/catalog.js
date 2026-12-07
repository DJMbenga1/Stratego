'use strict';
/* Shared helpers for the revised relic catalog's tests (docs/RELIC_CATALOG.md): a built position on the 6x6 skirmish
 * board (lakes at (2,1) (3,1) (2,4) (3,4)), a move, the firings of one rule, and a clash read through a probe rule. */
const Engine = require('../../js/engine.js');

function hand(player, enemy, mods) {
  const s = Engine.createGame('skirmish');
  s.pieces = [];
  const mk = (id, owner, [type, r, c, extra]) => Object.assign({ id, owner, type, r, c, alive: true, revealed: true, seen: 'fight', mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null }, extra || {});
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  s.phase = 'battle';
  s.turn = 'player';
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces.filter(q => q.owner === side)) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  if (mods) {
    if (mods.player) Object.assign(s.mods.player, mods.player);
    if (mods.enemy) Object.assign(s.mods.enemy, mods.enemy);
  }
  Engine.fillUses(s);
  return s;
}
const hidden = { revealed: false, seen: null };
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
// A move on the player's turn, with the turn's bookkeeping cleared first (a test plays many in a row).
const mine = (s, id, r, c) => { s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = []; return go(s, id, r, c); };
const fired = (ev, rule) => (ev.fired || []).filter(e => e.rule === rule);
const CLASHES = [];
if (!Engine.RULES.__clashProbe) Engine.defineRule({ id: '__clashProbe', mod: '__clashProbe', on: { attackResolved(s, ctx, side) { if (side === 'player') CLASHES.push(ctx.clash); } } });
function clash(att, def, mods, quirks, defExtra) {
  CLASHES.length = 0;
  const s = hand([[att, 4, 2, { quirks: quirks || [] }], ['banner', 5, 5]], [[def, 3, 2, defExtra], ['banner', 0, 0]], { player: Object.assign({ __clashProbe: 1 }, mods || {}) });
  const ev = go(s, 'p0', 3, 2);
  return { s, ev, k: CLASHES[0], result: ev.attack.result };
}
// An event of the game's own (fightStart, deploy and the like), fired by hand.
function fireOn(s, event, ctx) {
  const ev = { fired: [], reveals: [], notes: [] };
  Engine.withEvent(s, ev, () => Engine.fire(s, event, ctx || { side: 'player' }));
  return ev;
}
module.exports = { Engine, hand, hidden, go, mine, fired, clash, fireOn };
