/* None of Us May Wake: the flagged revisions of the action economy (docs/ACTION_ECONOMY.md section 3).
 *
 * Each revision here changes one relic so that its power comes as an extra action instead of (or beside) a rank, and
 * is switched by a flag of its own (Engine.defineFlag; a side mod `xf_<id>`, set from run.flags). Without its flag a
 * relic plays exactly as before: the old rule reads the flag and stands aside only when it is on.
 *
 * The bank. A grant earned when it cannot be taken at once (on the other side's turn, or for a soldier that must wait)
 * is banked: s.memo[side].bank, a list of { src, type, by, lock, restrictions } the owner alone sees (js/engine.js
 * viewFor). Draw (J) arms one of them on the owner's turn; a banked grant lasts the fight, or until its soldier falls.
 *
 * Counting. Every revision counts its own uses in s.memo[side].rev[id] ({ fight, turn, key }): per fight and per turn
 * limits that copies raise (docs/STACKING.md), separate from the turn's ceiling of grants (js/grants.js). */
(function (root, factory) {
  const install = factory();
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.FD.Engine);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return function install(Engine) {
    if (Engine.REVISIONS) return Engine;
    const { INFO, defineRule, defineAction, defineFlag, defineGrant, opponent } = Engine;
    const C = (m, k) => Engine.copies(m, k);
    const on = (s, side, id, mod) => Engine.flagOn(s, side, id) && !!(s.mods[side] && s.mods[side][mod]);
    const turnKey = (s, side) => (s.moves && s.moves[side]) || 0;
    const myTurn = (v, side) => v.phase === 'battle' && v.turn === side;
    const mine = (v, side) => v.pieces.filter(p => p.owner === side && p.alive);
    const mover = p => !!(p && p.alive && !p.piled && INFO[p.type] && INFO[p.type].mover);
    const dist = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c);
    const beside = (s, at, side) => Engine.DIRS.map(([dr, dc]) => Engine.pieceAt(s, at.r + dr, at.c + dc)).filter(q => q && q.owner === side && q.alive);
    // A move made while the slot is taken, or under another extra move, is refused as the old single slot refused it,
    // unless the side plays with the grants flag (then the grant waits its turn on the pending list).
    const slotTaken = (s, side) => !!(s.extra[side] && (s.extra[side].armed || s.extra[side].primed));
    const blocked = (s, side, src, ctx) => Engine.grantBlocked(s, side, src, ctx, slotTaken(s, side) || !!(ctx && ctx.extra));

    /* ---------- Counting ---------- */
    function count(s, side, id) {
      const r = (s.memo[side] && s.memo[side].rev && s.memo[side].rev[id]) || {};
      return { fight: r.fight || 0, turn: r.key === turnKey(s, side) ? r.turn || 0 : 0 };
    }
    function counted(s, side, id, fx) {
      const c = count(s, side, id);
      const rev = Object.assign({}, (s.memo[side] && s.memo[side].rev) || {}, { [id]: { fight: c.fight + 1, turn: c.turn + 1, key: turnKey(s, side) } });
      fx.memo(side, 'rev', rev, true);
    }

    /* ---------- The bank ---------- */
    const bankOf = (v, side) => ((v.memo && v.memo[side] && v.memo[side].bank) || []).filter(b => { const p = Engine.byId(v, b.by); return p && p.alive && p.owner === side; });
    const banked = (s, side, g) => bankOf(s, side).concat([g]);
    const bankExtra = b => {
      const x = Object.assign({}, b, { lock: { only: b.by } });
      delete x.by;
      return x;
    };
    // Draw (J): arm a banked grant. It is a free action; the grant it arms is then the turn's extra move.
    defineAction({
      id: 'drawBanked', key: 'J', kind: 'free', held: m => !!(m && Object.keys(m).some(k => k.indexOf('xf_') === 0 && m[k])),
      canUse: (v, side) => myTurn(v, side) && !slotTaken(v, side) && Engine.grantOpen(v, side, 'bank', true) &&
        bankOf(v, side).some(b => !Engine.armRefusal(v, side, bankExtra(b))),
      targets: (v, side) => bankOf(v, side).map((b, i) => ({ i, by: b.by, src: b.src })).filter(t => !Engine.armRefusal(v, side, bankExtra(bankOf(v, side)[t.i]))),
      apply(s, side, t, fx) {
        const list = bankOf(s, side), b = list[t.i];
        if (!b || b.by !== t.by || !Engine.armExtra(s, side, bankExtra(b))) return false;
        fx.memo(side, 'bank', list.filter((_, j) => j !== t.i));
        return { ids: [b.by], data: { kind: 'draw', src: b.src, type: b.type } };
      },
    });
    defineGrant('bank', { type: 'act', origin: 'rule', what: 'a soldier holding a banked action', banked: true });

    const REVISIONS = {};
    function revision(id, f) {
      defineFlag(id, Object.assign({ group: 'relic' }, f));
      REVISIONS[id] = f;
    }

    /* ---------- 1. Forced March ----------
     * Was: one more Forward! a fight, and Forward!'s second move may go to the same piece after a step. Now: the extra
     * Forward! stays (Forward! keeps its lock: a different soldier); and twice a fight a copy, before a turn's first
     * move, March (an action) primes it: if that move is not an attack, the same soldier moves again at once, no
     * attack (js/engine.js applyMove reads primed.same). */
    revision('forcedMarch', { relic: 'forced_march', name: 'Forced March: march on',
      text: 'One more Forward! a fight. Twice a fight, before your turn’s first move, you may call a march: if that move is not an attack, the same soldier moves again at once, no attack. Each copy adds two marches.' });
    defineGrant('forcedMarch', { type: 'move', origin: 'relic', what: 'the soldier that moved first' });
    defineAction({
      id: 'forcedMarch', key: 'Q', kind: 'free', held: m => !!(m && m.forcedMarch && m.xf_forcedMarch),
      canUse: (v, side) => !!v.mods[side].xf_forcedMarch && !!v.mods[side].forcedMarch && myTurn(v, side) && !slotTaken(v, side) && !(v.movedThisTurn[side] || []).length && Engine.grantOpen(v, side, 'forcedMarch', true) &&
        count(v, side, 'forcedMarch').fight < 2 * C(v.mods[side], 'forcedMarch'),
      targets: () => [null],
      apply(s, side, t, fx) {
        s.extra[side] = { primed: true, same: true, src: 'forcedMarch', type: 'move' };
        counted(s, side, 'forcedMarch', fx);
        return { data: { kind: 'march' } };
      },
    });

    /* ---------- 2. Chain of Command ----------
     * Was: a kill by attack arms a move by a soldier that has not moved, against a revealed horror only. Now: a Strike:
     * another soldier, revealed or not, must attack a revealed horror (never the Volume). js/rules.js chainExtra reads
     * the flag. */
    revision('chainCommand', { relic: 'chain_of_command', name: 'Chain of Command: a strike',
      text: 'Three times a fight, when one of your soldiers destroys a horror by attacking, another soldier that has not moved this turn may attack a revealed horror at once (never the Volume). Each copy adds three.' });

    /* ---------- 3. The Black Powder ----------
     * Was: after an assassination, assassins beside the assassin fight higher on their next attack. Now: one of them
     * may strike at once; copies times the Silver Dagger's copies a fight. */
    revision('blackPowder', { relic: 'black_powder', name: 'The Black Powder: a second blade',
      text: 'When your assassin destroys a horror above rank 1, another assassin beside it may attack at once. Once a fight for each copy (times the Silver Dagger’s copies).' });
    defineGrant('blackPowder', { type: 'strike', origin: 'relic', what: 'an assassin beside the assassin' });
    defineRule({
      id: 'xBlackPowder', mod: 'xf_blackPowder',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, m = s.mods[side];
        if (ctx.side !== side || !m.blackPowder || p.type !== 'assassin' || ctx.attackResult !== 'attacker' || !(INFO[ctx.defeated] && INFO[ctx.defeated].rank > 1) || !p.alive) return;
        if (blocked(s, side, 'blackPowder', ctx) || count(s, side, 'blackPowder').fight >= C(m, 'blackPowder') * C(m, 'assassinKillsCaptain')) return;
        const friends = beside(s, p, side).filter(q => q.type === 'assassin').map(q => q.id);
        if (!friends.length) return;
        fx.arm(side, { lock: { among: friends }, attackOnly: true, src: 'blackPowder', type: 'strike', ownerOnly: true, standDown: true, optional: true });
        counted(s, side, 'blackPowder', fx);
        return { ids: [p.id], data: { kind: 'strike' } };
      } },
    });

    /* ---------- 4. Blood on the Bayonet ----------
     * Was: the winner of an attack fights higher on its next attack this turn (one ledger a side: another soldier's
     * attack wiped it). Now the bonus is the soldier's own (fixed for everyone, js/rules.js) and, once a turn a copy,
     * the winner may strike again at once if a horror stands beside it. */
    revision('bayonet', { relic: 'blood_on_bayonet', name: 'Blood on the Bayonet: strike again',
      text: 'A soldier that wins an attack fights one rank higher on its next attack this turn, and may attack again at once if a horror stands beside it. Once a turn for each copy; each copy adds one rank.' });
    defineGrant('bayonet', { type: 'strike', origin: 'relic', what: 'the soldier that won' });
    defineRule({
      id: 'xBayonet', mod: 'xf_bayonet',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, m = s.mods[side];
        if (ctx.side !== side || !m.bloodOnBayonet || ctx.attackResult !== 'attacker' || !p.alive || blocked(s, side, 'bayonet', ctx)) return;
        if (count(s, side, 'bayonet').turn >= C(m, 'bloodOnBayonet')) return;
        if (!beside(s, p, opponent(side)).length) return;
        fx.arm(side, { lock: { only: p.id }, attackOnly: true, src: 'bayonet', type: 'strike', standDown: true, optional: true });
        counted(s, side, 'bayonet', fx);
        return { ids: [p.id], data: { kind: 'strike' } };
      } },
    });

    /* ---------- 5. The General's Whistle ----------
     * Was: every third attack won gave back a spent Forward! (the Grand Army's alone). Now, for any expedition: every
     * third attack won gives one soldier that has not moved this turn an action at once (a move or an attack). It still
     * gives back a spent Forward! when there is one. */
    revision('generalsWhistle', { relic: 'generals_whistle', name: 'The General’s Whistle: a sounded order',
      text: 'Every third attack you win, a soldier that has not moved this turn may move or attack at once, and a spent Forward! comes back. Each copy gives one more.' });
    defineRule({
      id: 'xWhistle', mod: 'xf_generalsWhistle',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, m = s.mods[side];
        if (ctx.side !== side || !m.generalsWhistle || ctx.attackResult !== 'attacker') return;
        const led = (s.memo[side] && s.memo[side].catalogBattle) || {};
        if (!led.attacks || led.attacks % 3 !== 0 || led.whistled === led.attacks || blocked(s, side, 'generalsWhistle', ctx)) return;
        fx.memo(side, 'catalogBattle', Object.assign({}, led, { whistled: led.attacks }));
        for (let i = 0; i < C(m, 'generalsWhistle'); i++)
          fx.arm(side, { lock: { not: [...new Set((s.movedThisTurn[side] || []).concat([p.id]))] }, src: 'generalsWhistle', type: 'act', standDown: true, optional: true });
        return { ids: [p.id], data: { kind: 'order' } };
      } },
    });

    /* ---------- 6. The Opening ----------
     * Was: a trap cleared arms a move by a soldier beside the one that cleared it. Now an Advance: that soldier moves,
     * then may attack. */
    revision('theOpening', { relic: 'the_opening', name: 'The Opening: through the breach',
      text: 'When one of your soldiers clears a trap, a soldier beside it may move and then attack. Once a fight for each copy.' });

    /* ---------- 7. The Red Catalogue ----------
     * Was: every fourth horror revealed in combat banked a Forward!-like second move (taken before the turn's first).
     * Now: every third different horror identified (revealed by any means, or narrowed to one kind by what you know)
     * gives an action: Consult (X) at any point of your turn arms one move or attack by a soldier that has not moved. */
    revision('redCatalogue', { relic: 'red_catalogue', name: 'The Red Catalogue: entries taken',
      text: 'Every third different horror you identify (seen, or narrowed to one kind by what you know) is an entry: at any point of your turn, spend one so a soldier that has not moved this turn moves or attacks. Each copy adds one action an entry.' });
    const identified = (s, side, q) => (q.revealed && q.seen !== 'start') || (!q.revealed && (() => {
      const out = (s.facts && s.facts[side] && s.facts[side][q.id]) || [];
      return Engine.TYPES.filter(t => out.indexOf(t) < 0).length === 1;
    })());
    defineRule({
      id: 'xRedCatalogue', mod: 'xf_redCatalogue',
      on: { turnEnd(s, ctx, side, fx) { return readCatalogue(s, side, fx); }, afterMove(s, ctx, side, fx) { return readCatalogue(s, side, fx); } },
    });
    function readCatalogue(s, side, fx) {
      if (!s.mods[side].redCatalogue || s.phase !== 'battle') return;
      const old = s.memo[side].xCatalogue || { ids: [], owed: 0 };
      const fresh = s.pieces.filter(q => q.owner === opponent(side) && INFO[q.type] && INFO[q.type].mover && old.ids.indexOf(q.id) < 0 && identified(s, side, q)).map(q => q.id);
      if (!fresh.length) return;
      const ids = old.ids.concat(fresh);
      const entries = Math.floor(ids.length / 3) - Math.floor(old.ids.length / 3);
      fx.memo(side, 'xCatalogue', { ids, owed: old.owed + entries * C(s.mods[side], 'redCatalogue') });
      return entries ? { ids: [], data: { kind: 'entry', n: entries }, seen: 'owner' } : undefined;
    }

    /* ---------- 8. The Killing Field ----------
     * Was: an attacker fought one rank higher against a horror with three or more of your pieces around it. Now: when
     * such a horror is destroyed, another of the soldiers around it may attack at once. Once a turn a copy. */
    revision('killingField', { relic: 'killing_field', name: 'The Killing Field: closing in',
      text: 'When you destroy a horror with three or more of your pieces around it (the attacker counts), another of those soldiers may attack at once. Once a turn for each copy.' });
    defineGrant('killingField', { type: 'strike', origin: 'relic', what: 'a soldier around the fallen horror' });
    defineRule({
      id: 'xKillingField', mod: 'xf_killingField',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, m = s.mods[side];
        if (ctx.side !== side || !m.killingField || ctx.attackResult !== 'attacker' || !p.alive || ctx.defeated === 'mine' || blocked(s, side, 'killingField', ctx)) return;
        if (count(s, side, 'killingField').turn >= C(m, 'killingField')) return;
        const friends = beside(s, p, side).filter(q => mover(q));
        if (beside(s, p, side).length + 1 < 3 || !friends.length) return;
        fx.arm(side, { lock: { among: friends.map(q => q.id) }, attackOnly: true, src: 'killingField', type: 'strike', ownerOnly: true, standDown: true, optional: true });
        counted(s, side, 'killingField', fx);
        return { ids: [p.id], data: { kind: 'strike' } };
      } },
    });

    /* ---------- 9. The Spearhead ----------
     * Was: an attacker with a friend directly behind it fought one rank higher. Now: when such an attack wins, the
     * friend behind may follow: one move, no attack. Once a turn a copy. */
    revision('spearhead', { relic: 'spearhead', name: 'The Spearhead: the column follows',
      text: 'When one of your soldiers wins an attack with a friendly soldier directly behind it, that soldier may follow: one move, no attack. Once a turn for each copy.' });
    defineGrant('spearhead', { type: 'move', origin: 'relic', what: 'the soldier behind the attacker' });
    defineRule({
      id: 'xSpearhead', mod: 'xf_spearhead',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, m = s.mods[side];
        if (ctx.side !== side || !m.spearhead || ctx.attackResult !== 'attacker' || !p.alive || !ctx.from || blocked(s, side, 'spearhead', ctx)) return;
        if (count(s, side, 'spearhead').turn >= C(m, 'spearhead')) return;
        const [r, c] = ctx.from, dr = Math.sign(p.r - r), dc = Math.sign(p.c - c);
        if (dr && dc) return;
        const q = Engine.pieceAt(s, r - dr, c - dc);
        if (!q || q.owner !== side || !mover(q)) return;
        fx.arm(side, { lock: { only: q.id }, noAttack: true, src: 'spearhead', type: 'move', ownerOnly: true, standDown: true, optional: true });
        counted(s, side, 'spearhead', fx);
        return { ids: [q.id], data: { kind: 'follow' } };
      } },
    });

    /* ---------- 10. The Officer's Guard ----------
     * Was: ranks 1-3 beside a friendly 6 or 7 revealed in combat fought one rank higher. Now: a rank 1-3 that moves
     * away from such an officer without attacking may take one more step. Once a turn a copy. */
    revision('officersGuard', { relic: 'officers_guard', name: 'The Officer’s Guard: sent forward',
      text: 'When one of your ranks 1–3 moves without attacking from beside a friendly 6 or 7 revealed in combat, it may step one square more. Once a turn for each copy.' });
    defineGrant('officersGuard', { type: 'step', origin: 'relic', what: 'the rank 1–3 that moved' });
    defineRule({
      id: 'xOfficersGuard', mod: 'xf_officersGuard',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, m = s.mods[side];
        if (ctx.side !== side || !m.officersGuard || ctx.attack || !mover(p) || INFO[p.type].rank > 3 || !ctx.from || blocked(s, side, 'officersGuard', ctx)) return;
        if (count(s, side, 'officersGuard').turn >= C(m, 'officersGuard')) return;
        const from = { r: ctx.from[0], c: ctx.from[1] };
        if (!beside(s, from, side).some(q => q.revealed && q.seen === 'fight' && INFO[q.type].rank >= 6)) return;
        fx.arm(side, { lock: { only: p.id }, oneStep: true, noAttack: true, src: 'officersGuard', type: 'step', standDown: true, optional: true });
        counted(s, side, 'officersGuard', fx);
        return { ids: [p.id], data: { kind: 'step' } };
      } },
    });

    /* ---------- 11. The Fourth Regiment ----------
     * Was: a rank 4 with two friendly rank 4s revealed in combat beside it fought one rank higher. Now: when a rank 4
     * wins an attack, another rank 4 within two squares may move or attack at once. Once a turn a copy. */
    revision('fourthRegiment', { relic: 'fourth_regiment', name: 'The Fourth Regiment: the regiment answers',
      text: 'When one of your rank 4s wins an attack, another rank 4 within two squares may move or attack at once. Once a turn for each copy.' });
    defineGrant('fourthRegiment', { type: 'act', origin: 'relic', what: 'another rank 4 within two squares' });
    defineRule({
      id: 'xFourthRegiment', mod: 'xf_fourthRegiment',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, m = s.mods[side];
        if (ctx.side !== side || !m.fourthRegiment || ctx.attackResult !== 'attacker' || !p.alive || INFO[p.type].rank !== 4 || blocked(s, side, 'fourthRegiment', ctx)) return;
        if (count(s, side, 'fourthRegiment').turn >= C(m, 'fourthRegiment')) return;
        const near = mine(s, side).filter(q => q.id !== p.id && mover(q) && INFO[q.type].rank === 4 && dist(p, q) <= 2).map(q => q.id);
        if (!near.length) return;
        fx.arm(side, { lock: { among: near }, src: 'fourthRegiment', type: 'act', ownerOnly: true, standDown: true, optional: true });
        counted(s, side, 'fourthRegiment', fx);
        return { ids: [p.id], data: { kind: 'answer' } };
      } },
    });

    /* ---------- 12. The Last Will ----------
     * Was: when your mover fell, the nearest friendly mover fought higher on its next attack. Now: it banks a Strike
     * (taken with Draw on your turn). A soldier holds at most one banked Will a copy. */
    revision('lastWill', { relic: 'last_will', name: 'The Last Will: an errand for the fallen',
      text: 'When one of your soldiers falls, the nearest friendly soldier keeps an attack for later: on any of your turns this fight it may attack at once. It holds one for each copy.' });
    defineGrant('lastWill', { type: 'strike', origin: 'relic', what: 'the soldier nearest the fallen', banked: true });
    defineRule({
      id: 'xLastWill', mod: 'xf_lastWill',
      on: { killed(s, ctx, side, fx) {
        const p = ctx.piece, m = s.mods[side];
        if (!m.lastWill || s.phase !== 'battle' || !p || p.owner !== side || !INFO[p.type].mover || ctx.cause === 'hymn') return;
        const q = s.pieces.filter(x => x.owner === side && mover(x) && x.id !== p.id).sort((a, b) => dist(a, p) - dist(b, p) || (a.id < b.id ? -1 : 1))[0];
        if (!q || bankOf(s, side).filter(b => b.src === 'lastWill' && b.by === q.id).length >= C(m, 'lastWill')) return;
        fx.memo(side, 'bank', banked(s, side, { src: 'lastWill', type: 'strike', by: q.id, attackOnly: true, optional: true, standDown: true }));
        return { ids: [q.id], data: { kind: 'bank' }, seen: 'owner' };
      } },
    });

    /* ---------- 13. The Second Muster ----------
     * Was: the neighbour chosen when the first fresh reserve arrives fights higher on its next attack. Now it banks one
     * Strike a copy (taken with Draw). js/rules.js's secondMuster action reads the flag. */
    revision('secondMuster', { relic: 'second_muster', name: 'The Second Muster: the new arrivals fall in',
      text: 'When your first fresh reserve arrives each fight, choose a friendly soldier beside it before another of yours falls. It keeps an attack for later: on any of your turns this fight it may attack at once. Each copy adds one.' });
    defineGrant('secondMuster', { type: 'strike', origin: 'relic', what: 'the soldier chosen beside the reserve', banked: true });

    /* ---------- 14. The Broken Spring ----------
     * Was: instead of an engine's full-steam roll-on, one steam went to another engine (the roll-on was lost). Now the
     * transfer leaves the roll-on armed; once a roll. js/rules.js's brokenSpring action reads the flag. */
    revision('brokenSpring', { relic: 'broken_spring', name: 'The Broken Spring: a shared boiler',
      text: 'When an engine rolls on at full steam, it may also pass one steam to another friendly engine within two squares, and still roll on. Each copy adds a square of reach.' });

    /* ---------- 15. The Watchman's Chalk ----------
     * Was: the first friendly mover to enter a cleared trap's marked square fought higher on its next attack. Now it may
     * attack at once on entering (on your turn), or banks the attack (when it entered on the other side's). */
    revision('watchChalk', { relic: 'watchmans_chalk', name: 'The Watchman’s Chalk: the marked door',
      text: 'When a horror clears one of your traps, its square is marked until another of your pieces falls. The first friendly soldier to enter it may attack at once (or later, if it entered on the horrors’ turn). Each copy adds one.' });
    defineGrant('watchChalk', { type: 'strike', origin: 'relic', what: 'the soldier on the chalk mark' });

    /* ---------- 16. The Perfect Reading ----------
     * Was: while every surviving horror mover was revealed in combat, your pieces fought one rank higher. Now: while
     * every surviving horror mover is identified (seen, or narrowed to one kind by what you know), the first move of
     * each of your turns is followed by a move, no attack, by another soldier. Each copy adds one. */
    revision('perfectReading', { relic: 'perfect_reading', name: 'The Perfect Reading: the board laid bare',
      text: 'While every surviving horror that moves is identified (seen, or narrowed to one kind by what you know), the first move of each of your turns is followed by a move, no attack, by another soldier. Each copy adds one.' });
    defineGrant('perfectReading', { type: 'move', origin: 'relic', what: 'a soldier that has not moved', duringExtra: 'never' });
    const allRead = (s, side) => {
      const left = s.pieces.filter(q => q.owner === opponent(side) && q.alive && INFO[q.type] && INFO[q.type].mover);
      return left.length > 0 && left.every(q => identified(s, side, q));
    };
    defineRule({
      id: 'xPerfectReading', mod: 'xf_perfectReading',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover, m = s.mods[side];
        if (ctx.side !== side || !m.perfectReading || ctx.extra || (s.movedThisTurn[side] || []).length !== 1 || !allRead(s, side) || blocked(s, side, 'perfectReading', ctx)) return;
        for (let i = 0; i < C(m, 'perfectReading'); i++)
          fx.arm(side, { lock: 'different', noAttack: true, src: 'perfectReading', type: 'move', standDown: true, optional: true });
        return { ids: p && p.alive ? [p.id] : [], data: { kind: 'move' } };
      } },
    });

    /* ---------- 17. The Grand Hunt and 18. The Perfect Expedition (silver at the end of a fight, js/run.js) ---------- */
    revision('grandHunt', { relic: 'grand_hunt', name: 'The Grand Hunt: the quarry taken',
      text: 'Win a fight by taking the Volume or meeting its objective and earn 18 silver (each copy adds 18). Wiping out every horror earns nothing more.' });
    revision('perfectExpedition', { relic: 'perfect_expedition', name: 'The Perfect Expedition: few graves',
      text: 'Win a fight losing at most one piece and earn 12 silver; losing none, 18 (each copy adds as much again).' });
    const huntPays = reason => reason === 'banner' || reason === 'breach' || reason === 'rout' || reason === 'objective';

    /* The bank and the hooks js/rules.js and js/run.js read. */
    Object.assign(Engine, {
      REVISIONS, bankOf, revisionCount: count,
      reviseBank: (s, side, g) => banked(s, side, g),
      reviseIdentified: identified,
      grandHuntPays: (flagged, reason) => flagged ? huntPays(reason) : reason === 'movers',
      perfectExpeditionPays: (flagged, falls) => flagged ? (falls === 0 ? 18 : falls <= 1 ? 12 : 0) : (falls === 0 ? 12 : 0),
    });
    return Engine;
  };
});
