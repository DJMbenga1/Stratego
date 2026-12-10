/* None of Us May Wake: rites as a progression (the occult overhaul, Milestone 4; docs/OCCULT_OVERHAUL.md section 6).
 *
 * Rules of the game, with no flag. The rites' printed lines, prices, grades and classification are in js/content.js
 * (RITES, RITE_FORMS, RITE_CLASS); the run buys, keeps and pays for them (js/run.js); here is what each new rite does
 * when it is read (Engine.RITE_DEFS, read by the rite action in js/rules.js), what the developed forms of the six first
 * rites add (Engine.RITE_FORM_HOOKS and the rules below), and the rules that resolve a rite later in the fight (the
 * Witness Below's guess, the Unfinished Gesture, the Procession of the Dead, the ranks a rite lays on a soldier).
 *
 * Every reading is one of the fight's readings (mods.rite): an action a rite keeps goes to the bank (js/revisions.js)
 * or is armed as an extra move, and never reads another rite. The form a rite is read in is the run's to say
 * (memo.riteForms, private to the player's side). */
(function (root, factory) {
  const install = factory();
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.FD.Engine);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return function install(Engine) {
    if (Engine.RITE_DEFS) return Engine;
    const { INFO, defineRule, defineGrant } = Engine;
    const opponent = side => (side === 'player' ? 'enemy' : 'player');
    // What the rites keep, in the grant registry (js/grants.js; docs/ACTION_ECONOMY.md section 1): its kind and who may
    // take it, for the hint under the board. A kept action's own type, where a rite keeps two kinds, is its own.
    for (const [src, type, what] of [
      ['borrowedStep', 'move', 'the piece the rite named'], ['stolenSecond', 'act', 'the piece the rite named'],
      ['borrowedEye', 'recon', 'the piece the rite named'], ['teethBeneath', 'step', 'the trap the rite named'],
      ['namelessPursuit', 'advance', 'the piece the rite showed'], ['hourWithoutEnd', 'again', 'any pieces'],
      ['procession', 'act', 'a piece that stood up again'], ['unfinishedGesture', 'strike', 'the piece whose attack won'],
      ['trueName', 'move', 'the surviving attacker'], ['clearedAisle', 'step', 'a 3'], ['misplacedBook', 'step', 'the piece beside your book'],
      ['exchangedFaces', 'recon', 'any piece'], ['lateHour', 'step', 'any piece'],
      ['openVein', 'move', 'a piece with a mutation'], ['geometryTeeth', 'step', 'the trap that destroyed a horror'],
    ]) if (defineGrant && !Engine.GRANT_SOURCES[src]) defineGrant(src, { type, origin: 'rite', what, banked: true });
    const memoOf = (s, side) => (s.memo && s.memo[side]) || {};
    const movesOf = (s, side) => (s.moves && s.moves[side]) || 0;
    const mover = p => !!(p && INFO[p.type] && INFO[p.type].mover);
    // A side's soldiers on the board (a mover, alive, on a square).
    const onBoard = (s, side) => s.pieces.filter(p => p.owner === side && p.alive && p.r != null && p.r >= 0 && mover(p));
    const beside = (s, p) => Engine.DIRS.map(([dr, dc]) => Engine.pieceAt(s, p.r + dr, p.c + dc)).filter(Boolean);
    const rawBank = (s, side) => memoOf(s, side).bank || [];
    const keep = (s, side, fx, entries) => fx.memo(side, 'bank', rawBank(s, side).concat(entries));
    const named = (id, list) => list.map(p => ({ id, piece: p.id }));
    // The tactics a side holds: its mod keys whose grant is a tactic's (js/grants.js; each tactic has one key).
    const tacticKeys = (s, side) => Object.keys((s.mods && s.mods[side]) || {}).filter(k => (Engine.GRANT_SOURCES[k] || {}).origin === 'tactic' && Engine.copies(s.mods[side], k) > 0).sort();
    const mutated = p => !!(Engine.mutationsOf && Engine.mutationsOf(p) > 0);
    // The fallen of a side that may stand up again: never the Volume, a piece of a fight only, or the Vessel.
    const fallen = (s, side) => s.pieces.filter(p => p.owner === side && !p.alive && p.type !== 'banner' && !p.temp && !Engine.abilityHeld(s, p, 'theVessel'));
    const doorShut = (s, side) => !!(s.mods[side] && s.mods[side].doorThatCloses);
    // The accessions' rites: a side's fallen (never the Volume or a piece of a fight only), its frost, its rope, its top rank.
    const fallenOf = (s, side) => s.pieces.filter(p => p.owner === side && !p.alive && p.type !== 'banner' && !p.temp).length;
    // The Vigil's Frost: the reader's list of frosts, those still holding (their ranks), the ranks still to freeze.
    const frostList = (s, side) => memoOf(s, side).vigil || [];
    const frostNow = (s, side) => { const n = fallenOf(s, opponent(side)); return frostList(s, side).filter(V => n < V.until).map(V => V.rank); };
    const frostOpen = (s, side) => { const ranks = Engine.liveRanksPublic(s, opponent(side)), held = frostNow(s, side); const open = ranks.filter(r => held.indexOf(r) < 0); return ranks.length - open.length + 1 < ranks.length ? open : []; };
    const hostMovers = (s, side) => s.pieces.filter(p => p.owner === side && !p.temp && mover(p));
    const topRank = (s, side) => hostMovers(s, side).reduce((m, p) => Math.max(m, INFO[p.type].rank), 0);
    // R: the rope as it now stands (a reading's own, before its memo is written; else the memo's).
    function ropeClimb(s, side, fx, R = memoOf(s, side).rope) {
      const foe = opponent(side), all = hostMovers(s, foe);
      if (!R || R.done || !all.length || all.filter(p => !p.alive).length < R.frac * all.length) return [];
      fx.memo(side, 'rope', { done: true });
      const out = [];
      for (const b of s.pieces) if (b.owner === foe && b.alive && b.type === 'banner' && !b.revealed && fx.reveal(b.id, 'rule')) out.push(b.id);
      return out;
    }

    const RITE_DEFS = {
      /* ---------- Ordinary rites ---------- */
      // The Empty Grave: a fallen soldier stands up again, face down, on its side's rows (a rising, as Raise is).
      emptyGrave: {
        targets: (v, side) => (Engine.entryFree(v, side).length ? named('emptyGrave', fallen(v, side)) : []),
        apply(s, side, t) {
          const p = Engine.byId(s, t.piece);
          if (!p || !fallen(s, side).includes(p) || !Engine.entryFree(s, side).length) return null;
          p.raisedBy = 'emptyGrave';
          return { ids: [p.id], data: { kind: 'risen' }, enter: [p.id] };
        },
      },
      borrowedStep: {
        targets: (v, side) => named('borrowedStep', onBoard(v, side)),
        apply(s, side, t, fx) {
          const p = Engine.byId(s, t.piece);
          if (!p || !onBoard(s, side).includes(p)) return null;
          // It and every other piece of its rank of yours on the board (a swarm's rite: ten 2s, ten maneuvers).
          const rank = INFO[p.type].rank, all = [p].concat(onBoard(s, side).filter(q => q !== p && INFO[q.type].rank === rank));
          keep(s, side, fx, all.map(q => ({ src: 'borrowedStep', type: 'move', noAttack: true, by: q.id })));
          return { ids: all.map(q => q.id), data: { kept: 'move', rank } };
        },
      },
      unwrittenRank: {
        targets: (v, side) => named('unwrittenRank', onBoard(v, side)),
        apply(s, side, t, fx) {
          const p = Engine.byId(s, t.piece);
          if (!p || !onBoard(s, side).includes(p)) return null;
          const rr = Object.assign({}, memoOf(s, side).riteRank || {});
          rr[p.id] = (rr[p.id] || 0) + 2;
          fx.memo(side, 'riteRank', rr);
          return { ids: [p.id], data: { rank: 2 } };
        },
      },
      // The Borrowed Face: a shown soldier is hidden again, and the other side forgets its marks of it.
      borrowedFace: {
        targets: (v, side) => named('borrowedFace', onBoard(v, side).filter(p => p.revealed)),
        apply(s, side, t, fx) {
          const p = Engine.byId(s, t.piece);
          if (!p || !p.revealed || !onBoard(s, side).includes(p)) return null;
          fx.hide(p.id);
          return { ids: [p.id], data: { kind: 'hidden' } };
        },
      },
      // The Severed Thread: two soldiers side by side trade squares, as a kept Swap does (both seen to move).
      severedThread: {
        targets(v, side) {
          const out = [];
          for (const p of onBoard(v, side)) for (const q of beside(v, p)) {
            if (q.owner !== side || !mover(q) || !q.alive || p.id >= q.id || p.piled || q.piled) continue;
            if (Engine.swapStep(v, p, q) && Engine.swapStep(v, q, p)) out.push({ id: 'severedThread', a: p.id, b: q.id });
          }
          return out;
        },
        apply(s, side, t, fx) {
          const p = Engine.byId(s, t.a), q = Engine.byId(s, t.b);
          if (!p || !q || !RITE_DEFS.severedThread.targets(s, side).some(x => x.a === p.id && x.b === q.id)) return null;
          const broken = [[p, q], [q, p]].filter(([a, c]) => Engine.stepFaceBreaks(s, a, { pieceId: a.id, r: c.r, c: c.c, attack: null })).map(([a]) => a.id);
          for (const a of [p, q]) { a.lastFrom = [a.r, a.c]; a.moved = true; a.steps = (a.steps || 0) + 1; a.far = Math.max(a.far || 0, 1); }
          fx.swap(p.id, q.id);
          for (const id of broken) fx.unmask(id, 'move');
          return { ids: [p.id, q.id], data: { kind: 'swap' } };
        },
      },
      // The Witness Below: a rank named, told right or wrong after the next attack on a hidden horror (the witness rule).
      witnessBelow: {
        targets: (v, side) => (memoOf(v, side).witness != null ? [] : [1, 2, 3, 4, 5, 6, 7].map(rank => ({ id: 'witnessBelow', rank }))),
        apply(s, side, t, fx) {
          if (memoOf(s, side).witness != null || !(t.rank >= 1 && t.rank <= 7)) return null;
          fx.memo(side, 'witness', t.rank);
          return { ids: [], data: { kind: 'named' } };
        },
      },
      warpedAisle: {
        targets: (v, side) => named('warpedAisle', onBoard(v, side).filter(p => !(memoOf(v, side).warp || {})[p.id])),
        apply(s, side, t, fx) {
          const p = Engine.byId(s, t.piece);
          if (!p || !onBoard(s, side).includes(p)) return null;
          fx.memo(side, 'warp', Object.assign({}, memoOf(s, side).warp || {}, { [p.id]: true }));
          return { ids: [p.id], data: {} };
        },
      },
      // The Teeth Beneath: a trap keeps two free steps (js/revisions.js lets a trap's kept step walk).
      teethBeneath: {
        targets: (v, side) => v.pieces.filter(p => p.owner === side && p.alive && p.type === 'mine' && p.r >= 0).map(p => ({ id: 'teethBeneath', piece: p.id })),
        apply(s, side, t, fx) {
          const p = Engine.byId(s, t.piece);
          if (!p || !p.alive || p.owner !== side || p.type !== 'mine') return null;
          keep(s, side, fx, [{ src: 'teethBeneath', type: 'step', free: true, by: p.id, n: 2 }]);
          return { ids: [p.id], data: { kept: 'step' } };
        },
      },

      /* ---------- Developed rites ---------- */
      // The Final Offering: one soldier given up (a fall like any, paid as any), another's next attack higher by its rank.
      finalOffering: {
        targets(v, side) {
          const list = onBoard(v, side), out = [];
          for (const p of list) for (const q of list) if (p !== q) out.push({ id: 'finalOffering', piece: p.id, b: q.id });
          return out;
        },
        apply(s, side, t, fx) {
          const p = Engine.byId(s, t.piece), q = Engine.byId(s, t.b), list = onBoard(s, side);
          if (!p || !q || p === q || !list.includes(p) || !list.includes(q)) return null;
          const rank = INFO[p.type].rank || 0;
          const rr = Object.assign({}, memoOf(s, side).riteRank || {});
          rr[q.id] = (rr[q.id] || 0) + rank;
          fx.memo(side, 'riteRank', rr);
          fx.slay(p.id, null, 'offering');
          return { ids: [p.id, q.id], data: { kind: 'offering', rank } };
        },
      },
      // The Summoning: a roster soldier not in the fight enters on the back row, hidden (an entry, never a rising: the
      // Barracks Door shuts it out).
      summoning: {
        targets(v, side) {
          if (side !== 'player' || doorShut(v, side) || !Engine.backSquareNear(v, side, 0, (v.cols - 1) / 2)) return [];
          return (v.reserveRoster || []).filter(u => !v.pieces.some(p => p.unit === u.unit)).map(u => ({ id: 'summoning', unit: u.unit }));
        },
        apply(s, side, t, fx) {
          const u = (s.reserveRoster || []).find(x => x.unit === t.unit);
          const at = Engine.backSquareNear(s, side, 0, (s.cols - 1) / 2);
          if (!u || !at || doorShut(s, side) || s.pieces.some(p => p.unit === u.unit)) return null;
          fx.enter(side, { type: u.type, unit: u.unit, quirks: u.quirks, admitted: u.admitted }, { at });
          return { ids: [], data: { kind: 'summoned', type: u.type } };
        },
      },
      stolenSecond: {
        targets: (v, side) => named('stolenSecond', onBoard(v, side)),
        apply(s, side, t, fx) {
          const p = Engine.byId(s, t.piece);
          if (!p || !onBoard(s, side).includes(p)) return null;
          keep(s, side, fx, [{ src: 'stolenSecond', type: 'act', by: p.id, n: 3 }]);
          return { ids: [p.id], data: { kept: 'act', n: 3 } };
        },
      },
      /* The Echoed Order (docs/ENGINE_REWORK.md 10.2, phase 6b): a tactic of the reader's named, and for the rest of the
       * turn each action it arms is armed once more a reading (js/grants.js H.echoes, js/engine.js armExtra); what it
       * keeps for later is not. Its targets are the tactics the side holds (their mod keys, each a tactic's grant). */
      echoedOrder: {
        targets: (v, side) => tacticKeys(v, side).map(tactic => ({ id: 'echoedOrder', tactic })),
        apply(s, side, t, fx) {
          if (!t || tacticKeys(s, side).indexOf(t.tactic) < 0) return null;
          const E = memoOf(s, side).echoed, now = movesOf(s, side);
          const srcs = Object.assign({}, E && E.key === now ? E.srcs : {});
          srcs[t.tactic] = Math.min(Engine.MANY, (srcs[t.tactic] || 0) + 1);
          fx.memo(side, 'echoed', { key: now, srcs });
          return { ids: [], data: { kind: 'echoed', tactic: t.tactic, n: srcs[t.tactic], name: (Engine.tacticName && Engine.tacticName(t.tactic)) || null } };
        },
      },
      unfinishedGesture: {
        // gesture[id]: true while it waits on the piece's next attack; this turn's count of moves while it goes on.
        targets: (v, side) => named('unfinishedGesture', onBoard(v, side).filter(p => { const G = (memoOf(v, side).gesture || {})[p.id]; return !(G === true || G === movesOf(v, side)); })),
        apply(s, side, t, fx) {
          const p = Engine.byId(s, t.piece);
          if (!p || !onBoard(s, side).includes(p)) return null;
          fx.memo(side, 'gesture', Object.assign({}, memoOf(s, side).gesture || {}, { [p.id]: true }));
          return { ids: [p.id], data: {} };
        },
      },
      // The Borrowed Eye: three Recons, each at a different horror (b.eye: drawing one bars its horror to the others).
      borrowedEye: {
        targets: (v, side) => named('borrowedEye', onBoard(v, side)),
        apply(s, side, t, fx) {
          const p = Engine.byId(s, t.piece);
          if (!p || !onBoard(s, side).includes(p)) return null;
          const eye = 'eye' + movesOf(s, side) + ':' + p.id + ':' + rawBank(s, side).length;
          keep(s, side, fx, [0, 1, 2].map(() => ({ src: 'borrowedEye', type: 'recon', by: p.id, eye })));
          return { ids: [p.id], data: { kept: 'recon' } };
        },
      },
      procession: {
        targets: (v, side) => (memoOf(v, side).procession === movesOf(v, side) ? [] : [{ id: 'procession' }]),
        apply(s, side, t, fx) {
          fx.memo(side, 'procession', movesOf(s, side));
          fx.memo(side, 'processed', []);
          return { ids: [], data: {} };
        },
      },
      // The Circle of Ash: a soldier and its friends beside it, warded to the end of its side's next turn
      // (Engine.ashed, read by the combat rules).
      circleOfAsh: {
        targets: (v, side) => named('circleOfAsh', onBoard(v, side)),
        apply(s, side, t, fx) {
          const p = Engine.byId(s, t.piece);
          if (!p || !onBoard(s, side).includes(p)) return null;
          const ids = [p.id].concat(beside(s, p).filter(q => q.owner === side && q.alive && mover(q)).map(q => q.id));
          fx.memo(side, 'ash', { ids, until: movesOf(s, side) + 1 });
          return { ids, data: {} };
        },
      },

      /* ---------- Forbidden rites ---------- */
      // The Unholy Muster: the three highest fallen soldiers with a mutation stand up again (each by its own id: no copy).
      unholyMuster: {
        targets: (v, side) => (Engine.entryFree(v, side).length && fallen(v, side).some(mutated) ? [{ id: 'unholyMuster' }] : []),
        apply(s, side) {
          const room = Engine.entryFree(s, side).length;
          const list = fallen(s, side).filter(mutated).sort((a, b) => (INFO[b.type].rank || 0) - (INFO[a.type].rank || 0) || (a.id < b.id ? -1 : 1)).slice(0, Math.min(3, room));
          if (!list.length) return null;
          for (const p of list) p.raisedBy = 'unholyMuster';
          return { ids: list.map(p => p.id), data: { kind: 'risen' }, enter: list.map(p => p.id) };
        },
      },
      // The Hour Without End: go again (js/combat.js goAgain): another turn's two actions, this turn, by any pieces.
      hourWithoutEnd: {
        targets: (v, side) => (memoOf(v, side).hour === movesOf(v, side) || !onBoard(v, side).length || !Engine.againOpen(v, side) ? [] : [{ id: 'hourWithoutEnd' }]),
        apply(s, side, t, fx) {
          if (!onBoard(s, side).length) return null;
          const out = Engine.goAgain(s, side, 'hourWithoutEnd', fx);
          if (!out) return null;
          fx.memo(side, 'hour', movesOf(s, side));
          return { ids: [], data: { kind: 'again', src: 'hourWithoutEnd' } };
        },
      },
      // The Nameless Pursuit: the soldier is shown as it is named, and keeps a move and then an attack; for the rest of the
      // fight each horror it destroys by attacking gives it a tactical action (memo pursuit, read by riteResolved below).
      namelessPursuit: {
        targets: (v, side) => named('namelessPursuit', onBoard(v, side)),
        apply(s, side, t, fx) {
          const p = Engine.byId(s, t.piece);
          if (!p || !onBoard(s, side).includes(p)) return null;
          fx.reveal(p.id, 'act');
          keep(s, side, fx, [{ src: 'namelessPursuit', type: 'advance', by: p.id, noAttack: true, then: { attackOnly: true, type: 'strike', optional: true, standDown: true } }]);
          fx.memo(side, 'pursuit', Object.assign({}, memoOf(s, side).pursuit || {}, { [p.id]: true }));
          return { ids: [p.id], data: { kept: 'advance' } };
        },
      },
      /* ---------- The accessions' rites (docs/ACCESSIONS.md; docs/UNLOCKS_AUDIT.md section 5) ---------- */
      // The Vigil's Frost (developed): one rank of theirs on the board, drawn at random (never their last), may not move
      // until two more of theirs have fallen (the gate below, held on their side as frostGate: js/run.js sets it).
      // Read again in the fight, another rank (never all of their ranks at once).
      vigilsFrost: {
        targets: (v, side) => (frostOpen(v, side).length ? [{ id: 'vigilsFrost' }] : []),
        apply(s, side, t, fx) {
          const foe = opponent(side), open = frostOpen(s, side);
          if (!open.length) return null;
          const rank = open[Math.floor(fx.rand() * open.length)];
          fx.memo(side, 'vigil', frostList(s, side).concat([{ rank, until: fallenOf(s, foe) + 2 }]));
          return { ids: [], data: { kind: 'frozen', rank } };
        },
      },
      // The Climber's Rope (forbidden): when half their movers have fallen, their Volume is shown (the watch below).
      // Read again in the fight, a quarter sooner each time.
      climbersRope: {
        targets: (v, side) => { const R = memoOf(v, side).rope; return R && (R.done || R.frac <= 0) ? [] : [{ id: 'climbersRope' }]; },
        apply(s, side, t, fx) {
          const R = memoOf(s, side).rope;
          if (R && (R.done || R.frac <= 0)) return null;
          const rope = { done: false, frac: R ? Math.max(0, R.frac - 0.25) : 0.5 };
          fx.memo(side, 'rope', rope);
          const shown = ropeClimb(s, side, fx, rope);
          return { ids: shown, data: { kind: shown.length ? 'climbed' : 'rope' } };
        },
      },
      // The Spent Dream (forbidden): after every 3 falls of yours from now, their highest shown horror of rank 5 or more
      // falls. Read again in the fight, one fall sooner each time (never under 1).
      spentDream: {
        targets: () => [{ id: 'spentDream' }],
        apply(s, side, t, fx) {
          const D = memoOf(s, side).dream;
          const every = D ? Math.max(1, D.every - 1) : 3;
          // Read again: the falls already paid for stay paid, and the count to the next one starts from them, one
          // sooner (the next horror falls a fall earlier, never two at once).
          fx.memo(side, 'dream', D ? { every, base: D.base + D.done * D.every, done: 0 } : { every, base: fallenOf(s, side), done: 0 });
          return { ids: [], data: { kind: 'dream', every } };
        },
      },
      // The Headless Host (forbidden): from now, when every horror of their highest printed rank has fallen, you win as
      // their turn ends (the victory below). Their host's kinds are public and the fallen lie face up.
      headlessHost: {
        targets: (v, side) => (memoOf(v, side).headless ? [] : [{ id: 'headlessHost' }]),
        apply(s, side, t, fx) {
          if (memoOf(s, side).headless) return null;
          fx.memo(side, 'headless', true);
          return { ids: [], data: { kind: 'headless', rank: topRank(s, opponent(side)) } };
        },
      },
      // The Unnatural Host: two shown 1s for this fight only (p.temp: no unit, no toll, no rout, no reward of the run's).
      unnaturalHost: {
        targets: (v, side) => (!doorShut(v, side) && Engine.entryFree(v, side).length ? [{ id: 'unnaturalHost' }] : []),
        apply(s, side, t, fx) {
          if (doorShut(s, side) || !Engine.entryFree(s, side).length) return null;
          const pre = (side === 'player' ? 'p' : 'e') + 'host', n = s.pieces.filter(p => p.id.indexOf(pre) === 0).length;
          const ids = [0, 1].map(k => pre + (n + k));
          for (const id of ids) fx.enter(side, { type: 'assassin', temp: true, id }, { revealed: true });
          return { ids: [], data: { kind: 'host' } };
        },
      },
    };
    // A rising rite's soldiers stand up through the run's fx (fx.enter by id): the rite action enters what apply names.
    for (const id of Object.keys(RITE_DEFS)) {
      const R = RITE_DEFS[id], apply = R.apply;
      R.apply = (s, side, t, fx, form) => {
        const got = apply(s, side, t, fx, form);
        if (got && got.enter) for (const pid of got.enter) fx.enter(side, pid);
        return got;
      };
      defineRule({ id, seen: 'all' });
    }
    Engine.PRIVATE_MEMO.push('echoed');

    /* ---------- The developed forms of the six first rites (js/content.js RITE_FORMS) ---------- */
    const RITE_FORM_HOOKS = {
      // Inscribed: the strongest soldier beside the Volume's new square keeps a free step for this turn.
      misplacedBook(s, side, t, fx) {
        const book = Engine.byId(s, t.a);
        if (!book || !book.alive) return;
        const q = beside(s, book).filter(x => x.owner === side && x.alive && mover(x)).sort((a, b) => (INFO[b.type].rank || 0) - (INFO[a.type].rank || 0))[0];
        if (q) keep(s, side, fx, [{ src: 'misplacedBook', type: 'step', free: true, by: q.id, until: movesOf(s, side) }]);
      },
      // Inscribed: a Recon for any soldier (one group). Forbidden: whether each hidden horror beside the shown one outranks it.
      exchangedFaces(s, side, t, fx, form) {
        const list = onBoard(s, side), k = 'faces' + movesOf(s, side) + ':' + rawBank(s, side).length;
        if (list.length) keep(s, side, fx, list.map(p => ({ src: 'exchangedFaces', type: 'recon', by: p.id, group: k })));
        const h = Engine.byId(s, t.piece);
        if (form >= 2 && h && mover(h)) {
          const ref = { id: h.id, type: h.type, owner: side, revealed: true };
          for (const q of beside(s, h)) if (q.owner !== side && q.alive && !q.revealed) Engine.compareWith(s, side, ref, q, fx);
        }
      },
    };
    // The Late Hour's Inscribed form: when the tide first turns, a free step for any soldier of the player's, that turn.
    Engine.GRANT_HOOKS.tideTurned = s => {
      const m = memoOf(s, 'player');
      if (!m.lateHour || !(m.lateTier >= 1)) return;
      const list = onBoard(s, 'player'), at = movesOf(s, 'player') + (s.turn === 'player' ? 0 : 1), k = 'tide' + at;
      if (list.length) s.memo.player.bank = (s.memo.player.bank || []).concat(list.map(p => ({ src: 'lateHour', type: 'step', free: true, by: p.id, group: k, until: at })));
    };

    /* ---------- The rules that resolve a rite later in the fight ---------- */
    // After an attack: the Witness Below's guess is told; the True Name's form pays a right name; the Unfinished
    // Gesture's attack again; a rank a rite laid on the attacker (riteRank) and the Hollow Scripture's are spent.
    defineRule({
      id: 'riteResolved', always: true, seen: 'owner',
      on: {
        attackResolved(s, ctx, side, fx) {
          const out = [], m = memoOf(s, side), p = ctx.attacker, foe = ctx.defender;
          if (ctx.side !== side || !p || p.owner !== side) {
            // A defence of this side's is a fight too: the Hollow Scripture's rank is spent on it.
            if (m.scripture && foe && foe.owner === side && mover(foe) && mutated(foe)) fx.memo(side, 'scripture', null);
            return;
          }
          if (m.scripture && mover(p) && mutated(p)) fx.memo(side, 'scripture', null);
          if (m.riteRank && m.riteRank[p.id]) { const rr = Object.assign({}, m.riteRank); delete rr[p.id]; fx.memo(side, 'riteRank', rr); }
          if (m.witness != null && foe && ctx.defWasRevealed === false && foe.type !== 'banner') {
            fx.memo(side, 'witness', null);
            out.push({ rule: 'witnessBelow', ids: [p.id, foe.id], data: { kind: 'witness', rank: m.witness, right: (INFO[foe.type].rank || 0) === m.witness }, seen: 'owner' });
          }
          const named = (ctx.by || []).indexOf('trueName') >= 0;
          if (named && m.trueNameTier) {
            fx.memo(side, 'trueNameTier', null);
            if (ctx.result === 'attacker' && p.alive) {
              fx.arm(side, { lock: { only: p.id }, noAttack: true, src: 'trueName', type: 'move', optional: true, standDown: true });
              // Forbidden: the horrors beside it are shown once it stands on its new square (afterMove, below).
              if (m.trueNameTier >= 2) fx.memo(side, 'trueNameShow', p.id);
              out.push({ rule: 'trueName', ids: [p.id], data: { kind: 'form', form: m.trueNameTier }, seen: 'all' });
            }
          }
          /* The Unfinished Gesture goes on while it wins (the occult audit): its first win marks this turn (gesture[id] =
           * the count of moves) and each win this turn after it gives another tactical action; a loss, or a turn gone by
           * (the action declined), ends it. */
          const G = m.gesture && m.gesture[p.id];
          if (G === true || typeof G === 'number') {
            const g = Object.assign({}, m.gesture), going = G !== true, now = movesOf(s, side);
            if (going && G !== now) delete g[p.id];
            else if (ctx.result === 'attacker' && p.alive) {
              g[p.id] = now;
              fx.arm(side, { lock: { only: p.id }, attackOnly: true, src: 'unfinishedGesture', type: 'strike', optional: true, standDown: true });
              out.push({ rule: 'unfinishedGesture', ids: [p.id], data: { kind: going ? 'on' : 'again' }, seen: 'all' });
            } else delete g[p.id];
            fx.memo(side, 'gesture', g);
          }
          // The Nameless Pursuit hunts for the rest of the fight: each horror its piece destroys by attacking, an action.
          if (m.pursuit && m.pursuit[p.id] && ctx.result === 'attacker' && p.alive && foe && foe.owner !== side) {
            fx.arm(side, { lock: { only: p.id }, attackOnly: true, src: 'namelessPursuit', type: 'strike', optional: true, standDown: true });
            out.push({ rule: 'namelessPursuit', ids: [p.id], data: { kind: 'on' }, seen: 'all' });
          }
          return out.length ? out : undefined;
        },
        // The True Name's Forbidden form: each hidden horror that moves, beside the attacker where it now stands, is shown.
        afterMove(s, ctx, side, fx) {
          const m = memoOf(s, side);
          if (ctx.side !== side || !m.trueNameShow) return;
          const p = Engine.byId(s, m.trueNameShow);
          fx.memo(side, 'trueNameShow', null);
          if (!p || !p.alive || p.r == null || p.r < 0) return;
          const shown = beside(s, p).filter(q => q.owner !== side && q.alive && !q.revealed && mover(q) && fx.reveal(q.id, 'rule')).map(q => q.id);
          return shown.length ? { rule: 'trueName', ids: shown, data: { kind: 'shown' }, seen: 'all' } : undefined;
        },
      },
    });
    // The Procession of the Dead: each soldier of the side that stands up again this turn keeps a tactical action for it.
    defineRule({
      id: 'processionWalks', always: true, seen: 'all', each: 'piece',
      on: {
        entered(s, ctx, side, fx) {
          const p = ctx.piece, m = memoOf(s, side);
          if (!p || p.owner !== side || s.phase !== 'battle' || m.procession == null || m.procession !== movesOf(s, side) || s.turn !== side) return;
          if (!mover(p) || (m.processed || []).indexOf(p.id) >= 0) return;
          fx.memo(side, 'processed', (m.processed || []).concat([p.id]));
          keep(s, side, fx, [{ src: 'procession', type: 'act', by: p.id, until: movesOf(s, side) }]);
          return { ids: [p.id], data: { kind: 'walks' } };
        },
      },
    });

    // The Geometry of Teeth (lore; mods.geometryTeeth, its copies): a horror destroyed by a trap of the side's (or by its
    // wire: the side's trap nearest where it fell) leaves that trap a free step, up to a copy a fight.
    defineRule({
      id: 'geometryTeeth', seen: 'all',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece, m = memoOf(s, side);
          if (!p || p.owner === side || s.phase !== 'battle' || (m.teethUsed || 0) >= Engine.copies(s.mods[side], 'geometryTeeth')) return;
          let trap = p.killerId ? Engine.byId(s, p.killerId) : null;
          if (!trap && ctx.result === 'wire') {
            const at = ctx.to || [p.r, p.c];
            trap = s.pieces.filter(q => q.owner === side && q.alive && q.type === 'mine' && q.r >= 0)
              .sort((a, b) => (Math.abs(a.r - at[0]) + Math.abs(a.c - at[1])) - (Math.abs(b.r - at[0]) + Math.abs(b.c - at[1])) || (a.id < b.id ? -1 : 1))[0] || null;
          }
          if (!trap || trap.type !== 'mine' || trap.owner !== side || !trap.alive) return;
          fx.memo(side, 'teethUsed', (m.teethUsed || 0) + 1);
          keep(s, side, fx, [{ src: 'geometryTeeth', type: 'step', free: true, by: trap.id }]);
          return { ids: [trap.id], data: {} };
        },
      },
    });

    /* ---------- The accessions' rites, later in the fight ---------- */
    // The Vigil's Frost: held on the frozen side (frostGate), read from the reader's memo (public: the frozen rank is said).
    defineRule({
      id: 'vigilsFrostGate', mod: 'frostGate', seen: 'all',
      // A frozen piece neither moves nor attacks; it defends as ever (as the Frost's).
      gate: (s, p, move, type) => !INFO[type] || !INFO[type].mover || frostNow(s, opponent(p.owner)).indexOf(INFO[type].rank) < 0,
      // A hidden piece that moves is not of the frozen rank (movement evidence; the Frost's honest rule).
      learns(s, p) {
        const fr = frostNow(s, opponent(p.owner));
        return fr.length ? { out: Engine.TYPES.filter(t => INFO[t].mover && fr.indexOf(INFO[t].rank) >= 0), data: { ranks: fr.slice() } } : null;
      },
    });
    defineRule({
      id: 'climbersRopeWatch', mod: 'rite', seen: 'all', depth: 1, each: 'piece',
      on: { killed(s, ctx, side, fx) {
        if (s.phase !== 'battle' || !memoOf(s, side).rope) return;
        const ids = ropeClimb(s, side, fx);
        return ids.length ? { rule: 'climbersRope', ids, data: { kind: 'climbed' } } : undefined;
      } },
    });
    // The Spent Dream: one horror a pulse that is due (a fall of yours, or a turn's end, takes the next one owed).
    function dreamPulse(s, side, fx) {
      const D = memoOf(s, side).dream;
      if (!D || s.phase !== 'battle') return;
      const due = Math.floor(Math.max(0, fallenOf(s, side) - D.base) / D.every);
      if (due <= D.done) return;
      fx.memo(side, 'dream', Object.assign({}, D, { done: D.done + 1 }));
      const q = Engine.spentNext(s, opponent(side));
      if (!q) return { rule: 'spentDream', ids: [], data: { kind: 'none' } };
      fx.slay(q.id, null, 'spent');
      return { rule: 'spentDream', ids: [q.id], data: { kind: 'spent', type: q.type } };
    }
    defineRule({
      id: 'spentDreamWatch', mod: 'rite', seen: 'all', depth: 1, each: 'piece',
      on: {
        killed(s, ctx, side, fx) { return ctx.piece && ctx.piece.owner === side ? dreamPulse(s, side, fx) : undefined; },
        turnEnd(s, ctx, side, fx) { return dreamPulse(s, side, fx); },
      },
    });
    if (!Engine.VICTORIES.some(v => v.id === 'headlessHost')) Engine.defineVictory({
      id: 'headlessHost', mod: 'rite', order: 35, at: 'turnEnd',
      check(s, ev, me, when) {
        if (when !== 'ending') return null;
        for (const side of ['player', 'enemy']) {
          const foe = opponent(side);
          if (me !== foe || !memoOf(s, side).headless) continue;
          const top = topRank(s, foe), heads = hostMovers(s, foe).filter(p => INFO[p.type].rank === top);
          if (heads.length && heads.every(p => !p.alive)) return { winner: side, reason: 'headless', ids: [], data: { kind: 'headlessWin', rank: top } };
        }
        return null;
      },
    });
    // The Thinned Veil (an ordinary deploy rite, read at placement in js/run.js): as the fight begins, up to n movers of
    // the side's front row (never a runner), those nearest the centre first (then the left), step out onto the first
    // middle row where it is open. Returns the ids that stepped.
    defineRule({ id: 'thinnedVeil', seen: 'all' });
    Engine.veilStep = function veilStep(s, side, n) {
      const front = Engine.frontRow(s, side), ahead = Engine.forwardRow(s, side), mid = (s.cols - 1) / 2, out = [];
      const list = s.pieces.filter(p => p.owner === side && p.alive && p.r === front && mover(p) && !INFO[p.type].far)
        .sort((a, b) => Math.abs(a.c - mid) - Math.abs(b.c - mid) || a.c - b.c);
      for (const p of list) {
        if (out.length >= n) break;
        if (!Engine.inBounds(s, ahead, p.c) || Engine.isLake(s, ahead, p.c) || Engine.pieceAt(s, ahead, p.c)) continue;
        p.r = ahead;
        out.push(p.id);
      }
      return out;
    };

    Engine.RITE_DEFS = RITE_DEFS;
    Engine.RITE_FORM_HOOKS = RITE_FORM_HOOKS;
    return Engine;
  };
});
