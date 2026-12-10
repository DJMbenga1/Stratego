/* None of Us May Wake: the minds and the pacts in the fight (the occult overhaul, Milestone 5; docs/OCCULT_OVERHAUL.md
 * section 7).
 *
 * Rules of the game, with no flag. A state of mind is read live from the player's purse as the fight sees it (s.sanity,
 * kept by the run: Engine.mindLucid, Engine.mindShaken), so each rule below checks it as the attack is fought or as the
 * move ends, never from a mark set earlier: healing and spending again cannot refresh what was spent (each rule's
 * once-a-fight count is in memo). The horrors have no purse: every mind rule is the player's side's alone.
 *
 * Here: the Hollow Throne (a pact) and the Broken Seal, the Unquiet Champion and the Ordered Mind (relics) as ranks. What the run does as a fight begins or ends (the Borrowed Regiment, the Dark Assembly,
 * the Circle Below, the Clear Flame, the Whispering Dark, the Debt of Blood, the Last Thought) is in js/run.js. */
(function (root, factory) {
  const install = factory();
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.FD.Engine);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return function install(Engine) {
    if (Engine.MINDS) return Engine;
    const { INFO, defineRule, defineGrant } = Engine;
    // What the minds and the pacts keep, in the grant registry (js/grants.js): its kind and who may take it.
    for (const [src, type, origin, what] of [
      ['orderedMind', 'act', 'relic', 'a piece beside the officer'], ['clearFlame', 'recon', 'lore', 'a 2 of yours'],
      ['circleBelow', 'step', 'pact', 'your trap nearest the horrors'], ['whisperingDark', 'move', 'relic', 'a piece with a mutation'],
    ]) if (defineGrant && !Engine.GRANT_SOURCES[src]) defineGrant(src, { type, origin, what, banked: true });
    const mover = p => !!(p && INFO[p.type] && INFO[p.type].mover);
    const mutations = p => (Engine.mutationsOf ? Engine.mutationsOf(p) : 0);
    // An officer by its printed rank (4 and higher): the type it fights as in a guess, its own otherwise.
    const officer = (p, type) => ((INFO[type || p.type] || {}).rank || 0) >= 4;
    const memoOf = (s, side) => (s.memo && s.memo[side]) || {};

    // The Hollow Throne (a pact; mods.hollowThrone, its copies): a mutated officer fights a rank higher a copy, in attack
    // and defence.
    defineRule({
      id: 'hollowThrone', seen: 'all',
      growth: (s, p, foe, offense, mods, type) => (mover(p) && officer(p, type) && mutations(p) > 0 ? Engine.copies(mods, 'hollowThrone') : 0),
    });
    // The Broken Seal (a relic): while Shaken or Broken, a mutated soldier attacks a rank higher a copy.
    defineRule({
      id: 'brokenSeal', seen: 'all',
      growth: (s, p, foe, offense, mods) => (offense && p.owner === 'player' && mover(p) && mutations(p) > 0 && Engine.mindShaken(s) ? Engine.copies(mods, 'brokenSeal') : 0),
    });
    // The Unquiet Champion (a relic): while Shaken or Broken, a soldier of three mutations or more defends two ranks
    // higher a copy.
    defineRule({
      id: 'unquietChampion', seen: 'all',
      growth: (s, p, foe, offense, mods) => (!offense && p.owner === 'player' && mover(p) && mutations(p) >= 3 && Engine.mindShaken(s) ? 2 * Engine.copies(mods, 'unquietChampion') : 0),
    });
    // The Ordered Mind (a relic; the relic audit's rework): while Lucid, an officer of yours (4 or higher) fights a rank
    // higher a copy, in attack and defence. (Its kept action went with the audit: a tactic's work. The grant source stays
    // registered above, so a save that kept one may still draw it.)
    defineRule({
      id: 'orderedMind', seen: 'all',
      growth: (s, p, foe, offense, mods, type) => (p.owner === 'player' && mover(p) && officer(p, type) && Engine.mindLucid(s) ? Engine.copies(mods, 'orderedMind') : 0),
    });

    Engine.MINDS = true;
    return Engine;
  };
});
