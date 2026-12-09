/* None of Us May Wake: the second pass of the action economy (docs/ACTION_ECONOMY.md sections 12 to 16).
 *
 * New content behind flags: abilities that grant actions (each a trigger, a soldier it may go to, an action type and a
 * limit), the conversions of older abilities into tactical openings, and each expedition's new abilities, fittings,
 * refits and tide-marks. A new ability is offered only while its flag is on (js/run.js earnable); whoever holds one
 * plays it, so a descent without flags never meets one and plays exactly as before. A conversion of an existing
 * ability changes it only while its flag is on, as the relic revisions do (js/revisions.js).
 *
 * Everything here goes through the grant system (js/grants.js): each source is declared with defineGrant, asks
 * grantBlocked before it grants, counts its uses in s.memo[side].rev (per fight and per turn, raised by copies), and a
 * grant earned when it cannot be taken at once is kept in the bank (Draw, J). */
(function (root, factory) {
  const install = factory();
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.FD.Engine);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return function install(Engine) {
    if (Engine.EXPANSIONS) return Engine;
    const { INFO, defineRule, defineFlag, defineGrant, opponent } = Engine;
    const R = Engine.REV;
    const { count, counted, banked, bankOf, blocked, beside, mine, mover, dist } = R;
    const N = (s, p, q) => (p ? Engine.quirkN(s, p, q) : 0);
    const rank = p => (INFO[p.type] && INFO[p.type].rank) || 0;
    /* A count kept for one soldier follows the soldier, not the square: Sleight trades faces (and with them the
     * soldier's record) between two squares, and a spent action must not come back by it (the third addendum, the
     * Burglars). A run's soldier is its unit; a piece without one is its square's id. */
    const soul = p => (p.unit && p.unit !== 'tome' ? 'u' + p.unit : p.id);
    const pid = (id, p) => id + ':' + soul(p);
    const EXPANSIONS = { abilities: {} };
    // A new ability: its flag (group 'ability') and its grant source.
    function ability(id, f, grant) {
      defineFlag(id, Object.assign({ group: 'ability', ability: id }, f));
      if (grant) defineGrant(id, Object.assign({ origin: 'ability' }, grant));
      EXPANSIONS.abilities[id] = f;
    }
    const forwardOf = (s, side) => Math.sign(Engine.backRow(s, opponent(side)) - Engine.backRow(s, side)) || 1;
    const bankIt = (s, side, fx, g, list) => { const b = (list || bankOf(s, side)).concat([g]); fx.memo(side, 'bank', b); return b; };
    const heldBy = (s, side, src, by, list) => (list || bankOf(s, side)).filter(b => b.src === src && b.by === by).reduce((a, b) => a + (b.n || 1), 0);

    /* ---------- The new abilities (the first addendum's section 5) ---------- */
    ability('quickstep', { name: 'Quickstep', text: 'Once a fight, after this piece moves without attacking, it may step one square more at once, without attacking. Each copy adds one.' },
      { type: 'step', what: 'the piece with Quickstep' });
    ability('fieldScout', { name: 'Field Scout', text: 'Once a turn, when this piece ends a move beside a hidden horror, it keeps a Recon for later in the fight: it compares itself with a hidden horror beside it, as a probe does. It holds one for each copy.' },
      { type: 'recon', what: 'the scout', banked: true });
    ability('readiedBlade', { name: 'Readied Blade', text: 'Each fight starts with this piece keeping an attack for later. Each copy keeps one more.' },
      { type: 'strike', what: 'the piece with the readied blade', banked: true });
    ability('vanguard', { name: 'Vanguard', text: 'Once a fight, after this piece moves toward the horrors without attacking, it may step one square more and then attack. Each copy adds one.' },
      { type: 'advance', what: 'the vanguard' });
    ability('chainScout', { name: 'Chain Scout', text: 'Once a fight, after this piece makes a Recon (a probe, or a kept Recon drawn), it keeps another for later. Each copy adds one.' },
      { type: 'recon', what: 'the scout that just looked', banked: true });
    ability('opportunist', { name: 'Opportunist', text: 'Once a turn, when an attack of yours draws back from a horror beside this piece, this piece may attack at once. Each copy adds one a turn.' },
      { type: 'strike', what: 'an opportunist beside the horror' });
    ability('relentless', { name: 'Relentless', text: 'Once a fight, after this piece wins an attack, it may attack again at once. Each copy adds one.' },
      { type: 'strike', what: 'the relentless piece' });
    ability('commandingPresence', { name: 'Commanding Presence', text: 'Once a fight, after this officer moves or attacks, a lower-ranked piece beside it may move or attack at once. Each copy adds one.' },
      { type: 'command', what: 'a lower-ranked piece beside the officer' });
    ability('unseenHand', { name: 'Unseen Hand', text: 'Once a fight, as a free action on your turn, this piece trades squares with a friend beside it. Both are seen to move. Each copy adds one.' },
      { type: 'swap', what: 'the piece with the unseen hand', banked: true });
    ability('deathlessAdvance', { name: 'Deathless Advance', text: 'Once a fight, when this piece rises again (the Drowned, Hollow Return, the Raise, a Recruiter), it keeps a free step for later: one square, no attack. Each copy adds one.' },
      { type: 'step', what: 'the piece that rose', banked: true });
    ability('perfectInstinct', { name: 'Perfect Instinct', text: 'Once a fight, when this piece is revealed, it keeps a Recon for later in the fight. Each copy adds one.' },
      { type: 'recon', what: 'the piece that was seen', banked: true });
    // Exploitation, the base rule made an ability (the owner, 9 Dec 2026: "Exploitation could become a unit ability").
    ability('exploitation', { name: 'Exploitation', text: 'Once a turn, when this piece attacks and destroys a horror that was already revealed, another piece of yours may step one square at once, without attacking. Decline (Z) passes it up. Each copy adds one a turn.' },
      { type: 'step', what: 'another piece' });
    // The Spirit Trumpet, the Probe made a legendary relic (the owner, 9 Dec 2026; its action is js/combat.js). Behind a
    // flag of its own as every newer relic is, so the classic rules (a test's comparison) draw as they did.
    defineFlag('spiritTrumpet', { group: 'relic', name: 'The Spirit Trumpet', relic: 'spirit_trumpet', text: 'Once a turn, free, reveal a hidden horror beside a piece of yours, without attacking it.' });

    // Chain Scout: a Recon by its holder keeps another (called by the Recon draw in js/revisions.js and by the probe).
    Engine.afterRecon = function afterRecon(s, side, p, fx, list) {
      const n = N(s, p, 'chainScout');
      if (!n || !p.alive || count(s, side, pid('chainScout', p)).fight >= n) return null;
      bankIt(s, side, fx, { src: 'chainScout', type: 'recon', by: p.id }, list);
      counted(s, side, pid('chainScout', p), fx);
      return { ids: [p.id], data: { kind: 'chainScout' }, seen: 'owner' };
    };

    defineRule({
      id: 'xNewAbilities', always: true,
      on: {
        fightStart(s, ctx, side, fx) {
          let list = bankOf(s, side);
          const ids = [];
          // One entry a soldier and source, holding its copies (n): a kept action for each, without a list as long as the
          // count (which saturates at Engine.MANY under the doublers).
          const keep = (p, n, g) => {
            if (!(n > 0)) return;
            list = list.concat([Object.assign(g, n > 1 ? { n } : {})]);
            if (ids.indexOf(p.id) < 0) ids.push(p.id);
          };
          for (const p of mine(s, side)) {
            keep(p, N(s, p, 'readiedBlade'), { src: 'readiedBlade', type: 'strike', by: p.id, attackOnly: true, optional: true, standDown: true });
            keep(p, N(s, p, 'unseenHand'), { src: 'unseenHand', type: 'swap', by: p.id });
          }
          if (!ids.length) return;
          fx.memo(side, 'bank', list);
          return { ids, data: { kind: 'readied' }, seen: 'owner' };
        },
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover;
          if (ctx.side !== side || !p) return;
          const out = [];
          // Quickstep: one square more after a move that did not attack.
          if (p.alive && !ctx.attack && N(s, p, 'quickstep') && count(s, side, pid('quickstep', p)).fight < N(s, p, 'quickstep') && !blocked(s, side, 'quickstep', ctx)) {
            fx.arm(side, { lock: { only: p.id }, oneStep: true, noAttack: true, src: 'quickstep', type: 'step', standDown: true, optional: true });
            counted(s, side, pid('quickstep', p), fx);
            out.push({ ids: [p.id], data: { kind: 'quickstep' } });
          }
          // Vanguard: after a move toward the horrors, a step more, then an attack.
          else if (p.alive && !ctx.attack && ctx.from && N(s, p, 'vanguard') && Math.sign(p.r - ctx.from[0]) === forwardOf(s, side) &&
              count(s, side, pid('vanguard', p)).fight < N(s, p, 'vanguard') && !blocked(s, side, 'vanguard', ctx)) {
            fx.arm(side, { lock: { only: p.id }, oneStep: true, noAttack: true, src: 'vanguard', type: 'advance', standDown: true, optional: true,
              then: { attackOnly: true, type: 'strike', optional: true, standDown: true } });
            counted(s, side, pid('vanguard', p), fx);
            out.push({ ids: [p.id], data: { kind: 'vanguard' } });
          }
          // Relentless: after a won attack, another.
          else if (p.alive && ctx.attackResult === 'attacker' && N(s, p, 'relentless') && count(s, side, pid('relentless', p)).fight < N(s, p, 'relentless') && !blocked(s, side, 'relentless', ctx)) {
            fx.arm(side, { lock: { only: p.id }, attackOnly: true, src: 'relentless', type: 'strike', standDown: true, optional: true });
            counted(s, side, pid('relentless', p), fx);
            out.push({ ids: [p.id], data: { kind: 'relentless' } });
          }
          // Commanding Presence: after the officer moves or attacks (and lives), a lower rank beside it.
          if (p.alive && N(s, p, 'commandingPresence') && count(s, side, pid('commandingPresence', p)).fight < N(s, p, 'commandingPresence') && !out.length) {
            const lower = beside(s, p, side).filter(q => mover(q) && rank(q) < rank(p) && (s.movedThisTurn[side] || []).indexOf(q.id) < 0).map(q => q.id).sort();
            if (lower.length && !blocked(s, side, 'commandingPresence', ctx)) {
              fx.arm(side, { lock: { among: lower }, src: 'commandingPresence', type: 'command', ownerOnly: true, standDown: true, optional: true });
              counted(s, side, pid('commandingPresence', p), fx);
              out.push({ ids: [p.id], data: { kind: 'presence' } });
            }
          }
          // Field Scout: a move that ends beside a hidden horror keeps a Recon (once a turn; one held a copy).
          if (p.alive && !ctx.attack && N(s, p, 'fieldScout') && count(s, side, pid('fieldScout', p)).turn < 1 &&
              heldBy(s, side, 'fieldScout', p.id) < N(s, p, 'fieldScout') &&
              Engine.DIRS.some(([dr, dc]) => { const q = Engine.pieceAt(s, p.r + dr, p.c + dc); return q && q.owner !== side && q.alive && !q.revealed; })) {
            bankIt(s, side, fx, { src: 'fieldScout', type: 'recon', by: p.id });
            counted(s, side, pid('fieldScout', p), fx);
            out.push({ ids: [p.id], data: { kind: 'fieldScout' }, seen: 'owner' });
          }
          // Opportunist: an attack of yours drew back; a soldier beside that horror strikes (once a turn a copy).
          if (ctx.attackResult === 'withdrew' && ctx.defenderId) {
            const d = Engine.byId(s, ctx.defenderId);
            const opp = d && d.alive ? beside(s, d, side).filter(q => q.id !== p.id && mover(q) && N(s, q, 'opportunist')) : [];
            const most = opp.reduce((m, q) => Math.max(m, N(s, q, 'opportunist')), 0);
            if (opp.length && count(s, side, 'opportunist').turn < most && !blocked(s, side, 'opportunist', ctx)) {
              fx.arm(side, { lock: { among: opp.map(q => q.id).sort() }, attackOnly: true, src: 'opportunist', type: 'strike', ownerOnly: true, standDown: true, optional: true });
              counted(s, side, 'opportunist', fx);
              out.push({ ids: opp.map(q => q.id), data: { kind: 'opportunist' } });
            }
          }
          return out;
        },
        entered(s, ctx, side, fx) {
          // Deathless Advance: a soldier that rises keeps a free step.
          const p = ctx.piece;
          if (s.phase !== 'battle' || !p || p.owner !== side || !mover(p) || !N(s, p, 'deathlessAdvance') || count(s, side, pid('deathlessAdvance', p)).fight >= N(s, p, 'deathlessAdvance')) return;
          bankIt(s, side, fx, { src: 'deathlessAdvance', type: 'step', by: p.id, free: true });
          counted(s, side, pid('deathlessAdvance', p), fx);
          return { ids: [p.id], data: { kind: 'deathless' }, seen: 'owner' };
        },
        revealed(s, ctx, side, fx) {
          // Perfect Instinct: seen, it keeps a Recon.
          const p = ctx.piece;
          if (s.phase !== 'battle' || !p || p.owner !== side || !p.alive || !N(s, p, 'perfectInstinct') || count(s, side, pid('perfectInstinct', p)).fight >= N(s, p, 'perfectInstinct')) return;
          bankIt(s, side, fx, { src: 'perfectInstinct', type: 'recon', by: p.id });
          counted(s, side, pid('perfectInstinct', p), fx);
          return { ids: [p.id], data: { kind: 'instinct' }, seen: 'owner' };
        },
      },
    });

    /* ---------- Exploitation (an ability; the base rule it was, js/combat.js, before 9 Dec 2026) ----------
     * When this piece destroys a horror already revealed (truly, not a face it wore: a disguise is no reveal), another
     * piece of its side may step one square, without attacking: once a turn a copy. Not on a seized move (the Asylum
     * moving a horror), and declined with Z, as the base rule was. A rule of its own, so the screen and the report name
     * it (Exploitation, not "An ability"). */
    defineRule({
      id: 'exploitation', always: true,
      on: {
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover;
          if (ctx.side !== side || !p || ctx.attackResult !== 'attacker' || !ctx.defWasRevealed || ctx.defMask || s.seizeHold) return;
          const n = N(s, p, 'exploitation');
          if (!n || count(s, side, pid('exploitation', p)).turn >= n || blocked(s, side, 'exploitation', ctx)) return;
          fx.arm(side, { lock: { not: [p.id] }, oneStep: true, noAttack: true, src: 'exploitation', type: 'step', optional: true });
          counted(s, side, pid('exploitation', p), fx);
          return { ids: [p.id], data: { kind: 'exploitation' } };
        },
      },
    });

    /* ---------- The conversions (the first addendum's section 5) ----------
     * An older ability keeps what it is and, under its flag, becomes a tactical opening. Each is its own flag (group
     * 'ability', conversion: true); without it the ability plays exactly as before. */
    const conversion = (id, f, grant) => {
      defineFlag(id, Object.assign({ group: 'ability', conversion: true, ability: id }, f));
      if (grant && !Engine.GRANT_SOURCES['x' + id]) defineGrant('x' + id, Object.assign({ origin: 'ability' }, grant));
      (EXPANSIONS.conversions = EXPANSIONS.conversions || {})[id] = f;
    };
    conversion('patientHunter', { name: 'Patient Hunter: the ambush', replaces: true, text: 'While it stays still, every two pieces the horrors lose keep it an attack for later. It holds one for each copy. Moving or attacking resets the wait.' },
      { type: 'strike', what: 'the patient hunter', banked: true });
    conversion('standardBearer', { name: 'Standard Bearer: the rally', replaces: true, text: 'While its abilities are revealed, once a turn, when a piece beside it wins an attack, another piece beside it may move or attack at once. Each copy adds one a turn.' },
      { type: 'command', what: 'a piece beside the bearer' });
    conversion('colonelsFace', { name: 'Colonel’s Face: the unmasking', replaces: true, text: 'Starts disguised as a 7 if your army fields one. When revealed, each striking 1 beside it keeps an attack for later (one for each copy).' },
      { type: 'strike', what: 'a striking 1 beside the false colonel', banked: true });
    conversion('groundreader', { name: 'Groundreader: sure footing', text: 'As well: when its reading finds no trap beside it on your turn, it may step one square more at once, without attacking.' },
      { type: 'step', what: 'the groundreader' });
    conversion('cartographer', { name: 'Cartographer: the clear row', text: 'As well: when its count finds no trap left, on your turn, the 3 may step one square more at once, without attacking.' },
      { type: 'step', what: 'the cartographer' });
    conversion('signaller', { name: 'Signaller: the last signal', text: 'As well: when it is destroyed, the piece nearest it keeps a Recon for later.' },
      { type: 'recon', what: 'the piece nearest the signaller', banked: true });
    conversion('warden', { name: 'Warden: the gate holds', text: 'As well: when it destroys a horror that attacked it, a piece beside it keeps an attack for later.' },
      { type: 'strike', what: 'a piece beside the warden', banked: true });
    conversion('mason', { name: 'Mason: quick work', text: 'Its barricade work no longer takes the turn: after it, you still make your move (it is the turn’s maneuver).' });
    conversion('bodyguard', { name: 'Bodyguard: the counterblow', text: 'As well: when it steps in and wins, it keeps an attack for later.' },
      { type: 'strike', what: 'the bodyguard', banked: true });
    conversion('recruiter', { name: 'Recruiter: fall in', text: 'As well: the runner or seer it stands up keeps a free step for later.' },
      { type: 'step', what: 'the recruit', banked: true });
    conversion('hollowReturn', { name: 'Hollow Return: the return', text: 'As well: when it returns, it keeps an attack for later.' },
      { type: 'strike', what: 'the 1 that returned', banked: true });

    const nearestMover = (s, side, at, not) => s.pieces.filter(q => q.owner === side && mover(q) && q.id !== not && q.r >= 0).sort((a, b) => dist(a, at) - dist(b, at) || (a.id < b.id ? -1 : 1))[0];
    defineRule({
      id: 'xConversions', always: true,
      on: {
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover, m = s.memo[side] || {}, out = [];
          if (!p) return;
          // Groundreader, Cartographer: safe ground found by this move.
          if (ctx.side === side && p.alive && m.safeGround === p.id) {
            fx.memo(side, 'safeGround', null);
            const src = Engine.abilityHeld(s, p, 'cartographer') && ctx.clearedTrap ? 'xcartographer' : 'xgroundreader';
            if (!blocked(s, side, src, ctx)) {
              fx.arm(side, { lock: { only: p.id }, oneStep: true, noAttack: true, src, type: 'step', standDown: true, optional: true });
              out.push({ ids: [p.id], data: { kind: 'sureFooting' } });
            }
          }
          // Standard Bearer: a win beside the revealed bearer.
          if (ctx.side === side && ctx.attackResult === 'attacker' && Engine.flagOn(s, side, 'standardBearer') && p.alive && ctx.from) {
            // Beside the bearer as the attack began (the square it attacked from).
            const near = Engine.DIRS.map(([dr, dc]) => Engine.pieceAt(s, ctx.from[0] + dr, ctx.from[1] + dc)).filter(q => q && q.owner === side && q.alive && q.id !== p.id);
            for (const b of near) {
              const n = N(s, b, 'standardBearer');
              if (!n || !b.revealed || b.seen !== 'fight' || count(s, side, pid('standardBearer', b)).turn >= n) continue;
              const others = beside(s, b, side).filter(q => q.id !== p.id && mover(q)).map(q => q.id).sort();
              if (!others.length || blocked(s, side, 'xstandardBearer', ctx)) continue;
              fx.arm(side, { lock: { among: others }, src: 'xstandardBearer', type: 'command', ownerOnly: true, standDown: true, optional: true });
              counted(s, side, pid('standardBearer', b), fx);
              out.push({ ids: [b.id], data: { kind: 'rally' } });
              break;
            }
          }
          // Bodyguard: stepped in for a friend, and won.
          if (ctx.side !== side && ctx.bodyguard && ctx.attackResult === 'defender' && Engine.flagOn(s, side, 'bodyguard')) {
            const g = Engine.byId(s, ctx.bodyguard);
            if (g && g.alive && g.owner === side) {
              bankIt(s, side, fx, { src: 'xbodyguard', type: 'strike', by: g.id, attackOnly: true, optional: true, standDown: true });
              out.push({ ids: [g.id], data: { kind: 'counterblow' }, seen: 'owner' });
            }
          }
          return out;
        },
        moved(s, ctx, side, fx) {
          // Patient Hunter: it moved; its wait starts again.
          const p = ctx.piece;
          if (!p || p.owner !== side || !Engine.flagOn(s, side, 'patientHunter') || !N(s, p, 'patientHunter')) return;
          const h = Object.assign({}, (s.memo[side] && s.memo[side].hunt) || {});
          h[soul(p)] = Engine.armyLoss(s, opponent(side));
          fx.memo(side, 'hunt', h);
        },
        killed(s, ctx, side, fx) {
          const v = ctx.piece, k = ctx.killer, out = [];
          if (s.phase !== 'battle' || !v) return;
          let list = bankOf(s, side);
          // Patient Hunter: the horrors lost a piece; every two since a hunter last moved keep it an attack.
          if (v.owner !== side && INFO[v.type] && Engine.flagOn(s, side, 'patientHunter')) {
            const loss = Engine.armyLoss(s, opponent(side));   // the fallen piece is already counted
            const h = Object.assign({}, (s.memo[side] && s.memo[side].hunt) || {});
            let changed = false;
            for (const p of mine(s, side)) {
              const n = N(s, p, 'patientHunter');
              if (!n) continue;
              const from = h[soul(p)] != null ? h[soul(p)] : ((p.combatMark && p.combatMark.huntLoss) || 0);
              if (loss - from >= 2) {
                h[soul(p)] = loss; changed = true;
                if (heldBy(s, side, 'xpatientHunter', p.id, list) < n) {
                  list = list.concat([{ src: 'xpatientHunter', type: 'strike', by: p.id, attackOnly: true, optional: true, standDown: true }]);
                  out.push({ ids: [p.id], data: { kind: 'ambush' }, seen: 'owner' });
                }
              }
            }
            if (changed) fx.memo(side, 'hunt', h);
          }
          // Signaller: the nearest soldier keeps a Recon.
          if (v.owner === side && Engine.flagOn(s, side, 'signaller') && Engine.abilityHeld(s, v, 'signaller')) {
            const q = nearestMover(s, side, v, v.id);
            if (q) { list = list.concat([{ src: 'xsignaller', type: 'recon', by: q.id }]); out.push({ ids: [q.id], data: { kind: 'lastSignal' }, seen: 'owner' }); }
          }
          // Warden: its kill of an attacker keeps an attack for a soldier beside it.
          if (k && k.owner === side && k.type === 'mine' && v.owner !== side && !ctx.attacked && Engine.flagOn(s, side, 'warden') && Engine.abilityHeld(s, k, 'warden')) {
            const q = beside(s, k, side).filter(mover).sort((a, b) => (a.id < b.id ? -1 : 1))[0];
            if (q) { list = list.concat([{ src: 'xwarden', type: 'strike', by: q.id, attackOnly: true, optional: true, standDown: true }]); out.push({ ids: [q.id], data: { kind: 'gateHolds' }, seen: 'owner' }); }
          }
          // Recruiter: the recruit it stands up (the lowest fallen runner or seer, js/rules.js) keeps a free step.
          if (k && k.owner === side && v.owner !== side && ctx.result === 'attacker' && Engine.flagOn(s, side, 'recruiter') && Engine.abilityHeld(s, k, 'recruiter')) {
            const used = (s.memo[side] && s.memo[side].recruiter && s.memo[side].recruiter[k.id]) || 0;
            const q = s.pieces.filter(x => x.owner === side && !x.alive && (x.type === 'runner' || x.type === 'seer')).sort((a, b) => rank(a) - rank(b) || (a.id < b.id ? -1 : 1))[0];
            if (q && used < N(s, k, 'recruiter')) { list = list.concat([{ src: 'xrecruiter', type: 'step', by: q.id, free: true }]); out.push({ ids: [k.id], data: { kind: 'fallIn' }, seen: 'owner' }); }
          }
          if (out.length) fx.memo(side, 'bank', list);
          return out;
        },
        revealed(s, ctx, side, fx) {
          // Colonel's Face: the false face comes off; the assassins beside it keep an attack each.
          const p = ctx.piece;
          if (!p || p.owner !== side || ctx.previousFace !== 'warlord' || !Engine.flagOn(s, side, 'colonelsFace') || !N(s, p, 'colonelsFace')) return;
          const ass = Engine.DIRS.map(([dr, dc]) => Engine.pieceAt(s, p.r + dr, p.c + dc)).filter(q => q && q.owner === side && q.alive && q.type === 'assassin');
          if (!ass.length) return;
          let list = bankOf(s, side);
          // One counted entry an assassin (n copies), never a list as long as the count.
          const n = N(s, p, 'colonelsFace');
          for (const q of ass) list = list.concat([Object.assign({ src: 'xcolonelsFace', type: 'strike', by: q.id, attackOnly: true, optional: true, standDown: true }, n > 1 ? { n } : {})]);
          fx.memo(side, 'bank', list);
          return { ids: ass.map(q => q.id), data: { kind: 'unmasking' }, seen: 'owner' };
        },
        entered(s, ctx, side, fx) {
          // Hollow Return: the assassin that came back keeps an attack (only for a return Hollow Return counted).
          const p = ctx.piece;
          if (!p || p.owner !== side || !Engine.flagOn(s, side, 'hollowReturn') || !Engine.abilityHeld(s, p, 'hollowReturn')) return;
          const ret = ((s.memo[side] && s.memo[side].hollowReturn) || {})[p.id] || 0;
          const seen = ((s.memo[side] && s.memo[side].hollowSeen) || {})[p.id] || 0;
          if (ret <= seen) return;
          fx.memo(side, 'hollowSeen', Object.assign({}, (s.memo[side] && s.memo[side].hollowSeen) || {}, { [p.id]: ret }));
          bankIt(s, side, fx, { src: 'xhollowReturn', type: 'strike', by: p.id, attackOnly: true, optional: true, standDown: true });
          return { ids: [p.id], data: { kind: 'return' }, seen: 'owner' };
        },
      },
    });

    /* ---------- The Grand Army: command (the third addendum, section 1) ---------- */
    const party = (id, p, f, grant) => {
      defineFlag(id, Object.assign({ group: f.group || 'faction', party: p }, f));
      if (grant) defineGrant(id, Object.assign({ origin: f.origin || 'ability' }, grant));
      ((EXPANSIONS.parties = EXPANSIONS.parties || {})[p] = EXPANSIONS.parties[p] || []).push(id);
    };
    party('veteranChoice', 'grandarmy', { name: 'Veterans: a choice', text: 'A field promotion is yours to take or refuse: promote the piece, or keep its rank and teach it an ability. Every promotion a piece earns in one fight is counted.' });
    party('commissioned', 'grandarmy', { group: 'ability', name: 'Commissioned', text: 'A veteran ability: once a turn, when it wins an attack, a lower-ranked piece beside it may move or attack at once.' },
      { type: 'command', what: 'a lower rank beside the commissioned piece' });
    party('entrenched', 'grandarmy', { group: 'ability', name: 'Entrenched', text: 'A veteran ability: it defends one rank higher while two or more friends stand beside it.' });
    party('seasoned', 'grandarmy', { group: 'ability', name: 'Seasoned', text: 'A veteran ability: once a fight, its attack that would end in a tie destroying both draws back instead.' });
    party('regimentalColours', 'grandarmy', { group: 'ability', name: 'Regimental Colours', text: 'A veteran ability: your 1s, 2s and 3s beside it defend one rank higher.' });
    party('leadFromFront', 'grandarmy', { group: 'ability', name: 'Lead from the Front', text: 'A veteran ability: once a fight, when it wins with a friend beside the horror, a piece beside it may attack at once.' },
      { type: 'strike', what: 'a piece beside the leader' });
    // Seasoned: a draw-back from a tie (the engine asks every rescue rule held, in order; js/engine.js applyMove).
    defineRule({
      id: 'seasoned', quirk: 'seasoned',
      rescue(s, ctx, side) {
        const p = ctx.attacker;
        if (ctx.result !== 'both' || !p || p.owner !== side) return null;
        const n = N(s, p, 'seasoned'), m = s.memo[side] || (s.memo[side] = {});
        const used = (m.seasoned && m.seasoned[soul(p)]) || 0;
        if (used >= n) return null;
        m.seasoned = Object.assign({}, m.seasoned || {}, { [soul(p)]: used + 1 });
        return { ids: [p.id, ctx.defender.id], data: { kind: 'withdraw', type: p.type, source: 'seasoned' } };
      },
    });
    defineRule({
      id: 'xGrandArmyVeterans', always: true,
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (ctx.side !== side || !p || !p.alive || ctx.attackResult !== 'attacker') return;
        const out = [];
        const nc = N(s, p, 'commissioned');
        if (nc && count(s, side, pid('commissioned', p)).turn < nc) {
          const lower = beside(s, p, side).filter(q => mover(q) && rank(q) < rank(p)).map(q => q.id).sort();
          if (lower.length && !blocked(s, side, 'commissioned', ctx)) {
            fx.arm(side, { lock: { among: lower }, src: 'commissioned', type: 'command', ownerOnly: true, standDown: true, optional: true });
            counted(s, side, pid('commissioned', p), fx);
            out.push({ ids: [p.id], data: { kind: 'commissioned' } });
          }
        }
        const nl = N(s, p, 'leadFromFront');
        if (nl && !out.length && count(s, side, pid('leadFromFront', p)).fight < nl) {
          const friends = beside(s, p, side).filter(mover).map(q => q.id).sort();
          if (friends.length && !blocked(s, side, 'leadFromFront', ctx)) {
            fx.arm(side, { lock: { among: friends }, attackOnly: true, src: 'leadFromFront', type: 'strike', ownerOnly: true, standDown: true, optional: true });
            counted(s, side, pid('leadFromFront', p), fx);
            out.push({ ids: [p.id], data: { kind: 'leadFromFront' } });
          }
        }
        return out;
      } },
    });

    /* Volley (an order of the day, the Grand Army; docs/EXPEDITION_AUDIT.md): once a fight, when an attack of yours is
     * lost and the horror still stands, a soldier of yours beside that horror may attack it at once (a Strike at that
     * horror alone). The order shows as it fires. */
    defineGrant('volley', { type: 'strike', origin: 'doctrine', what: 'a piece beside the horror that won' });
    defineRule({
      id: 'volley', mod: 'orders', seen: 'all',
      on: { afterMove(s, ctx, side, fx) {
        if (ctx.side !== side || ctx.attackResult !== 'defender' || !ctx.defenderId || !s.orders || s.orders[side] !== 'volley') return;
        if (count(s, side, 'volley').fight >= 1) return;
        const d = Engine.byId(s, ctx.defenderId);
        if (!d || !d.alive || d.owner === side) return;
        const by = beside(s, d, side).filter(q => mover(q) && (!ctx.mover || q.id !== ctx.mover.id)).map(q => q.id).sort();
        if (!by.length || blocked(s, side, 'volley', ctx)) return;
        fx.arm(side, { lock: { among: by }, attackOnly: true, targetId: d.id, src: 'volley', type: 'strike', ownerOnly: true, standDown: true, optional: true });
        counted(s, side, 'volley', fx);
        if (!(s.memo[side] && s.memo[side].orders)) fx.memo(side, 'orders', { shown: 'volley' }, true);
        return { ids: by.concat([d.id]), data: { kind: 'volley' } };
      } },
    });

    /* ---------- The Dig: reshaping the field (the third addendum, section 2) ---------- */
    party('digManeuvers', 'dig', { name: 'Engineering maneuvers', text: 'Knocking shelving down and opening a burrow mouth no longer take the turn: after either, you still make your move (each is the turn’s maneuver).' });
    party('shaftStrike', 'dig', { name: 'The Shaft: up and at them', text: 'The piece the Shaft brings up may step one square or attack at once.' },
      { type: 'act', what: 'the piece the Shaft brought up', origin: 'signature' });
    party('burrowRun', 'dig', { name: 'The burrow run', text: 'When the second burrow mouth opens, the piece nearest it keeps a move for later.' },
      { type: 'move', what: 'the piece nearest the new mouth', origin: 'doctrine', banked: true });
    party('shoring', 'dig', { group: 'ability', name: 'Shoring', text: 'An engineering ability: defends one rank higher beside ground your side altered.' });
    party('excavator', 'dig', { group: 'ability', name: 'Excavator', text: 'An engineering ability: a find dug up in a fight it fought returns 1 sanity.' });
    party('breachEngineer', 'dig', { group: 'ability', name: 'Breach Engineer', text: 'An engineering ability: a trap it clears lets a friend beside it move at once.' },
      { type: 'move', what: 'a friend beside the engineer' });
    party('subterraneanHunter', 'dig', { group: 'ability', name: 'Subterranean Hunter', text: 'An engineering ability: attacks one rank higher out of a tunnel or burrow.' });
    party('surveyor', 'dig', { group: 'ability', name: 'Surveyor', text: 'An engineering ability: its first burrow passage each fight keeps a Recon.' },
      { type: 'recon', what: 'the surveyor', banked: true });
    // The Shaft's follow-up is open when the square it comes up on has a step or an attack beside it.
    Engine.shaftFollows = (s, side, t) => Engine.DIRS.some(([dr, dc]) => {
      const r = t.r + dr, c = t.c + dc;
      if (!Engine.inBounds(s, r, c) || Engine.isLake(s, r, c)) return false;
      const q = Engine.pieceAt(s, r, c);
      return !q || q.owner !== side;
    });
    Engine.burrowRunner = (s, side, at) => nearestMover(s, side, at, null);
    defineRule({
      id: 'xDig', always: true,
      on: {
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover;
          if (ctx.side !== side || !p || !p.alive || !ctx.clearedTrap || !N(s, p, 'breachEngineer') || count(s, side, pid('breachEngineer', p)).turn >= N(s, p, 'breachEngineer')) return;
          const friends = beside(s, p, side).filter(mover).map(q => q.id).sort();
          if (!friends.length || blocked(s, side, 'breachEngineer', ctx)) return;
          fx.arm(side, { lock: { among: friends }, noAttack: true, src: 'breachEngineer', type: 'move', ownerOnly: true, standDown: true, optional: true });
          counted(s, side, pid('breachEngineer', p), fx);
          return { ids: [p.id], data: { kind: 'breach' } };
        },
        moved(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner !== side || ctx.how !== 'burrow' || !N(s, p, 'surveyor') || count(s, side, pid('surveyor', p)).fight >= N(s, p, 'surveyor')) return;
          bankIt(s, side, fx, { src: 'surveyor', type: 'recon', by: p.id });
          counted(s, side, pid('surveyor', p), fx);
          return { ids: [p.id], data: { kind: 'surveyor' }, seen: 'owner' };
        },
      },
    });

    /* ---------- The Burglars: deceive (the third addendum, section 3) ---------- */
    party('sleightStep', 'burglars', { name: 'Sleight: a quiet step', text: 'After Sleight, one of the two pieces it traded keeps a move for later in the fight, without attacking; drawing it spends the other’s. Once a fight.' },
      { type: 'move', what: 'a piece Sleight traded', origin: 'signature', banked: true });
    party('bribeMove', 'burglars', { name: 'Bribery: the first errand', text: 'A horror you buy keeps a move for later in the fight, without attacking.' },
      { type: 'move', what: 'the horror you bought', origin: 'doctrine', banked: true });
    party('catFooted', 'burglars', { group: 'ability', name: 'Cat-footed', text: 'A burglar’s ability: once a fight, when anything but a fight would reveal it while it wears a disguise, the disguise falls instead and it stays hidden.' });
    party('secondStory', 'burglars', { group: 'ability', name: 'Second Story', text: 'A burglar’s ability: once a fight, after it wins a backstab, it may move at once, without attacking.' },
      { type: 'move', what: 'the burglar that stabbed' });
    party('insideMan', 'burglars', { group: 'ability', name: 'Inside Man', text: 'A burglar’s ability: attacks one rank higher against a horror you have identified (seen, other than at the start, or narrowed to one kind).' });
    party('cutpurse', 'burglars', { group: 'ability', name: 'Cutpurse', text: 'A burglar’s ability: each horror it destroys by a backstab pays 4 silver when the fight is won.' });
    party('falseTrail', 'burglars', { group: 'ability', name: 'False Trail', text: 'A burglar’s ability: once a fight, when it wins a fight while it wore a disguise, it keeps a Recon for later.' },
      { type: 'recon', what: 'the burglar that fooled them', banked: true });
    // Sleight's quiet step: both soldiers it traded hold it, as one choice (a group: drawing one spends the other). The
    // pair is the owner's own (the bank is never shown to the other side).
    Engine.afterSleight = function afterSleight(s, side, t, fx) {
      if (!Engine.flagOn(s, side, 'sleightStep') || count(s, side, 'sleightStep').fight >= 1) return null;
      // The trade is queued before this: each square will hold the other's face, and the kept actions follow their
      // soldiers (js/engine.js trade), so the list written here is the one after the trade.
      const other = id => Engine.byId(s, id === t.a ? t.b : t.a);
      const ids = [t.a, t.b].filter(id => { const q = other(id); return q && q.alive && mover(q); });
      if (!ids.length) return null;
      const group = 'sleight' + (s.turnCount || 0);
      let list = bankOf(s, side).map(x => x.by === t.a ? Object.assign({}, x, { by: t.b }) : x.by === t.b ? Object.assign({}, x, { by: t.a }) : x);
      for (const id of ids) list = list.concat([{ src: 'sleightStep', type: 'move', by: id, noAttack: true, group }]);
      fx.memo(side, 'bank', list);
      counted(s, side, 'sleightStep', fx);
      return { ids, data: { kind: 'sleightStep' }, seen: 'owner' };
    };
    // Bribery's first errand: the horror bought keeps a move (a trap bought keeps none: it never moves).
    Engine.afterBuyoff = function afterBuyoff(s, side, p, fx) {
      if (!Engine.flagOn(s, side, 'bribeMove') || !p || !INFO[p.type] || !INFO[p.type].mover) return null;
      bankIt(s, side, fx, { src: 'bribeMove', type: 'move', by: p.id, noAttack: true });
      return { ids: [p.id], data: { kind: 'bribeMove' }, seen: 'owner' };
    };
    // Cat-footed (js/engine.js reveal): anything but a fight (or the act that must show it) would show a disguised
    // holder; the disguise falls instead, once a fight a copy. The count follows the soldier.
    Engine.GRANT_HOOKS.catFooted = function catFooted(s, p, cause) {
      if (cause === 'fight' || cause === 'act' || cause === 'paleHunger' || s.phase !== 'battle') return false;
      const n = N(s, p, 'catFooted');
      if (!n || !Engine.flagOn(s, p.owner, 'catFooted')) return false;
      const m = s.memo[p.owner] || (s.memo[p.owner] = {});
      const used = (m.catFooted && m.catFooted[soul(p)]) || 0;
      if (used >= n) return false;
      m.catFooted = Object.assign({}, m.catFooted || {}, { [soul(p)]: used + 1 });
      return true;
    };
    // Inside Man (js/engine.js growth): a horror its side has identified.
    Engine.GRANT_HOOKS.identified = (s, side, q) => !!(q && R.identified(s, side, q));
    defineRule({
      id: 'xBurglars', always: true,
      on: {
        attackResolved(s, ctx, side, fx) {
          const out = [];
          // Cutpurse: a backstab that destroys a horror.
          const a = ctx.attacker;
          if (a && a.owner === side && ctx.backstab && ctx.result === 'attacker' && N(s, a, 'cutpurse')) {
            fx.memo(side, 'cutpurse', ((s.memo[side] && s.memo[side].cutpurse) || 0) + 4 * N(s, a, 'cutpurse'));
            out.push({ ids: [a.id], data: { kind: 'cutpurse' }, seen: 'owner' });
          }
          // False Trail: a win while it wore a disguise, attacking or attacked.
          const won = ctx.result === 'attacker' ? a : ctx.result === 'defender' ? ctx.defender : null;
          const face = won === a ? ctx.attMask : ctx.defMask;
          if (won && won.owner === side && face && won.alive !== false && N(s, won, 'falseTrail') && count(s, side, pid('falseTrail', won)).fight < N(s, won, 'falseTrail')) {
            bankIt(s, side, fx, { src: 'falseTrail', type: 'recon', by: won.id });
            counted(s, side, pid('falseTrail', won), fx);
            out.push({ ids: [won.id], data: { kind: 'falseTrail' }, seen: 'owner' });
          }
          return out;
        },
        afterMove(s, ctx, side, fx) {
          // Second Story: a backstab won; the burglar may move on at once, without attacking.
          const p = ctx.mover;
          if (ctx.side !== side || !p || !p.alive || ctx.attackResult !== 'attacker' || !ctx.backstab) return;
          const n = N(s, p, 'secondStory');
          if (!n || count(s, side, pid('secondStory', p)).fight >= n || blocked(s, side, 'secondStory', ctx)) return;
          fx.arm(side, { lock: { only: p.id }, noAttack: true, src: 'secondStory', type: 'move', standDown: true, optional: true });
          counted(s, side, pid('secondStory', p), fx);
          return { ids: [p.id], data: { kind: 'secondStory' } };
        },
      },
    });

    /* ---------- The Order: death and the tide (the third addendum, section 4) ---------- */
    party('raiseChoice', 'order', { name: 'Raise: the chosen dead', text: 'The Raise stands up your strongest fallen piece by default; you may choose another fallen piece instead.' });
    party('saltbound', 'order', { group: 'ability', name: 'Saltbound', text: 'A tide-mark: defends one rank higher beside your flood. It can never draw back.' });
    party('theReturned', 'order', { group: 'ability', name: 'The Returned', text: 'A tide-mark: the first time it rises in a fight, it keeps an attack for later. Its fall costs 1 sanity more.' },
      { type: 'strike', what: 'the piece that returned', banked: true });
    party('consecrated', 'order', { group: 'ability', name: 'Consecrated', text: 'A tide-mark: once your side has read a rite in a fight, it fights one rank higher. It starts every fight revealed.' });
    party('theVessel', 'order', { group: 'ability', name: 'The Vessel', text: 'A tide-mark: the first time it falls in a fight, you recover 2 sanity. It is never raised.' });
    party('joinedInPrayer', 'order', { group: 'ability', name: 'Joined in Prayer', text: 'A tide-mark: defends one rank higher beside another tide-marked piece; with no friend beside it, it fights one rank lower.' });
    EXPANSIONS.tideMarks = ['saltbound', 'theReturned', 'consecrated', 'theVessel', 'joinedInPrayer'];
    defineRule({
      id: 'xOrder', always: true, seen: 'all',
      on: {
        fightStart(s, ctx, side, fx) {
          // Consecrated starts every fight revealed, as the Drowned do.
          const ids = [];
          for (const p of s.pieces) if (p.owner === side && p.alive && N(s, p, 'consecrated') && fx.reveal(p.id, 'start')) ids.push(p.id);
          return ids.length ? { ids, data: { kind: 'consecrated' } } : undefined;
        },
        entered(s, ctx, side, fx) {
          // The Returned: its first rising in a fight keeps an attack (one for each copy, one rising each).
          const p = ctx.piece;
          if (s.phase !== 'battle' || !p || p.owner !== side || !mover(p) || !N(s, p, 'theReturned') || count(s, side, pid('theReturned', p)).fight >= N(s, p, 'theReturned')) return;
          bankIt(s, side, fx, { src: 'theReturned', type: 'strike', by: p.id, attackOnly: true, optional: true, standDown: true });
          counted(s, side, pid('theReturned', p), fx);
          return { ids: [p.id], data: { kind: 'returned' }, seen: 'owner' };
        },
      },
    });

    /* ---------- The Kennel: numbers (the third addendum, section 5) ---------- */
    party('whistleManeuver', 'kennel', { name: 'The Whistle: a maneuver', text: 'The Whistle no longer takes the turn: after the dogs step, you still make your move (it is the turn’s maneuver). Choose a square once to see the steps, again to whistle.' });
    party('burrower', 'kennel', { group: 'ability', name: 'Burrower', text: 'A pack ability: it may pass through a square holding a pile of your dogs, to the square beyond, as one step.' });
    party('packGuard', 'kennel', { group: 'ability', name: 'Pack Guard', text: 'A pack ability: defends one rank higher while another dog stands beside it.' });
    party('scentOfBlood', 'kennel', { group: 'ability', name: 'Scent of Blood', text: 'A pack ability: attacks one rank higher against a horror you have identified.' });
    party('runt', 'kennel', { group: 'ability', name: 'Runt', text: 'A pack ability: defends one rank higher against a higher rank while a friend stands beside it.' });
    party('denMother', 'kennel', { group: 'ability', name: 'Den Mother', text: 'A pack ability: once a fight, when it falls, the next piece in the kennel comes out at once as well.' });
    party('packLeader', 'kennel', { group: 'ability', name: 'Pack Leader', text: 'A pack ability: once a fight, after it moves, each dog within two squares of it steps one square toward it.' });
    // Den Mother: its fall calls one more out of the kennel, in the kennel rule's own call (js/rules.js), so the two
    // never read the same count.
    Engine.denMotherCall = function denMotherCall(s, side, p, fx) {
      if (s.phase !== 'battle' || !p || p.owner !== side || !N(s, p, 'denMother') || count(s, side, pid('denMother', p)).fight >= N(s, p, 'denMother')) return 0;
      counted(s, side, pid('denMother', p), fx);
      return 1;
    };
    defineRule({
      id: 'xKennel', always: true, seen: 'all',
      on: {
        afterMove(s, ctx, side, fx) {
          // Pack Leader: the dogs near it close on it.
          const p = ctx.mover;
          if (ctx.side !== side || !p || !p.alive || p.r < 0 || !N(s, p, 'packLeader') || count(s, side, pid('packLeader', p)).fight >= N(s, p, 'packLeader')) return;
          const pk = s.mods[side].pack || [];
          const near = mine(s, side).filter(q => q.id !== p.id && q.r >= 0 && pk.indexOf(q.type) >= 0 && dist(p, q) <= 2).map(q => q.id);
          if (!near.length || !Engine.whistlePlan) return;
          const plan = Engine.whistlePlan(s, side, p.r, p.c, near);
          if (!plan.length) return;
          const notDog = Engine.TYPES.filter(x => pk.indexOf(x) < 0);
          for (const st of plan) {
            if (st.pile) fx.pile(st.id, st.pile);
            else fx.shift(st.id, st.r, st.c, 'whistle');
            if (!s.mods[side].unreadable) fx.learn(opponent(side), st.id, notDog, 'packLeader');
          }
          counted(s, side, pid('packLeader', p), fx);
          return { ids: [p.id].concat(plan.map(x => x.id)), data: { kind: 'packLeader', n: plan.length } };
        },
      },
    });

    /* ---------- The Asylum: understand and manipulate (the third addendum, section 6) ---------- */
    // The global sanity rebalance (docs/SANITY.md section 22): its levers live in js/content.js (SANITY_REBALANCE,
    // applySanity, put in force with the run's flags); the stare's change is the stare rule's (js/rules.js).
    defineFlag('sanityRebalance', { group: 'core', standard: true, name: 'The sanity rebalance', text: 'An Eye, or a revealed Cyclops, stares only at a piece of yours that moved this turn and stands beside it: a piece left beside it is not paid for again. Seeing a horror costs on Floors III and IV what it costs on I and II, on V what it cost on III, and on VI as before. From Floor IV down, each new floor restores what it adds to your limit. Each floor’s printed lines say so.' });
    // The occult overhaul's sanity foundation (docs/SANITY.md section 23) is a rule of the game, not a flag: its numbers
    // live in js/content.js (SANITY, routLines, routedBy, listenerCharge), read by js/run.js.
    party('committalConsent', 'asylum', { standard: true, name: 'Committal: your word', text: 'A strapped-down horror whose loss has come does not turn at once: it stays strapped down while you authorise its committal (L), paying its sanity, or decline it (R), paying nothing. An offer not answered by the end of your next turn is declined.' });
    party('committalRecords', 'asylum', { name: 'Committal: a record for each', text: 'Each horror the Restraint straps down keeps its own record: a second Restraint never overwrites the first, and each commits when its loss comes.' });
    party('clinicalInsight', 'asylum', { name: 'Clinical Insight', text: 'Once a turn, when your reconnaissance identifies a horror you had never identified, the piece nearest it keeps a free step for later. Horrors known as the fight starts never count.' },
      { type: 'step', what: 'the piece nearest the horror identified', origin: 'doctrine', banked: true });
    party('admissionAbility', 'asylum', { name: 'Admission: what it knew', text: 'Admitting a horror, you may pay 4 sanity more for it to keep one ability: one it held, or one your study of its kind finds.' });
    party('observation', 'asylum', { group: 'ability', name: 'Observation', text: 'A clinical ability: attacks one rank higher against a horror you have learned anything of (seen in the fight, or a pencil mark).' });
    party('clinicalDetachment', 'asylum', { group: 'ability', name: 'Clinical Detachment', text: 'A clinical ability: while it stands, the first horror sighted in a fight that would cost sanity costs none.' });
    party('attendantsGrip', 'asylum', { group: 'ability', name: 'Attendant’s Grip', text: 'A clinical ability: it counts twice toward holding a horror down.' });
    party('treatmentResponse', 'asylum', { group: 'ability', name: 'Treatment Response', text: 'A clinical ability: once a turn, after it destroys a held horror, it may move at once, without attacking.' },
      { type: 'move', what: 'the piece that treated the horror' });
    party('specimenNotes', 'asylum', { group: 'ability', name: 'Specimen Notes', text: 'A clinical ability: when a fight is won, recover 1 sanity for each of your mutated pieces still standing.' });
    party('compulsion', 'asylum', { group: 'ability', name: 'Compulsion', text: 'A clinical ability: once a fight, when your side Restrains or Seizes a horror, it keeps a Recon for later.' },
      { type: 'recon', what: 'the piece with Compulsion', banked: true });
    const RECON_ACTS = ['probe', 'drawBanked', 'jemmy', 'survey', 'scout', 'dispatch', 'eyes'];
    // Every horror its side has identified (Clinical Insight's ledger: one counted once, however often it hides again).
    const identifiedIds = (s, side) => s.pieces.filter(q => q.owner === opponent(side) && q.alive && INFO[q.type] && INFO[q.type].mover && R.identified(s, side, q)).map(q => q.id);
    const noteSeen = (s, side, fx) => {
      const seen = (s.memo[side] && s.memo[side].insight) || [];
      const now = identifiedIds(s, side).filter(id => seen.indexOf(id) < 0);
      if (now.length) fx.memo(side, 'insight', seen.concat(now));
      return now;
    };
    defineRule({
      id: 'xAsylum', always: true,
      on: {
        fightStart(s, ctx, side, fx) { if (Engine.flagOn(s, side, 'clinicalInsight')) noteSeen(s, side, fx); },
        afterMove(s, ctx, side, fx) {
          if (Engine.flagOn(s, side, 'clinicalInsight')) noteSeen(s, side, fx);
          // Treatment Response: the horror it destroyed was held.
          const p = ctx.mover, t = s.memo[side] && s.memo[side].treatResp;
          if (ctx.side !== side || !p || !p.alive || !t || t.id !== p.id || t.turn !== s.turnCount) return;
          fx.memo(side, 'treatResp', null);
          const n = N(s, p, 'treatmentResponse');
          if (!n || count(s, side, pid('treatmentResponse', p)).turn >= n || blocked(s, side, 'treatmentResponse', ctx)) return;
          fx.arm(side, { lock: { only: p.id }, noAttack: true, src: 'treatmentResponse', type: 'move', standDown: true, optional: true });
          counted(s, side, pid('treatmentResponse', p), fx);
          return { ids: [p.id], data: { kind: 'treatmentResponse' } };
        },
        attackResolved(s, ctx, side, fx) {
          const a = ctx.attacker, d = ctx.defender;
          if (!a || a.owner !== side || ctx.result !== 'attacker' || !d || !N(s, a, 'treatmentResponse')) return;
          if (Engine.heldNow(s, d) || Engine.heldDown(s, d)) fx.memo(side, 'treatResp', { id: a.id, turn: s.turnCount });
        },
        turnEnd(s, ctx, side, fx) { if (Engine.flagOn(s, side, 'clinicalInsight')) noteSeen(s, side, fx); },
        acted(s, ctx, side, fx) {
          if (ctx.side !== side) return;
          const out = [];
          // Clinical Insight: a reconnaissance that identified a horror never identified before.
          if (Engine.flagOn(s, side, 'clinicalInsight')) {
            const fresh = noteSeen(s, side, fx);
            // A restraint whose Unfinished Casebook showed horrors (batch I5) is reconnaissance too.
            const recon = RECON_ACTS.indexOf(ctx.action) >= 0 || !!(Engine.casebookRead && Engine.casebookRead(s, side, ctx.action));
            if (fresh.length && recon && count(s, side, 'clinicalInsight').turn < 1) {
              const h = Engine.byId(s, fresh[0]), q = h && nearestMover(s, side, h, null);
              if (q) {
                bankIt(s, side, fx, { src: 'clinicalInsight', type: 'step', by: q.id, free: true });
                counted(s, side, 'clinicalInsight', fx);
                out.push({ ids: [q.id], data: { kind: 'insight' }, seen: 'owner' });
              }
            }
          }
          // Compulsion: the side manipulated a horror.
          if (ctx.action === 'restraint' || ctx.action === 'seize') {
            let list = bankOf(s, side);
            for (const p of mine(s, side)) {
              const n = N(s, p, 'compulsion');
              if (!n || count(s, side, pid('compulsion', p)).fight >= n) continue;
              list = list.concat([{ src: 'compulsion', type: 'recon', by: p.id }]);
              counted(s, side, pid('compulsion', p), fx);
              out.push({ ids: [p.id], data: { kind: 'compulsion' }, seen: 'owner' });
            }
            if (out.some(e => e.data.kind === 'compulsion')) fx.memo(side, 'bank', list);
          }
          return out;
        },
      },
    });

    /* ---------- The Works: power stored and released (the third addendum, section 7) ---------- */
    // The rhythm under two actions (docs/EXPEDITION_AUDIT.md): an engine that waits builds a steam for each action its
    // side took that turn, so the wait pays as it did when a turn was one action (js/rules.js, the steam rule).
    party('steamActs', 'works', { name: 'Steam for every action', text: 'An engine that waits builds one steam for each action its side took that turn, not one a turn.' });
    // The fittings: each a flag, fitted at the Workshop under it (js/run.js fittingsFor), an engine's alone.
    party('pressureChamber', 'works', { group: 'ability', name: 'Pressure Chamber', text: 'A fitting: the engine holds one more steam (full steam is four).' });
    party('reinforcedPiston', 'works', { group: 'ability', name: 'Reinforced Piston', text: 'A fitting: at full steam the engine attacks one rank higher.' });
    party('counterweight', 'works', { group: 'ability', name: 'Counterweight', text: 'A fitting: while the engine holds steam (it has stood still), it defends one rank higher.' });
    party('emergencyValve', 'works', { group: 'ability', name: 'Emergency Valve', text: 'A fitting: when the engine’s attack would lose, it may vent two steam or more and draw back instead.' });
    party('auxiliaryDrive', 'works', { group: 'ability', name: 'Auxiliary Drive', text: 'A fitting: on a turn it rests, the engine holding two steam or more may still step one square.' });
    party('salvageArm', 'works', { group: 'ability', name: 'Salvage Arm', text: 'A fitting: each trap the engine clears returns one part more when the fight is won.' });
    party('synchronizedGears', 'works', { group: 'ability', name: 'Synchronized Gears', text: 'A fitting: once a turn, after a steam-powered action of the engine (a full-steam attack, the Flywheel, Overdrive), each engine beside it gains one steam.' });
    EXPANSIONS.fittings = ['pressureChamber', 'reinforcedPiston', 'counterweight', 'emergencyValve', 'auxiliaryDrive', 'salvageArm', 'synchronizedGears'];
    // Emergency Valve: a draw-back paid in steam (the engine asks every rescue rule held, in order).
    defineRule({
      id: 'emergencyValve', quirk: 'emergencyValve',
      rescue(s, ctx, side) {
        const p = ctx.attacker;
        if (!p || p.owner !== side || ctx.result !== 'defender' || (ctx.steam || 0) < 2 || !N(s, p, 'emergencyValve')) return null;
        p.steam = 0;   // vented (the attack has already spent it)
        return { ids: [p.id, ctx.defender.id], data: { kind: 'withdraw', type: p.type, source: 'emergencyValve' } };
      },
    });
    // Synchronized Gears: steam shared out after a steam-powered action.
    const shareSteam = (s, side, p, fx) => {
      const n = N(s, p, 'synchronizedGears');
      if (!n || count(s, side, pid('synchronizedGears', p)).turn >= 1) return null;
      const near = beside(s, p, side).filter(q => Engine.isEngine(s.mods[side], q.type, q.quirks) && (q.steam || 0) < Engine.steamCap(s, q));
      if (!near.length) return null;
      for (const q of near) fx.steam(q.id, Math.min(Engine.steamCap(s, q), (q.steam || 0) + n));
      counted(s, side, pid('synchronizedGears', p), fx);
      return { ids: [p.id].concat(near.map(q => q.id)), data: { kind: 'gears', n: near.length } };
    };
    defineRule({
      id: 'xWorks', always: true, seen: 'all',
      on: {
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover, out = [];
          if (ctx.side !== side || !p) return;
          // Salvage Arm: a trap cleared.
          if (ctx.clearedTrap && N(s, p, 'salvageArm')) fx.memo(side, 'salvageArm', ((s.memo[side] && s.memo[side].salvageArm) || 0) + N(s, p, 'salvageArm'));
          if (ctx.steamed && ctx.attack && p.alive) { const e = shareSteam(s, side, p, fx); if (e) out.push(e); }
          return out;
        },
        acted(s, ctx, side, fx) {
          if (ctx.side !== side || (ctx.action !== 'flywheel' && ctx.action !== 'overdrive')) return;
          const id = ctx.action === 'flywheel' ? ctx.target && ctx.target.by : ctx.target;
          const p = typeof id === 'string' ? Engine.byId(s, id) : null;
          return p && p.alive ? shareSteam(s, side, p, fx) : undefined;
        },
      },
    });

    /* ---------- The Watch: ground held (the third addendum, section 8) ---------- */
    party('wireRedraw', 'watch', { name: 'Draw the Wire: again', text: 'Once Draw the Wire is spent, the wire may be drawn once more in the fight: to reconnect it after an anchor falls, or to move a standing wire to new anchors. One wire at a time. Each Extended Spool on a living trap adds one more.' });
    party('advanceLine', 'watch', { name: 'Advance the Line', text: 'Once a turn, after a vault attack wins, the vaulted trap keeps a free step for later in the fight.' },
      { type: 'step', what: 'the vaulted trap', banked: true });
    party('grateSteps', 'watch', { name: 'Drop Grate: its own steps', text: 'A Drop Grate no longer moves as Creeping does: each copy keeps a free step for the fight instead, and a step reveals the trap. Creeping is unchanged.' },
      { type: 'step', what: 'the Drop Grate', banked: true });
    party('volumeGuard', 'watch', { name: 'The Volume’s guard', text: 'A trap beside your book holds its post: it steps only to another square beside it.' });
    // The refits (fitted at the Trapworks, js/run.js trapFittingsFor), a trap's alone.
    party('reinforcedSpring', 'watch', { group: 'ability', name: 'Reinforced Spring', text: 'A refit: the first time in each fight a 3 would clear this trap, the trap holds: both stand, revealed. Each copy, once more.' });
    party('ratchet', 'watch', { group: 'ability', name: 'Ratchet', text: 'A refit: each time this trap destroys an attacker, it keeps a free step for later in the fight.' },
      { type: 'step', what: 'the trap with the ratchet', banked: true });
    party('falseHousing', 'watch', { group: 'ability', name: 'False Housing', text: 'A refit: the first time a rule (not a fight) would reveal this hidden trap, it stays hidden. Each copy, once more a fight.' });
    party('signalBell', 'watch', { group: 'ability', name: 'Signal Bell', text: 'A refit: when this trap destroys an attacker, learn which hidden horrors near where the attacker started are rank 4 or higher, one square further for each copy (with a Bell Snare, its reach grows).' });
    party('trapCounterweight', 'watch', { group: 'ability', name: 'Counterweight (trap)', text: 'A refit: your movers beside this trap defend one rank higher.' });
    party('extendedSpool', 'watch', { group: 'ability', name: 'Extended Spool', text: 'A refit: while this trap stands, the wire may be drawn once more in the fight (to reconnect or move it).' });
    party('foldingMechanism', 'watch', { group: 'ability', name: 'Folding Mechanism', text: 'A refit: when this trap may move, it may step one square diagonally, once a fight a copy.' });
    EXPANSIONS.refits = ['reinforcedSpring', 'ratchet', 'falseHousing', 'signalBell', 'trapCounterweight', 'extendedSpool', 'foldingMechanism'];
    const trapsOf = (s, side) => s.pieces.filter(p => p.owner === side && p.alive && p.type === 'mine' && p.r >= 0);
    // Draw the Wire's redraws left: one under wireRedraw, one for each Extended Spool on a living trap, less those drawn.
    Engine.wireRedraws = (v, side) => {
      const m = v.mods && v.mods[side];
      // No wire to redraw where Draw the Wire is not held (the Lamplighters: "no wire").
      if (!m || !m.layLine || m.drawWire === false) return 0;
      const spool = trapsOf(v, side).reduce((n, p) => n + (p.quirks && p.quirks.length ? N(v, p, 'extendedSpool') : 0), 0);
      // The catalog's Spool of Black Wire and the Watchman's Reel add theirs (js/catalog-relics.js wireExtra).
      const have = (m.xf_wireRedraw ? 1 : 0) + spool + (Engine.wireExtra ? Engine.wireExtra(v, side) : 0);
      if (!have) return 0;
      // A redraw follows the wire's own drawing (the first is Draw the Wire itself).
      const drawn = !!(v.memo[side] && v.memo[side].wire) || !((v.uses && v.uses[side] && v.uses[side].drawWire) > 0);
      return drawn ? Math.max(0, have - ((v.memo[side] && v.memo[side].wireRedrawn) || 0)) : 0;
    };
    // The Spare Spool (a Watch relic, mods.wireSegments): once the wire is drawn, each copy draws one more segment in the
    // fight between another pair of aligned traps. The segments stand together; each breaks when one of its traps falls.
    party('wireSegments', 'watch', { group: 'relic', standard: true, name: 'The Spare Spool', text: 'A Watch relic: once the wire is drawn, each copy of the Spare Spool draws it once more in the fight between another pair of aligned traps. Every segment stands at once and breaks alone when one of its traps falls.' });
    Engine.wireSegments = (v, side) => {
      const m = v.mods && v.mods[side];
      if (!m || !m.layLine || !m.wireSegments || !m.xf_wireSegments) return 0;
      const mem = v.memo && v.memo[side];
      // A segment follows the wire's own drawing.
      if (!(mem && mem.wire) && (v.uses && v.uses[side] && v.uses[side].drawWire) > 0) return 0;
      return Math.max(0, Engine.copies(m, 'wireSegments') - ((mem && mem.wireSegDrawn) || 0));
    };
    // False Housing: a rule's look at a hidden trap is turned aside (counted in the memo: the horrors' view holds it).
    Engine.GRANT_HOOKS.falseHousing = (s, p, cause) => {
      if (cause === 'fight' || cause === 'act' || cause === 'start' || cause === 'paleHunger' || s.phase !== 'battle' || !p.quirks || !p.quirks.length) return false;
      const n = N(s, p, 'falseHousing');
      if (!n || !Engine.flagOn(s, p.owner, 'falseHousing')) return false;
      const m = s.memo[p.owner] || (s.memo[p.owner] = {});
      const used = (m.falseHousing && m.falseHousing[p.id]) || 0;
      if (used >= n) return false;
      m.falseHousing = Object.assign({}, m.falseHousing || {}, { [p.id]: used + 1 });
      return true;
    };
    // Reinforced Spring: a sapper's clearance held (a combat stage, after the barbs).
    defineRule({
      id: 'reinforcedSpring', mod: 'xf_reinforcedSpring', seen: 'all',
      flag: { name: 'spring', of: (s, p) => p.type === 'mine' && !!(p.quirks && p.quirks.length) && N(s, p, 'reinforcedSpring') > (((s.memo[p.owner] || {}).springs || {})[p.id] || 0) },
      combat: {
        stage: 'barbed',
        active: o => !!(o.defFlags && o.defFlags.spring),
        apply(r, att, def) {
          if (def !== 'mine') return r;
          return r === 'attacker' ? 'held' : r === 'both' ? 'defender' : r;
        },
      },
      on: {
        attackResolved(s, ctx, side, fx) {
          const d = ctx.defender;
          if (!d || d.owner !== side || !ctx.by || ctx.by.indexOf('reinforcedSpring') < 0) return;
          const sp = Object.assign({}, (s.memo[side] && s.memo[side].springs) || {});
          sp[d.id] = (sp[d.id] || 0) + 1;
          fx.memo(side, 'springs', sp);
          return { ids: [d.id], data: { kind: 'spring' } };
        },
      },
    });
    defineRule({
      id: 'xWatch', always: true, seen: 'all',
      on: {
        fightStart(s, ctx, side, fx) {
          // Drop Grate's own steps.
          if (!Engine.flagOn(s, side, 'grateSteps')) return;
          let list = bankOf(s, side);
          const ids = [];
          let steps = 0;
          for (const p of trapsOf(s, side)) {
            const n = N(s, p, 'dropGrate');
            if (!(n > 0)) continue;
            // One counted entry a trap (n copies), never a list as long as the count.
            list = list.concat([Object.assign({ src: 'grateSteps', type: 'step', by: p.id, free: true }, n > 1 ? { n } : {})]);
            ids.push(p.id);
            steps = Math.min(Engine.MANY, steps + n);
          }
          if (!ids.length) return;
          fx.memo(side, 'bank', list);
          return { ids: [], data: { kind: 'grate', n: steps }, seen: 'owner' };
        },
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover;
          if (ctx.side !== side || !p) return;
          // Folding Mechanism: a diagonal step spends a fold.
          if (ctx.diagonal && p.type === 'mine') fx.memo(side, 'folds', Object.assign({}, s.memo[side].folds || {}, { [p.id]: (((s.memo[side].folds || {})[p.id]) || 0) + 1 }));
          // Advance the Line: a won vault, once a turn.
          if (!ctx.vault || !Engine.flagOn(s, side, 'advanceLine') || (ctx.attackResult !== 'attacker' && ctx.attackResult !== 'capture') || !ctx.from) return;
          if (count(s, side, 'advanceLine').turn >= 1) return;
          const mr = (ctx.from[0] + p.r) / 2, mc = (ctx.from[1] + p.c) / 2;
          const trap = Number.isInteger(mr) && Number.isInteger(mc) ? Engine.pieceAt(s, mr, mc) : null;
          if (!trap || trap.owner !== side || trap.type !== 'mine') return;
          bankIt(s, side, fx, { src: 'advanceLine', type: 'step', by: trap.id, free: true });
          counted(s, side, 'advanceLine', fx);
          return { ids: [trap.id], data: { kind: 'advanceLine' }, seen: 'owner' };
        },
        killed(s, ctx, side, fx) {
          // The Ratchet: a trap that destroys an attacker keeps a free step for each copy.
          const k = ctx.killer, v = ctx.piece;
          if (!k || k.owner !== side || k.type !== 'mine' || !k.alive || !v || v.owner === side || !N(s, k, 'ratchet')) return;
          const n = N(s, k, 'ratchet');
          fx.memo(side, 'bank', bankOf(s, side).concat([Object.assign({ src: 'ratchet', type: 'step', by: k.id, free: true }, n > 1 ? { n } : {})]));
          return { ids: [k.id], data: { kind: 'ratchet' }, seen: 'owner' };
        },
        moved(s, ctx, side, fx) {
          // A Drop Grate that takes a kept step shows itself, as its own move does.
          const p = ctx.piece;
          if (!p || p.owner !== side || p.type !== 'mine' || ctx.how !== 'bank' || p.revealed || !N(s, p, 'dropGrate')) return;
          fx.reveal(p.id, 'act');
        },
      },
    });

    /* ---------- Mutations and rites: actions with a price (the first addendum, section 7) ---------- */
    // Each mutation keeps its drawback (Gills never draws back; Many-jointed fields on the front row; Lidless costs a
    // sanity a fight; Pale Hunger starts face up); its action form is a flag of its own.
    const mutation = (id, f, grant) => {
      defineFlag(id, Object.assign({ group: 'mutation' }, f));
      if (grant) defineGrant(id, Object.assign({ origin: 'mutation' }, grant));
      (EXPANSIONS.mutationForms = EXPANSIONS.mutationForms || []).push(id);
    };
    mutation('gillsStep', { name: 'Gills: through the water', text: 'Once a fight, after a piece with Gills moves onto water without attacking, it may step one square more at once, without attacking.' },
      { type: 'step', what: 'the piece with Gills' });
    mutation('manyJointedStrike', { name: 'Many-jointed: the diagonal Strike', text: 'Once a fight, after a Many-jointed piece moves without attacking, it may attack one square diagonally at once.' },
      { type: 'strike', what: 'the Many-jointed piece' });
    mutation('lidlessWatch', { name: 'Lidless: the unblinking eye', text: 'Once a fight, when a Lidless piece ends a move beside a hidden horror, it keeps a Recon for later in the fight.' },
      { type: 'recon', what: 'the Lidless piece', banked: true });
    mutation('paleHungerAdvance', { name: 'Pale Hunger: the hunt goes on', text: 'Once a fight, after the attack of a piece with Pale Hunger destroys a hidden horror, it may step one square and then attack.' },
      { type: 'advance', what: 'the piece with Pale Hunger' });
    // The rites that buy an action (one flag: riteActions; js/content.js RITES, priced per reading in sanity).
    defineFlag('riteActions', { group: 'rite', name: 'Rites that buy actions', text: 'Three rites join the Tide-Book and the Reading Room: The Hastened Step (a piece keeps a free step), The Drawn Blade (a piece keeps an attack), The Opened Eye (a piece keeps a Recon). Each reading costs its sanity.' });
    defineGrant('riteActions', { type: 'act', origin: 'rite', what: 'the piece the rite names', banked: true });
    EXPANSIONS.actionRites = { hastenedStep: { type: 'step', free: true }, drawnBlade: { type: 'strike', attackOnly: true, optional: true, standDown: true }, openedEye: { type: 'recon' } };
    defineRule({
      id: 'xMutations', always: true, seen: 'all',
      on: {
        afterMove(s, ctx, side, fx) {
          const p = ctx.mover, out = [];
          if (ctx.side !== side || !p || !p.alive || p.r < 0) return;
          const once = id => count(s, side, pid(id, p)).fight < 1;
          if (!ctx.attack && Engine.flagOn(s, side, 'gillsStep') && Engine.abilityHeld(s, p, 'gills') && Engine.isLake(s, p.r, p.c) && once('gillsStep') && !blocked(s, side, 'gillsStep', ctx)) {
            fx.arm(side, { lock: { only: p.id }, oneStep: true, noAttack: true, src: 'gillsStep', type: 'step', standDown: true, optional: true });
            counted(s, side, pid('gillsStep', p), fx);
            out.push({ ids: [p.id], data: { kind: 'gillsStep' } });
          } else if (!ctx.attack && Engine.flagOn(s, side, 'manyJointedStrike') && Engine.abilityHeld(s, p, 'manyJointed') && once('manyJointedStrike') && !blocked(s, side, 'manyJointedStrike', ctx)) {
            fx.arm(side, { lock: { only: p.id }, attackOnly: true, diagonalOnly: true, src: 'manyJointedStrike', type: 'strike', standDown: true, optional: true });
            counted(s, side, pid('manyJointedStrike', p), fx);
            out.push({ ids: [p.id], data: { kind: 'jointedStrike' } });
          } else if (ctx.attack && (ctx.attackResult === 'attacker' || ctx.attackResult === 'capture') && Engine.flagOn(s, side, 'paleHungerAdvance') && Engine.abilityHeld(s, p, 'paleHunger') &&
              ctx.defenderId && once('paleHungerAdvance') && !blocked(s, side, 'paleHungerAdvance', ctx)) {
            if (ctx.defWasRevealed === false) {
              fx.arm(side, { lock: { only: p.id }, oneStep: true, noAttack: true, src: 'paleHungerAdvance', type: 'advance', standDown: true, optional: true,
                then: { attackOnly: true, type: 'strike', optional: true, standDown: true } });
              counted(s, side, pid('paleHungerAdvance', p), fx);
              out.push({ ids: [p.id], data: { kind: 'hunger' } });
            }
          }
          // Lidless: a Recon kept beside a hidden horror.
          if (Engine.flagOn(s, side, 'lidlessWatch') && Engine.abilityHeld(s, p, 'lidless') && once('lidlessWatch') &&
              Engine.DIRS.some(([dr, dc]) => { const q = Engine.pieceAt(s, p.r + dr, p.c + dc); return q && q.owner !== side && q.alive && !q.revealed; })) {
            bankIt(s, side, fx, { src: 'lidlessWatch', type: 'recon', by: p.id });
            counted(s, side, pid('lidlessWatch', p), fx);
            out.push({ ids: [p.id], data: { kind: 'lidless' }, seen: 'owner' });
          }
          return out;
        },
      },
    });

    /* ---------- The reward mix and the horrors' grants (the second addendum, section 9; the first, section 7) ---------- */
    defineFlag('complementDraw', { group: 'reward', name: 'The complement draw', text: 'The trader’s second common relic and the Dig’s second find lean toward relics of a kind you do not hold yet (another dimension of power). The other cards are drawn as before.' });
    defineFlag('horrorGrants', { group: 'horrors', name: 'The horrors earn actions', text: 'In an elite or master fight the strongest horror fights with Relentless, and a master’s next keeps an attack for later (Readied Blade). Their earned actions wait their turn as yours do, and they draw what they keep.' });
    Engine.horrorGrants = (g, kind) => {
      if (kind !== 'elite' && kind !== 'boss') return [];
      const m = g.mods.enemy;
      // The abilities the horrors hold play under their own flags, on the horrors' side (Engine.quirkN).
      m.xf_grants = 1; m.xf_horrorGrants = 1; m.xf_relentless = 1;
      if (kind === 'boss') m.xf_readiedBlade = 1;
      const top = g.pieces.filter(p => p.owner === 'enemy' && p.type !== 'banner' && INFO[p.type] && INFO[p.type].mover)
        .sort((a, b) => rank(b) - rank(a) || (a.id < b.id ? -1 : 1));
      const out = [];
      if (top[0]) { top[0].quirks = (top[0].quirks || []).concat(['relentless']); out.push(top[0].id); }
      if (kind === 'boss' && top[1]) { top[1].quirks = (top[1].quirks || []).concat(['readiedBlade']); out.push(top[1].id); }
      return out;
    };

    Object.assign(Engine, { EXPANSIONS });
    return Engine;
  };
});
